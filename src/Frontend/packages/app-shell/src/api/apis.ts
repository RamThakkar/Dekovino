import {
  createAccessApi,
  createAuthApi,
  createClientPortalApi,
  createDesignerRequestsApi,
  createFilesApi,
  createMyNotificationsApi,
  createOverviewApi,
  createPincodesApi,
  type HttpClient,
} from '@dekovino/api-client';

/** Every endpoint module, built once on the app's HttpClient. Add a module here once. */
export function createApis(http: HttpClient) {
  return {
    http,
    auth: createAuthApi(http),
    access: createAccessApi(http),
    client: createClientPortalApi(http),
    designerRequests: createDesignerRequestsApi(http),
    files: createFilesApi(http),
    myNotifications: createMyNotificationsApi(http),
    overview: createOverviewApi(http),
    pincodes: createPincodesApi(http),
  };
}

export type Apis = ReturnType<typeof createApis>;
