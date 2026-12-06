// Research dataset contract (Phase 06): typed schemas for the legacy bundle written by
// qa/application/build.py, the Firestore documents imported from it, the split between
// reviewer-visible and restricted data (FR-025), and referential integrity (FR-044).
// DATABASE_DESIGN.md sections 3.2 to 3.4 and 6. Pure: no I/O, usable by scripts and the client.
import { z } from "zod";

export const DATASET_FORMAT = "draftly-portal-dataset";
export const DATASET_FORMAT_VERSION = 1;
/** Guideline versions this portal build can serve. A new guide needs a new contract version. */
export const SUPPORTED_GUIDELINE_VERSIONS = ["1"] as const;
/** Tier A benchmark size, asserted by the legacy build and again here. */
export const EXPECTED_QUESTION_COUNT = 144;
/** Claim fact labels for facts quoted from the original scenario; they have no fact record. */
export const BACKGROUND_FACT_PREFIX = "BG-";

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const SECTION_ID = /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_-]{1,64}$/;
const HEX64 = /^[0-9a-f]{64}$/;

export const idSchema = z.string().regex(SAFE_ID);
export const sectionIdSchema = z.string().regex(SECTION_ID);
const nodeIdSchema = z.string().min(1).max(200);
const sha256Schema = z.string().regex(HEX64);

// ---------- shared parts ----------

const factSchema = z.strictObject({ id: idSchema, text: z.string() });
const answerSchema = z.strictObject({
  issue: z.string(),
  rule: z.string(),
  application: z.string(),
  conclusion: z.string(),
});
export const CLAIM_TYPES = ["rule", "application", "conclusion"] as const;
const claimSchema = z.strictObject({
  id: idSchema,
  type: z.enum(CLAIM_TYPES),
  text: z.string(),
  citations: z.array(idSchema),
  facts: z.array(idSchema),
});
const pinpointSchema = z.strictObject({ id: nodeIdSchema.nullable(), text: z.string() }).nullable();

/** Reviewer-visible citation fields (no agent label, rationale or verifier note). */
const citationShape = {
  id: idSchema,
  sectionId: sectionIdSchema,
  actId: idSchema,
  citation: z.string(),
  excerpt: z.string(),
  pinpoint: pinpointSchema,
  subsection: z.string().nullable(),
};
export const citationSchema = z.strictObject(citationShape);

const questionShape = {
  id: idSchema,
  matter: idSchema,
  date: z.string(),
  session: z.string(),
  question: z.string(),
  background: z.string(),
  facts: z.array(factSchema),
  answer: answerSchema,
};

// ---------- legacy bundle (build.py output, the import source) ----------

export const legacyCitationSchema = z.strictObject({
  ...citationShape,
  agentLabel: z.string().nullable(),
  reason: z.string().nullable(),
  verifier: z.string().nullable(),
});

export const legacyQuestionSchema = z.strictObject({
  ...questionShape,
  citations: z.array(legacyCitationSchema),
  claims: z.array(claimSchema),
  agentBlocker: z.string().nullable(),
});
export type LegacyQuestion = z.infer<typeof legacyQuestionSchema>;

export const legacyBundleSchema = z.strictObject({
  fingerprint: sha256Schema,
  draftVersion: sha256Schema,
  guidelineVersion: z.string(),
  questions: z.array(legacyQuestionSchema),
});
export type LegacyBundle = z.infer<typeof legacyBundleSchema>;

const amendmentEventSchema = z.strictObject({
  operation: z.string(),
  instrument: idSchema.nullable(),
  year: z.number().int(),
  amending_section: z.string(),
  target: sectionIdSchema.nullable(),
  hasAct: z.boolean(),
});

