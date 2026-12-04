using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Catalogue.Application;

namespace Dekovino.Catalogue.Infrastructure.Persistence;

internal sealed class CatalogueUnitOfWork(CatalogueDbContext context)
    : EfUnitOfWork<CatalogueDbContext>(context), ICatalogueUnitOfWork;
