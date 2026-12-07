#!/usr/bin/env node
// Operator CLI (POC-B). Runs with Node 24 type stripping: `node scripts/src/cli.ts <command>`.
// Emulator only: FIRESTORE_EMULATOR_HOST must be set and the project must start with `demo-`.
import { parseArgs } from "node:util";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grantAdmin, revokeAdmin, seedDemo } from "./accounts.ts";
import { createBackup, readBackup, restoreBackup } from "./backup.ts";
import { readArtifact } from "./dataset/artifact.ts";
import { importDataset, verifyDataset } from "./dataset/import.ts";
import { prepareDataset } from "./dataset/prepare.ts";
import { seedDemoData } from "./demo.ts";
import { exportResearch } from "./export.ts";
import { relinkReviewer } from "./relink.ts";
import { generateKeyFile } from "./lib/crypto.ts";
import { authorizeLive, OperatorError } from "./lib/guard.ts";
import { firebaseRcProjects } from "./lib/firebaserc.ts";

const USAGE = `Usage:
  draftly-portal-ops keygen  --out <key file>
  draftly-portal-ops backup  --project <id> --key <key file> --out <backup file>
  draftly-portal-ops verify  --key <key file> --in <backup file>
  draftly-portal-ops restore --project <id> --key <key file> --in <backup file>
  draftly-portal-ops export  --project <id> --dataset <version> --out <directory> [--include-drafts]
  draftly-portal-ops admin grant|revoke --project <id> (--uid <uid> | --email <email>) [--approve-pending]
  draftly-portal-ops relink  --project <id> (--from-uid <uid> | --from-email <email>) (--to-uid <uid> | --to-email <email>)
  draftly-portal-ops dataset prepare --out <directory>
  draftly-portal-ops dataset import  --project <id> --in <directory>
  draftly-portal-ops dataset verify  --project <id> --in <directory>
  draftly-portal-ops demo-seed --project <id> [--in <dataset directory>]

Backups, exports, keys and dataset artifacts must be written outside any Git work tree.
demo-seed prepares the dataset into a temporary directory unless --in is given.
Emulator: set FIRESTORE_EMULATOR_HOST (and FIREBASE_AUTH_EMULATOR_HOST for account commands); the
project must start with demo-.
Live project: add --live --confirm-project <id>. The project must be an alias in .firebaserc, no
emulator variable may be set, and credentials come from Application Default Credentials.
demo-seed never runs on a live project.
--approve-pending (grant only): first-admin bootstrap; approves a pending account, refused once
any admin exists.`;

const summary = (m: ReturnType<typeof prepareDataset>) => ({
  datasetVersion: m.datasetVersion,
  contentHash: m.contentHash,
  sourceCommit: m.sourceCommit,
  counts: m.counts,
  documentCount: m.documentCount,
});

