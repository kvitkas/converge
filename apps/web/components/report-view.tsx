import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { Badge, Status } from "@/components/status";
import { ArrowIcon } from "@/components/icons";
import { formatDate, formatMoney } from "@/lib/format";
import type { AnalysisRun, IntentManifest, SourceEvidence, TestExecution } from "@/lib/report-types";

function executionFor(executions: TestExecution[], refKind: TestExecution["refKind"]): TestExecution | undefined {
  return executions.find((execution) => execution.refKind === refKind);
}

function formatJsonValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  if (value === null || value === undefined) return "—";
  return JSON.stringify(value);
}

function IntentCard({ label, manifest }: { label: string; manifest: IntentManifest }) {
  return (
    <article className="panel intent-card">
      <div className="eyebrow-row">
        <span className="eyebrow">{label}</span>
        <code>{manifest.branch}</code>
      </div>
      <h3>{manifest.taskTitle}</h3>
      <p className="muted">{manifest.goal}</p>
      <div className="intent-section">
        <h4>Behavioral promises</h4>
        <ul className="promise-list">
          {manifest.behavioralPromises.map((promise) => (
            <li key={promise.id}>
              <span className={`priority-dot priority-${promise.priority}`} aria-hidden="true" />
              <span>{promise.text}</span>
            </li>
          ))}
        </ul>
      </div>
      {manifest.assumptions.length > 0 ? (
        <div className="intent-section">
          <h4>Implementation assumptions</h4>
          <ul className="assumption-list">
            {manifest.assumptions.map((assumption) => <li key={assumption.id}>{assumption.text}</li>)}
          </ul>
        </div>
      ) : null}
      <div className="symbol-row">
        {manifest.importantSymbols.map((symbol) => <code key={symbol}>{symbol}</code>)}
      </div>
    </article>
  );
}

function IntersectionDiagram({ report }: { report: AnalysisRun }) {
  const intersection = report.intersections.at(0);
  const promise = report.intentManifests.branchA.behavioralPromises.find((item) =>
    intersection?.promiseIds.includes(item.id)
  );
  const assumption = report.intentManifests.branchB.assumptions.find((item) =>
    intersection?.assumptionIds.includes(item.id)
  );
  if (!intersection) return null;
  return (
    <section className="section-block" aria-labelledby="intersection-title">
      <div className="section-heading">
        <div><span className="eyebrow">Behavioral intersection</span><h2 id="intersection-title">Where the intents converge</h2></div>
        <Badge tone="warning">Potential interaction</Badge>
      </div>
      <div className="intersection-panel panel" role="img" aria-label="Agent A discount-before-tax promise and Agent B subtotal equivalence assumption converge at calculateCheckout and taxableSubtotalCents">
        <div className="intersection-node node-a">
          <span>Agent A promise</span>
          <strong>{promise?.text ?? "Discount before tax"}</strong>
        </div>
        <div className="connector" aria-hidden="true"><span>→</span></div>
        <div className="intersection-node node-center">
          <span>Shared contract boundary</span>
          <strong>calculateCheckout</strong>
          <code>taxableSubtotalCents</code>
        </div>
        <div className="connector connector-reverse" aria-hidden="true"><span>←</span></div>
        <div className="intersection-node node-b">
          <span>Agent B assumption</span>
          <strong>{assumption?.text ?? "Gross and taxable subtotal are interchangeable"}</strong>
        </div>
      </div>
      <p className="diagram-explanation">{intersection.explanation}</p>
    </section>
  );
}

function MatrixCell({ execution, expectedFailure = false }: { execution?: TestExecution; expectedFailure?: boolean }) {
  return (
    <td>
      <Status execution={execution} expectedFailure={expectedFailure} />
      {execution?.status === "failed_assertion" && !expectedFailure ? (
        <small>{execution.assertionExpected !== undefined && execution.assertionActual !== undefined ? `Expected ${formatJsonValue(execution.assertionExpected)}, got ${formatJsonValue(execution.assertionActual)}` : "Assertion output captured"}</small>
      ) : null}
    </td>
  );
}

