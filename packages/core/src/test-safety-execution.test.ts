import { mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CandidateTest } from "./schemas.js";
import { resolveSafeCandidatePath, scanGeneratedTest } from "./test-safety.js";
import { classifyTestProcess, extractAssertionValues } from "./test-execution.js";

function candidate(content: string): CandidateTest {
  return {
    id: "candidate",
    title: "candidate test",
    originatingBranch: "branch-a",
    promiseIds: ["promise"],
    framework: "node-test",
    relativePath: "test/converge.test.js",
    content,
    rationale: "Exercise public behavior",
    expectedBehavior: "Returns the promised value",
  };
}

describe("generated test safety", () => {
  it("accepts project imports and safe Node test modules", () => {
    expect(
      scanGeneratedTest(
        candidate('import test from "node:test"; import assert from "node:assert/strict"; import { x } from "../src/x.js"; test("x", () => assert.equal(x(), 1));'),
      ),
    ).toEqual([]);
  });

  it.each([
    ['import fs from "node:fs";', "forbidden module"],
    ['import { exec } from "child_process";', "forbidden module"],
    ['eval("1")', "eval"],
    ['new Function("return 1")', "new Function"],
    ['process.env.SECRET = "x"', "process.env"],
    ['console.log(process.env.SECRET)', "process.env"],
    ['await import("../src/x.js")', "dynamic import"],
    ['fetch("https://example.com")', "fetch"],
    ['setTimeout(() => {}, 1)', "setTimeout"],
    ['Math.random()', "Math.random"],
    ['globalThis.fetch("https://example.com")', "globalThis"],
    ['process["exit"](1)', "process"],
    ['process.getBuiltinModule("node:fs")', "process"],
    ['import value from "../../../../../../tmp/payload.mjs"', "escapes"],
  ])("rejects %s", (source, message) => {
    expect(scanGeneratedTest(candidate(source)).join(" ")).toContain(message);
  });

  it("rejects generated paths that cross a repository symlink", async () => {
    const root = await mkdtemp(join(tmpdir(), "converge-safe-path-"));
    const outside = await mkdtemp(join(tmpdir(), "converge-safe-outside-"));
    try {
      await mkdir(join(root, "test"));
      await symlink(outside, join(root, "test", "linked"));
      await expect(resolveSafeCandidatePath(root, "test/linked/generated.test.js")).rejects.toMatchObject({
        code: "UNSAFE_GENERATED_TEST",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(outside, { recursive: true, force: true });
    }
  });
});

describe("test result parsing", () => {
  it("extracts labeled Node assertion values", () => {
    expect(extractAssertionValues("actual: 8500,\nexpected: 8400,\noperator: strictEqual")).toEqual({
      actual: 8500,
      expected: 8400,
    });
  });

  it("extracts Node inequality values in actual/expected order", () => {
    expect(extractAssertionValues("  8500 !== 8400\n")).toEqual({ actual: 8500, expected: 8400 });
  });

  it("does not classify compile/setup/timeout as assertions", () => {
    const base = {
      command: "node",
      args: [],
      exitCode: 1,
      stdout: "",
      durationMs: 1,
      failedToStart: false,
      outputTruncated: false,
    };
    expect(classifyTestProcess({ ...base, stderr: "SyntaxError: nope", timedOut: false })).toBe("compile_error");
    expect(classifyTestProcess({ ...base, stderr: "boom", timedOut: false })).toBe("setup_error");
    expect(classifyTestProcess({ ...base, stderr: "AssertionError", timedOut: true })).toBe("timed_out");
  });
});
