# Codex usage

Built primarily with Codex using GPT-5.6 Sol.

`CODEX_BUILD_SESSION_ID=ADD_AFTER_RUNNING_/feedback`

The placeholder above is intentionally not a fabricated identifier. Replace it only with the real primary build session ID after running `/feedback`.

## Primary build prompt

Paste the full project brief used to build Converge here for submission. The prompt requested a production-quality local-first developer tool, deterministic real-Git fixture, live Codex provider boundary, strict security controls, CLI, dashboard, and end-to-end verification.

## Areas implemented with Codex

- Workspace and strict TypeScript contracts
- Git/worktree and subprocess safety layers
- Intent/static-analysis/provider pipeline
- Generated-test safety and deterministic classification
- Fixture generation, integration verification, and repair
- Commander CLI and Next.js dashboard
- Unit, real-Git integration, and Playwright coverage
- Architecture, security, demo, and submission documentation

Codex accelerated cross-layer implementation by keeping schemas, execution evidence, CLI output, UI claims, and tests aligned. Human review should focus on subprocess/path boundaries, Git lifecycle, generated-code limitations, and the exact deterministic classifier.

## Review and verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm test:e2e
pnpm demo:setup
pnpm demo:verify
pnpm demo:analyze:fixture
pnpm demo:repair:fixture
```

Live Codex execution is intentionally manual and excluded from CI.
