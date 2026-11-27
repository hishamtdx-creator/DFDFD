import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MatchOutcome } from '../shared/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface SurvivorProfile {
  uid: string;
  displayName: string;
  gamesPlayed: number;
  escapes: number;
  keysFound: number;
  generatorsFixed: number;
  highestLevel: number;
}

export interface LeaderboardRow {
  uid: string;
  displayName: string;
  escapes: number;
  bestTimeSec: number;
  highestLevel: number;
}

export interface MatchHistoryRow {
  id: string;
  uid: string;
  level: number;
  outcome: MatchOutcome;
  keysCollected: number;
  generatorsActivated: number;
  durationSec: number;
  playersCount: number;
}

export function sanitizeCallsign(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Survivor';
}

export function normalizeUsernameKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_\-]/g, '')
    .slice(0, 24);
}

export function validateUsernameFormat(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 3) return 'Username must be at least 3 characters.';
  if (trimmed.length > 20) return 'Username must be 20 characters or fewer.';
  if (!/^[a-zA-Z0-9_\-]+$/.test(trimmed)) {
    return 'Username may only contain letters, numbers, underscores, and hyphens.';
  }
  return null;
}

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters with letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a minute before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In popup was closed before completing.';
    case 'auth/network-request-failed':
      return 'Network error — check your internet connection and retry.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In or enable Email/Password.';
    default:
      if (msg.includes('USERNAME_TAKEN')) {
        return 'That survivor username is already taken. Choose a different username.';
      }
      return msg || 'Authentication failed. Please try again.';
  }
}

export async function getAuthIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function signInWithGoogle(rememberMe = true): Promise<User> {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  username: string;
  rememberMe: boolean;
}): Promise<User> {
  const formatErr = validateUsernameFormat(params.username);
  if (formatErr) throw new Error(formatErr);

  await setPersistence(auth, params.rememberMe ? browserLocalPersistence : browserSessionPersistence);
  const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
  const cleanUsername = sanitizeCallsign(params.username);
  await updateProfile(cred.user, { displayName: cleanUsername });
  // Send verification link so the user can verify their email for global leaderboard & username claim
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Non-fatal if rate-limited
  }
  return cred.user;
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<User> {
  await setPersistence(auth, params.rememberMe ? browserLocalPersistence : browserSessionPersistence);
  const cred = await signInWithEmailAndPassword(auth, params.email.trim(), params.password);
  return cred.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('Not signed in.');
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

/**
 * Checks if a normalized username is available in /usernames/{usernameLower} for a signed-in user.
 */
export async function checkUsernameAvailable(username: string, currentUid?: string): Promise<boolean> {
  if (!auth.currentUser) return true;
  const key = normalizeUsernameKey(username);
  if (key.length < 2) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', key));
    if (!snap.exists()) return true;
    return currentUid ? snap.data().uid === currentUid : false;
  } catch {
    return true;
  }
}

/**
 * Atomically claims a unique username in /usernames/{usernameLower} (releasing the previous claim if any).
 */
export async function claimUniqueUsername(
  user: User,
  newUsername: string,
  previousUsername?: string
): Promise<string> {
  const safeName = sanitizeCallsign(newUsername);
  const newKey = normalizeUsernameKey(safeName);
  const prevKey = previousUsername ? normalizeUsernameKey(previousUsername) : null;

  if (newKey.length < 2) {
    throw new Error('Username must contain at least 2 valid characters.');
  }

  if (!user.emailVerified) {
    await updateProfile(user, { displayName: safeName });
    return safeName;
  }

  await runTransaction(db, async (tx) => {
    const targetRef = doc(db, 'usernames', newKey);
    const targetSnap = await tx.get(targetRef);
    if (targetSnap.exists() && targetSnap.data().uid !== user.uid) {
      throw new Error('USERNAME_TAKEN');
    }

    if (prevKey && prevKey !== newKey) {
      const oldRef = doc(db, 'usernames', prevKey);
      const oldSnap = await tx.get(oldRef);
      if (oldSnap.exists() && oldSnap.data().uid === user.uid) {
        tx.delete(oldRef);
      }
    }

    if (!targetSnap.exists()) {
      tx.set(targetRef, {
        uid: user.uid,
        displayName: safeName,
        createdAt: serverTimestamp(),
      });
    }
  });

  return safeName;
}

