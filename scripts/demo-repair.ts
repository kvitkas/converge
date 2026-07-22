import path from "node:path";
import { RunStore, repairRun } from "@converge/core";
import { getDemoPaths } from "../packages/cli/src/demo.js";

function providerArgument(): "fixture" | "codex" {
  const value = process.argv[2];
  if (value === "fixture" || value === "codex") return value;
  throw new Error("Usage: tsx scripts/demo-repair.ts fixture|codex");
}

const provider = providerArgument();
const paths = getDemoPaths();
const configuredHome = process.env.CONVERGE_HOME?.trim();
const home = path.resolve(
  configuredHome === undefined || configuredHome === ""
    ? path.join(paths.projectRoot, ".converge")
    : configuredHome,
);
const store = new RunStore(home);
const runs = (await store.list()).filter(
  (run) =>
    run.aiProvider === provider &&
    run.conflicts.some(
      (conflict) => conflict.status === "verified_semantic_conflict",
    ),
);
const pending = runs.find((run) => run.repair.status === "not_requested");
const alreadyVerified = runs.find((run) => run.repair.status === "verified");

if (!pending) {
  if (alreadyVerified) {
    console.log(`Run ID: ${alreadyVerified.id}`);
    console.log("Repair: verified");
    process.exit(0);
  }
  throw new Error(
    `No unrepaired ${provider} demo run was found. Run pnpm demo:analyze:${provider} first.`,
  );
}

const run = await repairRun({ runId: pending.id, ai: provider, home });
console.log(`Run ID: ${run.id}`);
console.log(`Repair: ${run.repair.status}`);
if (run.repair.patchPath) {
  console.log(`Patch: ${path.join(home, "runs", run.id, run.repair.patchPath)}`);
}
if (run.repair.status !== "verified") process.exitCode = 1;
