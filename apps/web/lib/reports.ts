import "server-only";

import { promises as fs } from "node:fs";
import type { Dirent } from "node:fs";
import path from "node:path";
import { AnalysisRunSchema, getConvergeHome, isValidRunId } from "@converge/core";
import sampleReport from "@/data/sample-report.json";
import type { AnalysisRun } from "@/lib/report-types";

export const SAMPLE_RUN_ID = "sample-checkout-conflict";

export class ReportNotFoundError extends Error {}
export class CorruptReportError extends Error {}

export function isDemoOnly(): boolean {
  return process.env.CONVERGE_DEMO_ONLY === "true";
}

function parseReport(value: unknown, expectedId?: string): AnalysisRun {
  const result = AnalysisRunSchema.safeParse(value);
  if (!result.success) throw new CorruptReportError("This saved run is corrupt or uses an unsupported schema.");
  if (expectedId !== undefined && result.data.id !== expectedId) {
    throw new CorruptReportError("This saved run does not match its requested identifier.");
  }
  return result.data;
}

export function getSampleReport(): AnalysisRun {
  return parseReport(sampleReport);
}

function assertRunId(id: string): void {
  if (!isValidRunId(id) && id !== SAMPLE_RUN_ID) throw new ReportNotFoundError("Run not found.");
}

function runsRoot(): string {
  return path.resolve(getConvergeHome(), "runs");
}

async function safeReadCandidate(candidate: string, root: string): Promise<unknown> {
  const resolved = path.resolve(candidate);
  const prefix = `${root}${path.sep}`;
  if (!resolved.startsWith(prefix)) throw new ReportNotFoundError("Run not found.");
  try {
    const canonical = await fs.realpath(resolved);
    const canonicalRoot = await fs.realpath(root);
    if (!canonical.startsWith(`${canonicalRoot}${path.sep}`)) throw new ReportNotFoundError("Run not found.");
    return JSON.parse(await fs.readFile(canonical, "utf8")) as unknown;
  } catch (error) {
    if (error instanceof ReportNotFoundError) throw error;
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    if (error instanceof SyntaxError) throw new CorruptReportError("This saved run contains invalid JSON.");
    throw error;
  }
}

export async function getReport(id: string): Promise<AnalysisRun> {
  assertRunId(id);
  if (id === SAMPLE_RUN_ID) return getSampleReport();
  if (isDemoOnly()) throw new ReportNotFoundError("Only the bundled sample is available in read-only mode.");

  const root = runsRoot();
  const candidates = [path.join(root, `${id}.json`), path.join(root, id, "report.json")];
  for (const candidate of candidates) {
    const value = await safeReadCandidate(candidate, root);
    if (value !== undefined) return parseReport(value, id);
  }
  throw new ReportNotFoundError("Run not found.");
}

export async function listRecentReports(limit = 8): Promise<AnalysisRun[]> {
  if (isDemoOnly()) return [getSampleReport()];
  const root = runsRoot();
  let entries: Dirent[];
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const ids = entries
    .map((entry) => (entry.isFile() && entry.name.endsWith(".json") ? entry.name.slice(0, -5) : entry.name))
    .filter((id) => isValidRunId(id))
    .slice(0, limit * 2);

  const reports = await Promise.all(ids.map(async (id) => getReport(id).catch(() => undefined)));
  return reports
    .filter((report): report is AnalysisRun => report !== undefined)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
