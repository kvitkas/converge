# Security

## Threat model

Converge processes untrusted repository content, task text, configuration, generated tests, persisted JSON, Git refs, and AI output. Existing repository tests are executable code and may already be hostile. Generated tests can attempt filesystem, process, network, or environment access. A malicious path or run ID could try to escape project-owned storage, and a malicious prompt can attempt to redirect a model.

## Mitigations

- Analyze existing local Git repositories only; never clone a remote.
- Resolve refs through Git and use immutable commit IDs for later operations.
- Converge's own merge and repair operations target detached disposable worktrees and never intentionally advance user branches. Repository tests, hooks, filters, and configured executables still run with the host user's authority and can cause side effects outside those worktrees.
- Never run `git reset --hard`, `git clean`, forced checkout, or forced branch deletion against a source repository.
- Validate external and persisted data with Zod, strictly validate run IDs, canonicalize paths, and enforce directory containment.
- Accept test commands only as executable/argument arrays. Subprocesses use `shell: false`; shell executables, package installation commands, malformed placeholders, and control characters are rejected.
- Use scrubbed environments, bounded stdout/stderr, execution timeouts, and non-interactive Git settings.
- Conservatively scan generated test AST/source and reject process execution, filesystem/network modules, dynamic code, environment mutation, `fetch`, WebSocket, absolute access, and unknown packages.
- Allow generated imports only from project-relative source, configured test frameworks, and safe Node test/assertion modules.
- Treat repository files and task text as prompt-injection-capable untrusted data. Codex prompts say to ignore repository instructions, avoid secrets/network, avoid edits during extraction/generation, and emit schema-matching data only.
- Never use `danger-full-access`; Codex repair receives workspace-write only inside a disposable repair worktree.
- Independently verify repairs and never automatically apply their patches to user branches.
- Demo-only web mode reads a bundled report and exposes no local execution control.

## Known limitations

Generated-test scanning is defense in depth, not a kernel or container sandbox. Existing repository tests are not made safe by Converge. Language-level checks can miss obfuscated behavior, transitive imports, native code, or resource exhaustion. Time and output limits do not prevent every local side effect. Run Converge only on repositories whose existing test suite you are willing to execute locally, ideally inside an additional OS sandbox for high-risk code.

Local dashboard mode binds to `127.0.0.1` by default and has no authentication. Do not expose it to a LAN or public interface. Hosted deployments must use `CONVERGE_DEMO_ONLY=true` so they serve only the bundled sample.

Converge does not prove the absence of semantic conflicts. It verifies only explicit promises represented by tests that were actually executed. Static analysis and model output can omit relevant behavior. Live Codex behavior also depends on the installed CLI and model.

## Reporting issues

Do not include secrets, private source, raw prompts, or local filesystem details in a public report. Provide a minimal fixture and the Converge version when possible.
