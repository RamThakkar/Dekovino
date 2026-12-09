using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using Dekovino.Access.Application.Dashboards;
using Dekovino.Access.Application.Designers;
using Dekovino.Access.Application.Users;
using Dekovino.Billing.Application.Packages;
using Dekovino.BuildingBlocks.Abstractions.Storage;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Identity.Entities;
using Dekovino.BuildingBlocks.Identity.Options;
using Dekovino.BuildingBlocks.Identity.Services;
using Dekovino.BuildingBlocks.Security.Permissions;
using Dekovino.Catalogue.Application;
using Dekovino.Catalogue.Application.Banners;
using Dekovino.Catalogue.Application.Brands;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Application.ECatalogues;
using Dekovino.Catalogue.Application.Products;
using Dekovino.Engagement.Application;
using Dekovino.Engagement.Application.Designs;
using Dekovino.Engagement.Application.Enquiries;
using Dekovino.Engagement.Domain.Designs;
using Dekovino.Marketing.Application.Promotions;
using Dekovino.Notifications.Application;
using Dekovino.Ordering.Application.Orders;
using Dekovino.Partners.Application;
using Dekovino.Partners.Application.Clients;
using Dekovino.Partners.Application.Dealers;
using Dekovino.Serviceability.Application.Pincodes;
using Dekovino.Serviceability.Application.Pincodes.Contracts;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace Dekovino.Api.Database.SampleData;

