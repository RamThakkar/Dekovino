namespace Dekovino.Serviceability.Contracts;

/// <summary>Read access to the platform's delivery pincodes for other modules.</summary>
public interface IPincodeDirectory
{
    /// <summary>Whether the platform delivers to <paramref name="pincode"/> (registered and marked serviceable).</summary>
    Task<bool> IsServiceableAsync(string pincode, CancellationToken cancellationToken = default);
}
