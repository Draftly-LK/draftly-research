// F-U1: emulator-only configuration guard (ADR-012; Phase 04 requirement 6).
import { describe, expect, it } from "vitest";
import { readFirebaseEnv } from "./firebase-config";

describe("[F-U1][NFR-01][NFR-02] Firebase configuration is emulator-only", () => {
  it("defaults to the demo project and local emulators", () => {
    expect(readFirebaseEnv({})).toMatchObject({
      projectId: "demo-draftly-portal",
      authEmulatorUrl: "http://127.0.0.1:9099",
      firestoreEmulatorHost: "127.0.0.1",
      firestoreEmulatorPort: 8080,
    });
  });

  it("refuses a live (non demo-) project", () => {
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
});
