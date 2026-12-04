using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;

namespace Dekovino.Engagement.Domain.Enquiries;

public enum EnquiryStatus
{
    /// <summary>The portal's "Awaiting Client": the client has to reply.</summary>
    AwaitingClient = 0,
    Answered = 1,
    Closed = 2,
}

/// <summary>A customer's question to one client (tenant), optionally about a product. The client answers it.</summary>
public sealed class Enquiry : Entity, IAggregateRoot, IAuditableEntity, ITenantOwned
{
    public const int CodeMaxLength = 32;
    public const int SubjectMaxLength = 200;
    public const int TextMaxLength = 4000;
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

    public DateTimeOffset CreatedAtUtc { get; set; }

    public string? CreatedBy { get; set; }

    public DateTimeOffset? ModifiedAtUtc { get; set; }

    public string? ModifiedBy { get; set; }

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

    public void Close()
    {
        if (Status == EnquiryStatus.Closed)
        {
            throw new DomainException("The enquiry is already closed.", EngagementErrors.InvalidTransition);
        }

        Status = EnquiryStatus.Closed;
    }
}
