using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Serviceability.Application;

namespace Dekovino.Serviceability.Infrastructure.Persistence;

internal sealed class ServiceabilityUnitOfWork(ServiceabilityDbContext context)
    : EfUnitOfWork<ServiceabilityDbContext>(context), IServiceabilityUnitOfWork;
