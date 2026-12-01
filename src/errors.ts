// ============================================
// src/errors.ts
// Typed error family. Mirrors the API's errorHelper shape EXACTLY
// (verified live Aug 2026):
//   { error: { type, code, message, doc_url, details } }
// Every non-2xx response becomes one of these - catchable by class:
//   try { ... } catch (e) { if (e instanceof NixflexRateLimitError) ... }
// ============================================

export interface NixflexAPIErrorBody {
  error: {
    type: string;
    code: string;
    message: string;
    doc_url?: string;
    details?: Record<string, unknown>;
    request_id?: string;
  };
}

export class NixflexError extends Error {
  /** HTTP status of the failed response (0 for network/timeout failures). */
  readonly status: number;
  /** Machine-readable error code, e.g. 'invalid_json', 'rate_limit_exceeded'. */
  readonly code: string;
  /** Error category from the API, e.g. 'invalid_request', 'rate_limit'. */
  readonly type: string;
  /** Link to the error's documentation page. */
  readonly docUrl?: string;
  /** Structured extra info the API attached to this error. */
  readonly details: Record<string, unknown>;
  /** The x-railway-request-id (or similar) header when present - quote it to support. */
  readonly requestId?: string;

  constructor(status: number, body: NixflexAPIErrorBody | null, requestId?: string, fallbackMessage?: string) {
    const e = body?.error;
    super(e?.message || fallbackMessage || `Nixflex API error (HTTP ${status})`);
    this.name = 'NixflexError';
    this.status = status;
    this.code = e?.code || 'unknown_error';
    this.type = e?.type || 'error';
    this.docUrl = e?.doc_url;
    this.details = e?.details || {};
    this.requestId = requestId || e?.request_id || (typeof this.details.request_id === 'string' ? this.details.request_id : undefined);
  }
  get doc_url(): string | null { return this.docUrl ?? null; }
  get request_id(): string | null { return this.requestId ?? null; }
  toJSON() {
    return { error: { type: this.type, code: this.code, message: this.message,
      details: this.details, doc_url: this.doc_url, status: this.status, request_id: this.request_id } };
  }
}

/** 401 - missing or invalid API key. */
export class NixflexAuthenticationError extends NixflexError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) {
    super(...args);
    this.name = 'NixflexAuthenticationError';
  }
}

/** 402 - balance or credit exhausted. */
export class NixflexPaymentRequiredError extends NixflexError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) {
    super(...args);
    this.name = 'NixflexPaymentRequiredError';
  }
}

/** 404 - the resource does not exist (or is not yours). */
export class NixflexNotFoundError extends NixflexError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) {
    super(...args);
    this.name = 'NixflexNotFoundError';
  }
}

/** 429 - rate limit hit. `retryAfterSeconds` says when to try again. */
export class NixflexRateLimitError extends NixflexError {
  readonly retryAfterSeconds: number;
  constructor(status: number, body: NixflexAPIErrorBody | null, requestId: string | undefined, retryAfterSeconds: number) {
    super(status, body, requestId);
    this.name = 'NixflexRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** 400/422 - the request itself is malformed or invalid. */
export class NixflexInvalidRequestError extends NixflexError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) {
    super(...args);
    this.name = 'NixflexInvalidRequestError';
  }
}

/** 5xx - something failed on Nixflex's side. Only reads may retry. */
export class NixflexServerError extends NixflexError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) {
    super(...args);
    this.name = 'NixflexServerError';
  }
}

/** Network failure / timeout - the request never got an HTTP response. */
export class NixflexConnectionError extends NixflexError {
  constructor(message: string) {
    super(0, null, undefined, message);
    this.name = 'NixflexConnectionError';
  }
}

/** A change may have reached the server. Never automatically repeat it. */
export class NixflexOutcomeUnknownError extends NixflexServerError {
  readonly outcome = 'unknown' as const;
  readonly safe_to_retry = false;
  constructor(status = 0, body: NixflexAPIErrorBody | null = null, requestId?: string) {
    super(status, { error: {
      type: 'outcome_unknown', code: 'outcome_unknown',
      message: 'Outcome unknown - check before retrying. The change may already have happened; it was not automatically repeated.',
      doc_url: body?.error?.doc_url,
      details: { ...body?.error?.details, original_code: body?.error?.code,
        outcome: 'unknown', safe_to_retry: false },
    } }, requestId);
    this.name = 'NixflexOutcomeUnknownError';
  }
}

/** Map a status + body to the right error class. */
export class NixflexConflictError extends NixflexError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) { super(...args); this.name = 'NixflexConflictError'; }
}
/** Confirmed suppression: nothing sent. Never bypass the opt-out or retry sending. */
export class NixflexDoNotContactError extends NixflexConflictError {
  constructor(...args: ConstructorParameters<typeof NixflexError>) { super(...args); this.name = 'NixflexDoNotContactError'; }
}
/** Next step appended to the API message of a definite 400/409 refusal. The code and class stay unchanged. */
const recoveryHints: Readonly<Record<string, string>> = {
  "settings_revision_conflict": "Agent settings changed. Read the latest settings and review your edits before saving.",
  "agent_voice_conflict": "The saved voice changed. Read the latest voice settings before saving.",
  "empty_agent_update": "Supply at least one changed agent setting.",
  "invalid_agent_field": "Check the rejected agent fields and their values.",
  "audio_seats_full": 'Request a new pass with mode "text" to follow the transcript.'
};

export function errorFromResponse(
  status: number,
  body: NixflexAPIErrorBody | null,
  requestId: string | undefined,
  retryAfterSeconds: number,
  mutation = false
): NixflexError {
  if (body?.error && (status === 409 || status === 400) && Object.prototype.hasOwnProperty.call(recoveryHints, body.error.code)) {
    const hint = recoveryHints[body.error.code];
    body = { error: { ...body.error, message: [body.error.message, hint].filter(Boolean).join(' ') } };
  }
  const proof = body?.error?.details;
  const notSent = proof?.outcome === 'not_sent' && proof.sent === false &&
    proof.charged === false && proof.safe_to_retry === true;
  if (mutation && (status >= 500 || (status >= 300 && status < 400)) && !notSent) {
    return new NixflexOutcomeUnknownError(status, body, requestId);
  }
  if (status === 401) return new NixflexAuthenticationError(status, body, requestId);
  if (status === 402) return new NixflexPaymentRequiredError(status, body, requestId);
  if (status === 404) return new NixflexNotFoundError(status, body, requestId);
  if (status === 409 && body?.error?.code === 'do_not_contact') return new NixflexDoNotContactError(status, body, requestId);
  if (status === 409) return new NixflexConflictError(status, body, requestId);
  if (status === 429) return new NixflexRateLimitError(status, body, requestId, retryAfterSeconds);
  if (status === 400 || status === 422) return new NixflexInvalidRequestError(status, body, requestId);
  if (status >= 500) return new NixflexServerError(status, body, requestId);
  return new NixflexError(status, body, requestId);
}
