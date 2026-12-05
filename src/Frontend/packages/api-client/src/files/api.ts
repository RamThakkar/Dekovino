import { z } from 'zod';
import { ApiError, type HttpClient } from '../http';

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

/**
 * File uploads, the same for every screen: ask the API for a ticket (it checks the purpose,
 * type, size and the caller's permission), send the file to the ticket's URL (S3, or the API
 * itself on a single machine), then give the upload key to the record's endpoint.
 */
export function createFilesApi(http: HttpClient, fetchImpl: typeof fetch = (...args) => fetch(...args)) {
  return {
    /** Uploads `file` for `purpose` (e.g. `design-result`) and returns its upload key. */
    async upload(purpose: string, file: File): Promise<string> {
      const ticket = uploadTicketSchema.parse(
        await http.post<unknown>('/api/files/uploads', {
          purpose,
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        }),
      );
      const request = `${ticket.method} file upload`;
      let response: Response;
      try {
        response = await fetchImpl(ticket.url, { method: ticket.method, headers: ticket.headers, body: file });
      } catch (cause) {
        throw new ApiError({
          status: 0,
          message: cause instanceof Error ? cause.message : 'The upload failed.',
          correlationId: ticket.uploadKey,
          request,
        });
      }
      if (!response.ok) {
        throw new ApiError({
          status: response.status,
          message: `The file could not be uploaded (HTTP ${response.status}).`,
          correlationId: ticket.uploadKey,
          request,
        });
      }
      return ticket.uploadKey;
    },
  };
}
export type FilesApi = ReturnType<typeof createFilesApi>;
