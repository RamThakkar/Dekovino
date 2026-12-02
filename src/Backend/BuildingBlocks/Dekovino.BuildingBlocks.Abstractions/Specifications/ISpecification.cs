using System.Linq.Expressions;

namespace Dekovino.BuildingBlocks.Abstractions.Specifications;

/// <summary>
/// A declarative, provider-agnostic description of a query: what to filter,
/// how to order, what to include, how to page, and how to project.
/// <para>
/// Specifications contain NO LINQ-to-provider logic themselves. They are turned
/// into an <see cref="IQueryable{T}"/> by an evaluator in the persistence layer
/// (see SpecificationEvaluator). This keeps the Application layer free of EF Core.
/// </para>
/// </summary>
/// <typeparam name="T">The entity being queried.</typeparam>
public interface ISpecification<T>
    where T : class
{
    /// <summary>Filter predicates, AND-combined by the evaluator.</summary>
    IReadOnlyList<Expression<Func<T, bool>>> Criteria { get; }

    /// <summary>Ordered list of sort rules (applied in sequence).</summary>
    IReadOnlyList<OrderExpression<T>> OrderExpressions { get; }

    /// <summary>Strongly-typed Include expressions for related entities.</summary>
    IReadOnlyList<Expression<Func<T, object?>>> Includes { get; }

    /// <summary>String-based ThenInclude chains (e.g. "Orders.Lines").</summary>
    IReadOnlyList<string> IncludeStrings { get; }

    /// <summary>Number of rows to skip (null = no paging).</summary>
    int? Skip { get; }

    /// <summary>Max number of rows to take (null = no paging).</summary>
    int? Take { get; }

    /// <summary>When true, the query is run with AsNoTracking().</summary>
    bool AsNoTracking { get; }

    /// <summary>When true, the evaluator issues AsSplitQuery() to avoid cartesian explosion.</summary>
    bool AsSplitQuery { get; }

    /// <summary>When true, global query filters (soft-delete/tenant) are ignored. Use with care.</summary>
    bool IgnoreQueryFilters { get; }
}

/// <summary>
/// A specification that also projects the entity to a read model
/// <typeparamref name="TResult"/> — used for optimized read paths.
/// </summary>
public interface ISpecification<T, TResult> : ISpecification<T>
    where T : class
{
    Expression<Func<T, TResult>>? Selector { get; }
}

/// <summary>A single ordering rule.</summary>
public sealed record OrderExpression<T>(
    Expression<Func<T, object?>> KeySelector,
    bool Descending);
