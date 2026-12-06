// Firebase configuration for the portal. Phase 04 to 09: local emulators only.
// A live project is refused until Phase 10 is approved (ARCHITECTURE.md ADR-012).

export interface FirebaseEnv {
  projectId: string;
  apiKey: string;
  authEmulatorUrl: string;
  firestoreEmulatorHost: string;
  firestoreEmulatorPort: number;
}

export class FirebaseConfigError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "FirebaseConfigError";
    this.code = code;
  }
}

type RawEnv = Record<string, string | boolean | undefined>;

/** Build and validate the configuration from Vite env variables. */
export function readFirebaseEnv(env: RawEnv): FirebaseEnv {
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID ?? "demo-draftly-portal");
  const authEmulatorUrl = String(env.VITE_AUTH_EMULATOR_URL ?? "http://127.0.0.1:9099");
  const firestore = String(env.VITE_FIRESTORE_EMULATOR ?? "127.0.0.1:8080");
  if (!/^demo-[a-z0-9-]+$/.test(projectId)) {
    throw new FirebaseConfigError(
      `Project "${projectId}" is not a demo- project. Live Firebase projects are not enabled before Phase 10.`,
      "NOT_DEMO_PROJECT",
    );
  }
  const match = /^([a-z0-9.-]+):(\d{2,5})$/i.exec(firestore);
  if (!match || !/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(authEmulatorUrl)) {
    throw new FirebaseConfigError("Emulator addresses must be local (127.0.0.1 or localhost).", "NOT_EMULATOR");
  }
  const [, host, port] = match;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new FirebaseConfigError("The Firestore emulator must be local.", "NOT_EMULATOR");
  }
  return {
    projectId,
    // Emulators accept any API key; this value grants nothing.
    apiKey: "demo-api-key",
    authEmulatorUrl,
    firestoreEmulatorHost: host,
    firestoreEmulatorPort: Number(port),
  };
}
