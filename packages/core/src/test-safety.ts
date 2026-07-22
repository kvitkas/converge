import { lstat } from "node:fs/promises";
import { isAbsolute, posix, resolve } from "node:path";
import { Project, ScriptKind, SyntaxKind } from "ts-morph";
import { ConvergeError } from "./errors.js";
import { normalizeRepositoryRelativePath, resolveWithin } from "./paths.js";
import type { CandidateTest } from "./schemas.js";

const FORBIDDEN_MODULES = new Set([
  "child_process",
  "fs",
  "net",
  "http",
  "https",
  "dgram",
  "cluster",
  "worker_threads",
]);
const SAFE_BARE_MODULES = new Set(["node:test", "node:assert", "node:assert/strict", "vitest"]);
const DANGEROUS_GLOBAL_IDENTIFIERS = new Set([
  "process",
  "globalThis",
  "require",
  "eval",
  "Function",
  "fetch",
  "WebSocket",
  "setTimeout",
  "setInterval",
]);

function normalizedModuleRoot(specifier: string): string {
  const withoutNode = specifier.startsWith("node:") ? specifier.slice(5) : specifier;
  return withoutNode.split("/")[0] ?? withoutNode;
}

function validateModuleSpecifier(specifier: string, candidatePath: string): string | undefined {
  if (!specifier || specifier.includes("\0") || isAbsolute(specifier) || specifier.startsWith("file:")) {
    return `unsafe module specifier '${specifier}'`;
  }
  if (FORBIDDEN_MODULES.has(normalizedModuleRoot(specifier))) return `forbidden module '${specifier}'`;
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const resolved = posix.normalize(posix.join(posix.dirname(candidatePath), specifier));
    if (resolved === ".." || resolved.startsWith("../") || posix.isAbsolute(resolved)) {
      return `relative import escapes the repository: '${specifier}'`;
    }
    return undefined;
  }
  if (!SAFE_BARE_MODULES.has(specifier)) return `unapproved external module '${specifier}'`;
  return undefined;
}

