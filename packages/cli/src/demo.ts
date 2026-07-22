import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GitRepository, runProcess } from "@converge/core";

export interface DemoPaths {
  projectRoot: string;
  repository: string;
  intentA: string;
  intentB: string;
}

export function getDemoPaths(): DemoPaths {
  const projectRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../..",
  );
  const fixtureRoot = path.join(projectRoot, "fixtures", "checkout-conflict");
  return {
    projectRoot,
    repository: path.join(projectRoot, ".demo", "checkout-conflict"),
    intentA: path.join(fixtureRoot, "intents", "agent-coupons.md"),
    intentB: path.join(fixtureRoot, "intents", "agent-tax-refactor.md"),
  };
}

async function demoIsReady(paths: DemoPaths): Promise<boolean> {
  try {
    await access(path.join(paths.repository, ".git"));
    const repository = await GitRepository.open(paths.repository);
    await Promise.all([
      repository.resolveRef("main"),
      repository.resolveRef("agent/coupons"),
      repository.resolveRef("agent/tax-refactor"),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDemoRepository(): Promise<DemoPaths> {
  const paths = getDemoPaths();
  if (await demoIsReady(paths)) return paths;

  const setup = await runProcess("pnpm", ["demo:setup"], {
    cwd: paths.projectRoot,
    timeoutMs: 60_000,
    outputLimitBytes: 128 * 1024,
    preserveHome: true,
  });
  if (setup.failedToStart || setup.exitCode !== 0) {
    const detail = setup.stderr.trim() || setup.stdout.trim();
    throw new Error(
      `Could not prepare the bundled demo repository.${detail ? ` ${detail}` : " Run pnpm demo:setup and retry."}`,
    );
  }
  if (!(await demoIsReady(paths))) {
    throw new Error("Demo setup completed without creating the expected Git branches.");
  }
  return paths;
}
