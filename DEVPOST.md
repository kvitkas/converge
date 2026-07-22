# Devpost submission

**Category:** Developer tools

## Project description

Converge is an intent-aware merge gate for parallel coding agents: “Git merges code. Converge merges intent.” It turns branch task intent and code relationships into targeted integration tests, executes them across real revisions, and reports only what execution proves.

## Problem

Parallel agents routinely produce branches that are individually green and textually compatible but behaviorally inconsistent. Git understands lines, and existing tests often omit the cross-branch promise that was never needed on either branch alone.

## Solution and novelty

Converge extracts explicit behavioral promises and implementation assumptions, relates changed symbols through static analysis, and generates a small number of public-behavior tests. Unlike an AI review summary, verification is deterministic: the promise test must pass on its originating branch and fail by assertion after a clean merge while all existing suites remain green.

## How it works

The local CLI resolves immutable Git revisions, creates disposable worktrees, validates the clean merge and existing suites, gathers intent/diff/symbol evidence, obtains schema-validated candidate tests, rejects dangerous generated source, runs a base/A/B/merged matrix, and persists a validated report. Optional repair occurs only in a disposable worktree and is independently checked against both suites.

## Technical implementation

Node.js, strict TypeScript, pnpm workspaces, Zod, execa with shell disabled, ts-morph, Vitest, Commander, Next.js App Router, React, Tailwind, Shiki, and Playwright. Data is local validated JSON under `CONVERGE_HOME`; there is no cloud database, authentication layer, remote cloning, or hosted code execution.

## How Codex was used

The project was built primarily with Codex using GPT-5.6 Sol across architecture, implementation, tests, security review, and documentation. The product also implements a constrained local Codex CLI provider for manifest extraction, test generation, and disposable repair. The deterministic fixture and CI never require a model login.

## Potential impact

Converge adds an executable integration layer to agentic development. It can help teams merge more parallel work without replacing Git, existing tests, or human review, and it produces durable regression tests and evidence rather than opaque scores.

## Limitations

It verifies only generated behaviors that were executed; it cannot prove conflict absence. Static analysis is strongest for JavaScript/TypeScript. Existing tests and generated code still execute locally, so the safety scanner is defense in depth rather than an OS sandbox. Repairs are patches for review, never automatically applied.

## Testing instructions

```bash
pnpm install
pnpm verify
pnpm demo:setup
pnpm demo:verify
pnpm demo:analyze:fixture
pnpm demo:repair:fixture
pnpm dev
```

## Judging criteria

- **Impact:** addresses a concrete failure mode in parallel agent workflows.
- **Technical quality:** real Git revisions, real test execution, pure classification, strict validation, and reproducible repair proof.
- **Use of Codex:** both the build workflow and an intentionally constrained product integration.
- **Design:** dense, traceable local dashboard with intent, matrix, counterexample, evidence, and patch.
- **Completeness:** deterministic offline demo, CLI, dashboard, tests, documentation, and manual live-provider path.
