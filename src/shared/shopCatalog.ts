export type ShopCategory =
  | 'characters'
  | 'skins'
  | 'flashlights'
  | 'emotes'
  | 'power_cosmetics';

export type CurrencyType = 'coins' | 'gems';
export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  rarity: ItemRarity;
  currency: CurrencyType;
  price: number;
  description: string;
  freeDefault?: boolean;
  /** Category-specific payload */
  characterId?: string;
  skinPrimaryHex?: string;
  skinAccentHex?: string;
  flashlightBeamHex?: number;
  flashlightBodyHex?: number;
  emoteAnim?: 'wave' | 'victory' | 'moonwalk' | 'spooky' | 'panic';
  powerVfxHex?: number;
  powerVfxStyle?: 'ring' | 'plasma' | 'lightning' | 'wings' | 'emerald';
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  gemReward: number;
  coinReward: number;
}

export interface ReleaseFeatureFlags {
  shopEnabled: boolean;
  characterPowersEnabled: boolean;
  publicLaunched: boolean;
  disabledItemIds: string[];
  announcement: string;
  updatedAtMs: number;
}

export const ADMIN_OWNER_EMAIL = 'hishamtdx@gmail.com';

export const DEFAULT_RELEASE_FLAGS: ReleaseFeatureFlags = {
  shopEnabled: false,
  characterPowersEnabled: true,
  publicLaunched: false,
  disabledItemIds: [],
  announcement: 'Pre-launch build: All 6 core survivors & balanced Power/Weakness kits live; Shop unlocks at official release.',
  updatedAtMs: 0,
};

export const DEFAULT_OWNED_ITEMS: string[] = [
  'char_viktor',
  'char_elena',
  'char_marcus',
  'char_nadia',
  'char_kenji',
  'char_maya',
  'skin_classic',
  'flash_halogen',
  'emote_wave',
  'vfx_standard',
];

