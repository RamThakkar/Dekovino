namespace Dekovino.BuildingBlocks.Security.Permissions;

/// <summary>
/// Central catalogue of permission strings. Permissions are the atomic unit of
/// authorization; roles are collections of permissions. Using constants (not
/// magic strings) keeps endpoints and the policy registry in sync at compile time.
/// <para>Naming convention: "{Module}.{Resource}.{Action}".</para>
/// </summary>
public static class Permissions
{
    /// <summary>
    /// Platform administration. Each screen has View (read), Add (create) and Edit
    /// (change, remove and status actions); endpoints require View plus the action's
    /// permission. These are the rights the User Management matrix grants.
    /// </summary>
    public static class SuperAdmin
    {
        /// <summary>Raw role and permission-override administration (Access Management API).</summary>
        public const string AccessManage = "SuperAdmin.Access.Manage";

        // clients
        public const string ClientsView = "SuperAdmin.Clients.View";
        public const string ClientsAdd = "SuperAdmin.Clients.Add";
        public const string ClientsEdit = "SuperAdmin.Clients.Edit";

        // dealers
        public const string DealersView = "SuperAdmin.Dealers.View";
        public const string DealersAdd = "SuperAdmin.Dealers.Add";
        public const string DealersEdit = "SuperAdmin.Dealers.Edit";

        // brands
        public const string BrandsView = "SuperAdmin.Brands.View";
        public const string BrandsAdd = "SuperAdmin.Brands.Add";
        public const string BrandsEdit = "SuperAdmin.Brands.Edit";

        // product categories
        public const string CategoriesView = "SuperAdmin.Categories.View";
        public const string CategoriesAdd = "SuperAdmin.Categories.Add";
        public const string CategoriesEdit = "SuperAdmin.Categories.Edit";

        // products
        public const string ProductsView = "SuperAdmin.Products.View";
        public const string ProductsAdd = "SuperAdmin.Products.Add";
        public const string ProductsEdit = "SuperAdmin.Products.Edit";

        // storefront banners
        public const string BannersView = "SuperAdmin.Banners.View";
        public const string BannersAdd = "SuperAdmin.Banners.Add";
        public const string BannersEdit = "SuperAdmin.Banners.Edit";

        // e-catalogues
        public const string CataloguesView = "SuperAdmin.Catalogues.View";
        public const string CataloguesAdd = "SuperAdmin.Catalogues.Add";
        public const string CataloguesEdit = "SuperAdmin.Catalogues.Edit";

        // promo codes
        public const string PromoCodesView = "SuperAdmin.PromoCodes.View";
        public const string PromoCodesAdd = "SuperAdmin.PromoCodes.Add";
        public const string PromoCodesEdit = "SuperAdmin.PromoCodes.Edit";

        // discounted ranges
        public const string DiscountedRangesView = "SuperAdmin.DiscountedRanges.View";
        public const string DiscountedRangesAdd = "SuperAdmin.DiscountedRanges.Add";
        public const string DiscountedRangesEdit = "SuperAdmin.DiscountedRanges.Edit";

        // package prices
        public const string PackagesView = "SuperAdmin.Packages.View";
        public const string PackagesAdd = "SuperAdmin.Packages.Add";
        public const string PackagesEdit = "SuperAdmin.Packages.Edit";

        // serviceable pincodes
        public const string PincodesView = "SuperAdmin.Pincodes.View";
        public const string PincodesAdd = "SuperAdmin.Pincodes.Add";
        public const string PincodesEdit = "SuperAdmin.Pincodes.Edit";

        // users (User Management)
        public const string UsersView = "SuperAdmin.Users.View";
        public const string UsersAdd = "SuperAdmin.Users.Add";
        public const string UsersEdit = "SuperAdmin.Users.Edit";

        // designer access
        public const string DesignersView = "SuperAdmin.Designers.View";
        public const string DesignersAdd = "SuperAdmin.Designers.Add";
        public const string DesignersEdit = "SuperAdmin.Designers.Edit";

        // client dashboard access grants
        public const string DashboardAccessView = "SuperAdmin.DashboardAccess.View";
        public const string DashboardAccessAdd = "SuperAdmin.DashboardAccess.Add";
        public const string DashboardAccessEdit = "SuperAdmin.DashboardAccess.Edit";

        // order console
        public const string OrdersView = "SuperAdmin.Orders.View";
        public const string OrdersAdd = "SuperAdmin.Orders.Add";
        public const string OrdersEdit = "SuperAdmin.Orders.Edit";

        // Payments & subscriptions (billing queue)
        public const string PaymentsView = "SuperAdmin.Payments.View";

        // custom design requests
        public const string DesignsView = "SuperAdmin.Designs.View";
        public const string DesignsAdd = "SuperAdmin.Designs.Add";
        public const string DesignsEdit = "SuperAdmin.Designs.Edit";

        // customer enquiries
        public const string EnquiriesView = "SuperAdmin.Enquiries.View";
        public const string EnquiriesAdd = "SuperAdmin.Enquiries.Add";
        public const string EnquiriesEdit = "SuperAdmin.Enquiries.Edit";

        // notification log
        public const string NotificationsView = "SuperAdmin.Notifications.View";
        public const string NotificationsAdd = "SuperAdmin.Notifications.Add";
        public const string NotificationsEdit = "SuperAdmin.Notifications.Edit";

        // Overview dashboard
        public const string OverviewView = "SuperAdmin.Overview.View";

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
