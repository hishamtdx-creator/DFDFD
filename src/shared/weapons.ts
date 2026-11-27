export type GunType = 'pistol' | 'shotgun' | 'smg' | 'rifle' | 'magnum';

export const GUN_BULLET_CAPACITY = 7;
export const GUNS_PER_STAGE = 5;

export interface GunConfig {
  type: GunType;
  name: string;
  shortName: string;
  maxAmmo: number; // Every gun has 7 bullets
  stunDurationSec: number;
  knockbackDist: number;
  range: number;
  coneAngleRad: number; // Aim tolerance cone in radians
  fireCooldownSec: number;
  accentHex: string;
}

export const GUNS: GunConfig[] = [
  {
    type: 'pistol',
    name: 'M9 Tactical Pistol',
    shortName: 'M9 PISTOL',
    maxAmmo: GUN_BULLET_CAPACITY,
    stunDurationSec: 2.3,
    knockbackDist: 1.4,
    range: 28,
    coneAngleRad: 0.19,
    fireCooldownSec: 0.32,
    accentHex: '#cbd5e1',
  },
  {
    type: 'shotgun',
    name: 'Pump Riot Shotgun',
    shortName: 'RIOT SHOTGUN',
    maxAmmo: GUN_BULLET_CAPACITY,
    stunDurationSec: 3.3,
    knockbackDist: 2.7,
    range: 19,
    coneAngleRad: 0.34,
    fireCooldownSec: 0.65,
    accentHex: '#f97316',
  },
  {
    type: 'smg',
    name: 'MP5 Tactical SMG',
    shortName: 'MP5 SMG',
    maxAmmo: GUN_BULLET_CAPACITY,
    stunDurationSec: 2.1,
    knockbackDist: 1.3,
    range: 26,
    coneAngleRad: 0.22,
    fireCooldownSec: 0.2,
    accentHex: '#38bdf8',
  },
  {
    type: 'rifle',
    name: 'M4 Assault Rifle',
    shortName: 'M4 RIFLE',
    maxAmmo: GUN_BULLET_CAPACITY,
    stunDurationSec: 2.9,
    knockbackDist: 2.1,
    range: 38,
    coneAngleRad: 0.2,
    fireCooldownSec: 0.35,
    accentHex: '#4ade80',
  },
  {
    type: 'magnum',
    name: '.44 Magnum Revolver',
    shortName: '.44 MAGNUM',
    maxAmmo: GUN_BULLET_CAPACITY,
    stunDurationSec: 3.8,
    knockbackDist: 3.1,
    range: 34,
    coneAngleRad: 0.21,
    fireCooldownSec: 0.56,
    accentHex: '#fbbf24',
  },
];

export const STAGE_GUN_TYPES: GunType[] = ['pistol', 'shotgun', 'smg', 'rifle', 'magnum'];

export function getGunConfig(gunType?: GunType | string | null): GunConfig {
  if (!gunType) return GUNS[0];
  return GUNS.find((g) => g.type === gunType) ?? GUNS[0];
}
