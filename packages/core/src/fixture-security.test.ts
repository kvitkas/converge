import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { setupDemoRepository } from "./fixture.js";

describe("demo fixture deletion boundary", () => {
  it("rejects custom targets outside the system temporary directory", async () => {
    const parent = await mkdtemp(join(process.cwd(), ".converge-fixture-security-"));
    try {
      await expect(setupDemoRepository({ targetPath: join(parent, "checkout-conflict") })).rejects.toMatchObject({
        code: "INVALID_PATH",
      });
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("rejects a symbolic-link parent before recreating a custom target", async () => {
    const root = await mkdtemp(join(tmpdir(), "converge-fixture-link-"));
    const external = await mkdtemp(join(tmpdir(), "converge-fixture-external-"));
    const linkedParent = join(root, "linked-parent");
    try {
      await symlink(external, linkedParent);
      await expect(
        setupDemoRepository({ targetPath: join(linkedParent, "checkout-conflict") }),
      ).rejects.toMatchObject({ code: "INVALID_PATH" });
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(external, { recursive: true, force: true });
    }
  });
});
