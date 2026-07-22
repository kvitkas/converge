import Link from "next/link";

export default function NotFound() {
  return <main className="shell error-page"><span className="error-code">404</span><h1>Run not found.</h1><p>The run ID is invalid, the report was removed, or this read-only deployment only contains the bundled sample.</p><Link className="primary-button" href="/">Back to runs</Link></main>;
}