/** One statutory section, identical in the legacy act file and in Firestore. */
export const sectionDocSchema = z.strictObject({
  id: sectionIdSchema,
  number: z.string(),
  heading: z.string(),
  citation: z.string(),
  body: z.string(),
  events: z.array(amendmentEventSchema),
  linked: z.array(sectionIdSchema),
});
export type SectionDoc = z.infer<typeof sectionDocSchema>;

const instrumentShape = {
  id: idSchema,
  title: z.string(),
  label: z.string(),
  edition: z.string(),
  publisher: z.string(),
  amends: idSchema.nullable(),
  source: z.url({ protocol: /^https?$/ }).nullable(),
};

export const legacyActSchema = z.strictObject({ ...instrumentShape, sections: z.array(sectionDocSchema) });
export type LegacyAct = z.infer<typeof legacyActSchema>;

// ---------- Firestore documents ----------

/** `datasets/{v}/questions/{qid}`: reviewer-visible question (DATABASE_DESIGN.md 3.3). */
export const questionDocSchema = z.strictObject({
  ...questionShape,
  claims: z.array(claimSchema),
  citations: z.array(citationSchema),
  citationIds: z.array(idSchema),
  order: z.number().int().nonnegative(),
});
export type QuestionDoc = z.infer<typeof questionDocSchema>;

/** `datasets/{v}/agentNotes/{qid}`: restricted agent assessments (FR-025; no client access). */
export const agentNotesDocSchema = z.strictObject({
  questionId: idSchema,
  blocker: z.string().nullable(),
  researchStatus: z.string().min(1),
  verifiedPass: z.boolean(),
  citations: z.record(
    idSchema,
    z.strictObject({ label: z.string().nullable(), reason: z.string().nullable(), verifier: z.string().nullable() }),
  ),
});
export type AgentNotesDoc = z.infer<typeof agentNotesDocSchema>;

/** `datasets/{v}/instruments/{actId}`: instrument metadata and table of contents (ADR-005 fallback). */
export const instrumentDocSchema = z.strictObject({
  ...instrumentShape,
  contents: z.array(z.strictObject({ id: sectionIdSchema, number: z.string(), heading: z.string() })),
});
export type InstrumentDoc = z.infer<typeof instrumentDocSchema>;

export const DATASET_STATES = ["staged", "active", "retired"] as const;

export const datasetCountsSchema = z.strictObject({
  questions: z.number().int(),
  matters: z.number().int(),
  instruments: z.number().int(),
  sections: z.number().int(),
  citations: z.number().int(),
  distinctCitationIds: z.number().int(),
  claims: z.number().int(),
  facts: z.number().int(),
  questionsWithBlocker: z.number().int(),
});
export type DatasetCounts = z.infer<typeof datasetCountsSchema>;

/** `datasets/{v}` as clients read it. Timestamps come from the SDK and are left untyped. */
export const datasetDocSchema = z.object({
  datasetVersion: z.string(),
  corpusFingerprint: sha256Schema,
  draftVersion: sha256Schema,
  guidelineVersion: z.string(),
  state: z.enum(DATASET_STATES),
  status: z.literal("unverified"),
  counts: datasetCountsSchema,
  contentHash: sha256Schema,
  corpusSource: z.literal("firestore"),
});
export type DatasetDoc = z.infer<typeof datasetDocSchema>;

/** `assignments/{aid}` (DATABASE_DESIGN.md 3.5). */
export const assignmentDocSchema = z.object({
  uid: z.string().min(1),
  datasetVersion: z.string().min(1),
  questionId: idSchema,
  guidelineVersion: z.string(),
  citationIds: z.array(idSchema),
  active: z.boolean(),
  assignedBy: z.string(),
  assignedAt: z.unknown(),
  /** Copies of the question's matter and dataset position (Phase 09; absent on older assignments). */
  matter: idSchema.optional(),
  order: z.number().int().nonnegative().optional(),
});
export type AssignmentDoc = z.infer<typeof assignmentDocSchema>;

