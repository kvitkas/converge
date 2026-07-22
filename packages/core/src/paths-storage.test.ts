import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isValidRunId, resolveWithin } from "./paths.js";
import type { AnalysisRun } from "./schemas.js";
import { RunStore } from "./storage.js";

const temporary: string[] = [];
afterEach(async () => Promise.all(temporary.splice(0).map((path) => rm(path, { recursive: true, force: true }))));

function sampleRun(id: string): AnalysisRun {
  const manifest = {
    branch: "branch",
    taskTitle: "Task",
    goal: "Preserve behavior",
    behavioralPromises: [],
    assumptions: [],
    changedContracts: [],
    importantSymbols: [],
    nonGoals: [],
    uncertainties: [],
  };
  return {
    schemaVersion: 1,
    id,
    createdAt: new Date().toISOString(),
    repositoryPath: "/tmp/repository",
    repositoryName: "repository",
    baseRef: "main",
    branchARef: "a",
    branchBRef: "b",
    mergeBase: "a".repeat(40),
    resolvedCommits: { base: "a".repeat(40), branchA: "b".repeat(40), branchB: "c".repeat(40) },
    mergeWasTextuallyClean: true,
    aiProvider: "fixture",
    intentManifests: { branchA: manifest, branchB: manifest },
    changedFiles: { branchA: [], branchB: [] },
    intersections: [],
    candidateTests: [],
    existingTestExecutions: [],
    generatedTestExecutions: {},
    conflicts: [],
    repair: { status: "not_requested" },
    codexSessions: [],
    timing: {},
    warnings: [],
    ordinaryIntegrationFailure: false,
  };
}

describe("paths and report storage", () => {
  it("validates opaque run IDs and prevents traversal", () => {
    expect(isValidRunId("Abcdefghij_123")).toBe(true);
    expect(isValidRunId("../report")).toBe(false);
    expect(() => resolveWithin("/tmp/converge", "../secret")).toThrow(/escapes/);
  });

  it("round-trips only schema-valid reports and sorts newest first", async () => {
    const home = await mkdtemp(join(tmpdir(), "converge-store-"));
    temporary.push(home);
    const store = new RunStore(home);
    const first = sampleRun("abcdefghij_1");
    const second = { ...sampleRun("abcdefghij_2"), createdAt: new Date(Date.now() + 1_000).toISOString() };
    await store.put(first);
    await store.put(second);
    expect((await store.get(first.id)).id).toBe(first.id);
    expect((await store.list()).map((run) => run.id)).toEqual([second.id, first.id]);
  });

  it("rejects corrupt saved runs and writes contained artifacts", async () => {
    const home = await mkdtemp(join(tmpdir(), "converge-store-"));
    temporary.push(home);
    const store = new RunStore(home);
    const id = "abcdefghij_3";
    await store.ensureRunDirectory(id);
    await writeFile(join(store.runDirectory(id), "report.json"), "{}", "utf8");
    await expect(store.get(id)).rejects.toMatchObject({ code: "CORRUPT_SAVED_RUN" });
    const path = await store.writeArtifact(id, "nested/test.js", "ok");
    expect(await readFile(path, "utf8")).toBe("ok");
    await expect(store.writeArtifact(id, "../outside", "bad")).rejects.toThrow(/escapes/);
  });

  it("binds a persisted report to its requested run ID", async () => {
    const home = await mkdtemp(join(tmpdir(), "converge-store-"));
    temporary.push(home);
    const store = new RunStore(home);
    const requestedId = "abcdefghij_4";
    await store.ensureRunDirectory(requestedId);
    await writeFile(
      join(store.runDirectory(requestedId), "report.json"),
      JSON.stringify(sampleRun("abcdefghij_5")),
      "utf8",
    );
    await expect(store.get(requestedId)).rejects.toMatchObject({ code: "CORRUPT_SAVED_RUN" });
  });
});
