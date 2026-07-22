import Link from "next/link";
import { DemoAction } from "@/components/demo-action";
import { ArrowIcon } from "@/components/icons";
import { Badge } from "@/components/status";
import { formatDate } from "@/lib/format";
import { isDemoOnly, listRecentReports, SAMPLE_RUN_ID } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const demoOnly = isDemoOnly();
  const runs = await listRecentReports();
  return (
    <main>
      <section className="hero">
        <div className="shell hero-grid">
          <div className="hero-copy">
            <Badge tone="accent">Intent-aware merge gate</Badge>
            <h1>Both branches are green. <span>The merge is still wrong.</span></h1>
            <p>Converge uses agent intent to generate executable integration tests for changes Git cannot understand.</p>
            <div className="hero-actions">
              {demoOnly ? (
                <div className="demo-only-actions">
                  <Link className="primary-button" href={`/runs/${SAMPLE_RUN_ID}`}>Inspect the checkout conflict <ArrowIcon /></Link>
                  <DemoAction disabled />
                </div>
              ) : (
                <DemoAction disabled={false} />
              )}
              <Link className="text-link" href="/about">How verification works <ArrowIcon /></Link>
            </div>
            {demoOnly ? <p className="hosted-disclaimer">Read-only sample — this hosted dashboard cannot inspect repositories on your computer.</p> : null}
          </div>
          <div className="hero-terminal" aria-label="Example Converge analysis output">
            <div className="terminal-bar"><span /><span /><span /><code>converge analyze</code></div>
            <div className="terminal-body">
              <p><i>✓</i> Branch A existing tests passed</p>
              <p><i>✓</i> Branch B existing tests passed</p>
              <p><i>✓</i> Branches merged without textual conflicts</p>
              <p><i>✓</i> Merged existing tests passed</p>
              <p><i>✓</i> Found one behavioral intersection</p>
              <div className="terminal-alert"><span>!</span><div><strong>Semantic conflict verified</strong><small>Expected 8400 cents · received 8500</small></div></div>
            </div>
          </div>
        </div>
      </section>

      <section className="proof-strip"><div className="shell proof-grid"><div><strong>01</strong><span>Extract intent</span></div><div><strong>02</strong><span>Map intersections</span></div><div><strong>03</strong><span>Generate tests</span></div><div><strong>04</strong><span>Verify across revisions</span></div></div></section>

      <section className="runs-section shell" aria-labelledby="runs-title">
        <div className="section-heading"><div><span className="eyebrow">Analysis history</span><h2 id="runs-title">Recent runs</h2></div>{demoOnly ? <Badge tone="accent">Read-only sample</Badge> : null}</div>
        {runs.length ? (
          <div className="run-list">
            {runs.map((run) => (
              <Link className="run-row" href={`/runs/${run.id}`} key={run.id}>
                <div className="run-status" aria-hidden="true">!</div>
                <div className="run-name"><strong>{run.repositoryName}</strong><span><code>{run.branchARef}</code> + <code>{run.branchBRef}</code></span></div>
                <div className="run-result"><Badge tone={run.conflicts.some((conflict) => conflict.status === "verified_semantic_conflict") ? "danger" : "warning"}>{run.conflicts.some((conflict) => conflict.status === "verified_semantic_conflict") ? "Verified conflict" : "Potential interaction"}</Badge><span>{formatDate(run.createdAt)}</span></div>
                <ArrowIcon />
              </Link>
            ))}
          </div>
        ) : (
          <div className="empty-state panel"><div>∅</div><h3>No analyses yet</h3><p>Run the deterministic checkout demo to create your first report. Converge never scans repositories without an explicit command.</p><DemoAction disabled={demoOnly} /></div>
        )}
      </section>
    </main>
  );
}
