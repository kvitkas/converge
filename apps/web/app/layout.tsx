import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Converge — Intent-aware merge verification", template: "%s · Converge" },
  description: "Executable integration tests for behavioral interactions Git cannot understand."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <SiteHeader />
        <div id="main-content">{children}</div>
        <footer className="site-footer">
          <div className="shell footer-inner"><strong>Git merges code. Converge merges intent.</strong><div><Link href="/about">Methodology</Link><Link href="/security">Security</Link></div></div>
        </footer>
      </body>
    </html>
  );
}
