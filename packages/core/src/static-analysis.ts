import { relative } from "node:path";
import { Node, Project, SyntaxKind, type SourceFile } from "ts-morph";
import type { BehavioralIntersection, RepositoryConfig, SourceEvidence } from "./schemas.js";

export interface ChangedSymbol {
  name: string;
  file: string;
  kind: "function" | "class" | "interface" | "type" | "variable";
  signature?: string;
}

export interface StaticAnalysisResult {
  branchASymbols: ChangedSymbol[];
  branchBSymbols: ChangedSymbol[];
  commonCallers: string[];
  imports: { from: string; to: string }[];
  evidence: SourceEvidence[];
  suggestedIntersections: BehavioralIntersection[];
}

function normalize(path: string): string {
  return path.replaceAll("\\", "/");
}

function symbolsInFile(source: SourceFile, repositoryRoot: string): ChangedSymbol[] {
  const file = normalize(relative(repositoryRoot, source.getFilePath()));
  const symbols: ChangedSymbol[] = [];
  for (const declaration of source.getFunctions().filter((item) => item.isExported())) {
    const name = declaration.getName();
    if (name) {
      const signature = declaration.getText().split("{")[0]?.trim();
      symbols.push({ name, file, kind: "function", ...(signature ? { signature } : {}) });
    }
  }
  for (const declaration of source.getClasses().filter((item) => item.isExported())) {
    const name = declaration.getName();
    if (name) symbols.push({ name, file, kind: "class" });
  }
  for (const declaration of source.getInterfaces().filter((item) => item.isExported())) {
    symbols.push({ name: declaration.getName(), file, kind: "interface" });
  }
  for (const declaration of source.getTypeAliases().filter((item) => item.isExported())) {
    symbols.push({ name: declaration.getName(), file, kind: "type" });
  }
  for (const statement of source.getVariableStatements().filter((item) => item.isExported())) {
    for (const declaration of statement.getDeclarations()) {
      symbols.push({ name: declaration.getName(), file, kind: "variable" });
    }
  }
  return symbols;
}

function projectFor(worktree: string, config: RepositoryConfig): Project {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { allowJs: true, checkJs: false },
  });
  project.addSourceFilesAtPaths(config.sourceGlobs.map((glob) => `${worktree}/${glob}`));
  return project;
}

function changedSymbols(project: Project, worktree: string, changedFiles: readonly string[]): ChangedSymbol[] {
  const changed = new Set(changedFiles.map(normalize));
  return project
    .getSourceFiles()
    .filter((source) => changed.has(normalize(relative(worktree, source.getFilePath()))))
    .flatMap((source) => symbolsInFile(source, worktree));
}

function enclosingCaller(node: Node): string | undefined {
  const declaration = node.getFirstAncestor((ancestor) =>
    Node.isFunctionDeclaration(ancestor) || Node.isMethodDeclaration(ancestor) || Node.isArrowFunction(ancestor),
  );
  if (!declaration) return undefined;
  if (Node.isFunctionDeclaration(declaration) || Node.isMethodDeclaration(declaration)) return declaration.getName();
  const variable = declaration.getFirstAncestorByKind(SyntaxKind.VariableDeclaration);
  return variable?.getName();
}

export function analyzeStaticInteractions(input: {
  branchAWorktree: string;
  branchBWorktree: string;
  mergedWorktree: string;
  branchAChangedFiles: readonly string[];
  branchBChangedFiles: readonly string[];
  config: RepositoryConfig;
  branchARef: string;
  branchBRef: string;
}): StaticAnalysisResult {
  const projectA = projectFor(input.branchAWorktree, input.config);
  const projectB = projectFor(input.branchBWorktree, input.config);
  const merged = projectFor(input.mergedWorktree, input.config);
  const branchASymbols = changedSymbols(projectA, input.branchAWorktree, input.branchAChangedFiles);
  const branchBSymbols = changedSymbols(projectB, input.branchBWorktree, input.branchBChangedFiles);
  const namesA = new Set(branchASymbols.map((symbol) => symbol.name));
  const namesB = new Set(branchBSymbols.map((symbol) => symbol.name));
  const callersA = new Set<string>();
  const callersB = new Set<string>();
  const imports: StaticAnalysisResult["imports"] = [];

  for (const source of merged.getSourceFiles()) {
    const sourcePath = normalize(relative(input.mergedWorktree, source.getFilePath()));
    for (const declaration of source.getImportDeclarations()) {
      const target = declaration.getModuleSpecifierSourceFile();
      if (target) imports.push({ from: sourcePath, to: normalize(relative(input.mergedWorktree, target.getFilePath())) });
    }
    for (const call of source.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const calledName = call.getExpression().getText().split(".").at(-1) ?? "";
      const caller = enclosingCaller(call);
      if (!caller) continue;
      if (namesA.has(calledName)) callersA.add(caller);
      if (namesB.has(calledName)) callersB.add(caller);
    }
  }
  const commonCallers = [...callersA].filter((caller) => callersB.has(caller)).sort();
  // A symbol changed by B can itself be the downstream caller of an A symbol.
  for (const symbol of branchBSymbols) {
    if (callersA.has(symbol.name) && !commonCallers.includes(symbol.name)) commonCallers.push(symbol.name);
  }
  const evidence: SourceEvidence[] = [
    ...branchASymbols.map((symbol) => ({ ref: input.branchARef, file: symbol.file, symbol: symbol.name })),
    ...branchBSymbols.map((symbol) => ({ ref: input.branchBRef, file: symbol.file, symbol: symbol.name })),
  ];
  const suggestedIntersections: BehavioralIntersection[] =
    branchASymbols.length > 0 && branchBSymbols.length > 0 && commonCallers.length > 0
      ? [
          {
            id: "static-intersection-1",
            title: "Changed behaviors share a downstream caller",
            branchASymbols: branchASymbols.map((symbol) => symbol.name),
            branchBSymbols: branchBSymbols.map((symbol) => symbol.name),
            commonCallers,
            promiseIds: [],
            assumptionIds: [],
            explanation: `Changes from both branches converge in ${commonCallers.join(", ")}.`,
            evidence,
          },
        ]
      : [];
  return { branchASymbols, branchBSymbols, commonCallers, imports, evidence, suggestedIntersections };
}
