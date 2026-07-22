import { z } from "zod";

export const VerificationStatusSchema = z.enum([
  "not_run",
  "passed",
  "failed_assertion",
  "compile_error",
  "setup_error",
  "timed_out",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const ConflictStatusSchema = z.enum([
  "potential_interaction",
  "verified_semantic_conflict",
  "verified_repair",
]);
export type ConflictStatus = z.infer<typeof ConflictStatusSchema>;

export const SourceEvidenceSchema = z.object({
  ref: z.string().min(1),
  file: z.string().min(1),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  symbol: z.string().min(1).optional(),
  excerpt: z.string().optional(),
});
export type SourceEvidence = z.infer<typeof SourceEvidenceSchema>;

export const BehavioralPromiseSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(3),
  priority: z.enum(["required", "important", "informational"]),
  evidence: z.array(SourceEvidenceSchema),
});
export type BehavioralPromise = z.infer<typeof BehavioralPromiseSchema>;

export const AssumptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(3),
  evidence: z.array(SourceEvidenceSchema),
  confidence: z.number().min(0).max(1),
});
export type Assumption = z.infer<typeof AssumptionSchema>;

export const ChangedContractSchema = z.object({
  symbol: z.string().min(1),
  file: z.string().min(1),
  change: z.string().min(1),
  evidence: z.array(SourceEvidenceSchema),
});
export type ChangedContract = z.infer<typeof ChangedContractSchema>;

export const IntentManifestSchema = z.object({
  branch: z.string().min(1),
  taskTitle: z.string().min(1),
  goal: z.string().min(3),
  behavioralPromises: z.array(BehavioralPromiseSchema),
  assumptions: z.array(AssumptionSchema),
  changedContracts: z.array(ChangedContractSchema),
  importantSymbols: z.array(z.string().min(1)),
  nonGoals: z.array(z.string()),
  uncertainties: z.array(z.string()),
});
export type IntentManifest = z.infer<typeof IntentManifestSchema>;

export const CandidateTestSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  originatingBranch: z.enum(["branch-a", "branch-b"]),
  promiseIds: z.array(z.string().min(1)).min(1),
  framework: z.enum(["node-test", "vitest"]),
  relativePath: z.string().min(1),
  content: z.string().min(1).max(100_000),
  rationale: z.string().min(1),
  expectedBehavior: z.string().min(1),
});
export type CandidateTest = z.infer<typeof CandidateTestSchema>;

const JsonPrimitiveSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([JsonPrimitiveSchema, z.array(JsonValueSchema), z.record(z.string(), JsonValueSchema)]),
);

export const TestExecutionSchema = z.object({
  refKind: z.enum(["base", "branch-a", "branch-b", "merged", "repaired"]),
  status: VerificationStatusSchema,
  exitCode: z.number().int().nullable(),
  durationMs: z.number().nonnegative(),
  stdout: z.string(),
  stderr: z.string(),
  outputTruncated: z.boolean().default(false),
  assertionExpected: JsonValueSchema.optional(),
  assertionActual: JsonValueSchema.optional(),
});
export type TestExecution = z.infer<typeof TestExecutionSchema>;

export const BehavioralIntersectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  branchASymbols: z.array(z.string()),
  branchBSymbols: z.array(z.string()),
  commonCallers: z.array(z.string()),
  promiseIds: z.array(z.string()),
  assumptionIds: z.array(z.string()),
  explanation: z.string().min(1),
  evidence: z.array(SourceEvidenceSchema),
});
export type BehavioralIntersection = z.infer<typeof BehavioralIntersectionSchema>;

export const VerifiedConflictSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["potential_interaction", "verified_semantic_conflict"]),
  title: z.string().min(1),
  summary: z.string().min(1),
  originatingBranch: z.enum(["branch-a", "branch-b"]),
  promiseIds: z.array(z.string()),
  assumptionIds: z.array(z.string()),
  candidateTestId: z.string().min(1),
  minimalInput: z.record(z.string(), JsonValueSchema).optional(),
  expected: JsonValueSchema.optional(),
  actual: JsonValueSchema.optional(),
  evidence: z.array(SourceEvidenceSchema),
  reasonCodes: z.array(z.string()).default([]),
  inconclusive: z.boolean().default(false),
});
export type VerifiedConflict = z.infer<typeof VerifiedConflictSchema>;

