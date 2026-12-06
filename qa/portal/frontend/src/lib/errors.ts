// Firebase error code to UI data state (ARCHITECTURE.md ADR-011 section 13.4; UI_UX_SPECIFICATION.md 3.2).
export type DataProblem =
  "permission" | "unauthenticated" | "offline" | "quota" | "malformed" | "not-found" | "unknown";

export function problemOf(code: string): DataProblem {
  switch (code) {
    case "permission-denied":
      return "permission";
    case "unauthenticated":
      return "unauthenticated";
    case "unavailable":
    case "deadline-exceeded":
      return "offline";
    case "resource-exhausted":
      return "quota";
    case "malformed-data":
      return "malformed";
    case "not-found":
      return "not-found";
    default:
      return "unknown";
  }
}

/** The Firebase error code of an error, or "unknown". Never includes the message (NFR-13). */
export function errorCode(error: unknown): string {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : "unknown";
}

/** An error carrying only a code, for failures detected by the client (not-found, malformed-data). */
export class DataError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "DataError";
    this.code = code;
  }
}
