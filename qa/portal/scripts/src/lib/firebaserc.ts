// The live projects the operator CLI may target: the aliases in qa/portal/.firebaserc.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RC = fileURLToPath(new URL('../../../.firebaserc', import.meta.url));

export function firebaseRcProjects(path = RC): string[] {
  if (!existsSync(path)) return [];
  const rc = JSON.parse(readFileSync(path, 'utf8')) as { projects?: Record<string, string> };
  return Object.values(rc.projects ?? {}).filter((p) => typeof p === 'string' && !p.startsWith('demo-'));
}
