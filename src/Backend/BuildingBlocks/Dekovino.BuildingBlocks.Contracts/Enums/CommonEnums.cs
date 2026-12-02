namespace Dekovino.BuildingBlocks.Contracts.Enums;

/// <summary>
/// Cross-module enums. These represent platform-wide value sets referenced by
/// more than one bounded context (Super Admin oversees orders/approvals/
/// settlements; Dealer/Client/End-user also read them). Module-specific enums
/// stay in their own domain.
/// </summary>

public enum ApprovalStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2,
}

public enum OrderStatus
{
    Draft = 0,
    Placed = 1,
    Confirmed = 2,
    Dispatched = 3,
    Delivered = 4,
    Cancelled = 5,
    Returned = 6,
}

public enum SettlementStatus
{
    Pending = 0,
    Processing = 1,
    Settled = 2,
    Failed = 3,
}

/// <summary>Which business application a user/action belongs to.</summary>
public enum ApplicationArea
{
    SuperAdmin = 1,
    Client = 2,
    Dealer = 3,
    Designer = 4,
    EndUser = 5,
}
