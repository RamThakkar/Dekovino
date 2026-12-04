using System.Security.Cryptography;
using System.Text;
using Dekovino.BuildingBlocks.Abstractions.Entities;
using Dekovino.BuildingBlocks.Abstractions.Errors;
using Dekovino.BuildingBlocks.Abstractions.Values;

namespace Dekovino.Customers.Domain.Otp;

/// <summary>The outcome of checking a code against a challenge.</summary>
public enum OtpCheck
{
    /// <summary>The code is right (the challenge is not used up until <see cref="OtpChallenge.MarkUsed"/>).</summary>
    Match = 0,

    Wrong = 1,

    /// <summary>Expired or already used: ask for a new code.</summary>
    Expired = 2,

    /// <summary>Too many wrong codes: ask for a new code.</summary>
    Locked = 3,
}

/// <summary>
/// One sign-in code sent to a mobile number. Only a hash of the code is kept (salted with the
/// challenge id), never the code itself. A code works once, until it expires or too many
/// wrong codes were entered.
/// </summary>
public sealed class OtpChallenge : Entity, IAggregateRoot
{
    public const int HashLength = 64;

    private OtpChallenge()
    {
        Mobile = string.Empty;
        CodeHash = string.Empty;
    }

    public string Mobile { get; private set; }

    public string CodeHash { get; private set; }

    public DateTimeOffset SentAtUtc { get; private set; }

    public DateTimeOffset ExpiresAtUtc { get; private set; }

    public int Attempts { get; private set; }

    public DateTimeOffset? UsedAtUtc { get; private set; }

    public static OtpChallenge Issue(string mobile, string code, DateTimeOffset now, TimeSpan lifetime)
    {
        ArgumentNullException.ThrowIfNull(code);
        if (!PhoneNumber.IsValid(mobile))
        {
            throw new DomainException("Enter a valid mobile number.", CustomersErrors.InvalidMobile);
        }

        var challenge = new OtpChallenge
        {
            Id = Guid.CreateVersion7(),
            Mobile = PhoneNumber.Normalize(mobile),
            SentAtUtc = now,
            ExpiresAtUtc = now + lifetime,
        };
        challenge.CodeHash = challenge.Hash(code);
        return challenge;
    }

    /// <summary>Checks a code; a wrong one counts as an attempt.</summary>
    public OtpCheck Check(string code, DateTimeOffset now, int maxAttempts)
    {
        ArgumentNullException.ThrowIfNull(code);
        if (UsedAtUtc is not null || now > ExpiresAtUtc)
        {
            return OtpCheck.Expired;
        }

        if (Attempts >= maxAttempts)
        {
            return OtpCheck.Locked;
        }

        var matches = CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(Hash(code)), Encoding.ASCII.GetBytes(CodeHash));
        if (matches)
        {
            return OtpCheck.Match;
        }

        Attempts++;
        return Attempts >= maxAttempts ? OtpCheck.Locked : OtpCheck.Wrong;
    }

    public void MarkUsed(DateTimeOffset now) => UsedAtUtc = now;

    private string Hash(string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{Id:N}:{code.Trim()}")));
}
