# Demo guide

## Fixture

The generated repository has two green branches. `agent/coupons` promises that SAVE20 is applied before tax. `agent/tax-refactor` promises unchanged totals while refactoring tax behind a pricing context, but assumes gross and taxable subtotals are interchangeable. The branches merge cleanly and the existing merged suite passes, yet `$100 - 20% + 5% tax` produces `$85` instead of `$84`.

## Pre-recording checklist

```bash
pnpm install
pnpm verify
pnpm demo:reset
pnpm demo:setup
pnpm demo:verify
pnpm demo:analyze:fixture
pnpm demo:repair:fixture
pnpm demo:record
```

Confirm the dashboard shows a verified semantic conflict, expected 8400/actual 8500, and a verified repair patch touching the tax basis only.

## Three-minute storyboard

1. **0:00–0:30 — Problem.** Show both branches green and the headline: “Both branches are green. The merge is still wrong.”
2. **0:30–1:05 — Intent.** Show coupon-before-tax and preserve-total promises converging on `calculateCheckout`.
3. **1:05–1:45 — Execution.** Run deterministic analysis; explain the base/A/B/merged matrix and why only an originating-branch pass plus merged assertion failure verifies a conflict.
4. **1:45–2:20 — Counterexample.** Highlight `$84.00` expected versus `$85.00` actual and the generated regression source.
5. **2:20–2:50 — Repair.** Run fixture repair; show both the existing suite and regression passing and download the patch.
6. **2:50–3:00 — Boundary.** State that Converge tested this behavior, not every possible semantic interaction.

## Expected terminal milestones

`demo:verify` reports branch A tests passed, branch B tests passed, a textually clean merge, merged existing tests passed, and merged total `8500`. `demo:analyze:fixture` prints a run ID and `verified_semantic_conflict`. `demo:repair:fixture` reports `verified_repair` and a patch path.

## Deterministic fallback

Use `pnpm demo:analyze:fixture` and `pnpm demo:repair:fixture`. These modes require no model, login, or network and still perform all Git/test/classification/repair verification work for real.

## Live Codex workflow

After installing and authenticating Codex:

```bash
pnpm demo:analyze:codex
pnpm demo:repair:codex
```

If unavailable or unauthenticated, the CLI exits with an actionable error. It never silently substitutes fixture output for a requested live run.

## Cleanup

```bash
pnpm demo:reset
# or remove one validated run:
pnpm converge -- clean <run-id>
```

Reset removes only Converge-owned demo and repository-local run artifacts.
