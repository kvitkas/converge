import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getConvergeHome } from "./paths.js";
import { runProcess } from "./process.js";

export interface DoctorCheck {
  name: "node" | "git" | "storage" | "codex";
  status: "passed" | "warning" | "failed";
  message: string;
}

export interface DoctorResult {
  ok: boolean;
  checks: DoctorCheck[];
}

export async function doctor(home = getConvergeHome()): Promise<DoctorResult> {
  const checks: DoctorCheck[] = [];
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  checks.push({
    name: "node",
    status: nodeMajor >= 20 ? "passed" : "failed",
    message: `Node ${process.versions.node}${nodeMajor >= 20 ? "" : " (Node 20 or newer is required)"}`,
  });
  const git = await runProcess("git", ["--version"], { cwd: process.cwd(), timeoutMs: 5_000 });
  checks.push({
    name: "git",
    status: git.exitCode === 0 ? "passed" : "failed",
    message: git.exitCode === 0 ? git.stdout.trim() : "Git is unavailable.",
  });
  try {
    await mkdir(home, { recursive: true, mode: 0o700 });
    const probe = join(home, `.doctor-${String(process.pid)}`);
    await writeFile(probe, "ok", { mode: 0o600 });
    await rm(probe);
    checks.push({ name: "storage", status: "passed", message: `Writable Converge home: ${home}` });
  } catch {
    checks.push({ name: "storage", status: "failed", message: `Converge home is not writable: ${home}` });
  }
  const codex = await runProcess("codex", ["--version"], { cwd: process.cwd(), timeoutMs: 5_000, preserveHome: true });
  checks.push({
    name: "codex",
    status: codex.exitCode === 0 ? "passed" : "warning",
    message: codex.exitCode === 0 ? codex.stdout.trim() : "Codex CLI unavailable; deterministic fixture mode still works.",
  });
  return { ok: checks.every((check) => check.status !== "failed"), checks };
}
