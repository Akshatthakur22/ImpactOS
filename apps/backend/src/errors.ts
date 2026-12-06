/**
 * An expected failure the API reports to the client: an HTTP status, a stable machine-readable
 * code, and a message safe to show to people. Each module has its own subclass (AuthError,
 * OperationsError, ...) so failures can be told apart; the error handler in app.ts turns any of
 * them into the same `{ error: { code, message, requestId } }` response.
 */
export class DomainError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * The PostgreSQL error code (such as 23505 for a duplicate) behind a failed query. Drizzle wraps
 * driver errors and keeps the original as `cause`.
 */
export function databaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("cause" in error) return databaseErrorCode(error.cause);
  return undefined;
}
