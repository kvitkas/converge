import { tmpdir } from "node:os";
import { execa } from "execa";
import { ConvergeError } from "./errors.js";

export interface ProcessOptions {
  cwd: string;
  timeoutMs?: number;
  outputLimitBytes?: number;
  input?: string;
  env?: Readonly<Record<string, string | undefined>>;
  preserveHome?: boolean;
}

export interface ProcessResult {
  command: string;
  args: string[];
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  failedToStart: boolean;
  outputTruncated: boolean;
}

export function truncateOutput(value: string, limitBytes: number): { value: string; truncated: boolean } {
  const bytes = Buffer.byteLength(value);
  if (bytes <= limitBytes) return { value, truncated: false };
  const marker = "\n… output truncated by Converge …\n";
  const markerBytes = Buffer.byteLength(marker);
  const budget = Math.max(0, limitBytes - markerBytes);
  const headBudget = Math.floor(budget / 2);
  const tailBudget = budget - headBudget;
  const buffer = Buffer.from(value);
  return {
    value: `${buffer.subarray(0, headBudget).toString()}${marker}${buffer.subarray(buffer.length - tailBudget).toString()}`,
    truncated: true,
  };
}

function scrubbedEnvironment(options: ProcessOptions): Record<string, string> {
  const environment: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: options.preserveHome ? (process.env.HOME ?? tmpdir()) : tmpdir(),
    TMPDIR: tmpdir(),
    CI: "1",
    NO_COLOR: "1",
    NODE_ENV: "test",
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  for (const key of ["SystemRoot", "COMSPEC", "PATHEXT"]) {
    const value = process.env[key];
    if (value) environment[key] = value;
  }
  for (const [key, value] of Object.entries(options.env ?? {})) {
    if (value !== undefined) environment[key] = value;
  }
  return environment;
}

export async function runProcess(
  command: string,
  args: readonly string[],
  options: ProcessOptions,
): Promise<ProcessResult> {
  if (!command || /[\0\r\n]/.test(command)) {
    throw new ConvergeError("PROCESS_FAILURE", "Invalid executable name.");
  }
  const startedAt = performance.now();
  const outputLimitBytes = options.outputLimitBytes ?? 64 * 1024;
  try {
    const result = await execa(command, [...args], {
      cwd: options.cwd,
      shell: false,
      reject: false,
      timeout: options.timeoutMs ?? 30_000,
      maxBuffer: Math.max(outputLimitBytes * 4, 256 * 1024),
      ...(options.input !== undefined ? { input: options.input } : {}),
      env: scrubbedEnvironment(options),
      extendEnv: false,
      stripFinalNewline: false,
      windowsHide: true,
    });
    const stdout = truncateOutput(result.stdout, outputLimitBytes);
    const stderr = truncateOutput(result.stderr, outputLimitBytes);
    return {
      command,
      args: [...args],
      exitCode: result.exitCode ?? null,
      stdout: stdout.value,
      stderr: stderr.value,
      durationMs: Math.round(performance.now() - startedAt),
      timedOut: result.timedOut,
      failedToStart: false,
      outputTruncated: stdout.truncated || stderr.truncated,
    };
  } catch (error) {
    const details = error as {
      stdout?: string;
      stderr?: string;
      exitCode?: number;
      timedOut?: boolean;
      code?: string;
      message?: string;
    };
    const stdout = truncateOutput(details.stdout ?? "", outputLimitBytes);
    const stderr = truncateOutput(details.stderr ?? details.message ?? "", outputLimitBytes);
    return {
      command,
      args: [...args],
      exitCode: details.exitCode ?? null,
      stdout: stdout.value,
      stderr: stderr.value,
      durationMs: Math.round(performance.now() - startedAt),
      timedOut: details.timedOut === true,
      failedToStart: details.code === "ENOENT" || details.exitCode === undefined,
      outputTruncated: stdout.truncated || stderr.truncated,
    };
  }
}
