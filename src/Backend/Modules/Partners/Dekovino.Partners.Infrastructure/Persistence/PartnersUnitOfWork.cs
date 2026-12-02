using Dekovino.BuildingBlocks.Persistence.EFCore.UnitOfWork;
using Dekovino.Partners.Application;

namespace Dekovino.Partners.Infrastructure.Persistence;

internal sealed class PartnersUnitOfWork(PartnersDbContext context)
    : EfUnitOfWork<PartnersDbContext>(context), IPartnersUnitOfWork;
