using Amazon.SimpleEmailV2;
using Amazon.SimpleNotificationService;
using Dekovino.BuildingBlocks.Abstractions.Messaging;
using Dekovino.BuildingBlocks.Messaging.Providers;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Messaging.DependencyInjection;

/// <summary>
/// Registers one <see cref="IMessageSender"/> per channel from
/// <c>Messaging:&lt;Channel&gt;:Provider</c>. An unknown provider, or a provider without
/// its settings, fails startup. AWS providers use the regional endpoint and the task role.
/// </summary>
public static class MessagingServiceCollectionExtensions
{
    public static IServiceCollection AddPlatformMessaging(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<MessagingOptions>()
            .Bind(configuration.GetSection(MessagingOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.TryAddSingleton<IValidateOptions<MessagingOptions>, MessagingOptionsValidator>();

        var options = configuration.GetSection(MessagingOptions.SectionName).Get<MessagingOptions>() ?? new MessagingOptions();
        var timeout = TimeSpan.FromSeconds(Math.Clamp(options.TimeoutSeconds, 1, 120));

        Register(services, MessageChannel.Email, options.Email.Provider, (MessagingProviders.Ses, () =>
        {
            services.TryAddAWSService<IAmazonSimpleEmailServiceV2>();
            services.AddSingleton<SesEmailSender>();
            return sp => sp.GetRequiredService<SesEmailSender>();
        }));
        Register(services, MessageChannel.Sms, options.Sms.Provider, (MessagingProviders.Sns, () =>
        {
            services.TryAddAWSService<IAmazonSimpleNotificationService>();
            services.AddSingleton<SnsSmsSender>();
            return sp => sp.GetRequiredService<SnsSmsSender>();
        }));
        Register(services, MessageChannel.WhatsApp, options.WhatsApp.Provider, (MessagingProviders.Meta, () =>
        {
            services.AddHttpClient<MetaWhatsAppSender>(MetaWhatsAppSender.HttpClientName, c => c.Timeout = timeout);
            return sp => sp.GetRequiredService<MetaWhatsAppSender>();
        }));
        Register(services, MessageChannel.Push, options.Push.Provider, (MessagingProviders.Expo, () =>
        {
            services.AddHttpClient<ExpoPushSender>(ExpoPushSender.HttpClientName, c => c.Timeout = timeout);
            return sp => sp.GetRequiredService<ExpoPushSender>();
        }));

        services.TryAddSingleton<IMessageSenders, MessageSenders>();

        // Background sending for short-lived messages that must not be stored (one-time codes).
        services.TryAddSingleton<MessageQueue>();
        services.TryAddSingleton<IMessageQueue>(sp => sp.GetRequiredService<MessageQueue>());
        services.AddHostedService<QueuedMessageService>();
        return services;
    }

    private static void Register(
        IServiceCollection services,
        MessageChannel channel,
        string? provider,
        (string Name, Func<Func<IServiceProvider, IMessageSender>> Add) real)
    {
        if (string.Equals(provider, MessagingProviders.None, StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        if (string.IsNullOrWhiteSpace(provider) || string.Equals(provider, MessagingProviders.Log, StringComparison.OrdinalIgnoreCase))
        {
            services.AddSingleton<IMessageSender>(sp => new LogMessageSender(channel, sp.GetRequiredService<ILogger<LogMessageSender>>()));
            return;
        }

        if (!string.Equals(provider, real.Name, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"Messaging:{channel}:Provider must be '{MessagingProviders.None}', '{MessagingProviders.Log}' or '{real.Name}', not '{provider}'.");
        }

        var factory = real.Add();
        // HttpClient-based senders are transient (typed clients); resolve per use through the registry.
        services.AddTransient(factory);
    }
}

/// <summary>The channel → sender map, built from the registered senders.</summary>
internal sealed class MessageSenders(IServiceProvider services) : IMessageSenders
{
    public IMessageSender? For(MessageChannel channel) =>
        services.GetServices<IMessageSender>().LastOrDefault(s => s.Channel == channel);

    public bool IsEnabled(MessageChannel channel) => For(channel) is not null;
}

/// <summary>Fails startup when a chosen provider lacks its required settings.</summary>
internal sealed class MessagingOptionsValidator : IValidateOptions<MessagingOptions>
{
    public ValidateOptionsResult Validate(string? name, MessagingOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var failures = new List<string>();
        if (Is(options.Email.Provider, MessagingProviders.Ses) && string.IsNullOrWhiteSpace(options.Email.FromAddress))
        {
            failures.Add("Messaging:Email:FromAddress is required for the Ses provider.");
        }

        if (Is(options.WhatsApp.Provider, MessagingProviders.Meta)
            && (string.IsNullOrWhiteSpace(options.WhatsApp.PhoneNumberId) || string.IsNullOrWhiteSpace(options.WhatsApp.AccessToken)))
        {
            failures.Add("Messaging:WhatsApp:PhoneNumberId and AccessToken are required for the Meta provider.");
        }

        if (Is(options.WhatsApp.Provider, MessagingProviders.Meta) && !Uri.TryCreate(options.WhatsApp.BaseUrl, UriKind.Absolute, out _))
        {
            failures.Add("Messaging:WhatsApp:BaseUrl must be an absolute URL.");
        }

        if (Is(options.Push.Provider, MessagingProviders.Expo) && !Uri.TryCreate(options.Push.BaseUrl, UriKind.Absolute, out _))
        {
            failures.Add("Messaging:Push:BaseUrl must be an absolute URL.");
        }

        if (options.Queue is not { Capacity: >= 1, MaxAttempts: >= 1 and <= 10, RetryDelaySeconds: >= 1 and <= 60 })
        {
            failures.Add("Messaging:Queue needs Capacity of at least 1, MaxAttempts 1-10 and RetryDelaySeconds 1-60.");
        }

        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }

    private static bool Is(string? value, string provider) => string.Equals(value, provider, StringComparison.OrdinalIgnoreCase);
}
