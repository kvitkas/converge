import { access, readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const convergeHome = resolve(projectRoot, ".converge");
const demoRepository = resolve(projectRoot, ".demo", "checkout-conflict");

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function run(args: string[]): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn("pnpm", args, {
      cwd: projectRoot,
      env: { ...process.env, CONVERGE_HOME: convergeHome },
      shell: false,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`pnpm ${args.join(" ")} exited with code ${String(code)}`));
    });
  });
}

if (!(await exists(demoRepository))) {
  await run(["demo:setup"]);
}

const runsPath = resolve(convergeHome, "runs");
const runs = (await exists(runsPath)) ? await readdir(runsPath) : [];
if (runs.length === 0) {
  await run(["demo:analyze:fixture"]);
}

console.log("Starting the recording dashboard at http://localhost:3000");
await run(["dev"]);
