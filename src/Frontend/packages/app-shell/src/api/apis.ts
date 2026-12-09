import {
  createAccessApi,
  createAuthApi,
  createBillingApi,
  createCatalogueApi,
  createClientPortalApi,
  createCustomerApi,
  createDealerPortalApi,
  createDesignerRequestsApi,
  createFilesApi,
  createMarketingApi,
  createMyNotificationsApi,
  createNotificationsAdminApi,
  createOperationsApi,
  createOverviewApi,
  createPeopleApi,
  createPartnersApi,
  createPincodesApi,
  createSceneLibraryApi,
  createStoreApi,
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
    customer: createCustomerApi(http),
    dealer: createDealerPortalApi(http),
    designerRequests: createDesignerRequestsApi(http),
    files: createFilesApi(http),
    marketing: createMarketingApi(http),
    myNotifications: createMyNotificationsApi(http),
    notifications: createNotificationsAdminApi(http),
    operations: createOperationsApi(http),
    overview: createOverviewApi(http),
    people: createPeopleApi(http),
    partners: createPartnersApi(http),
    pincodes: createPincodesApi(http),
    scenes: createSceneLibraryApi(http),
    store: createStoreApi(http),
  };
}

export type Apis = ReturnType<typeof createApis>;
