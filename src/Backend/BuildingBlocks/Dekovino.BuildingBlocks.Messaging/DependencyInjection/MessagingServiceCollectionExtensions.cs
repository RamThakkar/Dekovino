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
        }), (MessagingProviders.Smtp, () =>
        {
            services.AddSingleton<SmtpEmailSender>();
            return sp => sp.GetRequiredService<SmtpEmailSender>();
        }), (MessagingProviders.File, () =>
        {
            services.AddSingleton<FileEmailSender>();
            return sp => sp.GetRequiredService<FileEmailSender>();
        }));
        Register(services, MessageChannel.Sms, options.Sms.Provider, (MessagingProviders.Sns, () =>
        {
            services.TryAddAWSService<IAmazonSimpleNotificationService>();
            services.AddSingleton<SnsSmsSender>();
            return sp => sp.GetRequiredService<SnsSmsSender>();
        }), (MessagingProviders.Msg91, () =>
        {
            services.AddHttpClient<Msg91SmsSender>(Msg91SmsSender.HttpClientName, c => c.Timeout = timeout);
            return sp => sp.GetRequiredService<Msg91SmsSender>();
        }), (MessagingProviders.Gupshup, () =>
        {
            services.AddHttpClient<GupshupSmsSender>(GupshupSmsSender.HttpClientName, c => c.Timeout = timeout);
            return sp => sp.GetRequiredService<GupshupSmsSender>();
        }));
        Register(services, MessageChannel.WhatsApp, options.WhatsApp.Provider, (MessagingProviders.Meta, () =>
        {
            services.AddHttpClient<MetaWhatsAppSender>(MetaWhatsAppSender.HttpClientName, c => c.Timeout = timeout);
            return sp => sp.GetRequiredService<MetaWhatsAppSender>();
        }), (MessagingProviders.Msg91, () =>
        {
            services.AddHttpClient<Msg91WhatsAppSender>(Msg91WhatsAppSender.HttpClientName, c => c.Timeout = timeout);
            return sp => sp.GetRequiredService<Msg91WhatsAppSender>();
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
        params (string Name, Func<Func<IServiceProvider, IMessageSender>> Add)[] providers)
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

        var real = providers.FirstOrDefault(p => string.Equals(provider, p.Name, StringComparison.OrdinalIgnoreCase));
        if (real.Add is null)
        {
            var names = string.Join("', '", providers.Select(p => p.Name));
            throw new InvalidOperationException(
                $"Messaging:{channel}:Provider must be '{MessagingProviders.None}', '{MessagingProviders.Log}' or '{names}', not '{provider}'.");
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

        if (Is(options.Email.Provider, MessagingProviders.File) && (!options.Email.File.Allow || string.IsNullOrWhiteSpace(options.Email.File.Folder)))
        {
            failures.Add("Messaging:Email:Provider File is for development and tests only: set Messaging:Email:File:Allow to true and a Folder to use it.");
        }

        if (Is(options.Email.Provider, MessagingProviders.Smtp)
            && (string.IsNullOrWhiteSpace(options.Email.FromAddress) || string.IsNullOrWhiteSpace(options.Email.Smtp.Host)
                || string.IsNullOrWhiteSpace(options.Email.Smtp.UserName) || string.IsNullOrWhiteSpace(options.Email.Smtp.Password)
                || options.Email.Smtp.Port is < 1 or > 65535))
        {
            failures.Add("Messaging:Email:FromAddress and Smtp:Host, Port, UserName and Password are required for the Smtp provider.");
        }

        if (Is(options.Sms.Provider, MessagingProviders.Msg91)
            && (string.IsNullOrWhiteSpace(options.Sms.Msg91.AuthKey) || !Uri.TryCreate(options.Sms.Msg91.BaseUrl, UriKind.Absolute, out _)))
        {
            failures.Add("Messaging:Sms:Msg91:AuthKey and an absolute BaseUrl are required for the Msg91 provider.");
        }

        if (Is(options.Sms.Provider, MessagingProviders.Gupshup)
            && (string.IsNullOrWhiteSpace(options.Sms.Gupshup.UserId) || string.IsNullOrWhiteSpace(options.Sms.Gupshup.Password)
                || !Uri.TryCreate(options.Sms.Gupshup.BaseUrl, UriKind.Absolute, out _)))
        {
            failures.Add("Messaging:Sms:Gupshup:UserId, Password and an absolute BaseUrl are required for the Gupshup provider.");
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

        if (Is(options.WhatsApp.Provider, MessagingProviders.Msg91)
            && (string.IsNullOrWhiteSpace(options.WhatsApp.Msg91.AuthKey) || string.IsNullOrWhiteSpace(options.WhatsApp.Msg91.IntegratedNumber)
                || !Uri.TryCreate(options.WhatsApp.Msg91.BaseUrl, UriKind.Absolute, out _)))
        {
            failures.Add("Messaging:WhatsApp:Msg91:AuthKey, IntegratedNumber and an absolute BaseUrl are required for the Msg91 provider.");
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
