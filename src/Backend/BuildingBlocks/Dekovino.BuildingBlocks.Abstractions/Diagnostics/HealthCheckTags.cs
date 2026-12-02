namespace Dekovino.BuildingBlocks.Abstractions.Diagnostics;

/// <summary>
/// Health check tags shared by every building block. <c>/health/ready</c> runs the
/// checks tagged <see cref="Ready"/>; <c>/health/live</c> runs none (the process answers).
/// </summary>
public static class HealthCheckTags
{
    public const string Ready = "ready";
}
