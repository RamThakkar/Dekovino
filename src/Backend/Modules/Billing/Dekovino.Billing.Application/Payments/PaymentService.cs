using Dekovino.Billing.Application.Invoices;
using Dekovino.Billing.Contracts;
using Dekovino.Billing.Domain;
using Dekovino.Billing.Domain.Payments;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Paging;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.BuildingBlocks.Payments;
using Dekovino.Customers.Contracts;
using FluentValidation;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Billing.Application.Payments;

public sealed record PaymentDto(
    Guid Id,
    string Code,
    string Purpose,
    Guid RelatedId,
    string Reference,
    decimal Amount,
    string Currency,
    PaymentStatus Status,
    string Gateway,
    string? Method,
    string? FailureReason,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? PaidAtUtc,
    string? CustomerName = null);

/// <summary>What the gateway's checkout returned to the app (order, payment and signature).</summary>
public sealed record VerifyPaymentRequest(string GatewayOrderId, string GatewayPaymentId, string Signature);

/// <summary>All paid online payments: how many, and the amount collected (Super Admin's summary).</summary>
public sealed record PaymentSummaryDto(int PaidCount, decimal Collected, string Currency);

public sealed record SearchPaymentsQuery(PaymentStatus? Status, string? Purpose, string? Search, int PageNumber, int PageSize);

public sealed class VerifyPaymentRequestValidator : AbstractValidator<VerifyPaymentRequest>
{
    public VerifyPaymentRequestValidator()
    {
        RuleFor(x => x.GatewayOrderId).NotEmpty().MaximumLength(Payment.GatewayIdMaxLength);
        RuleFor(x => x.GatewayPaymentId).NotEmpty().MaximumLength(Payment.GatewayIdMaxLength);
        RuleFor(x => x.Signature).NotEmpty().MaximumLength(512);
    }
}

internal sealed class PaidPaymentSpec : Specification<Payment>
{
    public PaidPaymentSpec(string purpose, Guid relatedId) =>
        AddCriteria(p => p.Purpose == purpose && p.RelatedId == relatedId && p.Status == PaymentStatus.Paid);
}

/// <summary>Another payment for the same thing, captured before this one (this one is then a duplicate).</summary>
internal sealed class EarlierPaymentSpec : Specification<Payment>
{
    public EarlierPaymentSpec(Payment payment)
    {
        var (id, purpose, relatedId, paidAt) = (payment.Id, payment.Purpose, payment.RelatedId, payment.PaidAtUtc);
        AddCriteria(p => p.Purpose == purpose && p.RelatedId == relatedId && p.Id != id && p.Status == PaymentStatus.Paid
            && (p.PaidAtUtc < paidAt || (p.PaidAtUtc == paidAt && p.FulfilledAtUtc != null)));
        ApplyNoTracking();
    }
}

internal sealed class AllPaidPaymentsSpec : Specification<Payment>
{
    public AllPaidPaymentsSpec()
    {
        AddCriteria(p => p.Status == PaymentStatus.Paid);
        ApplyNoTracking();
    }
}

internal sealed class PaymentByGatewayOrderSpec : Specification<Payment>
{
    public PaymentByGatewayOrderSpec(string gateway, string gatewayOrderId) =>
        AddCriteria(p => p.Gateway == gateway && p.GatewayOrderId == gatewayOrderId);
}

internal sealed class CustomerPaymentSpec : Specification<Payment>
{
    public CustomerPaymentSpec(Guid customerUserId, Guid id) => AddCriteria(p => p.Id == id && p.CustomerUserId == customerUserId);
}

internal sealed class SearchPaymentsSpec : Specification<Payment>
{
    public SearchPaymentsSpec(SearchPaymentsQuery query)
    {
        if (query.Status is { } status)
        {
            AddCriteria(p => p.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(query.Purpose))
        {
            var purpose = query.Purpose.Trim();
            AddCriteria(p => p.Purpose == purpose);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            AddCriteria(p => p.Code.Contains(term) || p.Reference.Contains(term) || p.GatewayOrderId.Contains(term));
        }

        AddOrderByDescending(p => p.CreatedAtUtc);
        AddOrderBy(p => p.Id);
        ApplyNoTracking();
        ApplyPaging(query.PageNumber, query.PageSize);
    }
}

/// <summary>
/// Online payments through the configured gateway (<c>Payments:Provider</c>): opens a session,
/// verifies the checkout the app returns, and reads the gateway's webhooks. A captured payment
/// is handed to the selling module (<see cref="IPaymentTarget"/> of its purpose); if that fails,
/// the next verification or webhook hands it over again. Calls to the gateway are the one
/// place the request waits for an outside service.
/// </summary>
public sealed partial class PaymentService : IPayments
{
    private readonly IRepository<Payment> _payments;
    private readonly IBillingUnitOfWork _unitOfWork;
    private readonly IPaymentGateway? _gateway;
    private readonly IEnumerable<IPaymentTarget> _targets;
    private readonly ICodeGenerator _codes;
    private readonly IClock _clock;
    private readonly ILogger<PaymentService> _logger;
    private readonly BillingOptions _options;
    private readonly InvoiceService _invoices;
    private readonly ICustomerDirectory _customers;