/** `reviews/{aid}`: the fields the dashboard and history read (DATABASE_DESIGN.md 3.6). */
export const reviewStatusSchema = z.object({
  uid: z.string().min(1),
  datasetVersion: z.string().min(1),
  questionId: idSchema,
  state: z.enum(["draft", "submitted"]),
  revision: z.number().int().positive(),
  updatedAt: z.unknown(),
  submittedAt: z.unknown(),
});
export type ReviewStatusDoc = z.infer<typeof reviewStatusSchema>;

// ---------- identifiers and paths ----------

/** `sqa1-{draft[0:12]}-{fingerprint[0:12]}-g{guideline}` (DATABASE_DESIGN.md 3.2). */
export function datasetVersionId(draftVersion: string, corpusFingerprint: string, guidelineVersion: string): string {
  return `sqa1-${draftVersion.slice(0, 12)}-${corpusFingerprint.slice(0, 12)}-g${guidelineVersion}`;
}

export const assignmentId = (datasetVersion: string, questionId: string, uid: string): string =>
  `${datasetVersion}__${questionId}__${uid}`;

export const datasetPaths = {
  dataset: (v: string) => `datasets/${v}`,
  question: (v: string, qid: string) => `datasets/${v}/questions/${qid}`,
  agentNotes: (v: string, qid: string) => `datasets/${v}/agentNotes/${qid}`,
  instrument: (v: string, actId: string) => `datasets/${v}/instruments/${actId}`,
  /** Section IDs are `{actId}/{local}`; Firestore IDs cannot contain "/", so sections nest under the instrument. */
  section(v: string, sectionId: string): string {
    const [actId, local] = splitSectionId(sectionId);
    return `datasets/${v}/instruments/${actId}/sections/${local}`;
  },
};

export function splitSectionId(sectionId: string): [string, string] {
  const at = sectionId.indexOf("/");
  if (at <= 0 || !SECTION_ID.test(sectionId)) throw new DatasetError([`invalid section ID ${JSON.stringify(sectionId)}`]);
  return [sectionId.slice(0, at), sectionId.slice(at + 1)];
}

// ---------- split and merge ----------

export interface ResearchRecord {
  researchStatus: string;
  verifiedPass: boolean;
}

/** Split a legacy question into its reviewer-visible document and its restricted agent notes. */
export function splitLegacyQuestion(
  q: LegacyQuestion,
  order: number,
  research: ResearchRecord,
): { question: QuestionDoc; agentNotes: AgentNotesDoc } {
  const citations = q.citations.map((c) => ({
    id: c.id,
    sectionId: c.sectionId,
    actId: c.actId,
    citation: c.citation,
    excerpt: c.excerpt,
    pinpoint: c.pinpoint,
    subsection: c.subsection,
  }));
  return {
    question: {
      id: q.id,
      matter: q.matter,
      date: q.date,
      session: q.session,
      question: q.question,
      background: q.background,
      facts: q.facts,
      answer: q.answer,
      claims: q.claims,
      citations,
      citationIds: citations.map((c) => c.id),
      order,
    },
    agentNotes: {
      questionId: q.id,
      blocker: q.agentBlocker,
      researchStatus: research.researchStatus,
      verifiedPass: research.verifiedPass,
      citations: Object.fromEntries(
        q.citations.map((c) => [c.id, { label: c.agentLabel, reason: c.reason, verifier: c.verifier }]),
      ),
    },
  };
}

/** Inverse of splitLegacyQuestion, in legacy key order: proves the split loses nothing. */
export function mergeToLegacyQuestion(question: QuestionDoc, notes: AgentNotesDoc): LegacyQuestion {
  return {
    id: question.id,
    matter: question.matter,
    date: question.date,
    session: question.session,
    question: question.question,
    background: question.background,
    facts: question.facts,
    answer: question.answer,
    citations: question.citations.map((c) => {
      const n = notes.citations[c.id];
      if (!n) throw new DatasetError([`${question.id}: no agent notes for citation ${c.id}`]);
      return { ...c, agentLabel: n.label, reason: n.reason, verifier: n.verifier };
    }),
    claims: question.claims,
    agentBlocker: notes.blocker,
  };
}

