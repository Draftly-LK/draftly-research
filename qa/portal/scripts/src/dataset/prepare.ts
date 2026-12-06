// `dataset prepare`: run the legacy Python build (unchanged) into a temporary directory, check
// its provenance against the frozen inputs, split restricted data out, and write a versioned
// artifact (DATABASE_DESIGN.md section 6 steps 1 to 3; FR-044). No network, no Firestore.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDataset,
  DatasetError,
  legacyActSchema,
  legacyBundleSchema,
  type LegacyAct,
  type ResearchRecord,
} from "@draftly-portal/contract";
import { OperatorError } from "../lib/guard.ts";
import { sha256, writeArtifact, type DatasetManifest, type Provenance } from "./artifact.ts";

/** Repository root (the directory holding `qa/` and `data/`). */
export const REPO_ROOT = resolve(fileURLToPath(new URL("../../../../../", import.meta.url)));
const WRAPPER = fileURLToPath(new URL("../../prepare/legacy_bundle.py", import.meta.url));

const INPUT = {
  build: "qa/application/build.py",
  wrapper: relative(REPO_ROOT, WRAPPER).split("\\").join("/"),
  drafts: "qa/data/qa/proposed-gold.jsonl",
  corpusManifest: "qa/data/corpus/manifest.json",
  acts: "qa/data/corpus/acts.jsonl",
  registry: "data/legal-sources/manifests/source-registry.csv",
  benchmark: "data/evaluvation/statutory-qa-v1",
};

export interface PrepareOptions {
  outDir: string;
  /** Python interpreter for the legacy build (default: $DRAFTLY_PYTHON, then python3). */
  python?: string;
  repoRoot?: string;
}

/** The legacy bundle as built by qa/application/build.py, parsed with the contract schemas. */
export interface LegacyBuild {
  bundle: ReturnType<typeof legacyBundleSchema.parse>;
  acts: LegacyAct[];
}

export function runLegacyBuild(python: string, outDir: string): LegacyBuild {
  try {
    execFileSync(python, ["-B", WRAPPER, "--out", outDir], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
    });
  } catch (e) {
    const stderr = (e as { stderr?: Buffer }).stderr?.toString().trim() ?? String(e);
    throw new OperatorError(`The legacy build failed: ${stderr.split("\n").slice(-3).join(" ")}`, "LEGACY_BUILD_FAILED");
  }
  const data = join(outDir, "data");
  const bundle = parseOrReject(legacyBundleSchema, JSON.parse(readFileSync(join(data, "questions.json"), "utf8")), "questions.json");
  const acts = readdirSync(join(data, "acts"))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => parseOrReject(legacyActSchema, JSON.parse(readFileSync(join(data, "acts", f), "utf8")), `acts/${f}`));
  return { bundle, acts };
}

function parseOrReject<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } } }, value: unknown, what: string): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new DatasetError([`${what}: ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`]);
  return r.data;
}

const readRows = (path: string): Array<Record<string, unknown>> =>
  readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as Record<string, unknown>);

/**
 * Check the bundle against the frozen inputs: corpus file hashes from the corpus manifest,
 * the corpus fingerprint (recomputed as scripts/statutory-qa/build_corpus.py does) and the
 * draft version (recomputed as build.py does).
 */
export function provenanceProblems(root: string, build: LegacyBuild): string[] {
  const p: string[] = [];
  const corpus = JSON.parse(readFileSync(join(root, INPUT.corpusManifest), "utf8")) as {
    corpus_fingerprint: string;
    files: Record<string, string>;
  };
  for (const [file, expected] of Object.entries(corpus.files)) {
    if (sha256(readFileSync(join(root, file))) !== expected) p.push(`${file} does not match the corpus manifest`);
  }
  const fpSource = readRows(join(root, INPUT.acts))
    .map((a) => `${String(a.source_file)} ${String(a.source_sha256)}`)
    .join("\n");
  const fingerprint = sha256(fpSource);
  if (fingerprint !== corpus.corpus_fingerprint) p.push("the corpus fingerprint cannot be reproduced from acts.jsonl");
  if (build.bundle.fingerprint !== corpus.corpus_fingerprint) p.push("the bundle fingerprint differs from the corpus manifest");
  const drafts = readFileSync(join(root, INPUT.drafts));
  const draftVersion = sha256(Buffer.from(drafts.toString("binary").replace(/\r\n/g, "\n"), "binary"));
  if (build.bundle.draftVersion !== draftVersion) p.push("the bundle draft version differs from proposed-gold.jsonl");
  return p;
}

/** research_status and verified_pass per question, from the draft records (restricted data). */
export function researchRecords(root: string): Map<string, ResearchRecord> {
  const out = new Map<string, ResearchRecord>();
  for (const row of readRows(join(root, INPUT.drafts))) {
    const id = String(row.benchmark_question_id);
    if (typeof row.research_status !== "string" || typeof row.verified_pass !== "boolean") {
      throw new DatasetError([`${id}: research_status or verified_pass is missing`]);
    }
    if (out.has(id)) throw new DatasetError([`duplicate draft record ${id}`]);
    out.set(id, { researchStatus: row.research_status, verifiedPass: row.verified_pass });
  }
  return out;
}

/** Every file the dataset is derived from, with its SHA-256 (relative POSIX paths). */
export function inputFiles(root: string): string[] {
  const matters = [...new Set(readRows(join(root, INPUT.drafts)).map((r) => String(r.benchmark_matter_id)))].sort();
  const corpus = JSON.parse(readFileSync(join(root, INPUT.corpusManifest), "utf8")) as { files: Record<string, string> };
  return [
    INPUT.build,
    INPUT.wrapper,
    INPUT.drafts,
    INPUT.corpusManifest,
    ...Object.keys(corpus.files),
    INPUT.registry,
    ...matters.map((m) => `${INPUT.benchmark}/candidates/matters/${m}.json`),
    ...matters.map((m) => `${INPUT.benchmark}/annotations/matters/${m}/legal-map.json`),
  ];
}

function provenance(root: string): Provenance {
  const files = inputFiles(root);
  const inputs: Record<string, string> = {};
  for (const f of files) {
    if (!existsSync(join(root, f))) throw new DatasetError([`input ${f} is missing`]);
    inputs[f] = sha256(readFileSync(join(root, f)));
  }
  // The last commit touching any input, only when every input is committed (else null).
  let sourceCommit: string | null = null;
  try {
    const dirty = execFileSync("git", ["-C", root, "status", "--porcelain", "--", ...files], { encoding: "utf8" });
    if (!dirty.trim()) {
      const head = execFileSync("git", ["-C", root, "log", "-1", "--format=%H", "--", ...files], { encoding: "utf8" }).trim();
      sourceCommit = /^[0-9a-f]{40}$/.test(head) ? head : null;
    }
  } catch {
    sourceCommit = null;
  }
  return { sourceCommit, inputs };
}

export function prepareDataset(o: PrepareOptions): DatasetManifest {
  const root = o.repoRoot ?? REPO_ROOT;
  const python = o.python ?? process.env.DRAFTLY_PYTHON ?? "python3";
  const work = mkdtempSync(join(tmpdir(), "draftly-legacy-bundle-"));
  try {
    const build = runLegacyBuild(python, join(work, "bundle"));
    const problems = provenanceProblems(root, build);
    if (problems.length) throw new DatasetError(problems);
    const prepared = buildDataset(build.bundle, build.acts, researchRecords(root));
    return writeArtifact(o.outDir, prepared, provenance(root));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