export async function loadOrCreateProfile(user: User): Promise<SurvivorProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const fallbackName = sanitizeCallsign(user.displayName || user.email?.split('@')[0] || 'Survivor');

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        displayName: sanitizeCallsign(String(d.displayName || fallbackName)),
        gamesPlayed: Number(d.gamesPlayed) || 0,
        escapes: Number(d.escapes) || 0,
        keysFound: Number(d.keysFound) || 0,
        generatorsFixed: Number(d.generatorsFixed) || 0,
        highestLevel: Math.max(1, Math.min(50, Number(d.highestLevel) || 1)),
      };
    }

    // New Email/Password users haven't clicked their verification email yet;
    // return an in-memory profile without triggering a Firestore permission-denied crash.
    if (!user.emailVerified) {
      return {
        uid: user.uid,
        displayName: fallbackName,
        gamesPlayed: 0,
        escapes: 0,
        keysFound: 0,
        generatorsFixed: 0,
        highestLevel: 1,
      };
    }

    // Reserve unique username if available (append short UID suffix if already taken)
    let chosenName = fallbackName;
    try {
      await claimUniqueUsername(user, chosenName);
    } catch (err) {
      if (err instanceof Error && err.message.includes('USERNAME_TAKEN')) {
        chosenName = sanitizeCallsign(`${fallbackName.slice(0, 17)}_${user.uid.slice(0, 4)}`);
        try {
          await claimUniqueUsername(user, chosenName);
        } catch {
          // Proceed with profile creation
        }
      }
    }

    const payload = {
      uid: user.uid,
      displayName: chosenName,
      gamesPlayed: 0,
      escapes: 0,
      keysFound: 0,
      generatorsFixed: 0,
      highestLevel: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: user.uid,
      displayName: chosenName,
      gamesPlayed: 0,
      escapes: 0,
      keysFound: 0,
      generatorsFixed: 0,
      highestLevel: 1,
    };
  } catch (error) {
    if (!user.emailVerified) {
      return {
        uid: user.uid,
        displayName: fallbackName,
        gamesPlayed: 0,
        escapes: 0,
        keysFound: 0,
        generatorsFixed: 0,
        highestLevel: 1,
      };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSurvivorCallsign(
  user: User,
  newName: string,
  previousName?: string
): Promise<string> {
  const safeName = await claimUniqueUsername(user, newName, previousName);
  if (!user.emailVerified) {
    return safeName;
  }

  const userPath = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  try {
    await updateProfile(user, { displayName: safeName });
  } catch {
    // Non-fatal
  }

  // Also sync leaderboard entry if it exists
  const lbRef = doc(db, 'leaderboard', user.uid);
  try {
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      await updateDoc(lbRef, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal if leaderboard doc doesn't exist yet
  }
  return safeName;
}

export async function recordMatchResult(
  user: User,
  profile: SurvivorProfile,
  params: {
    level: number;
    outcome: MatchOutcome;
    keysCollected: number;
    generatorsActivated: number;
    durationSec: number;
    playersCount: number;
  }
): Promise<SurvivorProfile> {
  const clampedLevel = Math.max(1, Math.min(50, Math.round(params.level)));
  const clampedKeys = Math.max(0, Math.min(5, Math.round(params.keysCollected)));
  const clampedGens = Math.max(0, Math.min(3, Math.round(params.generatorsActivated)));
  const clampedDuration = Math.max(1, Math.min(3600, Math.round(params.durationSec)));
  const clampedPlayers = Math.max(1, Math.min(8, Math.round(params.playersCount)));
  const escaped = params.outcome === 'escaped';

  const nextHighestLevel = escaped
    ? Math.min(50, Math.max(profile.highestLevel, clampedLevel + 1))
    : Math.max(profile.highestLevel, clampedLevel);

  const nextProfile: SurvivorProfile = {
    ...profile,
    gamesPlayed: Math.min(100000, profile.gamesPlayed + 1),
    escapes: Math.min(100000, profile.escapes + (escaped ? 1 : 0)),
    keysFound: Math.min(500000, profile.keysFound + clampedKeys),
    generatorsFixed: Math.min(300000, profile.generatorsFixed + clampedGens),
    highestLevel: nextHighestLevel,
  };

  if (!user.emailVerified) {
    return nextProfile;
  }

  const userPath = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      gamesPlayed: nextProfile.gamesPlayed,
      escapes: nextProfile.escapes,
      keysFound: nextProfile.keysFound,
      generatorsFixed: nextProfile.generatorsFixed,
      highestLevel: nextProfile.highestLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const matchId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const matchPath = `matchHistory/${matchId}`;
  try {
    await setDoc(doc(db, 'matchHistory', matchId), {
      uid: user.uid,
      level: clampedLevel,
      outcome: params.outcome,
      keysCollected: clampedKeys,
      generatorsActivated: clampedGens,
      durationSec: clampedDuration,
      playersCount: clampedPlayers,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchPath);
  }

  // Update public non-PII leaderboard
  const lbPath = `leaderboard/${user.uid}`;
  const lbRef = doc(db, 'leaderboard', user.uid);
  try {
    const existingLb = await getDoc(lbRef);
    const prevBest = existingLb.exists() ? Number(existingLb.data().bestTimeSec) || 3600 : 3600;
    const bestTimeSec = escaped ? Math.min(prevBest, clampedDuration) : prevBest;
    const lbData = {
      uid: user.uid,
      displayName: nextProfile.displayName,
      escapes: nextProfile.escapes,
      bestTimeSec: Math.max(1, Math.min(36000, Math.round(bestTimeSec))),
      highestLevel: nextProfile.highestLevel,
      updatedAt: serverTimestamp(),
    };
    if (existingLb.exists()) {
      await updateDoc(lbRef, {
        displayName: lbData.displayName,
        escapes: lbData.escapes,
        bestTimeSec: lbData.bestTimeSec,
        highestLevel: lbData.highestLevel,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(lbRef, lbData);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lbPath);
  }

  return nextProfile;
}

export async function fetchLeaderboard(): Promise<LeaderboardRow[]> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('escapes', '>=', 0),
      orderBy('escapes', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Survivor'),
        escapes: Number(data.escapes) || 0,
        bestTimeSec: Number(data.bestTimeSec) || 3600,
        highestLevel: Number(data.highestLevel) || 1,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMatchHistory(uid: string): Promise<MatchHistoryRow[]> {
  if (!auth.currentUser) return [];
  const path = 'matchHistory';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        level: Number(data.level) || 1,
        outcome: (data.outcome as MatchOutcome) || 'caught',
        keysCollected: Number(data.keysCollected) || 0,
        generatorsActivated: Number(data.generatorsActivated) || 0,
        durationSec: Number(data.durationSec) || 0,
        playersCount: Number(data.playersCount) || 1,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
