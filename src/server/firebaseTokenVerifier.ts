import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

export interface ParsedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signingInput: string;
  signature: Buffer;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;
let cachedProjectId: string | null = null;

export function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
  cachedProjectId = String(raw.projectId || '');
  return cachedProjectId;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function parseJwtParts(token: string): ParsedJwt | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as Record<string, unknown>;
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as Record<string, unknown>;
    const signature = base64UrlDecode(parts[2]);
    if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') {
      return null;
    }
    return {
      header,
      payload,
      signingInput: `${parts[0]}.${parts[1]}`,
      signature,
    };
  } catch {
    return null;
  }
}

export function validateFirebaseClaims(
  payload: Record<string, unknown>,
  projectId: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): { ok: true; user: VerifiedFirebaseUser } | { ok: false; reason: string } {
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const aud = payload.aud;
  const iss = payload.iss;
  const sub = payload.sub;
  const exp = Number(payload.exp);
  const iat = Number(payload.iat);

  if (!projectId) return { ok: false, reason: 'Server Firebase projectId is not configured.' };
  if (aud !== projectId) return { ok: false, reason: 'Token audience mismatch.' };
  if (iss !== expectedIssuer) return { ok: false, reason: 'Token issuer mismatch.' };
  if (typeof sub !== 'string' || sub.length < 1 || sub.length > 128) {
    return { ok: false, reason: 'Invalid token subject.' };
  }
  if (!Number.isFinite(exp) || exp <= nowSec) {
    return { ok: false, reason: 'Authentication token has expired.' };
  }
  // Allow 120s clock skew for iat
  if (!Number.isFinite(iat) || iat > nowSec + 120) {
    return { ok: false, reason: 'Invalid token issue time.' };
  }

  return {
    ok: true,
    user: {
      uid: sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' ? payload.name : null,
    },
  };
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAtMs > now) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certificates (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cc);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;

  certCache = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return certs;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) against Google's
 * official X.509 certificates without needing Firebase Admin IAM credentials.
 */
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ ok: true; user: VerifiedFirebaseUser } | { ok: false; reason: string }> {
  const parsed = parseJwtParts(idToken);
  if (!parsed) {
    return { ok: false, reason: 'Malformed authentication token.' };
  }
  if (parsed.header.alg !== 'RS256') {
    return { ok: false, reason: 'Unsupported token algorithm.' };
  }
  const kid = parsed.header.kid;
  if (typeof kid !== 'string' || !kid) {
    return { ok: false, reason: 'Missing signing key ID.' };
  }

  const projectId = getFirebaseProjectId();
  const claimCheck = validateFirebaseClaims(parsed.payload, projectId);
  if (!claimCheck.ok) {
    return claimCheck;
  }

  try {
    let certs = await fetchGooglePublicCerts(false);
    let certPem = certs[kid];
    if (!certPem) {
      certs = await fetchGooglePublicCerts(true);
      certPem = certs[kid];
    }
    if (!certPem) {
      return { ok: false, reason: 'Signing certificate not found.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(parsed.signingInput);
    verifier.end();
    const validSig = verifier.verify(certPem, parsed.signature);
    if (!validSig) {
      return { ok: false, reason: 'Invalid token signature.' };
    }

    return claimCheck;
  } catch {
    return { ok: false, reason: 'Unable to verify authentication token right now.' };
  }
}