function BehaviorMatrix({ report }: { report: AnalysisRun }) {
  const candidate = report.candidateTests.at(0);
  const generated = candidate
    ? report.generatedTestExecutions[candidate.id] ?? []
    : [];
  const repairedExisting = report.repair.existingTests;
  return (
    <section className="section-block" aria-labelledby="matrix-title">
      <div className="section-heading">
        <div><span className="eyebrow">Execution evidence</span><h2 id="matrix-title">Behavioral verification matrix</h2></div>
        <span className="section-aside">Observed results, not model judgment</span>
      </div>
      <div className="table-scroll panel">
        <table className="matrix-table">
          <thead><tr><th scope="col">Test</th><th scope="col">Base</th><th scope="col">Branch A</th><th scope="col">Branch B</th><th scope="col">Merged</th><th scope="col">Repaired</th></tr></thead>
          <tbody>
            <tr>
              <th scope="row"><strong>Existing suite</strong><span>Repository-defined checks</span></th>
              <MatrixCell execution={executionFor(report.existingTestExecutions, "base")} />
              <MatrixCell execution={executionFor(report.existingTestExecutions, "branch-a")} />
              <MatrixCell execution={executionFor(report.existingTestExecutions, "branch-b")} />
              <MatrixCell execution={executionFor(report.existingTestExecutions, "merged")} />
              <MatrixCell execution={repairedExisting} />
            </tr>
            <tr>
              <th scope="row"><strong>Coupon-before-tax</strong><span>Generated from Agent A’s promise</span></th>
              <MatrixCell execution={executionFor(generated, "base")} expectedFailure />
              <MatrixCell execution={executionFor(generated, "branch-a")} />
              <MatrixCell execution={executionFor(generated, "branch-b")} expectedFailure />
              <MatrixCell execution={executionFor(generated, "merged")} />
              <MatrixCell execution={executionFor(generated, "repaired")} />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="matrix-note"><span aria-hidden="true">◆</span> A conflict is verified only because the promise test passed on its originating branch, then failed by assertion after a clean merge whose existing suite remained green.</p>
    </section>
  );
}

function Counterexample({ report }: { report: AnalysisRun }) {
  const conflict = report.conflicts.at(0);
  if (!conflict) return null;
  const input = conflict.minimalInput ?? {};
  const subtotal = input.subtotalCents;
  const coupon = input.couponCode;
  const rate = input.taxRateBps;
  const expected = conflict.expected;
  const actual = conflict.actual;
  if (typeof expected !== "number" || typeof actual !== "number") return null;
  const difference = Math.abs(actual - expected);
  return (
    <section className="section-block counterexample panel" aria-labelledby="counterexample-title">
      <div className="counter-copy">
        <span className="eyebrow">Minimal counterexample</span>
        <h2 id="counterexample-title">One dollar exposes the broken promise.</h2>
        <p>Tax was calculated from the original subtotal instead of the discounted taxable subtotal.</p>
        <dl className="input-list">
          <div><dt>Subtotal</dt><dd>{formatMoney(subtotal)}</dd></div>
          <div><dt>Coupon</dt><dd>{formatJsonValue(coupon)}</dd></div>
          <div><dt>Tax</dt><dd>{typeof rate === "number" ? `${String(rate / 100)}%` : "—"}</dd></div>
        </dl>
      </div>
      <div className="counter-values">
        <div className="value-card value-expected"><span>Expected</span><strong>{formatMoney(expected)}</strong><small>{formatJsonValue(expected)} cents</small></div>
        <div className="value-divider" aria-hidden="true">≠</div>
        <div className="value-card value-actual"><span>Actual</span><strong>{formatMoney(actual)}</strong><small>{formatJsonValue(actual)} cents</small></div>
        <div className="difference-pill">Difference <strong>{formatMoney(difference)}</strong></div>
      </div>
    </section>
  );
}

