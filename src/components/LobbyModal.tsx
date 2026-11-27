import React, { useState } from 'react';
import { Copy, Check, RefreshCw, Users, ShieldCheck, ArrowLeft, Play, Zap } from 'lucide-react';
import { CHARACTERS, getCharacterConfig } from '../shared/characters';
import { getLevelConfig, LEVELS, STAGES } from '../shared/levels';
import type { RoomSnapshot, RoomSummary } from '../shared/types';

interface LobbyModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  selectedCharacterId: string;
  onSelectCharacter: (characterId: string) => void;
  playerId: string | null;
  rooms: RoomSummary[];
  currentRoom: RoomSnapshot | null;
  errorMessage: string | null;
  onRefreshRooms: () => void;
  onCreateRoom: (levelId: number, maxPlayers: number) => void;
  onJoinRoom: (roomCode: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onSetLevel: (levelId: number) => void;
  onStartMatch: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  open,
  onClose,
  playerName,
  onChangePlayerName,
  selectedCharacterId,
  onSelectCharacter,
  playerId,
  rooms,
  currentRoom,
  errorMessage,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onSetLevel,
  onStartMatch,
}) => {
  const [createLevel, setCreateLevel] = useState(1);
  const [maxPlayers, setMaxPlayers] = useState(5);
  const [joinCode, setJoinCode] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
    onJoinRoom(code);
  };

  const handleCreate = () => {
    if (playerName.trim().length < 2) {
      setValidationError('Survivor name must be at least 2 characters.');
      return;
    }
    setValidationError(null);
    onCreateRoom(createLevel, maxPlayers);
  };

  const handleCopyCode = async () => {
    if (!currentRoom) return;
    try {
      await navigator.clipboard.writeText(currentRoom.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/90 p-4">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#0d1017] border border-[#343d4f] shadow-2xl p-5 sm:p-7">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#232a38] pb-4 mb-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wider text-[#f2ede4]">
              {currentRoom ? `Room ${currentRoom.roomCode}` : 'Multiplayer Lobby'}
            </h2>
            <p className="text-xs text-[#949db0] mt-0.5">
              {currentRoom
                ? 'Share the room code so 2–5 players can join and survive together in real time.'
                : 'Create a room or join an active school lobby with up to 5 survivors.'}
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
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Room Code Card */}
              <div className="bg-[#121620] border border-[#2b3344] p-4 flex flex-col justify-between">
                <span className="text-[11px] font-mono-hud uppercase tracking-widest text-[#8f99ad]">
                  Room Code
                </span>
                <div className="flex items-center justify-between mt-2">
                  <span className="font-mono-hud text-2xl font-bold tracking-[0.22em] text-[#e5ba6a]">
                    {currentRoom.roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    aria-label="Copy Room Code"
                    className="p-2 bg-[#1c2231] hover:bg-[#283145] border border-[#3a455c] text-[#e8e3d9] cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#4ade80]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Stage & Level Selection Card (10 Stages × 5 Levels = 50 Levels) */}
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
                        Stage &amp; Level ({isHost ? 'Host Can Change' : 'Chosen by Host'})
                      </label>
                      <span className="text-[10px] font-mono-hud text-[#d4a559]">
                        {roomLvl.medkitSpawnCount} Medkits · {roomLvl.monsterAttackDamage} DMG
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
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#d8cfc0] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#f0c259]" />
                  Select Your Survivor (10 Characters)
                </h3>
                <span className="text-[11px] font-mono-hud text-[#93c5fd]">
                  {(() => {
                    const c = getCharacterConfig(localPlayer?.characterId ?? selectedCharacterId);
                    return `${c.name} · HP ${c.maxHealth} · STAM ${c.maxStamina} · ${c.powerName}`;
                  })()}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {CHARACTERS.map((c) => {
                  const active = (localPlayer?.characterId ?? selectedCharacterId) === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectCharacter(c.id)}
                      className={`text-left px-2.5 py-2 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1c2333] border-[#d4a559] text-[#fff8eb]'
                          : 'bg-[#090c12] border-[#252d3d] hover:border-[#44516b] text-[#b9c2d3]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-xs font-semibold truncate">{c.name.split(' ')[0]}</span>
                      </div>
                      <div className="text-[10px] font-mono-hud text-[#8f99ad] truncate mt-0.5">
                        {c.role}
                      </div>
                      <div className="text-[9px] font-mono-hud text-[#f0c259] truncate mt-0.5">
                        {c.powerName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Connected Survivors List */}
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
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#f2ede4] truncate">
                              {p.name}
                              {p.id === playerId ? ' (You)' : ''}
                            </span>
                            {p.isHost && (
                              <span className="text-[10px] font-mono-hud uppercase px-1.5 py-0.5 bg-[#2b2214] border border-[#735827] text-[#e5ba6a]">
                                Host
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono-hud text-[#8f99ad] truncate">
                            {pChar.name} · {pChar.powerName} (HP {pChar.maxHealth} / STAM {pChar.maxStamina})
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono-hud uppercase shrink-0 ml-2 ${
                          p.ready ? 'text-[#4ade80]' : 'text-[#8f99ad]'
                        }`}
                      >
                        {p.ready ? 'Ready' : 'Waiting'}
                      </span>
                    </div>
                  );
                })}
                {Array.from({ length: Math.max(0, currentRoom.maxPlayers - currentRoom.players.length) }).map(
                  (_, idx) => (
                    <div
                      key={`open-${idx}`}
                      className="flex items-center justify-center bg-[#080a0f] border border-dashed border-[#242a38] px-3.5 py-2.5 text-xs text-[#596275]"
                    >
                      Open Survivor Slot — Share code {currentRoom.roomCode}
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Room Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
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
                    Start Match
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Room Creation & Browser View */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Create Room */}
            <div className="bg-[#121620] border border-[#2a3242] p-5 space-y-4">
              <h3 className="font-display text-lg font-bold text-[#f2ede4] tracking-wide">
                Create Multiplayer Room
              </h3>

              <div>
                <label
                  htmlFor="lobby-callsign"
                  className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1.5"
                >
                  Survivor Callsign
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

              {(() => {
                const cLvl = getLevelConfig(createLevel);
                const cStageLevels = LEVELS.filter((l) => l.stageId === cLvl.stageId);
                const curChar = getCharacterConfig(selectedCharacterId);
                return (
                  <>
                    <div>
                      <label
                        htmlFor="create-stage"
                        className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1.5"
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
                        className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1.5"
                      >
                        Survivor Character (HP {curChar.maxHealth} · STAM {curChar.maxStamina})
                      </label>
                      <select
                        id="create-character"
                        value={curChar.id}
                        onChange={(e) => onSelectCharacter(e.target.value)}
                        className="w-full bg-[#090c12] border border-[#364054] px-3 py-2 text-sm text-[#f2ede4]"
                      >
                        {CHARACTERS.map((c, idx) => (
                          <option key={c.id} value={c.id}>
                            {idx + 1}. {c.name} — {c.role} ({c.powerName})
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                );
              })()}

              <div>
                <span className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0] mb-1.5">
                  Max Survivors (2–5)
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {[2, 3, 4, 5].map((n) => (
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
                      {n} Players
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

            {/* Right: Join by Code & Live Room Directory */}
            <div className="bg-[#121620] border border-[#2a3242] p-5 flex flex-col justify-between space-y-5">
              <div>
                <h3 className="font-display text-lg font-bold text-[#f2ede4] tracking-wide mb-3">
                  Join Existing Room
                </h3>

                <form onSubmit={handleJoinSubmit} className="flex gap-2 mb-5">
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
                    Join Code
                  </button>
                </form>

                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-mono-hud uppercase tracking-wider text-[#949db0]">
                    Active Open Rooms ({rooms.length})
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
                    No active multiplayer rooms right now. Create a room on the left and share its code with friends.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {rooms.map((r) => {
                      const joinable = r.phase === 'lobby' && r.playerCount < r.maxPlayers;
                      return (
                        <div
                          key={r.roomCode}
                          className="flex items-center justify-between bg-[#0a0d13] border border-[#262d3d] px-3.5 py-2.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-hud text-sm font-bold text-[#e5ba6a]">
                                {r.roomCode}
                              </span>
                              <span className="text-xs text-[#d8cfc0]">{r.hostName}</span>
                            </div>
                            <div className="text-[11px] text-[#8d96a8]">
                              {r.levelName} · {r.playerCount}/{r.maxPlayers} Survivors ·{' '}
                              <span className="uppercase">{r.phase}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!joinable}
                            aria-label={`Join Room ${r.roomCode}`}
                            onClick={() => onJoinRoom(r.roomCode)}
                            className="px-3 py-1.5 bg-[#203329] hover:bg-[#2a4738] disabled:opacity-40 border border-[#3a634d] text-xs font-semibold uppercase tracking-wider text-[#a7f3d0] cursor-pointer disabled:cursor-not-allowed"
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
        )}
      </div>
    </div>
  );
};
