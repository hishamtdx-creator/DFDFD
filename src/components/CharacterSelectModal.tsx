import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Lock,
  ShoppingBag,
  Sparkles,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTERS, CORE_CHARACTER_IDS, getCharacterConfig } from '../shared/characters';
import {
  getCharacterShopItem,
  isCharacterUnlocked,
  type ReleaseFeatureFlags,
} from '../shared/shopCatalog';
import { CharacterPreview3D } from './CharacterPreview3D';

interface CharacterSelectModalProps {
  open: boolean;
  onClose: () => void;
  selectedCharacterId: string;
  ownedItemIds: string[];
  equippedSkinId: string;
  equippedFlashlightId: string;
  equippedEmoteId: string;
  equippedPowerVfxId: string;
  releaseFlags: ReleaseFeatureFlags;
  adminPreviewMode: boolean;
  onSelectCharacter: (characterId: string) => void;
  onOpenShopForCharacter: (characterId: string) => void;
}

const CORE_ARCHETYPE_IDS: string[] = [...CORE_CHARACTER_IDS];

export const CharacterSelectModal: React.FC<CharacterSelectModalProps> = ({
  open,
  onClose,
  selectedCharacterId,
  ownedItemIds,
  equippedSkinId,
  equippedFlashlightId,
  equippedEmoteId,
  equippedPowerVfxId,
  releaseFlags,
  adminPreviewMode,
  onSelectCharacter,
  onOpenShopForCharacter,
}) => {
  const [inspectId, setInspectId] = useState<string>(selectedCharacterId);
  const [previewMode, setPreviewMode] = useState<'idle' | 'power' | 'emote'>('idle');

  const orderedCharacters = useMemo(() => {
    const core = CORE_ARCHETYPE_IDS.map((id) => CHARACTERS.find((c) => c.id === id)).filter(Boolean);
    const extras = CHARACTERS.filter((c) => !CORE_ARCHETYPE_IDS.includes(c.id));
    return [...core, ...extras] as typeof CHARACTERS;
  }, []);

  if (!open) return null;

  const inspected = getCharacterConfig(inspectId);
  const shopItem = getCharacterShopItem(inspected.id);
  const isDisabledByAdmin = Boolean(
    shopItem && releaseFlags.disabledItemIds.includes(shopItem.id)
  );
  const shopActive = releaseFlags.shopEnabled || adminPreviewMode;
  const powersActive = releaseFlags.characterPowersEnabled || adminPreviewMode;
  // Before public launch (when shop isn't live), non-starter characters show as unlockable preview
  // while starter characters are always unlocked; if adminPreviewMode is on, check ownedItemIds cleanly.
  const unlocked = !isDisabledByAdmin && isCharacterUnlocked(inspected.id, ownedItemIds);
  const isSelected = selectedCharacterId === inspected.id;

  const sprintTotal = 6.9 + inspected.sprintSpeedBonus;
  const stealthScore = Math.max(
    18,
    Math.min(100, Math.round((1 / (inspected.noiseMult * inspected.visionMult)) * 68))
  );
  const statPct = {
    health: Math.min(100, Math.round((inspected.maxHealth / 130) * 100)),
    stamina: Math.min(100, Math.round((inspected.maxStamina / 165) * 100)),
    sprint: Math.min(100, Math.round(((sprintTotal - 5.8) / 2.2) * 100)),
    repair: Math.min(100, Math.round((inspected.repairSpeedMult / 1.45) * 100)),
    stealth: stealthScore,
    battery: Math.min(100, Math.round((1 / inspected.batteryDrainMult / 1.4) * 100)),
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060a]/92 p-3 sm:p-5">
      <div className="w-full max-w-6xl max-h-[94vh] overflow-y-auto bg-[#0c0f16] border border-[#343e52] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-3 border-b border-[#222938]">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#f2ede4]">
              Survivor Roster · Powers &amp; Weaknesses
            </h2>
            <p className="text-xs text-[#949db0] mt-0.5">
              All 6 Core Classes Unlocked &amp; Balanced · Every survivor carries one unique active Power and one gameplay Weakness.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Character Select"
            className="flex items-center gap-1.5 px-3 py-2 bg-[#161c28] hover:bg-[#222a3c] border border-[#333d52] text-xs font-semibold uppercase tracking-wider text-[#dcd5c8] cursor-pointer"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>

        {/* Main 2-Column Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5">
          {/* Left: Character Grid (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono-hud uppercase tracking-[0.18em] text-[#d4a559]">
                Core Classes &amp; Specialists ({orderedCharacters.length})
              </span>
              {!powersActive && (
                <span className="text-[10px] font-mono-hud uppercase text-[#f0c259] border border-[#614a22] bg-[#21190c] px-2 py-0.5">
                  Powers Locked Until Official Launch
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {orderedCharacters.map((c) => {
                const item = getCharacterShopItem(c.id);
                const disabled = Boolean(item && releaseFlags.disabledItemIds.includes(item.id));
                const owned = !disabled && isCharacterUnlocked(c.id, ownedItemIds);
                const activeInspect = c.id === inspected.id;
                const equipped = c.id === selectedCharacterId;

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setInspectId(c.id)}
                    className={`text-left p-3 border transition-colors cursor-pointer ${
                      activeInspect
                        ? 'bg-[#171e2d] border-[#d4a559] shadow-[0_0_0_1px_rgba(212,165,89,0.35)]'
                        : 'bg-[#10141e] border-[#252d3e] hover:border-[#43506b]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-9 shrink-0 border border-white/20"
                          style={{ backgroundColor: c.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono-hud uppercase tracking-widest text-[#d4a559] truncate">
                            {c.archetype}
                          </div>
                          <div className="text-sm font-bold text-[#f2ede4] truncate">{c.name}</div>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {equipped ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-hud uppercase bg-[#122b1e] border border-[#2f855a] text-[#6ee7b7]">
                            <Check className="w-3 h-3" /> Active
                          </span>
                        ) : owned ? (
                          <span className="text-[10px] font-mono-hud uppercase text-[#8f99ad]">
                            Owned
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono-hud uppercase text-[#fca5a5]">
                            <Lock className="w-3 h-3" />
                            {item ? `${item.price} ${item.currency === 'gems' ? 'Gems' : 'Coins'}` : 'Locked'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 space-y-1 text-[10px] font-mono-hud text-[#9aa5ba]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[#f0c259] truncate">
                          <Zap className="w-3 h-3 shrink-0" />
                          {c.powerName}
                        </span>
                        <span className="shrink-0">
                          HP {c.maxHealth} · STAM {c.maxStamina}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[#fca5a5] truncate">
                        <AlertTriangle className="w-3 h-3 shrink-0 text-[#f87171]" />
                        <span className="truncate">
                          {c.weaknessName}: {c.weaknessShort}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: 3D Preview + Details + Power & Weakness Box (5 cols) */}
          <div className="lg:col-span-5 bg-[#10141e] border border-[#2a3346] p-3.5 sm:p-4 flex flex-col justify-between gap-3">
            <div>
              {/* 3D Showcase Canvas */}
              <div className="relative bg-gradient-to-b from-[#151c2c] to-[#0a0d14] border border-[#262f42] overflow-hidden mb-2.5">
                <CharacterPreview3D
                  characterId={inspected.id}
                  skinId={equippedSkinId}
                  flashlightId={equippedFlashlightId}
                  powerVfxId={equippedPowerVfxId}
                  previewMode={previewMode}
                  emoteId={equippedEmoteId}
                  className="w-full h-44 sm:h-48"
                />
                {/* Animation Preview Switcher */}
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-mono-hud uppercase text-[#8f99ad] bg-[#090c12]/85 px-2 py-1 border border-[#252e40]">
                    Drag to Rotate 3D Model
                  </span>
                  <div className="flex items-center gap-1">
                    {(['idle', 'power', 'emote'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPreviewMode(m)}
                        className={`px-2 py-1 text-[10px] font-mono-hud uppercase border cursor-pointer ${
                          previewMode === m
                            ? 'bg-[#2c2112] border-[#d4a559] text-[#f5d08a]'
                            : 'bg-[#0b0e15]/90 border-[#2d3648] text-[#9aa5ba] hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Archetype & Description */}
              <div className="mb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono-hud uppercase tracking-[0.18em] text-[#d4a559]">
                    {inspected.archetype}
                  </span>
                  <span className="text-[10px] font-mono-hud text-[#93c5fd]">
                    {inspected.role}
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold text-[#f2ede4] mt-0.5">
                  {inspected.name}
                </h3>
                <p className="text-[11px] text-[#b3bccd] leading-snug mt-0.5">
                  {inspected.description}
                </p>
              </div>

              {/* 6-Axis Balanced Stat Bars (weaknesses highlighted in crimson) */}
              <div className="grid grid-cols-2 gap-x-3.5 gap-y-1.5 mb-2.5">
                {[
                  {
                    label: 'Vitality',
                    val: `${inspected.maxHealth} HP`,
                    pct: statPct.health,
                    color: inspected.maxHealth < 95 ? '#f87171' : '#cc2b2f',
                    isWeak: inspected.maxHealth < 95,
                  },
                  {
                    label: 'Stamina',
                    val: `${inspected.maxStamina}`,
                    pct: statPct.stamina,
                    color: '#4ea1e8',
                    isWeak: inspected.staminaRegenMult < 0.9,
                  },
                  {
                    label: 'Sprint Pace',
                    val: `${sprintTotal.toFixed(1)} m/s`,
                    pct: statPct.sprint,
                    color: inspected.sprintSpeedBonus < 0 ? '#f87171' : '#38bdf8',
                    isWeak: inspected.sprintSpeedBonus < 0,
                  },
                  {
                    label: 'Repair Speed',
                    val: `${Math.round(inspected.repairSpeedMult * 100)}%`,
                    pct: statPct.repair,
                    color: inspected.repairSpeedMult < 0.95 ? '#f87171' : '#e69e42',
                    isWeak: inspected.repairSpeedMult < 0.95,
                  },
                  {
                    label: 'Stealth',
                    val: `${Math.round(inspected.noiseMult * 100)}% Noise`,
                    pct: statPct.stealth,
                    color: inspected.noiseMult > 1.05 || inspected.visionMult > 1.05 ? '#f87171' : '#a78bfa',
                    isWeak: inspected.noiseMult > 1.05 || inspected.visionMult > 1.05,
                  },
                  {
                    label: 'Battery Eff.',
                    val: `${Math.round((1 / inspected.batteryDrainMult) * 100)}%`,
                    pct: statPct.battery,
                    color: inspected.batteryDrainMult > 1.05 ? '#f87171' : '#34d399',
                    isWeak: inspected.batteryDrainMult > 1.05,
                  },
                ].map((st) => (
                  <div key={st.label}>
                    <div className="flex items-center justify-between text-[10px] font-mono-hud uppercase mb-1">
                      <span className={st.isWeak ? 'text-[#fca5a5]' : 'text-[#8f99ad]'}>{st.label}</span>
                      <span className={st.isWeak ? 'text-[#fca5a5] font-bold' : 'text-[#f2ede4] font-bold'}>
                        {st.val}
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#181e2c] border border-[#2a3448] overflow-hidden">
                      <div className="h-full" style={{ width: `${st.pct}%`, backgroundColor: st.color }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Unique Power Box + Meaningful Weakness Box */}
              <div className="space-y-2">
                <div className="bg-[#0b0e15] border border-[#473c24] p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-mono-hud font-bold uppercase text-[#f0c259]">
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                      Power: {inspected.powerName} [R]
                    </span>
                    <span className="text-[10px] font-mono-hud text-[#9ba5b8] shrink-0">
                      {inspected.powerDurationSec > 0 ? `${inspected.powerDurationSec}s · ` : ''}
                      {inspected.powerCooldownSec}s CD
                    </span>
                  </div>
                  <p className="text-[11px] text-[#cbd4e3] leading-snug">
                    {inspected.powerDescription}
                  </p>
                  {!powersActive && (
                    <div className="mt-1.5 pt-1.5 border-t border-[#282317] flex items-center gap-1.5 text-[10px] font-mono-hud text-[#f0c259]">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      Admin currently paused active powers for this server.
                    </div>
                  )}
                </div>

                <div className="bg-[#160c10] border border-[#5e242a] p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-mono-hud font-bold uppercase text-[#fca5a5] truncate">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#f87171]" />
                      <span className="truncate">Weakness: {inspected.weaknessName}</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-[#e2c6ca] leading-snug">
                    {inspected.weaknessDescription}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Action CTA */}
            <div>
              {isDisabledByAdmin ? (
                <div className="w-full py-3 px-4 bg-[#1d1416] border border-[#6e2427] text-center text-xs font-mono-hud uppercase text-[#fca5a5]">
                  Temporarily Disabled by Administrator
                </div>
              ) : unlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCharacter(inspected.id);
                    onClose();
                  }}
                  className={`w-full py-3 font-display font-bold uppercase tracking-[0.16em] text-xs flex items-center justify-center gap-2 border cursor-pointer ${
                    isSelected
                      ? 'bg-[#173827] border-[#4ade80] text-[#a7f3d0]'
                      : 'bg-[#a62626] hover:bg-[#c22f2f] border-[#df5a56] text-white'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  {isSelected ? 'Currently Equipped' : `Select ${inspected.name.split(' ')[0]}`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenShopForCharacter(inspected.id)}
                  className="w-full py-3 bg-[#2c2112] hover:bg-[#3d2d18] border border-[#d4a559] text-[#f5d08a] font-display font-bold uppercase tracking-[0.14em] text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {shopActive
                    ? `Unlock in Shop (${shopItem?.price} ${shopItem?.currency === 'gems' ? 'Gems' : 'Coins'})`
                    : 'View in Shop (Unlocks at Launch)'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
