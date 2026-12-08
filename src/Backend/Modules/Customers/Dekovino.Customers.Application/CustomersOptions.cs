using System.ComponentModel.DataAnnotations;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;

namespace Dekovino.Customers.Application;

/// <summary>Customer (end user) settings, bound from <c>Customers</c>.</summary>
public sealed class CustomersOptions
{
    public const string SectionName = "Customers";

    /// <summary>The role customer accounts get; its permissions come from <c>Access:CustomerRole</c>.</summary>
    [Required]
    public string Role { get; set; } = "Customer";

    /// <summary>The terms and conditions version a new customer accepts (stored with the account).</summary>
    [Required]
    [MaxLength(32)]
    public string TermsVersion { get; set; } = "2026-10";

    [Range(1, 50)]
    public int MaxAddresses { get; set; } = 10;

    [Range(1, 1000)]
    public int MaxWishlistItems { get; set; } = 200;

    public OtpOptions Otp { get; set; } = new();

    /// <summary>Notice kind (to Admin) of "Share feedback".</summary>
    [Required]
    public string FeedbackKind { get; set; } = "customer-feedback";

    /// <summary>Notice kind (to Admin) of a data-protection request (a copy of my data, delete my account).</summary>
    [Required]
    public string DataRequestKind { get; set; } = "customer-data-request";
}

/// <summary>One-time sign-in codes (<c>Customers:Otp</c>).</summary>
public sealed class OtpOptions
{
    /// <summary>Digits per code (4-8).</summary>
    public int Length { get; set; } = 6;

    /// <summary>How long a code works (1-30 minutes).</summary>
    public int ExpiryMinutes { get; set; } = 5;

    /// <summary>Wrong codes allowed before a new code is needed (1-10).</summary>
    public int MaxAttempts { get; set; } = 5;

    /// <summary>Wait before another code can be sent to the same number (0-600 seconds).</summary>
    public int ResendSeconds { get; set; } = 30;

    /// <summary>Most codes sent to one number per hour (1-50).</summary>
    public int MaxPerHour { get; set; } = 5;

    /// <summary><c>Sms</c> or <c>WhatsApp</c>.</summary>
    public MessageChannel Channel { get; set; } = MessageChannel.Sms;

    /// <summary>Message text; <c>{code}</c> and <c>{minutes}</c> are filled in. For SMS in India it must match the DLT template.</summary>
    public string Message { get; set; } = "{code} is your Dekovino verification code. It expires in {minutes} minutes. Do not share it.";

    /// <summary>WhatsApp: the approved authentication template (the code is its one parameter).</summary>
    public string? WhatsAppTemplate { get; set; }

    /// <summary>
    /// SMS: the DLT template of the code message. MSG91: its flow id (variables <c>var1</c> = the
    /// code, <c>var2</c> = the minutes); Gupshup: its DLT template id. Empty = the SMS
    /// provider's default (<c>Messaging:Sms:Msg91:FlowId</c> or <c>Messaging:Sms:DltTemplateId</c>).
    /// </summary>
    public string? SmsTemplate { get; set; }

    /// <summary>
    /// Development and automated tests only: every code is this value. Startup fails if it is set
    /// in any other environment.
    /// </summary>
    public string? FixedCode { get; set; }
}

/// <summary>Commits changes to the Customers module's data.</summary>
public interface ICustomersUnitOfWork : IUnitOfWork;
