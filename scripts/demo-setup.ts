import { spawn } from "node:child_process";
import { cp, lstat, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const fixtureRoot = path.join(repositoryRoot, "fixtures", "checkout-conflict");
const templatesRoot = path.join(fixtureRoot, "templates");
const demoRoot = path.join(repositoryRoot, ".demo");
const demoRepository = path.join(demoRoot, "checkout-conflict");

interface CommandResult {
  stdout: string;
  stderr: string;
}

async function run(
  executable: string,
  args: readonly string[],
  cwd: string,
): Promise<CommandResult> {
  return await new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd,
      env: process.env,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      reject(
        new Error(
          `${executable} ${args.join(" ")} failed with exit code ${String(code)}\n${stderr || stdout}`,
        ),
      );
    });
  });
}

async function overlay(templateName: string): Promise<void> {
  await cp(path.join(templatesRoot, templateName), demoRepository, {
    recursive: true,
  });
}

async function commit(message: string): Promise<void> {
  await run("git", ["add", "--all"], demoRepository);
  await run("git", ["commit", "--no-verify", "-m", message], demoRepository);
}

async function main(): Promise<void> {
  const expectedDemoRepository = path.resolve(
    repositoryRoot,
    ".demo",
    "checkout-conflict",
  );
  if (path.resolve(demoRepository) !== expectedDemoRepository) {
    throw new Error("Refusing to recreate an unexpected demo path.");
  }

  await mkdir(demoRoot, { recursive: true });
  if ((await lstat(demoRoot)).isSymbolicLink()) {
    throw new Error("Refusing a symbolic-link demo directory.");
  }
  try {
    if ((await lstat(demoRepository)).isSymbolicLink()) {
      throw new Error("Refusing a symbolic-link demo repository target.");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await rm(demoRepository, { recursive: true, force: true });
  await mkdir(demoRepository, { recursive: true });
  await overlay("base");

  await run("git", ["init", "--initial-branch=main"], demoRepository);
  await run("git", ["config", "user.name", "Converge Demo"], demoRepository);
  await run(
    "git",
    ["config", "user.email", "demo@converge.local"],
    demoRepository,
  );
  await commit("Establish checkout behavior without coupons");

  await run("git", ["checkout", "-b", "agent/coupons"], demoRepository);
  await overlay("coupons");
  await commit("Promise percentage discounts before tax");

  await run("git", ["checkout", "main"], demoRepository);
  await run("git", ["checkout", "-b", "agent/tax-refactor"], demoRepository);
  await overlay("tax-refactor");
  await commit("Preserve checkout totals behind pricing context");

  await run("git", ["checkout", "agent/coupons"], demoRepository);
  await run("git", ["checkout", "-b", "demo/merged"], demoRepository);
  await run(
    "git",
    [
      "merge",
      "--no-ff",
      "--no-edit",
      "--no-verify",
      "-m",
      "Merge agent tax refactor into coupon support",
      "agent/tax-refactor",
    ],
    demoRepository,
  );

  const status = await run("git", ["status", "--porcelain"], demoRepository);
  if (status.stdout.trim() !== "") {
    throw new Error("Generated demo repository is unexpectedly dirty.");
  }

  console.log(`Created checkout conflict demo at ${demoRepository}`);
  console.log("Branches: main, agent/coupons, agent/tax-refactor, demo/merged");
}

await main();
