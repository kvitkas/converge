import { mkdir, realpath, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { ConvergeError } from "./errors.js";
import { runProcess, type ProcessResult } from "./process.js";
import type { RunState } from "./schemas.js";

const OID_PATTERN = /^[0-9a-f]{40,64}$/i;

export interface GitCommandOptions {
  cwd?: string;
  timeoutMs?: number;
  env?: Readonly<Record<string, string | undefined>>;
}

export interface MergeWorktreeResult {
  clean: boolean;
  commit?: string;
  conflictedFiles: string[];
  result: ProcessResult;
}

export class GitRepository {
  readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  static async open(requestedPath: string): Promise<GitRepository> {
    let candidate: string;
    try {
      const metadata = await stat(requestedPath);
      if (!metadata.isDirectory()) throw new Error("not a directory");
      candidate = await realpath(requestedPath);
    } catch (error) {
      throw new ConvergeError("INVALID_REPOSITORY", "Repository path is not an existing local directory.", undefined, error);
    }
    const result = await runProcess("git", ["-C", candidate, "rev-parse", "--show-toplevel"], {
      cwd: candidate,
      timeoutMs: 10_000,
    });
    if (result.exitCode !== 0) {
      throw new ConvergeError("INVALID_REPOSITORY", "Path is not a local Git repository.", { path: candidate });
    }
    const root = resolve(result.stdout.trim());
    return new GitRepository(await realpath(root));
  }

  async git(args: readonly string[], options: GitCommandOptions = {}): Promise<ProcessResult> {
    return runProcess("git", [
      "-c",
      `core.hooksPath=${resolve(tmpdir(), "converge-disabled-hooks")}`,
      "-c",
      "core.fsmonitor=false",
      "-C",
      options.cwd ?? this.root,
      ...args,
    ], {
      cwd: options.cwd ?? this.root,
      timeoutMs: options.timeoutMs ?? 30_000,
      outputLimitBytes: 256 * 1024,
      ...(options.env ? { env: options.env } : {}),
    });
  }

  async requireGit(args: readonly string[], message: string, options: GitCommandOptions = {}): Promise<ProcessResult> {
    const result = await this.git(args, options);
    if (result.exitCode !== 0) {
      throw new ConvergeError("PROCESS_FAILURE", message, {
        args: [...args],
        stderr: result.stderr,
        exitCode: result.exitCode,
      });
    }
    return result;
  }

  async resolveRef(ref: string): Promise<string> {
    if (!ref.trim() || ref.length > 1_024 || /[\0\r\n]/.test(ref)) {
      throw new ConvergeError("MISSING_REF", "Git ref is empty or malformed.", { ref });
    }
    const result = await this.git(["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]);
    const oid = result.stdout.trim();
    if (result.exitCode !== 0 || !OID_PATTERN.test(oid)) {
      throw new ConvergeError("MISSING_REF", `Git ref '${ref}' does not resolve to a commit.`, { ref });
    }
    return oid;
  }

  async mergeBase(left: string, right: string): Promise<string> {
    const result = await this.git(["merge-base", left, right]);
    const oid = result.stdout.trim().split(/\s+/)[0] ?? "";
    if (result.exitCode !== 0 || !OID_PATTERN.test(oid)) {
      throw new ConvergeError("PROCESS_FAILURE", "The two refs have no usable merge base.");
    }
    return oid;
  }

  async changedFiles(base: string, ref: string): Promise<string[]> {
    const result = await this.requireGit(
      ["diff", "--name-only", "-z", "--diff-filter=ACDMRTUXB", `${base}..${ref}`],
      "Could not enumerate changed files.",
    );
    return result.stdout.split("\0").filter(Boolean).sort();
  }

  async diff(base: string, ref: string, paths: readonly string[] = []): Promise<string> {
    const args = ["diff", "--no-ext-diff", "--find-renames", "--unified=5", `${base}..${ref}`];
    if (paths.length > 0) args.push("--", ...paths);
    return (await this.requireGit(args, "Could not collect Git diff.")).stdout;
  }

  async addDetachedWorktree(path: string, commit: string): Promise<void> {
    if (!OID_PATTERN.test(commit)) throw new ConvergeError("PROCESS_FAILURE", "Refusing invalid worktree commit.");
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    const result = await this.git(["worktree", "add", "--detach", path, commit], { timeoutMs: 60_000 });
    if (result.exitCode !== 0) {
      throw new ConvergeError("PROCESS_FAILURE", `Could not create disposable worktree '${basename(path)}'.`, {
        stderr: result.stderr,
      });
    }
  }

  async createMergeCommit(worktreePath: string, branchBCommit: string): Promise<MergeWorktreeResult> {
    const merge = await this.git(["merge", "--no-ff", "--no-commit", branchBCommit], {
      cwd: worktreePath,
      timeoutMs: 60_000,
      env: { GIT_MERGE_AUTOEDIT: "no" },
    });
    if (merge.exitCode !== 0) {
      const conflicts = await this.git(["diff", "--name-only", "--diff-filter=U"], { cwd: worktreePath });
      return {
        clean: false,
        conflictedFiles: conflicts.stdout.split(/\r?\n/).filter(Boolean),
        result: merge,
      };
    }
    const commit = await this.git(
      [
        "-c",
        "user.name=Converge",
        "-c",
        "user.email=converge@local.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "--no-verify",
        "--no-gpg-sign",
        "-m",
        "Create disposable Converge merge",
      ],
      { cwd: worktreePath, timeoutMs: 60_000 },
    );
    if (commit.exitCode !== 0) {
      throw new ConvergeError("PROCESS_FAILURE", "Clean merge could not be recorded in its disposable worktree.", {
        stderr: commit.stderr,
      });
    }
    const oid = await this.requireGit(["rev-parse", "HEAD"], "Could not resolve merged commit.", {
      cwd: worktreePath,
    });
    return { clean: true, commit: oid.stdout.trim(), conflictedFiles: [], result: merge };
  }

  async removeWorktree(path: string): Promise<void> {
    const result = await this.git(["worktree", "remove", "--force", path], { timeoutMs: 60_000 });
    if (result.exitCode !== 0 && !/is not a working tree|does not exist/i.test(result.stderr)) {
      throw new ConvergeError("PROCESS_FAILURE", `Could not remove disposable worktree '${basename(path)}'.`, {
        stderr: result.stderr,
      });
    }
  }

  async statusSnapshot(): Promise<{ head: string; porcelain: string; refs: string }> {
    const [head, porcelain, refs] = await Promise.all([
      this.requireGit(["rev-parse", "HEAD"], "Could not read source HEAD."),
      this.requireGit(["status", "--porcelain=v1", "--untracked-files=all"], "Could not read source status."),
      this.requireGit(["for-each-ref", "--format=%(refname) %(objectname)", "refs/heads"], "Could not read branches."),
    ]);
    return { head: head.stdout, porcelain: porcelain.stdout, refs: refs.stdout };
  }
}

export class WorktreeRegistry {
  private readonly entries: RunState["worktrees"] = [];

  constructor(
    readonly repository: GitRepository,
    readonly runId: string,
    readonly root: string,
  ) {}

  async add(kind: RunState["worktrees"][number]["kind"], commit: string): Promise<string> {
    const path = resolve(this.root, kind);
    await this.repository.addDetachedWorktree(path, commit);
    this.entries.push({ kind, path, commit });
    return path;
  }

  updateCommit(kind: RunState["worktrees"][number]["kind"], commit: string): void {
    const entry = this.entries.find((item) => item.kind === kind);
    if (entry) entry.commit = commit;
  }

  state(): RunState {
    return {
      schemaVersion: 1,
      runId: this.runId,
      repositoryPath: this.repository.root,
      worktrees: [...this.entries],
    };
  }
}

export async function cleanRunWorktrees(state: RunState): Promise<void> {
  const repository = await GitRepository.open(state.repositoryPath);
  for (const entry of [...state.worktrees].reverse()) {
    await repository.removeWorktree(entry.path);
  }
}
