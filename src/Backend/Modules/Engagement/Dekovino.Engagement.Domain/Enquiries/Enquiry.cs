using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Engagement.Domain.Enquiries;

public enum EnquiryStatus
{
    /// <summary>The portal's "Awaiting Client": the client has to reply.</summary>
    AwaitingClient = 0,
    Answered = 1,
    Closed = 2,

    /// <summary>The client has opened it and is looking into it (the portal's "In review"); still waiting for the answer.</summary>
    InReview = 3,
}

/// <summary>A customer's question to one client (tenant), optionally about a product. The client answers it.</summary>
public sealed class Enquiry : AuditableAggregate, ITenantOwned
{
    public const int CodeMaxLength = 32;
    public const int SubjectMaxLength = 200;
    public const int TextMaxLength = 4000;
    /// <summary>What a customer may type in an enquiry (answers and the stored column keep the larger limit).</summary>
    public const int CustomerQuestionMaxLength = 2000;
    public const int NameMaxLength = 200;

    private Enquiry()
    {
        Code = string.Empty;
        Subject = string.Empty;
        Question = string.Empty;
        CustomerName = string.Empty;
    }

    public Guid TenantId { get; set; }

    public Guid ClientId => TenantId;

    public string Code { get; private set; }

    public string Subject { get; private set; }

    public string Question { get; private set; }

    public string CustomerName { get; private set; }

    public string? CustomerMobile { get; private set; }

    public Guid? ProductId { get; private set; }

    /// <summary>The customer account that asked in the customer app; null when entered by staff.</summary>
    public Guid? CustomerUserId { get; private set; }

    public EnquiryStatus Status { get; private set; }

    public string? Answer { get; private set; }

    public DateTimeOffset RaisedAtUtc { get; private set; }

    public DateTimeOffset? AnsweredAtUtc { get; private set; }

    public bool IsOpen => Status != EnquiryStatus.Closed;

    public static Enquiry Raise(
        string code, Guid clientId, string subject, string question, string customerName, string? customerMobile, Guid? productId, DateTimeOffset now,
        Guid? customerUserId = null)
    {
        if (clientId == Guid.Empty)
        {
            throw new DomainException("An enquiry must be for a client.", EngagementErrors.RequiredField);
        }

        return new Enquiry
        {
            Id = Guid.CreateVersion7(),
            TenantId = clientId,
            Code = EngagementErrors.Required(code, CodeMaxLength, "Code"),
            Subject = EngagementErrors.Required(subject, SubjectMaxLength, "Subject"),
            Question = EngagementErrors.Required(question, TextMaxLength, "Question"),
            CustomerName = EngagementErrors.Required(customerName, NameMaxLength, "Customer name"),
            CustomerMobile = EngagementErrors.Optional(customerMobile, 20, "Customer mobile"),
            ProductId = productId,
            CustomerUserId = customerUserId,
            Status = EnquiryStatus.AwaitingClient,
            RaisedAtUtc = now,
        };
    }

    public void Reply(string answer, DateTimeOffset now)
    {
        if (Status == EnquiryStatus.Closed)
        {
            throw new DomainException("The enquiry is closed.", EngagementErrors.InvalidTransition);
        }

        Answer = EngagementErrors.Required(answer, TextMaxLength, "Answer");
        AnsweredAtUtc = now;
        Status = EnquiryStatus.Answered;
    }

    /// <summary>The client has started looking at a new enquiry. Anything but a new enquiry is left as it is.</summary>
    public void MarkInReview()
    {
        if (Status == EnquiryStatus.AwaitingClient)
        {
            Status = EnquiryStatus.InReview;
        }
    }

    public void Close()
    {
        if (Status == EnquiryStatus.Closed)
        {
            throw new DomainException("The enquiry is already closed.", EngagementErrors.InvalidTransition);
        }

        Status = EnquiryStatus.Closed;
    }
}
