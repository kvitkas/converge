import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { substituteTestPath, validateCommandArray } from "./config.js";
import { ConvergeError } from "./errors.js";
import { runProcess, type ProcessResult } from "./process.js";
import type { CandidateTest, JsonValue, RepositoryConfig, TestExecution } from "./schemas.js";
import { assertGeneratedTestImportsSafe, resolveSafeCandidatePath } from "./test-safety.js";

function parseValue(value: string): JsonValue {
  const trimmed = value.trim().replace(/,$/, "");
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if ((trimmed.startsWith("'") && trimmed.endsWith("'")) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
    return trimmed.slice(1, -1);
  }
  return trimmed.slice(0, 1_000);
}

export function extractAssertionValues(output: string): {
  expected?: JsonValue;
  actual?: JsonValue;
} {
  const actualField = (/^\s*actual:\s*(.+)$/m.exec(output))?.[1];
  const expectedField = (/^\s*expected:\s*(.+)$/m.exec(output))?.[1];
  if (actualField !== undefined && expectedField !== undefined) {
    return { actual: parseValue(actualField), expected: parseValue(expectedField) };
  }
  const nodeInequality = /^\s*([^\r\n]+?)\s+!==\s+([^\r\n]+?)\s*$/m.exec(output);
  const nodeActual = nodeInequality?.[1];
  const nodeExpected = nodeInequality?.[2];
  if (nodeActual !== undefined && nodeExpected !== undefined) {
    return { actual: parseValue(nodeActual), expected: parseValue(nodeExpected) };
  }
  const vitest = /expected\s+(.+?)\s+to (?:strictly )?equal\s+(.+)/i.exec(output);
  const vitestActual = vitest?.[1];
  const vitestExpected = vitest?.[2];
  if (vitestActual !== undefined && vitestExpected !== undefined) {
    return { actual: parseValue(vitestActual), expected: parseValue(vitestExpected) };
  }
  return {};
}

export function classifyTestProcess(result: ProcessResult): TestExecution["status"] {
  if (result.timedOut) return "timed_out";
  if (result.exitCode === 0) return "passed";
  const combined = `${result.stdout}\n${result.stderr}`;
  if (/AssertionError|ERR_ASSERTION|Assertion failed|expected .+ to (?:strictly )?equal/i.test(combined)) {
    return "failed_assertion";
  }
  if (
    /SyntaxError|TypeError \[ERR_UNKNOWN_FILE_EXTENSION\]|ERR_MODULE_NOT_FOUND|Cannot find module|Failed to (?:load|parse|transform)|TS\d{4}/i.test(
      combined,
    )
  ) {
    return "compile_error";
  }
  return "setup_error";
}

function toExecution(result: ProcessResult, refKind: TestExecution["refKind"]): TestExecution {
  const status = classifyTestProcess(result);
  const assertion = status === "failed_assertion" ? extractAssertionValues(`${result.stdout}\n${result.stderr}`) : {};
  return {
    refKind,
    status,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    stdout: result.stdout,
    stderr: result.stderr,
    outputTruncated: result.outputTruncated,
    ...("expected" in assertion ? { assertionExpected: assertion.expected } : {}),
    ...("actual" in assertion ? { assertionActual: assertion.actual } : {}),
  };
}

export async function runExistingTests(
  worktree: string,
  config: RepositoryConfig,
  refKind: TestExecution["refKind"],
): Promise<TestExecution> {
  const command = validateCommandArray(config.existingTestCommand, { allowTestPathPlaceholder: false });
  const result = await runProcess(command[0], command.slice(1), {
    cwd: worktree,
    timeoutMs: config.timeoutMs,
  });
  return toExecution(result, refKind);
}

export async function runCandidateTest(
  worktree: string,
  config: RepositoryConfig,
  candidate: CandidateTest,
  refKind: TestExecution["refKind"],
): Promise<TestExecution> {
  await assertGeneratedTestImportsSafe(worktree, candidate);
  const path = await resolveSafeCandidatePath(worktree, candidate.relativePath);
  try {
    await access(path);
    throw new ConvergeError("UNSAFE_GENERATED_TEST", "Generated test path would overwrite a repository file.", {
      relativePath: candidate.relativePath,
    });
  } catch (error) {
    if (error instanceof ConvergeError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, candidate.content, { encoding: "utf8", flag: "wx" });
  try {
    const command = substituteTestPath(config.generatedTestCommand, candidate.relativePath);
    const result = await runProcess(command[0], command.slice(1), {
      cwd: worktree,
      timeoutMs: config.timeoutMs,
    });
    return toExecution(result, refKind);
  } finally {
    await rm(await resolveSafeCandidatePath(worktree, candidate.relativePath), { force: true });
  }
}

export async function withCandidateFile<T>(
  worktree: string,
  candidate: CandidateTest,
  operation: (absolutePath: string) => Promise<T>,
): Promise<T> {
  await assertGeneratedTestImportsSafe(worktree, candidate);
  const path = await resolveSafeCandidatePath(worktree, candidate.relativePath);
  try {
    await access(path);
    throw new ConvergeError("UNSAFE_GENERATED_TEST", "Generated test path would overwrite a repository file.");
  } catch (error) {
    if (error instanceof ConvergeError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, candidate.content, { encoding: "utf8", flag: "wx" });
  try {
    return await operation(path);
  } finally {
    await rm(await resolveSafeCandidatePath(worktree, candidate.relativePath), { force: true });
  }
}

export async function readCandidateBytes(path: string): Promise<string> {
  return readFile(path, "utf8");
}
