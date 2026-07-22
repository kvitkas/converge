import path from "node:path";
import {
  ConvergeError,
  type AnalysisRun,
  type AnalyzeProgress,
  type DoctorResult,
} from "@converge/core";
import { buildDashboardUrl } from "./browser.js";

export interface CliIo {
  stdout(message: string): void;
  stderr(message: string): void;
  setExitCode(code: number): void;
}

export const processIo: CliIo = {
  stdout: (message) => console.log(message),
  stderr: (message) => console.error(message),
  setExitCode: (code) => {
    process.exitCode = code;
  },
};

export function hasVerifiedSemanticConflict(
  conflicts: readonly { status: string }[],
): boolean {
  return conflicts.some(
    (conflict) => conflict.status === "verified_semantic_conflict",
  );
}

export function progressReporter(io: CliIo): (progress: AnalyzeProgress) => void {
  return (progress) => {
    if (progress.step !== "report_saved") {
      io.stdout(`✓ ${progress.message}`);
    }
  };
}

export function reportStatus(run: AnalysisRun): string {
  if (run.repair.status === "verified") return "verified_repair";
  return hasVerifiedSemanticConflict(run.conflicts)
    ? "verified_semantic_conflict"
    : "potential_interaction";
}

export function renderAnalysisResult(
  run: AnalysisRun,
  home: string,
  io: CliIo,
): void {
  io.stdout(`Report saved: ${path.join(home, "runs", run.id, "report.json")}`);
  io.stdout(`Dashboard: ${buildDashboardUrl(run.id)}`);
}

export function renderReport(run: AnalysisRun, io: CliIo): void {
  io.stdout(`Run: ${run.id}`);
  io.stdout(`Status: ${reportStatus(run)}`);
  io.stdout(`Repository: ${run.repositoryPath}`);
  io.stdout(`Branches: ${run.branchARef} + ${run.branchBRef}`);
  io.stdout(`AI provider: ${run.aiProvider}${run.model ? ` (${run.model})` : ""}`);
  io.stdout(`Created: ${run.createdAt}`);
  io.stdout(`Dashboard: ${buildDashboardUrl(run.id)}`);
}

export function renderDoctor(result: DoctorResult, io: CliIo): void {
  for (const check of result.checks) {
    const marker =
      check.status === "passed" ? "✓" : check.status === "warning" ? "!" : "✗";
    io.stdout(`${marker} ${check.name}: ${check.message}`);
  }
}

export function renderError(error: unknown, json: boolean, io: CliIo): void {
  const normalized =
    error instanceof ConvergeError
      ? error
      : new ConvergeError(
          "PROCESS_FAILURE",
          error instanceof Error ? error.message : "An unexpected Converge failure occurred.",
        );
  if (json) {
    io.stderr(
      JSON.stringify({
        error: {
          code: normalized.code,
          message: normalized.message,
          ...(normalized.details ? { details: normalized.details } : {}),
        },
      }),
    );
  } else {
    io.stderr(`Error [${normalized.code}]: ${normalized.message}`);
  }
  io.setExitCode(1);
}