export function instrumentFromLegacy(act: LegacyAct): { instrument: InstrumentDoc; sections: SectionDoc[] } {
  return {
    instrument: {
      id: act.id,
      title: act.title,
      label: act.label,
      edition: act.edition,
      publisher: act.publisher,
      amends: act.amends,
      source: act.source,
      contents: act.sections.map((s) => ({ id: s.id, number: s.number, heading: s.heading })),
    },
    sections: act.sections,
  };
}

export function legacyActFrom(instrument: InstrumentDoc, sections: ReadonlyMap<string, SectionDoc>): LegacyAct {
  const { contents, ...meta } = instrument;
  return {
    ...meta,
    sections: contents.map((c) => {
      const s = sections.get(c.id);
      if (!s) throw new DatasetError([`${instrument.id}: section ${c.id} is missing`]);
      return s;
    }),
  };
}

// ---------- prepared dataset and integrity ----------

export class DatasetError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`dataset rejected: ${problems.slice(0, 10).join("; ")}${problems.length > 10 ? ` (+${problems.length - 10} more)` : ""}`);
    this.name = "DatasetError";
    this.problems = problems;
  }
}

export interface DatasetIdentity {
  datasetVersion: string;
  corpusFingerprint: string;
  draftVersion: string;
  guidelineVersion: string;
}

export interface PreparedDataset extends DatasetIdentity {
  questions: QuestionDoc[];
  agentNotes: AgentNotesDoc[];
  instruments: InstrumentDoc[];
  sections: SectionDoc[];
}

/** Build the Firestore documents from a validated legacy bundle. Throws DatasetError on any problem. */
export function buildDataset(
  bundle: LegacyBundle,
  acts: readonly LegacyAct[],
  research: ReadonlyMap<string, ResearchRecord>,
): PreparedDataset {
  const problems: string[] = [];
  if (!(SUPPORTED_GUIDELINE_VERSIONS as readonly string[]).includes(bundle.guidelineVersion)) {
    problems.push(`guideline version ${bundle.guidelineVersion} is not supported`);
  }
  const questions: QuestionDoc[] = [];
  const agentNotes: AgentNotesDoc[] = [];
  bundle.questions.forEach((q, order) => {
    const r = research.get(q.id);
    if (!r) {
      problems.push(`${q.id}: no research record`);
      return;
    }
    const split = splitLegacyQuestion(q, order, r);
    questions.push(split.question);
    agentNotes.push(split.agentNotes);
  });
  if (research.size !== bundle.questions.length) problems.push(`research records: ${research.size}, questions: ${bundle.questions.length}`);
  const instruments: InstrumentDoc[] = [];
  const sections: SectionDoc[] = [];
  for (const act of [...acts].sort((a, b) => cmp(a.id, b.id))) {
    const split = instrumentFromLegacy(act);
    instruments.push(split.instrument);
    sections.push(...split.sections);
  }
  const prepared: PreparedDataset = {
    datasetVersion: datasetVersionId(bundle.draftVersion, bundle.fingerprint, bundle.guidelineVersion),
    corpusFingerprint: bundle.fingerprint,
    draftVersion: bundle.draftVersion,
    guidelineVersion: bundle.guidelineVersion,
    questions,
    agentNotes,
    instruments,
    sections,
  };
  problems.push(...datasetProblems(prepared));
  if (problems.length) throw new DatasetError(problems);
  return prepared;
}

