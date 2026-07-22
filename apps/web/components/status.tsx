import type { ReactNode } from "react";
import type { TestExecution } from "@/lib/report-types";
import { executionLabel } from "@/lib/format";

type Tone = "success" | "danger" | "warning" | "neutral" | "accent";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Status({
  execution,
  expectedFailure = false,
  label,
  tone
}: {
  execution?: TestExecution;
  expectedFailure?: boolean;
  label?: string;
  tone?: Tone;
}) {
  const text = label ?? executionLabel(execution, expectedFailure);
  const resolvedTone: Tone = tone ?? (!execution
    ? "neutral"
    : execution.status === "passed"
      ? "success"
      : expectedFailure && execution.status === "failed_assertion"
        ? "neutral"
        : execution.status === "failed_assertion"
          ? "danger"
          : "warning");
  return (
    <span className={`status status-${resolvedTone}`}>
      <span className="status-icon" aria-hidden="true">
        {resolvedTone === "success" ? "✓" : resolvedTone === "danger" ? "×" : resolvedTone === "warning" ? "!" : "–"}
      </span>
      <span>{text}</span>
    </span>
  );
}
