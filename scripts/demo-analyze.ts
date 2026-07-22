import path from "node:path";
import { analyzeRepository } from "@converge/core";
import { ensureDemoRepository } from "../packages/cli/src/demo.js";
import { progressReporter, reportStatus } from "../packages/cli/src/output.js";

function providerArgument(): "fixture" | "codex" {
  const value = process.argv[2];
  if (value === "fixture" || value === "codex") return value;
  throw new Error("Usage: tsx scripts/demo-analyze.ts fixture|codex");
}

const provider = providerArgument();
const paths = await ensureDemoRepository();
const configuredHome = process.env.CONVERGE_HOME?.trim();
const home = path.resolve(
  configuredHome === undefined || configuredHome === ""
    ? path.join(paths.projectRoot, ".converge")
    : configuredHome,
);
const io = {
  stdout: (message: string) => console.log(message),
  stderr: (message: string) => console.error(message),
  setExitCode: (code: number) => {
    process.exitCode = code;
  },
};

const run = await analyzeRepository({
  repositoryPath: paths.repository,
  baseRef: "main",
  branchARef: "agent/coupons",
  branchBRef: "agent/tax-refactor",
  intentAPath: paths.intentA,
  intentBPath: paths.intentB,
  ai: provider,
  home,
  onProgress: progressReporter(io),
});

console.log(`Run ID: ${run.id}`);
console.log(`Status: ${reportStatus(run)}`);
console.log(`Report: ${path.join(home, "runs", run.id, "report.json")}`);