/** Every structural and referential problem in a prepared dataset (empty when valid). */
export function datasetProblems(d: PreparedDataset): string[] {
  const p: string[] = [];
  if (d.datasetVersion !== datasetVersionId(d.draftVersion, d.corpusFingerprint, d.guidelineVersion)) {
    p.push(`dataset version ${d.datasetVersion} does not match its draft, fingerprint and guideline versions`);
  }
  if (!(SUPPORTED_GUIDELINE_VERSIONS as readonly string[]).includes(d.guidelineVersion)) {
    p.push(`guideline version ${d.guidelineVersion} is not supported`);
  }
  schemaProblems(p, "question", questionDocSchema, d.questions);
  schemaProblems(p, "agent notes", agentNotesDocSchema, d.agentNotes);
  schemaProblems(p, "instrument", instrumentDocSchema, d.instruments);
  schemaProblems(p, "section", sectionDocSchema, d.sections);
  if (p.length) return p;

  if (d.questions.length !== EXPECTED_QUESTION_COUNT) p.push(`expected ${EXPECTED_QUESTION_COUNT} questions, found ${d.questions.length}`);
  duplicates(p, "question ID", d.questions.map((q) => q.id));
  duplicates(p, "instrument ID", d.instruments.map((i) => i.id));
  duplicates(p, "section ID", d.sections.map((s) => s.id));
  d.questions.forEach((q, i) => {
    if (q.order !== i) p.push(`${q.id}: order ${q.order} at position ${i}`);
  });

  const sections = new Map(d.sections.map((s) => [s.id, s]));
  const instruments = new Map(d.instruments.map((i) => [i.id, i]));
  const notes = new Map(d.agentNotes.map((n) => [n.questionId, n]));
  duplicates(p, "agent notes", d.agentNotes.map((n) => n.questionId));
  if (notes.size !== d.questions.length) p.push(`agent notes: ${notes.size}, questions: ${d.questions.length}`);

  for (const q of d.questions) {
    if (!q.question.trim() || !q.background.trim()) p.push(`${q.id}: requires both a scenario and a question`);
    const ids = q.citations.map((c) => c.id);
    duplicates(p, `${q.id} citation ID`, ids);
    duplicates(p, `${q.id} claim ID`, q.claims.map((c) => c.id));
    duplicates(p, `${q.id} fact ID`, q.facts.map((f) => f.id));
    if (JSON.stringify(ids) !== JSON.stringify(q.citationIds)) p.push(`${q.id}: citationIds do not follow the citation list`);
    const citeSet = new Set(ids);
    const factSet = new Set(q.facts.map((f) => f.id));
    for (const claim of q.claims) {
      for (const c of claim.citations) if (!citeSet.has(c)) p.push(`${q.id} ${claim.id}: unresolved citation ${c}`);
      // `BG-...` are free labels for facts quoted from the original background, not records
      // (scripts/statutory-qa/prompts/researcher.md); only added-fact IDs must resolve.
      for (const f of claim.facts) {
        if (!factSet.has(f) && !f.startsWith(BACKGROUND_FACT_PREFIX)) p.push(`${q.id} ${claim.id}: unresolved fact ${f}`);
      }
    }
    for (const c of q.citations) {
      const section = sections.get(c.sectionId);
      if (!section) p.push(`${q.id} ${c.id}: unresolved section ${c.sectionId}`);
      if (!instruments.has(c.actId)) p.push(`${q.id} ${c.id}: unresolved instrument ${c.actId}`);
      if (!c.sectionId.startsWith(`${c.actId}/`)) p.push(`${q.id} ${c.id}: section ${c.sectionId} is not in ${c.actId}`);
      if (c.pinpoint?.id && !c.pinpoint.id.startsWith(c.sectionId)) p.push(`${q.id} ${c.id}: pinpoint ${c.pinpoint.id} is outside ${c.sectionId}`);
    }
    const n = notes.get(q.id);
    if (!n) p.push(`${q.id}: no agent notes`);
    else {
      const noteIds = Object.keys(n.citations).sort();
      if (JSON.stringify(noteIds) !== JSON.stringify([...citeSet].sort())) p.push(`${q.id}: agent notes do not cover exactly the question's citations`);
    }
  }

  const owner = new Map<string, string>();
  for (const i of d.instruments) {
    if (i.amends !== null && !instruments.has(i.amends)) p.push(`${i.id}: amends unknown instrument ${i.amends}`);
    for (const c of i.contents) {
      const s = sections.get(c.id);
      if (!s) p.push(`${i.id}: contents lists unknown section ${c.id}`);
      else if (s.number !== c.number || s.heading !== c.heading) p.push(`${i.id}: contents entry ${c.id} differs from the section`);
      if (!c.id.startsWith(`${i.id}/`)) p.push(`${i.id}: contents entry ${c.id} belongs to another instrument`);
      if (owner.has(c.id)) p.push(`${c.id}: listed by ${owner.get(c.id)} and ${i.id}`);
      owner.set(c.id, i.id);
    }
  }
  for (const s of d.sections) {
    if (!owner.has(s.id)) p.push(`${s.id}: not listed by any instrument`);
    for (const e of s.events) {
      if (e.target !== null && !sections.has(e.target)) p.push(`${s.id}: amendment target ${e.target} is unresolved`);
      if (e.hasAct !== (e.instrument !== null && instruments.has(e.instrument))) p.push(`${s.id}: amendment hasAct disagrees with the corpus for ${e.instrument}`);
    }
    for (const l of s.linked) if (!sections.has(l)) p.push(`${s.id}: linked section ${l} is unresolved`);
  }
  return p;
}

