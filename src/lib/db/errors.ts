/** Error codes from PRD section 18, plus the few Postgres functions raise that are not in the starter set. */
export const ERROR_STATUS = {
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  BOOKING_SLOT_UNAVAILABLE: 409,
  INVENTORY_EXHAUSTED: 409,
  RESERVATION_EXPIRED: 409,
  QUOTE_EXPIRED: 409,
  PAYMENT_MISMATCH: 409,
  REFUND_EXCEEDS_BALANCE: 409,
  DUPLICATE_APPLICATION: 409,
  RATE_LIMITED: 429,
  IDEMPOTENCY_CONFLICT: 409,
  INVOICE_SETTLED: 409,
  EDIT_CONFLICT: 409,
  MEDIA_IN_USE: 409,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export class DomainError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "DomainError";
    this.status = ERROR_STATUS[code];
  }
}

const DEFAULT_MESSAGES: Partial<Record<ErrorCode, string>> = {
  UNAUTHENTICATED: "Sign in to continue.",
  FORBIDDEN: "You do not have permission to do that.",
  NOT_FOUND: "We could not find that.",
  INTERNAL: "Something went wrong on our side. Try again in a minute.",
};

function isErrorCode(value: string): value is ErrorCode {
  return value in ERROR_STATUS;
}

/** Postgres functions raise with message = error code and detail = human text (core.raise_error). */
export function fromDatabaseError(error: unknown): DomainError {
  if (error instanceof DomainError) return error;
  const e = error as { message?: string; detail?: string; code?: string };
  if (e?.message && isErrorCode(e.message)) {
    return new DomainError(e.message, e.detail && e.detail !== e.message ? e.detail : (DEFAULT_MESSAGES[e.message] ?? e.message));
  }
  if (e?.code === "42501") return new DomainError("FORBIDDEN", DEFAULT_MESSAGES.FORBIDDEN!);
  return new DomainError("INTERNAL", DEFAULT_MESSAGES.INTERNAL!);
}