export const RepairResultSchema = z.object({
  status: z.enum(["not_requested", "proposed", "verified", "failed"]),
  summary: z.string().optional(),
  patch: z.string().optional(),
  patchPath: z.string().optional(),
  changedFiles: z.array(z.string()).optional(),
  existingTests: TestExecutionSchema.optional(),
  regressionTest: TestExecutionSchema.optional(),
  codexSessionId: z.string().optional(),
  error: z.string().optional(),
});
export type RepairResult = z.infer<typeof RepairResultSchema>;

export const ResolvedCommitsSchema = z.object({
  base: z.string().regex(/^[0-9a-f]{40,64}$/i),
  branchA: z.string().regex(/^[0-9a-f]{40,64}$/i),
  branchB: z.string().regex(/^[0-9a-f]{40,64}$/i),
  merged: z.string().regex(/^[0-9a-f]{40,64}$/i).optional(),
  repaired: z.string().regex(/^[0-9a-f]{40,64}$/i).optional(),
});

export const AnalysisRunSchema = z.object({
  schemaVersion: z.number().int().positive(),
  id: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/),
  createdAt: z.iso.datetime(),
  repositoryPath: z.string().min(1),
  repositoryName: z.string().min(1),
  baseRef: z.string().min(1),
  branchARef: z.string().min(1),
  branchBRef: z.string().min(1),
  mergeBase: z.string().min(1),
  resolvedCommits: ResolvedCommitsSchema,
  mergeWasTextuallyClean: z.boolean(),
  aiProvider: z.enum(["codex", "fixture"]),
  model: z.string().optional(),
  intentManifests: z.object({ branchA: IntentManifestSchema, branchB: IntentManifestSchema }),
  changedFiles: z.object({ branchA: z.array(z.string()), branchB: z.array(z.string()) }),
  intersections: z.array(BehavioralIntersectionSchema),
  candidateTests: z.array(CandidateTestSchema),
  existingTestExecutions: z.array(TestExecutionSchema),
  generatedTestExecutions: z.record(z.string(), z.array(TestExecutionSchema)),
  conflicts: z.array(VerifiedConflictSchema),
  repair: RepairResultSchema,
  codexSessions: z.array(z.string()),
  timing: z.record(z.string(), z.number().nonnegative()),
  warnings: z.array(z.string()),
  ordinaryIntegrationFailure: z.boolean().default(false),
});
export type AnalysisRun = z.infer<typeof AnalysisRunSchema>;

export const RepositoryConfigSchema = z.object({
  existingTestCommand: z.array(z.string()).min(1).default(["node", "--test"]),
  generatedTestCommand: z
    .array(z.string())
    .min(1)
    .default(["node", "--test", "{{testPath}}"]),
  timeoutMs: z.number().int().min(100).max(30 * 60_000).default(30_000),
  sourceGlobs: z.array(z.string()).min(1).default(["src/**/*.js", "src/**/*.ts", "src/**/*.tsx"]),
  testGlobs: z.array(z.string()).default(["test/**/*.js", "test/**/*.ts"]),
});
export type RepositoryConfig = z.infer<typeof RepositoryConfigSchema>;

export const RunStateSchema = z.object({
  schemaVersion: z.literal(1),
  runId: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/),
  repositoryPath: z.string(),
  worktrees: z.array(
    z.object({
      kind: z.enum(["base", "branch-a", "branch-b", "merged", "repaired"]),
      path: z.string(),
      commit: z.string().regex(/^[0-9a-f]{40,64}$/i),
    }),
  ),
});
export type RunState = z.infer<typeof RunStateSchema>;
