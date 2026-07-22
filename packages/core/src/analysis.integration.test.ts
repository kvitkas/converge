import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { analyzeRepository, cleanRun, repairRun } from "./analysis.js";
import { setupDemoRepository } from "./fixture.js";
import { GitRepository } from "./git.js";
import { RunStore } from "./storage.js";

describe.sequential("real Git fixture analysis and repair", () => {
  let temporaryRoot = "";
  let runId = "";
  let sourceSnapshot: Awaited<ReturnType<GitRepository["statusSnapshot"]>>;

  afterAll(async () => {
    if (temporaryRoot) await rm(temporaryRoot, { recursive: true, force: true });
  });

  it("creates real branches and verifies the semantic conflict matrix", async () => {
    temporaryRoot = await mkdtemp(join(tmpdir(), "converge-integration-"));
    const demo = await setupDemoRepository({ targetPath: join(temporaryRoot, "checkout-conflict") });
    const repository = await GitRepository.open(demo.repositoryPath);
    await expect(repository.resolveRef("agent/coupons")).resolves.toMatch(/^[0-9a-f]{40}$/);
    await expect(repository.resolveRef("agent/tax-refactor")).resolves.toMatch(/^[0-9a-f]{40}$/);
    await expect(repository.resolveRef("--help")).rejects.toMatchObject({ code: "MISSING_REF" });
    sourceSnapshot = await repository.statusSnapshot();

    const report = await analyzeRepository({
      repositoryPath: demo.repositoryPath,
      baseRef: "main",
      branchARef: "agent/coupons",
      branchBRef: "agent/tax-refactor",
      intentAPath: demo.intentAPath,
      intentBPath: demo.intentBPath,
      ai: "fixture",
      home: join(temporaryRoot, "home"),
    });
    runId = report.id;
    expect(report.mergeWasTextuallyClean).toBe(true);
    expect(report.existingTestExecutions.map((execution) => execution.status)).toEqual(["passed", "passed", "passed"]);
    const matrix = report.generatedTestExecutions["test-coupon-before-tax"];
    expect(matrix?.map((execution) => [execution.refKind, execution.status])).toEqual([
      ["base", "failed_assertion"],
      ["branch-a", "passed"],
      ["branch-b", "failed_assertion"],
      ["merged", "failed_assertion"],
    ]);
    expect(report.conflicts[0]).toMatchObject({
      status: "verified_semantic_conflict",
      expected: 8400,
      actual: 8500,
    });
    expect(await repository.statusSnapshot()).toEqual(sourceSnapshot);
  });

  it("applies and independently verifies the deterministic repair without changing source refs", async () => {
    const report = await repairRun({ runId, ai: "fixture", home: join(temporaryRoot, "home") });
    expect(report.repair.error).toBeUndefined();
    expect(report.repair).toMatchObject({
      status: "verified",
      changedFiles: ["src/tax.js"],
      existingTests: { status: "passed" },
      regressionTest: { status: "passed" },
    });
    expect(report.repair.patch).toContain("context.taxableSubtotalCents");
    const repository = await GitRepository.open(report.repositoryPath);
    expect(await repository.statusSnapshot()).toEqual(sourceSnapshot);
  });

  it("removes only registered run worktrees and artifacts", async () => {
    const home = join(temporaryRoot, "home");
    const store = new RunStore(home);
    const state = await store.getState(runId);
    const originalPath = state.worktrees[0]?.path;
    if (!originalPath || !state.worktrees[0]) throw new Error("Expected a registered base worktree.");
    state.worktrees[0].path = join(temporaryRoot, "unrelated-worktree");
    await store.putState(state);
    await expect(cleanRun(runId, home)).rejects.toMatchObject({ code: "CORRUPT_SAVED_RUN" });
    state.worktrees[0].path = originalPath;
    await store.putState(state);
    await cleanRun(runId, home);
    const repository = await GitRepository.open(join(temporaryRoot, "checkout-conflict"));
    expect(await repository.statusSnapshot()).toEqual(sourceSnapshot);
  });
});