/// <summary>
/// Loads <c>Database/SampleData/sample-data.json</c> into an empty database (development,
/// CI and the staging server) so every screen has data to try. It calls the same use-case
/// services (and validators) the API uses, signed in as the seed Super Administrator, so
/// sample data obeys every business rule and is audited.
/// <para>
/// Runs with <c>Database:SeedSampleData=true</c>, never in Production, and only when no
/// client exists yet. Sample accounts use <c>SampleData:Password</c>. Files (thumbnails,
/// product images, PDFs) are generated and uploaded to the configured storage (S3 on AWS).
/// The staging logins are listed in docs/guides/staging-logins.md.
/// </para>
/// </summary>
public static partial class SampleDataSeeder
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        ReadCommentHandling = JsonCommentHandling.Skip,
    };

    public static async Task SeedSampleDataAsync(this WebApplication app)
    {
        ArgumentNullException.ThrowIfNull(app);
        if (app.Environment.IsProduction() || !app.Configuration.GetValue<bool>("Database:SeedSampleData"))
        {
            return;
        }

        var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Dekovino.SampleData");
        var password = app.Configuration["SampleData:Password"];
        if (string.IsNullOrWhiteSpace(password))
        {
            LogSkipped(logger, "SampleData:Password is not set");
            return;
        }

        var path = Path.Combine(AppContext.BaseDirectory, "Database", "SampleData", "sample-data.json");
        await using var file = File.OpenRead(path);
        var data = await JsonSerializer.DeserializeAsync<SampleData>(file, Json).ConfigureAwait(false)
            ?? throw new InvalidOperationException($"{path} is empty.");

        // Act as the seed Super Administrator: platform scope and every permission.
        var admin = await FindSeedAdminAsync(app.Services).ConfigureAwait(false);
        if (admin is null)
        {
            LogSkipped(logger, "the seed admin does not exist (set IdentityTokens:SeedAdminPassword)");
            return;
        }

        // ICurrentUser reads the principal from IHttpContextAccessor (an AsyncLocal) once,
        // when it is created. So set the principal here, in this method (a value set inside
        // a called async method doesn't flow back), and only then create the scope.
        var accessor = app.Services.GetRequiredService<IHttpContextAccessor>();
        var context = new DefaultHttpContext { User = SeedAdminPrincipal(admin.Value) };
        accessor.HttpContext = context;
        try
        {
            using var scope = app.Services.CreateScope();
            var services = scope.ServiceProvider;
            context.RequestServices = services;

            var clients = services.GetRequiredService<ClientService>();
            if ((await clients.SearchAsync(new SearchClientsQuery(null, null, 1, 1)).ConfigureAwait(false)).TotalCount > 0)
            {
                LogSkipped(logger, "the database already has clients");
                return;
            }

            // Categories are created first, so any earlier run (complete or not) leaves some.
            if ((await services.GetRequiredService<CategoryService>().ListAsync(includeInactive: true).ConfigureAwait(false)).Count > 0)
            {
                LogIncomplete(logger);
                return;
            }

            var seeder = new Run(services, admin.Value, password);
            try
            {
                await seeder.ExecuteAsync(data).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                // Each step commits on its own, so a failure leaves part of the data behind.
                LogFailed(logger, ex);
                throw;
            }

            LogSeeded(logger, data.Clients.Count, seeder.ProductCount, data.Orders.Count);
        }
        finally
        {
            accessor.HttpContext = null;
        }
    }

    private static async Task<Guid?> FindSeedAdminAsync(IServiceProvider root)
    {
        using var scope = root.CreateScope();
        var options = scope.ServiceProvider.GetRequiredService<IOptions<IdentityTokenOptions>>().Value;
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var admin = await users.FindByEmailAsync(options.SeedAdminEmail).ConfigureAwait(false);
        return admin?.Id;
    }

    private static ClaimsPrincipal SeedAdminPrincipal(Guid adminId)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, adminId.ToString()),
            new(ClaimTypes.Name, "Sample data"),
        };
        claims.AddRange(PermissionCatalogue.GetAll().Select(p => new Claim(Permissions.ClaimType, p.Name)));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, authenticationType: "SampleData"));
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Sample data skipped: {Reason}.")]
    private static partial void LogSkipped(ILogger logger, string reason);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Sample data skipped: the database has categories but no clients, so an earlier load stopped partway. Drop the database (and delete the local storage folder) and start again to load it fully.")]
    private static partial void LogIncomplete(ILogger logger);

    [LoggerMessage(Level = LogLevel.Critical, Message = "Sample data failed to load; the database now holds part of it. Fix the error, drop the database and start again.")]
    private static partial void LogFailed(ILogger logger, Exception exception);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sample data loaded: {Clients} clients, {Products} products, {Orders} orders.")]
    private static partial void LogSeeded(ILogger logger, int clients, int products, int orders);

    /// <summary>One seeding run: creates records in dependency order and remembers their ids.</summary>
    private sealed class Run(IServiceProvider services, Guid adminId, string password)
    {
        private readonly Dictionary<string, Guid> _categories = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, (Guid Id, string Code)> _clients = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<(Guid Client, string Brand), Guid> _brands = [];
        private readonly Dictionary<(Guid Client, string Catalogue), Guid> _catalogues = [];
        private readonly Dictionary<(Guid Client, string DesignCode), ProductDto> _products = [];
        private readonly Dictionary<string, (Guid Id, string Code)> _dealers = new(StringComparer.Ordinal);
        private readonly Dictionary<string, Guid> _users = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Guid> _designers = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Guid> _packages = new(StringComparer.OrdinalIgnoreCase);

        private DateOnly Today => S<IBusinessCalendar>().Today;

        public int ProductCount => _products.Count;

        public async Task ExecuteAsync(SampleData data)
        {
            var order = 0;
            foreach (var c in data.Categories)
            {
                var dto = await S<CategoryService>().CreateAsync(Valid(new CreateCategoryRequest(c.Name, c.Slug, order += 10))).ConfigureAwait(false);
                _categories[c.Slug] = dto.Id;
            }

            foreach (var p in data.Pincodes)
            {
                await S<IPincodeService>().RegisterAsync(Valid(new RegisterPincodeRequest(p.Code, p.Region, p.Serviceable))).ConfigureAwait(false);
            }

            foreach (var client in data.Clients)
            {
                await SeedClientAsync(client).ConfigureAwait(false);
            }

            foreach (var b in data.Banners)
            {
                var image = await StageAsync(S<IOptions<CatalogueOptions>>().Value.BannerImagePurpose, SampleFiles.Png(b.Colour, 1200, 400), $"{b.Name}.png").ConfigureAwait(false);
                await S<BannerService>().CreateAsync(Valid(new SaveBannerRequest(
                    b.Name, b.Description, b.Action, b.Link, b.Sequence, b.ExpiresInDays is { } d ? Today.AddDays(d) : null, b.Status, image))).ConfigureAwait(false);
            }

            foreach (var p in data.Packages)
            {
                var dto = await S<PackageService>().CreateAsync(Valid(new SavePackageRequest(p.Name, p.Description, p.Price, p.ValidityDays))).ConfigureAwait(false);
                _packages[p.Name] = dto.Id;
            }

            foreach (var p in data.Promotions)
            {
                var clientId = _clients[p.Client].Id;
                var product = _products[(clientId, p.Product)];
                await S<PromotionService>().CreateAsync(p.Kind, Valid(new SavePromotionRequest(
                    clientId, p.Name, p.DiscountType, p.DiscountValue, Today.AddDays(p.ValidForDays), p.Condition,
                    product.Category!.Id, product.Brand!.Id, product.Id,
                    p.Catalogue is null ? null : _catalogues[(clientId, p.Catalogue)]))).ConfigureAwait(false);
            }

            foreach (var u in data.Users)
            {
                var reference = u.Reference.StartsWith("client:", StringComparison.Ordinal) ? _clients[u.Reference[7..]].Code
                    : u.Reference.StartsWith("dealer:", StringComparison.Ordinal) ? _dealers[u.Reference[7..]].Code
                    : u.Reference;
                var dto = await S<UserManagementService>().CreateAsync(Valid(new CreateUserRequest(
                    u.Name, u.Role, reference, u.Email, u.WhatsApp, password, u.Modules))).ConfigureAwait(false);
                _users[u.Email] = dto.Id;
            }

            foreach (var d in data.Designers)
            {
                var dto = await S<DesignerAccessService>().CreateAsync(Valid(new SaveDesignerRequest(
                    d.Name, d.EmployeeId, d.WhatsApp, d.Email, d.WorkAreas, d.Email is null ? null : password))).ConfigureAwait(false);
                _designers[d.EmployeeId] = dto.Id;
            }

            foreach (var g in data.DashboardGrants)
            {
                await S<DashboardAccessService>().CreateAsync(Valid(new CreateDashboardGrantRequest(
                    _users[g.UserEmail], g.Dashboard, Today.AddDays(g.ValidForDays)))).ConfigureAwait(false);
            }

            foreach (var o in data.Orders)
            {
                await SeedOrderAsync(o).ConfigureAwait(false);
            }

            foreach (var d in data.DesignRequests)
            {
                await SeedDesignRequestAsync(d).ConfigureAwait(false);
            }

            foreach (var e in data.Enquiries)
            {
                var clientId = _clients[e.Client].Id;
                var enquiry = await S<EnquiryService>().RaiseAsync(Valid(new RaiseEnquiryRequest(
                    clientId, e.Subject, e.Question, e.Customer, e.Mobile, e.Product is null ? null : _products[(clientId, e.Product)].Id))).ConfigureAwait(false);
                if (e.Reply is not null)
                {
                    await S<EnquiryService>().ReplyAsync(enquiry.Id, Valid(new ReplyEnquiryRequest(e.Reply))).ConfigureAwait(false);
                }
            }

            foreach (var n in data.Notices)
            {
                var client = n.Client is null ? (Guid?)null : _clients[n.Client].Id;
                await S<NoticeService>().LogAsync(Valid(new LogRequest(
                    n.Kind, n.Subject, n.RecipientName, client is null ? null : NoticeService.ClientRelatedType, client, n.Note))).ConfigureAwait(false);
            }
        }

        private async Task SeedClientAsync(SampleClient c)
        {
            var partners = S<IOptions<PartnersOptions>>().Value;
            var idProof = c.WithIdProof
                ? await StageAsync(partners.ClientIdProofPurpose, SampleFiles.Png("#5B6770"), $"{c.Key}-id-proof.png").ConfigureAwait(false)
                : null;

            var onboarded = Today.AddDays(-c.OnboardedDaysAgo);
            var client = await S<ClientService>().OnboardAsync(Valid(new OnboardClientRequest(
                c.Name, c.Email, c.Gst, c.EnquiryMobile, c.SalesMobile, onboarded,
                c.ValidForDays is { } days ? Today.AddDays(days) : null, password, idProof))).ConfigureAwait(false);
            _clients[c.Key] = (client.Id, client.Code);

            var catalogue = S<IOptions<CatalogueOptions>>().Value;
            foreach (var b in c.Brands)
            {
                var thumbnail = await StageAsync(catalogue.BrandThumbnailPurpose, SampleFiles.Png(b.Colour), $"{b.Name}.png").ConfigureAwait(false);
                var brand = await S<BrandService>().RegisterAsync(client.Id, Valid(new RegisterBrandRequest(
                    b.Name, b.Categories.Select(s => _categories[s]).ToList(), onboarded, Today.AddDays(b.ValidForDays), thumbnail))).ConfigureAwait(false);
                _brands[(client.Id, b.Name)] = brand.Id;

                if (b.Activate)
                {
                    await S<BrandService>().ActivateAsync(brand.Id, Valid(new ActivateBrandRequest(Today.AddDays(b.ValidForDays)))).ConfigureAwait(false);
                }

                foreach (var cat in b.Catalogues)
                {
                    var pdf = await StageAsync(catalogue.ECataloguePurpose, SampleFiles.Pdf(cat.Name), $"{cat.Name}.pdf", "application/pdf").ConfigureAwait(false);
                    var created = await S<ECatalogueService>().UploadAsync(client.Id, Valid(new UploadECatalogueRequest(
                        _categories[cat.Category], brand.Id, pdf, cat.Name))).ConfigureAwait(false);
                    _catalogues[(client.Id, cat.Name)] = created.Id;
                }
            }

            foreach (var d in c.Dealers)
            {
                var dealer = await S<DealerService>().OnboardAsync(client.Id, Valid(new OnboardDealerRequest(
                    d.Name, d.Mobile, d.Email, d.Code, d.Address, null,
                    d.Brands.Select(n => _brands[(client.Id, n)]).ToList(), d.Pincodes, onboarded,
                    d.ValidForDays is { } days2 ? Today.AddDays(days2) : null, password, null))).ConfigureAwait(false);
                _dealers[d.Mobile] = (dealer.Id, dealer.Code);
            }

            foreach (var p in c.Products)
            {
                var image = await StageAsync(catalogue.ProductImagePurpose, SampleFiles.Png(p.Colour, 600, 600), $"{p.DesignCode}.png").ConfigureAwait(false);
                var product = await S<ProductService>().CreateAsync(client.Id, Valid(new SaveProductRequest(
                    _categories[p.Category], _brands[(client.Id, p.Brand)], p.Catalogue is null ? null : _catalogues[(client.Id, p.Catalogue)],
                    p.Name, p.DesignCode, p.Group, p.Description, p.Dimensions, p.Finishes, p.Quantity, p.DiscountType, p.DiscountValue,
                    p.Status, image, null))).ConfigureAwait(false);
                _products[(client.Id, p.DesignCode)] = product;
            }
        }

        private async Task SeedOrderAsync(SampleOrder o)
        {
            var clientId = _clients[o.Client].Id;
            var orders = S<OrderService>();
            var placed = await orders.PlaceAsync(Valid(new PlaceOrderRequest(
                clientId, o.Route, o.Dealer is null ? null : _dealers[o.Dealer].Id, _products[(clientId, o.Product)].Id,
                o.Quantity, o.Customer, o.Mobile, o.Address, o.Pincode, o.Total))).ConfigureAwait(false);

            foreach (var step in o.Steps ?? [])
            {
                await orders.ChangeStatusAsync(placed.Summary.Id, Valid(new ChangeOrderStatusRequest(step, "Sample data"))).ConfigureAwait(false);
            }
        }

        private async Task SeedDesignRequestAsync(SampleDesignRequest d)
        {
            var designs = S<DesignRequestService>();
            var reference = await StageAsync(
                S<IOptions<EngagementOptions>>().Value.DesignReferencePurpose, SampleFiles.Png("#C9B79C"), $"{d.Title}.png").ConfigureAwait(false);
            var request = await designs.RaiseAsync(Valid(new RaiseDesignRequest(
                d.Title, d.Brief, d.Customer, d.Mobile, d.Package is null ? null : _packages[d.Package], reference))).ConfigureAwait(false);

            if (d.Designer is not null)
            {
                await designs.AssignAsync(request.Id, Valid(new AssignDesignerRequest(_designers[d.Designer]))).ConfigureAwait(false);
            }

            if (d.Status is not null && Enum.TryParse<DesignRequestStatus>(d.Status, out var status) && status != DesignRequestStatus.Assigned)
            {
                await designs.ChangeStatusAsync(request.Id, Valid(new ChangeDesignStatusRequest(status))).ConfigureAwait(false);
            }
        }

        private async Task<string> StageAsync(string purpose, byte[] bytes, string fileName, string contentType = "image/png")
        {
            using var stream = new MemoryStream(bytes);
            return await S<IFileStorageService>().StageUploadAsync(purpose, stream, fileName, contentType, adminId.ToString()).ConfigureAwait(false);
        }

        /// <summary>Runs the request's validator, as the endpoint filter would.</summary>
        private T Valid<T>(T request)
            where T : class
        {
            services.GetService<IValidator<T>>()?.ValidateAndThrow(request);
            return request;
        }

        private T S<T>()
            where T : notnull => services.GetRequiredService<T>();
    }
}
