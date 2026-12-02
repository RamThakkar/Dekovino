using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Marketing.Application;

namespace Dekovino.Marketing.Infrastructure.Persistence;

internal sealed class MarketingUnitOfWork(MarketingDbContext context)
    : EfUnitOfWork<MarketingDbContext>(context), IMarketingUnitOfWork;