async function main(argv: string[]): Promise<void> {
  const [command, ...afterCommand] = argv;
  const grouped = command === "admin" || command === "dataset";
  const sub = grouped ? afterCommand[0] : undefined;
  const rest = grouped ? afterCommand.slice(1) : afterCommand;
  const { values } = parseArgs({
    args: rest,
    options: {
      project: { type: "string" },
      live: { type: "boolean", default: false },
      "confirm-project": { type: "string" },
      key: { type: "string" },
      in: { type: "string" },
      out: { type: "string" },
      dataset: { type: "string" },
      uid: { type: "string" },
      email: { type: "string" },
      "include-drafts": { type: "boolean", default: false },
      "approve-pending": { type: "boolean", default: false },
      "from-uid": { type: "string" },
      "from-email": { type: "string" },
      "to-uid": { type: "string" },
      "to-email": { type: "string" },
    },
    strict: true,
  });
  const need = (name: keyof typeof values): string => {
    const v = values[name];
    if (typeof v !== "string" || !v) throw new OperatorError(`--${name} is required.\n\n${USAGE}`, "USAGE");
    return v;
  };
  if (values.live) {
    if (command === "demo-seed") throw new OperatorError("demo-seed never runs on a live project.", "USAGE");
    authorizeLive(need("project"), values["confirm-project"], firebaseRcProjects());
    console.error(`LIVE PROJECT: ${values.project}. The Admin SDK bypasses security rules.`);
  }
  switch (command) {
    case "keygen":
      console.log(
        `Key written (key id ${generateKeyFile(need("out"))}). Store it in the team's secret store; without it backups cannot be read.`,
      );
      break;
    case "backup":
      console.log(
        JSON.stringify(
          await createBackup({ projectId: need("project"), keyFile: need("key"), outFile: need("out") }),
          null,
          2,
        ),
      );
      break;
    case "verify":
      console.log(JSON.stringify(readBackup(need("in"), need("key")).manifest, null, 2));
      break;
    case "restore":
      console.log(
        JSON.stringify(
          await restoreBackup({ projectId: need("project"), keyFile: need("key"), inFile: need("in") }),
          null,
          2,
        ),
      );
      break;
    case "export":
      console.log(
        JSON.stringify(
          await exportResearch({
            projectId: need("project"),
            datasetVersion: need("dataset"),
            outDir: need("out"),
            includeDrafts: values["include-drafts"] === true,
          }),
          null,
          2,
        ),
      );
      break;
    case "relink":
      console.log(
        JSON.stringify(
          await relinkReviewer({
            projectId: need("project"),
            from: { uid: values["from-uid"], email: values["from-email"] },
            to: { uid: values["to-uid"], email: values["to-email"] },
          }),
          null,
          2,
        ),
      );
      break;
    case "admin": {
      const target = { projectId: need("project"), uid: values.uid, email: values.email };
      if (sub === "grant")
        console.log(JSON.stringify(await grantAdmin(target, { approvePending: values["approve-pending"] }), null, 2));
      else if (sub === "revoke") console.log(JSON.stringify(await revokeAdmin(target), null, 2));
      else throw new OperatorError(USAGE, "USAGE");
      break;
    }
    case "dataset": {
      if (sub === "prepare") console.log(JSON.stringify(summary(prepareDataset({ outDir: need("out") })), null, 2));
      else if (sub === "import")
        console.log(JSON.stringify(await importDataset({ projectId: need("project"), inDir: need("in") }), null, 2));
      else if (sub === "verify") {
        const report = await verifyDataset({ projectId: need("project"), inDir: need("in") });
        console.log(JSON.stringify(report, null, 2));
        if (!report.ok) throw new OperatorError("The imported dataset does not match the artifact.", "VERIFY_FAILED");
      } else throw new OperatorError(USAGE, "USAGE");
      break;
    }
    case "demo-seed": {
      const projectId = need("project");
      for (const a of await seedDemo(projectId)) {
        console.log(
          `${a.email.padEnd(34)} ${a.status ?? "no account document (first sign-in makes it pending)"}${a.admin ? " + admin claim and adminRole" : ""}`,
        );
      }
      const work = values.in ? undefined : mkdtempSync(join(tmpdir(), "draftly-demo-dataset-"));
      try {
        const dir = values.in ?? join(work as string, "dataset");
        if (!values.in) prepareDataset({ outDir: dir });
        const imported = await importDataset({ projectId, inDir: dir });
        console.log(
          `dataset ${imported.datasetVersion}: ${imported.outcome} (${imported.documents} documents, ${imported.writes} writes)`,
        );
        const demo = await seedDemoData(projectId, readArtifact(dir));
        for (const [uid, c] of Object.entries(demo.assignments)) {
          console.log(
            `${uid.padEnd(34)} ${c.active} assigned, ${c.revoked} revoked, ${c.submitted} submitted, ${c.drafts} draft(s)`,
          );
        }
      } finally {
        if (work) rmSync(work, { recursive: true, force: true });
      }
      break;
    }
    default:
      throw new OperatorError(USAGE, "USAGE");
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
