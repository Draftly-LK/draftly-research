// Seed the synthetic demo accounts into the Auth and Firestore emulators before the run.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export default function globalSetup() {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("Run end-to-end tests through `npm run e2e` in qa/portal (it starts the emulators).");
  }
  const cli = fileURLToPath(new URL("../../scripts/src/cli.ts", import.meta.url));
  execFileSync(process.execPath, [cli, "demo-seed", "--project", "demo-draftly-portal"], { stdio: "inherit" });
}
