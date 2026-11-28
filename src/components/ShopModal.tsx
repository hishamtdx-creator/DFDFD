import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Flashlight,
  Gem,
  Lock,
  ShieldAlert,
  Shirt,
  ShoppingBag,
  Smile,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { SurvivorProfile } from '../firebase/firebase';
import {
  isItemUnlocked,
  SHOP_ITEMS,
  type ItemRarity,
  type ReleaseFeatureFlags,
  type ShopCategory,
  type ShopItem,
} from '../shared/shopCatalog';
import { CharacterPreview3D } from './CharacterPreview3D';

interface ShopModalProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  profile: SurvivorProfile | null;
  selectedCharacterId: string;
  releaseFlags: ReleaseFeatureFlags;
  adminPreviewMode: boolean;
  initialCategory?: ShopCategory;
  onOpenAuth: () => void;
  onPurchaseItem: (itemId: string) => Promise<{ ok: boolean; error?: string }>;
  onEquipItem: (item: ShopItem) => Promise<void>;
}

const CATEGORIES: Array<{ id: ShopCategory; label: string; icon: React.ReactNode }> = [
  { id: 'characters', label: 'Characters', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'skins', label: 'Skins', icon: <Shirt className="w-3.5 h-3.5" /> },
  { id: 'flashlights', label: 'Flashlights', icon: <Flashlight className="w-3.5 h-3.5" /> },
  { id: 'emotes', label: 'Emotes', icon: <Smile className="w-3.5 h-3.5" /> },
  { id: 'power_cosmetics', label: 'Power VFX', icon: <Zap className="w-3.5 h-3.5" /> },
];

const RARITY_STYLES: Record<ItemRarity, { border: string; text: string; bg: string }> = {
  common: { border: '#475569', text: '#cbd5e1', bg: '#161c28' },
  rare: { border: '#2563eb', text: '#93c5fd', bg: '#101d35' },
  epic: { border: '#9333ea', text: '#d8b4fe', bg: '#211333' },
  legendary: { border: '#d97706', text: '#fcd34d', bg: '#2c1e0c' },
};

