namespace Dekovino.Customers.Application.Auth;

/// <summary>Sends a sign-in code to a mobile number in the background (the request doesn't wait).</summary>
public interface IOtpSender
{
    /// <summary>Queues the code; false when it can't be queued right now.</summary>
    bool TrySend(string mobile, string code, Guid challengeId);
}
