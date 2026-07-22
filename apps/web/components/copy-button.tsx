"use client";

import { useState } from "react";
import { CopyIcon } from "@/components/icons";

export function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="copy-button"
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      <CopyIcon />
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
