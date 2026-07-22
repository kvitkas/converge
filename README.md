# Converge

> Git merges code. Converge merges intent.

Converge is a local-first merge gate that turns parallel-agent intent into executable integration tests and verifies those tests across real Git revisions.

## 60-second deterministic quickstart

Requirements: Node.js 20+, pnpm, and Git.

```bash
pnpm install
pnpm demo:setup
pnpm demo:verify
pnpm demo:analyze:fixture
pnpm demo:repair:fixture
pnpm dev
```

Open `http://localhost:3000`. The fixture requires no model credentials or network access. It proves that both branches and their clean merge pass their existing tests, then demonstrates a generated coupon-before-tax regression with expected total `8400`, merged total `8500`, and an independently verified disposable repair.

## Why Converge

Two branches can edit different lines, merge cleanly, and pass all existing tests while violating a behavioral promise only visible when their changes interact. Converge combines branch task intent, diffs, changed symbols, dependencies, and generated tests. It distinguishes:

- **Potential interaction:** evidence suggests overlap, but execution has not demonstrated a regression.
- **Verified semantic conflict:** a promise test passes on its originating branch and fails by assertion on the clean merged revision while all existing suites remain green.
- **Verified repair:** a disposable repair passes both the original suite and the generated regression.

Converge only reports behaviors it executed. Passing generated tests never proves that no other semantic conflict exists.

## CLI

During development, replace `converge` below with `pnpm converge --`.

```bash
converge doctor

converge analyze \
  --repo ./path/to/repository \
  --base main \
  --branch-a agent/a \
  --branch-b agent/b \
  --intent-a ./intent-a.md \
  --intent-b ./intent-b.md \
  --ai fixture \
  --fail-on-conflict

converge demo --ai fixture --open
converge report <run-id>
converge report <run-id> --json
converge repair <run-id> --ai fixture
converge clean <run-id>
```

`analyze` accepts local repositories only. `.converge/config.json` supplies executable-plus-argument arrays for existing and generated tests; Converge never evaluates shell strings or installs repository dependencies.

## Live Codex mode

Install and authenticate the local Codex CLI, then run:

```bash
pnpm demo:analyze:codex
pnpm demo:repair:codex
```

The default is `gpt-5.6-sol`; override it with `CONVERGE_CODEX_MODEL`. Existing Codex CLI authentication is used—no OpenAI API key is required. Extraction and test generation use read-only mode; repair uses workspace-write only inside a disposable worktree. Automated tests never invoke Codex.

## Architecture

`packages/core` owns validated schemas, Git/worktree operations, static analysis, AI-provider boundaries, test execution, deterministic classification, repair verification, and run storage. `packages/cli` and `apps/web` are thin consumers of that shared library. Reports live under `CONVERGE_HOME` (default `~/.converge`) and are validated every time they are loaded. See [ARCHITECTURE.md](./ARCHITECTURE.md).

## Verification definition

A conflict is verified only when Git merged cleanly; branch A, branch B, and merged existing suites passed; the candidate maps to an explicit promise; it passes on its originating branch; and it fails on merge with a real assertion failure. Compile errors, setup failures, and timeouts remain potential or inconclusive interactions.

Run the complete project gate with:

```bash
pnpm verify
```

Individual commands are `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm build`, and `pnpm test:e2e`.

## Read-only deployment

Set `CONVERGE_DEMO_ONLY=true` before building or starting the web app. The dashboard serves a bundled, validated sample report and disables local execution. A hosted demo cannot inspect a visitor's local repository.

## Security and limitations

Analysis runs repository tests and generated code, so it is not an OS sandbox. Converge reduces risk with disposable worktrees, strict path and schema validation, shell-free bounded subprocesses, scrubbed environments, timeouts, and conservative generated-test scanning. Use it only on repositories you trust enough to test locally. It does not prove completeness, understand every language, install dependencies, clone remotes, or automatically apply patches. See [SECURITY.md](./SECURITY.md).

## Demo assets

Recording instructions and exact expected output are in [DEMO.md](./DEMO.md). Add screenshots after running `pnpm demo:record`; recommended captures are the landing page, behavioral matrix/counterexample, and verified repair diff.

## License

MIT
