import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { nanoid } from "nanoid";
import { ConvergeError } from "./errors.js";
import { assertValidRunId, getConvergeHome, resolveWithin } from "./paths.js";
import {
  AnalysisRunSchema,
  RunStateSchema,
  type AnalysisRun,
  type RunState,
} from "./schemas.js";

async function atomicJsonWrite(path: string, value: unknown): Promise<void> {
  const temporary = `${path}.${nanoid(8)}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  await rename(temporary, path);
}

export class RunStore {
  readonly home: string;

  constructor(home = getConvergeHome()) {
    this.home = home;
  }

  createId(): string {
    return nanoid(16);
  }

  runsDirectory(): string {
    return resolveWithin(this.home, "runs");
  }

  runDirectory(runId: string): string {
    assertValidRunId(runId);
    return resolveWithin(this.runsDirectory(), runId);
  }

  async ensureRunDirectory(runId: string): Promise<string> {
    const directory = this.runDirectory(runId);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    return directory;
  }

  async put(run: AnalysisRun): Promise<void> {
    const validated = AnalysisRunSchema.parse(run);
    const directory = await this.ensureRunDirectory(validated.id);
    await atomicJsonWrite(join(directory, "report.json"), validated);
  }

  async get(runId: string): Promise<AnalysisRun> {
    const file = resolveWithin(this.runDirectory(runId), "report.json");
    try {
      const run = AnalysisRunSchema.parse(JSON.parse(await readFile(file, "utf8")));
      if (run.id !== runId) throw new Error("run identity mismatch");
      return run;
    } catch (error) {
      throw new ConvergeError(
        "CORRUPT_SAVED_RUN",
        `Run ${runId} is missing or contains invalid data.`,
        { runId },
        error,
      );
    }
  }

  async list(): Promise<AnalysisRun[]> {
    let entries: string[];
    try {
      entries = await readdir(this.runsDirectory());
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const reports = await Promise.all(
      entries.filter((entry) => /^[A-Za-z0-9_-]{10,64}$/.test(entry)).map(async (entry) => {
        try {
          return await this.get(entry);
        } catch {
          return undefined;
        }
      }),
    );
    return reports
      .filter((run): run is AnalysisRun => run !== undefined)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  async putState(state: RunState): Promise<void> {
    const validated = RunStateSchema.parse(state);
    const directory = await this.ensureRunDirectory(validated.runId);
    await atomicJsonWrite(join(directory, "run-state.json"), validated);
  }

  async getState(runId: string): Promise<RunState> {
    try {
      const raw = await readFile(resolveWithin(this.runDirectory(runId), "run-state.json"), "utf8");
      return RunStateSchema.parse(JSON.parse(raw));
    } catch (error) {
      throw new ConvergeError("CORRUPT_SAVED_RUN", `Run ${runId} has no valid lifecycle state.`, { runId }, error);
    }
  }

  async writeArtifact(runId: string, relativePath: string, content: string): Promise<string> {
    const directory = resolveWithin(this.runDirectory(runId), "artifacts");
    const path = resolveWithin(directory, relativePath);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, content, { encoding: "utf8", mode: 0o600 });
    return path;
  }

  async removeRunDirectory(runId: string): Promise<void> {
    const directory = this.runDirectory(runId);
    if (basename(directory) !== runId) throw new ConvergeError("INVALID_PATH", "Refusing to remove an invalid run path.");
    await rm(directory, { recursive: true, force: true });
  }
}
