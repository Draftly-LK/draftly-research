// Versioned research dataset artifact (Phase 06): a directory of JSONL files plus a manifest.
// Written by `dataset prepare`, read and fully re-verified by `dataset import` and `dataset verify`.
// The artifact holds restricted agent notes, so it must live outside any Git work tree.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  agentNotesDocSchema,
  canonicalJson,
  DATASET_FORMAT,
  DATASET_FORMAT_VERSION,
  datasetCounts,
  datasetCountsSchema,
  datasetDocuments,
  DatasetError,
  datasetProblems,
  instrumentDocSchema,
  questionDocSchema,
  sectionDocSchema,
  type PreparedDataset,
} from "@draftly-portal/contract";
import { assertOutsideGit, OperatorError } from "../lib/guard.ts";

export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");

/** Hash of one Firestore document: its path and canonical data. */
export const documentHash = (path: string, data: unknown): string => sha256(`${path}\n${canonicalJson(data)}`);

/** Hash of the whole dataset: every document path and hash, sorted by path. */
export function contentHashOf(docs: ReadonlyArray<{ path: string; hash: string }>): string {
  const lines = docs.map((d) => `${d.path}\t${d.hash}`).sort();
  return sha256(lines.join("\n"));
}

export const ARTIFACT_FILES = {
  questions: "questions.jsonl",
  agentNotes: "agent-notes.jsonl",
  instruments: "instruments.jsonl",
  sections: "sections.jsonl",
} as const;

const fileEntry = z.strictObject({ sha256: z.string().regex(/^[0-9a-f]{64}$/), bytes: z.number().int(), lines: z.number().int() });

export const manifestSchema = z.strictObject({
  format: z.literal(DATASET_FORMAT),
  formatVersion: z.number().int(),
  status: z.literal("unverified"),
  datasetVersion: z.string(),
  corpusFingerprint: z.string(),
  draftVersion: z.string(),
  guidelineVersion: z.string(),
  sourceCommit: z.string().regex(/^[0-9a-f]{40}$/).nullable(),
  inputs: z.record(z.string(), z.string().regex(/^[0-9a-f]{64}$/)),
  counts: datasetCountsSchema,
  documentCount: z.number().int(),
  contentHash: z.string().regex(/^[0-9a-f]{64}$/),
  files: z.strictObject({
    [ARTIFACT_FILES.questions]: fileEntry,
    [ARTIFACT_FILES.agentNotes]: fileEntry,
    [ARTIFACT_FILES.instruments]: fileEntry,
    [ARTIFACT_FILES.sections]: fileEntry,
  }),
});
export type DatasetManifest = z.infer<typeof manifestSchema>;

export interface Provenance {
  sourceCommit: string | null;
  inputs: Record<string, string>;
}

export interface ArtifactDocument {
  path: string;
  data: Record<string, unknown>;
  hash: string;
}

export interface Artifact {
  manifest: DatasetManifest;
  dataset: PreparedDataset;
  documents: ArtifactDocument[];
}

const jsonl = (rows: readonly unknown[]): string => rows.map((r) => `${JSON.stringify(r)}\n`).join("");

function hashedDocuments(d: PreparedDataset): ArtifactDocument[] {
  return datasetDocuments(d).map((doc) => ({ ...doc, hash: documentHash(doc.path, doc.data) }));
}

/** Write a prepared dataset as a deterministic artifact. Output must be new or empty, outside Git. */
export function writeArtifact(outDir: string, d: PreparedDataset, provenance: Provenance): DatasetManifest {
  assertOutsideGit(outDir, "the dataset artifact");
  if (existsSync(outDir) && readdirSync(outDir).length) {
    throw new OperatorError(`Refusing to write into a non-empty directory: ${outDir}`, "OUT_NOT_EMPTY");
  }
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const bodies: Record<string, string> = {
    [ARTIFACT_FILES.questions]: jsonl(d.questions),
    [ARTIFACT_FILES.agentNotes]: jsonl(d.agentNotes),
    [ARTIFACT_FILES.instruments]: jsonl(d.instruments),
    [ARTIFACT_FILES.sections]: jsonl(d.sections),
  };
  const files = Object.fromEntries(
    Object.entries(bodies).map(([name, body]) => [
      name,
      { sha256: sha256(body), bytes: Buffer.byteLength(body), lines: body ? body.split("\n").length - 1 : 0 },
    ]),
  );
  const docs = hashedDocuments(d);
  const manifest = manifestSchema.parse({
    format: DATASET_FORMAT,
    formatVersion: DATASET_FORMAT_VERSION,
    status: "unverified",
    datasetVersion: d.datasetVersion,
    corpusFingerprint: d.corpusFingerprint,
    draftVersion: d.draftVersion,
    guidelineVersion: d.guidelineVersion,
    sourceCommit: provenance.sourceCommit,
    inputs: Object.fromEntries(Object.entries(provenance.inputs).sort(([a], [b]) => (a < b ? -1 : 1))),
    counts: datasetCounts(d),
    documentCount: docs.length,
    contentHash: contentHashOf(docs),
    files,
  });
  for (const [name, body] of Object.entries(bodies)) writeFileSync(join(outDir, name), body, { mode: 0o600 });
  writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  return manifest;
}

