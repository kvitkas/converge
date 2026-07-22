import { describe, expect, it } from "vitest";
import { runProcess, truncateOutput } from "./process.js";

describe("bounded process execution", () => {
  it("retains a bounded head and tail with a truncation marker", () => {
    const result = truncateOutput("a".repeat(1_000), 100);
    expect(Buffer.byteLength(result.value)).toBeLessThanOrEqual(100);
    expect(result.value).toContain("output truncated");
    expect(result.truncated).toBe(true);
  });

  it("classifies timeouts without throwing raw process errors", async () => {
    const result = await runProcess(process.execPath, ["-e", "setTimeout(() => {}, 1000)"], {
      cwd: process.cwd(),
      timeoutMs: 25,
    });
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).not.toBe(0);
  });
});

