import { z } from 'zod';
import { ApiError, type HttpClient } from '../http';
import { activity } from './activity';

/** Mirrors UploadTicket: where to send the file, and the key to give the record afterwards. */
export const uploadTicketSchema = z.object({
  uploadKey: z.string(),
  url: z.string(),
  method: z.string(),
  headers: z.record(z.string(), z.string()),
  expiresAtUtc: z.string(),
  maxBytes: z.number(),
});
export type UploadTicket = z.infer<typeof uploadTicketSchema>;

export interface FilesApiOptions {
  /** No progress for this long and the upload is given up (it never hangs). */
  stallMs?: number;
  /** Longest wait for the API's upload ticket. */
  ticketTimeoutMs?: number;
}

/** The upload was stopped on purpose (the Cancel button on the waiting screen). */
export class UploadCancelled extends Error {
  constructor() {
    super('The upload was cancelled.');
    this.name = 'UploadCancelled';
  }
}

/**
 * File uploads, the same for every screen: ask the API for a ticket (it checks the purpose,
 * type, size and the caller's permission), send the file to the ticket's URL (S3, or the API
 * itself on a single machine), then give the upload key to the record's endpoint.
 *
 * Every upload shows on the app's waiting screen with its progress. It can't get stuck:
 * without progress for `stallMs` (30 s) it stops with a clear error, and the waiting screen
 * goes away.
 */
export function createFilesApi(http: HttpClient, options: FilesApiOptions = {}) {
  const stallMs = options.stallMs ?? 30_000;
  const ticketTimeoutMs = options.ticketTimeoutMs ?? 30_000;

  return {
    /** Uploads `file` for `purpose` (e.g. `design-result`) and returns its upload key. */
    async upload(purpose: string, file: File): Promise<string> {
      const stop = new AbortController();
      const id = activity.begin(`Uploading ${file.name || 'the file'}`, file.size || null, () => stop.abort());
      try {
        const ticket = uploadTicketSchema.parse(
          await withTimeout(ticketTimeoutMs, stop.signal, (signal) =>
            http.post<unknown>('/api/files/uploads', { purpose, fileName: file.name, contentType: file.type, sizeBytes: file.size }, { signal }),
          ).catch((cause: unknown) => {
            throw stop.signal.aborted ? new UploadCancelled() : cause;
          }),
        );
        await send(ticket, file, stallMs, stop.signal, (loaded, total) => activity.update(id, { loaded, total }));
        activity.update(id, { phase: 'finishing', loaded: file.size });
        return ticket.uploadKey;
      } finally {
        activity.end(id);
      }
    },
  };
}
export type FilesApi = ReturnType<typeof createFilesApi>;

/** Runs `work` with a signal that aborts after `ms` or when `outer` aborts. */
async function withTimeout<T>(ms: number, outer: AbortSignal, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const inner = new AbortController();
  const timer = setTimeout(() => inner.abort(), ms);
  const relay = () => inner.abort();
  outer.addEventListener('abort', relay);
  try {
    return await work(inner.signal);
  } catch (cause) {
    if (inner.signal.aborted && !outer.aborted) {
      throw new ApiError({ status: 0, message: 'The server took too long to answer. Try again in a minute.', correlationId: '', request: 'POST /api/files/uploads' });
    }
    throw cause;
  } finally {
    clearTimeout(timer);
    outer.removeEventListener('abort', relay);
  }
}

const seconds = (ms: number) => { const n = Math.max(1, Math.round(ms / 1000)); return `${n} second${n === 1 ? '' : 's'}`; };

/** Sends the file with progress (XMLHttpRequest: fetch can't report upload progress). */
function send(ticket: UploadTicket, file: File, stallMs: number, signal: AbortSignal, onProgress: (loaded: number, total: number) => void): Promise<void> {
  const request = `${ticket.method} file upload`;
  const failed = (message: string, status = 0) => new ApiError({ status, message, correlationId: ticket.uploadKey, request });

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Settles once, whatever happens first; a stall or Cancel doesn't wait for the browser's abort event.
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (error) reject(error);
      else resolve();
    };
    const stop = (error: Error) => { finish(error); xhr.abort(); };
    const cancel = () => stop(new UploadCancelled());
    const watch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stop(failed(`The upload stopped: no progress for ${seconds(stallMs)}. Check the internet connection and try again.`)), stallMs);
    };

    if (signal.aborted) { finish(new UploadCancelled()); return; }
    signal.addEventListener('abort', cancel);
    xhr.open(ticket.method, ticket.url);
    for (const [name, value] of Object.entries(ticket.headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => { watch(); onProgress(event.loaded, event.lengthComputable ? event.total : file.size); };
    xhr.onprogress = watch;
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? finish() : finish(failed(`The file could not be uploaded (HTTP ${xhr.status}).`, xhr.status)));
    xhr.onerror = () => finish(failed('The upload failed. Check the internet connection and try again.'));
    xhr.onabort = () => finish(new UploadCancelled());
    watch();
    xhr.send(file);
  });
}