function readLines<T>(dir: string, name: string, entry: z.infer<typeof fileEntry>, schema: z.ZodType<T>): T[] {
  const path = join(dir, name);
  if (!existsSync(path)) throw new DatasetError([`${name} is missing`]);
  const body = readFileSync(path);
  if (sha256(body) !== entry.sha256) throw new DatasetError([`${name} does not match its manifest hash (corrupted or edited)`]);
  const lines = body.toString("utf8").split("\n");
  if (lines.pop() !== "") throw new DatasetError([`${name} does not end with a newline`]);
  return lines.map((line, i) => {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new DatasetError([`${name} line ${i + 1} is not JSON`]);
    }
    const r = schema.safeParse(value);
    if (!r.success) throw new DatasetError([`${name} line ${i + 1}: ${r.error.issues[0]?.path.join(".")} ${r.error.issues[0]?.message}`]);
    return r.data;
  });
}

/**
 * Read an artifact and verify everything: format and version support, file hashes, schemas,
 * referential integrity, counts and the content hash. Any failure throws DatasetError.
 */
export function readArtifact(dir: string): Artifact {
  const manifestPath = join(dir, "manifest.json");
  if (!existsSync(manifestPath)) throw new DatasetError([`no manifest.json in ${dir}`]);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    throw new DatasetError(["manifest.json is not JSON"]);
  }
  const head = z.object({ format: z.string(), formatVersion: z.number() }).safeParse(raw);
  if (!head.success || head.data.format !== DATASET_FORMAT) throw new DatasetError(["not a Draftly portal dataset artifact"]);
  if (head.data.formatVersion !== DATASET_FORMAT_VERSION) {
    throw new DatasetError([`artifact format version ${head.data.formatVersion} is not supported (expected ${DATASET_FORMAT_VERSION})`]);
  }
  const parsed = manifestSchema.safeParse(raw);
  if (!parsed.success) throw new DatasetError([`manifest.json: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`]);
  const m = parsed.data;
  const dataset: PreparedDataset = {
    datasetVersion: m.datasetVersion,
    corpusFingerprint: m.corpusFingerprint,
    draftVersion: m.draftVersion,
    guidelineVersion: m.guidelineVersion,
    questions: readLines(dir, ARTIFACT_FILES.questions, m.files[ARTIFACT_FILES.questions], questionDocSchema),
    agentNotes: readLines(dir, ARTIFACT_FILES.agentNotes, m.files[ARTIFACT_FILES.agentNotes], agentNotesDocSchema),
    instruments: readLines(dir, ARTIFACT_FILES.instruments, m.files[ARTIFACT_FILES.instruments], instrumentDocSchema),
    sections: readLines(dir, ARTIFACT_FILES.sections, m.files[ARTIFACT_FILES.sections], sectionDocSchema),
  };
  const problems = datasetProblems(dataset);
  if (problems.length) throw new DatasetError(problems);
  if (canonicalJson(datasetCounts(dataset)) !== canonicalJson(m.counts)) throw new DatasetError(["counts do not match the manifest"]);
  const documents = hashedDocuments(dataset);
  if (documents.length !== m.documentCount) throw new DatasetError(["document count does not match the manifest"]);
  if (contentHashOf(documents) !== m.contentHash) throw new DatasetError(["content hash does not match the manifest"]);
  return { manifest: m, dataset, documents };
}
