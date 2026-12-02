using Dekovino.BuildingBlocks.Abstractions.Persistence;

namespace Dekovino.Partners.Application;

/// <summary>Commits changes to the Partners module's data (clients, dealers).</summary>
public interface IPartnersUnitOfWork : IUnitOfWork;
