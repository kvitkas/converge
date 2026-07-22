import type { TestExecution } from "@/lib/report-types";

export function formatMoney(value: unknown): string {
  return typeof value === "number"
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value / 100)
    : "—";
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC"
  }).format(new Date(value));
}

export function executionLabel(execution: TestExecution | undefined, expectedFailure = false): string {
  if (!execution) return "Not run";
  if (execution.status === "passed") return "Passed";
  if (expectedFailure && execution.status === "failed_assertion") return "Expected fail";
  const labels: Record<TestExecution["status"], string> = {
    not_run: "Not run",
    passed: "Passed",
    failed_assertion: "Assertion failed",
    compile_error: "Compile error",
    setup_error: "Setup error",
    timed_out: "Timed out"
  };
  return labels[execution.status];
}
