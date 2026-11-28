export type CharacterPowerKind =
  | 'stamina_surge'
  | 'silent_veil'
  | 'self_patch'
  | 'overclock'
  | 'flash_flare'
  | 'iron_skin'
  | 'scout_pulse';

export type CharacterModelStyle =
  | 'survivor'
  | 'runner'
  | 'medic'
  | 'ghost'
  | 'engineer'
  | 'scout'
  | 'archivist'
  | 'tactician';

export interface CharacterConfig {
  id: string;
  archetype: string;
  name: string;
  role: string;
  description: string;
  modelStyle: CharacterModelStyle;
  color: string;
  accentColor: string;
  maxHealth: number;
  maxStamina: number;
  staminaRegenMult: number;
  sprintDrainMult: number;
  sprintSpeedBonus: number; // m/s added to base sprint speed
  repairSpeedMult: number;
  batteryDrainMult: number;
  medkitBonusHp: number;
  powerName: string;
  powerKind: CharacterPowerKind;
  powerDescription: string;
  powerDurationSec: number;
  powerCooldownSec: number;
  shopItemId: string;
}

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'elena',
    archetype: 'THE RUNNER',
    name: 'Elena Vance',
    role: 'Track Sprinter',
    description: 'High running stamina and rapid burst speed to outrun pursuits.',
    modelStyle: 'runner',
    color: '#e0a96d',
    accentColor: '#f59e0b',
    maxHealth: 100,
    maxStamina: 165,
    staminaRegenMult: 1.35,
    sprintDrainMult: 0.78,
    sprintSpeedBonus: 0.55,
    repairSpeedMult: 1.0,
    batteryDrainMult: 1.0,
    medkitBonusHp: 0,
    powerName: 'Adrenaline Surge',
    powerKind: 'stamina_surge',
    powerDescription: 'Instant +60% stamina, zero drain & +22% sprint speed for 5.5s.',
    powerDurationSec: 5.5,
    powerCooldownSec: 20,
    shopItemId: 'char_elena',
  },
  {
    id: 'viktor',
    archetype: 'THE SURVIVOR',
    name: 'Viktor Novak',
    role: 'Balanced Survivor',
    description: 'All-around survivor with steady stamina, extra toughness, and defensive poise.',
    modelStyle: 'survivor',
    color: '#94a3b8',
    accentColor: '#d4a559',
    maxHealth: 135,
    maxStamina: 130,
    staminaRegenMult: 1.05,
    sprintDrainMult: 0.92,
    sprintSpeedBonus: 0.15,
    repairSpeedMult: 1.05,
    batteryDrainMult: 0.95,
    medkitBonusHp: 10,
    powerName: 'Iron Will',
    powerKind: 'iron_skin',
    powerDescription: 'Reduces incoming Warden damage by 50% (never invincible) for 6.5s + 45 stamina.',
    powerDurationSec: 6.5,
    powerCooldownSec: 24,
    shopItemId: 'char_viktor',
  },
  {
    id: 'marcus',
    archetype: 'THE MEDIC',
    name: 'Dr. Marcus Cole',
    role: 'Trauma Medic',
    description: 'Field medic who boosts medkits and patches up both himself and nearby teammates.',
    modelStyle: 'medic',
    color: '#7cc6fe',
    accentColor: '#ef4444',
    maxHealth: 115,
    maxStamina: 120,
    staminaRegenMult: 1.1,
    sprintDrainMult: 0.95,
    sprintSpeedBonus: 0.15,
    repairSpeedMult: 1.05,
    batteryDrainMult: 0.95,
    medkitBonusHp: 25,
    powerName: 'Field Triage',
    powerKind: 'self_patch',
    powerDescription: 'Heals self (+28 HP) and nearby teammates within 7.5m (+26 HP) + stamina boost.',
    powerDurationSec: 3.5,
    powerCooldownSec: 26,
    shopItemId: 'char_marcus',
  },
  {
    id: 'kenji',
    archetype: 'THE ENGINEER',
    name: 'Kenji Sato',
    role: 'Chief Engineer',
    description: 'Repairs emergency generators 50% faster with quieter diagnostic rigging.',
    modelStyle: 'engineer',
    color: '#8fe388',
    accentColor: '#facc15',
    maxHealth: 105,
    maxStamina: 125,
    staminaRegenMult: 1.12,
    sprintDrainMult: 0.92,
    sprintSpeedBonus: 0.2,
    repairSpeedMult: 1.5,
    batteryDrainMult: 0.8,
    medkitBonusHp: 5,
    powerName: 'Overclock Rig',
    powerKind: 'overclock',
    powerDescription: '2.2x generator repair speed with muffled noise for 7s + 40 stamina.',
    powerDurationSec: 7.0,
    powerCooldownSec: 22,
    shopItemId: 'char_kenji',
  },
  {
    id: 'nadia',
    archetype: 'THE GHOST',
    name: 'Nadia Cross',
    role: 'Silent Phantom',
    description: 'Temporary stealth veil muffles footsteps and shrinks Warden detection range.',
    modelStyle: 'ghost',
    color: '#5eead4',
    accentColor: '#a855f7',
    maxHealth: 95,
    maxStamina: 145,
    staminaRegenMult: 1.35,
    sprintDrainMult: 0.8,
    sprintSpeedBonus: 0.35,
    repairSpeedMult: 1.1,
    batteryDrainMult: 0.85,
    medkitBonusHp: 0,
    powerName: 'Shadow Cloak',
    powerKind: 'silent_veil',
    powerDescription: 'Temporary stealth: silent footsteps & halved Warden detection range for 7.5s.',
    powerDurationSec: 7.5,
    powerCooldownSec: 24,
    shopItemId: 'char_nadia',
  },
  {
    id: 'maya',
    archetype: 'THE SCOUT',
    name: 'Maya Reyes',
    role: 'Night Scout',
    description: 'Recon specialist who scans dark corridors to detect nearby keys, guns, and generators.',
    modelStyle: 'scout',
    color: '#f28482',
    accentColor: '#38bdf8',
    maxHealth: 95,
    maxStamina: 150,
    staminaRegenMult: 1.4,
    sprintDrainMult: 0.82,
    sprintSpeedBonus: 0.4,
    repairSpeedMult: 1.0,
    batteryDrainMult: 0.72,
    medkitBonusHp: 0,
    powerName: 'Recon Pulse',
    powerKind: 'scout_pulse',
    powerDescription: 'Detects nearby keys, generators & medkits on HUD radar + quieter movement for 8s.',
    powerDurationSec: 8.0,
    powerCooldownSec: 20,
    shopItemId: 'char_maya',
  },
  {
    id: 'julian',
    archetype: 'THE ARCHIVIST',
    name: 'Julian Graves',
    role: 'Occult Archivist',
    description: 'Expert on Blackwood halls with high-efficiency optics and battery flare.',
    modelStyle: 'archivist',
    color: '#fbbf24',
    accentColor: '#f97316',
    maxHealth: 100,
    maxStamina: 130,
    staminaRegenMult: 1.2,
    sprintDrainMult: 0.9,
    sprintSpeedBonus: 0.2,
    repairSpeedMult: 1.2,
    batteryDrainMult: 0.65,
    medkitBonusHp: 10,
    powerName: 'Flash Overdrive',
    powerKind: 'flash_flare',
    powerDescription: 'Restores +45% flashlight battery, boosts beam & +45 stamina for 6s.',
    powerDurationSec: 6.0,
    powerCooldownSec: 20,
    shopItemId: 'char_julian',
  },
  {
    id: 'chloe',
    archetype: 'THE FREERUNNER',
    name: 'Chloe Park',
    role: 'Parkour Runner',
    description: 'Ultra-agile specialist with maximum stamina capacity and rapid recovery.',
    modelStyle: 'runner',
    color: '#fb7185',
    accentColor: '#fda4af',
    maxHealth: 95,
    maxStamina: 175,
    staminaRegenMult: 1.5,
    sprintDrainMult: 0.72,
    sprintSpeedBonus: 0.6,
    repairSpeedMult: 0.95,
    batteryDrainMult: 1.0,
    medkitBonusHp: 0,
    powerName: 'Second Wind',
    powerKind: 'stamina_surge',
    powerDescription: 'Refills stamina to full and triggers high-speed escape burst for 5s.',
    powerDurationSec: 5.0,
    powerCooldownSec: 19,
    shopItemId: 'char_chloe',
  },
  {
    id: 'devon',
    archetype: 'THE TACTICIAN',
    name: 'Devon Brooks',
    role: 'Hall Tactician',
    description: 'Balanced squad specialist combining rapid generator repairs and endurance.',
    modelStyle: 'tactician',
    color: '#60a5fa',
    accentColor: '#93c5fd',
    maxHealth: 115,
    maxStamina: 140,
    staminaRegenMult: 1.25,
    sprintDrainMult: 0.85,
    sprintSpeedBonus: 0.3,
    repairSpeedMult: 1.3,
    batteryDrainMult: 0.82,
    medkitBonusHp: 10,
    powerName: 'Tactical Surge',
    powerKind: 'overclock',
    powerDescription: 'Rapid silent generator repair + instant +50 stamina boost for 6.5s.',
    powerDurationSec: 6.5,
    powerCooldownSec: 21,
    shopItemId: 'char_devon',
  },
  {
    id: 'sora',
    archetype: 'LAST SURVIVOR',
    name: 'Sora Takahashi',
    role: 'Blackwood Veteran',
    description: 'Legendary survivor blending resilience, speed, and crisis composure.',
    modelStyle: 'tactician',
    color: '#f472b6',
    accentColor: '#fbbf24',
    maxHealth: 120,
    maxStamina: 160,
    staminaRegenMult: 1.4,
    sprintDrainMult: 0.76,
    sprintSpeedBonus: 0.45,
    repairSpeedMult: 1.15,
    batteryDrainMult: 0.8,
    medkitBonusHp: 15,
    powerName: 'Last Stand',
    powerKind: 'iron_skin',
    powerDescription: '50% damage shield, +65 stamina surge & fearless composure for 6s.',
    powerDurationSec: 6.0,
    powerCooldownSec: 22,
    shopItemId: 'char_sora',
  },
];

export function getCharacterConfig(characterId?: string | null): CharacterConfig {
  if (!characterId) return CHARACTERS[0];
  return CHARACTERS.find((c) => c.id === characterId) ?? CHARACTERS[0];
}
