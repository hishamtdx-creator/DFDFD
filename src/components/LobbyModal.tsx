import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  Users,
  ShieldCheck,
  ArrowLeft,
  Play,
  Zap,
  Lock,
  Globe,
  Link2,
  UserX,
  Wifi,
  WifiOff,
  Shuffle,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';
import type { ConnectionState } from '../network/multiplayerClient';
import { CHARACTERS, getCharacterConfig } from '../shared/characters';
import { getLevelConfig, LEVELS, STAGES } from '../shared/levels';
import { isCharacterUnlocked } from '../shared/shopCatalog';
import type { RoomSnapshot, RoomSummary } from '../shared/types';

interface LobbyModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  selectedCharacterId: string;
  ownedItemIds: string[];
  onSelectCharacter: (characterId: string) => void;
  playerId: string | null;
  connectionState: ConnectionState;
  latencyMs: number | null;
  rooms: RoomSummary[];
  currentRoom: RoomSnapshot | null;
  initialJoinCode?: string;
  errorMessage: string | null;
  onRefreshRooms: () => void;
  onQuickMatch: () => void;
  onCreateFriendsLobby: () => void;
  onCreateRoom: (opts: {
    levelId: number;
    maxPlayers: number;
    roomName: string;
    isPrivate: boolean;
    roomPassword?: string;
  }) => void;
  onJoinRoom: (roomCode: string, roomPassword?: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onSetLevel: (levelId: number) => void;
  onUpdateRoomSettings: (opts: { isPrivate?: boolean; roomName?: string }) => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onStartMatch: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  open,
  onClose,
  playerName,
  onChangePlayerName,
  selectedCharacterId,
  ownedItemIds,
  onSelectCharacter,
  playerId,
  connectionState,
  latencyMs,
  rooms,
  currentRoom,
  initialJoinCode,
  errorMessage,
  onRefreshRooms,
  onQuickMatch,
  onCreateFriendsLobby,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onSetLevel,
  onUpdateRoomSettings,
  onKickPlayer,
  onStartMatch,
}) => {
  const [createLevel, setCreateLevel] = useState(1);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [roomName, setRoomName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [createPassword, setCreatePassword] = useState('');
  const [joinCode, setJoinCode] = useState(initialJoinCode || '');
  const [joinPassword, setJoinPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(initialJoinCode.toUpperCase());
    }
  }, [initialJoinCode]);

  if (!open) return null;

  const isHost = Boolean(currentRoom && playerId && currentRoom.hostId === playerId);
  const localPlayer = currentRoom?.players.find((p) => p.id === playerId) ?? null;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setValidationError('Enter a valid 6-character room code.');
      return;
    }
    setValidationError(null);
    onJoinRoom(code, joinPassword.trim() || undefined);
  };

  const handleCreate = () => {
    if (playerName.trim().length < 2) {
      setValidationError('Survivor name must be at least 2 characters.');
      return;
    }
    setValidationError(null);
    onCreateRoom({
      levelId: createLevel,
      maxPlayers,
      roomName: roomName.trim() || `${playerName.trim()}'s Room`,
      isPrivate,
      roomPassword: isPrivate ? createPassword.trim() || undefined : undefined,
    });
  };

  const handleCopyCode = async () => {
    if (!currentRoom) return;
    try {
      await navigator.clipboard.writeText(currentRoom.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  const handleCopyInviteLink = async () => {
    if (!currentRoom) return;
    try {
      const inviteUrl = `${window.location.origin}${window.location.pathname}?join=${currentRoom.roomCode}`;
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  const connLabel =
    connectionState === 'connected'
      ? latencyMs !== null
        ? `Online · ${latencyMs}ms`
        : 'Online'
      : connectionState === 'reconnecting'
        ? 'Reconnecting...'
        : 'Offline';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/92 p-4">
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-[#0d1017] border border-[#343d4f] shadow-2xl p-5 sm:p-7">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232a38] pb-4 mb-5">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#f2ede4]">
                {currentRoom ? currentRoom.roomName : 'Online Multiplayer Lobby'}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono-hud uppercase border ${
                  connectionState === 'connected'
                    ? 'bg-[#10281c] border-[#2f855a] text-[#6ee7b7]'
                    : 'bg-[#2c1416] border-[#9e2a2b] text-[#fca5a5]'
                }`}
              >
                {connectionState === 'connected' ? (
                  <Wifi className="w-3 h-3" />
                ) : (
                  <WifiOff className="w-3 h-3" />
                )}
                {connLabel}
              </span>
            </div>
            <p className="text-xs text-[#949db0] mt-0.5">
              {currentRoom
                ? `Room ${currentRoom.roomCode} · ${currentRoom.isPrivate ? 'Private Room (Invite Code Only)' : 'Public Room'} · Up to ${currentRoom.maxPlayers} survivors`
                : 'Create a public or private room (2–8 real players) or join an active online lobby.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (currentRoom) onLeaveRoom();
              onClose();
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#171c28] hover:bg-[#232b3c] border border-[#323b4e] text-xs font-semibold uppercase tracking-wider text-[#dcd5c8] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        </div>

        {(errorMessage || validationError) && (
          <div className="mb-4 px-4 py-2.5 bg-[#2c1113] border border-[#9e2a2b] text-xs text-[#fca5a5]">
            {validationError || errorMessage}
          </div>
        )}

        {/* Active Staging Room View */}
        {currentRoom ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Room Code & Privacy Card */}
              <div className="bg-[#121620] border border-[#2b3344] p-4 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono-hud uppercase tracking-widest text-[#8f99ad]">
                    Room Code
                  </span>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateRoomSettings({ isPrivate: !currentRoom.isPrivate })}
                    title={isHost ? 'Toggle Public / Private visibility' : 'Room visibility'}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono-hud uppercase border ${
                      currentRoom.isPrivate
                        ? 'bg-[#291f12] border-[#8c672a] text-[#f0c259]'
                        : 'bg-[#122620] border-[#2f7559] text-[#6ee7b7]'
                    } ${isHost ? 'cursor-pointer hover:brightness-110' : 'cursor-default'}`}
                  >
                    {currentRoom.isPrivate ? (
                      <>
                        <Lock className="w-3 h-3" /> Private
                      </>
                    ) : (
                      <>
                        <Globe className="w-3 h-3" /> Public
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-mono-hud text-2xl font-bold tracking-[0.22em] text-[#e5ba6a]">
                    {currentRoom.roomCode}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      aria-label="Copy Room Code"
                      title="Copy Room Code"
                      className="p-2 bg-[#1c2231] hover:bg-[#283145] border border-[#3a455c] text-[#e8e3d9] cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-4 h-4 text-[#4ade80]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteLink()}
                      aria-label="Copy Invite Link"
                      title="Copy Shareable Invite Link"
                      className="p-2 bg-[#1c2231] hover:bg-[#283145] border border-[#3a455c] text-[#e8e3d9] cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="w-4 h-4 text-[#4ade80]" />
                      ) : (
                        <Link2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                {currentRoom.hasPassword && (
                  <span className="text-[10px] font-mono-hud text-[#f0c259]">
                    Passcode Protected · Share code &amp; passcode privately
                  </span>
                )}
              </div>

              {/* Stage & Level Selection Card */}
              {(() => {
                const roomLvl = getLevelConfig(currentRoom.levelId);
                const stageLevels = LEVELS.filter((l) => l.stageId === roomLvl.stageId);
                return (
                  <div className="bg-[#121620] border border-[#2b3344] p-4 md:col-span-2">
                    <div className="flex items-center justify-between mb-2">
                      <label
                        htmlFor="room-stage-select"
                        className="text-[11px] font-mono-hud uppercase tracking-widest text-[#8f99ad]"
                      >
                        Stage &amp; Level ({isHost ? 'Host Controls' : 'Chosen by Host'})
                      </label>
                      <span className="text-[10px] font-mono-hud text-[#d4a559]">
                        5 Guns · {roomLvl.medkitSpawnCount} Medkits · {roomLvl.monsterAttackDamage} DMG
                      </span>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        id="room-stage-select"
                        disabled={!isHost}
                        value={roomLvl.stageId}
                        onChange={(e) => onSetLevel((Number(e.target.value) - 1) * 5 + 1)}
                        className="col-span-7 bg-[#090c12] border border-[#364054] px-2.5 py-2 text-xs sm:text-sm text-[#f2ede4] disabled:opacity-75"
                      >
                        {STAGES.map((st) => (
                          <option key={st.stageId} value={st.stageId}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                      <select
                        id="room-level-select"
                        disabled={!isHost}
                        value={currentRoom.levelId}
                        onChange={(e) => onSetLevel(Number(e.target.value))}
                        className="col-span-5 bg-[#090c12] border border-[#364054] px-2.5 py-2 text-xs sm:text-sm font-mono-hud text-[#f2ede4] disabled:opacity-75"
                      >
                        {stageLevels.map((lvl) => (
                          <option key={lvl.id} value={lvl.id}>
                            Lvl {lvl.id} ({lvl.timeLimitSec}s)
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-xs text-[#949db0] mt-2">{roomLvl.description}</p>
                  </div>
                );
              })()}
            </div>

            {/* Live 10-Character Picker inside the Staging Room */}
            <div className="bg-[#121620] border border-[#2b3344] p-4">
              {(() => {
                const sel = getCharacterConfig(localPlayer?.characterId ?? selectedCharacterId);
                return (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#d8cfc0] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#f0c259]" />
                      Select Your Survivor (6 Core Classes + 4 Specialists)
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-hud">
                      <span className="text-[#f0c259]">
                        Power: {sel.powerName} ({sel.powerCooldownSec}s CD)
                      </span>
                      <span className="text-[#fca5a5] flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-[#f87171]" />
                        Weakness: {sel.weaknessName} ({sel.weaknessShort})
                      </span>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {CHARACTERS.map((c) => {
                  const unlocked = isCharacterUnlocked(c.id, ownedItemIds);
                  const active = (localPlayer?.characterId ?? selectedCharacterId) === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => onSelectCharacter(c.id)}
                      className={`text-left px-2.5 py-2 border transition-colors ${
                        active
                          ? 'bg-[#1c2333] border-[#d4a559] text-[#fff8eb] cursor-pointer'
                          : unlocked
                            ? 'bg-[#090c12] border-[#252d3d] hover:border-[#44516b] text-[#b9c2d3] cursor-pointer'
                            : 'bg-[#080a0f] border-[#1f2430] text-[#667085] opacity-65 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: c.color }} />
                          <span className="text-xs font-semibold truncate">{c.name.split(' ')[0]}</span>
                        </span>
                        {!unlocked && <Lock className="w-3 h-3 shrink-0 text-[#8f99ad]" />}
                      </div>
                      <div className="text-[10px] font-mono-hud text-[#8f99ad] truncate mt-0.5">
                        {c.archetype}
                      </div>
                      <div className="text-[9px] font-mono-hud text-[#f0c259] truncate mt-0.5">
                        +{c.powerName}
                      </div>
                      <div className="text-[9px] font-mono-hud text-[#fca5a5] truncate">
                        -{c.weaknessName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Connected Survivors List (2-8 slots) */}
            <div className="bg-[#121620] border border-[#2b3344] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#d8cfc0] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#d4a559]" />
                  Survivors in Room ({currentRoom.players.length} / {currentRoom.maxPlayers})
                </h3>
                <span className="text-xs text-[#8f99ad]">
                  Goal: 5 Keys · 3 Generators · Unlock Exit
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {currentRoom.players.map((p) => {
                  const pChar = getCharacterConfig(p.characterId);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between bg-[#0a0d13] border border-[#262d3d] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 inline-block shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-semibold text-[#f2ede4] truncate">
                              {p.name}
                              {p.id === playerId ? ' (You)' : ''}
                            </span>
                            {p.isHost && (
                              <span className="text-[10px] font-mono-hud uppercase px-1.5 py-0.5 bg-[#2b2214] border border-[#735827] text-[#e5ba6a]">
                                Host
                              </span>
                            )}
                            {p.connected === false && (
                              <span className="text-[9px] font-mono-hud uppercase px-1.5 py-0.5 bg-[#2e1416] border border-[#9e2a2b] text-[#fca5a5]">
                                Reconnecting
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono-hud text-[#8f99ad] truncate">
                            {pChar.name} · <span className="text-[#f0c259]">+{pChar.powerName}</span> ·{' '}
                            <span className="text-[#fca5a5]">-{pChar.weaknessName}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        <span
                          className={`text-xs font-mono-hud uppercase ${
                            p.ready ? 'text-[#4ade80]' : 'text-[#8f99ad]'
                          }`}
                        >
                          {p.ready ? 'Ready' : 'Waiting'}
                        </span>
                        {isHost && p.id !== playerId && (
                          <button
                            type="button"
                            onClick={() => onKickPlayer(p.id)}
                            aria-label={`Remove ${p.name}`}
                            title={`Kick ${p.name}`}
                            className="p-1 text-[#9ca3af] hover:text-[#f87171] cursor-pointer"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {Array.from({ length: Math.max(0, currentRoom.maxPlayers - currentRoom.players.length) }).map(
                  (_, idx) => (
                    <div
                      key={`open-${idx}`}
                      className="flex items-center justify-center bg-[#080a0f] border border-dashed border-[#242a38] px-3.5 py-2.5 text-xs text-[#596275]"
                    >
                      Open Slot — Share code {currentRoom.roomCode}
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Room Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-2.5 bg-[#1a1f2b] hover:bg-[#262d3f] border border-[#343e52] text-xs font-semibold uppercase tracking-wider text-[#d8cfc0] cursor-pointer"
              >
                Leave Room
              </button>

              <div className="flex items-center gap-3">
                {!isHost && (
                  <button
                    type="button"
                    onClick={onToggleReady}
                    className={`px-5 py-2.5 border text-xs font-semibold uppercase tracking-wider flex items-center gap-2 cursor-pointer ${
                      localPlayer?.ready
                        ? 'bg-[#143322] border-[#2f855a] text-[#6ee7b7]'
                        : 'bg-[#19202e] border-[#44516b] text-[#f2ede4]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {localPlayer?.ready ? 'Ready!' : 'Mark Ready'}
                  </button>
                )}

                {isHost && (
                  <button
                    type="button"
                    data-start="true"
                    onClick={onStartMatch}
                    className="px-6 py-2.5 bg-[#a62626] hover:bg-[#c22f2f] border border-[#df5a56] text-white font-display font-bold uppercase tracking-widest text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Start Game
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Quick Match + Friends Lobby + Room Creation & Public Browser View */
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onQuickMatch}
                className="flex items-center justify-between gap-3 px-4 py-3.5 bg-[#12261e] hover:bg-[#193529] border border-[#2f855a] text-left cursor-pointer transition-colors"
              >
                <div>
                  <div className="text-xs font-mono-hud uppercase tracking-widest text-[#6ee7b7] font-bold">
                    Public Matchmaking
                  </div>
                  <div className="text-xs text-[#b5d6c5] mt-0.5">
                    Auto-join an open public room or start a new 8-player lobby
                  </div>
                </div>
                <Shuffle className="w-5 h-5 text-[#4ade80] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onCreateFriendsLobby}
                className="flex items-center justify-between gap-3 px-4 py-3.5 bg-[#241b0e] hover:bg-[#312512] border border-[#a87e34] text-left cursor-pointer transition-colors"
              >
                <div>
                  <div className="text-xs font-mono-hud uppercase tracking-widest text-[#f5d08a] font-bold">
                    Friends Lobby (Private)
                  </div>
                  <div className="text-xs text-[#d1c09c] mt-0.5">
                    Create a private invite-only squad room with instant share link
                  </div>
                </div>
                <UserPlus className="w-5 h-5 text-[#f0c259] shrink-0" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Create Room */}
              <div className="bg-[#121620] border border-[#2a3242] p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#f2ede4] tracking-wide">
                  Create Online Room
                </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="lobby-callsign"
                    className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1"
                  >
                    Survivor Name
                  </label>
                  <input
                    id="lobby-callsign"
                    type="text"
                    value={playerName}
                    onChange={(e) => onChangePlayerName(e.target.value)}
                    maxLength={24}
                    className="w-full bg-[#090c12] border border-[#364054] px-3 py-2 text-sm text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="create-room-name"
                    className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1"
                  >
                    Room Title
                  </label>
                  <input
                    id="create-room-name"
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder={`${playerName}'s Room`}
                    maxLength={32}
                    className="w-full bg-[#090c12] border border-[#364054] px-3 py-2 text-sm text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                  />
                </div>
              </div>

              {/* Public vs Private Toggle + Optional Passcode */}
              <div>
                <span className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1.5">
                  Room Privacy
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPrivate(false)}
                    className={`py-2 px-3 border text-xs font-mono-hud uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                      !isPrivate
                        ? 'bg-[#122820] border-[#38a169] text-[#86efac] font-bold'
                        : 'bg-[#090c12] border-[#2d3546] text-[#9aa3b5]'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Public Browser
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPrivate(true)}
                    className={`py-2 px-3 border text-xs font-mono-hud uppercase flex items-center justify-center gap-1.5 cursor-pointer ${
                      isPrivate
                        ? 'bg-[#2c2010] border-[#d4a559] text-[#f5d08a] font-bold'
                        : 'bg-[#090c12] border-[#2d3546] text-[#9aa3b5]'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Private Code
                  </button>
                </div>

                {isPrivate && (
                  <div className="mt-2.5">
                    <label
                      htmlFor="create-room-password"
                      className="block text-[10px] font-mono-hud uppercase tracking-wider text-[#c5b593] mb-1"
                    >
                      Optional Room Passcode (Recommended for Private Squads)
                    </label>
                    <input
                      id="create-room-password"
                      type="password"
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      placeholder="Leave blank for code-only access"
                      maxLength={32}
                      className="w-full bg-[#090c12] border border-[#524328] px-3 py-1.5 text-xs text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                    />
                  </div>
                )}
              </div>

              {(() => {
                const cLvl = getLevelConfig(createLevel);
                const cStageLevels = LEVELS.filter((l) => l.stageId === cLvl.stageId);
                const curChar = getCharacterConfig(selectedCharacterId);
                return (
                  <>
                    <div>
                      <label
                        htmlFor="create-stage"
                        className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1"
                      >
                        Starting Stage &amp; Level (10 Stages · 50 Levels)
                      </label>
                      <div className="grid grid-cols-12 gap-2">
                        <select
                          id="create-stage"
                          value={cLvl.stageId}
                          onChange={(e) => setCreateLevel((Number(e.target.value) - 1) * 5 + 1)}
                          className="col-span-7 bg-[#090c12] border border-[#364054] px-2.5 py-2 text-xs sm:text-sm text-[#f2ede4]"
                        >
                          {STAGES.map((st) => (
                            <option key={st.stageId} value={st.stageId}>
                              {st.name}
                            </option>
                          ))}
                        </select>
                        <select
                          id="create-level"
                          aria-label="Starting Level"
                          value={createLevel}
                          onChange={(e) => setCreateLevel(Number(e.target.value))}
                          className="col-span-5 bg-[#090c12] border border-[#364054] px-2.5 py-2 text-xs sm:text-sm font-mono-hud text-[#f2ede4]"
                        >
                          {cStageLevels.map((lvl) => (
                            <option key={lvl.id} value={lvl.id}>
                              Lvl {lvl.id} ({lvl.timeLimitSec}s)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="create-character"
                        className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1"
                      >
                        Survivor Character (HP {curChar.maxHealth} · STAM {curChar.maxStamina})
                      </label>
                      <select
                        id="create-character"
                        value={curChar.id}
                        onChange={(e) => onSelectCharacter(e.target.value)}
                        className="w-full bg-[#090c12] border border-[#364054] px-3 py-2 text-sm text-[#f2ede4]"
                      >
                        {CHARACTERS.filter((c) => isCharacterUnlocked(c.id, ownedItemIds)).map((c, idx) => (
                          <option key={c.id} value={c.id}>
                            {idx + 1}. {c.name} — {c.archetype} (+{c.powerName} / -{c.weaknessName})
                          </option>
                        ))}
                      </select>
                      <div className="mt-1.5 flex flex-col gap-0.5 text-[10px] font-mono-hud">
                        <span className="text-[#f0c259]">
                          Power: {curChar.powerName} ({curChar.powerCooldownSec}s CD)
                        </span>
                        <span className="text-[#fca5a5]">
                          Weakness: {curChar.weaknessName} — {curChar.weaknessShort}
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}

              <div>
                <span className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1.5">
                  Max Survivors (2–8 Players)
                </span>
                <div className="grid grid-cols-7 gap-1.5">
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMaxPlayers(n)}
                      className={`py-2 text-xs font-mono-hud font-bold border cursor-pointer ${
                        maxPlayers === n
                          ? 'bg-[#362614] border-[#d4a559] text-[#f5d08a]'
                          : 'bg-[#090c12] border-[#2d3546] text-[#9aa3b5]'
                      }`}
                    >
                      {n}P
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleCreate}
                className="w-full py-3 bg-[#a62626] hover:bg-[#c22f2f] border border-[#df5a56] text-white font-display font-bold uppercase tracking-[0.16em] text-xs cursor-pointer"
              >
                Create Room
              </button>
            </div>

            {/* Right: Join by Code & Public Room Browser */}
            <div className="bg-[#121620] border border-[#2a3242] p-5 flex flex-col justify-between space-y-5">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f2ede4] tracking-wide mb-3">
                  Join Room
                </h3>

                <form onSubmit={handleJoinSubmit} className="space-y-2 mb-5">
                  <div className="flex gap-2">
                    <label htmlFor="join-room-code" className="sr-only">
                      Room Code
                    </label>
                    <input
                      id="join-room-code"
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ENTER 6-CHAR CODE"
                      maxLength={8}
                      className="flex-1 bg-[#090c12] border border-[#364054] px-3 py-2 font-mono-hud text-sm uppercase tracking-widest text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#1f293b] hover:bg-[#2c3a54] border border-[#4a5b7a] text-xs font-semibold uppercase tracking-wider text-[#f2ede4] cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                  <input
                    id="join-room-password"
                    type="password"
                    value={joinPassword}
                    onChange={(e) => setJoinPassword(e.target.value)}
                    placeholder="Private room passcode (if required)"
                    maxLength={32}
                    className="w-full bg-[#090c12] border border-[#283142] px-3 py-1.5 text-xs text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                  />
                </form>

                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0]">
                    Public Room Browser ({rooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    aria-label="Refresh Room List"
                    className="flex items-center gap-1 text-xs text-[#b8c1d1] hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh
                  </button>
                </div>

                {rooms.length === 0 ? (
                  <div className="border border-dashed border-[#2b3344] bg-[#0a0d13] py-8 px-4 text-center text-xs text-[#7e8799]">
                    No public multiplayer rooms open right now. Create a public or private room on the left and invite friends online.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {rooms.map((r) => {
                      const joinable = r.phase === 'lobby' && r.playerCount < r.maxPlayers;
                      return (
                        <div
                          key={r.roomCode}
                          className="flex items-center justify-between bg-[#0a0d13] border border-[#262d3d] px-3.5 py-2.5"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-hud text-xs font-bold text-[#e5ba6a]">
                                {r.roomCode}
                              </span>
                              <span className="text-xs font-semibold text-[#f2ede4] truncate">
                                {r.roomName}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8d96a8] truncate">
                              Host: {r.hostName} · {r.levelName} · {r.playerCount}/{r.maxPlayers} ·{' '}
                              <span className="uppercase">{r.phase}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!joinable}
                            aria-label={`Join Room ${r.roomCode}`}
                            onClick={() => onJoinRoom(r.roomCode)}
                            className="px-3 py-1.5 bg-[#203329] hover:bg-[#2a4738] disabled:opacity-40 border border-[#3a634d] text-xs font-semibold uppercase tracking-wider text-[#a7f3d0] cursor-pointer disabled:cursor-not-allowed shrink-0"
                          >
                            {joinable ? 'Join' : r.phase === 'playing' ? 'Live' : 'Full'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
