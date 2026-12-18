namespace Dekovino.Api.SystemStatus;

/// <summary>One line of the setup checklist: what is set up, in plain words. Never carries a secret value.</summary>
public sealed record SetupItemDto(string Group, string Name, string State, string Detail);

/// <summary>"Is it configured?": reads this server's settings and reports on or off, never the values of keys or passwords.</summary>
public static class SetupChecklist
{
    public static IReadOnlyList<SetupItemDto> Build(IConfiguration c)
    {
        ArgumentNullException.ThrowIfNull(c);
        var items = new List<SetupItemDto>();
        bool Has(string key) => !string.IsNullOrWhiteSpace(c[key]);
        string Provider(string key) => string.IsNullOrWhiteSpace(c[key]) ? "Log" : c[key]!;

        var email = Provider("Messaging:Email:Provider");
        items.Add(email.Equals("Log", StringComparison.OrdinalIgnoreCase)
            ? new("Email", "Email provider", "Warning", "Emails are only written to the log, not sent. Set the email provider (for example Smtp) to send real emails.")
            : new("Email", "Email provider", "Ok", $"Provider: {email}."));
        items.Add(Has("Messaging:Email:FromAddress") ? new("Email", "Sender address", "Ok", "A sender address is set.") : new("Email", "Sender address", "Warning", "No sender address is set."));
        if (email.Equals("Smtp", StringComparison.OrdinalIgnoreCase))
        {
            items.Add(Has("Messaging:Email:Smtp:UserName") && Has("Messaging:Email:Smtp:Password")
                ? new("Email", "Mail account", "Ok", "A mail user name and password are saved.")
                : new("Email", "Mail account", "Problem", "The mail user name or password is missing. Add them to the saved secrets."));
        }

        items.Add(Has("Notifications:AdminContact:Email")
            ? new("Email", "Admin contact email", "Ok", "Admin alerts and requests are emailed to the admin contact address.")
            : new("Email", "Admin contact email", "Warning", "No admin contact email: admin requests and system alerts are only shown in the app."));

        foreach (var (name, key) in new[] { ("SMS provider", "Messaging:Sms:Provider"), ("WhatsApp provider", "Messaging:WhatsApp:Provider") })
        {
            var provider = Provider(key);
            items.Add(provider.Equals("Log", StringComparison.OrdinalIgnoreCase)
                ? new("SMS and WhatsApp", name, "Info", "Not switched on yet (messages are only written to the log). Expected until DLT / Meta approval.")
                : new("SMS and WhatsApp", name, "Ok", $"Provider: {provider}."));
        }

        var payments = Provider("Payments:Provider");
        items.Add(payments.Equals("Razorpay", StringComparison.OrdinalIgnoreCase)
            ? (Has("Payments:Razorpay:KeyId") && Has("Payments:Razorpay:KeySecret")
                ? new("Payments", "Payment gateway", "Ok", "Razorpay keys are saved.")
                : new("Payments", "Payment gateway", "Problem", "Razorpay is chosen but its keys are missing."))
            : new("Payments", "Payment gateway", "Info", $"Provider: {payments} (not a live gateway)."));

        if (Has("Customers:Otp:FixedCode"))
        {
            items.Add(new("Safety", "Fixed customer sign-in code", "Warning", "A fixed test code is ON: anyone who knows it can sign in as a customer. Fine for staging, switch it off before real customers."));
        }
        else
        {
            items.Add(new("Safety", "Fixed customer sign-in code", "Ok", "Off: customers get a real one-time code."));
        }

        items.Add(string.Equals(c["Database:SeedSampleData"], "true", StringComparison.OrdinalIgnoreCase)
            ? new("Safety", "Sample data", "Info", "Sample data is loaded on an empty database (test environments).")
            : new("Safety", "Sample data", "Ok", "Not loading sample data."));
        items.Add(string.Equals(c["OpenApi:Enabled"], "true", StringComparison.OrdinalIgnoreCase)
            ? new("Safety", "API documentation page (Swagger)", "Info", "Open. Turn it off in production.")
            : new("Safety", "API documentation page (Swagger)", "Ok", "Closed."));
        items.Add(new("Data kept for", "Activity log", "Info", $"{c.GetValue("Audit:RetentionDays", 90)} days, then deleted automatically."));
        items.Add(new("Data kept for", "Security events and browser errors", "Info", $"{c.GetValue("SystemEvents:RetentionDays", 30)} days, then deleted automatically."));
        items.Add(new("Data kept for", "Messages (notices and deliveries)", "Info", $"{c.GetValue("Notifications:Retention:RetentionDays", 15)} days, then deleted (messages still waiting to be sent are kept)."));
        items.Add(Has("ConnectionStrings:HangfireDb") ? new("Jobs", "Job database", "Ok", "The background job database is configured.") : new("Jobs", "Job database", "Problem", "No job database: background jobs cannot run."));
        return items;
    }
}
