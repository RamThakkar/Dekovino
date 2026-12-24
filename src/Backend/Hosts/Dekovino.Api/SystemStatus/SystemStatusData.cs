using System.Text.Json;
using Npgsql;

namespace Dekovino.Api.SystemStatus;

/// <summary>One saved system event: a security event (failed sign-in, lock-out, token reuse), a browser error, or an alert that was sent.</summary>
public sealed record SystemEventDto(long Id, string Kind, string Severity, int? EventId, string Message, string? Source, DateTimeOffset OccurredAtUtc);

/// <summary>One change made in the admin or portals: who, what, when, and which fields.</summary>
public sealed record ActivityDto(long Id, string Area, string UserId, string Action, string Entity, string? EntityId, DateTimeOffset OccurredAtUtc, IReadOnlyList<string> Changed, string? CorrelationId, string? UserName = null, string? UserRole = null, string? UserContact = null, string? EntityLabel = null);

public sealed record PageOf<T>(IReadOnlyList<T> Items, int TotalCount, int PageNumber, int PageSize)
{
    /// <summary>Same paging fields as every other list in the API (the screens read it).</summary>
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
}

public sealed record JobServerDto(string Name, DateTimeOffset LastHeartbeatUtc);
public sealed record FailedJobDto(long Id, string Job, DateTimeOffset CreatedAtUtc, string? Reason);
public sealed record JobsDto(
    bool Available, string? Problem, IReadOnlyList<JobServerDto> Servers, int Succeeded, int Failed, int Processing, int Scheduled, int Enqueued,
    IReadOnlyList<FailedJobDto> RecentFailures, DateTimeOffset? LastWorkerHeartbeatUtc);

/// <summary>
/// Reads and writes the small operational tables behind the System health page with plain SQL on the platform database
/// (<c>ConnectionStrings:Default</c>) and the job database (<c>ConnectionStrings:HangfireDb</c>): system events (new table
/// <c>ops."SystemEvents"</c>, created if missing), the audit trail (<c>audit."AuditEntries"</c>) and the worker's job storage
/// (read-only). Nothing here changes business data.
/// </summary>
public sealed class SystemStatusData
{
    private readonly string _platform;
    private readonly string? _jobs;
    private readonly SemaphoreSlim _ensure = new(1, 1);
    private bool _ready;

    public SystemStatusData(IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        _platform = configuration.GetConnectionString("Default") ?? string.Empty;
        _jobs = configuration.GetConnectionString("HangfireDb");
    }

    public bool HasPlatformDatabase => !string.IsNullOrWhiteSpace(_platform);

