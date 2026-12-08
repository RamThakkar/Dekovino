using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>Classifies HTTP answers: 408, 429 and 5xx are retried, other errors are permanent.</summary>
internal static class HttpErrors
{
    public static async Task<SendResult> ToResultAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        var detail = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        var error = $"HTTP {(int)response.StatusCode}: {Truncate(detail, 500)}";
        return response.StatusCode is HttpStatusCode.RequestTimeout or HttpStatusCode.TooManyRequests or >= HttpStatusCode.InternalServerError
            ? SendResult.Transient(error)
            : SendResult.Permanent(error);
    }

    public static string Truncate(string value, int max) => value.Length <= max ? value : value[..max];

    /// <summary>Payload serialisation: providers reject explicit nulls for optional fields.</summary>
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };
}

/// <summary>
/// WhatsApp through the Meta WhatsApp Business Cloud API (<c>Messaging:WhatsApp</c>).
/// Business-initiated messages must use a template approved by Meta
/// (<see cref="OutgoingMessage.TemplateName"/>, positional body parameters); without a
/// template the body is sent as a text message, which Meta only accepts within 24 hours
/// of the customer's last message.
/// </summary>
internal sealed class MetaWhatsAppSender(HttpClient http, IOptions<MessagingOptions> options) : IMessageSender
{
    public const string HttpClientName = "messaging-whatsapp-meta";

    private readonly WhatsAppOptions _options = options.Value.WhatsApp;

    public MessageChannel Channel => MessageChannel.WhatsApp;

    public string Provider => MessagingProviders.Meta;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);

        // Meta wants the number as digits with the country code and no '+'.
        var to = new string(message.To.Where(char.IsAsciiDigit).ToArray());
        object payload = string.IsNullOrWhiteSpace(message.TemplateName)
            ? new { messaging_product = "whatsapp", to, type = "text", text = new { body = message.Body } }
            : new
            {
                messaging_product = "whatsapp",
                to,
                type = "template",
                template = new
                {
                    name = message.TemplateName,
                    language = new { code = message.TemplateLanguage ?? _options.DefaultLanguage },
                    components = Components(message.TemplateParameters),
                },
            };

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_options.BaseUrl.TrimEnd('/')}/{_options.PhoneNumberId}/messages")
        {
            Content = JsonContent.Create(payload, options: HttpErrors.Json),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.AccessToken);

        using var response = await http.SendAsync(request, cancellationToken).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            return await HttpErrors.ToResultAsync(response, cancellationToken).ConfigureAwait(false);
        }

        var body = await response.Content.ReadFromJsonAsync<MetaResponse>(cancellationToken).ConfigureAwait(false);
        return SendResult.Sent(body?.Messages?.FirstOrDefault()?.Id);
    }

    /// <summary>The template's body parameters, in order ({{1}}, {{2}}, ...).</summary>
    private static object[] Components(IReadOnlyList<string>? parameters)
    {
        if (parameters is null || parameters.Count == 0)
        {
            return [];
        }

        var values = parameters.Select(p => (object)new { type = "text", text = p }).ToArray();
        return [new { type = "body", parameters = values }];
    }

    private sealed record MetaResponse([property: JsonPropertyName("messages")] List<MetaMessage>? Messages);

    private sealed record MetaMessage([property: JsonPropertyName("id")] string? Id);
}

/// <summary>
/// WhatsApp through MSG91's WhatsApp API (<c>Messaging:WhatsApp:Msg91</c>), from the business
/// number connected in MSG91. Business-initiated WhatsApp needs a template approved by Meta:
/// <see cref="OutgoingMessage.TemplateName"/> with positional body parameters
/// (<c>body_1</c>, <c>body_2</c>, ...).
/// </summary>
internal sealed class Msg91WhatsAppSender(HttpClient http, IOptions<MessagingOptions> options) : IMessageSender
{
    public const string HttpClientName = "messaging-whatsapp-msg91";

    private readonly WhatsAppOptions _options = options.Value.WhatsApp;

    public MessageChannel Channel => MessageChannel.WhatsApp;

    public string Provider => MessagingProviders.Msg91;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        if (string.IsNullOrWhiteSpace(message.TemplateName))
        {
            return SendResult.Permanent("MSG91 WhatsApp sends approved templates only: the message has no template.");
        }

        var settings = _options.Msg91;
        var components = new Dictionary<string, object>();
        var parameters = message.TemplateParameters ?? [];
        for (var i = 0; i < parameters.Count; i++)
        {
            components[$"body_{i + 1}"] = new { type = "text", value = parameters[i] };
        }

