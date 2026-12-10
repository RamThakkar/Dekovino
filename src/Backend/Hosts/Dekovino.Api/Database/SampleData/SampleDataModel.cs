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
    List<SampleNotice> Notices,
    List<SampleScene>? Scenes = null);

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

// File paths (Thumbnail, File, Image) are under the data set's files/ folder; without one a
// placeholder is generated (a coloured square, a one-page PDF).

internal sealed record SampleBrand(
    string Name, List<string> Categories, int ValidForDays, bool Activate, string Colour, List<SampleCatalogue> Catalogues, string? Thumbnail = null);

internal sealed record SampleCatalogue(string Name, string Category, string? File = null);

internal sealed record SampleDealer(
    string Name, string Mobile, string? Email, string? Code, string? Address, List<string> Brands, List<string> Pincodes, int? ValidForDays, string? Gst = null);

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
    string Colour,
    string? Image = null,
    string? Thumbnail = null);

internal sealed record SampleBanner(
    string Name, string? Description, string? Action, string? Link, int Sequence, int? ExpiresInDays, PublicationStatus Status, string Colour, string? Image = null);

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

internal sealed record SampleDesignRequest(
    string Title, string? Brief, string Customer, string? Mobile, string? Package, string? Designer, string? Status, string? Image = null);

internal sealed record SampleEnquiry(string Client, string Subject, string Question, string Customer, string? Mobile, string? Product, string? Reply);

/// <summary>A logged notice; <see cref="Client"/> (a client key) links it to that client's portal.</summary>
internal sealed record SampleNotice(string Kind, string Subject, string? RecipientName, string? Note, string? Client = null);

/// <summary>A visualizer room: its photo and the surfaces marked on it (points are 0..1 of the photo), published.</summary>
internal sealed record SampleScene(string Name, string RoomType, string Image, List<SampleHotspot> Hotspots);

internal sealed record SampleHotspot(string Id, string Name, string? SurfaceType, List<double[]> Points);
