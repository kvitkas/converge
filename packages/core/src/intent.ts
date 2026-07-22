import { readFile, realpath, stat } from "node:fs/promises";
import { extname } from "node:path";
import { ConvergeError } from "./errors.js";

export interface IntentInput {
  kind: "text" | "codex-jsonl";
  sourcePath: string;
  text: string;
  warnings: string[];
}

function stringsFromContent(content: unknown): string[] {
  if (typeof content === "string") return [content];
  if (Array.isArray(content)) return content.flatMap(stringsFromContent);
  if (content && typeof content === "object") {
    const record = content as Record<string, unknown>;
    return [record.text, record.content, record.message].flatMap(stringsFromContent);
  }
  return [];
}

function primitiveString(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function extractJsonlIntent(raw: string): { text: string; warnings: string[] } {
  const userMessages: string[] = [];
  const finalSummaries: string[] = [];
  let invalidLines = 0;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event: unknown;
    try {
      event = JSON.parse(line) as unknown;
    } catch {
      invalidLines += 1;
      continue;
    }
    if (!event || typeof event !== "object") continue;
    const record = event as Record<string, unknown>;
    const payload =
      record.item && typeof record.item === "object" ? (record.item as Record<string, unknown>) : record;
    const role = primitiveString(payload.role ?? record.role).toLowerCase();
    const type = primitiveString(payload.type ?? record.type).toLowerCase();
    const content = stringsFromContent(payload.content ?? payload.message ?? payload.text).join("\n").trim();
    if (!content) continue;
    if (role === "user" || type === "user_message") userMessages.push(content);
    if (
      role === "assistant" &&
      (type.includes("final") || /implemented|completed|summary/i.test(primitiveString(payload.name ?? payload.phase)))
    ) {
      finalSummaries.push(content);
    }
  }
  const sections = [
    ...userMessages.map((message) => `User task:\n${message}`),
    ...finalSummaries.slice(-1).map((message) => `Final implementation summary:\n${message}`),
  ];
  if (sections.length === 0) {
    throw new ConvergeError(
      "INVALID_INTENT_PATH",
      "Codex session JSONL contained no recognizable user task messages. Supply the original task as text instead.",
    );
  }
  return {
    text: sections.join("\n\n"),
    warnings: invalidLines > 0 ? [`Ignored ${String(invalidLines)} malformed JSONL line(s).`] : [],
  };
}

export async function loadIntentInput(path: string): Promise<IntentInput> {
  let canonical: string;
  try {
    const metadata = await stat(path);
    if (!metadata.isFile() || metadata.size > 2 * 1024 * 1024) throw new Error("not a usable intent file");
    canonical = await realpath(path);
  } catch (error) {
    throw new ConvergeError("INVALID_INTENT_PATH", "Intent path must identify a readable local file under 2 MB.", { path }, error);
  }
  const raw = await readFile(canonical, "utf8");
  if (extname(canonical).toLowerCase() === ".jsonl") {
    const extracted = extractJsonlIntent(raw);
    return { kind: "codex-jsonl", sourcePath: canonical, ...extracted };
  }
  if (!raw.trim()) throw new ConvergeError("INVALID_INTENT_PATH", "Intent file is empty.", { path: canonical });
  return { kind: "text", sourcePath: canonical, text: raw, warnings: [] };
}

export function parseCodexSessionIds(jsonl: string): string[] {
  const ids = new Set<string>();
  for (const line of jsonl.split(/\r?\n/)) {
    try {
      const event = JSON.parse(line) as Record<string, unknown>;
      const candidates = [
        event.session_id,
        event.sessionId,
        event.thread_id,
        event.threadId,
        (event.thread as Record<string, unknown> | undefined)?.id,
        (event.session as Record<string, unknown> | undefined)?.id,
      ];
      for (const value of candidates) if (typeof value === "string" && value.length > 3) ids.add(value);
    } catch {
      // JSONL event shapes are intentionally best-effort.
    }
  }
  return [...ids];
}
