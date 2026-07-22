import { homedir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { ConvergeError } from "./errors.js";

const RUN_ID_PATTERN = /^[A-Za-z0-9_-]{10,64}$/;

export function getConvergeHome(): string {
  const configured = process.env.CONVERGE_HOME?.trim();
  return resolve(configured && configured.length > 0 ? configured : resolve(homedir(), ".converge"));
}

export function isValidRunId(value: string): boolean {
  return RUN_ID_PATTERN.test(value);
}

export function assertValidRunId(value: string): void {
  if (!isValidRunId(value)) {
    throw new ConvergeError("INVALID_PATH", "Invalid Converge run ID.", { runId: value });
  }
}

export function resolveWithin(root: string, ...parts: string[]): string {
  const canonicalRoot = resolve(root);
  const candidate = resolve(canonicalRoot, ...parts);
  const rel = relative(canonicalRoot, candidate);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new ConvergeError("INVALID_PATH", "Path escapes its allowed Converge directory.", {
      root: canonicalRoot,
    });
  }
  return candidate;
}

export function normalizeRepositoryRelativePath(value: string): string {
  if (!value || value.includes("\0") || value.includes("\\") || isAbsolute(value)) {
    throw new ConvergeError("INVALID_PATH", "Generated test path must be a relative POSIX path.");
  }
  const segments = value.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new ConvergeError("INVALID_PATH", "Generated test path contains an unsafe segment.");
  }
  return segments.join("/");
}
