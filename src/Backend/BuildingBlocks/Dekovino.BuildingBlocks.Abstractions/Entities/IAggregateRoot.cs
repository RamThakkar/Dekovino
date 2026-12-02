namespace Dekovino.BuildingBlocks.Abstractions.Entities;

/// <summary>
/// Marks an entity as an aggregate root — the only kind of entity a repository
/// is allowed to load and persist directly. Enforced by architecture rules so
/// that invariants are always applied through the root.
/// </summary>
public interface IAggregateRoot;
