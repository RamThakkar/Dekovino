using System.Security.Cryptography;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Abstractions.Specifications;
using Dekovino.BuildingBlocks.Abstractions.Time;
using Dekovino.BuildingBlocks.Abstractions.Values;
using Dekovino.Customers.Application.Accounts;
using Dekovino.Customers.Domain;
using Dekovino.Customers.Domain.Customers;
using Dekovino.Customers.Domain.Otp;
using FluentValidation;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.Customers.Application.Auth;

/// <summary>Step 1 of sign-in or registration: send a code to this mobile number.</summary>
/// <summary>
/// Step 1: the mobile number. <see cref="SignInOnly"/> (the storefront's Sign in tab) sends no code
/// to a number that is not registered: the answer is 400 <c>customers.not_registered</c> instead.
/// Left out (the default), a code is sent to any valid number, as before.
/// </summary>
public sealed record RequestCodeRequest(string Mobile, bool SignInOnly = false);

/// <summary>The code was sent; another can be asked for after <see cref="ResendAfterSeconds"/>.</summary>
public sealed record CodeSentDto(string Mobile, DateTimeOffset ExpiresAtUtc, int ResendAfterSeconds);

/// <summary>
/// Step 2: the code from the message. A new customer must also accept the terms
/// (<see cref="AcceptTerms"/>); without it the answer is 422 <c>customers.terms_required</c>
/// and the same code can be sent again with the terms accepted.
/// </summary>
public sealed record VerifyCodeRequest(string Mobile, string Code, bool AcceptTerms = false);

/// <summary>Tokens, plus whether the customer is new and still has to complete the profile (name).</summary>
public sealed record CustomerSignInDto(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAtUtc,
    bool IsNewCustomer,
    bool ProfileComplete,
    string TermsVersion);

public sealed class RequestCodeRequestValidator : AbstractValidator<RequestCodeRequest>
{
    public RequestCodeRequestValidator() =>
        RuleFor(x => x.Mobile).NotEmpty().MaximumLength(Customer.MobileMaxLength).Must(PhoneNumber.IsValid).WithMessage("Enter a valid mobile number.");
}

public sealed class VerifyCodeRequestValidator : AbstractValidator<VerifyCodeRequest>
{
    public VerifyCodeRequestValidator()
    {
        RuleFor(x => x.Mobile).NotEmpty().MaximumLength(Customer.MobileMaxLength).Must(PhoneNumber.IsValid).WithMessage("Enter a valid mobile number.");
        // Digits only, 4 to 8 of them (the configured code length is 6; Customers:Otp:Length allows 4-8).
        RuleFor(x => x.Code).NotEmpty().Matches("^[0-9]{4,8}$").WithMessage("Enter the code from the message.");
    }
}

/// <summary>The newest challenge of a number (the only one that can be used).</summary>
internal sealed class LatestChallengeSpec : Specification<OtpChallenge>
{
    public LatestChallengeSpec(string mobile)
    {
        var forms = PhoneNumber.Variants(mobile);
        AddCriteria(c => forms.Contains(c.Mobile));
        AddOrderByDescending(c => c.SentAtUtc);
        AddOrderByDescending(c => c.Id);
    }
}

/// <summary>Challenges of a number sent since a moment (the hourly limit), or before it (clean-up).</summary>
internal sealed class ChallengesSpec : Specification<OtpChallenge>
{
    public ChallengesSpec(string mobile, DateTimeOffset moment, bool since)
    {
        var forms = PhoneNumber.Variants(mobile);
        AddCriteria(c => forms.Contains(c.Mobile));
        if (since)
        {
            AddCriteria(c => c.SentAtUtc >= moment);
        }
        else
        {
            AddCriteria(c => c.SentAtUtc < moment);
        }
    }
}

internal sealed class CustomerByMobileSpec : Specification<Customer>
{
    public CustomerByMobileSpec(string mobile)
    {
        // One person, however the number was typed (9000000012, +919000000012, 09000000012).
        var forms = PhoneNumber.Variants(mobile);
        AddCriteria(c => forms.Contains(c.Mobile));
    }
}

