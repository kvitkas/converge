import type { AnalysisRun } from "@converge/core";

export type { AnalysisRun };
export type TestExecution = AnalysisRun["existingTestExecutions"][number];
export type IntentManifest = AnalysisRun["intentManifests"]["branchA"];
export type SourceEvidence = IntentManifest["behavioralPromises"][number]["evidence"][number];