export const ShopModal: React.FC<ShopModalProps> = ({
  open,
  onClose,
  isSignedIn,
  profile,
  selectedCharacterId,
  releaseFlags,
  adminPreviewMode,
  initialCategory = 'characters',
  onOpenAuth,
  onPurchaseItem,
  onEquipItem,
}) => {
  const [category, setCategory] = useState<ShopCategory>(initialCategory);
  const [inspectItemId, setInspectItemId] = useState<string>(SHOP_ITEMS[0].id);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const visibleItems = useMemo(
    () => SHOP_ITEMS.filter((it) => it.category === category),
    [category]
  );

  if (!open) return null;

  const shopLive = releaseFlags.shopEnabled || adminPreviewMode;
  const coins = profile?.coins ?? 0;
  const gems = profile?.gems ?? 0;
  const ownedIds = profile?.ownedItemIds ?? [];

  const inspected =
    visibleItems.find((i) => i.id === inspectItemId) ?? visibleItems[0] ?? SHOP_ITEMS[0];

  const isEquipped = (item: ShopItem): boolean => {
    if (!profile) return false;
    switch (item.category) {
      case 'characters':
        return selectedCharacterId === item.characterId;
      case 'skins':
        return profile.equippedSkinId === item.id;
      case 'flashlights':
        return profile.equippedFlashlightId === item.id;
      case 'emotes':
        return profile.equippedEmoteId === item.id;
      case 'power_cosmetics':
        return profile.equippedPowerVfxId === item.id;
    }
  };

  const handleBuy = async (item: ShopItem) => {
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    setFeedback(null);
    setBusyId(item.id);
    try {
      const res = await onPurchaseItem(item.id);
      if (res.ok) {
        setFeedback({ kind: 'ok', text: `Unlocked "${item.name}"! Equipped to your locker.` });
      } else {
        setFeedback({ kind: 'err', text: res.error || 'Purchase could not be completed.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (item: ShopItem) => {
    setFeedback(null);
    setBusyId(item.id);
    try {
      await onEquipItem(item);
      setFeedback({ kind: 'ok', text: `Equipped "${item.name}".` });
    } finally {
      setBusyId(null);
    }
  };

  // Compute live 3D preview props showing the inspected item directly on the survivor!
  const previewCharId =
    inspected.category === 'characters' && inspected.characterId
      ? inspected.characterId
      : selectedCharacterId;
  const previewSkinId =
    inspected.category === 'skins' ? inspected.id : profile?.equippedSkinId || 'skin_classic';
  const previewFlashId =
    inspected.category === 'flashlights'
      ? inspected.id
      : profile?.equippedFlashlightId || 'flash_halogen';
  const previewEmoteId =
    inspected.category === 'emotes' ? inspected.id : profile?.equippedEmoteId || 'emote_wave';
  const previewVfxId =
    inspected.category === 'power_cosmetics'
      ? inspected.id
      : profile?.equippedPowerVfxId || 'vfx_standard';
  const previewAnimMode: 'idle' | 'power' | 'emote' =
    inspected.category === 'emotes'
      ? 'emote'
      : inspected.category === 'power_cosmetics'
        ? 'power'
        : 'idle';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060a]/93 p-3 sm:p-5">
      <div className="w-full max-w-6xl max-h-[92vh] overflow-y-auto bg-[#0c0f16] border border-[#3a4254] shadow-2xl flex flex-col">
        {/* Top Bar: Title + Currencies + Close */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-[#232a3a]">
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-5 h-5 text-[#d4a559]" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wider text-[#f2ede4]">
                  Blackwood Supply Shop
                </h2>
                {adminPreviewMode && !releaseFlags.shopEnabled && (
                  <span className="px-2 py-0.5 text-[10px] font-mono-hud uppercase bg-[#2b1f0d] border border-[#d4a559] text-[#f5d08a]">
                    Admin QA Preview
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8f99ad]">
                Earn Coins from matches &amp; objectives · Earn Gems from achievements &amp; level-ups · No real-money purchases.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-[#17130b] border border-[#5c4821] px-3 py-1.5 font-mono-hud text-xs font-bold text-[#f5d08a]">
              <Coins className="w-3.5 h-3.5 text-[#f0c259]" />
              {coins.toLocaleString()}
            </div>
            <div className="flex items-center gap-1.5 bg-[#161024] border border-[#59358c] px-3 py-1.5 font-mono-hud text-xs font-bold text-[#d8b4fe]">
              <Gem className="w-3.5 h-3.5 text-[#c084fc]" />
              {gems.toLocaleString()}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shop"
              className="flex items-center gap-1 px-3 py-1.5 bg-[#171c28] hover:bg-[#232b3c] border border-[#343e52] text-xs font-semibold uppercase tracking-wider text-[#dcd5c8] cursor-pointer"
            >
              <X className="w-4 h-4" />
              Close
            </button>
          </div>
        </div>

        {/* Pre-Launch Gate Banner when Shop is disabled for normal public players */}
        {!shopLive ? (
          <div className="p-8 sm:p-12 text-center space-y-5">
            <div className="mx-auto w-14 h-14 flex items-center justify-center bg-[#23190d] border border-[#8a6526]">
              <Lock className="w-7 h-7 text-[#f0c259]" />
            </div>
            <div className="max-w-lg mx-auto space-y-2">
              <div className="text-[11px] font-mono-hud uppercase tracking-[0.22em] text-[#d4a559]">
                Official Launch Feature
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#f2ede4]">
                Shop Unlocks at Official Release
              </h3>
              <p className="text-sm text-[#a6aebd] leading-relaxed">
                {releaseFlags.announcement ||
                  'The Blackwood Supply Shop, unlockable characters, outfits, flashlights, emotes, and power cosmetics are staged and ready — opening to all players on official launch day.'}
              </p>
              <p className="text-xs font-mono-hud text-[#93c5fd] pt-2">
                Keep playing matches now — every Coin, Gem, and Achievement you earn is saved to your profile for launch day!
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-w-3xl mx-auto pt-3">
              {CATEGORIES.map((cat) => (
                <div
                  key={cat.id}
                  className="bg-[#111520] border border-[#262f42] p-3 flex flex-col items-center gap-1.5 text-[#9aa4b8]"
                >
                  <span className="text-[#d4a559]">{cat.icon}</span>
                  <span className="text-[11px] font-mono-hud uppercase">{cat.label}</span>
                  <span className="text-[10px] text-[#6d768a]">
                    {SHOP_ITEMS.filter((i) => i.category === cat.id).length} Items
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 bg-[#1b2232] hover:bg-[#263046] border border-[#44526e] text-xs font-semibold uppercase tracking-widest text-[#f2ede4] cursor-pointer"
            >
              Return to Game
            </button>
          </div>
        ) : (
          /* Active Live Shop View */
          <div className="p-5 sm:p-7 space-y-5">
            {/* Category Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      const first = SHOP_ITEMS.find((i) => i.category === cat.id);
                      if (first) setInspectItemId(first.id);
                      setFeedback(null);
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 border text-xs font-mono-hud uppercase tracking-wider transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2b1f0e] border-[#d4a559] text-[#f5d08a] font-bold'
                        : 'bg-[#111622] border-[#283144] hover:border-[#465573] text-[#a7b0c2]'
                    }`}
                  >
                    {cat.icon}
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div
                className={`px-4 py-2.5 border text-xs flex items-center gap-2 ${
                  feedback.kind === 'ok'
                    ? 'bg-[#10291c] border-[#2f855a] text-[#86efac]'
                    : 'bg-[#2c1214] border-[#9e2a2b] text-[#fca5a5]'
                }`}
              >
                {feedback.kind === 'ok' ? (
                  <Sparkles className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                {feedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Items Grid (7 cols) */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                {visibleItems.map((item) => {
                  const owned = isItemUnlocked(item.id, ownedIds);
                  const equipped = isEquipped(item);
                  const disabled = releaseFlags.disabledItemIds.includes(item.id);
                  const rarity = RARITY_STYLES[item.rarity];
                  const selectedCard = inspected.id === item.id;
                  const canAfford =
                    item.currency === 'coins' ? coins >= item.price : gems >= item.price;

                  return (
                    <div
                      key={item.id}
                      onClick={() => setInspectItemId(item.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectItemId(item.id);
                        }
                      }}
                      className={`p-3.5 border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                        selectedCard
                          ? 'bg-[#171f2e] border-[#d4a559]'
                          : 'bg-[#10141f] border-[#262f42] hover:border-[#42506d]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className="text-[10px] font-mono-hud uppercase px-1.5 py-0.5 border"
                            style={{
                              borderColor: rarity.border,
                              color: rarity.text,
                              backgroundColor: rarity.bg,
                            }}
                          >
                            {item.rarity}
                          </span>
                          {equipped ? (
                            <span className="text-[10px] font-mono-hud uppercase text-[#4ade80] flex items-center gap-1">
                              <Check className="w-3 h-3" /> Equipped
                            </span>
                          ) : owned ? (
                            <span className="text-[10px] font-mono-hud uppercase text-[#93c5fd]">
                              Owned
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-mono-hud font-bold ${
                                item.currency === 'gems' ? 'text-[#d8b4fe]' : 'text-[#f5d08a]'
                              }`}
                            >
                              {item.currency === 'gems' ? (
                                <Gem className="w-3.5 h-3.5" />
                              ) : (
                                <Coins className="w-3.5 h-3.5" />
                              )}
                              {item.price}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[#f2ede4]">{item.name}</h3>
                        <p className="text-[11px] text-[#96a0b4] mt-1 leading-snug">
                          {item.description}
                        </p>
                      </div>

                      <div className="pt-1">
                        {disabled ? (
                          <div className="w-full py-1.5 text-center text-[10px] font-mono-hud uppercase bg-[#1f1315] border border-[#612326] text-[#fca5a5]">
                            Disabled
                          </div>
                        ) : owned ? (
                          <button
                            type="button"
                            disabled={equipped || busyId === item.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleEquip(item);
                            }}
                            className={`w-full py-1.5 text-[11px] font-mono-hud font-bold uppercase border cursor-pointer disabled:cursor-default ${
                              equipped
                                ? 'bg-[#12291d] border-[#2f855a] text-[#6ee7b7]'
                                : 'bg-[#1a2233] hover:bg-[#26314a] border-[#425270] text-[#f2ede4]'
                            }`}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === item.id || (isSignedIn && !canAfford)}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleBuy(item);
                            }}
                            className={`w-full py-1.5 text-[11px] font-mono-hud font-bold uppercase border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              !isSignedIn
                                ? 'bg-[#1f293b] hover:bg-[#2b3850] border-[#4c5d7d] text-[#f2ede4]'
                                : canAfford
                                  ? 'bg-[#a62626] hover:bg-[#c22f2f] border-[#df5a56] text-white'
                                  : 'bg-[#181c26] border-[#2f3747] text-[#858fa3]'
                            }`}
                          >
                            {!isSignedIn
                              ? 'Sign In to Purchase'
                              : busyId === item.id
                                ? 'Purchasing...'
                                : canAfford
                                  ? `Buy (${item.price} ${item.currency === 'gems' ? 'Gems' : 'Coins'})`
                                  : `Need ${item.price} ${item.currency === 'gems' ? 'Gems' : 'Coins'}`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Live 3D Cosmetic Preview Column (5 cols) */}
              <div className="lg:col-span-5 bg-[#10141f] border border-[#2a3346] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono-hud uppercase tracking-[0.18em] text-[#d4a559] mb-2">
                    Live 3D Preview · {inspected.name}
                  </div>
                  <div className="bg-gradient-to-b from-[#161e2f] to-[#0a0d14] border border-[#262f42] overflow-hidden">
                    <CharacterPreview3D
                      characterId={previewCharId}
                      skinId={previewSkinId}
                      flashlightId={previewFlashId}
                      powerVfxId={previewVfxId}
                      previewMode={previewAnimMode}
                      emoteId={previewEmoteId}
                      className="w-full h-72"
                    />
                  </div>
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-bold text-[#f2ede4]">
                        {inspected.name}
                      </span>
                      <span
                        className="text-[10px] font-mono-hud uppercase px-2 py-0.5 border"
                        style={{
                          borderColor: RARITY_STYLES[inspected.rarity].border,
                          color: RARITY_STYLES[inspected.rarity].text,
                          backgroundColor: RARITY_STYLES[inspected.rarity].bg,
                        }}
                      >
                        {inspected.rarity}
                      </span>
                    </div>
                    <p className="text-xs text-[#9ca6ba] leading-relaxed">
                      {inspected.description}
                    </p>
                  </div>
                </div>

                <div className="border-t border-[#222a3a] pt-3 text-[11px] text-[#8f99ad] space-y-1">
                  <div className="flex items-center justify-between">
                    <span>Match Escapes</span>
                    <span className="font-mono-hud text-[#f5d08a]">+120–250 Coins</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Achievements &amp; Level-Ups</span>
                    <span className="font-mono-hud text-[#d8b4fe]">+5 to +25 Gems</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
