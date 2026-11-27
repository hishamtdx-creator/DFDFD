import React, { useEffect, useState } from 'react';
import {
  LogIn,
  LogOut,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Edit3,
  Check,
  Zap,
  Sparkles,
  Wifi,
  WifiOff,
  MailCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LeaderboardRow, MatchHistoryRow, SurvivorProfile } from '../firebase/firebase';
import type { GraphicsQuality } from '../game/GameEngine';
import type { ConnectionState } from '../network/multiplayerClient';
import { CHARACTERS, getCharacterConfig } from '../shared/characters';
import { getLevelConfig, LEVELS, STAGES } from '../shared/levels';

interface TitleScreenProps {
  user: User | null;
  profile: SurvivorProfile | null;
  guestName: string;
  onChangeGuestName: (name: string) => void;
  onSaveCallsign: (name: string) => Promise<void>;
  onOpenAuth: (tab?: 'login' | 'signup') => void;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  selectedLevel: number;
  onSelectLevel: (levelId: number) => void;
  selectedCharacterId: string;
  onSelectCharacter: (characterId: string) => void;
  graphicsQuality: GraphicsQuality;
  onCycleGraphicsQuality: () => void;
  onQuickStart: () => void;
  onOpenLobby: () => void;
  muted: boolean;
  onToggleMute: () => void;
  connectionState: ConnectionState;
  latencyMs: number | null;
  leaderboard: LeaderboardRow[];
  matchHistory: MatchHistoryRow[];
  onLoadRecords: () => void;
  authError: string | null;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  user,
  profile,
  guestName,
  onChangeGuestName,
  onSaveCallsign,
  onOpenAuth,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  selectedLevel,
  onSelectLevel,
  selectedCharacterId,
  onSelectCharacter,
  graphicsQuality,
  onCycleGraphicsQuality,
  onQuickStart,
  onOpenLobby,
  muted,
  onToggleMute,
  connectionState,
  latencyMs,
  leaderboard,
  matchHistory,
  onLoadRecords,
  authError,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile?.displayName || guestName);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  useEffect(() => {
    setNameDraft(profile?.displayName || guestName);
  }, [profile?.displayName, guestName]);

  // Enter / Space starts directly when on Title Screen and not typing in an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (recordsOpen || editingName) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onQuickStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onQuickStart, recordsOpen, editingName]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (trimmed.length < 2) return;
    if (user) {
      await onSaveCallsign(trimmed);
    } else {
      onChangeGuestName(trimmed);
    }
    setEditingName(false);
  };

  const activeName = profile?.displayName || guestName;
  const gfxLabel =
    graphicsQuality === 'ultra' ? 'GFX: ULTRA' : graphicsQuality === 'high' ? 'GFX: HIGH' : 'GFX: PERF';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Left atmospheric shadow scrim over calm negative space; right side stays open to 3D school */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(5,7,11,0.92) 0%, rgba(5,7,11,0.72) 38%, rgba(5,7,11,0.18) 72%, rgba(5,7,11,0.35) 100%)',
        }}
      />

      {/* Top Utility Bar: Survivor Account, Online Status, Graphics Quality & Mute */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-5 sm:px-10 pt-4 sm:pt-5 pointer-events-auto flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          {user ? (
            <div className="flex items-center gap-3 bg-[#0e1118]/92 border border-[#2d3442] px-3.5 py-2 flex-wrap">
              {editingName ? (
                <form onSubmit={handleSaveName} className="flex items-center gap-2">
                  <label htmlFor="callsign-input" className="sr-only">
                    Survivor Callsign
                  </label>
                  <input
                    id="callsign-input"
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    minLength={2}
                    maxLength={24}
                    className="bg-[#07090d] border border-[#5e6a80] px-2 py-0.5 text-sm text-[#f2ede4] w-36 focus:outline-none focus:border-[#d4a559]"
                  />
                  <button
                    type="submit"
                    aria-label="Save Callsign"
                    className="p-1 text-[#6ee7b7] hover:text-white cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#f2ede4]">{activeName}</span>
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    aria-label="Edit Callsign"
                    className="text-[#8d96a8] hover:text-[#e8e3d9] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <span className="text-xs font-mono-hud text-[#b8a57a] border-l border-[#2d3442] pl-3">
                {profile?.escapes ?? 0} Escapes · Lvl {profile?.highestLevel ?? 1}
              </span>
              {!user.emailVerified && (
                <div className="flex items-center gap-2 border-l border-[#2d3442] pl-3">
                  <span className="text-[10px] font-mono-hud text-[#f5d08a] flex items-center gap-1">
                    <MailCheck className="w-3 h-3" /> Verify Email
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onResendVerification();
                      setVerifyNotice('Verification email sent!');
                    }}
                    className="text-[10px] underline text-[#93c5fd] hover:text-white cursor-pointer"
                  >
                    Resend
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onRefreshVerification();
                      setVerifyNotice(null);
                    }}
                    className="text-[10px] underline text-[#6ee7b7] hover:text-white cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="flex items-center gap-1 text-xs text-[#9ca3af] hover:text-[#f87171] border-l border-[#2d3442] pl-3 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="flex items-center gap-2 bg-[#141923]/95 hover:bg-[#1e2636] border border-[#4a576e] px-3.5 py-2 text-xs font-semibold tracking-wide text-[#f2ede4] transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#d9a650]" />
                Sign In / Create Account
              </button>
              <form
                onSubmit={handleSaveName}
                className="flex items-center gap-1.5 bg-[#0e1118]/90 border border-[#282e3b] px-2.5 py-1.5"
              >
                <label htmlFor="guest-callsign" className="text-[11px] uppercase tracking-wider text-[#8d96a8]">
                  Guest
                </label>
                <input
                  id="guest-callsign"
                  type="text"
                  value={guestName}
                  onChange={(e) => onChangeGuestName(e.target.value)}
                  maxLength={24}
                  placeholder="Survivor"
                  className="bg-transparent text-xs font-medium text-[#f2ede4] w-24 focus:outline-none border-b border-transparent focus:border-[#d4a559]"
                />
              </form>
            </div>
          )}
          {(authError || verifyNotice) && (
            <span
              className={`text-xs px-2.5 py-1 border ${
                authError
                  ? 'text-[#f87171] bg-[#2a1012]/95 border-[#7f1d1d]'
                  : 'text-[#86efac] bg-[#10291c]/95 border-[#2f855a]'
              }`}
            >
              {authError || verifyNotice}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 text-[10px] font-mono-hud uppercase border ${
              connectionState === 'connected'
                ? 'bg-[#0e1513]/90 border-[#284d3b] text-[#6ee7b7]'
                : 'bg-[#1c1012]/90 border-[#6e2427] text-[#fca5a5]'
            }`}
          >
            {connectionState === 'connected' ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <WifiOff className="w-3 h-3" />
            )}
            {connectionState === 'connected'
              ? latencyMs !== null
                ? `Online · ${latencyMs}ms`
                : 'Online'
              : 'Connecting'}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleGraphicsQuality();
            }}
            title="Cycle 3D Graphics Quality (Ultra / High / Performance)"
            className="flex items-center gap-1.5 bg-[#0e1118]/90 hover:bg-[#191f2b] border border-[#2d3442] px-2.5 py-2 text-[10px] sm:text-xs font-mono-hud uppercase text-[#d4a559] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {gfxLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              setRecordsOpen(true);
              onLoadRecords();
            }}
            className="flex items-center gap-1.5 bg-[#0e1118]/90 hover:bg-[#191f2b] border border-[#2d3442] px-3 py-2 text-xs font-semibold tracking-wider uppercase text-[#d8cfc0] cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#d9a650]" />
            Records
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="p-2 bg-[#0e1118]/90 hover:bg-[#191f2b] border border-[#2d3442] text-[#d8cfc0] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#e2554f]" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Left-Third Asymmetric Title Lockup & Menu */}
      <div className="relative z-10 px-6 sm:px-12 max-w-xl my-auto pointer-events-auto">
        {/* Bespoke inline SVG horror title plaque */}
        <svg
          viewBox="0 0 540 165"
          className="w-full max-w-[400px] sm:max-w-[440px] h-auto mb-3 sm:mb-4 drop-shadow-[0_8px_24px_rgba(0,0,0,0.95)]"
          role="img"
          aria-label="DON'T GET CAUGHT!"
        >
          {/* Distressed bronze/crimson rule lines & key emblem */}
          <line x1="2" y1="18" x2="170" y2="18" stroke="#9e2a2b" strokeWidth="2.5" />
          <circle cx="192" cy="18" r="7" fill="none" stroke="#d4a559" strokeWidth="2.2" />
          <line x1="199" y1="18" x2="230" y2="18" stroke="#d4a559" strokeWidth="2.2" />
          <line x1="216" y1="18" x2="216" y2="25" stroke="#d4a559" strokeWidth="2.2" />
          <line x1="224" y1="18" x2="224" y2="24" stroke="#d4a559" strokeWidth="2.2" />
          <line x1="246" y1="18" x2="430" y2="18" stroke="#475166" strokeWidth="1.2" />

          <text
            x="2"
            y="84"
            fill="#f0ebe1"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="900"
            fontSize="56"
            letterSpacing="4"
          >
            DON&apos;T GET
          </text>
          <text
            x="2"
            y="148"
            fill="#c93632"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="900"
            fontSize="64"
            letterSpacing="6"
          >
            CAUGHT!
          </text>
        </svg>

        {(() => {
          const curLvl = getLevelConfig(selectedLevel);
          const stageLevels = LEVELS.filter((l) => l.stageId === curLvl.stageId);
          const curChar = getCharacterConfig(selectedCharacterId);
          return (
            <div className="space-y-3 mb-4 sm:mb-5 max-w-md">
              {/* 10 Stages × 5 Levels (50 Playable Levels) Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="title-stage-select"
                    className="text-[10px] sm:text-[11px] font-mono-hud uppercase tracking-[0.16em] text-[#98a2b3]"
                  >
                    10 Stages · 50 Levels
                  </label>
                  <span className="text-[10px] font-mono-hud text-[#d4a559]">
                    5 Guns (7 Ammo) · {curLvl.medkitSpawnCount} Medkits · {curLvl.timeLimitSec}s
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <select
                    id="title-stage-select"
                    value={curLvl.stageId}
                    onChange={(e) => {
                      const nextStage = Number(e.target.value);
                      onSelectLevel((nextStage - 1) * 5 + 1);
                    }}
                    className="col-span-7 bg-[#0d1017]/95 border border-[#364054] px-2.5 py-2 text-xs sm:text-sm font-medium text-[#f2ede4] focus:outline-none focus:border-[#d4a559] cursor-pointer"
                  >
                    {STAGES.map((st) => (
                      <option key={st.stageId} value={st.stageId} className="bg-[#0d1017] text-[#f2ede4]">
                        {st.name}
                      </option>
                    ))}
                  </select>
                  <select
                    id="title-level-select"
                    aria-label="Select Level"
                    value={selectedLevel}
                    onChange={(e) => onSelectLevel(Number(e.target.value))}
                    className="col-span-5 bg-[#0d1017]/95 border border-[#364054] px-2.5 py-2 text-xs sm:text-sm font-mono-hud font-semibold text-[#f2ede4] focus:outline-none focus:border-[#d4a559] cursor-pointer"
                  >
                    {stageLevels.map((lvl) => (
                      <option key={lvl.id} value={lvl.id} className="bg-[#0d1017] text-[#f2ede4]">
                        Lvl {lvl.id} ({lvl.timeLimitSec}s)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 10 Playable Survivor Characters with Stamina & Active Powers */}
              <div className="bg-[#0c0f16]/94 border border-[#2f384a] p-2.5 sm:p-3">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="title-character-select"
                    className="text-[10px] sm:text-[11px] font-mono-hud uppercase tracking-[0.16em] text-[#98a2b3]"
                  >
                    Survivor (10 Characters)
                  </label>
                  <span className="text-[10px] font-mono-hud text-[#93c5fd]">
                    HP {curChar.maxHealth} · STAM {curChar.maxStamina}
                  </span>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-3.5 h-8 shrink-0 border border-white/25"
                    style={{ backgroundColor: curChar.color }}
                  />
                  <select
                    id="title-character-select"
                    value={curChar.id}
                    onChange={(e) => onSelectCharacter(e.target.value)}
                    className="flex-1 bg-[#080b10] border border-[#364054] px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[#f2ede4] focus:outline-none focus:border-[#d4a559] cursor-pointer"
                  >
                    {CHARACTERS.map((c, idx) => (
                      <option key={c.id} value={c.id} className="bg-[#0d1017] text-[#f2ede4]">
                        {idx + 1}. {c.name} — {c.role}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-start gap-1.5 text-[11px] leading-snug text-[#cdd5e3]">
                  <Zap className="w-3.5 h-3.5 text-[#f0c259] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#f0c259] font-mono-hud uppercase">{curChar.powerName} [R]:</strong>{' '}
                    {curChar.powerDescription}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Primary Menu CTAs (<= 3 actions) */}
        <div className="flex flex-col sm:flex-row gap-3 max-w-md">
          <button
            type="button"
            data-start="true"
            onClick={onQuickStart}
            className="flex-1 py-3 sm:py-3.5 px-6 bg-[#a62626] hover:bg-[#c22f2f] border border-[#df5a56] text-[#fff8f0] font-display font-bold tracking-[0.16em] uppercase text-sm transition-colors cursor-pointer shadow-[0_6px_22px_rgba(166,38,38,0.45)]"
          >
            Enter School
          </button>
          <button
            type="button"
            onClick={onOpenLobby}
            className="flex-1 py-3 sm:py-3.5 px-5 bg-[#121620]/95 hover:bg-[#1b2232] border border-[#4a566d] text-[#ece6dc] font-semibold tracking-[0.12em] uppercase text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#d4a559]" />
            Multiplayer (2–8)
          </button>
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Control Hint Line */}
      <div className="relative z-10 px-6 sm:px-12 pb-4 sm:pb-5">
        <p className="font-mono-hud text-[10px] sm:text-xs tracking-wider text-[#9ba3b4] hud-text-shadow">
          WASD Move · Shift Sprint · C Crouch · Space Jump · F Light · Click/G Fire (7 Ammo) · R Power · E Interact · Esc Pause
        </p>
      </div>

      {/* Leaderboard & Personal Match History Modal */}
      {recordsOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 pointer-events-auto">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-[#0e1118] border border-[#3a4254] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#252b38] pb-3 mb-5">
              <h2 className="font-display text-xl font-bold tracking-wider text-[#f2ede4]">
                Survivor Records
              </h2>
              <button
                type="button"
                onClick={() => setRecordsOpen(false)}
                className="px-3 py-1 text-xs uppercase tracking-wider bg-[#1a1f2b] hover:bg-[#262e40] text-[#d8cfc0] cursor-pointer"
              >
                Close
              </button>
            </div>

            {!user ? (
              <div className="py-8 text-center">
                <p className="text-sm text-[#a6aebd] mb-4">
                  Sign in or create an account to save your escapes, unlock career stats, and appear on the global survivor leaderboard.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRecordsOpen(false);
                    onOpenAuth('login');
                  }}
                  className="px-5 py-2.5 bg-[#a62626] hover:bg-[#c22f2f] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Sign In / Create Account
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#d4a559] mb-3">
                    Top Survivors
                  </h3>
                  {leaderboard.length === 0 ? (
                    <p className="text-xs text-[#8d96a8]">No escapes recorded yet. Be the first to survive!</p>
                  ) : (
                    <div className="space-y-2">
                      {leaderboard.map((row, idx) => (
                        <div
                          key={row.uid}
                          className="flex items-center justify-between bg-[#141822] border border-[#232a38] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[#f2ede4]">
                            #{idx + 1} {row.displayName}
                          </span>
                          <span className="font-mono-hud text-[#b8a57a]">
                            {row.escapes} Esc · Lvl {row.highestLevel}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#9ba3b4] mb-3">
                    Your Recent Matches
                  </h3>
                  {matchHistory.length === 0 ? (
                    <p className="text-xs text-[#8d96a8]">Complete a match to log your survival history.</p>
                  ) : (
                    <div className="space-y-2">
                      {matchHistory.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between bg-[#141822] border border-[#232a38] px-3 py-2 text-xs"
                        >
                          <div>
                            <span
                              className={
                                m.outcome === 'escaped'
                                  ? 'font-bold text-[#4ade80] uppercase'
                                  : 'font-bold text-[#f87171] uppercase'
                              }
                            >
                              {m.outcome}
                            </span>
                            <span className="text-[#9ba3b4] ml-2">Lvl {m.level}</span>
                          </div>
                          <span className="font-mono-hud text-[#c5ccd9]">
                            {m.keysCollected}/5 Keys · {m.generatorsActivated}/3 Gen · {m.durationSec}s
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
