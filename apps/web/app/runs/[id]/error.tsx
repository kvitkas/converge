"use client";

import Link from "next/link";

export default function ReportError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="shell error-page"><span className="error-code">REPORT_ERROR</span><h1>This report could not be displayed.</h1><p>The saved JSON is corrupt or uses an unsupported schema. Re-run the analysis to produce a validated report.</p><div><button className="primary-button" onClick={reset}>Try again</button><Link className="secondary-button" href="/">Back to runs</Link></div></main>;
}
