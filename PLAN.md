# Converge implementation plan

## Outcome

Deliver a strict TypeScript pnpm workspace whose CLI and Next.js dashboard share one validated core library. The deterministic checkout demo must perform real Git worktree operations, execute real existing and generated tests, deterministically classify the hidden semantic conflict, apply a repair only in a disposable worktree, and independently verify the repair. Live Codex support will be implemented but never invoked by automated development or CI commands.

## Build sequence

1. **Workspace and contracts**
   - Create the pnpm workspace, strict TypeScript, lint/test/build configuration, shared domain schemas, typed errors, safe process helpers, and validated JSON run storage.
2. **Git, commands, and fixture**
   - Implement local-repository/ref validation, detached disposable worktrees, clean merge creation, bounded shell-free command execution, and the runtime-generated checkout fixture.
   - Prove the fixture invariants with `demo:verify` before building analysis on top of it.
3. **Analysis and deterministic verification**
   - Collect changed files/symbols/import relationships with ts-morph, import branch intent safely, implement the fixture provider, validate and scan generated tests, execute the verification matrix, extract assertion values, and compute conflict status without model authority.
4. **Repair and live provider boundary**
   - Apply fixture and Codex repairs only inside disposable merged worktrees, capture patches, rerun the existing and regression suites, and persist only independently verified results.
   - Implement non-interactive Codex CLI JSONL/schema handling with scrubbed environment, constrained sandboxes, prompt-injection warnings, configurable `gpt-5.6-sol`, and actionable availability/authentication errors.
5. **CLI and dashboard**
   - Implement all requested CLI commands and progress/JSON output.
   - Build the responsive Next.js routes, validated local report loading, bundled read-only report, complete report visualization, safe patch download, and demo-only execution controls.
6. **Documentation and verification**
   - Add architecture, security, demo, Codex usage, Devpost, contributor guidance, environment example, and MIT license.
   - Add unit, real-Git integration, and Playwright coverage, then run lint, typecheck, tests, production build, deterministic setup/analyze/repair, report inspection, a focused security review, and a final clean verification pass.

## Safety invariants

- Never clone, install packages in, or mutate the source repository under analysis.
- Use executable/argument arrays with `shell: false`, scrubbed environments, bounded output, and timeouts.
- Validate every external input and persisted artifact with Zod; canonicalize paths and strictly validate run IDs.
- Execute generated code only in disposable worktrees after a conservative static safety scan.
- Never let AI output set verification status; only the observed execution matrix may verify a conflict or repair.
- Never apply a repair to a user branch, weaken a generated regression, or claim untested absence of conflicts.

## Acceptance evidence

- `pnpm lint`, `pnpm typecheck`, unit tests, integration tests, Playwright tests, and `pnpm build` pass.
- `pnpm demo:setup` creates the expected real branches.
- `pnpm demo:verify` proves clean merge + green existing suites + merged total `8500`.
- `pnpm demo:analyze:fixture` persists a validated report with expected `8400`, actual `8500`, and `verified_semantic_conflict`.
- `pnpm demo:repair:fixture` creates a downloadable patch and records both suites passing as `verified_repair` without modifying source branches.
- Live Codex mode is implemented and documented, but is not executed during automated verification.

## Stop condition

Stop only when the deterministic end-to-end demo and final verification suite are green, the resulting report has been inspected, and any remaining limitation is documented rather than hidden.
