"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowIcon } from "@/components/icons";

export function DemoAction({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "running" | "error">("idle");
  const [error, setError] = useState("");

  return (
    <div className="demo-action-wrap">
      <button
        className="primary-button"
        type="button"
        disabled={disabled || state === "running"}
        onClick={() => { void (async () => {
          setState("running");
          setError("");
          try {
            const response = await fetch("/api/demo", { method: "POST" });
            const payload = (await response.json()) as { runId?: string; error?: string };
            if (!response.ok || !payload.runId) throw new Error(payload.error ?? "The demo could not be started.");
            router.push(`/runs/${encodeURIComponent(payload.runId)}`);
          } catch (cause) {
            setState("error");
            setError(cause instanceof Error ? cause.message : "The demo could not be started.");
          }
        })(); }}
      >
        {state === "running" ? "Analyzing clean merge…" : "Run the checkout conflict demo"}
        <ArrowIcon />
      </button>
      {disabled ? <p className="action-note">Local execution is disabled in this read-only deployment.</p> : null}
      {state === "error" ? <p className="action-error" role="alert">{error}</p> : null}
    </div>
  );
}
