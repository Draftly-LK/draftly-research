#!/usr/bin/env node
// Operator CLI (POC-B). Runs with Node 24 type stripping: `node scripts/src/cli.ts <command>`.
// Emulator only: FIRESTORE_EMULATOR_HOST must be set and the project must start with `demo-`.
import { parseArgs } from 'node:util';
import { createBackup, readBackup, restoreBackup } from './backup.ts';
import { exportResearch } from './export.ts';
import { generateKeyFile } from './lib/crypto.ts';
import { OperatorError } from './lib/guard.ts';

const USAGE = `Usage:
  draftly-portal-ops keygen  --out <key file>
  draftly-portal-ops backup  --project <demo-id> --key <key file> --out <backup file>
  draftly-portal-ops verify  --key <key file> --in <backup file>
  draftly-portal-ops restore --project <demo-id> --key <key file> --in <backup file>
  draftly-portal-ops export  --project <demo-id> --dataset <version> --out <directory> [--include-drafts]

Backups, exports and keys must be written outside any Git work tree.`;

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  const { values } = parseArgs({
    args: rest,
    options: {
      project: { type: 'string' },
      key: { type: 'string' },
      in: { type: 'string' },
      out: { type: 'string' },
      dataset: { type: 'string' },
      'include-drafts': { type: 'boolean', default: false },
    },
    strict: true,
  });
  const need = (name: keyof typeof values): string => {
    const v = values[name];
    if (typeof v !== 'string' || !v) throw new OperatorError(`--${name} is required.\n\n${USAGE}`, 'USAGE');
    return v;
  };
  switch (command) {
    case 'keygen':
      console.log(`Key written (key id ${generateKeyFile(need('out'))}). Store it in the team's secret store; without it backups cannot be read.`);
      break;
    case 'backup':
      console.log(JSON.stringify(await createBackup({ projectId: need('project'), keyFile: need('key'), outFile: need('out') }), null, 2));
      break;
    case 'verify':
      console.log(JSON.stringify(readBackup(need('in'), need('key')).manifest, null, 2));
      break;
    case 'restore':
      console.log(JSON.stringify(await restoreBackup({ projectId: need('project'), keyFile: need('key'), inFile: need('in') }), null, 2));
      break;
    case 'export':
      console.log(JSON.stringify(await exportResearch({ projectId: need('project'), datasetVersion: need('dataset'), outDir: need('out'), includeDrafts: values['include-drafts'] === true }), null, 2));
      break;
    default:
      throw new OperatorError(USAGE, 'USAGE');
  }
}

main(process.argv.slice(2)).catch((e: unknown) => {
  if (e instanceof OperatorError) {
    console.error(`error [${e.code}]: ${e.message}`);
    process.exit(2);
  }
  console.error(e);
  process.exit(1);
});