export const SHOP_ITEMS: ShopItem[] = [
  // A. CHARACTERS (All 6 core classes free & playable; 4 specialist variants unlockable in Shop)
  {
    id: 'char_viktor',
    name: 'The Survivor — Viktor',
    category: 'characters',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    characterId: 'viktor',
    description: 'Power: Iron Will (45% shield) · Weakness: Heavy Frame (-5% sprint, +18% noise).',
  },
  {
    id: 'char_elena',
    name: 'The Runner — Elena',
    category: 'characters',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    characterId: 'elena',
    description: 'Power: Adrenaline Surge · Weakness: 85 HP & 4s post-sprint Exhaustion.',
  },
  {
    id: 'char_marcus',
    name: 'The Medic — Dr. Marcus',
    category: 'characters',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    characterId: 'marcus',
    description: 'Power: Field Triage squad heal · Weakness: Heavy pack slows sprint & gun recovery.',
  },
  {
    id: 'char_kenji',
    name: 'The Engineer — Kenji',
    category: 'characters',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    characterId: 'kenji',
    description: 'Power: Overclock Rig (2x muffled repair) · Weakness: Loud toolbelt (+25% noise) & slow regen.',
  },
  {
    id: 'char_nadia',
    name: 'The Ghost — Nadia',
    category: 'characters',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    characterId: 'nadia',
    description: 'Power: Shadow Cloak stealth · Weakness: 80 HP (+20% damage) & flashlight locked OFF while cloaked.',
  },
  {
    id: 'char_maya',
    name: 'The Scout — Maya',
    category: 'characters',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    characterId: 'maya',
    description: 'Power: Recon Pulse objective radar · Weakness: 85 HP, slow repairs & sonar alerts nearby Warden.',
  },
  {
    id: 'char_julian',
    name: 'Occult Archivist — Julian',
    category: 'characters',
    rarity: 'rare',
    currency: 'coins',
    price: 450,
    characterId: 'julian',
    description: 'Battery expert with high-beam Flash Overdrive flare.',
  },
  {
    id: 'char_chloe',
    name: 'Parkour Runner — Chloe',
    category: 'characters',
    rarity: 'epic',
    currency: 'coins',
    price: 550,
    characterId: 'chloe',
    description: 'Peak agility variant with maximum stamina pool and Second Wind.',
  },
  {
    id: 'char_devon',
    name: 'Hall Tactician — Devon',
    category: 'characters',
    rarity: 'epic',
    currency: 'gems',
    price: 25,
    characterId: 'devon',
    description: 'Squad tactician combining rapid silent repairs and durability.',
  },
  {
    id: 'char_sora',
    name: 'Last Survivor — Sora',
    category: 'characters',
    rarity: 'legendary',
    currency: 'gems',
    price: 45,
    characterId: 'sora',
    description: 'Legendary Blackwood veteran with Last Stand composure & speed.',
  },

  // B. SKINS (Character Outfits)
  {
    id: 'skin_classic',
    name: 'Academy Standard',
    category: 'skins',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    skinPrimaryHex: '',
    skinAccentHex: '#242830',
    description: 'Default character jacket and survival pack colors.',
  },
  {
    id: 'skin_crimson_hunter',
    name: 'Crimson Stalker Coat',
    category: 'skins',
    rarity: 'rare',
    currency: 'coins',
    price: 220,
    skinPrimaryHex: '#8f1d24',
    skinAccentHex: '#181416',
    description: 'Deep blood-crimson overcoat worn by late-night investigators.',
  },
  {
    id: 'skin_hazmat',
    name: 'Biohazard Lab Suit',
    category: 'skins',
    rarity: 'rare',
    currency: 'coins',
    price: 280,
    skinPrimaryHex: '#d9a420',
    skinAccentHex: '#1c2026',
    description: 'High-visibility containment suit salvaged from Stage 6 labs.',
  },
  {
    id: 'skin_midnight_ops',
    name: 'Midnight Spec-Ops',
    category: 'skins',
    rarity: 'epic',
    currency: 'coins',
    price: 420,
    skinPrimaryHex: '#1f2937',
    skinAccentHex: '#38bdf8',
    description: 'Matte tactical stealth gear with cold cyan seam trim.',
  },
  {
    id: 'skin_frostbite',
    name: 'Frostbite Parka',
    category: 'skins',
    rarity: 'epic',
    currency: 'gems',
    price: 20,
    skinPrimaryHex: '#cbd5e1',
    skinAccentHex: '#3b82f6',
    description: 'Winter courtyard survival coat with icy reflective accents.',
  },
  {
    id: 'skin_golden_phantom',
    name: 'Gilded Warden Bane',
    category: 'skins',
    rarity: 'legendary',
    currency: 'gems',
    price: 40,
    skinPrimaryHex: '#d4a534',
    skinAccentHex: '#16110b',
    description: 'Legendary gold-embroidered obsidian survivor uniform.',
  },

  // C. FLASHLIGHTS
  {
    id: 'flash_halogen',
    name: 'Classic Halogen Torch',
    category: 'flashlights',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    flashlightBeamHex: 0xfff0d4,
    flashlightBodyHex: 0x20242a,
    description: 'Standard warm incandescent corridor flashlight.',
  },
  {
    id: 'flash_tactical_cyan',
    name: 'Cryo-LED Tactical Beam',
    category: 'flashlights',
    rarity: 'rare',
    currency: 'coins',
    price: 180,
    flashlightBeamHex: 0x99f6ff,
    flashlightBodyHex: 0x164e63,
    description: 'Crisp ice-blue high-contrast LED beam.',
  },
  {
    id: 'flash_emerald_nv',
    name: 'Night-Ops Emerald Torch',
    category: 'flashlights',
    rarity: 'rare',
    currency: 'coins',
    price: 210,
    flashlightBeamHex: 0x86efac,
    flashlightBodyHex: 0x14532d,
    description: 'Phosphor-green reconnaissance beam for dark basements.',
  },
  {
    id: 'flash_blood_moon',
    name: 'Blood Moon Lantern',
    category: 'flashlights',
    rarity: 'epic',
    currency: 'coins',
    price: 340,
    flashlightBeamHex: 0xff8a8a,
    flashlightBodyHex: 0x7f1d1d,
    description: 'Ominous crimson-tinted tactical beam with brass casing.',
  },
  {
    id: 'flash_solar_gold',
    name: 'Solar Flare Gold',
    category: 'flashlights',
    rarity: 'legendary',
    currency: 'gems',
    price: 30,
    flashlightBeamHex: 0xffe484,
    flashlightBodyHex: 0xb45309,
    description: 'Radiant golden-amber luxury beam with gilded housing.',
  },

  // D. EMOTES
  {
    id: 'emote_wave',
    name: 'Squad Salute',
    category: 'emotes',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    emoteAnim: 'wave',
    description: 'Quick teammate wave to signal clear hallways [B].',
  },
  {
    id: 'emote_victory',
    name: 'Escape Fist Pump',
    category: 'emotes',
    rarity: 'rare',
    currency: 'coins',
    price: 160,
    emoteAnim: 'victory',
    description: 'Triumphant double-arm victory celebration [B].',
  },
  {
    id: 'emote_panic',
    name: 'Horror Tremble',
    category: 'emotes',
    rarity: 'rare',
    currency: 'coins',
    price: 190,
    emoteAnim: 'panic',
    description: 'Comedic head-clutching panic reaction when the Warden passes [B].',
  },
  {
    id: 'emote_moonwalk',
    name: 'Corridor Shuffle',
    category: 'emotes',
    rarity: 'epic',
    currency: 'coins',
    price: 320,
    emoteAnim: 'moonwalk',
    description: 'Rhythmic hallway dance step to flex on your squad [B].',
  },
  {
    id: 'emote_spooky',
    name: 'Haunted Jig',
    category: 'emotes',
    rarity: 'legendary',
    currency: 'gems',
    price: 25,
    emoteAnim: 'spooky',
    description: 'Wild eerie celebration dance right outside the exit gate [B].',
  },

  // E. POWER COSMETICS
  {
    id: 'vfx_standard',
    name: 'Standard Energy Pulse',
    category: 'power_cosmetics',
    rarity: 'common',
    currency: 'coins',
    price: 0,
    freeDefault: true,
    powerVfxHex: 0xf0c259,
    powerVfxStyle: 'ring',
    description: 'Clean amber pulse burst when activating your special ability.',
  },
  {
    id: 'vfx_plasma_ring',
    name: 'Cyan Plasma Nova',
    category: 'power_cosmetics',
    rarity: 'rare',
    currency: 'coins',
    price: 200,
    powerVfxHex: 0x38bdf8,
    powerVfxStyle: 'plasma',
    description: 'Expanding electric-cyan shockwave burst on ability trigger.',
  },
  {
    id: 'vfx_emerald_surge',
    name: 'Bio-Emerald Aura',
    category: 'power_cosmetics',
    rarity: 'rare',
    currency: 'coins',
    price: 240,
    powerVfxHex: 0x34d399,
    powerVfxStyle: 'emerald',
    description: 'Glowing emerald particle fountain around your character.',
  },
  {
    id: 'vfx_crimson_lightning',
    name: 'Crimson Storm Surge',
    category: 'power_cosmetics',
    rarity: 'epic',
    currency: 'coins',
    price: 360,
    powerVfxHex: 0xf43f5e,
    powerVfxStyle: 'lightning',
    description: 'Fierce scarlet spark storm erupting on activation.',
  },
  {
    id: 'vfx_spectral_wings',
    name: 'Spectral Phantom Halo',
    category: 'power_cosmetics',
    rarity: 'legendary',
    currency: 'gems',
    price: 35,
    powerVfxHex: 0xc084fc,
    powerVfxStyle: 'wings',
    description: 'Legendary violet-gold rising particle halo with mystic chime.',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_escape',
    title: 'First Escape',
    description: 'Successfully unlock the main exit and escape Blackwood High.',
    gemReward: 15,
    coinReward: 100,
  },
  {
    id: 'veteran_escapist',
    title: 'Escape Artist',
    description: 'Complete 5 successful escapes across any stages.',
    gemReward: 25,
    coinReward: 200,
  },
  {
    id: 'key_hunter',
    title: 'Master Keyholder',
    description: 'Collect 10 total hidden keys across your matches.',
    gemReward: 15,
    coinReward: 120,
  },
  {
    id: 'grid_engineer',
    title: 'Power Restorer',
    description: 'Help repair 6 emergency generators.',
    gemReward: 15,
    coinReward: 120,
  },
  {
    id: 'stage_climber',
    title: 'Deep Into The Dark',
    description: 'Reach Level 10 or higher in the 50-level campaign.',
    gemReward: 20,
    coinReward: 150,
  },
  {
    id: 'survivor_veteran',
    title: 'Night Shift Veteran',
    description: 'Play 10 survival horror matches.',
    gemReward: 20,
    coinReward: 150,
  },
];

