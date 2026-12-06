// T21 (Phase 10A): live-project guard for the operator CLI (PHASE_10_DEPLOYMENT_PLAN.md §2.3).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { firebaseRcProjects } from '../src/lib/firebaserc.ts';
import { assertTarget, authorizeLive, isLiveTarget, resetLiveAuthorization } from '../src/lib/guard.ts';

const ALLOWED = ['draftly-qa-portal-staging', 'draftly-qa-portal'];
let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = { f: process.env.FIRESTORE_EMULATOR_HOST, a: process.env.FIREBASE_AUTH_EMULATOR_HOST };
  resetLiveAuthorization();
});
afterEach(() => {
  resetLiveAuthorization();
  for (const [k, v] of [['FIRESTORE_EMULATOR_HOST', saved.f], ['FIREBASE_AUTH_EMULATOR_HOST', saved.a]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});
const noEmulators = () => {
  delete process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
};

describe('[T21] live-project guard', () => {
  it('without --live, only a demo- project on the emulator is accepted', () => {
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    expect(assertTarget('demo-draftly-portal')).toBe('emulator');
    expect(() => assertTarget('draftly-qa-portal')).toThrow(expect.objectContaining({ code: 'NOT_DEMO_PROJECT' }));
    noEmulators();
    expect(() => assertTarget('demo-draftly-portal')).toThrow(expect.objectContaining({ code: 'NOT_EMULATOR' }));
  });

  it('--live needs the project repeated in --confirm-project', () => {
    noEmulators();
    expect(() => authorizeLive('draftly-qa-portal', undefined, ALLOWED)).toThrow(expect.objectContaining({ code: 'LIVE_NOT_CONFIRMED' }));
    expect(() => authorizeLive('draftly-qa-portal', 'draftly-qa-portal-staging', ALLOWED)).toThrow(
      expect.objectContaining({ code: 'LIVE_NOT_CONFIRMED' }),
    );
    expect(isLiveTarget('draftly-qa-portal')).toBe(false);
  });

  it('--live refuses projects that are not .firebaserc aliases, and emulator variables', () => {
    noEmulators();
    expect(() => authorizeLive('someone-else', 'someone-else', ALLOWED)).toThrow(expect.objectContaining({ code: 'LIVE_NOT_ALLOWED' }));
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    expect(() => authorizeLive('draftly-qa-portal-staging', 'draftly-qa-portal-staging', ALLOWED)).toThrow(
      expect.objectContaining({ code: 'MIXED_TARGET' }),
    );
  });

  it('an authorised process reaches only that live project', () => {
    noEmulators();
    authorizeLive('draftly-qa-portal-staging', 'draftly-qa-portal-staging', ALLOWED);
    expect(assertTarget('draftly-qa-portal-staging')).toBe('live');
    expect(() => assertTarget('draftly-qa-portal')).toThrow(expect.objectContaining({ code: 'WRONG_PROJECT' }));
    expect(() => assertTarget('demo-draftly-portal')).toThrow(expect.objectContaining({ code: 'WRONG_PROJECT' }));
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    expect(() => assertTarget('draftly-qa-portal-staging')).toThrow(expect.objectContaining({ code: 'MIXED_TARGET' }));
  });

  it('reads live aliases from .firebaserc and ignores demo- projects', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rc-'));
    const rc = join(dir, '.firebaserc');
    writeFileSync(rc, JSON.stringify({ projects: { default: 'demo-x', staging: 'a-staging', production: 'a-prod' } }));
    expect(firebaseRcProjects(rc)).toEqual(['a-staging', 'a-prod']);
    expect(firebaseRcProjects(join(dir, 'missing'))).toEqual([]);
    expect(firebaseRcProjects()).toEqual(ALLOWED);
  });
});
