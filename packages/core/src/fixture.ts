import { cp, lstat, mkdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ConvergeError } from "./errors.js";
import { runProcess } from "./process.js";

export interface DemoRepository {
  repositoryPath: string;
  intentAPath: string;
  intentBPath: string;
}

export interface SetupDemoRepositoryOptions {
  targetPath?: string;
  fixtureRoot?: string;
}

function repositoryRootFromModule(): string {
  return fileURLToPath(new URL("../../../", import.meta.url));
}

async function requireCommand(command: string, args: readonly string[], cwd: string): Promise<void> {
  const result = await runProcess(command, args, { cwd, timeoutMs: 60_000, outputLimitBytes: 128 * 1024 });
  if (result.exitCode !== 0) {
    throw new ConvergeError("PROCESS_FAILURE", `${command} ${args[0] ?? ""} failed while creating the demo fixture.`, {
      stderr: result.stderr,
    });
  }
}

export async function setupDemoRepository(options: SetupDemoRepositoryOptions = {}): Promise<DemoRepository> {
  const repositoryRoot = resolve(repositoryRootFromModule());
  const fixtureRoot = resolve(options.fixtureRoot ?? join(repositoryRoot, "fixtures", "checkout-conflict"));
  const repositoryPath = resolve(options.targetPath ?? join(repositoryRoot, ".demo", "checkout-conflict"));
  if (!options.targetPath && repositoryPath !== resolve(repositoryRoot, ".demo", "checkout-conflict")) {
    throw new ConvergeError("INVALID_PATH", "Refusing to recreate an unexpected default demo path.");
  }
  if (basename(repositoryPath) !== "checkout-conflict" || dirname(repositoryPath) === parse(repositoryPath).root) {
    throw new ConvergeError("INVALID_PATH", "Demo target must be a specifically named checkout-conflict directory.");
  }
  const parent = dirname(repositoryPath);
  await mkdir(parent, { recursive: true });
  if ((await lstat(parent)).isSymbolicLink()) {
    throw new ConvergeError("INVALID_PATH", "Demo target parent cannot be a symbolic link.");
  }
  if (options.targetPath) {
    const canonicalTemporaryRoot = await realpath(tmpdir());
    const canonicalParent = await realpath(parent);
    const relativeToTemporaryRoot = relative(canonicalTemporaryRoot, canonicalParent);
    if (
      relativeToTemporaryRoot === ".." ||
      relativeToTemporaryRoot.startsWith(`..${sep}`) ||
      isAbsolute(relativeToTemporaryRoot)
    ) {
      throw new ConvergeError("INVALID_PATH", "Custom demo targets are allowed only below the system temporary directory.");
    }
  }
  try {
    if ((await lstat(repositoryPath)).isSymbolicLink()) {
      throw new ConvergeError("INVALID_PATH", "Demo target cannot be a symbolic link.");
    }
  } catch (error) {
    if (error instanceof ConvergeError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await rm(repositoryPath, { recursive: true, force: true });
  await mkdir(repositoryPath, { recursive: true });
  const overlay = async (name: string): Promise<void> => {
    await cp(join(fixtureRoot, "templates", name), repositoryPath, { recursive: true });
  };
  const commit = async (message: string): Promise<void> => {
    await requireCommand("git", ["add", "--all"], repositoryPath);
    await requireCommand("git", ["commit", "--no-verify", "-m", message], repositoryPath);
  };

  await overlay("base");
  await requireCommand("git", ["init", "--initial-branch=main"], repositoryPath);
  await requireCommand("git", ["config", "user.name", "Converge Demo"], repositoryPath);
  await requireCommand("git", ["config", "user.email", "demo@converge.local"], repositoryPath);
  await requireCommand("git", ["config", "commit.gpgsign", "false"], repositoryPath);
  await commit("Establish checkout behavior without coupons");

  await requireCommand("git", ["checkout", "-b", "agent/coupons"], repositoryPath);
  await overlay("coupons");
  await commit("Promise percentage discounts before tax");

  await requireCommand("git", ["checkout", "main"], repositoryPath);
  await requireCommand("git", ["checkout", "-b", "agent/tax-refactor"], repositoryPath);
  await overlay("tax-refactor");
  await commit("Preserve checkout totals behind pricing context");

  await requireCommand("git", ["checkout", "agent/coupons"], repositoryPath);
  await requireCommand("git", ["checkout", "-b", "demo/merged"], repositoryPath);
  await requireCommand(
    "git",
    ["merge", "--no-ff", "--no-edit", "--no-verify", "-m", "Merge agent tax refactor into coupon support", "agent/tax-refactor"],
    repositoryPath,
  );
  const status = await runProcess("git", ["status", "--porcelain"], { cwd: repositoryPath, timeoutMs: 10_000 });
  if (status.exitCode !== 0 || status.stdout.trim() !== "") {
    throw new ConvergeError("PROCESS_FAILURE", "Generated demo repository is unexpectedly dirty.");
  }
  return {
    repositoryPath,
    intentAPath: join(fixtureRoot, "intents", "agent-coupons.md"),
    intentBPath: join(fixtureRoot, "intents", "agent-tax-refactor.md"),
  };
}