    public PaymentService(
        IRepository<Payment> payments,
        IBillingUnitOfWork unitOfWork,
        IEnumerable<IPaymentGateway> gateways,
        IEnumerable<IPaymentTarget> targets,
        ICodeGenerator codes,
        IClock clock,
        ILogger<PaymentService> logger,
        IOptions<BillingOptions> options,
        InvoiceService invoices,
        ICustomerDirectory customers)
    {
        ArgumentNullException.ThrowIfNull(gateways);
        ArgumentNullException.ThrowIfNull(options);
        _payments = payments;
        _unitOfWork = unitOfWork;
        _gateway = gateways.FirstOrDefault();
        _targets = targets;
        _codes = codes;
        _clock = clock;
        _logger = logger;
        _options = options.Value;
        _invoices = invoices;
        _customers = customers;
    }

    public async Task<PaymentSessionDto> StartAsync(PaymentRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var gateway = Gateway();
        if (!_targets.Any(t => t.Purpose == request.Purpose))
        {
            throw new InvalidOperationException($"No module takes payments for '{request.Purpose}'.");
        }

        if (await _payments.AnyAsync(new PaidPaymentSpec(request.Purpose, request.RelatedId), cancellationToken).ConfigureAwait(false))
        {
            throw new ConflictException("This has already been paid.", BillingErrors.AlreadyPaid);
        }

        var code = await _codes.NextAsync(BillingCodeKinds.Payment, cancellationToken).ConfigureAwait(false);
        PaymentSession session;
        try
        {
            session = await gateway.CreateSessionAsync(
                new CreatePaymentRequest(
                    code, MinorUnits.From(request.Amount), _options.Currency, code, request.CustomerName, request.CustomerEmail, request.CustomerMobile,
                    new Dictionary<string, string> { ["purpose"] = request.Purpose, ["reference"] = request.Reference }),
                cancellationToken).ConfigureAwait(false);
        }
        catch (PaymentGatewayException ex)
        {
            LogGatewayFailed(_logger, code, ex.Message);
            throw new ConflictException("The payment could not be started. Try again in a minute.", BillingErrors.GatewayError);
        }

        var payment = Payment.Start(
            code, request.Purpose, request.RelatedId, request.Reference, request.CustomerUserId, MinorUnits.To(session.AmountMinor), _options.Currency,
            session.Gateway, session.GatewayOrderId, request.Details, InvoiceInput(request));
        await _payments.AddAsync(payment, cancellationToken).ConfigureAwait(false);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        LogStarted(_logger, payment.Code, payment.Purpose, payment.Reference, payment.Amount);
        return new PaymentSessionDto(
            payment.Id, payment.Code, session.Gateway, session.GatewayOrderId, payment.Amount, payment.Currency, session.CheckoutData, session.ExpiresAtUtc);
    }

    public async Task<PaymentDto> GetForCustomerAsync(Guid customerUserId, Guid id, CancellationToken cancellationToken = default) =>
        ToDto(await LoadForCustomerAsync(customerUserId, id, cancellationToken).ConfigureAwait(false));

    /// <summary>The app's checkout result: verified with the gateway, then the purchase is recorded.</summary>
    public async Task<PaymentDto> VerifyAsync(Guid customerUserId, Guid id, VerifyPaymentRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var payment = await LoadForCustomerAsync(customerUserId, id, cancellationToken).ConfigureAwait(false);
        if (payment.Status is PaymentStatus.Pending or PaymentStatus.Failed)
        {
            if (!string.Equals(request.GatewayOrderId, payment.GatewayOrderId, StringComparison.Ordinal))
            {
                throw new BadRequestException("This checkout belongs to another payment.", BillingErrors.PaymentNotVerified);
            }

            var verification = await Gateway().VerifyCheckoutAsync(
                new CheckoutCallback(request.GatewayOrderId, request.GatewayPaymentId, request.Signature), cancellationToken).ConfigureAwait(false);
            if (!verification.Verified)
            {
                payment.MarkFailed(verification.FailureReason);
                await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
                LogNotVerified(_logger, payment.Code, verification.FailureReason);
                throw new BadRequestException("The payment could not be verified.", BillingErrors.PaymentNotVerified);
            }

            payment.MarkPaid(verification.GatewayPaymentId ?? request.GatewayPaymentId, verification.Method?.ToString(), _clock.UtcNow);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            LogPaid(_logger, payment.Code, payment.Purpose, payment.Reference, payment.Amount);
        }

        await FulfilAsync(payment, cancellationToken).ConfigureAwait(false);
        return ToDto(payment);
    }

