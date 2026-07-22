import { describe, expect, it } from "vitest";
import { buildDashboardUrl } from "./browser.js";
import { hasVerifiedSemanticConflict, reportStatus } from "./output.js";
import { parseAiChoice } from "./program.js";

describe("CLI helpers", () => {
  it("accepts only explicit fixture and Codex providers", () => {
    expect(parseAiChoice("fixture")).toBe("fixture");
    expect(parseAiChoice("codex")).toBe("codex");
    expect(() => parseAiChoice("auto")).toThrow("Unsupported AI provider");
  });

  it("constructs a normalized dashboard report URL", () => {
    expect(buildDashboardUrl("run_abc1234", "http://localhost:3000/base?q=1"))
      .toBe("http://localhost:3000/runs/run_abc1234");
    expect(() => buildDashboardUrl("run_abc1234", "file:///tmp/report"))
      .toThrow("must use http or https");
  });

  it("detects verified conflicts without treating potential interactions as verified", () => {
    expect(
      hasVerifiedSemanticConflict([{ status: "potential_interaction" }]),
    ).toBe(false);
    expect(
      hasVerifiedSemanticConflict([{ status: "verified_semantic_conflict" }]),
    ).toBe(true);
  });

  it("gives verified repairs precedence in report status", () => {
    const status = reportStatus({
      repair: { status: "verified" },
      conflicts: [{ status: "verified_semantic_conflict" }],
    } as Parameters<typeof reportStatus>[0]);
    expect(status).toBe("verified_repair");
  });
});
