// Firebase configuration for the portal (PHASE_10_DEPLOYMENT_PLAN.md §2.3, §8).
// Two modes. "emulator" (the default) accepts only a demo- project and local emulators, as in
// Phases 04 to 09. "live" must be asked for explicitly with VITE_FIREBASE_MODE=live and needs the
// real web configuration, which Firebase documents as public (it is not a secret).

export interface EmulatorEnv {
  mode: "emulator";
  projectId: string;
  apiKey: string;
  authEmulatorUrl: string;
  firestoreEmulatorHost: string;
  firestoreEmulatorPort: number;
}

export interface LiveEnv {
  mode: "live";
  projectId: string;
  apiKey: string;
  appId: string;
  /** Hosts allowed as the sign-in domain: the project's two Hosting domains and an optional custom one. */
  authDomains: string[];
}

export type FirebaseEnv = EmulatorEnv | LiveEnv;

export class FirebaseConfigError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "FirebaseConfigError";
    this.code = code;
  }
}

type RawEnv = Record<string, string | boolean | undefined>;

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const API_KEY = /^AIza[0-9A-Za-z_-]{35}$/;
const APP_ID = /^1:\d+:web:[0-9a-f]+$/;
const HOST = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Build and validate the configuration from Vite env variables. */
export function readFirebaseEnv(env: RawEnv): FirebaseEnv {
  return env.VITE_FIREBASE_MODE === "live" ? readLive(env) : readEmulator(env);
}

function readEmulator(env: RawEnv): EmulatorEnv {
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID ?? "demo-draftly-portal");
  const authEmulatorUrl = String(env.VITE_AUTH_EMULATOR_URL ?? "http://127.0.0.1:9099");
  const firestore = String(env.VITE_FIRESTORE_EMULATOR ?? "127.0.0.1:8080");
  if (!/^demo-[a-z0-9-]+$/.test(projectId)) {
    throw new FirebaseConfigError(
      `Project "${projectId}" is not a demo- project. A live project needs VITE_FIREBASE_MODE=live.`,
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
    mode: "emulator",
    projectId,
    // Emulators accept any API key; this value grants nothing.
    apiKey: "demo-api-key",
    authEmulatorUrl,
    firestoreEmulatorHost: host,
    firestoreEmulatorPort: Number(port),
  };
}

function readLive(env: RawEnv): LiveEnv {
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID ?? "");
  const apiKey = String(env.VITE_FIREBASE_API_KEY ?? "");
  const appId = String(env.VITE_FIREBASE_APP_ID ?? "");
  const custom = String(env.VITE_FIREBASE_CUSTOM_DOMAIN ?? "").toLowerCase();
  if (!PROJECT_ID.test(projectId) || projectId.startsWith("demo-")) {
    throw new FirebaseConfigError(`"${projectId}" is not a valid live project ID.`, "BAD_PROJECT");
  }
  if (!API_KEY.test(apiKey))
    throw new FirebaseConfigError("VITE_FIREBASE_API_KEY is missing or malformed.", "BAD_API_KEY");
  if (!APP_ID.test(appId)) throw new FirebaseConfigError("VITE_FIREBASE_APP_ID is missing or malformed.", "BAD_APP_ID");
  if (custom && !HOST.test(custom)) {
    throw new FirebaseConfigError("VITE_FIREBASE_CUSTOM_DOMAIN must be a bare host name.", "BAD_DOMAIN");
  }
  if (env.VITE_FIRESTORE_EMULATOR || env.VITE_AUTH_EMULATOR_URL) {
    throw new FirebaseConfigError("Emulator settings cannot be combined with a live project.", "MIXED_CONFIG");
  }
  const authDomains = [`${projectId}.web.app`, `${projectId}.firebaseapp.com`, ...(custom ? [custom] : [])];
  return { mode: "live", projectId, apiKey, appId, authDomains };
}

/**
 * The sign-in domain for a live project: the host serving the app when it is one of the project's
 * domains, so redirect sign-in keeps working under browser storage partitioning (Firebase's
 * "redirect best practices", option 1). Anywhere else, the firebaseapp.com domain.
 */
export function authDomainFor(env: LiveEnv, servingHost: string | undefined): string {
  const host = (servingHost ?? "").toLowerCase();
  return env.authDomains.includes(host) ? host : `${env.projectId}.firebaseapp.com`;
}
