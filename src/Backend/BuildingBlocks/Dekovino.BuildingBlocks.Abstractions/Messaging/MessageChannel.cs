namespace Dekovino.BuildingBlocks.Abstractions.Messaging;

/// <summary>How a message reaches its recipient.</summary>
public enum MessageChannel
{
    Email = 0,
    Sms = 1,
    WhatsApp = 2,
    Push = 3,
}
