import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Gem,
  Shield,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LeaderboardRow, MatchHistoryRow, SurvivorProfile } from '../firebase/firebase';
import { getCharacterConfig } from '../shared/characters';
import { ACHIEVEMENTS, computeLevelFromXp, getShopItemById } from '../shared/shopCatalog';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  profile: SurvivorProfile | null;
  leaderboard: LeaderboardRow[];
  matchHistory: MatchHistoryRow[];
  onOpenAuth: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  onClose,
  user,
  profile,
  leaderboard,
  matchHistory,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<'overview' | 'achievements' | 'records'>('overview');

  if (!open) return null;

  const xpInfo = computeLevelFromXp(profile?.xp ?? 0);
  const selectedChar = getCharacterConfig(profile?.selectedCharacterId);
  const skinItem = getShopItemById(profile?.equippedSkinId);
  const flashItem = getShopItemById(profile?.equippedFlashlightId);
  const emoteItem = getShopItemById(profile?.equippedEmoteId);
  const vfxItem = getShopItemById(profile?.equippedPowerVfxId);
  const wins = profile?.escapes ?? 0;
  const losses = profile?.losses ?? Math.max(0, (profile?.gamesPlayed ?? 0) - wins);
  const winRate =
    profile && profile.gamesPlayed > 0
      ? Math.round((wins / profile.gamesPlayed) * 100)
      : 0;
  const unlockedSet = new Set(profile?.achievements ?? []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060a]/90 p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#0d1017] border border-[#3a4357] shadow-2xl p-5 sm:p-7">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#252c3b] pb-4 mb-5">
          <div className="flex items-center gap-3">
            <UserIcon className="w-5 h-5 text-[#d4a559]" />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wider text-[#f2ede4]">
                {user && profile ? profile.displayName : 'Survivor Profile & Records'}
              </h2>
              {user && profile && (
                <div className="text-xs font-mono-hud text-[#94a3b8]">
                  Level {xpInfo.level} Survivor · {profile.xp.toLocaleString()} Total XP
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile"
            className="flex items-center gap-1 px-3 py-1.5 bg-[#181e2c] hover:bg-[#242d40] border border-[#354056] text-xs font-semibold uppercase tracking-wider text-[#dcd5c8] cursor-pointer"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>

        {!user || !profile ? (
          <div className="py-10 text-center space-y-4">
            <p className="text-sm text-[#a6aebd] max-w-md mx-auto">
              Sign in or create a free survivor account to track your Level, XP, Coins, Gems,
              unlocked cosmetics, Achievements, and global escape rankings.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="px-6 py-2.5 bg-[#a62626] hover:bg-[#c22f2f] border border-[#df5a56] text-white text-xs font-semibold uppercase tracking-widest cursor-pointer"
            >
              Sign In / Create Account
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Level XP Bar + Wallets */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-7 bg-[#121723] border border-[#293245] p-4">
                <div className="flex items-center justify-between text-xs font-mono-hud mb-1.5">
                  <span className="text-[#f2ede4] font-bold">LEVEL {xpInfo.level}</span>
                  <span className="text-[#93c5fd]">
                    {xpInfo.currentLevelXp} / {xpInfo.nextLevelXp} XP to Level {xpInfo.level + 1}
                  </span>
                </div>
                <div className="h-2.5 bg-[#090c12] border border-[#2c364d] overflow-hidden">
                  <div
                    className="h-full bg-[#4ea1e8]"
                    style={{ width: `${xpInfo.progressPct}%` }}
                  />
                </div>
              </div>

              <div className="md:col-span-5 grid grid-cols-2 gap-3">
                <div className="bg-[#18140c] border border-[#5c4821] p-3.5 flex flex-col justify-between">
                  <span className="text-[10px] font-mono-hud uppercase text-[#b8a57a] flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-[#f0c259]" /> Coins
                  </span>
                  <span className="font-mono-hud text-xl font-bold text-[#f5d08a] mt-1">
                    {profile.coins.toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#161024] border border-[#59358c] p-3.5 flex flex-col justify-between">
                  <span className="text-[10px] font-mono-hud uppercase text-[#c4b5fd] flex items-center gap-1">
                    <Gem className="w-3.5 h-3.5 text-[#c084fc]" /> Gems
                  </span>
                  <span className="font-mono-hud text-xl font-bold text-[#e9d5ff] mt-1">
                    {profile.gems.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-[#232b3c] pb-3">
              {[
                { id: 'overview', label: 'Career & Loadout', icon: <Shield className="w-3.5 h-3.5" /> },
                {
                  id: 'achievements',
                  label: `Achievements (${unlockedSet.size}/${ACHIEVEMENTS.length})`,
                  icon: <Award className="w-3.5 h-3.5" />,
                },
                { id: 'records', label: 'Leaderboard & History', icon: <Trophy className="w-3.5 h-3.5" /> },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as 'overview' | 'achievements' | 'records')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 border text-xs font-mono-hud uppercase tracking-wider cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#2a1f0f] border-[#d4a559] text-[#f5d08a] font-bold'
                      : 'bg-[#111520] border-[#262f42] text-[#9aa4b8] hover:text-white'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'overview' && (
              <div className="space-y-5">
                {/* Match Statistics */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-center">
                  {[
                    { label: 'Wins / Escapes', val: String(wins), color: '#4ade80' },
                    { label: 'Losses', val: String(losses), color: '#f87171' },
                    { label: 'Win Rate', val: `${winRate}%`, color: '#f5d08a' },
                    { label: 'Keys Found', val: String(profile.keysFound), color: '#f0c259' },
                    { label: 'Generators', val: String(profile.generatorsFixed), color: '#fb923c' },
                    { label: 'Highest Lvl', val: `${profile.highestLevel}/50`, color: '#93c5fd' },
                  ].map((s) => (
                    <div key={s.label} className="bg-[#121723] border border-[#273044] p-3">
                      <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">{s.label}</div>
                      <div className="font-mono-hud text-lg font-bold mt-0.5" style={{ color: s.color }}>
                        {s.val}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Equipped Loadout & Owned Items */}
                <div className="bg-[#121723] border border-[#273044] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#d4a559]">
                      Active Loadout &amp; Locker ({profile.ownedItemIds.length} Owned Items)
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                    <div className="bg-[#0a0d14] border border-[#242c3d] p-2.5">
                      <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Character</div>
                      <div className="font-semibold text-[#f2ede4] mt-0.5">{selectedChar.name}</div>
                      <div className="text-[10px] text-[#d4a559]">{selectedChar.archetype}</div>
                    </div>
                    <div className="bg-[#0a0d14] border border-[#242c3d] p-2.5">
                      <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Outfit Skin</div>
                      <div className="font-semibold text-[#f2ede4] mt-0.5">{skinItem?.name ?? 'Academy Standard'}</div>
                    </div>
                    <div className="bg-[#0a0d14] border border-[#242c3d] p-2.5">
                      <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Flashlight</div>
                      <div className="font-semibold text-[#f2ede4] mt-0.5">{flashItem?.name ?? 'Classic Halogen'}</div>
                    </div>
                    <div className="bg-[#0a0d14] border border-[#242c3d] p-2.5">
                      <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Emote [B]</div>
                      <div className="font-semibold text-[#f2ede4] mt-0.5">{emoteItem?.name ?? 'Squad Salute'}</div>
                    </div>
                    <div className="bg-[#0a0d14] border border-[#242c3d] p-2.5">
                      <div className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">Power VFX</div>
                      <div className="font-semibold text-[#f2ede4] mt-0.5">{vfxItem?.name ?? 'Standard Pulse'}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'achievements' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ACHIEVEMENTS.map((ach) => {
                  const done = unlockedSet.has(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`p-3.5 border flex items-start justify-between gap-3 ${
                        done
                          ? 'bg-[#10231a] border-[#2f855a]'
                          : 'bg-[#111520] border-[#262f42]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          {done && <CheckCircle2 className="w-4 h-4 text-[#4ade80]" />}
                          <span className="text-sm font-bold text-[#f2ede4]">{ach.title}</span>
                        </div>
                        <p className="text-xs text-[#9aa4b8] mt-1">{ach.description}</p>
                      </div>
                      <div className="text-right shrink-0 font-mono-hud text-[11px]">
                        <div className="text-[#d8b4fe]">+{ach.gemReward} Gems</div>
                        <div className="text-[#f5d08a]">+{ach.coinReward} Coins</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'records' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#d4a559] mb-2.5">
                    Top Survivors
                  </h3>
                  {leaderboard.length === 0 ? (
                    <p className="text-xs text-[#8d96a8]">No escapes recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {leaderboard.map((row, idx) => (
                        <div
                          key={row.uid}
                          className="flex items-center justify-between bg-[#131824] border border-[#242c3d] px-3 py-2 text-xs"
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
                  <h3 className="text-xs font-mono-hud uppercase tracking-widest text-[#9ba3b4] mb-2.5">
                    Recent Matches
                  </h3>
                  {matchHistory.length === 0 ? (
                    <p className="text-xs text-[#8d96a8]">Complete a match to log history.</p>
                  ) : (
                    <div className="space-y-2">
                      {matchHistory.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between bg-[#131824] border border-[#242c3d] px-3 py-2 text-xs"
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
        )}
      </div>
    </div>
  );
};
