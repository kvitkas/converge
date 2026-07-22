# Converge contributor guidance

- Run `pnpm verify` before declaring work complete.
- Preserve the deterministic semantic-conflict classifier: AI may propose evidence and tests, but never sets verified status.
- Never weaken, skip, or rewrite expected values in generated regression tests to make a repair pass.
- Never install dependencies in analyzed repositories or execute configured commands through a shell.
- Never apply generated patches to user branches; repairs belong only in disposable worktrees.
- Keep TypeScript strict, validate persisted/external data with Zod, and retain the generated-test security checks.
- Do not invoke the live Codex provider in automated tests or CI.