export function getShopItemById(id: string | undefined | null): ShopItem | undefined {
  if (!id) return undefined;
  return SHOP_ITEMS.find((item) => item.id === id);
}

export function getCharacterShopItem(characterId: string): ShopItem | undefined {
  return SHOP_ITEMS.find((item) => item.category === 'characters' && item.characterId === characterId);
}

export function isItemUnlocked(itemId: string, ownedItemIds: string[]): boolean {
  const item = getShopItemById(itemId);
  if (!item) return false;
  if (item.freeDefault) return true;
  return ownedItemIds.includes(itemId);
}

export function isCharacterUnlocked(characterId: string, ownedItemIds: string[]): boolean {
  const shopItem = getCharacterShopItem(characterId);
  if (!shopItem) return true;
  if (shopItem.freeDefault) return true;
  return ownedItemIds.includes(shopItem.id);
}

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let remaining = safeXp;
  while (level < 100) {
    const needed = 150 + (level - 1) * 50;
    if (remaining < needed) {
      return {
        level,
        currentLevelXp: remaining,
        nextLevelXp: needed,
        progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
      };
    }
    remaining -= needed;
    level++;
  }
  return { level: 100, currentLevelXp: 0, nextLevelXp: 5000, progressPct: 100 };
}

export function calculateMatchRewards(params: {
  outcome: 'escaped' | 'caught' | 'timeout';
  keysCollected: number;
  generatorsActivated: number;
  levelId: number;
}): { coinsEarned: number; xpEarned: number } {
  const escapedBonus = params.outcome === 'escaped' ? 120 : 40;
  const keyCoins = Math.max(0, Math.min(5, params.keysCollected)) * 15;
  const genCoins = Math.max(0, Math.min(3, params.generatorsActivated)) * 25;
  const stageBonus = Math.min(60, Math.floor((params.levelId - 1) / 5) * 6);
  const coinsEarned = escapedBonus + keyCoins + genCoins + stageBonus;

  const xpEarned =
    (params.outcome === 'escaped' ? 140 : 55) +
    Math.max(0, Math.min(5, params.keysCollected)) * 15 +
    Math.max(0, Math.min(3, params.generatorsActivated)) * 25;

  return { coinsEarned, xpEarned };
}

