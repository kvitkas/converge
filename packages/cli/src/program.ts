import path from "node:path";
import {
  RunStore,
  analyzeRepository,
  cleanRun,
  doctor,
  getConvergeHome,
  repairRun,
  type AnalysisRun,
} from "@converge/core";
import { Command, Option } from "commander";
import { buildDashboardUrl, openDashboard } from "./browser.js";
import { ensureDemoRepository } from "./demo.js";
import {
  hasVerifiedSemanticConflict,
  processIo,
  progressReporter,
  renderAnalysisResult,
  renderDoctor,
  renderError,
  renderReport,
  reportStatus,
  type CliIo,
} from "./output.js";

type AiChoice = "fixture" | "codex";

interface JsonOption {
  json?: boolean;
}

interface OpenOption {
  open?: boolean;
}

interface AnalyzeCommandOptions extends JsonOption, OpenOption {
  repo: string;
  base: string;
  branchA: string;
  branchB: string;
  intentA: string;
  intentB: string;
  ai: string;
  failOnConflict?: boolean;
}

interface DemoCommandOptions extends JsonOption, OpenOption {
  ai: string;
}

interface RepairCommandOptions extends JsonOption, OpenOption {
  ai: string;
}

export function parseAiChoice(value: string): AiChoice {
  if (value === "fixture" || value === "codex") return value;
  throw new Error(`Unsupported AI provider: ${value}`);
}

async function maybeOpenRun(
  run: AnalysisRun,
  shouldOpen: boolean,
  json: boolean,
  io: CliIo,
): Promise<void> {
  if (!shouldOpen) return;
  const opened = await openDashboard(buildDashboardUrl(run.id));
  if (!opened && !json) {
    io.stderr("Warning: could not open the dashboard browser automatically.");
  }
}

async function execute(
  json: boolean,
  io: CliIo,
  action: () => Promise<void>,
): Promise<void> {
  try {
    await action();
  } catch (error) {
    renderError(error, json, io);
  }
}

function addAiOption(command: Command): Command {
  return command.addOption(
    new Option("--ai <provider>", "AI provider to use")
      .choices(["fixture", "codex"])
      .makeOptionMandatory(),
  );
}

export function createProgram(io: CliIo = processIo): Command {
  const program = new Command()
    .name("converge")
    .description("Intent-aware merge verification for parallel coding agents")
    .version("0.1.0")
    .showSuggestionAfterError();

  program
    .command("doctor")
    .description("Check local prerequisites and storage")
    .option("--json", "Print machine-readable output")
    .action(async (options: JsonOption) => {
      const json = options.json === true;
      await execute(json, io, async () => {
        const result = await doctor();
        if (json) io.stdout(JSON.stringify(result, null, 2));
        else renderDoctor(result, io);
        if (!result.ok) io.setExitCode(1);
      });
    });

  const analyze = program
    .command("analyze")
    .description("Analyze two cleanly merging local Git branches")
    .requiredOption("--repo <path>", "Local Git repository")
    .requiredOption("--base <ref>", "Expected base ref")
    .requiredOption("--branch-a <ref>", "First agent branch")
    .requiredOption("--branch-b <ref>", "Second agent branch")
    .requiredOption("--intent-a <path>", "Intent file for branch A")
    .requiredOption("--intent-b <path>", "Intent file for branch B")
    .option("--open", "Open the saved run in the local dashboard")
    .option("--fail-on-conflict", "Exit with code 2 for a verified conflict")
    .option("--json", "Print the validated run as JSON");
  addAiOption(analyze).action(async (options: AnalyzeCommandOptions) => {
    const json = options.json === true;
    await execute(json, io, async () => {
      const home = getConvergeHome();
      const run = await analyzeRepository({
        repositoryPath: options.repo,
        baseRef: options.base,
        branchARef: options.branchA,
        branchBRef: options.branchB,
        intentAPath: options.intentA,
        intentBPath: options.intentB,
        ai: parseAiChoice(options.ai),
        home,
        ...(!json ? { onProgress: progressReporter(io) } : {}),
      });
      if (json) io.stdout(JSON.stringify(run, null, 2));
      else renderAnalysisResult(run, home, io);
      await maybeOpenRun(run, options.open === true, json, io);
      if (
        options.failOnConflict === true &&
        hasVerifiedSemanticConflict(run.conflicts)
      ) {
        io.setExitCode(2);
      }
    });
  });

  const demo = program
    .command("demo")
    .description("Run the bundled checkout semantic-conflict demo")
    .option("--open", "Open the saved run in the local dashboard")
    .option("--json", "Print the validated run as JSON");
  addAiOption(demo).action(async (options: DemoCommandOptions) => {
    const json = options.json === true;
    await execute(json, io, async () => {
      const paths = await ensureDemoRepository();
      const home = getConvergeHome();
      const run = await analyzeRepository({
        repositoryPath: paths.repository,
        baseRef: "main",
        branchARef: "agent/coupons",
        branchBRef: "agent/tax-refactor",
        intentAPath: paths.intentA,
        intentBPath: paths.intentB,
        ai: parseAiChoice(options.ai),
        home,
        ...(!json ? { onProgress: progressReporter(io) } : {}),
      });
      if (json) io.stdout(JSON.stringify(run, null, 2));
      else renderAnalysisResult(run, home, io);
      await maybeOpenRun(run, options.open === true, json, io);
    });
  });

  program
    .command("report")
    .description("Read a validated saved analysis report")
    .argument("<run-id>", "Saved run ID")
    .option("--json", "Print the full validated run as JSON")
    .action(async (runId: string, options: JsonOption) => {
      const json = options.json === true;
      await execute(json, io, async () => {
        const run = await new RunStore().get(runId);
        if (json) io.stdout(JSON.stringify(run, null, 2));
        else renderReport(run, io);
      });
    });

  const repair = program
    .command("repair")
    .description("Attempt a repair only in the saved run's disposable worktree")
    .argument("<run-id>", "Saved run ID")
    .option("--open", "Open the updated run in the local dashboard")
    .option("--json", "Print the updated validated run as JSON");
  addAiOption(repair).action(
    async (runId: string, options: RepairCommandOptions) => {
      const json = options.json === true;
      await execute(json, io, async () => {
        const run = await repairRun({
          runId,
          ai: parseAiChoice(options.ai),
        });
        if (json) io.stdout(JSON.stringify(run, null, 2));
        else {
          io.stdout(`Run: ${run.id}`);
          io.stdout(`Repair: ${run.repair.status}`);
          if (run.repair.patchPath) {
            io.stdout(
              `Patch: ${path.join(getConvergeHome(), "runs", run.id, run.repair.patchPath)}`,
            );
          }
          io.stdout(`Dashboard: ${buildDashboardUrl(run.id)}`);
        }
        await maybeOpenRun(run, options.open === true, json, io);
        if (run.repair.status !== "verified") io.setExitCode(1);
      });
    },
  );

  program
    .command("clean")
    .description("Remove one run and its disposable worktrees")
    .argument("<run-id>", "Saved run ID")
    .option("--json", "Print machine-readable output")
    .action(async (runId: string, options: JsonOption) => {
      const json = options.json === true;
      await execute(json, io, async () => {
        await cleanRun(runId);
        if (json) io.stdout(JSON.stringify({ runId, status: "cleaned" }));
        else io.stdout(`Cleaned run: ${runId}`);
      });
    });

  return program;
}

export function printRunSummary(run: AnalysisRun): string {
  return `${run.id} ${reportStatus(run)}`;
}
