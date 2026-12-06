// T19 evidence rules parity with legacy review.js / app.js (FR-022, FR-023).
import { describe, expect, it } from 'vitest';
import * as legacy from '../../../application/review.js';
import { amendmentLabel, amendmentTarget, highlightRange, isConsolidatedEdition } from '../src/index.ts';
import { rng } from './random.ts';

describe('[T19][FR-022][P07-3] highlight rule', () => {
  it('fixtures: unique, repeated, absent, blank pinpoint falls back to the excerpt', () => {
    const body = 'A person may sue. A person may not sue twice.';
    expect(highlightRange(body, ['may not sue', 'x'])).toEqual([27, 38]);
    expect(highlightRange(body, ['A person', null])).toBeNull(); // repeated: no invented highlight
    expect(highlightRange(body, ['  ', ' may sue. '])).toEqual([9, 17]);
    expect(highlightRange(body, [undefined, 'nowhere'])).toBeNull();
    expect(highlightRange(body, ['nowhere', 'twice'])).toEqual([39, 44]);
  });

  it('[T5] agrees with legacy highlightRange on 3,000 random bodies', () => {
    const r = rng(2211);
    const words = ['sue', 'land', 'deed', ' ', 'the', 'notary', 'x'];
    const pick = () => words[Math.floor(r() * words.length)] as string;
    for (let i = 0; i < 3000; i++) {
      const body = Array.from({ length: 1 + Math.floor(r() * 12) }, pick).join(' ');
      const texts = [r() < 0.3 ? null : `${pick()} ${pick()}`, r() < 0.2 ? '' : pick()];
      expect(highlightRange(body, texts)).toEqual(legacy.highlightRange(body, texts));
    }
  });
});

describe('[T19][FR-023][P07-4] amendment and edition rules', () => {
  it('labels, targets and the consolidated-edition caveat as legacy app.js', () => {
    expect(amendmentLabel({ instrument: 'Act-2-1889', year: 1889, operation: 'amended' })).toBe('Act-2-1889 · 1889 · amended');
    expect(amendmentLabel({ instrument: null, year: 1990, operation: '' })).toBe('1990');
    expect(amendmentTarget({ target: 'A/1', hasAct: true, instrument: 'B' })).toBe('A/1');
    expect(amendmentTarget({ target: null, hasAct: true, instrument: 'B' })).toBe('B');
    expect(amendmentTarget({ target: null, hasAct: false, instrument: 'B' })).toBeNull();
    expect(isConsolidatedEdition('2019-consolidated-edition')).toBe(true);
    expect(isConsolidatedEdition('as-enacted')).toBe(false);
    expect(isConsolidatedEdition(null)).toBe(false);
  });
});
