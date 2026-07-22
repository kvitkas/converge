import Link from "next/link";
import { MarkIcon } from "@/components/icons";
import { isDemoOnly } from "@/lib/reports";

export function SiteHeader() {
  const demoOnly = isDemoOnly();
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="brand" href="/" aria-label="Converge home">
          <MarkIcon className="brand-mark" />
          <span>Converge</span>
        </Link>
        <nav className="nav-links" aria-label="Primary navigation">
          <Link href="/about">Methodology</Link>
          <Link href="/security">Security</Link>
          {demoOnly ? <span className="read-only-badge">Read-only sample</span> : null}
        </nav>
      </div>
    </header>
  );
}
