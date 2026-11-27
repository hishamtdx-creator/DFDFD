export type CharacterPowerKind =
  | 'stamina_surge'
  | 'silent_veil'
  | 'self_patch'
  | 'overclock'
  | 'flash_flare'
  | 'iron_skin';

export interface CharacterConfig {
  id: string;
  name: string;
  role: string;
  color: string;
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
}

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'elena',
    name: 'Elena Vance',
    role: 'Track Sprinter',
    color: '#e0a96d',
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
  },
  {
    id: 'marcus',
    name: 'Dr. Marcus Cole',
    role: 'Trauma Medic',
    color: '#7cc6fe',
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
    powerDescription: 'Emergency self-heal (+28 HP) and +35 stamina recovery.',
    powerDurationSec: 3.0,
    powerCooldownSec: 26,
  },
  {
    id: 'kenji',
    name: 'Kenji Sato',
    role: 'Chief Engineer',
    color: '#8fe388',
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
  },
  {
    id: 'maya',
    name: 'Maya Reyes',
    role: 'Night Scout',
    color: '#f28482',
    maxHealth: 95,
    maxStamina: 150,
    staminaRegenMult: 1.4,
    sprintDrainMult: 0.82,
    sprintSpeedBonus: 0.4,
    repairSpeedMult: 1.0,
    batteryDrainMult: 0.72,
    medkitBonusHp: 0,
    powerName: 'Ghost Step',
    powerKind: 'silent_veil',
    powerDescription: 'Silent footsteps & halved Warden detection range for 6.5s.',
    powerDurationSec: 6.5,
    powerCooldownSec: 22,
  },
  {
    id: 'viktor',
    name: 'Viktor Novak',
    role: 'Varsity Guard',
    color: '#d4a5ff',
    maxHealth: 135,
    maxStamina: 130,
    staminaRegenMult: 1.0,
    sprintDrainMult: 0.95,
    sprintSpeedBonus: 0.1,
    repairSpeedMult: 1.0,
    batteryDrainMult: 1.0,
    medkitBonusHp: 10,
    powerName: 'Iron Will',
    powerKind: 'iron_skin',
    powerDescription: 'Reduces incoming Warden damage by 50% for 6.5s + 45 stamina.',
    powerDurationSec: 6.5,
    powerCooldownSec: 24,
  },
  {
    id: 'nadia',
    name: 'Nadia Cross',
    role: 'Silent Phantom',
    color: '#5eead4',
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
    powerDescription: 'Vanishes from Warden hearing & reduces sight range for 7.5s.',
    powerDurationSec: 7.5,
    powerCooldownSec: 24,
  },
  {
    id: 'julian',
    name: 'Julian Graves',
    role: 'Occult Archivist',
    color: '#fbbf24',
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
    powerDescription: 'Restores +45% flashlight battery, boosts beam & +45 stamina.',
    powerDurationSec: 6.0,
    powerCooldownSec: 20,
  },
  {
    id: 'chloe',
    name: 'Chloe Park',
    role: 'Parkour Runner',
    color: '#fb7185',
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
  },
  {
    id: 'devon',
    name: 'Devon Brooks',
    role: 'Hall Tactician',
    color: '#60a5fa',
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
    powerDescription: 'Rapid silent generator repair + instant +50 stamina boost.',
    powerDurationSec: 6.5,
    powerCooldownSec: 21,
  },
  {
    id: 'sora',
    name: 'Sora Takahashi',
    role: 'Last Survivor',
    color: '#f472b6',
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
  },
];

export function getCharacterConfig(characterId?: string | null): CharacterConfig {
  if (!characterId) return CHARACTERS[0];
  return CHARACTERS.find((c) => c.id === characterId) ?? CHARACTERS[0];
}