function EvidenceItem({ evidence }: { evidence: SourceEvidence }) {
  return (
    <li className="evidence-item">
      <div><code>{evidence.file}</code>{evidence.startLine ? <span>:{String(evidence.startLine)}{evidence.endLine && evidence.endLine !== evidence.startLine ? `–${String(evidence.endLine)}` : ""}</span> : null}</div>
      {evidence.symbol ? <strong>{evidence.symbol}</strong> : null}
      {evidence.excerpt ? <pre>{evidence.excerpt}</pre> : null}
      <small>{evidence.ref}</small>
    </li>
  );
}

function Evidence({ report }: { report: AnalysisRun }) {
  const evidence: SourceEvidence[] = [
    ...report.intentManifests.branchA.behavioralPromises.flatMap((promise) => promise.evidence),
    ...report.intentManifests.branchA.changedContracts.flatMap((contract) => contract.evidence),
    ...report.intentManifests.branchB.changedContracts.flatMap((contract) => contract.evidence),
    ...report.intersections.flatMap((intersection) => intersection.evidence)
  ].slice(0, 6);
  return (
    <section className="section-block" aria-labelledby="evidence-title">
      <div className="section-heading"><div><span className="eyebrow">Traceability</span><h2 id="evidence-title">Evidence</h2></div></div>
      <ul className="evidence-grid">{evidence.map((item, index) => <EvidenceItem key={`${item.ref}-${item.file}-${String(index)}`} evidence={item} />)}</ul>
    </section>
  );
}

function Repair({ report }: { report: AnalysisRun }) {
  const repair = report.repair;
  return (
    <section className="section-block" aria-labelledby="repair-title">
      <div className="section-heading">
        <div><span className="eyebrow">Disposable worktree</span><h2 id="repair-title">Repair verification</h2></div>
        <Badge tone={repair.status === "verified" ? "success" : repair.status === "failed" ? "danger" : "neutral"}>{repair.status.replaceAll("_", " ")}</Badge>
      </div>
      <div className="repair-layout">
        <div className="panel repair-summary">
          <p>{repair.summary ?? "No repair was requested for this run."}</p>
          <div className="repair-checks">
            <div><span>Existing suite</span><Status execution={repair.existingTests} /></div>
            <div><span>Regression test</span><Status execution={repair.regressionTest} /></div>
          </div>
          {repair.patch ? <a className="secondary-button" href={`/api/runs/${encodeURIComponent(report.id)}/patch`}>Download patch <ArrowIcon /></a> : null}
          <small>The patch was verified in an isolated worktree. It was not applied to a user branch.</small>
        </div>
        {repair.patch ? <CodeBlock code={repair.patch} language="diff" filename="verified-repair.patch" /> : null}
      </div>
    </section>
  );
}

