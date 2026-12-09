import { ApiError, UploadCancelled } from '@dekovino/api-client';

export interface ErrorDescription {
  /** What to tell the user, in plain words. */
  message: string;
  /** An id support can search the logs by, for errors the user can't fix. */
  reference?: string;
}

/** Turns any error into a message for the user. One wording for the whole platform. */
export function describeError(error: unknown): ErrorDescription {
  if (error instanceof UploadCancelled) {
    return { message: error.message };
  }
  if (!(error instanceof ApiError)) {
    return { message: 'Something went wrong. Please try again.' };
  }
  const reference = error.traceId ?? error.correlationId;
  if (error.status === 0 && (error.request.endsWith('file upload') || error.request === 'POST /api/files/uploads')) {
    // An upload that stalled or timed out says so in its own words.
    return { message: error.message, reference };
  }
  if (error.status === 0) {
    return { message: "We can't reach the server. Check your connection and try again.", reference };
  }
  if (error.status >= 500) {
    return { message: 'Something went wrong on our side. Please try again.', reference };
  }
  switch (error.status) {
    case 401:
      return { message: 'Your session has ended. Please sign in again.' };
    case 403:
      return { message: "You don't have permission to do this." };
    case 429:
      return { message: 'Too many attempts. Please wait a minute and try again.' };
    default:
      // 400, 404, 409, 422: the API's own message says what to fix.
      return { message: error.message };
  }
}

/** The validation message for one field, matching the key case-insensitively. */
export function fieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) {
    return undefined;
  }
  const errors = error.validationErrors ?? {};
  const key = Object.keys(errors).find((k) => k.toLowerCase() === field.toLowerCase());
  return key ? errors[key]?.join(' ') : undefined;
}

/**
 * One line for a form: the API's field messages when it refused the input (400), otherwise
 * the same wording as describeError.
 */
export function formError(error: unknown): string {
  if (error instanceof ApiError && error.validationErrors) {
    const messages = Object.values(error.validationErrors).flat();
    if (messages.length) {
      return messages.join(' ');
    }
  }
  return describeError(error).message;
}
