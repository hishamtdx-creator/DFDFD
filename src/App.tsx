import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AuthModal, type AuthTab } from './components/AuthModal';
import { CharacterSelectModal } from './components/CharacterSelectModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHUD } from './components/GameHUD';
import { LobbyModal } from './components/LobbyModal';
import { ProfileModal } from './components/ProfileModal';
import { ShopModal } from './components/ShopModal';
import { StatusModals, type MatchRewardDisplay } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import {
  adminGrantTestCurrency,
  fetchLeaderboard,
  fetchMatchHistory,
  formatAuthError,
  getAuthIdToken,
  isAdminUser,
  loadOrCreateProfile,
  purchaseShopItem,
  recordMatchResult,
  refreshCurrentUser,
  resendVerificationEmail,
  sanitizeCallsign,
  saveEquippedLoadout,
  saveReleaseFlags,
  signOutUser,
  subscribeAuth,
  subscribeReleaseFlags,
  updateSurvivorCallsign,
  type LeaderboardRow,
  type MatchHistoryRow,
  type SurvivorProfile,
} from './firebase/firebase';
import { GameEngine, type GraphicsQuality, type HudSnapshot } from './game/GameEngine';
import { MultiplayerClient, type ConnectionState } from './network/multiplayerClient';
import {
  DEFAULT_OWNED_ITEMS,
  DEFAULT_RELEASE_FLAGS,
  isCharacterUnlocked,
  type ReleaseFeatureFlags,
  type ShopCategory,
  type ShopItem,
} from './shared/shopCatalog';
import type { GameEventMessage, RoomSnapshot, RoomSummary } from './shared/types';

type ScreenState = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

const INITIAL_HUD: HudSnapshot = {
  health: 85,
  maxHealth: 85,
  stamina: 155,
  maxStamina: 155,
  battery: 100,
  characterId: 'elena',
  powerActiveTimer: 0,
  powerCooldownTimer: 0,
  powerDurationSec: 5.0,
  powerCooldownSec: 22,
  gunType: 'pistol',
  ammo: 7,
  maxAmmo: 7,
  flashlightOn: true,
  crouching: false,
  hiding: false,
  alive: true,
  escaped: false,
  pointerLocked: false,
  zone: 'corridor',
  prompt: null,
  monsterDist: 40,
  monsterChasing: false,
  monsterAlert: 0,
  spectatingName: null,
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  damageFlash: 0,
  powerFlash: 0,
  powerFlashColor: '#f59e0b',
  weaknessDebuffTimer: 0,
  weaknessActiveReason: null,
  scoutPulseActive: false,
  activeEmote: null,
};

