import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadIntentInput, parseCodexSessionIds } from "./intent.js";
import { FixtureAiProvider } from "./providers.js";

const temporary: string[] = [];
afterEach(async () => Promise.all(temporary.splice(0).map((path) => rm(path, { recursive: true, force: true }))));

describe("intent import", () => {
  it("extracts user tasks and final summaries from defensive JSONL shapes", async () => {
    const directory = await mkdtemp(join(tmpdir(), "converge-intent-"));
    temporary.push(directory);
    const path = join(directory, "session.jsonl");
    await writeFile(
      path,
      [
        JSON.stringify({ type: "message", role: "user", content: [{ type: "text", text: "Add coupons" }] }),
        JSON.stringify({ type: "final", role: "assistant", content: "Implemented coupon support" }),
        "not json",
      ].join("\n"),
      "utf8",
    );
    const result = await loadIntentInput(path);
    expect(result.text).toContain("Add coupons");
    expect(result.text).toContain("Implemented coupon support");
    expect(result.warnings).toEqual(["Ignored 1 malformed JSONL line(s)."]);
  });

  it("parses session IDs across known event shapes without crashing", () => {
    expect(
      parseCodexSessionIds(
        [
          JSON.stringify({ type: "thread.started", thread_id: "thread-1" }),
          JSON.stringify({ session: { id: "session-2" } }),
          JSON.stringify({ sessionId: "session-3" }),
          "malformed",
        ].join("\n"),
      ),
    ).toEqual(["thread-1", "session-2", "session-3"]);
  });
});

describe("fixture provider", () => {
  it("validates canned manifests, intersections, and candidate tests", async () => {
    const provider = new FixtureAiProvider();
    const placeholder = {
      branch: "agent/coupons",
      intent: { kind: "text" as const, sourcePath: "intent.md", text: "coupon", warnings: [] },
      worktreePath: process.cwd(),
      changedFiles: [],
      diff: "",
    };
    const manifest = await provider.extractIntentManifest(placeholder);
    expect(manifest.behavioralPromises.map((promise) => promise.id)).toContain("promise-discount-before-tax");
    const generation = await provider.generateCandidateTests({
      worktreePath: process.cwd(),
      branchAManifest: manifest,
      branchBManifest: await provider.extractIntentManifest({ ...placeholder, branch: "agent/tax-refactor" }),
      staticAnalysis: {
        branchASymbols: [],
        branchBSymbols: [],
        commonCallers: [],
        imports: [],
        evidence: [],
        suggestedIntersections: [],
      },
      branchADiff: "",
      branchBDiff: "",
    });
    expect(generation.intersections).toHaveLength(1);
    expect(generation.candidateTests[0]?.content).toContain("result.totalCents, 8_400");
  });
});
