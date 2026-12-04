using System.Collections.Concurrent;
using System.Globalization;
using System.Text.RegularExpressions;
using Dekovino.BuildingBlocks.Abstractions.Persistence;
using Dekovino.BuildingBlocks.Persistence.EFCore.Modules;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Dekovino.BuildingBlocks.Persistence.EFCore.Codes;

/// <summary>How one kind of code looks, bound from <c>Codes:&lt;kind&gt;</c>.</summary>
public sealed class CodeFormat
{
    public string Prefix { get; set; } = string.Empty;

    public string Separator { get; set; } = "-";

    /// <summary>Minimum number of digits (zero-padded); larger numbers simply grow.</summary>
    public int Digits { get; set; } = 4;
}

/// <summary>All code formats by kind (case-insensitive), bound from <c>Codes</c>.</summary>
public sealed class CodeFormats : Dictionary<string, CodeFormat>
{
    public const string SectionName = "Codes";

    public CodeFormats()
        : base(StringComparer.OrdinalIgnoreCase)
    {
    }
}

public static partial class CodeSequences
{
    /// <summary>Declares the sequence behind <paramref name="kind"/> in a module model (its default schema).</summary>
    public static ModelBuilder HasCodeSequence(this ModelBuilder modelBuilder, string kind)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.HasSequence<long>(SequenceName(kind)).StartsAt(1).IncrementsBy(1);
        return modelBuilder;
    }

    public static string SequenceName(string kind) =>
        Kind().IsMatch(kind ?? throw new ArgumentNullException(nameof(kind)))
            ? "Code_" + kind.Replace('-', '_')
            : throw new ArgumentException($"Code kind '{kind}' must be lower-case letters, digits and dashes.", nameof(kind));

    [GeneratedRegex("^[a-z][a-z0-9-]*$")]
    private static partial Regex Kind();
}

/// <summary>
/// <see cref="ICodeGenerator"/> over SQL Server sequences. Finds the module context
/// whose model declares the kind's sequence (cached), takes the next value and
/// formats it with <see cref="CodeFormat"/>.
/// </summary>
internal sealed class SequenceCodeGenerator : ICodeGenerator
{
    private static readonly ConcurrentDictionary<string, (Type Context, string Sql)> Sequences = new(StringComparer.OrdinalIgnoreCase);

    private readonly DbContextRegistry _registry;
    private readonly IServiceProvider _scope;
    private readonly CodeFormats _formats;

    public SequenceCodeGenerator(DbContextRegistry registry, IServiceProvider scope, IOptions<CodeFormats> formats)
    {
        ArgumentNullException.ThrowIfNull(formats);
        _registry = registry;
        _scope = scope;
        _formats = formats.Value;
    }

    public async Task<string> NextAsync(string kind, CancellationToken cancellationToken = default)
    {
        if (!_formats.TryGetValue(kind, out var format) || string.IsNullOrWhiteSpace(format.Prefix))
        {
            throw new InvalidOperationException($"{CodeFormats.SectionName}:{kind}:Prefix is not configured.");
        }

        var (contextType, sql) = Sequences.GetOrAdd(kind, Locate);
        var db = (DbContext)_scope.GetRequiredService(contextType);

        // Plain command, not an EF query: SQL Server rejects NEXT VALUE FOR inside the
        // derived table EF may wrap a raw query in. Joins the context's transaction, if any.
        var connection = db.Database.GetDbConnection();
        var opened = connection.State != System.Data.ConnectionState.Open;
        if (opened)
        {
            await db.Database.OpenConnectionAsync(cancellationToken).ConfigureAwait(false);
        }

        long value;
        try
        {
            await using var command = connection.CreateCommand();
#pragma warning disable CA2100 // Built only from validated sequence identifiers declared in code.
            command.CommandText = sql;
#pragma warning restore CA2100
            command.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
            value = Convert.ToInt64(await command.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false), CultureInfo.InvariantCulture);
        }
        finally
        {
            if (opened)
            {
                await db.Database.CloseConnectionAsync().ConfigureAwait(false);
            }
        }
        return format.Prefix + format.Separator + value.ToString("D" + format.Digits.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);
    }

    private (Type, string) Locate(string kind)
    {
        var name = CodeSequences.SequenceName(kind);
        foreach (var type in _registry.ContextTypes)
        {
            var model = ((DbContext)_scope.GetRequiredService(type)).Model;
            var sequence = model.GetSequences().FirstOrDefault(s => s.Name == name);
            if (sequence is not null)
            {
                // Names are validated identifiers from code, never user input.
                var schema = sequence.Schema ?? model.GetDefaultSchema() ?? "dbo";
                return (type, string.Concat("SELECT NEXT VALUE FOR [", schema, "].[", name, "]"));
            }
        }

        throw new InvalidOperationException($"No module model declares the code sequence for '{kind}' (HasCodeSequence).");
    }
}

internal static class CodeGeneratorRegistration
{
    public static IServiceCollection AddCodeGenerator(this IServiceCollection services, IConfiguration configuration)
    {
        if (services.Any(d => d.ServiceType == typeof(ICodeGenerator)))
        {
            return services;
        }

        services.AddOptions<CodeFormats>().Bind(configuration.GetSection(CodeFormats.SectionName));
        services.TryAddScoped<ICodeGenerator, SequenceCodeGenerator>();
        return services;
    }
}
