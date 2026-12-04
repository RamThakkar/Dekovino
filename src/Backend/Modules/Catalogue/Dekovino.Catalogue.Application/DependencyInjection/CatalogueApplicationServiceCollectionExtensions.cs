using Dekovino.Catalogue.Application.Brands;
using Dekovino.Catalogue.Application.Banners;
using Dekovino.Catalogue.Application.Categories;
using Dekovino.Catalogue.Application.Common;
using Dekovino.Catalogue.Application.ECatalogues;
using Dekovino.Catalogue.Application.Products;
using Dekovino.Catalogue.Application.Storefront;
using Dekovino.Catalogue.Contracts;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Dekovino.Catalogue.Application.DependencyInjection;

public static class CatalogueApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddCatalogueApplication(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<CatalogueOptions>()
            .Bind(configuration.GetSection(CatalogueOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddValidatorsFromAssemblyContaining<BrandService>(ServiceLifetime.Scoped, includeInternalTypes: true);
        services.AddScoped<CatalogueLookup>();
        services.AddScoped<ICataloguePlacements, CataloguePlacements>();
        services.AddScoped<CategoryService>();
        services.AddScoped<ProductService>();
        services.AddScoped<BannerService>();
        services.AddScoped<ECatalogueService>();
        services.AddScoped<BrandService>();
        services.AddScoped<IBrandDirectory>(sp => sp.GetRequiredService<BrandService>());
        services.AddScoped<StorefrontService>();
        services.AddScoped<IStoreCatalogue>(sp => sp.GetRequiredService<StorefrontService>());
        return services;
    }
}
