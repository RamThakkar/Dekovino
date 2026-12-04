using System.Net;
using Amazon.Runtime;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>Classifies AWS errors: throttling and server errors are retried, the rest is permanent.</summary>
internal static class AwsErrors
{
    public static SendResult ToResult(AmazonServiceException ex) =>
        ex.StatusCode is HttpStatusCode.TooManyRequests or >= HttpStatusCode.InternalServerError
            || ex.ErrorCode is "Throttling" or "ThrottlingException" or "TooManyRequestsException"
            ? SendResult.Transient($"{ex.ErrorCode}: {ex.Message}")
            : SendResult.Permanent($"{ex.ErrorCode}: {ex.Message}");
}
