import crypto from 'crypto';
import type { MatchPhase } from '../shared/types';

export const RECONNECT_GRACE_MS = 45_000;
export const IDLE_LOBBY_EXPIRE_MS = 15 * 60 * 1000;
export const FINISHED_ROOM_EXPIRE_MS = 5 * 60 * 1000;

export function sanitizeRoomName(raw: string | undefined, fallbackHostName: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9 _\-'!]/g, '')
    .trim()
    .slice(0, 32);
  if (cleaned.length >= 2) return cleaned;
  return `${fallbackHostName}'s Room`.slice(0, 32);
}

/**
 * Hashes an optional private room passcode using scrypt with a random per-room salt.
 * Never stores plain-text room passwords.
 */
export function hashRoomPassword(password: string): string {
  const trimmed = password.trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(trimmed, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyRoomPassword(password: string | undefined, storedHash: string | null): boolean {
  if (!storedHash) return true;
  if (!password || typeof password !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password.trim(), salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateReconnectToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function isRoomExpired(params: {
  phase: MatchPhase;
  lastActivityMs: number;
  nowMs: number;
  connectedCount: number;
  totalPlayers: number;
}): boolean {
  const idleMs = params.nowMs - params.lastActivityMs;
  if (params.totalPlayers === 0) return true;
  if (params.connectedCount === 0 && idleMs > RECONNECT_GRACE_MS + 5_000) return true;
  if (params.phase === 'lobby' && idleMs > IDLE_LOBBY_EXPIRE_MS) return true;
  if ((params.phase === 'victory' || params.phase === 'gameover') && idleMs > FINISHED_ROOM_EXPIRE_MS) {
    return true;
  }
  return false;
}
