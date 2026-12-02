namespace Dekovino.BuildingBlocks.Security.Permissions;

/// <summary>
/// Central catalogue of permission strings. Permissions are the atomic unit of
/// authorization; roles are collections of permissions. Using constants (not
/// magic strings) keeps endpoints and the policy registry in sync at compile time.
/// <para>Naming convention: "{Module}.{Resource}.{Action}".</para>
/// </summary>
public static class Permissions
{
    public static class SuperAdmin
    {
        public const string AccessManage = "SuperAdmin.Access.Manage";
        public const string PincodesManage = "SuperAdmin.Pincodes.Manage";
        public const string PincodesRead = "SuperAdmin.Pincodes.Read";
        public const string ClientsManage = "SuperAdmin.Clients.Manage";
        public const string DealersManage = "SuperAdmin.Dealers.Manage";
        public const string BrandsManage = "SuperAdmin.Brands.Manage";
        public const string CategoriesManage = "SuperAdmin.Categories.Manage";
        public const string ProductsManage = "SuperAdmin.Products.Manage";
        public const string BannersManage = "SuperAdmin.Banners.Manage";
        public const string CataloguesManage = "SuperAdmin.Catalogues.Manage";
        public const string PromoCodesManage = "SuperAdmin.PromoCodes.Manage";
        public const string DiscountedRangesManage = "SuperAdmin.DiscountedRanges.Manage";
        public const string PricingManage = "SuperAdmin.Pricing.Manage";
        public const string SettlementsManage = "SuperAdmin.Settlements.Manage";

        /// <summary>
        /// Work across all tenants (clients). Grants platform scope: tenant-owned
        /// data is not filtered to the caller's tenant. Platform staff only.
        /// </summary>
        public const string TenantsAccessAll = "SuperAdmin.Tenants.AccessAll";
    }

    public static class Client
    {
        public const string CatalogueManage = "Client.Catalogue.Manage";
        public const string OrdersRead = "Client.Orders.Read";
        public const string InvoicesRead = "Client.Invoices.Read";
    }

    public static class Dealer
    {
        public const string CatalogueRead = "Dealer.Catalogue.Read";
        public const string OrdersProcess = "Dealer.Orders.Process";
        public const string DispatchManage = "Dealer.Dispatch.Manage";
    }

    public static class Designer
    {
        public const string DesignsManage = "Designer.Designs.Manage";
        public const string WorkQueueRead = "Designer.WorkQueue.Read";
    }

    public static class EndUser
    {
        public const string CartManage = "EndUser.Cart.Manage";
        public const string OrdersRead = "EndUser.Orders.Read";
    }

    /// <summary>Claim type used to carry permissions in the access token.</summary>
    public const string ClaimType = "permission";
}
