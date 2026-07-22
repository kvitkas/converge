# Architecture

## Module diagram

```text
packages/cli ───────┐
                    ├──> packages/core ──> Git + local test processes
apps/web (server) ──┘          │
                               ├──> CONVERGE_HOME/runs/<id>/report.json
                               └──> FixtureAiProvider | CodexCliProvider
```

The CLI and dashboard contain presentation logic only. `@converge/core` is the source of truth for schemas, execution, classification, and persistence.

## Analysis pipeline

1. Canonicalize a local repository and validate all refs and intent paths.
2. Resolve immutable commits and a merge base with Git.
3. Create detached base, branch A, branch B, and merged worktrees below project-owned run storage.
4. Merge branch B into branch A without moving a user ref and record textual cleanliness.
5. Run branch A, branch B, and merged existing suites before injecting tests.
6. Extract manifests from task text, collect bounded diffs and ts-morph symbol/import relationships, and construct behavioral intersections.
7. Ask the selected provider for a small set of candidate tests, validate their schemas, and reject unsafe source.
8. Inject each candidate only into disposable worktrees and execute the base/A/B/merged matrix.
9. Compute conflict status with a pure deterministic predicate and persist a schema-validated report.

Static analysis selects context and explains overlap. It cannot verify a conflict. AI proposes structured evidence and tests, but cannot set verification status.

## Worktree lifecycle

Converge directs its own writes to detached worktrees, and the merged revision is created there without advancing a user ref. No reset, clean, forced checkout, branch deletion, or remote clone is used. Repository tests and Git-configured helpers remain trusted local code with host authority, so high-risk repositories need an additional OS sandbox. Run artifacts remain available for reporting and repair; `converge clean <run-id>` removes only exact worktree paths bound to that validated run.

## AI-provider boundary

`AiProvider` exposes intent extraction, candidate generation, and repair proposal/application. `FixtureAiProvider` returns validated canned decisions but still uses real Git and real test execution. `CodexCliProvider` runs non-interactively with schema-constrained final output, scrubbed environment, no web access, read-only extraction/generation, and workspace-write only for repair. Repository content is explicitly treated as prompt-injection-capable untrusted data.

## Deterministic verification

The classifier requires a clean textual merge, green existing suites on A/B/merge, a candidate linked to an explicit promise, a pass on the promise-originating branch, and a merged `failed_assertion`. Missing features on base or the opposite branch are allowed. Compile/setup/timeout failures never verify a semantic conflict. A merged existing-suite failure is an ordinary integration failure.

## Report storage

`CONVERGE_HOME` defaults to `~/.converge`. Each run has a strict identifier and a validated `report.json`, candidate artifacts, bounded logs, and an optional repair patch. Writes are atomic. Reads validate the schema; browser routes accept IDs rather than paths and enforce containment.

## Repair verification

A repair starts from the stored merged commit in a new disposable worktree. The exact generated regression is protected against deletion or weakening. After the provider edits code, Converge captures the patch and independently runs the existing suite without the injected regression, then the regression itself. Only two passes produce `verified_repair`. The patch is downloadable but never applied to a user branch.
