// Operator safety guards. These scripts use the Admin SDK, which bypasses
// Security Rules, so they refuse anything outside the approved POC scope.
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export class OperatorError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = 'OperatorError';
    this.code = code;
  }
}

/**
 * Live projects (Phase 10A, PHASE_10_DEPLOYMENT_PLAN.md §2.3). A command reaches a live project only
 * when the CLI was given `--live` and `--confirm-project <id>` equal to `--project`, the project is
 * one of the aliases in `.firebaserc`, and no emulator variable is set. Credentials come from
 * Application Default Credentials on the operator's workstation, never from the repository.
 */
let liveProject: string | null = null;

export function authorizeLive(projectId: string, confirm: string | undefined, allowed: readonly string[]): void {
  if (confirm !== projectId) {
    throw new OperatorError(`Refusing to run on a live project: --confirm-project must repeat the project ID "${projectId}".`, 'LIVE_NOT_CONFIRMED');
  }
  if (!allowed.includes(projectId)) {
    throw new OperatorError(`Refusing to run: "${projectId}" is not a project alias in .firebaserc (${allowed.join(', ') || 'none'}).`, 'LIVE_NOT_ALLOWED');
  }
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new OperatorError('Refusing to run: emulator variables are set together with --live. Unset them first.', 'MIXED_TARGET');
  }
  liveProject = projectId;
}

/** For tests: forget any live authorisation. */
export function resetLiveAuthorization(): void {
  liveProject = null;
}

/** True when this process was authorised for the given live project. */
export function isLiveTarget(projectId: string): boolean {
  return liveProject !== null && liveProject === projectId;
}

/** Emulator (demo- project) or the one authorised live project; anything else is refused. */
export function assertTarget(projectId: string): 'emulator' | 'live' {
  if (liveProject !== null) {
    if (projectId !== liveProject) {
      throw new OperatorError(`Refusing to run: this process is authorised for "${liveProject}", not "${projectId}".`, 'WRONG_PROJECT');
    }
    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      throw new OperatorError('Refusing to run: emulator variables are set together with --live.', 'MIXED_TARGET');
    }
    return 'live';
  }
  assertEmulatorTarget(projectId);
  return 'emulator';
}

/**
 * Emulator-only scope: the local emulator with a `demo-` project. Used directly by commands that
 * must never touch a live project (demo-seed), and by assertTarget without --live.
 */
export function assertEmulatorTarget(projectId: string): void {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new OperatorError('Refusing to run: FIRESTORE_EMULATOR_HOST is not set. POC-B operator scripts run only against the local emulator.', 'NOT_EMULATOR');
  }
  if (!/^demo-[a-z0-9-]+$/.test(projectId)) {
    throw new OperatorError(`Refusing to run: project "${projectId}" is not a demo- project. A live project needs --live and --confirm-project.`, 'NOT_DEMO_PROJECT');
  }
}

/** Nearest enclosing Git work tree (a directory containing `.git`), or null. */
export function gitRootOf(path: string): string | null {
  let dir = resolve(path);
  while (!existsSync(dir)) dir = dirname(dir);
  if (!statSync(dir).isDirectory()) dir = dirname(dir);
  for (;;) {
    if (existsSync(resolve(dir, '.git'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Backups, exports and keys contain private data; they must never be written inside a Git work tree. */
export function assertOutsideGit(path: string, what: string): void {
  const root = gitRootOf(path);
  if (root) {
    throw new OperatorError(`Refusing to use ${what} inside the Git work tree ${root}: ${resolve(path)}. Choose a location outside any repository.`, 'INSIDE_GIT');
  }
}