export function ReportView({ report, sample = false }: { report: AnalysisRun; sample?: boolean }) {
  const candidate = report.candidateTests.at(0);
  const generatedMerged = candidate
    ? executionFor(report.generatedTestExecutions[candidate.id] ?? [], "merged")
    : undefined;
  const aExisting = executionFor(report.existingTestExecutions, "branch-a");
  const bExisting = executionFor(report.existingTestExecutions, "branch-b");
  const mergedExisting = executionFor(report.existingTestExecutions, "merged");
  const verifiedConflict = report.conflicts.some((conflict) => conflict.status === "verified_semantic_conflict");

  return (
    <main className="report-main">
      <div className="shell">
        <div className="breadcrumb"><Link href="/">Runs</Link><span>/</span><code>{report.id}</code></div>
        {sample ? <div className="sample-notice"><Badge tone="accent">Read-only sample</Badge><span>This bundled report uses deterministic fixture evidence; no local repository was inspected.</span></div> : null}
        <header className="report-header">
          <div className="report-title-block">
            <Badge tone={verifiedConflict ? "danger" : "warning"}>● {verifiedConflict ? "Verified semantic conflict" : "Potential interaction"}</Badge>
            <h1>{report.repositoryName}</h1>
            <p>{verifiedConflict ? "Both branches were green. Their clean merge violated an explicit behavioral promise." : "Intent and static evidence indicate an interaction, but no merged assertion regression was verified."}</p>
          </div>
          <dl className="run-metadata">
            <div><dt>Branches</dt><dd><code>{report.branchARef}</code><span>+</span><code>{report.branchBRef}</code></dd></div>
            <div><dt>Run</dt><dd>{formatDate(report.createdAt)}</dd></div>
            <div><dt>Provider</dt><dd>{report.aiProvider}{report.model ? ` · ${report.model}` : ""}</dd></div>
            <div><dt>Session</dt><dd>{report.codexSessions.length ? report.codexSessions.map((id) => <code key={id}>{id}</code>) : "No live Codex session"}</dd></div>
          </dl>
        </header>

        <section className="summary-strip" aria-label="Analysis summary">
          <div><span>Git merge</span><Status label={report.mergeWasTextuallyClean ? "Clean" : "Textual conflict"} tone={report.mergeWasTextuallyClean ? "success" : "danger"} /></div>
          <div><span>Branch A tests</span><Status execution={aExisting} /></div>
          <div><span>Branch B tests</span><Status execution={bExisting} /></div>
          <div><span>Merged tests</span><Status execution={mergedExisting} /></div>
          <div><span>Generated test</span><Status execution={generatedMerged} /></div>
          <div><span>Repair</span><Status execution={report.repair.regressionTest} label={report.repair.status === "verified" ? "Verified" : report.repair.status.replaceAll("_", " ")} /></div>
        </section>

        <section className="why-panel panel">
          <div className="why-icon" aria-hidden="true">git</div>
          <div><span className="eyebrow">Why Git missed it</span><h2>Different lines. Shared behavior.</h2><p>Git found no overlapping edits: Agent A changed discount logic while Agent B refactored tax and checkout orchestration. Text merged cleanly, but both branches changed how the final total should be understood.</p></div>
        </section>

        <section className="section-block" aria-labelledby="intents-title">
          <div className="section-heading"><div><span className="eyebrow">Original task intent</span><h2 id="intents-title">Two correct changes in isolation</h2></div></div>
          <div className="intent-grid"><IntentCard label="Agent A" manifest={report.intentManifests.branchA} /><IntentCard label="Agent B" manifest={report.intentManifests.branchB} /></div>
        </section>

        <IntersectionDiagram report={report} />
        <BehaviorMatrix report={report} />
        <Counterexample report={report} />

        {candidate ? (
          <section className="section-block" aria-labelledby="generated-title">
            <div className="section-heading"><div><span className="eyebrow">Executable promise</span><h2 id="generated-title">Generated regression test</h2></div><Badge tone="accent">{candidate.framework}</Badge></div>
            <p className="section-intro">{candidate.rationale}</p>
            <CodeBlock code={candidate.content} language="javascript" filename={candidate.relativePath} />
          </section>
        ) : null}

        <Evidence report={report} />
        <Repair report={report} />

        <section className="limitations panel">
          <span className="eyebrow">Methodology & limitations</span>
          <h2>Evidence is scoped to the behaviors Converge tested.</h2>
          <p>Converge selects behavioral intersections from intent and static code relationships, then verifies them with executable tests across Git revisions. A passing generated test does not prove there are no other semantic conflicts. Generated-test screening and disposable worktrees reduce risk but are not a perfect security sandbox.</p>
          <Link href="/about">Read the methodology <ArrowIcon /></Link>
        </section>
      </div>
    </main>
  );
}
