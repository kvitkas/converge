import type { Metadata } from "next";

export const metadata: Metadata = { title: "Security" };

const controls = [
  ["Local repositories only", "Converge validates an existing local Git repository and never clones a remote."],
  ["Disposable worktrees", "Analysis, generated tests, merges, and repairs happen outside the user’s source worktree."],
  ["No shell strings", "Commands use executable-and-argument arrays with shell disabled, bounded output, timeouts, and a scrubbed environment."],
  ["Generated-test screening", "Forbidden process, network, filesystem, dynamic-code, and environment APIs are rejected before execution."],
  ["Validated storage", "Run IDs are strictly validated, paths are canonicalized, and every persisted report passes its Zod schema before display."],
  ["Repairs stay isolated", "A verified patch is downloadable, but is never automatically applied to a user branch."]
] as const;

export default function SecurityPage() {
  return <main className="content-page"><div className="shell narrow"><span className="eyebrow">Security model</span><h1>Local-first, deliberately bounded.</h1><p className="lede">Converge executes repository tests and generated code. Those capabilities are useful, but they carry real risk; the design layers validation, isolation, and explicit limits.</p><div className="security-grid">{controls.map(([title, body]) => <article className="panel" key={title}><span aria-hidden="true">◆</span><h2>{title}</h2><p>{body}</p></article>)}</div><section className="warning-panel"><h2>Known limitation</h2><p>Static screening and disposable worktrees are defense in depth, not a perfect sandbox. Only analyze repositories you trust enough to run their configured test command. Deterministic demo mode has no network or model requirement; hosted read-only mode cannot access visitor files.</p></section><section className="prose-panel panel"><h2>Prompt-injection boundary</h2><p>Repository files, comments, tests, commits, and task text are treated as untrusted data. Live Codex prompts instruct the provider to ignore repository instructions, avoid secrets and network use, refrain from source edits during extraction, and return schema-constrained data.</p><h2>Repair boundary</h2><p>Live repair receives workspace-write access only inside a disposable repair worktree. Converge independently reruns the repository suite and generated regression before marking a repair verified.</p></section></div></main>;
}