    /// <summary>A gateway webhook; false when it isn't signed by the gateway (answer 401).</summary>
    public async Task<bool> HandleWebhookAsync(WebhookRequest webhook, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(webhook);
        if (_gateway?.ReadWebhook(webhook) is not { } paymentEvent)
        {
            return false;
        }

        var payment = await _payments.FirstOrDefaultAsync(new PaymentByGatewayOrderSpec(_gateway.Name, paymentEvent.GatewayOrderId), cancellationToken)
            .ConfigureAwait(false);
        if (payment is null)
        {
            LogUnknownOrder(_logger, paymentEvent.GatewayOrderId);
            return true;
        }

        switch (paymentEvent.Type)
        {
            case PaymentEventType.Captured:
                if (payment.MarkPaid(paymentEvent.GatewayPaymentId ?? paymentEvent.EventId, paymentEvent.Method?.ToString(), _clock.UtcNow))
                {
                    LogPaid(_logger, payment.Code, payment.Purpose, payment.Reference, payment.Amount);
                }

                await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
                await FulfilAsync(payment, cancellationToken).ConfigureAwait(false);
                break;
            case PaymentEventType.Failed:
                payment.MarkFailed("The gateway reported a failed payment.");
                await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
                break;
            default:
                LogUnhandledEvent(_logger, payment.Code, paymentEvent.Type);
                break;
        }

        return true;
    }

    /// <summary>"Payments &amp; subscriptions": every online payment (Super Admin).</summary>
    public async Task<PagedResult<PaymentDto>> SearchAsync(SearchPaymentsQuery query, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(query);
        var page = await _payments.PageAsync(new SearchPaymentsSpec(query), query.PageNumber, query.PageSize, cancellationToken).ConfigureAwait(false);
        var items = new List<PaymentDto>(page.Items.Count);
        foreach (var p in page.Items)
        {
            var customer = await _customers.FindAsync(p.CustomerUserId, cancellationToken).ConfigureAwait(false);
            items.Add(ToDto(p) with { CustomerName = customer?.Name ?? customer?.Mobile });
        }

        return new PagedResult<PaymentDto>(items, page.TotalCount, page.PageNumber, page.PageSize);
    }

    /// <summary>Paid payments counted and summed by the database, however many there are.</summary>
    public async Task<PaymentSummaryDto> SummaryAsync(CancellationToken cancellationToken = default)
    {
        var paid = new AllPaidPaymentsSpec();
        var count = await _payments.CountAsync(paid, cancellationToken).ConfigureAwait(false);
        var collected = await _payments.SumAsync(paid, p => p.Amount, cancellationToken).ConfigureAwait(false);
        return new PaymentSummaryDto(count, collected, _options.Currency);
    }

