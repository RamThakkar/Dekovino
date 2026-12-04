using Dekovino.BuildingBlocks.Abstractions.Persistence;

namespace Dekovino.Marketing.Application;

/// <summary>Commits changes to the Marketing module's data.</summary>
public interface IMarketingUnitOfWork : IUnitOfWork;

/// <summary>Code kinds (configured under <c>Codes</c>) issued by this module.</summary>
public static class MarketingCodeKinds
{
    public const string PromoCode = "promo-code";
    public const string DiscountedRange = "discounted-range";
}
