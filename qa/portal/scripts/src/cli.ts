#!/usr/bin/env node
// Operator CLI (POC-B). Runs with Node 24 type stripping: `node scripts/src/cli.ts <command>`.
// Emulator only: FIRESTORE_EMULATOR_HOST must be set and the project must start with `demo-`.
import { parseArgs } from 'node:util';
import { grantAdmin, revokeAdmin, seedDemo } from './accounts.ts';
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
  draftly-portal-ops admin grant|revoke --project <demo-id> (--uid <uid> | --email <email>)
  draftly-portal-ops demo-seed --project <demo-id>

Backups, exports and keys must be written outside any Git work tree.
Account commands also need FIREBASE_AUTH_EMULATOR_HOST (local Auth emulator only).`;

async function main(argv: string[]): Promise<void> {
  const [command, ...afterCommand] = argv;
  const sub = command === 'admin' ? afterCommand[0] : undefined;
  const rest = command === 'admin' ? afterCommand.slice(1) : afterCommand;
  const { values } = parseArgs({
    args: rest,
    options: {
      project: { type: 'string' },
      key: { type: 'string' },
      in: { type: 'string' },
      out: { type: 'string' },
      dataset: { type: 'string' },
      uid: { type: 'string' },
      email: { type: 'string' },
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
    case 'admin': {
      const target = { projectId: need('project'), uid: values.uid, email: values.email };
      if (sub === 'grant') console.log(JSON.stringify(await grantAdmin(target), null, 2));
      else if (sub === 'revoke') console.log(JSON.stringify(await revokeAdmin(target), null, 2));
      else throw new OperatorError(USAGE, 'USAGE');
      break;
    }
    case 'demo-seed':
      for (const a of await seedDemo(need('project'))) {
        console.log(`${a.email.padEnd(34)} ${a.status ?? 'no account document (first sign-in makes it pending)'}${a.admin ? ' + admin claim' : ''}`);
      }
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
