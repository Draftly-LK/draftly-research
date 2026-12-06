// The only module that creates Firebase objects (ARCHITECTURE.md ADR-011 section 13.1).
// Firestore uses a memory-only cache: no review data is kept in browser storage (FR-005).
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  inMemoryPersistence,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  terminate,
  type Firestore,
} from "firebase/firestore";
import { readFirebaseEnv, type FirebaseEnv } from "./firebase-config";

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let env: FirebaseEnv | undefined;

function config(): FirebaseEnv {
  env ??= readFirebaseEnv(import.meta.env as Record<string, string | boolean | undefined>);
  return env;
}

export function firebaseApp(): FirebaseApp {
  if (!app) {
    const c = config();
    app =
      getApps()[0] ??
      initializeApp({ projectId: c.projectId, apiKey: c.apiKey, authDomain: `${c.projectId}.firebaseapp.com` });
  }
  return app;
}

export function firebaseAuth(): Auth {
  if (!auth) {
    // Session persistence: the sign-in survives a reload but not closing the tab or
    // window, which suits shared office computers (Phase 05 requirement 3).
    // Outside a browser (Node integration tests) there is no sessionStorage: use memory.
    const browser = typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
    auth = initializeAuth(
      firebaseApp(),
      browser
        ? { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver }
        : { persistence: inMemoryPersistence },
    );
    connectAuthEmulator(auth, config().authEmulatorUrl, { disableWarnings: true });
  }
  return auth;
}

/** The Firestore instance, created on first use with a memory-only cache. */
export function firestore(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp(), { localCache: memoryLocalCache() });
    const c = config();
    connectFirestoreEmulator(db, c.firestoreEmulatorHost, c.firestoreEmulatorPort);
  }
  return db;
}

/**
 * Terminate Firestore so that nothing from the previous session (listeners,
 * cached documents, queued writes) survives. The next call to firestore()
 * creates a fresh instance.
 */
export async function resetFirestore(): Promise<void> {
  const current = db;
  db = undefined;
  if (current) await terminate(current);
}
