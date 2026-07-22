export type ConvergeErrorCode =
  | "INVALID_REPOSITORY"
  | "MISSING_REF"
  | "INVALID_INTENT_PATH"
  | "TEXTUAL_MERGE_CONFLICT"
  | "TEST_COMMAND_FAILURE"
  | "TIMEOUT"
  | "UNSAFE_GENERATED_TEST"
  | "CODEX_UNAVAILABLE"
  | "CODEX_AUTHENTICATION_FAILURE"
  | "MALFORMED_CODEX_OUTPUT"
  | "NO_CANDIDATE_TESTS"
  | "INCONCLUSIVE_VERIFICATION"
  | "CORRUPT_SAVED_RUN"
  | "INVALID_CONFIGURATION"
  | "INVALID_PATH"
  | "PROCESS_FAILURE";

export class ConvergeError extends Error {
  readonly code: ConvergeErrorCode;
  readonly details: Readonly<Record<string, unknown>> | undefined;

  constructor(code: ConvergeErrorCode, message: string, details?: Readonly<Record<string, unknown>>, cause?: unknown) {
    super(message, { cause });
    this.name = "ConvergeError";
    this.code = code;
    this.details = details;
  }
}

export function asConvergeError(error: unknown): ConvergeError {
  if (error instanceof ConvergeError) return error;
  return new ConvergeError(
    "PROCESS_FAILURE",
    error instanceof Error ? error.message : "An unexpected Converge failure occurred.",
    undefined,
    error,
  );
}
