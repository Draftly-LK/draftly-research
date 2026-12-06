// The production security headers live in ../firebase.json (Firebase Hosting, Phase 10). The local
// preview server (Playwright) serves the same headers, with the Content Security Policy widened
// only by the local emulator addresses, so every end-to-end run exercises the production policy.
import { readFileSync } from "node:fs";

interface HostingHeaders {
  hosting: { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
}

/** The headers firebase.json applies to every path ("**"). */
export function productionHeaders(firebaseJson: string): Record<string, string> {
  const config = JSON.parse(readFileSync(firebaseJson, "utf8")) as HostingHeaders;
  const all = config.hosting.headers.find((h) => h.source === "**");
  if (!all) throw new Error('firebase.json hosting has no headers for "**"');
  return Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
}

/**
 * The same headers for the local preview against the emulators: the emulator origins are added to
 * connect-src and frame-src, HTTPS upgrades and HSTS are dropped (the emulators speak plain HTTP).
 */
export function previewHeaders(firebaseJson: string, origins: readonly string[]): Record<string, string> {
  const headers = productionHeaders(firebaseJson);
  const csp = (headers["Content-Security-Policy"] ?? "")
    .split(";")
    .map((d) => d.trim())
    .filter((d) => d && d !== "upgrade-insecure-requests")
    .map((d) => (/^(connect-src|frame-src) /.test(d) ? `${d} ${origins.join(" ")}` : d))
    .join("; ");
  const { "Strict-Transport-Security": _hsts, ...rest } = headers;
  return { ...rest, "Content-Security-Policy": csp };
}
