// F-U1: configuration guard (ADR-012; Phase 04 requirement 6; PHASE_10_DEPLOYMENT_PLAN.md §2.3).
import { describe, expect, it } from "vitest";
import { authDomainFor, readFirebaseEnv, type LiveEnv } from "./firebase-config";

// Built at run time so the secret scan does not see a key-shaped literal (it is not a real key).
const FAKE_KEY = "AIza" + "x".repeat(35);
const live = {
  VITE_FIREBASE_MODE: "live",
  VITE_FIREBASE_PROJECT_ID: "draftly-qa-portal-staging",
  VITE_FIREBASE_API_KEY: FAKE_KEY,
  VITE_FIREBASE_APP_ID: "1:123456789:web:abc123",
};

describe("[F-U1][NFR-01][NFR-02] Firebase configuration", () => {
  it("defaults to the demo project and local emulators", () => {
    expect(readFirebaseEnv({})).toMatchObject({
      mode: "emulator",
      projectId: "demo-draftly-portal",
      authEmulatorUrl: "http://127.0.0.1:9099",
      firestoreEmulatorHost: "127.0.0.1",
      firestoreEmulatorPort: 8080,
    });
  });

  it("refuses a live project unless live mode is asked for", () => {
    expect(() => readFirebaseEnv({ VITE_FIREBASE_PROJECT_ID: "draftly-production" })).toThrow(
      expect.objectContaining({ code: "NOT_DEMO_PROJECT" }),
    );
  });

  it("refuses non-local emulator addresses", () => {
    expect(() => readFirebaseEnv({ VITE_FIRESTORE_EMULATOR: "firestore.googleapis.com:443" })).toThrow(
      expect.objectContaining({ code: "NOT_EMULATOR" }),
    );
    expect(() => readFirebaseEnv({ VITE_AUTH_EMULATOR_URL: "https://identitytoolkit.googleapis.com" })).toThrow(
      expect.objectContaining({ code: "NOT_EMULATOR" }),
    );
  });

  it("[P10] live mode accepts a complete web configuration", () => {
    expect(readFirebaseEnv(live)).toEqual({
      mode: "live",
      projectId: "draftly-qa-portal-staging",
      apiKey: FAKE_KEY,
      appId: "1:123456789:web:abc123",
      authDomains: ["draftly-qa-portal-staging.web.app", "draftly-qa-portal-staging.firebaseapp.com"],
    });
  });

  it.each([
    [{ VITE_FIREBASE_PROJECT_ID: "demo-draftly-portal" }, "BAD_PROJECT"],
    [{ VITE_FIREBASE_PROJECT_ID: "" }, "BAD_PROJECT"],
    [{ VITE_FIREBASE_API_KEY: "" }, "BAD_API_KEY"],
    [{ VITE_FIREBASE_APP_ID: "web-app" }, "BAD_APP_ID"],
    [{ VITE_FIREBASE_CUSTOM_DOMAIN: "https://evil.example/x" }, "BAD_DOMAIN"],
    [{ VITE_FIRESTORE_EMULATOR: "127.0.0.1:8080" }, "MIXED_CONFIG"],
  ])("[P10] live mode refuses %o", (change, code) => {
    expect(() => readFirebaseEnv({ ...live, ...change })).toThrow(expect.objectContaining({ code }));
  });

  it("[P10] the sign-in domain is the serving host only when it belongs to the project", () => {
    const env = readFirebaseEnv({ ...live, VITE_FIREBASE_CUSTOM_DOMAIN: "review.example.org" }) as LiveEnv;
    expect(authDomainFor(env, "draftly-qa-portal-staging.web.app")).toBe("draftly-qa-portal-staging.web.app");
    expect(authDomainFor(env, "REVIEW.example.org")).toBe("review.example.org");
    expect(authDomainFor(env, "attacker.example")).toBe("draftly-qa-portal-staging.firebaseapp.com");
    expect(authDomainFor(env, undefined)).toBe("draftly-qa-portal-staging.firebaseapp.com");
  });
});