        var payload = new
        {
            integrated_number = settings.IntegratedNumber,
            content_type = "template",
            payload = new
            {
                messaging_product = "whatsapp",
                type = "template",
                template = new
                {
                    name = message.TemplateName,
                    language = new { code = message.TemplateLanguage ?? _options.DefaultLanguage, policy = "deterministic" },
                    @namespace = string.IsNullOrWhiteSpace(settings.Namespace) ? null : settings.Namespace,
                    to_and_components = new[] { new { to = new[] { IndianNumbers.Digits(message.To) }, components } },
                },
            },
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, settings.BaseUrl)
        {
            Content = JsonContent.Create(payload, options: HttpErrors.Json),
        };
        request.Headers.Add("authkey", settings.AuthKey);
        using var response = await http.SendAsync(request, cancellationToken).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            return await HttpErrors.ToResultAsync(response, cancellationToken).ConfigureAwait(false);
        }

        // MSG91 can answer 200 with {"hasError": true, ...} for a rejected request.
        var answer = await response.Content.ReadFromJsonAsync<Msg91WhatsAppResponse>(HttpErrors.Json, cancellationToken).ConfigureAwait(false);
        return answer?.HasError == true || string.Equals(answer?.Status, "fail", StringComparison.OrdinalIgnoreCase)
            ? SendResult.Permanent($"MSG91 WhatsApp: {HttpErrors.Truncate(answer?.Errors?.ToString() ?? answer?.Message?.ToString() ?? "rejected", 500)}")
            : SendResult.Sent(answer?.RequestId);
    }

    private sealed record Msg91WhatsAppResponse(
        [property: JsonPropertyName("hasError")] bool? HasError,
        [property: JsonPropertyName("status")] string? Status,
        [property: JsonPropertyName("request_id")] string? RequestId,
        [property: JsonPropertyName("errors")] JsonElement? Errors,
        [property: JsonPropertyName("message")] JsonElement? Message);
}

/// <summary>
/// Push notifications through the Expo push service (<c>Messaging:Push</c>), for the
/// React Native/Expo apps. <see cref="OutgoingMessage.To"/> is the device's Expo push
/// token; <c>DeviceNotRegistered</c> is reported as an invalid recipient so the token is dropped.
/// </summary>
internal sealed class ExpoPushSender(HttpClient http, IOptions<MessagingOptions> options) : IMessageSender
{
    public const string HttpClientName = "messaging-push-expo";

    private readonly PushOptions _options = options.Value.Push;

    public MessageChannel Channel => MessageChannel.Push;

    public string Provider => MessagingProviders.Expo;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        using var request = new HttpRequestMessage(HttpMethod.Post, _options.BaseUrl)
        {
            Content = JsonContent.Create(new[]
            {
                new { to = message.To, title = message.Subject, body = message.Body, data = message.Data, sound = "default" },
            }, options: HttpErrors.Json),
        };
        if (!string.IsNullOrWhiteSpace(_options.AccessToken))
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.AccessToken);
        }

        using var response = await http.SendAsync(request, cancellationToken).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            return await HttpErrors.ToResultAsync(response, cancellationToken).ConfigureAwait(false);
        }

        var ticket = (await response.Content.ReadFromJsonAsync<ExpoResponse>(cancellationToken).ConfigureAwait(false))?.Data?.FirstOrDefault();
        if (ticket is null)
        {
            return SendResult.Transient("Expo returned no push ticket.");
        }

        if (string.Equals(ticket.Status, "ok", StringComparison.OrdinalIgnoreCase))
        {
            return SendResult.Sent(ticket.Id);
        }

        var code = ticket.Details is { ValueKind: JsonValueKind.Object } details && details.TryGetProperty("error", out var e) ? e.GetString() : null;
        return code switch
        {
            "DeviceNotRegistered" => SendResult.Permanent($"{code}: {ticket.Message}", invalidRecipient: true),
            "MessageRateExceeded" => SendResult.Transient($"{code}: {ticket.Message}"),
            null => SendResult.Permanent($"error: {ticket.Message}"),
            _ => SendResult.Permanent($"{code}: {ticket.Message}"),
        };
    }

    private sealed record ExpoResponse([property: JsonPropertyName("data")] List<ExpoTicket>? Data);

    private sealed record ExpoTicket(
        [property: JsonPropertyName("status")] string? Status,
        [property: JsonPropertyName("id")] string? Id,
        [property: JsonPropertyName("message")] string? Message,
        [property: JsonPropertyName("details")] JsonElement? Details);
}
