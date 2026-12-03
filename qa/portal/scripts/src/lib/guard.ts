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
 * POC-B scope: the local emulator with a `demo-` project only. A live project
 * needs its own approval (Phase 10) and is refused here.
 */
export function assertEmulatorTarget(projectId: string): void {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new OperatorError('Refusing to run: FIRESTORE_EMULATOR_HOST is not set. POC-B operator scripts run only against the local emulator.', 'NOT_EMULATOR');
  }
  if (!/^demo-[a-z0-9-]+$/.test(projectId)) {
    throw new OperatorError(`Refusing to run: project "${projectId}" is not a demo- project. Live projects are not enabled.`, 'NOT_DEMO_PROJECT');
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
