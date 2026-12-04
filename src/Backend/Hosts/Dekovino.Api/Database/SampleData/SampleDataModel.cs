using Dekovino.Access.Application.Users;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Catalogue.Domain;
using Dekovino.Marketing.Domain.Promotions;
using Dekovino.Ordering.Domain.Orders;

namespace Dekovino.Api.Database.SampleData;

// Shape of sample-data.json. Dates are relative to today (business calendar) so
// the data stays valid whenever it is loaded. Records reference each other by
// readable keys (client key, brand name, design code, dealer mobile, email).

internal sealed record SampleData(
    List<SampleCategory> Categories,
    List<SamplePincode> Pincodes,
    List<SampleClient> Clients,
    List<SampleBanner> Banners,
    List<SamplePackage> Packages,
    List<SamplePromotion> Promotions,
    List<SampleUser> Users,
    List<SampleDesigner> Designers,
    List<SampleDashboardGrant> DashboardGrants,
    List<SampleOrder> Orders,
    List<SampleDesignRequest> DesignRequests,
    List<SampleEnquiry> Enquiries,
    List<SampleNotice> Notices);

internal sealed record SampleCategory(string Slug, string Name);

internal sealed record SamplePincode(string Code, string Region, bool Serviceable);

internal sealed record SampleClient(
    string Key,
    string Name,
    string Email,
    string? Gst,
    string? EnquiryMobile,
    string? SalesMobile,
    int OnboardedDaysAgo,
    int? ValidForDays,
    bool WithIdProof,
    List<SampleBrand> Brands,
    List<SampleDealer> Dealers,
    List<SampleProduct> Products);

internal sealed record SampleBrand(string Name, List<string> Categories, int ValidForDays, bool Activate, string Colour, List<SampleCatalogue> Catalogues);

internal sealed record SampleCatalogue(string Name, string Category);

internal sealed record SampleDealer(
    string Name, string Mobile, string? Email, string? Code, string? Address, List<string> Brands, List<string> Pincodes, int? ValidForDays);

internal sealed record SampleProduct(
    string Name,
    string DesignCode,
    string Brand,
    string Category,
    string? Catalogue,
    string? Group,
    string? Description,
    string? Dimensions,
    List<string>? Finishes,
    int? Quantity,
    DiscountType? DiscountType,
    decimal? DiscountValue,
    PublicationStatus Status,
    string Colour);

internal sealed record SampleBanner(
    string Name, string? Description, string? Action, string? Link, int Sequence, int? ExpiresInDays, PublicationStatus Status, string Colour);

internal sealed record SamplePackage(string Name, string? Description, decimal Price, int ValidityDays);

internal sealed record SamplePromotion(
    PromotionKind Kind,
    string Client,
    string Name,
    DiscountType DiscountType,
    decimal DiscountValue,
    int ValidForDays,
    string? Condition,
    string Product,
    string? Catalogue);

/// <summary>Reference: "client:&lt;key&gt;", "dealer:&lt;mobile&gt;" or an employee id.</summary>
internal sealed record SampleUser(string Name, string Role, string Reference, string Email, string WhatsApp, List<ModuleAccessInput> Modules);

internal sealed record SampleDesigner(string Name, string EmployeeId, string? Email, string? WhatsApp, List<string> WorkAreas);

internal sealed record SampleDashboardGrant(string UserEmail, string Dashboard, int ValidForDays);

internal sealed record SampleOrder(
    string Client,
    OrderRoute Route,
    string? Dealer,
    string Product,
    int Quantity,
    string Customer,
    string? Mobile,
    string Address,
    string Pincode,
    decimal? Total,
    List<OrderStatus>? Steps);

internal sealed record SampleDesignRequest(string Title, string? Brief, string Customer, string? Mobile, string? Package, string? Designer, string? Status);

internal sealed record SampleEnquiry(string Client, string Subject, string Question, string Customer, string? Mobile, string? Product, string? Reply);

/// <summary>A logged notice; <see cref="Client"/> (a client key) links it to that client's portal.</summary>
internal sealed record SampleNotice(string Kind, string Subject, string? RecipientName, string? Note, string? Client = null);
