import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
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

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function loadOrCreateProfile(user: User): Promise<SurvivorProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        displayName: sanitizeCallsign(String(d.displayName || user.displayName || 'Survivor')),
        gamesPlayed: Number(d.gamesPlayed) || 0,
        escapes: Number(d.escapes) || 0,
        keysFound: Number(d.keysFound) || 0,
        generatorsFixed: Number(d.generatorsFixed) || 0,
        highestLevel: Math.max(1, Math.min(50, Number(d.highestLevel) || 1)),
      };
    }

    const initialName = sanitizeCallsign(user.displayName || user.email?.split('@')[0] || 'Survivor');
    const payload = {
      uid: user.uid,
      displayName: initialName,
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
      displayName: initialName,
      gamesPlayed: 0,
      escapes: 0,
      keysFound: 0,
      generatorsFixed: 0,
      highestLevel: 1,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSurvivorCallsign(user: User, newName: string): Promise<string> {
  const safeName = sanitizeCallsign(newName);
  const userPath = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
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
  const clampedPlayers = Math.max(1, Math.min(5, Math.round(params.playersCount)));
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