    private async Task EnsureAsync(CancellationToken cancellationToken)
    {
        if (_ready)
        {
            return;
        }

        await _ensure.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (_ready)
            {
                return;
            }

            await using var connection = new NpgsqlConnection(_platform);
            await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
            await using var command = connection.CreateCommand();
            command.CommandText = """
                CREATE SCHEMA IF NOT EXISTS ops;
                CREATE TABLE IF NOT EXISTS ops."SystemEvents" (
                    "Id" bigserial PRIMARY KEY,
                    "Kind" varchar(32) NOT NULL,
                    "Severity" varchar(16) NOT NULL,
                    "EventId" integer NULL,
                    "Message" varchar(2000) NOT NULL,
                    "Source" varchar(512) NULL,
                    "OccurredAtUtc" timestamptz NOT NULL DEFAULT now());
                CREATE INDEX IF NOT EXISTS "IX_SystemEvents_Kind_Time" ON ops."SystemEvents" ("Kind", "OccurredAtUtc" DESC);
                """;
            await command.ExecuteNonQueryAsync(cancellationToken).ConfigureAwait(false);
            _ready = true;
        }
        finally
        {
            _ensure.Release();
        }
    }

    public async Task AddEventAsync(string kind, string severity, int? eventId, string message, string? source, CancellationToken cancellationToken = default)
    {
        await EnsureAsync(cancellationToken).ConfigureAwait(false);
        await using var connection = new NpgsqlConnection(_platform);
        await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
        await using var command = connection.CreateCommand();
        command.CommandText = """INSERT INTO ops."SystemEvents" ("Kind","Severity","EventId","Message","Source") VALUES (@k,@s,@e,@m,@src)""";
        command.Parameters.AddWithValue("k", kind);
        command.Parameters.AddWithValue("s", severity);
        command.Parameters.AddWithValue("e", (object?)eventId ?? DBNull.Value);
        command.Parameters.AddWithValue("m", Clip(message, 2000) ?? string.Empty);
        command.Parameters.AddWithValue("src", (object?)Clip(source, 512) ?? DBNull.Value);
        await command.ExecuteNonQueryAsync(cancellationToken).ConfigureAwait(false);
    }

    public async Task<PageOf<SystemEventDto>> ListEventsAsync(string kind, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        await EnsureAsync(cancellationToken).ConfigureAwait(false);
        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 1, 100);
        await using var connection = new NpgsqlConnection(_platform);
        await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
        int total;
        await using (var count = connection.CreateCommand())
        {
            count.CommandText = """SELECT count(*) FROM ops."SystemEvents" WHERE "Kind" = @k""";
            count.Parameters.AddWithValue("k", kind);
            total = Convert.ToInt32(await count.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false), System.Globalization.CultureInfo.InvariantCulture);
        }

        var items = new List<SystemEventDto>();
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT "Id","Kind","Severity","EventId","Message","Source","OccurredAtUtc" FROM ops."SystemEvents"
            WHERE "Kind" = @k ORDER BY "OccurredAtUtc" DESC, "Id" DESC LIMIT @take OFFSET @skip
            """;
        command.Parameters.AddWithValue("k", kind);
        command.Parameters.AddWithValue("take", pageSize);
        command.Parameters.AddWithValue("skip", (pageNumber - 1) * pageSize);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
        while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
        {
            items.Add(new SystemEventDto(
                reader.GetInt64(0), reader.GetString(1), reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetInt32(3), reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetString(5), reader.GetFieldValue<DateTimeOffset>(6)));
        }

        await reader.DisposeAsync().ConfigureAwait(false);
        if (kind == "Security")
        {
            items = await WithEmailsAsync(items, cancellationToken).ConfigureAwait(false);
        }

        return new PageOf<SystemEventDto>(items, total, pageNumber, pageSize);
    }

    private static readonly System.Text.RegularExpressions.Regex GuidPattern = new(
        "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}", System.Text.RegularExpressions.RegexOptions.Compiled);

    /// <summary>
    /// Security events are saved with user ids only. When they are shown, ids that belong to a user are replaced by that user's
    /// email so the list is readable. The saved event is not changed; other ids (sessions) stay as they are.
    /// </summary>
    private async Task<List<SystemEventDto>> WithEmailsAsync(List<SystemEventDto> items, CancellationToken cancellationToken)
    {
        var ids = items.SelectMany(item => GuidPattern.Matches(item.Message).Select(match => Guid.Parse(match.Value))).Distinct().ToArray();
        if (ids.Length == 0)
        {
            return items;
        }

        var emails = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        await using var lookup = new NpgsqlConnection(_platform);
        await lookup.OpenAsync(cancellationToken).ConfigureAwait(false);
        await using var command = lookup.CreateCommand();
        command.CommandText = """SELECT "Id","Email" FROM identity."AspNetUsers" WHERE "Id" = ANY(@ids) AND "Email" IS NOT NULL""";
        command.Parameters.Add(new NpgsqlParameter("ids", NpgsqlTypes.NpgsqlDbType.Array | NpgsqlTypes.NpgsqlDbType.Uuid) { Value = ids });
        await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
        while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
        {
            emails[reader.GetGuid(0).ToString()] = reader.GetString(1);
        }

        return [.. items.Select(item => item with
        {
            Message = GuidPattern.Replace(item.Message, match => emails.TryGetValue(match.Value, out var email) ? email : match.Value),
        })];
    }

    /// <summary>When an alert of this kind was last sent (so a restart does not repeat it), or null.</summary>
    public async Task<DateTimeOffset?> LastEventAtAsync(string kind, string source, CancellationToken cancellationToken = default)
    {
        await EnsureAsync(cancellationToken).ConfigureAwait(false);
        await using var connection = new NpgsqlConnection(_platform);
        await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
        await using var command = connection.CreateCommand();
        command.CommandText = """SELECT max("OccurredAtUtc") FROM ops."SystemEvents" WHERE "Kind" = @k AND "Source" = @s""";
        command.Parameters.AddWithValue("k", kind);
        command.Parameters.AddWithValue("s", source);
        var value = await command.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false);
        return value is DateTime or DateTimeOffset ? new DateTimeOffset(Convert.ToDateTime(value, System.Globalization.CultureInfo.InvariantCulture).ToUniversalTime(), TimeSpan.Zero) : null;
    }

    /// <summary>Removes events older than <paramref name="keepDays"/> days.</summary>
    public async Task PurgeAsync(int keepDays, CancellationToken cancellationToken = default)
    {
        await EnsureAsync(cancellationToken).ConfigureAwait(false);
        await using var connection = new NpgsqlConnection(_platform);
        await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
        await using var command = connection.CreateCommand();
        command.CommandText = """DELETE FROM ops."SystemEvents" WHERE "OccurredAtUtc" < now() - make_interval(days => @d)""";
        command.Parameters.AddWithValue("d", Math.Max(1, keepDays));
        await command.ExecuteNonQueryAsync(cancellationToken).ConfigureAwait(false);
    }

    /// <summary>The audit trail, newest first. Filters are optional; values are redacted when saved, and only field names are returned.</summary>
    public async Task<PageOf<ActivityDto>> ListActivityAsync(
        string? user, string? entity, string? action, DateTimeOffset? from, DateTimeOffset? to, int pageNumber, int pageSize, CancellationToken cancellationToken = default)
    {
        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var userIds = await UserIdsAsync(user, cancellationToken).ConfigureAwait(false);
        const string where = """
            WHERE (@userIds IS NULL OR "UserId" = ANY(@userIds))
              AND (@entity IS NULL OR "EntityName" ILIKE @entity)
              AND (@action IS NULL OR "Action" = @action)
              AND (@from IS NULL OR "OccurredAtUtc" >= @from)
              AND (@to IS NULL OR "OccurredAtUtc" < @to)
            """;
        await using var connection = new NpgsqlConnection(_platform);
        await connection.OpenAsync(cancellationToken).ConfigureAwait(false);

        NpgsqlCommand Make(string sql)
        {
            var command = connection.CreateCommand();
            command.CommandText = sql;
            command.Parameters.Add(new NpgsqlParameter("userIds", NpgsqlTypes.NpgsqlDbType.Array | NpgsqlTypes.NpgsqlDbType.Varchar) { Value = userIds is null ? DBNull.Value : userIds });
            command.Parameters.Add(new NpgsqlParameter("entity", NpgsqlTypes.NpgsqlDbType.Varchar) { Value = string.IsNullOrWhiteSpace(entity) ? DBNull.Value : $"%{entity.Trim()}%" });
            command.Parameters.Add(new NpgsqlParameter("action", NpgsqlTypes.NpgsqlDbType.Integer) { Value = ActionNumber(action) is { } number ? number : DBNull.Value });
            command.Parameters.Add(new NpgsqlParameter("from", NpgsqlTypes.NpgsqlDbType.TimestampTz) { Value = from?.UtcDateTime ?? (object)DBNull.Value });
            command.Parameters.Add(new NpgsqlParameter("to", NpgsqlTypes.NpgsqlDbType.TimestampTz) { Value = to?.UtcDateTime ?? (object)DBNull.Value });
            return command;
        }

        int total;
        await using (var count = Make($"""SELECT count(*) FROM audit."AuditEntries" {where}"""))
        {
            total = Convert.ToInt32(await count.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false), System.Globalization.CultureInfo.InvariantCulture);
        }

        var items = new List<ActivityDto>();
        await using var list = Make($"""
            SELECT "Id","ApplicationName","UserId","Action","EntityName","EntityId","OccurredAtUtc","NewValues","OldValues","CorrelationId"
            FROM audit."AuditEntries" {where} ORDER BY "OccurredAtUtc" DESC, "Id" DESC LIMIT @take OFFSET @skip
            """);
        list.Parameters.AddWithValue("take", pageSize);
        list.Parameters.AddWithValue("skip", (pageNumber - 1) * pageSize);
        await using var reader = await list.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
        while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
        {
            var changed = FieldNames(reader.IsDBNull(7) ? null : reader.GetString(7), reader.IsDBNull(8) ? null : reader.GetString(8));
            items.Add(new ActivityDto(
                reader.GetInt64(0), reader.GetString(1), reader.IsDBNull(2) ? "system" : reader.GetString(2), ActionName(reader.GetInt32(3)), reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetString(5), reader.GetFieldValue<DateTimeOffset>(6), changed, reader.IsDBNull(9) ? null : reader.GetString(9)));
        }

        items = await WithEntityLabelsAsync(items, cancellationToken).ConfigureAwait(false);
        return new PageOf<ActivityDto>(await WithPeopleAsync(items, cancellationToken).ConfigureAwait(false), total, pageNumber, pageSize);
    }

    /// <summary>
    /// The "By" filter: a user id (as before), or an email address, mobile number or name. Returns null for "everyone";
    /// an empty list (nothing matched) shows no rows. Never throws: if the lookup fails it falls back to the typed text as an id.
    /// </summary>
    private async Task<string[]?> UserIdsAsync(string? typed, CancellationToken cancellationToken)
    {
        var text = typed?.Trim();
        if (string.IsNullOrEmpty(text))
        {
            return null;
        }

        if (Guid.TryParse(text, out _) || string.Equals(text, "system", StringComparison.OrdinalIgnoreCase))
        {
            return [text];
        }

        try
        {
            var digits = new string(text.Where(char.IsDigit).ToArray());
            var phones = new List<string>();
            if (digits.Length >= 10)
            {
                var ten = digits[^10..];
                phones.AddRange([text, $"+91{ten}", ten, $"+{digits}"]);
            }

            await using var lookup = new NpgsqlConnection(_platform);
            await lookup.OpenAsync(cancellationToken).ConfigureAwait(false);
            await using var command = lookup.CreateCommand();
            command.CommandText = """
                SELECT u."Id"::text FROM identity."AspNetUsers" u
                WHERE u."Email" ILIKE @like OR u."FullName" ILIKE @like OR u."PhoneNumber" = ANY(@phones)
                LIMIT 200
                """;
            command.Parameters.Add(new NpgsqlParameter("like", NpgsqlTypes.NpgsqlDbType.Varchar) { Value = $"%{text.Replace("\\", "\\\\", StringComparison.Ordinal).Replace("%", "\\%", StringComparison.Ordinal).Replace("_", "\\_", StringComparison.Ordinal)}%" });
            command.Parameters.Add(new NpgsqlParameter("phones", NpgsqlTypes.NpgsqlDbType.Array | NpgsqlTypes.NpgsqlDbType.Varchar) { Value = phones.ToArray() });
            var ids = new List<string>();
            await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
            while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
            {
                ids.Add(reader.GetString(0));
            }

            return [.. ids];
        }
        catch (Exception exception) when (exception is NpgsqlException or InvalidOperationException)
        {
            return [text];
        }
    }

    /// <summary>Adds a readable name for each changed record (taken from the Name/Title the audit trail itself recorded for it) so the log does not show only an id. Never fails the list.</summary>
    private async Task<List<ActivityDto>> WithEntityLabelsAsync(List<ActivityDto> items, CancellationToken cancellationToken)
    {
        var ids = items.Where(item => !string.IsNullOrEmpty(item.EntityId)).Select(item => item.EntityId!).Distinct().ToArray();
        if (ids.Length == 0)
        {
            return items;
        }

        try
        {
            var labels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            await using var lookup = new NpgsqlConnection(_platform);
            await lookup.OpenAsync(cancellationToken).ConfigureAwait(false);
            await using var command = lookup.CreateCommand();
            command.CommandText = """
                SELECT DISTINCT ON ("EntityName","EntityId") "EntityName","EntityId",
                       COALESCE(n->>'Name', n->>'Title', n->>'DisplayName', n->>'FullName', n->>'OrderNumber', n->>'Code', o->>'Name', o->>'Title', o->>'DisplayName', o->>'FullName', o->>'OrderNumber', o->>'Code') AS label
                FROM (SELECT "EntityName","EntityId","OccurredAtUtc","Id","NewValues"::jsonb AS n,"OldValues"::jsonb AS o
                      FROM audit."AuditEntries" WHERE "EntityId" = ANY(@ids)) t
                WHERE COALESCE(n->>'Name', n->>'Title', n->>'DisplayName', n->>'FullName', n->>'OrderNumber', n->>'Code', o->>'Name', o->>'Title', o->>'DisplayName', o->>'FullName', o->>'OrderNumber', o->>'Code') IS NOT NULL
                ORDER BY "EntityName","EntityId","OccurredAtUtc" DESC,"Id" DESC
                """;
            command.Parameters.Add(new NpgsqlParameter("ids", NpgsqlTypes.NpgsqlDbType.Array | NpgsqlTypes.NpgsqlDbType.Varchar) { Value = ids });
            await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
            while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
            {
                labels[reader.GetString(0) + "|" + reader.GetString(1)] = reader.GetString(2);
            }

            return items.Select(item => item.EntityId is not null && labels.TryGetValue(item.Entity + "|" + item.EntityId, out var label) ? item with { EntityLabel = label } : item).ToList();
        }
        catch (Exception exception) when (exception is NpgsqlException or InvalidOperationException)
        {
            return items;
        }
    }

    /// <summary>Adds who each change was made by (name, role, email or mobile) so the log reads without looking up ids. Never fails the list: without a match the id is all there is.</summary>
    private async Task<List<ActivityDto>> WithPeopleAsync(List<ActivityDto> items, CancellationToken cancellationToken)
    {
        var ids = items.Select(item => Guid.TryParse(item.UserId, out var id) ? id : (Guid?)null).Where(id => id is not null).Select(id => id!.Value).Distinct().ToArray();
        if (ids.Length == 0)
        {
            return items;
        }

        try
        {
            var people = new Dictionary<string, (string? Name, string? Role, string? Contact)>(StringComparer.OrdinalIgnoreCase);
            await using var lookup = new NpgsqlConnection(_platform);
            await lookup.OpenAsync(cancellationToken).ConfigureAwait(false);
            await using var command = lookup.CreateCommand();
            command.CommandText = """
                SELECT u."Id", u."FullName", u."Email", u."PhoneNumber", string_agg(r."Name", ', ' ORDER BY r."Name")
                FROM identity."AspNetUsers" u
                LEFT JOIN identity."AspNetUserRoles" ur ON ur."UserId" = u."Id"
                LEFT JOIN identity."AspNetRoles" r ON r."Id" = ur."RoleId"
                WHERE u."Id" = ANY(@ids)
                GROUP BY u."Id", u."FullName", u."Email", u."PhoneNumber"
                """;
            command.Parameters.Add(new NpgsqlParameter("ids", NpgsqlTypes.NpgsqlDbType.Array | NpgsqlTypes.NpgsqlDbType.Uuid) { Value = ids });
            await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
            while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
            {
                var email = reader.IsDBNull(2) ? null : reader.GetString(2);
                var phone = reader.IsDBNull(3) ? null : reader.GetString(3);
                people[reader.GetGuid(0).ToString()] = (reader.IsDBNull(1) ? null : reader.GetString(1), reader.IsDBNull(4) ? null : reader.GetString(4), email ?? phone);
            }

            return items.Select(item => people.TryGetValue(item.UserId, out var person) ? item with { UserName = person.Name, UserRole = person.Role, UserContact = person.Contact } : item).ToList();
        }
        catch (Exception exception) when (exception is NpgsqlException or InvalidOperationException)
        {
            return items;
        }
    }

    /// <summary>The worker's job storage: alive (heartbeat), counts by state and the latest failures. Never throws; says why when unavailable.</summary>
    public async Task<JobsDto> JobsAsync(CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_jobs))
        {
            return Unavailable("The job database is not configured on this server.");
        }

        try
        {
            await using var connection = new NpgsqlConnection(_jobs);
            await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
            var servers = new List<JobServerDto>();
            await using (var command = connection.CreateCommand())
            {
                command.CommandText = """SELECT "id","lastheartbeat" FROM hangfire.server ORDER BY "lastheartbeat" DESC""";
                await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
                while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
                {
                    servers.Add(new JobServerDto(reader.GetString(0), new DateTimeOffset(reader.GetDateTime(1), TimeSpan.Zero)));
                }
            }

            var counts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            await using (var command = connection.CreateCommand())
            {
                command.CommandText = """SELECT "statename", count(*) FROM hangfire.job WHERE "statename" IS NOT NULL GROUP BY "statename" """;
                await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
                while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
                {
                    counts[reader.GetString(0)] = (int)reader.GetInt64(1);
                }
            }

            var failures = new List<FailedJobDto>();
            await using (var command = connection.CreateCommand())
            {
                command.CommandText = """
                    SELECT j."id", j."invocationdata"::text, j."createdat", s."reason"
                    FROM hangfire.job j LEFT JOIN hangfire.state s ON s."id" = j."stateid"
                    WHERE j."statename" = 'Failed' ORDER BY j."createdat" DESC LIMIT 20
                    """;
                await using var reader = await command.ExecuteReaderAsync(cancellationToken).ConfigureAwait(false);
                while (await reader.ReadAsync(cancellationToken).ConfigureAwait(false))
                {
                    failures.Add(new FailedJobDto(reader.GetInt64(0), JobName(reader.IsDBNull(1) ? null : reader.GetString(1)), new DateTimeOffset(reader.GetDateTime(2), TimeSpan.Zero),
                        reader.IsDBNull(3) ? null : Clip(reader.GetString(3), 300)));
                }
            }

            int Count(string state) => counts.TryGetValue(state, out var n) ? n : 0;
            return new JobsDto(true, null, servers, Count("Succeeded"), Count("Failed"), Count("Processing"), Count("Scheduled"), Count("Enqueued"), failures,
                servers.Count == 0 ? null : servers.Max(s => s.LastHeartbeatUtc));
        }
        catch (Exception exception) when (exception is NpgsqlException or InvalidOperationException or System.Net.Sockets.SocketException)
        {
            return Unavailable("The job database could not be read.");
        }

        static JobsDto Unavailable(string why) => new(false, why, [], 0, 0, 0, 0, 0, [], null);
    }

    private static string JobName(string? invocationJson)
    {
        if (string.IsNullOrWhiteSpace(invocationJson))
        {
            return "Job";
        }

        try
        {
            using var document = JsonDocument.Parse(invocationJson);
            var type = document.RootElement.TryGetProperty("Type", out var t) ? t.GetString() : null;
            var name = type?.Split(',')[0].Split('.')[^1];
            return string.IsNullOrWhiteSpace(name) ? "Job" : name;
        }
        catch (JsonException)
        {
            return "Job";
        }
    }

    private static IReadOnlyList<string> FieldNames(string? newValues, string? oldValues)
    {
        var names = new List<string>();
        foreach (var json in new[] { newValues, oldValues })
        {
            if (string.IsNullOrWhiteSpace(json))
            {
                continue;
            }

            try
            {
                using var document = JsonDocument.Parse(json);
                if (document.RootElement.ValueKind == JsonValueKind.Object)
                {
                    foreach (var property in document.RootElement.EnumerateObject().Where(p => !names.Contains(p.Name)))
                    {
                        names.Add(property.Name);
                    }
                }
            }
            catch (JsonException)
            {
                // Not an object: nothing to list.
            }
        }

        return names.Take(12).ToList();
    }

    private static int? ActionNumber(string? action) => action?.Trim().ToLowerInvariant() switch { "created" => 1, "updated" => 2, "deleted" => 3, _ => null };

    private static string ActionName(int action) => action switch { 1 => "Created", 2 => "Updated", 3 => "Deleted", _ => "Changed" };

    private static string? Clip(string? value, int max) => value is null ? null : value.Length <= max ? value : value[..max];
}
