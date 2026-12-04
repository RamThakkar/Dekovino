using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Microsoft.EntityFrameworkCore;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Specifications;

/// <summary>
/// Translates a provider-agnostic <see cref="ISpecification{T}"/> into an EF Core
/// <see cref="IQueryable{T}"/>. This is the single place where specification
/// semantics meet EF Core, so query shaping stays consistent across every
/// repository and read handler.
/// </summary>
public static class SpecificationEvaluator
{
    /// <summary>
    /// Applies filters, includes, tracking/split/filter flags and ordering.
    /// Paging (Skip/Take) is intentionally NOT applied here — callers that need
    /// a total count apply the count before paging. Use <see cref="ApplyPaging{T}(IQueryable{T}, ISpecification{T})"/>
    /// to add Skip/Take after counting.
    /// </summary>
    public static IQueryable<T> GetQuery<T>(IQueryable<T> input, ISpecification<T> specification)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(specification);

        var query = input;

        if (specification.IgnoreQueryFilters)
        {
            query = query.IgnoreQueryFilters();
        }

        // Filters: AND-combined by chaining Where clauses.
        foreach (var criteria in specification.Criteria)
        {
            query = query.Where(criteria);
        }

        // Strongly-typed includes.
        query = specification.Includes.Aggregate(
            query,
            (current, include) => current.Include(include!));

        // String-based ThenInclude chains.
        query = specification.IncludeStrings.Aggregate(
            query,
            (current, include) => current.Include(include));

        if (specification.AsSplitQuery)
        {
            query = query.AsSplitQuery();
        }

        if (specification.AsNoTracking)
        {
            query = query.AsNoTracking();
        }

        // Ordering: first rule uses OrderBy, subsequent rules use ThenBy.
        if (specification.OrderExpressions.Count > 0)
        {
            IOrderedQueryable<T>? ordered = null;

            foreach (var order in specification.OrderExpressions)
            {
                if (ordered is null)
                {
                    ordered = order.Descending
                        ? query.OrderByDescending(order.KeySelector)
                        : query.OrderBy(order.KeySelector);
                }
                else
                {
                    ordered = order.Descending
                        ? ordered.ThenByDescending(order.KeySelector)
                        : ordered.ThenBy(order.KeySelector);
                }
            }

            query = ordered!;
        }

        return query;
    }

    /// <summary>Applies Skip/Take from the specification, if present.</summary>
    public static IQueryable<T> ApplyPaging<T>(IQueryable<T> query, ISpecification<T> specification)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(specification);
        EnsureOrderedWhenPaged(specification);

        if (specification.Skip is { } skip)
        {
            query = query.Skip(skip);
        }

        if (specification.Take is { } take)
        {
            query = query.Take(take);
        }

        return query;
    }

    /// <summary>Applies Skip/Take from a projecting specification to the projected query.</summary>
    public static IQueryable<TResult> ApplyPaging<T, TResult>(
        IQueryable<TResult> query,
        ISpecification<T, TResult> specification)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(specification);
        EnsureOrderedWhenPaged(specification);

        if (specification.Skip is { } skip)
        {
            query = query.Skip(skip);
        }

        if (specification.Take is { } take)
        {
            query = query.Take(take);
        }

        return query;
    }

    /// <summary>
    /// Skip/Take without ORDER BY returns rows in an undefined order, so pages can
    /// repeat or skip rows. Fail loudly instead of returning wrong pages.
    /// </summary>
    private static void EnsureOrderedWhenPaged<T>(ISpecification<T> specification)
        where T : class
    {
        if ((specification.Skip is not null || specification.Take is not null)
            && specification.OrderExpressions.Count == 0)
        {
            throw new InvalidOperationException(
                $"Specification '{specification.GetType().Name}' pages results but defines no order. " +
                "Add AddOrderBy(...) with a unique final key.");
        }
    }

    /// <summary>
    /// Builds the query and applies the projection selector for a projecting
    /// specification. Projection is applied last so EF Core can translate it to
    /// an efficient SELECT of only the needed columns.
    /// </summary>
    public static IQueryable<TResult> GetQuery<T, TResult>(
        IQueryable<T> input,
        ISpecification<T, TResult> specification)
        where T : class
    {
        ArgumentNullException.ThrowIfNull(specification);

        var query = GetQuery(input, (ISpecification<T>)specification);

        if (specification.Selector is null)
        {
            throw new InvalidOperationException(
                $"Projecting specification '{specification.GetType().Name}' must define a Selector.");
        }

        return query.Select(specification.Selector);
    }
}
