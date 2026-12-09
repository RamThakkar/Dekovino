import type { HttpClient } from '../http';
import {
  designRequestSchema,
  loggedNoticeSchema,
  pagedDesignRequestsSchema,
  type DesignRequest,
  type Hotspot,
  type LoggedNotice,
  type PagedDesignRequests,
  type SearchMyDesignRequestsParams,
} from './schemas';

const base = '/api/designer/design-requests';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** The designer's own request board (requests assigned to the signed-in designer). */
export function createDesignerRequestsApi(http: HttpClient) {
  return {
    async search(params: SearchMyDesignRequestsParams = {}): Promise<PagedDesignRequests> {
      return pagedDesignRequestsSchema.parse(await http.get<unknown>(base, { query: { ...params } }));
    },
    async get(id: string): Promise<DesignRequest> {
      return designRequestSchema.parse(await http.get<unknown>(one(id)));
    },
    /** Assigned → In progress. */
    async start(id: string): Promise<DesignRequest> {
      return designRequestSchema.parse(await http.post<unknown>(`${one(id)}/start`));
    },
    /** Attach or replace the final image (an upload key with purpose design-result). */
    async attachResult(id: string, uploadKey: string): Promise<DesignRequest> {
      return designRequestSchema.parse(await http.put<unknown>(`${one(id)}/result`, { uploadKey }));
    },
    /** Return to the customer (Delivered); needs the final image. */
    /** The hotspots on the customer's room photo (replaces them); the request becomes Ready to return. */
    async saveHotspots(id: string, hotspots: Hotspot[]): Promise<DesignRequest> {
      return designRequestSchema.parse(await http.put<unknown>(`${one(id)}/hotspots`, { hotspots }));
    },
    /** "Publish to customer": saves the hotspots and returns the room in one step; the customer gets WhatsApp and email. */
    async publishToCustomer(id: string, hotspots: Hotspot[]): Promise<DesignRequest> {
      return designRequestSchema.parse(await http.post<unknown>(`${one(id)}/publish`, { hotspots }));
    },
    async returnToCustomer(id: string): Promise<DesignRequest> {
      return designRequestSchema.parse(await http.post<unknown>(`${one(id)}/return`));
    },
    async nudgeCustomer(id: string): Promise<LoggedNotice> {
      return loggedNoticeSchema.parse(await http.post<unknown>(`${one(id)}/nudge`));
    },
  };
}
export type DesignerRequestsApi = ReturnType<typeof createDesignerRequestsApi>;
