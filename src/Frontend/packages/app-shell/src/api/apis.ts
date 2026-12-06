import {
  createAccessApi,
  createAuthApi,
  createBillingApi,
  createCatalogueApi,
  createClientPortalApi,
  createDesignerRequestsApi,
  createFilesApi,
  createMarketingApi,
  createMyNotificationsApi,
  createOverviewApi,
  createPartnersApi,
  createPincodesApi,
  type HttpClient,
} from '@dekovino/api-client';

/** Every endpoint module, built once on the app's HttpClient. Add a module here once. */
export function createApis(http: HttpClient) {
  return {
    http,
    auth: createAuthApi(http),
    billing: createBillingApi(http),
    access: createAccessApi(http),
    catalogue: createCatalogueApi(http),
    client: createClientPortalApi(http),
    designerRequests: createDesignerRequestsApi(http),
    files: createFilesApi(http),
    marketing: createMarketingApi(http),
    myNotifications: createMyNotificationsApi(http),
    overview: createOverviewApi(http),
    partners: createPartnersApi(http),
    pincodes: createPincodesApi(http),
  };
}

export type Apis = ReturnType<typeof createApis>;
