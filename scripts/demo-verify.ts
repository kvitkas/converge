import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const demoRepository = path.join(
  repositoryRoot,
  ".demo",
  "checkout-conflict",
);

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

async function git(args: readonly string[]): Promise<CommandResult> {
  return await run("git", args, demoRepository);
}

async function verifyRef(ref: string): Promise<void> {
  await git(["show-ref", "--verify", `refs/heads/${ref}`]);
}

async function checkoutAndTest(ref: string, label: string): Promise<void> {
  await git(["checkout", "--quiet", ref]);
  const status = await git(["status", "--porcelain"]);
  if (status.stdout.trim() !== "") {
    throw new Error(`${label} checkout is dirty before its test run.`);
  }
  await run("node", ["--test"], demoRepository);
  console.log(`✓ ${label} existing tests passed`);
}

async function main(): Promise<void> {
  const insideWorkTree = await git(["rev-parse", "--is-inside-work-tree"]);
  if (insideWorkTree.stdout.trim() !== "true") {
    throw new Error("The generated fixture is not a Git worktree.");
  }
  console.log("✓ Validated generated Git repository");

  for (const ref of [
    "main",
    "agent/coupons",
    "agent/tax-refactor",
    "demo/merged",
  ]) {
    await verifyRef(ref);
  }
  console.log("✓ Found all expected branches");

  const mergeBase = await git([
    "merge-base",
    "agent/coupons",
    "agent/tax-refactor",
  ]);
  const mainCommit = await git(["rev-parse", "main^{commit}"]);
  if (mergeBase.stdout.trim() !== mainCommit.stdout.trim()) {
    throw new Error("Agent branches do not share main as their merge base.");
  }
  console.log("✓ Agent branches share main as their merge base");

  const mergeParents = await git([
    "show",
    "-s",
    "--format=%P",
    "demo/merged",
  ]);
  const expectedFirstParent = await git(["rev-parse", "agent/coupons^{commit}"]);
  const expectedSecondParent = await git([
    "rev-parse",
    "agent/tax-refactor^{commit}",
  ]);
  const parents = mergeParents.stdout.trim().split(/\s+/u);
  if (
    parents.length !== 2 ||
    parents[0] !== expectedFirstParent.stdout.trim() ||
    parents[1] !== expectedSecondParent.stdout.trim()
  ) {
    throw new Error("demo/merged is not the expected clean two-parent merge.");
  }
  console.log("✓ Branches merged cleanly into demo/merged");

  await checkoutAndTest("agent/coupons", "Branch A");
  await checkoutAndTest("agent/tax-refactor", "Branch B");
  await checkoutAndTest("demo/merged", "Merged revision");

  const checkoutExpression = [
    'import { calculateCheckout } from "./src/checkout.js";',
    "const result = calculateCheckout({ subtotalCents: 10000, couponCode: \"SAVE20\", taxRateBps: 500 });",
    "console.log(JSON.stringify(result));",
  ].join("\n");
  const mergedCheckout = await run(
    "node",
    ["--input-type=module", "--eval", checkoutExpression],
    demoRepository,
  );
  const result: unknown = JSON.parse(mergedCheckout.stdout);
  if (
    typeof result !== "object" ||
    result === null ||
    !("totalCents" in result) ||
    result.totalCents !== 8_500
  ) {
    throw new Error(
      `Expected merged checkout total 8500, received ${mergedCheckout.stdout.trim()}.`,
    );
  }
  console.log("✓ Merged checkout reproduces the hidden 8500-cent total");

  const finalStatus = await git(["status", "--porcelain"]);
  if (finalStatus.stdout.trim() !== "") {
    throw new Error("Verification left the generated demo repository dirty.");
  }
  console.log("✓ Verification left the generated repository clean");
}

await main();
