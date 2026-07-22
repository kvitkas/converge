import { describe, expect, it } from "vitest";
import { classifyCandidate, type ClassificationContext } from "./classification.js";
import type { IntentManifest, TestExecution } from "./schemas.js";

const manifest: IntentManifest = {
  branch: "agent/coupons",
  taskTitle: "Coupons",
  goal: "Apply coupons before tax",
  behavioralPromises: [
    {
      id: "promise-before-tax",
      text: "Discounts are applied before tax.",
      priority: "required",
      evidence: [],
    },
  ],
  assumptions: [],
  changedContracts: [],
  importantSymbols: [],
  nonGoals: [],
  uncertainties: [],
};

function execution(refKind: TestExecution["refKind"], status: TestExecution["status"]): TestExecution {
  return {
    refKind,
    status,
    exitCode: status === "passed" ? 0 : 1,
    durationMs: 1,
    stdout: "",
    stderr: "",
    outputTruncated: false,
    ...(status === "failed_assertion" ? { assertionExpected: 8400, assertionActual: 8500 } : {}),
  };
}

function context(overrides: Partial<ClassificationContext> = {}): ClassificationContext {
  return {
    mergeWasTextuallyClean: true,
    existingExecutions: [
      execution("branch-a", "passed"),
      execution("branch-b", "passed"),
      execution("merged", "passed"),
    ],
    candidate: {
      id: "coupon-test",
      title: "coupon before tax",
      originatingBranch: "branch-a",
      promiseIds: ["promise-before-tax"],
      framework: "node-test",
      relativePath: "test/generated.test.js",
      content: "test",
      rationale: "promise",
      expectedBehavior: "8400",
    },
    generatedExecutions: [
      execution("base", "failed_assertion"),
      execution("branch-a", "passed"),
      execution("branch-b", "failed_assertion"),
      execution("merged", "failed_assertion"),
    ],
    branchAManifest: manifest,
    branchBManifest: { ...manifest, branch: "agent/tax-refactor" },
    intersections: [],
    ...overrides,
  };
}

describe("deterministic semantic conflict classification", () => {
  it("verifies only an origin-pass/merged-assertion regression with green existing suites", () => {
    const conflict = classifyCandidate(context());
    expect(conflict.status).toBe("verified_semantic_conflict");
    expect(conflict.actual).toBe(8500);
    expect(conflict.expected).toBe(8400);
  });

  it.each([
    ["textual conflict", { mergeWasTextuallyClean: false }],
    ["origin test failure", { generatedExecutions: [execution("branch-a", "failed_assertion"), execution("merged", "failed_assertion")] }],
    ["merged compile error", { generatedExecutions: [execution("branch-a", "passed"), execution("merged", "compile_error")] }],
    ["merged timeout", { generatedExecutions: [execution("branch-a", "passed"), execution("merged", "timed_out")] }],
    ["existing suite failure", { existingExecutions: [execution("branch-a", "passed"), execution("branch-b", "passed"), execution("merged", "failed_assertion")] }],
  ])("keeps %s potential", (_name, overrides) => {
    expect(classifyCandidate(context(overrides)).status).toBe("potential_interaction");
  });

  it("rejects a candidate not mapped to an explicit originating promise", () => {
    const value = context();
    value.candidate = { ...value.candidate, promiseIds: ["hallucinated"] };
    expect(classifyCandidate(value).reasonCodes).toContain("candidate_missing_explicit_origin_promise");
  });
});

