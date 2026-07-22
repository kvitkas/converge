import { describe, expect, it } from "vitest";
import { substituteTestPath, validateCommandArray } from "./config.js";

describe("command validation", () => {
  it("accepts executable and argument arrays", () => {
    expect(validateCommandArray(["node", "--test"], { allowTestPathPlaceholder: false })).toEqual([
      "node",
      "--test",
    ]);
  });

  it("substitutes only a complete documented placeholder", () => {
    expect(substituteTestPath(["node", "--test", "{{testPath}}"], "test/generated.test.js")).toEqual([
      "node",
      "--test",
      "test/generated.test.js",
    ]);
    expect(() => substituteTestPath(["node", "--test={{testPath}}"], "x")).toThrow(/complete/);
  });

  it("rejects shells and automatic installs", () => {
    expect(() => validateCommandArray(["bash", "-c", "node --test"], { allowTestPathPlaceholder: false })).toThrow(
      /Shell/,
    );
    expect(() => validateCommandArray(["pnpm", "install"], { allowTestPathPlaceholder: false })).toThrow(
      /never installs/,
    );
    expect(() => validateCommandArray(["pnpm", "--dir", ".", "install"], { allowTestPathPlaceholder: false })).toThrow(
      /never installs/,
    );
    expect(() => validateCommandArray(["corepack", "pnpm", "install"], { allowTestPathPlaceholder: false })).toThrow(
      /wrappers/,
    );
  });

  it("requires exactly one generated test placeholder", () => {
    expect(() => validateCommandArray(["node", "--test"], { allowTestPathPlaceholder: true })).toThrow(/exactly once/);
  });
});