function GameShell() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);

  // Firebase Auth, Firestore Profile & Release Feature Flags
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthTab>('login');
  const [authContextNotice, setAuthContextNotice] = useState<string | null>(null);
  const [pendingLobbyAfterAuth, setPendingLobbyAfterAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<SurvivorProfile | null>(null);
  const [releaseFlags, setReleaseFlags] = useState<ReleaseFeatureFlags>(DEFAULT_RELEASE_FLAGS);
  const [adminPreviewMode, setAdminPreviewMode] = useState(false);
  const [guestName, setGuestName] = useState(() => {
    try {
      return localStorage.getItem('dgc_guest_name') || 'Survivor';
    } catch {
      return 'Survivor';
    }
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRow[]>([]);
  const [matchRewards, setMatchRewards] = useState<MatchRewardDisplay | null>(null);

  // Feature Modals
  const [charactersOpen, setCharactersOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopInitialCategory, setShopInitialCategory] = useState<ShopCategory>('characters');
  const [profileOpen, setProfileOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  // Multiplayer, graphics & game UI state
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [initialJoinCode] = useState<string>(() => {
    const code = new URLSearchParams(window.location.search).get('join');
    return code ? code.trim().toUpperCase().slice(0, 8) : '';
  });
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [selectedCharacterId, setSelectedCharacterId] = useState(() => {
    try {
      return localStorage.getItem('dgc_character_id') || 'elena';
    } catch {
      return 'elena';
    }
  });
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() => {
    try {
      const saved = localStorage.getItem('dgc_gfx_quality_v2');
      if (saved === 'ultra' || saved === 'high' || saved === 'performance') return saved;
    } catch {
      // ignore
    }
    return 'high';
  });
  const [screen, setScreen] = useState<ScreenState>('title');
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [latestEvent, setLatestEvent] = useState<GameEventMessage | null>(null);

  const isAdmin = isAdminUser(user);
  const powersEnabled =
    releaseFlags.characterPowersEnabled || (isAdmin && adminPreviewMode);
  const ownedItemIds = profile?.ownedItemIds ?? DEFAULT_OWNED_ITEMS;

  const activeCosmetics = {
    skinId: profile?.equippedSkinId || 'skin_classic',
    flashlightId: profile?.equippedFlashlightId || 'flash_halogen',
    emoteId: profile?.equippedEmoteId || 'emote_wave',
    powerVfxId: profile?.equippedPowerVfxId || 'vfx_standard',
  };

  const screenRef = useRef<ScreenState>(screen);
  const roomRef = useRef<RoomSnapshot | null>(room);
  const playerIdRef = useRef<string | null>(playerId);
  const userRef = useRef<User | null>(user);
  const profileRef = useRef<SurvivorProfile | null>(profile);
  const selectedCharacterRef = useRef<string>(selectedCharacterId);
  const cosmeticsRef = useRef(activeCosmetics);
  const isAdminRef = useRef(isAdmin);
  const adminPreviewRef = useRef(adminPreviewMode);
  const powersEnabledRef = useRef(powersEnabled);
  const recordedMatchKeyRef = useRef<string | null>(null);
  const eventTimerRef = useRef<number | null>(null);

  screenRef.current = screen;
  roomRef.current = room;
  playerIdRef.current = playerId;
  userRef.current = user;
  profileRef.current = profile;
  selectedCharacterRef.current = selectedCharacterId;
  cosmeticsRef.current = activeCosmetics;
  isAdminRef.current = isAdmin;
  adminPreviewRef.current = adminPreviewMode;
  powersEnabledRef.current = powersEnabled;

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    const bodyState =
      screen === 'victory'
        ? 'gameover'
        : screen === 'paused'
          ? 'paused'
          : screen === 'playing'
            ? 'playing'
            : screen;
    document.body.dataset.state = bodyState;
    engineRef.current?.setMode(
      screen === 'victory' || screen === 'gameover' ? 'gameover' : screen
    );
  }, [screen]);

  // Sync graphics quality preference to Three.js engine
  useEffect(() => {
    engineRef.current?.setGraphicsQuality(graphicsQuality);
    try {
      localStorage.setItem('dgc_gfx_quality_v2', graphicsQuality);
    } catch {
      // ignore storage failure
    }
  }, [graphicsQuality]);

  const handleCycleGraphicsQuality = useCallback(() => {
    setGraphicsQuality((cur) => (cur === 'ultra' ? 'high' : cur === 'high' ? 'performance' : 'ultra'));
  }, []);

  // Subscribe to global Release Feature Flags in Firestore (/config/releaseFlags)
  useEffect(() => {
    const unsub = subscribeReleaseFlags((flags) => {
      setReleaseFlags(flags);
      // If admin signed in and Firestore flags are newer than server defaults, sync to server
      if (isAdminRef.current) {
        netRef.current?.adminSetFlags(flags);
      }
    });
    return () => unsub();
  }, []);

  // Firebase auth subscription + WebSocket ID Token sync
  useEffect(() => {
    const unsub = subscribeAuth(async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const token = await getAuthIdToken();
        netRef.current?.authenticate(token);
        try {
          const loaded = await loadOrCreateProfile(firebaseUser);
          setProfile(loaded);
          if (loaded.selectedCharacterId && isCharacterUnlocked(loaded.selectedCharacterId, loaded.ownedItemIds)) {
            setSelectedCharacterId(loaded.selectedCharacterId);
          }
          setAuthError(null);
        } catch (err) {
          console.error('Profile load failed:', err);
        }
      } else {
        netRef.current?.authenticate(null);
        setProfile(null);
        setAdminPreviewMode(false);
        setAdminOpen(false);
      }
    });
    return () => unsub();
  }, []);

  // Handle shareable ?join=ROOMCODE invite link on initial load
  useEffect(() => {
    if (!initialJoinCode) return;
    if (user) {
      setLobbyOpen(true);
      netRef.current?.requestRoomList();
    } else {
      setAuthContextNotice(`Sign in to join invited room "${initialJoinCode}".`);
      setPendingLobbyAfterAuth(true);
      setAuthModalTab('login');
      setAuthModalOpen(true);
    }
  }, [initialJoinCode, user]);

  const handleChangeGuestName = useCallback((name: string) => {
    setGuestName(name);
    try {
      localStorage.setItem('dgc_guest_name', name);
    } catch {
      // ignore storage failure
    }
  }, []);

  const activePlayerName = profile?.displayName || sanitizeCallsign(guestName);

  const handleTogglePause = useCallback(() => {
    setScreen((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = engineRef.current?.audio.toggleMute() ?? !muted;
    setMuted(next);
  }, [muted]);

  // Mount isolated Three.js WebGL Engine + Multiplayer WebSocket Client ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const net = new MultiplayerClient();
    netRef.current = net;

    const engine = new GameEngine(mount, {
      onHudUpdate: (snap) => setHud(snap),
      onPlayerNetworkSync: (payload) => {
        net.sendPlayerUpdate(payload);
      },
      onInteract: (action, targetId, holdDt) => {
        net.sendInteract(action, targetId, holdDt);
      },
      onActivatePower: () => {
        if (!powersEnabledRef.current) return;
        net.activatePower(isAdminRef.current && adminPreviewRef.current);
      },
      onTriggerEmote: () => {
        net.triggerEmote(cosmeticsRef.current.emoteId);
      },
      onFireGun: (yaw, pitch) => {
        net.fireGun(yaw, pitch);
      },
      onTogglePause: () => handleTogglePause(),
      onToggleMute: () => handleToggleMute(),
    });
    engine.setGraphicsQuality(graphicsQuality);
    engineRef.current = engine;

    const syncIncomingRoom = (incoming: RoomSnapshot, pid: string | null) => {
      setRoom(incoming);
      if (pid) {
        engine.syncRoomState(incoming, pid);
      }
      if (incoming.phase === 'playing') {
        setLobbyOpen(false);
        setCharactersOpen(false);
        setShopOpen(false);
        setProfileOpen(false);
        setAdminOpen(false);
        setMatchRewards(null);
        setScreen((cur) => (cur === 'paused' ? 'paused' : 'playing'));
      } else if (incoming.phase === 'victory' || incoming.phase === 'gameover') {
        setLobbyOpen(false);
        setScreen(incoming.phase);

        // Persist match result, Coins, XP, Level-up Gems & Achievements to Firestore
        const matchKey = `${incoming.roomCode}-${incoming.levelId}-${Math.round(incoming.elapsedTime)}-${incoming.outcome}`;
        if (
          userRef.current &&
          profileRef.current &&
          incoming.outcome &&
          recordedMatchKeyRef.current !== matchKey
        ) {
          recordedMatchKeyRef.current = matchKey;
          void recordMatchResult(userRef.current, profileRef.current, {
            level: incoming.levelId,
            outcome: incoming.outcome,
            keysCollected: incoming.keysCollected,
            generatorsActivated: incoming.generatorsActivated,
            durationSec: Math.max(1, Math.round(incoming.elapsedTime)),
            playersCount: incoming.players.length,
          })
            .then((summary) => {
              setProfile(summary.profile);
              setMatchRewards({
                coinsEarned: summary.coinsEarned,
                gemsEarned: summary.gemsEarned,
                xpEarned: summary.xpEarned,
                newAchievements: summary.newAchievements,
              });
            })
            .catch((err) => console.error('Failed saving match result:', err));
        }
      }
    };

    const params = new URLSearchParams(window.location.search);
    const shouldAutostart = params.get('autostart') === '1';
    let autostartFired = false;

    net.setCallbacks({
      onConnectionChange: (_connected, state) => setConnectionState(state),
      onLatencyUpdate: (ms) => setLatencyMs(ms),
      onFeatureFlags: (flags) => {
        setReleaseFlags((prev) =>
          flags.updatedAtMs >= prev.updatedAtMs ? flags : prev
        );
      },
      onAuthResult: (ok, msg) => {
        if (!ok && msg) {
          setAuthError(msg);
        }
      },
      onWelcome: (pid) => {
        setPlayerId(pid);
        void getAuthIdToken().then((token) => {
          if (token) net.authenticate(token);
        });
        if (shouldAutostart && !autostartFired) {
          autostartFired = true;
          document.body.dataset.state = 'playing';
          net.createRoom({
            playerName: sanitizeCallsign(guestName || 'Survivor'),
            uid: userRef.current?.uid ?? null,
            levelId: 1,
            maxPlayers: 8,
            soloQuickStart: true,
            characterId: selectedCharacterRef.current,
            ...cosmeticsRef.current,
          });
        }
      },
      onRoomsList: (list) => setRooms(list),
      onRoomJoined: (joinedRoom, pid) => {
        setPlayerId(pid);
        setLobbyError(null);
        syncIncomingRoom(joinedRoom, pid);
      },
      onRoomState: (updatedRoom) => {
        syncIncomingRoom(updatedRoom, playerIdRef.current);
      },
      onGameEvent: (ev) => {
        engine.handleGameEvent(ev);
        setLatestEvent(ev);
        if (eventTimerRef.current) clearTimeout(eventTimerRef.current);
        eventTimerRef.current = window.setTimeout(() => setLatestEvent(null), 4200);
      },
      onKicked: (reason) => {
        setRoom(null);
        setScreen('title');
        setLobbyOpen(true);
        setLobbyError(reason);
        net.requestRoomList();
      },
      onError: (msg) => {
        setLobbyError(msg);
      },
    });

    net.connect();

    return () => {
      if (eventTimerRef.current) clearTimeout(eventTimerRef.current);
      net.dispose();
      engine.dispose();
      engineRef.current = null;
      netRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenAuth = useCallback((tab: AuthTab = 'login', notice: string | null = null) => {
    setAuthModalTab(tab);
    setAuthContextNotice(notice);
    setAuthError(null);
    setAuthModalOpen(true);
  }, []);

  const handleAuthenticated = useCallback(async () => {
    setAuthModalOpen(false);
    setAuthContextNotice(null);
    const token = await getAuthIdToken(true);
    if (token) {
      netRef.current?.authenticate(token);
    }
    if (pendingLobbyAfterAuth) {
      setPendingLobbyAfterAuth(false);
      setLobbyError(null);
      setLobbyOpen(true);
      netRef.current?.requestRoomList();
    }
  }, [pendingLobbyAfterAuth]);

  const handleResendVerification = useCallback(async () => {
    try {
      await resendVerificationEmail();
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  }, []);

  const handleRefreshVerification = useCallback(async () => {
    try {
      const updatedUser = await refreshCurrentUser();
      if (updatedUser) {
        setUser({ ...updatedUser } as User);
        const token = await getAuthIdToken(true);
        netRef.current?.authenticate(token);
        const loaded = await loadOrCreateProfile(updatedUser);
        setProfile(loaded);
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    if (roomRef.current) {
      netRef.current?.leaveRoom();
      setRoom(null);
    }
    netRef.current?.authenticate(null);
    await signOutUser();
    setProfile(null);
    setLobbyOpen(false);
    setAdminOpen(false);
    setAdminPreviewMode(false);
  }, []);

  const handleSaveCallsign = useCallback(async (newName: string) => {
    if (!userRef.current) return;
    try {
      const saved = await updateSurvivorCallsign(
        userRef.current,
        newName,
        profileRef.current?.displayName
      );
      setProfile((prev) => (prev ? { ...prev, displayName: saved } : prev));
      setAuthError(null);
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  }, []);

  const handleLoadRecords = useCallback(() => {
    if (!userRef.current) return;
    void fetchLeaderboard()
      .then((rows) => setLeaderboard(rows))
      .catch((err) => console.error(err));
    void fetchMatchHistory(userRef.current.uid)
      .then((rows) => setMatchHistory(rows))
      .catch((err) => console.error(err));
  }, []);

  const handleSelectCharacter = useCallback((characterId: string) => {
    setSelectedCharacterId(characterId);
    try {
      localStorage.setItem('dgc_character_id', characterId);
    } catch {
      // ignore storage failure
    }
    if (userRef.current && profileRef.current) {
      void saveEquippedLoadout(userRef.current, profileRef.current, {
        selectedCharacterId: characterId,
      })
        .then((updated) => setProfile(updated))
        .catch((err) => console.error('Failed saving selected character:', err));
    }
    if (roomRef.current && roomRef.current.phase === 'lobby') {
      netRef.current?.selectCharacter(characterId);
    }
  }, []);

  const handlePurchaseItem = useCallback(
    async (itemId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!userRef.current || !profileRef.current) {
        return { ok: false, error: 'Sign in to purchase items.' };
      }
      try {
        const res = await purchaseShopItem(
          userRef.current,
          profileRef.current,
          itemId,
          releaseFlags.disabledItemIds
        );
        if (!res.ok) {
          return { ok: false, error: res.reason };
        }
        setProfile(res.profile);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Purchase failed.' };
      }
    },
    [releaseFlags.disabledItemIds]
  );

  const handleEquipItem = useCallback(async (item: ShopItem) => {
    if (item.category === 'characters' && item.characterId) {
      handleSelectCharacter(item.characterId);
      return;
    }
    const patch: Partial<
      Pick<
        SurvivorProfile,
        'equippedSkinId' | 'equippedFlashlightId' | 'equippedEmoteId' | 'equippedPowerVfxId'
      >
    > = {};
    if (item.category === 'skins') patch.equippedSkinId = item.id;
    if (item.category === 'flashlights') patch.equippedFlashlightId = item.id;
    if (item.category === 'emotes') patch.equippedEmoteId = item.id;
    if (item.category === 'power_cosmetics') patch.equippedPowerVfxId = item.id;

    if (userRef.current && profileRef.current) {
      const updated = await saveEquippedLoadout(userRef.current, profileRef.current, patch);
      setProfile(updated);
      netRef.current?.updateCosmetics({
        skinId: updated.equippedSkinId,
        flashlightId: updated.equippedFlashlightId,
        emoteId: updated.equippedEmoteId,
        powerVfxId: updated.equippedPowerVfxId,
      });
    }
  }, [handleSelectCharacter]);

  const handleSaveReleaseFlags = useCallback(async (next: ReleaseFeatureFlags) => {
    if (!userRef.current) return;
    await saveReleaseFlags(userRef.current, next);
    setReleaseFlags(next);
    netRef.current?.adminSetFlags(next);
  }, []);

  const handleGrantTestCurrency = useCallback(async (addCoins: number, addGems: number) => {
    if (!userRef.current || !profileRef.current) return;
    const updated = await adminGrantTestCurrency(
      userRef.current,
      profileRef.current,
      addCoins,
      addGems
    );
    setProfile(updated);
  }, []);

  const handleQuickStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.audio.unlock();
    document.body.dataset.state = 'playing';
    setLobbyOpen(false);
    setScreen('playing');
    netRef.current?.createRoom({
      playerName: activePlayerName,
      uid: userRef.current?.uid ?? null,
      levelId: selectedLevel,
      maxPlayers: 8,
      soloQuickStart: true,
      characterId: selectedCharacterId,
      ...cosmeticsRef.current,
    });
  }, [activePlayerName, selectedLevel, selectedCharacterId]);

  const handleOpenLobby = useCallback(() => {
    if (!userRef.current) {
      setPendingLobbyAfterAuth(true);
      handleOpenAuth('login', 'Sign in or create a free survivor account to play online multiplayer (2–8 players).');
      return;
    }
    setLobbyError(null);
    setLobbyOpen(true);
    netRef.current?.requestRoomList();
  }, [handleOpenAuth]);

  const handleQuickMatch = useCallback(async () => {
    setLobbyError(null);
    const token = await getAuthIdToken();
    if (token) netRef.current?.authenticate(token);
    netRef.current?.quickMatch({
      playerName: activePlayerName,
      characterId: selectedCharacterId,
      levelId: selectedLevel,
      ...cosmeticsRef.current,
    });
  }, [activePlayerName, selectedCharacterId, selectedLevel]);

  const handleCreateFriendsLobby = useCallback(async () => {
    setLobbyError(null);
    const token = await getAuthIdToken();
    if (token) netRef.current?.authenticate(token);
    netRef.current?.createRoom({
      playerName: activePlayerName,
      uid: userRef.current?.uid ?? null,
      levelId: selectedLevel,
      maxPlayers: 8,
      roomName: `${activePlayerName}'s Friends Lobby`,
      isPrivate: true,
      soloQuickStart: false,
      characterId: selectedCharacterId,
      ...cosmeticsRef.current,
    });
  }, [activePlayerName, selectedLevel, selectedCharacterId]);

  const handleCreateRoom = useCallback(
    async (opts: {
      levelId: number;
      maxPlayers: number;
      roomName: string;
      isPrivate: boolean;
      roomPassword?: string;
    }) => {
      setLobbyError(null);
      const token = await getAuthIdToken();
      if (token) netRef.current?.authenticate(token);
      netRef.current?.createRoom({
        playerName: activePlayerName,
        uid: userRef.current?.uid ?? null,
        levelId: opts.levelId,
        maxPlayers: opts.maxPlayers,
        roomName: opts.roomName,
        isPrivate: opts.isPrivate,
        roomPassword: opts.roomPassword,
        soloQuickStart: false,
        characterId: selectedCharacterId,
        ...cosmeticsRef.current,
      });
    },
    [activePlayerName, selectedCharacterId]
  );

  const handleJoinRoom = useCallback(
    async (roomCode: string, roomPassword?: string) => {
      setLobbyError(null);
      const token = await getAuthIdToken();
      if (token) netRef.current?.authenticate(token);
      netRef.current?.joinRoom(
        roomCode,
        activePlayerName,
        userRef.current?.uid ?? null,
        selectedCharacterId,
        roomPassword,
        cosmeticsRef.current
      );
    },
    [activePlayerName, selectedCharacterId]
  );

  const handleLeaveRoom = useCallback(() => {
    netRef.current?.leaveRoom();
    setRoom(null);
    setLobbyError(null);
  }, []);

  const handleStartMatch = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.audio.unlock();
    document.body.dataset.state = 'playing';
    netRef.current?.startMatch();
  }, []);

  const handleRestartMatch = useCallback((levelId?: number) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    recordedMatchKeyRef.current = null;
    setMatchRewards(null);
    setScreen('playing');
    netRef.current?.restartMatch(levelId);
  }, []);

  const handleReturnLobby = useCallback(() => {
    netRef.current?.leaveRoom();
    setRoom(null);
    setScreen('title');
    if (userRef.current) {
      setLobbyOpen(true);
      netRef.current?.requestRoomList();
    }
  }, []);

  const handleReturnTitle = useCallback(() => {
    netRef.current?.leaveRoom();
    setRoom(null);
    setLobbyOpen(false);
    setScreen('title');
  }, []);

  const isHost = Boolean(room && playerId && room.hostId === playerId);
  const anyModalOpen =
    lobbyOpen || authModalOpen || charactersOpen || shopOpen || profileOpen || adminOpen;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06070a]">
      {/* Isolated WebGL 3D Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="webgl-viewport"
        className="fixed inset-0 z-0"
      />

      {/* Title Screen */}
      {screen === 'title' && !lobbyOpen && (
        <TitleScreen
          user={user}
          profile={profile}
          isAdmin={isAdmin}
          adminPreviewMode={adminPreviewMode}
          releaseFlags={releaseFlags}
          anyModalOpen={anyModalOpen}
          guestName={guestName}
          onChangeGuestName={handleChangeGuestName}
          onSaveCallsign={handleSaveCallsign}
          onOpenAuth={(tab) => handleOpenAuth(tab)}
          onResendVerification={handleResendVerification}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={handleSignOut}
          selectedLevel={selectedLevel}
          onSelectLevel={setSelectedLevel}
          selectedCharacterId={selectedCharacterId}
          graphicsQuality={graphicsQuality}
          onCycleGraphicsQuality={handleCycleGraphicsQuality}
          onQuickStart={handleQuickStart}
          onOpenLobby={handleOpenLobby}
          onOpenCharacters={() => setCharactersOpen(true)}
          onOpenShop={() => {
            setShopInitialCategory('characters');
            setShopOpen(true);
          }}
          onOpenProfile={() => {
            setProfileOpen(true);
            handleLoadRecords();
          }}
          onOpenAdmin={() => setAdminOpen(true)}
          muted={muted}
          onToggleMute={handleToggleMute}
          connectionState={connectionState}
          latencyMs={latencyMs}
          authError={authError}
        />
      )}

      {/* Character Selection & 3D Showcase Modal */}
      <CharacterSelectModal
        open={charactersOpen && screen === 'title'}
        onClose={() => setCharactersOpen(false)}
        selectedCharacterId={selectedCharacterId}
        ownedItemIds={ownedItemIds}
        equippedSkinId={activeCosmetics.skinId}
        equippedFlashlightId={activeCosmetics.flashlightId}
        equippedEmoteId={activeCosmetics.emoteId}
        equippedPowerVfxId={activeCosmetics.powerVfxId}
        releaseFlags={releaseFlags}
        adminPreviewMode={isAdmin && adminPreviewMode}
        onSelectCharacter={handleSelectCharacter}
        onOpenShopForCharacter={() => {
          setCharactersOpen(false);
          setShopInitialCategory('characters');
          setShopOpen(true);
        }}
      />

      {/* Blackwood Supply Shop Modal (Pre-Launch Gated by Admin Feature Flags) */}
      <ShopModal
        open={shopOpen && screen === 'title'}
        onClose={() => setShopOpen(false)}
        isSignedIn={Boolean(user)}
        profile={profile}
        selectedCharacterId={selectedCharacterId}
        releaseFlags={releaseFlags}
        adminPreviewMode={isAdmin && adminPreviewMode}
        initialCategory={shopInitialCategory}
        onOpenAuth={() => {
          setShopOpen(false);
          handleOpenAuth('login', 'Sign in to earn Coins/Gems and unlock characters & cosmetics.');
        }}
        onPurchaseItem={handlePurchaseItem}
        onEquipItem={handleEquipItem}
      />

      {/* Survivor Profile, Stats, Achievements & Records Modal */}
      <ProfileModal
        open={profileOpen && screen === 'title'}
        onClose={() => setProfileOpen(false)}
        user={user}
        profile={profile}
        leaderboard={leaderboard}
        matchHistory={matchHistory}
        onOpenAuth={() => handleOpenAuth('login')}
      />

      {/* Administrator-Only Publishing & Feature Flag Dashboard */}
      {isAdmin && (
        <AdminPanelModal
          open={adminOpen && screen === 'title'}
          onClose={() => setAdminOpen(false)}
          releaseFlags={releaseFlags}
          adminPreviewMode={adminPreviewMode}
          onToggleAdminPreviewMode={() => setAdminPreviewMode((v) => !v)}
          onSaveFlags={handleSaveReleaseFlags}
          onGrantTestCurrency={handleGrantTestCurrency}
        />
      )}

      {/* Real Online Account Auth Modal (Email/Password + Google + Reset) */}
      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        contextNotice={authContextNotice}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingLobbyAfterAuth(false);
          setAuthContextNotice(null);
        }}
        onAuthenticated={() => void handleAuthenticated()}
      />

      {/* Real-Time Online Multiplayer Lobby Modal (2–8 Players) */}
      <LobbyModal
        open={lobbyOpen && screen === 'title'}
        onClose={() => setLobbyOpen(false)}
        playerName={activePlayerName}
        onChangePlayerName={(val) => {
          if (user) {
            setProfile((prev) => (prev ? { ...prev, displayName: val } : prev));
          } else {
            handleChangeGuestName(val);
          }
        }}
        selectedCharacterId={selectedCharacterId}
        ownedItemIds={ownedItemIds}
        onSelectCharacter={handleSelectCharacter}
        playerId={playerId}
        connectionState={connectionState}
        latencyMs={latencyMs}
        rooms={rooms}
        currentRoom={room}
        initialJoinCode={initialJoinCode}
        errorMessage={lobbyError}
        onRefreshRooms={() => netRef.current?.requestRoomList()}
        onQuickMatch={() => void handleQuickMatch()}
        onCreateFriendsLobby={() => void handleCreateFriendsLobby()}
        onCreateRoom={(opts) => void handleCreateRoom(opts)}
        onJoinRoom={(code, pwd) => void handleJoinRoom(code, pwd)}
        onLeaveRoom={handleLeaveRoom}
        onToggleReady={() => netRef.current?.toggleReady()}
        onSetLevel={(lvl) => netRef.current?.setLevel(lvl)}
        onUpdateRoomSettings={(opts) => netRef.current?.updateRoomSettings(opts)}
        onKickPlayer={(targetId) => netRef.current?.kickPlayer(targetId)}
        onStartMatch={handleStartMatch}
      />

      {/* Active Gameplay HUD */}
      {(screen === 'playing' || screen === 'paused') && room && (
        <GameHUD
          room={room}
          hud={hud}
          localPlayerId={playerId}
          powersEnabled={powersEnabled}
          muted={muted}
          connectionState={connectionState}
          latencyMs={latencyMs}
          graphicsQuality={graphicsQuality}
          onCycleGraphicsQuality={handleCycleGraphicsQuality}
          latestEvent={latestEvent}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
          onCycleSpectator={(d) => engineRef.current?.cycleSpectator(d)}
          onActivatePower={() => engineRef.current?.triggerPower()}
          onTriggerEmote={() => engineRef.current?.triggerEmote()}
          onFireGun={() => engineRef.current?.triggerFireGun()}
          onMobileMove={(dx, dz) => engineRef.current?.setMobileMove(dx, dz)}
          onMobileLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onMobileSprint={(active) => engineRef.current?.setMobileSprint(active)}
          onMobileJump={() => engineRef.current?.triggerMobileJump()}
          onMobileCrouch={() => engineRef.current?.toggleMobileCrouch()}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
          onMobileInteract={(held) => engineRef.current?.setMobileInteract(held)}
        />
      )}

      {/* Pause, Victory, & Game Over Modals */}
      {screen !== 'title' && (
        <StatusModals
          mode={screen}
          room={room}
          isHost={isHost}
          matchRewards={matchRewards}
          onResume={() => setScreen('playing')}
          onRestart={handleRestartMatch}
          onReturnLobby={handleReturnLobby}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameShell />
    </ErrorBoundary>
  );
}

