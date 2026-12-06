import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const frontendSrc = fileURLToPath(new URL("./frontend/src", import.meta.url));

// One shared emulator: files run one at a time across all projects.
export default defineConfig({
  test: {
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    projects: [
      {
        extends: true,
        test: { name: "emulator", include: ["firebase/tests/**/*.test.ts", "scripts/test/**/*.test.ts"] },
      },
      { extends: true, test: { name: "contract", include: ["contract/test/**/*.test.ts"] } },
      {
        extends: true,
        plugins: [react()],
        resolve: { alias: { "@": frontendSrc } },
        test: {
          name: "frontend",
          environment: "happy-dom",
          include: ["frontend/src/**/*.test.{ts,tsx}"],
          exclude: ["frontend/src/**/*.integration.test.ts"],
          setupFiles: ["frontend/src/test/setup.ts"],
        },
      },
      {
        extends: true,
        resolve: { alias: { "@": frontendSrc } },
        test: { name: "frontend-emulator", environment: "node", include: ["frontend/src/**/*.integration.test.ts"] },
      },
    ],
  },
});
