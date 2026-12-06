// Phase 09 secret scan (NFR-02, S13): fails if a file Git would commit under qa/portal looks like
// it holds a credential. Scans tracked and untracked, not ignored, files. Patterns only: a pass is
// not proof that no secret exists. Firebase web API keys are public identifiers, but none exist
// yet; when Phase 10 adds the web config, allow that one value here deliberately.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";

const PATTERNS = [
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/],
  ["private key block", /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/],
  ["service account private_key field", /"private_key"\s*:\s*"-----BEGIN/],
  ["NVIDIA API key", /nvapi-[A-Za-z0-9_-]{20,}/],
  ["GitHub token", /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/],
  ["OpenAI-style key", /\bsk-[A-Za-z0-9]{32,}/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["Google OAuth client secret", /GOCSPX-[A-Za-z0-9_-]{20,}/],
];
const SELF = "tools/secret-scan.mjs";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "."], { encoding: "utf8" })
  .split("\0")
  .filter((f) => f && f !== SELF);
const findings = [];
for (const file of files) {
  let text;
  try {
    if (statSync(file).size > 5_000_000) continue;
    text = readFileSync(file, "utf8");
  } catch {
    continue; // deleted in the work tree, or unreadable
  }
  if (text.includes("\0")) continue; // binary
  for (const [name, re] of PATTERNS) if (re.test(text)) findings.push(`${file}: ${name}`);
}
if (findings.length) {
  console.error(`Secret scan: ${findings.length} finding(s). Values are not printed.\n  ${findings.join("\n  ")}`);
  process.exit(1);
}
console.log(`Secret scan: ${files.length} files checked, no credential patterns found.`);
