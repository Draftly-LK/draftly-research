// The only module that creates Firebase objects (ARCHITECTURE.md ADR-011 section 13.1).
// Emulators are connected only in emulator mode (firebase-config.ts).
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
import { authDomainFor, readFirebaseEnv, type FirebaseEnv } from "./firebase-config";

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
    const authDomain =
      c.mode === "live"
        ? authDomainFor(c, typeof window !== "undefined" ? window.location.host : undefined)
        : `${c.projectId}.firebaseapp.com`;
    app =
      getApps()[0] ??
      initializeApp({
        projectId: c.projectId,
        apiKey: c.apiKey,
        authDomain,
        ...(c.mode === "live" ? { appId: c.appId } : {}),
      });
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
    const c = config();
    if (c.mode === "emulator") connectAuthEmulator(auth, c.authEmulatorUrl, { disableWarnings: true });
  }
  return auth;
}

/** The Firestore instance, created on first use with a memory-only cache. */
export function firestore(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp(), { localCache: memoryLocalCache() });
    const c = config();
    if (c.mode === "emulator") connectFirestoreEmulator(db, c.firestoreEmulatorHost, c.firestoreEmulatorPort);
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
