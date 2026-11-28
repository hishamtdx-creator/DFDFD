import React, { useEffect, useState } from 'react';
import {
  LogIn,
  LogOut,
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
  ShoppingBag,
  Lock,
  User as UserIcon,
  ShieldCheck,
  Coins,
  Gem,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SurvivorProfile } from '../firebase/firebase';
import type { GraphicsQuality } from '../game/GameEngine';
import type { ConnectionState } from '../network/multiplayerClient';
import { getCharacterConfig } from '../shared/characters';
import { getLevelConfig, LEVELS, STAGES } from '../shared/levels';
import { computeLevelFromXp, type ReleaseFeatureFlags } from '../shared/shopCatalog';

interface TitleScreenProps {
  user: User | null;
  profile: SurvivorProfile | null;
  isAdmin: boolean;
  adminPreviewMode: boolean;
  releaseFlags: ReleaseFeatureFlags;
  anyModalOpen: boolean;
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
  graphicsQuality: GraphicsQuality;
  onCycleGraphicsQuality: () => void;
  onQuickStart: () => void;
  onOpenLobby: () => void;
  onOpenCharacters: () => void;
  onOpenShop: () => void;
  onOpenProfile: () => void;
  onOpenAdmin: () => void;
  muted: boolean;
  onToggleMute: () => void;
  connectionState: ConnectionState;
  latencyMs: number | null;
  authError: string | null;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  user,
  profile,
  isAdmin,
  adminPreviewMode,
  releaseFlags,
  anyModalOpen,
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
  graphicsQuality,
  onCycleGraphicsQuality,
  onQuickStart,
  onOpenLobby,
  onOpenCharacters,
  onOpenShop,
  onOpenProfile,
  onOpenAdmin,
  muted,
  onToggleMute,
  connectionState,
  latencyMs,
  authError,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile?.displayName || guestName);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  useEffect(() => {
    setNameDraft(profile?.displayName || guestName);
  }, [profile?.displayName, guestName]);

  // Enter / Space starts directly when on Title Screen and no modal/input is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (anyModalOpen || editingName) return;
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
  }, [onQuickStart, anyModalOpen, editingName]);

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
  const shopLive = releaseFlags.shopEnabled || (isAdmin && adminPreviewMode);
  const powersLive = releaseFlags.characterPowersEnabled || (isAdmin && adminPreviewMode);
  const xpInfo = computeLevelFromXp(profile?.xp ?? 0);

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

      {/* Top Utility Bar: Survivor Account, Wallet, Shop, Profile, Admin, Graphics & Mute */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-9 pt-4 sm:pt-5 pointer-events-auto flex-wrap">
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
                  <span className="text-[10px] font-mono-hud text-[#93c5fd]">
                    Lv.{xpInfo.level}
                  </span>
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
              <div className="flex items-center gap-2.5 border-l border-[#2d3442] pl-3 text-xs font-mono-hud">
                <span className="inline-flex items-center gap-1 text-[#f5d08a]" title="Coins">
                  <Coins className="w-3.5 h-3.5 text-[#f0c259]" />
                  {(profile?.coins ?? 0).toLocaleString()}
                </span>
                <span className="inline-flex items-center gap-1 text-[#d8b4fe]" title="Gems">
                  <Gem className="w-3.5 h-3.5 text-[#c084fc]" />
                  {(profile?.gems ?? 0).toLocaleString()}
                </span>
              </div>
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

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-2 text-[10px] font-mono-hud uppercase border ${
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
            onClick={onOpenShop}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold tracking-wider uppercase border cursor-pointer ${
              shopLive
                ? 'bg-[#261d0e]/95 hover:bg-[#352812] border-[#a87e34] text-[#f5d08a]'
                : 'bg-[#0e1118]/90 hover:bg-[#191f2b] border-[#2d3442] text-[#a6aebd]'
            }`}
          >
            {shopLive ? (
              <ShoppingBag className="w-3.5 h-3.5 text-[#f0c259]" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#8f99ad]" />
            )}
            Shop
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-1.5 bg-[#0e1118]/90 hover:bg-[#191f2b] border border-[#2d3442] px-3 py-2 text-xs font-semibold tracking-wider uppercase text-[#d8cfc0] cursor-pointer"
          >
            <UserIcon className="w-3.5 h-3.5 text-[#d9a650]" />
            Profile
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex items-center gap-1.5 bg-[#261a0e]/95 hover:bg-[#362514] border border-[#d4a559] px-3 py-2 text-xs font-mono-hud font-bold tracking-wider uppercase text-[#f5d08a] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleGraphicsQuality();
            }}
            title="Cycle 3D Graphics Quality (Ultra / High / Performance)"
            className="hidden sm:flex items-center gap-1.5 bg-[#0e1118]/90 hover:bg-[#191f2b] border border-[#2d3442] px-2.5 py-2 text-[10px] sm:text-xs font-mono-hud uppercase text-[#d4a559] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {gfxLabel}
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
          className="w-full max-w-[390px] sm:max-w-[430px] h-auto mb-3 sm:mb-4 drop-shadow-[0_8px_24px_rgba(0,0,0,0.95)]"
          role="img"
          aria-label="DON'T GET CAUGHT!"
        >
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

              {/* Selected Survivor Card -> Opens Full 3D Character Selection Modal */}
              <button
                type="button"
                onClick={onOpenCharacters}
                className="w-full text-left bg-[#0c0f16]/94 hover:bg-[#131825] border border-[#343f54] hover:border-[#d4a559] p-3 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-7 shrink-0 border border-white/25"
                      style={{ backgroundColor: curChar.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-hud uppercase tracking-[0.16em] text-[#d4a559]">
                        {curChar.archetype}
                      </div>
                      <div className="text-sm font-bold text-[#f2ede4] truncate">
                        {curChar.name}
                      </div>
                    </div>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-mono-hud uppercase text-[#93c5fd] group-hover:text-white shrink-0">
                    Characters <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="space-y-1 pt-1.5 border-t border-[#1e2636]">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#cdd5e3]">
                    <span className="flex items-center gap-1.5 truncate">
                      <Zap className="w-3.5 h-3.5 text-[#f0c259] shrink-0" />
                      <strong className="text-[#f0c259] font-mono-hud uppercase">
                        {curChar.powerName}
                      </strong>
                      {!powersLive && (
                        <span className="text-[9px] font-mono-hud uppercase text-[#8f99ad]">
                          (Paused)
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] font-mono-hud text-[#9ba5b8] shrink-0">
                      HP {curChar.maxHealth} · STAM {curChar.maxStamina}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-hud text-[#fca5a5] truncate">
                    <AlertTriangle className="w-3 h-3 text-[#f87171] shrink-0" />
                    <span className="truncate">
                      Weakness: {curChar.weaknessName} ({curChar.weaknessShort})
                    </span>
                  </div>
                </div>
              </button>
            </div>
          );
        })()}

        {/* Primary Menu CTAs */}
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

        {!releaseFlags.publicLaunched && (
          <p className="mt-3 text-[11px] font-mono-hud text-[#9ba5b8] max-w-md">
            {isAdmin && adminPreviewMode
              ? 'Admin QA Test Mode Active — Shop & Character Powers unlocked for your session.'
              : releaseFlags.announcement}
          </p>
        )}
      </div>

      {/* Bottom Safe-Margin Single Flat Control Hint Line */}
      <div className="relative z-10 px-6 sm:px-12 pb-4 sm:pb-5">
        <p className="font-mono-hud text-[10px] sm:text-xs tracking-wider text-[#9ba3b4] hud-text-shadow">
          WASD Move · Shift Sprint · C Crouch · Space Jump · F Light · Click/G Fire · R Power · B Emote · E Interact · Esc Pause
        </p>
      </div>
    </div>
  );
};

