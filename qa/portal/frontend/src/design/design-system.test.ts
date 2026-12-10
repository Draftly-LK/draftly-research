// U-U9, U-U10 and token provenance (DESIGN_SYSTEM.md sections 3-6).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// happy-dom gives import.meta.url a non-file scheme, so resolve from the working directory.
const src = [resolve("frontend/src"), resolve("src")].find((p) => existsSync(join(p, "styles/tokens.css"))) ?? "";
const sha = (p: string) =>
  createHash("sha256")
    .update(readFileSync(join(src, p)))
    .digest("hex");

describe("[U-U9] licensed fonts are the unmodified upstream files", () => {
  it.each([
    ["assets/fonts/ibm-plex-sans.woff2", "e291b60bbb1859d657bb5ce619ac7bb72f66b65eaad569ca1248ce668f04361c"],
    ["assets/fonts/ibm-plex-sans.OFL.txt", "7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da"],
    ["assets/fonts/source-serif-4.woff2", "11003b7885b648b7e5440d1ec8b0d3b2245a53fd5c8ab53adfa86a0175b315e7"],
    ["assets/fonts/source-serif-4.OFL.txt", "5f94c3fd3a23131a417ab5a0c8452de57e70c3cfb9f604d88241f7065ebf9fd9"],
  ])("%s", (file, hash) => {
    expect(sha(file)).toBe(hash);
  });
});

describe("[DESIGN_SYSTEM §3] Draftly tokens match draftly-platform b7b7591", () => {
  const tokens = readFileSync(join(src, "styles/tokens.css"), "utf8");
  it.each([
    ["--canvas", "#f3f5f8"],
    ["--surface", "#ffffff"],
    ["--ink", "#0f1b2e"],
    ["--muted-ink", "#566377"],
    ["--border-control", "#7b8899"],
    ["--ring", "#1b3358"],
    ["--ring-on-dark", "#c69436"],
    ["--selected-bg", "#eaf0f8"],
    ["--amber-text", "var(--ink)"],
    ["--primary-bg", "rgb(249 232 198 / 0.96)"],
    ["--primary-border", "#ad7b24"],
    ["--red", "#a43d45"],
    ["--teal", "#176b75"],
    ["--success", "#1f6b3a"],
    ["--navy-900", "#0f1f38"],
    ["--shadow-dialog", "0 16px 48px rgb(15 27 46 / 0.16)"],
  ])("%s is %s", (name, value) => {
    expect(tokens).toContain(`${name}: ${value};`);
  });
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    // Class names live in components (.tsx); configuration such as lib/cn.ts is not scanned.
    return /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [p] : [];
  });
}

describe("[U-U10] styling rules (DESIGN_SYSTEM.md sections 4, 6.2, 8)", () => {
  const files = sourceFiles(src);
  const forbidden: Array<[string, RegExp]> = [
    [
      "shadcn token class",
      /(?<![\w-])(?:bg|text|border|ring)-(?:primary|secondary|accent|muted|destructive|popover|card|background|foreground|input)(?:-foreground)?(?![\w-])/,
    ],
    ["bare rounded utility", /(?<![\w-])rounded(?![\w-])/],
    [
      "default Tailwind palette colour",
      /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|zinc|gray|neutral|stone|blue|green|yellow|orange|indigo|sky|emerald)-\d{2,3}\b/,
    ],
    ["raw hex colour in a component", /#[0-9a-fA-F]{6}\b/],
    [
      // Absolutely positioned children (sr-only text) escape an unpositioned scroll container and make the
      // whole page scroll. A native <dialog> (the line with backdrop:) is positioned fixed by the browser.
      "unpositioned scroll container",
      /^(?!.*(?<![\w-])(?:relative|absolute|fixed|sticky)(?![\w-]))(?!.*backdrop:).*(?<![\w-])overflow-(?:x-|y-)?(?:auto|scroll)(?![\w-])/,
    ],
  ];
  it("finds the source files", () => {
    expect(files.length).toBeGreaterThan(5);
  });
  for (const [label, pattern] of forbidden) {
    it(`no ${label}`, () => {
      const hits = files.flatMap((f) =>
        readFileSync(f, "utf8")
          .split("\n")
          .flatMap((line, i) => (pattern.test(line) ? [`${f.slice(src.length)}:${i + 1}: ${line.trim()}`] : [])),
      );
      expect(hits).toEqual([]);
    });
  }
});
