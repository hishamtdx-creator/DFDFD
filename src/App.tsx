import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AuthModal, type AuthTab } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHUD } from './components/GameHUD';
import { LobbyModal } from './components/LobbyModal';
import { StatusModals } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import {
  fetchLeaderboard,
  fetchMatchHistory,
  formatAuthError,
  getAuthIdToken,
  loadOrCreateProfile,
  recordMatchResult,
  refreshCurrentUser,
  resendVerificationEmail,
  sanitizeCallsign,
  signOutUser,
  subscribeAuth,
  updateSurvivorCallsign,
  type LeaderboardRow,
  type MatchHistoryRow,
  type SurvivorProfile,
} from './firebase/firebase';
import { GameEngine, type GraphicsQuality, type HudSnapshot } from './game/GameEngine';
import { MultiplayerClient, type ConnectionState } from './network/multiplayerClient';
import type { GameEventMessage, RoomSnapshot, RoomSummary } from './shared/types';

type ScreenState = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

const INITIAL_HUD: HudSnapshot = {
  health: 100,
  maxHealth: 100,
  stamina: 165,
  maxStamina: 165,
  battery: 100,
  characterId: 'elena',
  powerActiveTimer: 0,
  powerCooldownTimer: 0,
  powerDurationSec: 5.5,
  powerCooldownSec: 20,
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
};

function GameShell() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);

  // Firebase Auth & Firestore state
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthTab>('login');
  const [authContextNotice, setAuthContextNotice] = useState<string | null>(null);
  const [pendingLobbyAfterAuth, setPendingLobbyAfterAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<SurvivorProfile | null>(null);
  const [guestName, setGuestName] = useState(() => {
    try {
      return localStorage.getItem('dgc_guest_name') || 'Survivor';
    } catch {
      return 'Survivor';
    }
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRow[]>([]);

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

  const screenRef = useRef<ScreenState>(screen);
  const roomRef = useRef<RoomSnapshot | null>(room);
  const playerIdRef = useRef<string | null>(playerId);
  const userRef = useRef<User | null>(user);
  const profileRef = useRef<SurvivorProfile | null>(profile);
  const selectedCharacterRef = useRef<string>(selectedCharacterId);
  const recordedMatchKeyRef = useRef<string | null>(null);
  const eventTimerRef = useRef<number | null>(null);

  screenRef.current = screen;
  roomRef.current = room;
  playerIdRef.current = playerId;
  userRef.current = user;
  profileRef.current = profile;
  selectedCharacterRef.current = selectedCharacterId;

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    const bodyState =
      screen === 'victory' ? 'gameover' : screen === 'paused' ? 'paused' : screen === 'playing' ? 'playing' : screen;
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
          setAuthError(null);
        } catch (err) {
          console.error('Profile load failed:', err);
        }
      } else {
        netRef.current?.authenticate(null);
        setProfile(null);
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
        net.activatePower();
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
        setScreen((cur) => (cur === 'paused' ? 'paused' : 'playing'));
      } else if (incoming.phase === 'victory' || incoming.phase === 'gameover') {
        setLobbyOpen(false);
        setScreen(incoming.phase);

        // Persist match result to Firestore once per match end for signed-in users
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
            .then((updated) => setProfile(updated))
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
      onAuthResult: (ok, msg) => {
        if (!ok && msg) {
          setAuthError(msg);
        }
      },
      onWelcome: (pid) => {
        setPlayerId(pid);
        // Re-sync Firebase token if already signed in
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
    if (roomRef.current && roomRef.current.phase === 'lobby') {
      netRef.current?.selectCharacter(characterId);
    }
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
    });
  }, [activePlayerName, selectedLevel, selectedCharacterId]);

  const handleOpenLobby = useCallback(() => {
    // Protect online multiplayer rooms behind real player authentication
    if (!userRef.current) {
      setPendingLobbyAfterAuth(true);
      handleOpenAuth('login', 'Sign in or create a free survivor account to play online multiplayer (2–8 players).');
      return;
    }
    setLobbyError(null);
    setLobbyOpen(true);
    netRef.current?.requestRoomList();
  }, [handleOpenAuth]);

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
        roomPassword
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
          onSelectCharacter={handleSelectCharacter}
          graphicsQuality={graphicsQuality}
          onCycleGraphicsQuality={handleCycleGraphicsQuality}
          onQuickStart={handleQuickStart}
          onOpenLobby={handleOpenLobby}
          muted={muted}
          onToggleMute={handleToggleMute}
          connectionState={connectionState}
          latencyMs={latencyMs}
          leaderboard={leaderboard}
          matchHistory={matchHistory}
          onLoadRecords={handleLoadRecords}
          authError={authError}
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
        onSelectCharacter={handleSelectCharacter}
        playerId={playerId}
        connectionState={connectionState}
        latencyMs={latencyMs}
        rooms={rooms}
        currentRoom={room}
        initialJoinCode={initialJoinCode}
        errorMessage={lobbyError}
        onRefreshRooms={() => netRef.current?.requestRoomList()}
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
