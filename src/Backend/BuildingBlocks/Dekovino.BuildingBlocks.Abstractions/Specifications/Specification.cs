using System.Linq.Expressions;

namespace Dekovino.BuildingBlocks.Abstractions.Specifications;

/// <summary>
/// Base class for building specifications with a small, protected, fluent API.
/// Derive from this in the Application layer; the Infrastructure evaluator does
/// the rest. The build methods are protected so a specification is immutable
/// from the outside once constructed.
/// </summary>
public abstract class Specification<T> : ISpecification<T>
    where T : class
{
    private readonly List<Expression<Func<T, bool>>> _criteria = [];
    private readonly List<OrderExpression<T>> _orderExpressions = [];
    private readonly List<Expression<Func<T, object?>>> _includes = [];
    private readonly List<string> _includeStrings = [];

    public IReadOnlyList<Expression<Func<T, bool>>> Criteria => _criteria;

    public IReadOnlyList<OrderExpression<T>> OrderExpressions => _orderExpressions;

    public IReadOnlyList<Expression<Func<T, object?>>> Includes => _includes;

    public IReadOnlyList<string> IncludeStrings => _includeStrings;

    public int? Skip { get; private set; }

    public int? Take { get; private set; }

    public bool AsNoTracking { get; private set; }

    public bool AsSplitQuery { get; private set; }

    public bool IgnoreQueryFilters { get; private set; }

    protected void AddCriteria(Expression<Func<T, bool>> predicate)
    {
        ArgumentNullException.ThrowIfNull(predicate);
        _criteria.Add(predicate);
    }

    protected void AddOrderBy(Expression<Func<T, object?>> keySelector)
    {
        ArgumentNullException.ThrowIfNull(keySelector);
        _orderExpressions.Add(new OrderExpression<T>(keySelector, Descending: false));
    }

    protected void AddOrderByDescending(Expression<Func<T, object?>> keySelector)
    {
        ArgumentNullException.ThrowIfNull(keySelector);
        _orderExpressions.Add(new OrderExpression<T>(keySelector, Descending: true));
    }

    protected void AddInclude(Expression<Func<T, object?>> include)
    {
        ArgumentNullException.ThrowIfNull(include);
        _includes.Add(include);
    }

    protected void AddInclude(string includeString)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(includeString);
        _includeStrings.Add(includeString);
    }

    /// <summary>Applies 1-based paging. Page numbers below 1 are clamped to 1.</summary>
    protected void ApplyPaging(int pageNumber, int pageSize)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);

        var page = Math.Max(pageNumber, 1);
        Skip = (page - 1) * pageSize;
        Take = pageSize;
    }

    protected void ApplyNoTracking() => AsNoTracking = true;

    protected void ApplySplitQuery() => AsSplitQuery = true;

    protected void ApplyIgnoreQueryFilters() => IgnoreQueryFilters = true;
}

/// <summary>
/// Projecting specification base. Supply a <see cref="Selector"/> to shape the
/// result into a read model directly in SQL (no over-fetching).
/// </summary>
public abstract class Specification<T, TResult> : Specification<T>, ISpecification<T, TResult>
    where T : class
{
    public Expression<Func<T, TResult>>? Selector { get; private set; }

    protected void ApplySelector(Expression<Func<T, TResult>> selector)
    {
        ArgumentNullException.ThrowIfNull(selector);
        Selector = selector;
    }
}
