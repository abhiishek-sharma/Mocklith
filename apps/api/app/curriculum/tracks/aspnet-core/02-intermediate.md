---
title: Going further
level: intermediate
---

## Configuration and options
Settings come from several sources: `appsettings.json`, a file for the environment, environment variables and command line arguments. A later source overrides an earlier one. Bind a section to a small class and inject it as `IOptions<T>`, so code does not depend on text keys. Validate the values at startup, or a missing setting shows up only when a user reaches that code.

`IOptions<T>` keeps the values from the start. `IOptionsSnapshot<T>` reads them again for each request, and `IOptionsMonitor<T>` always gives the current value, also in singletons. Never put secrets in `appsettings.json`, since it is committed with the code. Use user secrets on your computer and a secret store or environment variables on servers.

```csharp
public class MailOptions
{
    [Required] public string Host { get; set; } = "";
    [Range(1, 65535)] public int Port { get; set; } = 587;
}

builder.Services
    .AddOptions<MailOptions>()
    .BindConfiguration("Mail")
    .ValidateDataAnnotations()
    .ValidateOnStart();

public class Mailer(IOptions<MailOptions> options)
{
    private readonly MailOptions _mail = options.Value;
}
```

### Key points

- The app fails at startup if a setting is missing or wrong, so a bad deploy is noticed at once.

### Questions

Question: What does ValidateOnStart give you compared with checking the settings when they are used?
Answer: The app fails at startup if a setting is missing or wrong, so a bad deploy is noticed at once. Otherwise the error appears only when some request first uses that setting.

## EF Core queries that stay fast
Entity Framework Core turns LINQ into SQL. The query runs when you ask for results, for example with `ToListAsync`. Everything after that point works in memory, so filtering after `ToListAsync` first loads the whole table. For pages that only read, select just the needed fields into a small class. The SQL is smaller, and related data comes in the same query. If you load entities only to read them, add `AsNoTracking`, so the context does not keep a copy to detect changes.

Lazy loading, if you turn it on, can cause one extra query per row. Loading several lists with `Include` can multiply rows in one big join. `AsSplitQuery` uses separate queries instead.

```csharp
var page = await db.Orders
    .Where(o => o.Status == OrderStatus.Open)
    .OrderBy(o => o.Id)
    .Select(o => new OrderRow(o.Id, o.Customer.Name, o.Lines.Count))
    .Take(50)
    .ToListAsync(cancellationToken);
```

### Key points

- ToListAsync runs the query, so the whole table is loaded into memory before the filter.

### Questions

Question: Why is it a problem to call ToListAsync first and then filter with Where?
Answer: ToListAsync runs the query, so the whole table is loaded into memory before the filter. Put Where before it, and the database does the filtering and returns only the matching rows.

## Policies decide what a user may do
Authentication gives you a user with claims, which are facts such as an id, a role or a department. Authorization uses those facts. A policy is a named set of rules that you define once and attach to endpoints. This is clearer than checking roles by hand in many places. A fallback policy can require a signed-in user everywhere, so that a new endpoint is not public by mistake.

A policy on the endpoint cannot know who owns a record, because the record is not loaded yet. Check that in your code after loading it, or put the owner in the query. Also know the status codes: 401 means we do not know who you are, and 403 means we know you, but you may not do this.

```csharp
builder.Services.AddAuthorizationBuilder()
    .AddPolicy("CanRefund", p => p
        .RequireRole("Finance")
        .RequireClaim("region"))
    .SetFallbackPolicy(new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build());

app.MapPost("/orders/{id:int}/refund", RefundAsync)
   .RequireAuthorization("CanRefund");
```

### Key points

- 401 means the user is not identified, so they should sign in.

### Questions

Question: What is the difference between status 401 and status 403?
Answer: 401 means the user is not identified, so they should sign in. 403 means the user is known but does not have the right to do this, so signing in again does not help.
