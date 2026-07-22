import { access, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { classifyCandidate } from "./classification.js";
import { loadRepositoryConfig } from "./config.js";
import { ConvergeError, asConvergeError } from "./errors.js";
import { cleanRunWorktrees, GitRepository, WorktreeRegistry } from "./git.js";
import { loadIntentInput } from "./intent.js";
import { assertValidRunId, resolveWithin } from "./paths.js";
import {
  createAiProvider,
  type AiProvider,
  type ProviderRepairResult,
} from "./providers.js";
import {
  AnalysisRunSchema,
  type AnalysisRun,
  type RepairResult,
  type RunState,
  type TestExecution,
} from "./schemas.js";
import { analyzeStaticInteractions } from "./static-analysis.js";
import { RunStore } from "./storage.js";
import {
  assertGeneratedTestImportsSafe,
  assertGeneratedTestSafe,
  resolveSafeCandidatePath,
} from "./test-safety.js";
import { runCandidateTest, runExistingTests } from "./test-execution.js";

export type AnalyzeProgressStep =
  | "repository_validated"
  | "merge_base_found"
  | "branch_a_tests_complete"
  | "branch_b_tests_complete"
  | "merge_complete"
  | "merged_tests_complete"
  | "intents_extracted"
  | "intersections_found"
  | "candidates_generated"
  | "verification_complete"
  | "report_saved";

export interface AnalyzeProgress {
  step: AnalyzeProgressStep;
  message: string;
}

export interface AnalyzeRepositoryOptions {
  repositoryPath: string;
  baseRef: string;
  branchARef: string;
  branchBRef: string;
  intentAPath: string;
  intentBPath: string;
  ai?: "fixture" | "codex";
  aiProvider?: AiProvider;
  model?: string;
  home?: string;
  runId?: string;
  onProgress?: (progress: AnalyzeProgress) => void | Promise<void>;
}

export interface RepairRunOptions {
  runId: string;
  ai?: "fixture" | "codex";
  aiProvider?: AiProvider;
  model?: string;
  home?: string;
}

function nowMs(): number {
  return performance.now();
}

async function emit(options: AnalyzeRepositoryOptions, step: AnalyzeProgressStep, message: string): Promise<void> {
  await options.onProgress?.({ step, message });
}

function testMap(executions: readonly TestExecution[]): Record<string, TestExecution> {
  return Object.fromEntries(executions.map((execution) => [execution.refKind, execution]));
}

async function assertOwnedRunState(store: RunStore, report: AnalysisRun, state: RunState): Promise<void> {
  if (resolve(state.repositoryPath) !== resolve(report.repositoryPath)) {
    throw new ConvergeError("CORRUPT_SAVED_RUN", "Run state repository does not match its validated report.");
  }
  const worktreeRoot = resolveWithin(store.runDirectory(report.id), "worktrees");
  const seen = new Set<string>();
  for (const entry of state.worktrees) {
    if (seen.has(entry.kind) || resolve(entry.path) !== resolveWithin(worktreeRoot, entry.kind)) {
      throw new ConvergeError("CORRUPT_SAVED_RUN", "Run state contains an invalid disposable worktree path.");
    }
    seen.add(entry.kind);
    try {
      if ((await lstat(entry.path)).isSymbolicLink()) {
        throw new ConvergeError("CORRUPT_SAVED_RUN", "Run state worktree path cannot be a symbolic link.");
      }
    } catch (error) {
      if (error instanceof ConvergeError) throw error;
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

export async function analyzeRepository(options: AnalyzeRepositoryOptions): Promise<AnalysisRun> {
  const store = new RunStore(options.home);
  const runId = options.runId ?? store.createId();
  assertValidRunId(runId);
  const provider = options.aiProvider ?? createAiProvider(options.ai ?? "fixture", options.model);
  const timing: Record<string, number> = {};
  const warnings: string[] = [];
  const startedAt = nowMs();
  const repository = await GitRepository.open(options.repositoryPath);
  await emit(options, "repository_validated", "Validated local Git repository");
  const sourceBefore = await repository.statusSnapshot();

  const refsStarted = nowMs();
  const [baseResolved, branchACommit, branchBCommit] = await Promise.all([
    repository.resolveRef(options.baseRef),
    repository.resolveRef(options.branchARef),
    repository.resolveRef(options.branchBRef),
  ]);
  const mergeBase = await repository.mergeBase(branchACommit, branchBCommit);
  if (baseResolved !== mergeBase) {
    warnings.push(`Requested base resolves to ${baseResolved.slice(0, 12)}, while the branch merge base is ${mergeBase.slice(0, 12)}.`);
  }
  timing.refs = Math.round(nowMs() - refsStarted);
  await emit(options, "merge_base_found", "Found merge base");

  const runDirectory = await store.ensureRunDirectory(runId);
  const registry = new WorktreeRegistry(repository, runId, resolveWithin(runDirectory, "worktrees"));
  const baseWorktree = await registry.add("base", mergeBase);
  await store.putState(registry.state());
  const branchAWorktree = await registry.add("branch-a", branchACommit);
  await store.putState(registry.state());
  const branchBWorktree = await registry.add("branch-b", branchBCommit);
  await store.putState(registry.state());
  const config = await loadRepositoryConfig(baseWorktree);

  const existingStarted = nowMs();
  const branchAExisting = await runExistingTests(branchAWorktree, config, "branch-a");
  await emit(options, "branch_a_tests_complete", `Branch A existing tests ${branchAExisting.status}`);
  const branchBExisting = await runExistingTests(branchBWorktree, config, "branch-b");
  await emit(options, "branch_b_tests_complete", `Branch B existing tests ${branchBExisting.status}`);

  const mergedWorktree = await registry.add("merged", branchACommit);
  await store.putState(registry.state());
  const merge = await repository.createMergeCommit(mergedWorktree, branchBCommit);
  if (!merge.clean || !merge.commit) {
    await store.putState(registry.state());
    throw new ConvergeError("TEXTUAL_MERGE_CONFLICT", "Branches have textual merge conflicts; semantic verification stopped.", {
      conflictedFiles: merge.conflictedFiles,
      runId,
    });
  }
  registry.updateCommit("merged", merge.commit);
  await store.putState(registry.state());
  await emit(options, "merge_complete", "Branches merged without textual conflicts");
  const mergedExisting = await runExistingTests(mergedWorktree, config, "merged");
  await emit(options, "merged_tests_complete", `Merged existing tests ${mergedExisting.status}`);
  timing.existingTestsAndMerge = Math.round(nowMs() - existingStarted);
  const existingTestExecutions = [branchAExisting, branchBExisting, mergedExisting];

  const analysisStarted = nowMs();
  const [changedFilesA, changedFilesB, intentA, intentB] = await Promise.all([
    repository.changedFiles(mergeBase, branchACommit),
    repository.changedFiles(mergeBase, branchBCommit),
    loadIntentInput(options.intentAPath),
    loadIntentInput(options.intentBPath),
  ]);
  warnings.push(...intentA.warnings, ...intentB.warnings);
  const [diffA, diffB] = await Promise.all([
    repository.diff(mergeBase, branchACommit, changedFilesA),
    repository.diff(mergeBase, branchBCommit, changedFilesB),
  ]);
  const [manifestA, manifestB] = await Promise.all([
    provider.extractIntentManifest({
      branch: options.branchARef,
      intent: intentA,
      worktreePath: branchAWorktree,
      changedFiles: changedFilesA,
      diff: diffA,
    }),
    provider.extractIntentManifest({
      branch: options.branchBRef,
      intent: intentB,
      worktreePath: branchBWorktree,
      changedFiles: changedFilesB,
      diff: diffB,
    }),
  ]);
  await emit(options, "intents_extracted", "Extracted two intent manifests");
  const staticAnalysis = analyzeStaticInteractions({
    branchAWorktree,
    branchBWorktree,
    mergedWorktree,
    branchAChangedFiles: changedFilesA,
    branchBChangedFiles: changedFilesB,
    config,
    branchARef: options.branchARef,
    branchBRef: options.branchBRef,
  });
  const generation = await provider.generateCandidateTests({
    worktreePath: mergedWorktree,
    branchAManifest: manifestA,
    branchBManifest: manifestB,
    staticAnalysis,
    branchADiff: diffA,
    branchBDiff: diffB,
  });
  await emit(options, "intersections_found", `Found ${String(generation.intersections.length)} behavioral intersection(s)`);
  if (generation.candidateTests.length === 0) {
    throw new ConvergeError("NO_CANDIDATE_TESTS", "The provider returned no candidate integration tests.", { runId });
  }
  for (const candidate of generation.candidateTests) {
    assertGeneratedTestSafe(candidate);
    await store.writeArtifact(runId, join("candidates", basename(candidate.relativePath)), candidate.content);
  }
  await emit(options, "candidates_generated", `Generated ${String(generation.candidateTests.length)} candidate integration test(s)`);
  timing.intentAndAnalysis = Math.round(nowMs() - analysisStarted);

  const matrixStarted = nowMs();
  const generatedTestExecutions: Record<string, TestExecution[]> = {};
  for (const candidate of generation.candidateTests) {
    generatedTestExecutions[candidate.id] = await Promise.all([
      runCandidateTest(baseWorktree, config, candidate, "base"),
      runCandidateTest(branchAWorktree, config, candidate, "branch-a"),
      runCandidateTest(branchBWorktree, config, candidate, "branch-b"),
      runCandidateTest(mergedWorktree, config, candidate, "merged"),
    ]);
  }
  const conflicts = generation.candidateTests.map((candidate) =>
    classifyCandidate({
      mergeWasTextuallyClean: true,
      existingExecutions: existingTestExecutions,
      candidate,
      generatedExecutions: generatedTestExecutions[candidate.id] ?? [],
      branchAManifest: manifestA,
      branchBManifest: manifestB,
      intersections: generation.intersections,
    }),
  );
  timing.verificationMatrix = Math.round(nowMs() - matrixStarted);
  await emit(
    options,
    "verification_complete",
    `Verified ${String(conflicts.filter((conflict) => conflict.status === "verified_semantic_conflict").length)} semantic conflict(s)`,
  );

  const sourceAfter = await repository.statusSnapshot();
  if (JSON.stringify(sourceBefore) !== JSON.stringify(sourceAfter)) {
    throw new ConvergeError("PROCESS_FAILURE", "Source repository changed during analysis; refusing to save a success report.");
  }
  timing.total = Math.round(nowMs() - startedAt);
  const report = AnalysisRunSchema.parse({
    schemaVersion: 1,
    id: runId,
    createdAt: new Date().toISOString(),
    repositoryPath: repository.root,
    repositoryName: basename(repository.root),
    baseRef: options.baseRef,
    branchARef: options.branchARef,
    branchBRef: options.branchBRef,
    mergeBase,
    resolvedCommits: { base: mergeBase, branchA: branchACommit, branchB: branchBCommit, merged: merge.commit },
    mergeWasTextuallyClean: true,
    aiProvider: provider.name,
    ...(provider.model ? { model: provider.model } : {}),
    intentManifests: { branchA: manifestA, branchB: manifestB },
    changedFiles: { branchA: changedFilesA, branchB: changedFilesB },
    intersections: generation.intersections,
    candidateTests: generation.candidateTests,
    existingTestExecutions,
    generatedTestExecutions,
    conflicts,
    repair: { status: "not_requested" },
    codexSessions: [...provider.sessionIds],
    timing,
    warnings,
    ordinaryIntegrationFailure: mergedExisting.status !== "passed",
  });
  await store.put(report);
  await emit(options, "report_saved", `Report saved for run ${runId}`);
  return report;
}

async function captureRepairPatch(repository: GitRepository, worktree: string): Promise<{ patch: string; files: string[] }> {
  await repository.requireGit(["add", "--all"], "Could not stage disposable repair for patch capture.", { cwd: worktree });
  const [diff, names] = await Promise.all([
    repository.requireGit(["diff", "--cached", "--binary", "--no-ext-diff", "HEAD"], "Could not capture repair patch.", {
      cwd: worktree,
    }),
    repository.requireGit(["diff", "--cached", "--name-only", "HEAD"], "Could not enumerate repair files.", {
      cwd: worktree,
    }),
  ]);
  return { patch: diff.stdout, files: names.stdout.split(/\r?\n/).filter(Boolean) };
}

export async function repairRun(options: RepairRunOptions): Promise<AnalysisRun> {
  assertValidRunId(options.runId);
  const store = new RunStore(options.home);
  const report = await store.get(options.runId);
  const state = await store.getState(options.runId);
  await assertOwnedRunState(store, report, state);
  const conflict = report.conflicts.find((item) => item.status === "verified_semantic_conflict");
  if (!conflict) throw new ConvergeError("INCONCLUSIVE_VERIFICATION", "Run has no verified semantic conflict to repair.");
  const candidate = report.candidateTests.find((item) => item.id === conflict.candidateTestId);
  if (!candidate) throw new ConvergeError("CORRUPT_SAVED_RUN", "Verified conflict references a missing candidate test.");
  const mergedCommit = report.resolvedCommits.merged;
  if (!mergedCommit) throw new ConvergeError("CORRUPT_SAVED_RUN", "Run did not preserve a merged commit.");
  const repository = await GitRepository.open(state.repositoryPath);
  if (repository.root !== report.repositoryPath) {
    throw new ConvergeError("CORRUPT_SAVED_RUN", "Run lifecycle state points at a different repository than its report.");
  }
  const repairedPath = resolveWithin(store.runDirectory(options.runId), "worktrees", "repaired");
  if (state.worktrees.some((entry) => entry.kind === "repaired")) {
    throw new ConvergeError("PROCESS_FAILURE", "A repair worktree already exists for this run. Clean it before retrying.");
  }
  await repository.addDetachedWorktree(repairedPath, mergedCommit);
  state.worktrees.push({ kind: "repaired", path: repairedPath, commit: mergedCommit });
  await store.putState(state);
  const config = await loadRepositoryConfig(repairedPath);
  const provider = options.aiProvider ?? createAiProvider(options.ai ?? report.aiProvider, options.model ?? report.model);
  await assertGeneratedTestImportsSafe(repairedPath, candidate);
  const candidatePath = await resolveSafeCandidatePath(repairedPath, candidate.relativePath);
  await mkdir(dirname(candidatePath), { recursive: true });
  try {
    await access(candidatePath);
    throw new ConvergeError("UNSAFE_GENERATED_TEST", "Regression path collides with a tracked repository file.");
  } catch (error) {
    if (error instanceof ConvergeError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await writeFile(candidatePath, candidate.content, { encoding: "utf8", flag: "wx" });
  let providerResult: ProviderRepairResult | undefined;
  let repairResult: RepairResult;
  try {
    providerResult = await provider.proposeAndAttemptRepair({
      worktreePath: repairedPath,
      candidate,
      conflictSummary: conflict.summary,
    });
    const afterProvider = await readFile(candidatePath, "utf8");
    if (afterProvider !== candidate.content) {
      throw new ConvergeError("UNSAFE_GENERATED_TEST", "Repair provider modified the generated regression test.");
    }
    await rm(await resolveSafeCandidatePath(repairedPath, candidate.relativePath), { force: true });
    const existingTests = await runExistingTests(repairedPath, config, "repaired");
    const captured = await captureRepairPatch(repository, repairedPath);
    const regressionTest = await runCandidateTest(repairedPath, config, candidate, "repaired");
    const verified = existingTests.status === "passed" && regressionTest.status === "passed";
    await store.writeArtifact(options.runId, "repair.patch", captured.patch);
    repairResult = {
      status: verified ? "verified" : "failed",
      summary: providerResult.summary,
      patch: captured.patch,
      patchPath: "artifacts/repair.patch",
      changedFiles: captured.files,
      existingTests,
      regressionTest,
      ...(providerResult.sessionId ? { codexSessionId: providerResult.sessionId } : {}),
      ...(!verified ? { error: "Repair did not pass both the existing suite and generated regression test." } : {}),
    };
  } catch (error) {
    try {
      await rm(await resolveSafeCandidatePath(repairedPath, candidate.relativePath), { force: true });
    } catch {
      // A provider-created symlink must not redirect cleanup outside the disposable worktree.
    }
    const convergeError = asConvergeError(error);
    repairResult = {
      status: "failed",
      summary: providerResult?.summary,
      error: convergeError.message,
    };
  }
  const updated = AnalysisRunSchema.parse({
    ...report,
    repair: repairResult,
    codexSessions: [...new Set([...report.codexSessions, ...provider.sessionIds])],
  });
  await store.put(updated);
  return updated;
}

export async function cleanRun(runId: string, home?: string): Promise<void> {
  assertValidRunId(runId);
  const store = new RunStore(home);
  const report = await store.get(runId);
  const state = await store.getState(runId);
  await assertOwnedRunState(store, report, state);
  await cleanRunWorktrees(state);
  await store.removeRunDirectory(runId);
}

export function summarizeExecutions(run: AnalysisRun): Record<string, TestExecution> {
  return testMap(run.existingTestExecutions);
}
