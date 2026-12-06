// CI dependency gate: fail on any npm audit advisory that is not in the reviewed
// allowlist, and on allowlist entries past their review date. Never runs `audit fix`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const allow = JSON.parse(readFileSync(new URL("./audit-allowlist.json", import.meta.url), "utf8")).advisories;
const today = new Date().toISOString().slice(0, 10);

let raw;
try {
  raw = execFileSync("npm", ["audit", "--json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
} catch (error) {
  raw = error.stdout; // npm audit exits non-zero when advisories exist
}
const report = JSON.parse(raw);
const found = new Map();
for (const v of Object.values(report.vulnerabilities ?? {})) {
  for (const via of v.via) {
    if (typeof via === "object") found.set(via.url.split("/").pop(), `${via.name} (${via.severity}): ${via.title}`);
  }
}

const allowed = new Map(allow.map((a) => [a.id, a]));
const unreviewed = [...found].filter(([id]) => !allowed.has(id));
const expired = allow.filter((a) => found.has(a.id) && a.reviewBy < today);
const stale = allow.filter((a) => !found.has(a.id));

console.log(`npm audit: ${found.size} advisories; ${found.size - unreviewed.length} reviewed in the allowlist.`);
for (const a of stale) console.log(`note: ${a.id} (${a.package}) is no longer reported; remove it from the allowlist.`);
for (const [id, text] of unreviewed) console.error(`UNREVIEWED ${id} ${text}`);
for (const a of expired) console.error(`REVIEW OVERDUE ${a.id} (${a.package}) was due ${a.reviewBy}`);
if (unreviewed.length || expired.length) process.exit(1);
console.log("Dependency gate passed.");
