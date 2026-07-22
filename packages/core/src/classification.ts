import type {
  BehavioralIntersection,
  CandidateTest,
  IntentManifest,
  TestExecution,
  VerifiedConflict,
} from "./schemas.js";

export interface ClassificationContext {
  mergeWasTextuallyClean: boolean;
  existingExecutions: TestExecution[];
  candidate: CandidateTest;
  generatedExecutions: TestExecution[];
  branchAManifest: IntentManifest;
  branchBManifest: IntentManifest;
  intersections: BehavioralIntersection[];
}

function existingPassed(executions: readonly TestExecution[], refKind: TestExecution["refKind"]): boolean {
  return executions.some((execution) => execution.refKind === refKind && execution.status === "passed");
}

export function classifyCandidate(context: ClassificationContext): VerifiedConflict {
  const reasons: string[] = [];
  const manifest = context.candidate.originatingBranch === "branch-a" ? context.branchAManifest : context.branchBManifest;
  const manifestPromiseIds = new Set(manifest.behavioralPromises.map((promise) => promise.id));
  const promisesAreExplicit =
    context.candidate.promiseIds.length > 0 && context.candidate.promiseIds.every((id) => manifestPromiseIds.has(id));
  const originKind = context.candidate.originatingBranch;
  const originExecution = context.generatedExecutions.find((execution) => execution.refKind === originKind);
  const mergedExecution = context.generatedExecutions.find((execution) => execution.refKind === "merged");

  if (!context.mergeWasTextuallyClean) reasons.push("textual_merge_conflict");
  for (const ref of ["branch-a", "branch-b", "merged"] as const) {
    if (!existingPassed(context.existingExecutions, ref)) reasons.push(`${ref}_existing_suite_not_passed`);
  }
  if (!promisesAreExplicit) reasons.push("candidate_missing_explicit_origin_promise");
  if (originExecution?.status !== "passed") reasons.push("originating_branch_candidate_not_passed");
  if (mergedExecution?.status !== "failed_assertion") {
    reasons.push(`merged_candidate_${mergedExecution?.status ?? "not_run"}`);
  }
  const verified = reasons.length === 0;
  const intersection = context.intersections.find((item) =>
    item.promiseIds.some((id) => context.candidate.promiseIds.includes(id)),
  );
  const expected = mergedExecution?.assertionExpected;
  const actual = mergedExecution?.assertionActual;
  return {
    id: `conflict-${context.candidate.id}`,
    status: verified ? "verified_semantic_conflict" : "potential_interaction",
    title: context.candidate.title,
    summary: verified
      ? "An explicit branch promise passes on its originating branch and fails by assertion after a clean merge."
      : "Static or intent evidence indicates an interaction, but the deterministic verification requirements were not all met.",
    originatingBranch: context.candidate.originatingBranch,
    promiseIds: [...context.candidate.promiseIds],
    assumptionIds: intersection?.assumptionIds ?? [],
    candidateTestId: context.candidate.id,
    ...(expected !== undefined ? { expected } : {}),
    ...(actual !== undefined ? { actual } : {}),
    evidence: intersection?.evidence ?? [],
    reasonCodes: reasons,
    inconclusive: !verified && Boolean(mergedExecution && mergedExecution.status !== "failed_assertion"),
  };
}
