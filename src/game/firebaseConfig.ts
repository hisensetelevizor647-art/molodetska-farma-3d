import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';

export const FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

function readEnv(key: string): string {
  const value = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof value === 'string' ? value.trim() : '';
}

export function getMissingFirebaseEnvKeys(): string[] {
  return FIREBASE_ENV_KEYS.filter((key) => !readEnv(key));
}

export function isFirebaseConfigured(): boolean {
  return getMissingFirebaseEnvKeys().length === 0;
}

export function getFirebaseConfig(): FirebaseEnvConfig | null {
  if (!isFirebaseConfigured()) {
    return null;
  }

  const storageBucket = readEnv('VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');
  const measurementId = readEnv('VITE_FIREBASE_MEASUREMENT_ID');
  const projectId = readEnv('VITE_FIREBASE_PROJECT_ID');
  const databaseURL =
    readEnv('VITE_FIREBASE_DATABASE_URL') ||
    `https://${projectId}-default-rtdb.europe-west1.firebasedatabase.app`;

  return {
    apiKey: readEnv('VITE_FIREBASE_API_KEY'),
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    databaseURL,
    projectId,
    appId: readEnv('VITE_FIREBASE_APP_ID'),
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(measurementId ? { measurementId } : {}),
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedRtdb: Database | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (cachedApp) {
    return cachedApp;
  }
  const config = getFirebaseConfig();
  if (!config) {
    return null;
  }
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(config);
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }
  if (!cachedDb) {
    try {
      cachedDb = initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
      });
    } catch {
      cachedDb = getFirestore(app);
    }
  }
  return cachedDb;
}

export function getRealtimeDb(): Database | null {
  const app = getFirebaseApp();
  const config = getFirebaseConfig();
  if (!app || !config) {
    return null;
  }
  if (!cachedRtdb) {
    cachedRtdb = getDatabase(app, config.databaseURL);
  }
  return cachedRtdb;
}
