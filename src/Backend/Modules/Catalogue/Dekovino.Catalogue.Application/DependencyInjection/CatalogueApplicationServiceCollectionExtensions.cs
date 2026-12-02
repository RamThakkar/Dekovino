using Dekovino.Catalogue.Application.Brands;
using Dekovino.Catalogue.Application.Categories;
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
        services.AddScoped<CategoryService>();
        services.AddScoped<BrandService>();
        services.AddScoped<IBrandDirectory>(sp => sp.GetRequiredService<BrandService>());
        return services;
    }
}