/// <summary>
/// Customer sign-in and registration with the mobile number and a one-time code (no password):
/// request a code, then verify it. A new number registers on verification (terms accepted).
/// Codes are hashed, expire, allow a few attempts, and are rate-limited per number; sending is
/// in the background.
/// </summary>
public sealed partial class CustomerAuthService
{
    private static readonly TimeSpan RateWindow = TimeSpan.FromHours(1);

    private readonly IRepository<OtpChallenge> _challenges;
    private readonly IRepository<Customer> _customers;
    private readonly ICustomersUnitOfWork _unitOfWork;
    private readonly ICustomerAccounts _accounts;
    private readonly IOtpSender _sender;
    private readonly IClock _clock;
    private readonly ILogger<CustomerAuthService> _logger;
    private readonly CustomersOptions _options;

    public CustomerAuthService(
        IRepository<OtpChallenge> challenges,
        IRepository<Customer> customers,
        ICustomersUnitOfWork unitOfWork,
        ICustomerAccounts accounts,
        IOtpSender sender,
        IClock clock,
        ILogger<CustomerAuthService> logger,
        IOptions<CustomersOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        _challenges = challenges;
        _customers = customers;
        _unitOfWork = unitOfWork;
        _accounts = accounts;
        _sender = sender;
        _clock = clock;
        _logger = logger;
        _options = options.Value;
    }

    private OtpOptions Otp => _options.Otp;

    public async Task<CodeSentDto> RequestCodeAsync(RequestCodeRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var mobile = PhoneNumber.Normalize(request.Mobile);
        var now = _clock.UtcNow;

        if (request.SignInOnly
            && await _customers.FirstOrDefaultAsync(new CustomerByMobileSpec(mobile), cancellationToken).ConfigureAwait(false) is null)
        {
            throw new BadRequestException("This mobile number is not registered. Please register first.", CustomersErrors.NotRegistered);
        }

        var latest = await _challenges.FirstOrDefaultAsync(new LatestChallengeSpec(mobile), cancellationToken).ConfigureAwait(false);
        if (latest is not null && now - latest.SentAtUtc < TimeSpan.FromSeconds(Otp.ResendSeconds))
        {
            var wait = (int)Math.Ceiling((TimeSpan.FromSeconds(Otp.ResendSeconds) - (now - latest.SentAtUtc)).TotalSeconds);
            throw new ConflictException($"A code was just sent. You can ask for another in {wait} seconds.", CustomersErrors.CodeTooSoon);
        }

        if (await _challenges.CountAsync(new ChallengesSpec(mobile, now - RateWindow, since: true), cancellationToken).ConfigureAwait(false) >= Otp.MaxPerHour)
        {
            LogLimitReached(_logger, Mask(mobile));
            throw new ConflictException("Too many codes were sent to this number. Try again in an hour.", CustomersErrors.CodeLimit);
        }

        var code = Otp.FixedCode ?? NewCode(Otp.Length);
        var challenge = OtpChallenge.Issue(mobile, code, now, TimeSpan.FromMinutes(Otp.ExpiryMinutes));
        await _challenges.AddAsync(challenge, cancellationToken).ConfigureAwait(false);
        _challenges.RemoveRange(await _challenges.ListAsync(new ChallengesSpec(mobile, now - RateWindow, since: false), cancellationToken).ConfigureAwait(false));
        await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        if (!_sender.TrySend(mobile, code, challenge.Id))
        {
            throw new ConflictException("The code could not be sent right now. Try again in a minute.", CustomersErrors.CodeNotSent);
        }

        if (_logger.IsEnabled(LogLevel.Information))
        {
            LogCodeSent(_logger, Mask(mobile), challenge.Id);
        }

        return new CodeSentDto(mobile, challenge.ExpiresAtUtc, Otp.ResendSeconds);
    }