    private async Task FulfilAsync(Payment payment, CancellationToken cancellationToken)
    {
        if (payment.Status != PaymentStatus.Paid)
        {
            return;
        }

        if (payment.FulfilledAtUtc is not null)
        {
            await _invoices.EnsureIssuedAsync(payment, cancellationToken).ConfigureAwait(false);
            return;
        }

        // Paid twice for the same thing (a double tap, two tabs): the later one is given back, not recorded.
        if (await _payments.AnyAsync(new EarlierPaymentSpec(payment), cancellationToken).ConfigureAwait(false))
        {
            await RefundDuplicateAsync(payment, cancellationToken).ConfigureAwait(false);
            return;
        }

        var target = _targets.FirstOrDefault(t => t.Purpose == payment.Purpose)
            ?? throw new InvalidOperationException($"No module takes payments for '{payment.Purpose}'.");
        try
        {
            await target.OnPaidAsync(
                new PaidPayment(payment.Id, payment.Code, payment.Purpose, payment.RelatedId, payment.Amount, payment.Currency, payment.CustomerUserId,
                    payment.Details, payment.PaidAtUtc ?? _clock.UtcNow),
                cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // The money is captured: keep the payment as paid and hand it over again on the next verification or webhook.
            LogFulfilmentFailed(_logger, ex, payment.Code, payment.Purpose, payment.Reference);
            return;
        }

        payment.MarkFulfilled(_clock.UtcNow);
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        await _invoices.EnsureIssuedAsync(payment, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>What the invoice will need once paid: the buyer, the line and the customer's GST choices (a GSTIN only when valid).</summary>
    private static PaymentInvoiceInput InvoiceInput(PaymentRequest request)
    {
        var choice = request.Invoice;
        var gstin = Gstin.IsValid(choice?.Gstin) ? Gstin.Normalize(choice!.Gstin!) : null;
        return new PaymentInvoiceInput(
            Clean(request.CustomerName), Clean(request.CustomerEmail), Clean(request.CustomerMobile), Clean(request.CustomerAddress),
            Clean(request.CustomerPincode), GstStates.IsValidCode(choice?.StateCode) ? choice!.StateCode!.Trim() : null,
            gstin is null ? null : Clean(choice!.CompanyName), gstin, gstin is null ? null : Clean(choice!.BillingAddress),
            Clean(request.Line?.Description), request.Line is { Quantity: > 0 } line ? line.Quantity : 1, Math.Max(request.Line?.Discount ?? 0, 0));
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private async Task RefundDuplicateAsync(Payment payment, CancellationToken cancellationToken)
    {
        try
        {
            var refund = await Gateway().RefundAsync(
                new RefundRequest(payment.GatewayPaymentId ?? string.Empty, MinorUnits.From(payment.Amount), $"dup-{payment.Code}",
                    $"Paid twice for {payment.Reference}"),
                cancellationToken).ConfigureAwait(false);
            payment.MarkRefunded(
                $"Paid twice for {payment.Reference}: this extra payment was refunded automatically (refund {refund.GatewayRefundId}).", _clock.UtcNow);
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
            LogDuplicateRefunded(_logger, payment.Code, payment.Purpose, payment.Reference, payment.Amount);
        }
        catch (PaymentGatewayException ex)
        {
            // Kept as paid and not recorded: the next verification or webhook tries the refund again.
            LogDuplicateRefundFailed(_logger, ex, payment.Code, payment.Reference);
        }
    }

    private IPaymentGateway Gateway() =>
        _gateway ?? throw new ConflictException("Online payment is not set up yet.", BillingErrors.PaymentsOff);

    private async Task<Payment> LoadForCustomerAsync(Guid customerUserId, Guid id, CancellationToken cancellationToken) =>
        await _payments.FirstOrDefaultAsync(new CustomerPaymentSpec(customerUserId, id), cancellationToken).ConfigureAwait(false)
        ?? throw new NotFoundException($"Payment {id} was not found.", BillingErrors.PaymentNotFound);

    private static PaymentDto ToDto(Payment p) => new(
        p.Id, p.Code, p.Purpose, p.RelatedId, p.Reference, p.Amount, p.Currency, p.Status, p.Gateway, p.Method, p.FailureReason, p.CreatedAtUtc, p.PaidAtUtc);

    [LoggerMessage(EventId = 4001, Level = LogLevel.Information, Message = "Payment {Code} started for {Purpose} {Reference}: {Amount}.")]
    private static partial void LogStarted(ILogger logger, string code, string purpose, string reference, decimal amount);

    [LoggerMessage(EventId = 4002, Level = LogLevel.Information, Message = "Payment {Code} captured for {Purpose} {Reference}: {Amount}.")]
    private static partial void LogPaid(ILogger logger, string code, string purpose, string reference, decimal amount);

    [LoggerMessage(EventId = 4003, Level = LogLevel.Warning, Message = "Payment {Code} was not verified: {Reason}")]
    private static partial void LogNotVerified(ILogger logger, string code, string? reason);

    [LoggerMessage(EventId = 4004, Level = LogLevel.Warning, Message = "The gateway could not start payment {Code}: {Error}")]
    private static partial void LogGatewayFailed(ILogger logger, string code, string error);

    [LoggerMessage(EventId = 4005, Level = LogLevel.Error, Message = "Payment {Code} is captured but {Purpose} {Reference} could not be updated; it will be retried.")]
    private static partial void LogFulfilmentFailed(ILogger logger, Exception exception, string code, string purpose, string reference);

    [LoggerMessage(EventId = 4006, Level = LogLevel.Warning, Message = "Webhook for unknown gateway order {GatewayOrderId} ignored.")]
    private static partial void LogUnknownOrder(ILogger logger, string gatewayOrderId);

    [LoggerMessage(EventId = 4008, Level = LogLevel.Warning, Message = "Payment {Code} paid {Purpose} {Reference} a second time: {Amount} refunded automatically.")]
    private static partial void LogDuplicateRefunded(ILogger logger, string code, string purpose, string reference, decimal amount);

    [LoggerMessage(EventId = 4009, Level = LogLevel.Error, Message = "Payment {Code} paid {Reference} a second time and could not be refunded; it will be tried again (or refund it in the gateway).")]
    private static partial void LogDuplicateRefundFailed(ILogger logger, Exception exception, string code, string reference);

    [LoggerMessage(EventId = 4007, Level = LogLevel.Information, Message = "Webhook event {Type} for payment {Code} needs no action.")]
    private static partial void LogUnhandledEvent(ILogger logger, string code, PaymentEventType type);
}
