import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { ConvergeError } from "./errors.js";
import { RepositoryConfigSchema, type RepositoryConfig } from "./schemas.js";

const SHELL_EXECUTABLES = new Set([
  "sh",
  "bash",
  "zsh",
  "fish",
  "dash",
  "cmd",
  "cmd.exe",
  "powershell",
  "powershell.exe",
  "pwsh",
]);
const PACKAGE_MANAGERS = new Set(["npm", "npm.cmd", "pnpm", "pnpm.cmd", "yarn", "yarn.cmd", "bun"]);
const INSTALL_WRAPPERS = new Set(["corepack", "corepack.cmd", "npx", "npx.cmd", "bunx"]);
const INSTALL_COMMANDS = new Set(["install", "i", "add", "update", "upgrade"]);
const PLACEHOLDER_PATTERN = /\{\{[^{}]+\}\}/g;

export interface ValidateCommandOptions {
  allowTestPathPlaceholder: boolean;
}

export function validateCommandArray(
  command: readonly string[],
  options: ValidateCommandOptions,
): readonly [string, ...string[]] {
  if (command.length === 0 || command.length > 128) {
    throw new ConvergeError("INVALID_CONFIGURATION", "Test command must contain between 1 and 128 arguments.");
  }
  const normalized = command.map((argument) => {
    if (!argument || argument.length > 8_192 || /[\0\r\n]/.test(argument)) {
      throw new ConvergeError("INVALID_CONFIGURATION", "Test command contains an invalid argument.");
    }
    const placeholders = argument.match(PLACEHOLDER_PATTERN) ?? [];
    if (placeholders.length > 0 && (argument !== "{{testPath}}" || !options.allowTestPathPlaceholder)) {
      throw new ConvergeError("INVALID_CONFIGURATION", "Only a complete {{testPath}} argument is supported.");
    }
    return argument;
  });
  const executable = normalized[0];
  if (!executable) throw new ConvergeError("INVALID_CONFIGURATION", "Test command has no executable.");
  const executableName = executable.split(/[\\/]/).at(-1)?.toLowerCase() ?? executable.toLowerCase();
  if (SHELL_EXECUTABLES.has(executableName)) {
    throw new ConvergeError("INVALID_CONFIGURATION", "Shell executables are not allowed in test commands.");
  }
  const managerArguments = normalized.slice(1, normalized.includes("--") ? normalized.indexOf("--") : normalized.length);
  if (INSTALL_WRAPPERS.has(executableName)) {
    throw new ConvergeError("INVALID_CONFIGURATION", "Package-manager wrappers are not allowed in test commands.");
  }
  if (PACKAGE_MANAGERS.has(executableName) && managerArguments.some((value) => INSTALL_COMMANDS.has(value.toLowerCase()))) {
    throw new ConvergeError("INVALID_CONFIGURATION", "Converge never installs or updates repository dependencies.");
  }
  const placeholderCount = normalized.filter((argument) => argument === "{{testPath}}").length;
  if (options.allowTestPathPlaceholder && placeholderCount !== 1) {
    throw new ConvergeError("INVALID_CONFIGURATION", "Generated test command must contain {{testPath}} exactly once.");
  }
  return normalized as [string, ...string[]];
}

export function substituteTestPath(command: readonly string[], testPath: string): readonly [string, ...string[]] {
  const validated = validateCommandArray(command, { allowTestPathPlaceholder: true });
  return validated.map((argument) => (argument === "{{testPath}}" ? testPath : argument)) as [
    string,
    ...string[],
  ];
}

export async function loadRepositoryConfig(worktreePath: string): Promise<RepositoryConfig> {
  const path = join(worktreePath, ".converge", "config.json");
  let input: unknown = {};
  try {
    input = JSON.parse(await readFile(path, "utf8")) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new ConvergeError("INVALID_CONFIGURATION", "Could not parse .converge/config.json.", { path }, error);
    }
  }
  let config: RepositoryConfig;
  try {
    config = RepositoryConfigSchema.parse(input);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ConvergeError("INVALID_CONFIGURATION", "Invalid .converge/config.json.", {
        issues: error.issues,
      });
    }
    throw error;
  }
  validateCommandArray(config.existingTestCommand, { allowTestPathPlaceholder: false });
  validateCommandArray(config.generatedTestCommand, { allowTestPathPlaceholder: true });
  for (const glob of [...config.sourceGlobs, ...config.testGlobs]) {
    if (!glob || glob.includes("\0") || glob.startsWith("/") || glob.split("/").includes("..")) {
      throw new ConvergeError("INVALID_CONFIGURATION", "Source and test globs must stay within the repository.");
    }
  }
  return config;
}
