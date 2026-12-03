// Seeded generators for synthetic review content (no real reviewer data).
import { IRAC_KEYS, LABELS, VERDICTS, type ReviewFields } from '../src/index.ts';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Text fragments chosen to stress CSV escaping, formula guards, whitespace and Unicode. */
export const TEXT_POOL = [
  '', ' ', ' ', '﻿', ' ', '\t\n', '　 ', '\u0085', '​',
  'x', ' ok ', 'Δ', 'සිංහල', 'தமிழ்', '😀', '𝐀',
  '=1+1', '+SUM(A1)', '-2', '@cmd', ' =HYPERLINK("http://x")', '﻿=x', '\tlead tab', '\rlead CR',
  'a "quoted" word', 'comma, separated', 'line\r\nbreak', "it's",
] as const;

export function makeText(r: () => number, max = 3): string {
  return Array.from({ length: Math.floor(r() * (max + 1)) }, () => TEXT_POOL[Math.floor(r() * TEXT_POOL.length)]).join('');
}

const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;

/** A random review over the given citations, with keys inserted in random order. */
export function randomReview(r: () => number, citationIds: readonly string[]): ReviewFields {
  const shuffled = <T>(xs: readonly T[]) => [...xs].map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const labels: Record<string, string> = {};
  for (const c of shuffled(citationIds)) if (r() < 0.7) labels[c] = pick(r, LABELS);
  const suggestions: Record<string, string> = {};
  for (const k of shuffled([...citationIds, ...IRAC_KEYS])) if (r() < 0.3) suggestions[k] = makeText(r);
  return {
    verdict: pick(r, [...VERDICTS, '']),
    statutesOnly: pick(r, ['Yes', 'No', 'Unsure', '']),
    note: makeText(r, 4),
    labels,
    suggestions,
    missing: Array.from({ length: pick(r, [0, 0, 1, 2, 5]) }, (_, i) => ({ id: `m${i}-${Math.floor(r() * 1e6)}`, citation: makeText(r), reason: makeText(r) })),
  };
}

/** Deep equality that ignores object key order (JSON objects are unordered). */
export function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v);
}
