// ESLint flat config for the portal workspaces (ARCHITECTURE.md ADR-011 section 13.1).
import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const firebaseOutsideLib = {
  group: ["firebase", "firebase/*"],
  message: "Only frontend/src/lib may import the Firebase SDK (ADR-011 section 13.1).",
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "reports/**",
      "frontend/playwright-report/**",
      "frontend/test-results/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["frontend/src/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks, "jsx-a11y": jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.strict.rules,
      "no-restricted-imports": ["error", { patterns: [firebaseOutsideLib] }],
    },
  },
  {
    files: ["frontend/src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            firebaseOutsideLib,
            {
              group: ["@/features/*", "@/app/*", "@/lib/session/*", "@/lib/firebase*"],
              message: "components/ may not depend on features, app or data access.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["frontend/src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            firebaseOutsideLib,
            { group: ["@/features/*"], message: "Features may not import other features." },
          ],
        },
      ],
    },
  },
  {
    files: ["frontend/src/lib/**/*.{ts,tsx}", "frontend/src/**/*.integration.test.ts"],
    rules: { "no-restricted-imports": "off" },
  },
);