    public async Task<CustomerSignInDto> VerifyCodeAsync(VerifyCodeRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        var mobile = PhoneNumber.Normalize(request.Mobile);
        var now = _clock.UtcNow;

        var challenge = await _challenges.FirstOrDefaultAsync(new LatestChallengeSpec(mobile), cancellationToken).ConfigureAwait(false)
            ?? throw new BadRequestException("Ask for a code first.", CustomersErrors.CodeExpired);

        switch (challenge.Check(request.Code, now, Otp.MaxAttempts))
        {
            case OtpCheck.Expired:
                throw new BadRequestException("This code has expired. Ask for a new one.", CustomersErrors.CodeExpired);
            case OtpCheck.Wrong:
                await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
                LogWrongCode(_logger, Mask(mobile), challenge.Attempts);
                throw new BadRequestException("That code is not right. Check the message and try again.", CustomersErrors.CodeInvalid);
            case OtpCheck.Locked:
                await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
                LogWrongCode(_logger, Mask(mobile), challenge.Attempts);
                throw new ConflictException("Too many wrong codes. Ask for a new one.", CustomersErrors.CodeLocked);
        }

        var customer = await _customers.FirstOrDefaultAsync(new CustomerByMobileSpec(mobile), cancellationToken).ConfigureAwait(false);
        var isNew = customer is null;
        Guid? createdUserId = null;
        if (customer is null)
        {
            if (!request.AcceptTerms)
            {
                throw new DomainException("Accept the terms and conditions to register.", CustomersErrors.TermsRequired);
            }

            var (userId, created) = await _accounts.EnsureAsync(mobile, cancellationToken).ConfigureAwait(false);
            createdUserId = created ? userId : null;
            customer = Customer.Register(userId, mobile, _options.TermsVersion, now);
            await _customers.AddAsync(customer, cancellationToken).ConfigureAwait(false);
        }

        challenge.MarkUsed(now);
        try
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }
        catch when (createdUserId is not null)
        {
            await _accounts.DeleteAsync(createdUserId.Value, CancellationToken.None).ConfigureAwait(false);
            throw;
        }

        var tokens = await _accounts.SignInAsync(customer.UserId, cancellationToken).ConfigureAwait(false);
        LogSignedIn(_logger, customer.UserId, isNew);
        return new CustomerSignInDto(
            tokens.AccessToken, tokens.AccessTokenExpiresAtUtc, tokens.RefreshToken, tokens.RefreshTokenExpiresAtUtc,
            isNew, customer.IsProfileComplete, customer.TermsVersion);
    }

    private static string NewCode(int length) =>
        RandomNumberGenerator.GetInt32(0, (int)Math.Pow(10, length)).ToString($"D{length}", System.Globalization.CultureInfo.InvariantCulture);

    /// <summary><c>+9198******10</c>: enough to trace a support case, never the full number.</summary>
    private static string Mask(string mobile) =>
        mobile.Length <= 6 ? new string('*', mobile.Length) : string.Concat(mobile.AsSpan(0, 4), new string('*', mobile.Length - 6), mobile.AsSpan(mobile.Length - 2));

    [LoggerMessage(EventId = 3001, Level = LogLevel.Information, Message = "Sign-in code {ChallengeId} queued for {Mobile}.")]
    private static partial void LogCodeSent(ILogger logger, string mobile, Guid challengeId);

    [LoggerMessage(EventId = 3002, Level = LogLevel.Warning, Message = "Wrong sign-in code for {Mobile} (attempt {Attempts}).")]
    private static partial void LogWrongCode(ILogger logger, string mobile, int attempts);

    [LoggerMessage(EventId = 3003, Level = LogLevel.Warning, Message = "Hourly sign-in code limit reached for {Mobile}.")]
    private static partial void LogLimitReached(ILogger logger, string mobile);

    [LoggerMessage(EventId = 3004, Level = LogLevel.Information, Message = "Customer {UserId} signed in (new: {IsNew}).")]
    private static partial void LogSignedIn(ILogger logger, Guid userId, bool isNew);
}