export function scanGeneratedTest(candidate: CandidateTest): string[] {
  const findings = new Set<string>();
  normalizeRepositoryRelativePath(candidate.relativePath);
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { allowJs: true } });
  const scriptKind = /\.[cm]?tsx?$/.test(candidate.relativePath) ? ScriptKind.TS : ScriptKind.JS;
  const source = project.createSourceFile(candidate.relativePath, candidate.content, {
    overwrite: true,
    scriptKind,
  });

  for (const identifier of source.getDescendantsOfKind(SyntaxKind.Identifier)) {
    if (DANGEROUS_GLOBAL_IDENTIFIERS.has(identifier.getText())) {
      findings.add(`${identifier.getText()} is not allowed in generated tests`);
    }
  }

  for (const declaration of source.getImportDeclarations()) {
    const issue = validateModuleSpecifier(declaration.getModuleSpecifierValue(), candidate.relativePath);
    if (issue) findings.add(issue);
  }
  for (const declaration of source.getExportDeclarations()) {
    const value = declaration.getModuleSpecifierValue();
    if (value) {
      const issue = validateModuleSpecifier(value, candidate.relativePath);
      if (issue) findings.add(issue);
    }
  }
  for (const call of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expression = call.getExpression();
    const expressionText = expression.getText().replace(/\s/g, "");
    if (expression.getKind() === SyntaxKind.ImportKeyword) findings.add("dynamic import is not allowed");
    if (expressionText === "require") findings.add("require() is not allowed in generated tests");
    if (
      [
        "eval",
        "fetch",
        "WebSocket",
        "process.exit",
        "process.kill",
        "setTimeout",
        "setInterval",
        "Math.random",
        "crypto.randomUUID",
        "crypto.getRandomValues",
        "globalThis.fetch",
        "globalThis.WebSocket",
        "process['exit']",
        "process[\"exit\"]",
        "process['kill']",
        "process[\"kill\"]",
        "process.getBuiltinModule",
      ].includes(expressionText)
    ) {
      findings.add(`${expressionText} is not allowed`);
    }
  }
  for (const expression of source.getDescendantsOfKind(SyntaxKind.NewExpression)) {
    if (["Function", "WebSocket"].includes(expression.getExpression().getText())) {
      findings.add(`new ${expression.getExpression().getText()} is not allowed`);
    }
  }
  for (const binary of source.getDescendantsOfKind(SyntaxKind.BinaryExpression)) {
    if (binary.getLeft().getText().startsWith("process.env")) findings.add("mutation of process.env is not allowed");
  }
  for (const access of [
    ...source.getDescendantsOfKind(SyntaxKind.PropertyAccessExpression),
    ...source.getDescendantsOfKind(SyntaxKind.ElementAccessExpression),
  ]) {
    const accessText = access.getText().replace(/\s/g, "");
    if (/^(?:process|globalThis)(?:\.|\[)/.test(accessText)) {
      findings.add("process and globalThis access are not allowed");
    }
    if (/^process(?:\.env|\[['\"]env['\"]\])/.test(access.getText())) {
      findings.add("access to process.env is not allowed");
    }
  }
  for (const unary of [
    ...source.getDescendantsOfKind(SyntaxKind.PrefixUnaryExpression),
    ...source.getDescendantsOfKind(SyntaxKind.PostfixUnaryExpression),
    ...source.getDescendantsOfKind(SyntaxKind.DeleteExpression),
  ]) {
    if (unary.getText().includes("process.env")) findings.add("mutation of process.env is not allowed");
  }
  return [...findings];
}

export function assertGeneratedTestSafe(candidate: CandidateTest): void {
  const findings = scanGeneratedTest(candidate);
  if (findings.length > 0) {
    throw new ConvergeError("UNSAFE_GENERATED_TEST", `Generated test '${candidate.title}' was rejected.`, {
      findings,
    });
  }
}

export function resolveCandidatePath(worktree: string, relativePath: string): string {
  const normalized = normalizeRepositoryRelativePath(relativePath);
  const candidate = resolve(worktree, ...normalized.split("/"));
  resolveWithin(worktree, ...normalized.split("/"));
  return candidate;
}

export async function resolveSafeCandidatePath(worktree: string, relativePath: string): Promise<string> {
  const normalized = normalizeRepositoryRelativePath(relativePath);
  const candidate = resolveCandidatePath(worktree, normalized);
  let current = resolve(worktree);
  for (const segment of normalized.split("/").slice(0, -1)) {
    current = resolve(current, segment);
    try {
      const metadata = await lstat(current);
      if (metadata.isSymbolicLink()) {
        throw new ConvergeError("UNSAFE_GENERATED_TEST", "Generated test path crosses a symbolic link.", {
          relativePath,
        });
      }
      if (!metadata.isDirectory()) {
        throw new ConvergeError("UNSAFE_GENERATED_TEST", "Generated test parent is not a directory.", {
          relativePath,
        });
      }
    } catch (error) {
      if (error instanceof ConvergeError) throw error;
      if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
      throw error;
    }
  }
  try {
    if ((await lstat(candidate)).isSymbolicLink()) {
      throw new ConvergeError("UNSAFE_GENERATED_TEST", "Generated test target is a symbolic link.", {
        relativePath,
      });
    }
  } catch (error) {
    if (error instanceof ConvergeError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return candidate;
}

export async function assertGeneratedTestImportsSafe(worktree: string, candidate: CandidateTest): Promise<void> {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { allowJs: true } });
  const source = project.createSourceFile(candidate.relativePath, candidate.content, { overwrite: true });
  const specifiers = [
    ...source.getImportDeclarations().map((declaration) => declaration.getModuleSpecifierValue()),
    ...source
      .getExportDeclarations()
      .map((declaration) => declaration.getModuleSpecifierValue())
      .filter((value): value is string => value !== undefined),
  ];
  for (const specifier of specifiers) {
    if (!specifier.startsWith("./") && !specifier.startsWith("../")) continue;
    const relativeTarget = posix.normalize(posix.join(posix.dirname(candidate.relativePath), specifier));
    let current = resolve(worktree);
    for (const segment of relativeTarget.split("/")) {
      current = resolve(current, segment);
      try {
        if ((await lstat(current)).isSymbolicLink()) {
          throw new ConvergeError("UNSAFE_GENERATED_TEST", "Generated test import crosses a symbolic link.", {
            specifier,
          });
        }
      } catch (error) {
        if (error instanceof ConvergeError) throw error;
        if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
        throw error;
      }
    }
  }
}
