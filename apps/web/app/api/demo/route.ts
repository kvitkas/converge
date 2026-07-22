import { NextResponse } from "next/server";
import { AnalysisRunSchema, analyzeRepository } from "@converge/core";
import * as ConvergeCore from "@converge/core";
import { isDemoOnly } from "@/lib/reports";

interface DemoSetup {
  repositoryPath: string;
  intentAPath: string;
  intentBPath: string;
}

interface AnalyzeOptions {
  repositoryPath: string;
  baseRef: string;
  branchARef: string;
  branchBRef: string;
  intentAPath: string;
  intentBPath: string;
  ai: "fixture";
}

interface DemoCore {
  setupDemoRepository: () => Promise<DemoSetup>;
}

let demoInFlight = false;

export async function POST(request: Request) {
  if (isDemoOnly() || process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Local demo execution is disabled in this deployment." }, { status: 403 });
  }
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if ((origin !== null && origin !== new URL(request.url).origin) || fetchSite === "cross-site") {
    return NextResponse.json({ error: "Cross-origin demo execution is not allowed." }, { status: 403 });
  }
  if (demoInFlight) {
    return NextResponse.json({ error: "The bundled demo is already running." }, { status: 409 });
  }

  demoInFlight = true;
  try {
    const { setupDemoRepository } = ConvergeCore as unknown as DemoCore;
    if (typeof setupDemoRepository !== "function") throw new Error("The bundled demo setup helper is unavailable.");
    const setup = await setupDemoRepository();
    const options: AnalyzeOptions = {
      repositoryPath: setup.repositoryPath,
      baseRef: "main",
      branchARef: "agent/coupons",
      branchBRef: "agent/tax-refactor",
      intentAPath: setup.intentAPath,
      intentBPath: setup.intentBPath,
      ai: "fixture"
    };
    const rawRun = await (analyzeRepository as unknown as (value: AnalyzeOptions) => Promise<unknown>)(options);
    const run = AnalysisRunSchema.parse(rawRun);
    return NextResponse.json({ runId: run.id });
  } catch {
    return NextResponse.json({ error: "The deterministic demo could not be completed. Check the local terminal for details." }, { status: 500 });
  } finally {
    demoInFlight = false;
  }
}