export function evaluateNewAchievements(stats: {
  gamesPlayed: number;
  escapes: number;
  keysFound: number;
  generatorsFixed: number;
  highestLevel: number;
  existingAchievements: string[];
}): { unlockedIds: string[]; bonusGems: number; bonusCoins: number } {
  const have = new Set(stats.existingAchievements);
  const checks: Array<[string, boolean]> = [
    ['first_escape', stats.escapes >= 1],
    ['veteran_escapist', stats.escapes >= 5],
    ['key_hunter', stats.keysFound >= 10],
    ['grid_engineer', stats.generatorsFixed >= 6],
    ['stage_climber', stats.highestLevel >= 10],
    ['survivor_veteran', stats.gamesPlayed >= 10],
  ];

  const unlockedIds: string[] = [];
  let bonusGems = 0;
  let bonusCoins = 0;
  for (const [id, met] of checks) {
    if (met && !have.has(id)) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        unlockedIds.push(id);
        bonusGems += def.gemReward;
        bonusCoins += def.coinReward;
      }
    }
  }
  return { unlockedIds, bonusGems, bonusCoins };
}

export function validatePurchase(params: {
  itemId: string;
  coins: number;
  gems: number;
  ownedItemIds: string[];
  disabledItemIds?: string[];
}):
  | { ok: true; item: ShopItem; nextCoins: number; nextGems: number; nextOwned: string[] }
  | { ok: false; reason: string } {
  const item = getShopItemById(params.itemId);
  if (!item) return { ok: false, reason: 'Item not found in catalog.' };
  if (params.disabledItemIds?.includes(item.id)) {
    return { ok: false, reason: 'This item is currently unavailable for release.' };
  }
  if (item.freeDefault || params.ownedItemIds.includes(item.id)) {
    return { ok: false, reason: 'You already own this item.' };
  }
  if (item.currency === 'coins') {
    if (params.coins < item.price) {
      return { ok: false, reason: `Not enough Coins. You need ${item.price - params.coins} more Coins.` };
    }
    return {
      ok: true,
      item,
      nextCoins: params.coins - item.price,
      nextGems: params.gems,
      nextOwned: [...params.ownedItemIds, item.id],
    };
  }
  if (params.gems < item.price) {
    return { ok: false, reason: `Not enough Gems. You need ${item.price - params.gems} more Gems.` };
  }
  return {
    ok: true,
    item,
    nextCoins: params.coins,
    nextGems: params.gems - item.price,
    nextOwned: [...params.ownedItemIds, item.id],
  };
}
