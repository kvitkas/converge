import { runProcess } from "@converge/core";

export function buildDashboardUrl(runId: string, configuredBase?: string): string {
  const explicitBase = configuredBase?.trim();
  const environmentBase = process.env.CONVERGE_WEB_URL?.trim();
  const base = new URL(
    (explicitBase === undefined || explicitBase === ""
      ? undefined
      : explicitBase) ??
      (environmentBase === undefined || environmentBase === ""
        ? undefined
        : environmentBase) ??
      "http://localhost:3000",
  );
  if (base.protocol !== "http:" && base.protocol !== "https:") {
    throw new Error("CONVERGE_WEB_URL must use http or https.");
  }
  base.pathname = `/runs/${encodeURIComponent(runId)}`;
  base.search = "";
  base.hash = "";
  return base.toString();
}

export async function openDashboard(url: string): Promise<boolean> {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;

  const command =
    process.platform === "darwin"
      ? { executable: "open", args: [parsed.toString()] }
      : process.platform === "win32"
        ? {
            executable: "rundll32.exe",
            args: ["url.dll,FileProtocolHandler", parsed.toString()],
          }
        : { executable: "xdg-open", args: [parsed.toString()] };
  const result = await runProcess(command.executable, command.args, {
    cwd: process.cwd(),
    timeoutMs: 10_000,
    preserveHome: true,
  });
  return !result.failedToStart && result.exitCode === 0;
}
