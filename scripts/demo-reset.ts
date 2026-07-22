import { lstat, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const ownedTargets = [
  resolve(projectRoot, ".demo", "checkout-conflict"),
  resolve(projectRoot, ".converge"),
];

for (const target of ownedTargets) {
  if (!target.startsWith(`${projectRoot}/`)) {
    throw new Error(`Refusing to remove a path outside the project: ${target}`);
  }
  try {
    if ((await lstat(dirname(target))).isSymbolicLink() || (await lstat(target)).isSymbolicLink()) {
      throw new Error(`Refusing to remove through a symbolic link: ${target}`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await rm(target, { recursive: true, force: true });
  console.log(`Removed ${target}`);
}
