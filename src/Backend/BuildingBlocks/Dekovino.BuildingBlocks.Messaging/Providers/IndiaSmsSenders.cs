using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.Providers;

/// <summary>
/// Text for an SMS variable. The gateways cut anything outside plain ASCII to a "?" (a product name such as
/// "1023 · Whisper Grey" arrived as "1023 ? Whisper Grey"), so look-alike characters become plain ones and the
/// rest is dropped.
/// </summary>
internal static class SmsText
{
    public static string Plain(string? text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return string.Empty;
        }

        var builder = new System.Text.StringBuilder(text.Length);
        foreach (var c in text.Normalize(System.Text.NormalizationForm.FormKD))
        {
            switch (c)
            {
                case '\u00B7' or '\u2022' or '\u2013' or '\u2014' or '\u2212':
                    builder.Append('-');
                    break;
                case '\u2018' or '\u2019':
                    builder.Append('\'');
                    break;
                case '\u201C' or '\u201D':
                    builder.Append('"');
                    break;
                case '\u2026':
                    builder.Append("...");
                    break;
                case '\u20B9':
                    builder.Append("Rs.");
                    break;
                case '\u00A0' or '\t' or '\r' or '\n':
                    builder.Append(' ');
                    break;
                case >= ' ' and <= '~':
                    builder.Append(c);
                    break;
                default:
                    break; // accents were split off by the normalisation; anything else is dropped
            }
        }

        return System.Text.RegularExpressions.Regex.Replace(builder.ToString(), " {2,}", " ", System.Text.RegularExpressions.RegexOptions.None, TimeSpan.FromSeconds(1)).Trim();
    }
}

/// <summary>Indian mobile numbers as these gateways expect them: digits with the country code (91...).</summary>
internal static class IndianNumbers
{
    public static string Digits(string to)
    {
        var digits = new string(to.Where(char.IsAsciiDigit).ToArray());
        return digits.Length == 10 ? $"91{digits}" : digits;
    }
}

/// <summary>
/// SMS through the MSG91 Flow API. Indian SMS must use a DLT-approved template: the flow is
/// the message's template name, or <see cref="Msg91Options.FlowId"/>. The template's
/// variables are <c>var1</c>, <c>var2</c>, ... from the message's template parameters (or the
/// whole text as <c>var1</c> when it has none).
/// </summary>
internal sealed class Msg91SmsSender(HttpClient http, IOptions<MessagingOptions> options) : IMessageSender
{
    public const string HttpClientName = "messaging-sms-msg91";

    public MessageChannel Channel => MessageChannel.Sms;

    public string Provider => MessagingProviders.Msg91;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var settings = options.Value.Sms.Msg91;
        var flow = string.IsNullOrWhiteSpace(message.TemplateName) ? settings.FlowId
            : settings.Flows.TryGetValue(message.TemplateName, out var mapped) && !string.IsNullOrWhiteSpace(mapped) ? mapped
            : message.TemplateName;
        if (string.IsNullOrWhiteSpace(flow))
        {
            return SendResult.Permanent("No MSG91 flow: set Messaging:Sms:Msg91:FlowId or the message's template.");
        }

        var recipient = new Dictionary<string, string> { ["mobiles"] = IndianNumbers.Digits(message.To) };
        IReadOnlyList<string> values = message.TemplateParameters is { Count: > 0 } parameters ? parameters : [message.Body];
        for (var i = 0; i < values.Count; i++)
        {
            recipient[$"var{i + 1}"] = SmsText.Plain(values[i]);
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, settings.BaseUrl)
        {
            Content = JsonContent.Create(new { template_id = flow, short_url = "0", recipients = new[] { recipient } }, options: HttpErrors.Json),
        };
        request.Headers.Add("authkey", settings.AuthKey);
        using var response = await http.SendAsync(request, cancellationToken).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            return await HttpErrors.ToResultAsync(response, cancellationToken).ConfigureAwait(false);
        }

        // MSG91 answers 200 with {"type":"error"} for a rejected request.
        var answer = await response.Content.ReadFromJsonAsync<Msg91Response>(HttpErrors.Json, cancellationToken).ConfigureAwait(false);
        return string.Equals(answer?.Type, "success", StringComparison.OrdinalIgnoreCase)
            ? SendResult.Sent(answer?.Message)
            : SendResult.Permanent($"MSG91: {HttpErrors.Truncate(answer?.Message ?? "unknown error", 500)}");
    }

    private sealed record Msg91Response([property: JsonPropertyName("type")] string? Type, [property: JsonPropertyName("message")] string? Message);
}

/// <summary>
/// SMS through the Gupshup Enterprise gateway (HTTP API v1.1). The text must match a
/// DLT-approved template; the DLT entity and template IDs and the sender ID come from
/// <c>Messaging:Sms</c>.
/// </summary>
internal sealed class GupshupSmsSender(HttpClient http, IOptions<MessagingOptions> options) : IMessageSender
{
    public const string HttpClientName = "messaging-sms-gupshup";

    public MessageChannel Channel => MessageChannel.Sms;

    public string Provider => MessagingProviders.Gupshup;

    public async Task<SendResult> SendAsync(OutgoingMessage message, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(message);
        var sms = options.Value.Sms;
        var form = new Dictionary<string, string>
        {
            ["method"] = "SendMessage",
            ["send_to"] = IndianNumbers.Digits(message.To),
            ["msg"] = message.Body,
            ["msg_type"] = "TEXT",
            ["userid"] = sms.Gupshup.UserId,
            ["password"] = sms.Gupshup.Password,
            ["auth_scheme"] = "plain",
            ["v"] = "1.1",
            ["format"] = "json",
        };
        AddIfSet(form, "mask", sms.SenderId);
        AddIfSet(form, "principalEntityId", sms.DltEntityId);
        AddIfSet(form, "dltTemplateId", string.IsNullOrWhiteSpace(message.TemplateName) ? sms.DltTemplateId : message.TemplateName);

        using var content = new FormUrlEncodedContent(form);
        using var response = await http.PostAsync(new Uri(sms.Gupshup.BaseUrl), content, cancellationToken).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            return await HttpErrors.ToResultAsync(response, cancellationToken).ConfigureAwait(false);
        }

        var answer = await response.Content.ReadFromJsonAsync<GupshupResponse>(HttpErrors.Json, cancellationToken).ConfigureAwait(false);
        return string.Equals(answer?.Response?.Status, "success", StringComparison.OrdinalIgnoreCase)
            ? SendResult.Sent(answer?.Response?.Id)
            : SendResult.Permanent($"Gupshup: {HttpErrors.Truncate(answer?.Response?.Details ?? "unknown error", 500)}");
    }

    private static void AddIfSet(Dictionary<string, string> form, string key, string? value)
    {
        if (!string.IsNullOrWhiteSpace(value))
        {
            form[key] = value;
        }
    }

    private sealed record GupshupResponse([property: JsonPropertyName("response")] GupshupStatus? Response);

    private sealed record GupshupStatus(
        [property: JsonPropertyName("id")] string? Id,
        [property: JsonPropertyName("status")] string? Status,
        [property: JsonPropertyName("details")] string? Details);
}