export function datasetCounts(d: PreparedDataset): DatasetCounts {
  return {
    questions: d.questions.length,
    matters: new Set(d.questions.map((q) => q.matter)).size,
    instruments: d.instruments.length,
    sections: d.sections.length,
    citations: d.questions.reduce((n, q) => n + q.citations.length, 0),
    distinctCitationIds: new Set(d.questions.flatMap((q) => q.citationIds)).size,
    claims: d.questions.reduce((n, q) => n + q.claims.length, 0),
    facts: d.questions.reduce((n, q) => n + q.facts.length, 0),
    questionsWithBlocker: d.agentNotes.filter((n) => n.blocker !== null).length,
  };
}

/** Every Firestore document of a dataset except `datasets/{v}` itself, in a fixed order. */
export function datasetDocuments(d: PreparedDataset): Array<{ path: string; data: Record<string, unknown> }> {
  const v = d.datasetVersion;
  return [
    ...d.questions.map((q) => ({ path: datasetPaths.question(v, q.id), data: q })),
    ...d.agentNotes.map((n) => ({ path: datasetPaths.agentNotes(v, n.questionId), data: n })),
    ...d.instruments.map((i) => ({ path: datasetPaths.instrument(v, i.id), data: i })),
    ...d.sections.map((s) => ({ path: datasetPaths.section(v, s.id), data: s })),
  ];
}

// ---------- canonical form for hashing ----------

/**
 * Canonical JSON: object keys sorted, integers written the same whether they come back from
 * Firestore as number or BigInt. Used to compare imported documents with the artifact.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new DatasetError([`non-finite number ${value}`]);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort(cmp)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(",")}}`;
  }
  throw new DatasetError([`unsupported value of type ${typeof value}`]);
}

// ---------- helpers ----------

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function duplicates(p: string[], what: string, ids: readonly string[]): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) p.push(`duplicate ${what} ${id}`);
    seen.add(id);
  }
}

function schemaProblems(p: string[], what: string, schema: z.ZodType, docs: readonly unknown[]): void {
  docs.forEach((doc, i) => {
    const r = schema.safeParse(doc);
    if (!r.success) {
      const issue = r.error.issues[0];
      p.push(`${what} ${i}: ${issue?.path.join(".") ?? ""} ${issue?.message ?? "invalid"}`);
    }
  });
}
