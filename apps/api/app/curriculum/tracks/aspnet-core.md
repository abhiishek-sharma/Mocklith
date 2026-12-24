---
title: ASP.NET Core
group: frameworks
summary: Build web APIs in C# with middleware, dependency injection, EF Core and async code.
aliases: ASP.NET, .NET Core, .NET Web API, Entity Framework Core, EF Core
---

# Basic

## A minimal API in one file
An ASP.NET Core app starts in `Program.cs`. The builder part registers services and reads settings. After `Build()`, you describe how requests are handled. With minimal APIs you connect a path to a function, and ASP.NET Core fills its parameters from the route, the query string, the JSON body or the registered services. Controllers are the other style: classes with attributes, which many larger or older projects use. Both run on the same platform. Return the `Results` or `TypedResults` helpers when you need a status code other than 200.

```csharp
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddScoped<BookStore>();

var app = builder.Build();

app.MapGet("/books/{id:int}", async (int id, BookStore store) =>
{
    var book = await store.FindAsync(id);
    return book is null ? Results.NotFound() : Results.Ok(book);
});

app.Run();
```

Question: What are the two main parts of Program.cs, and what belongs in each?
Answer: Before Build you register services and read configuration. After Build you add middleware and map endpoints, which decides how requests are handled.

## Middleware order matters
Middleware is a chain of components that every request passes through. Each one can do work, call the next one, and do more work when the response comes back. It can also stop the request and answer at once. The order in `Program.cs` is the order of execution. Put error handling first, so it can catch errors from everything after it. Authentication must come before authorization, because you must know who the user is before you check what they may do. A wrong order usually gives no error at startup. It only behaves wrongly, for example with a signed-in user who always gets status 401.

```csharp
app.UseExceptionHandler("/error");
app.UseHttpsRedirection();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();

app.Use(async (context, next) =>
{
    context.Response.Headers["X-App-Version"] = "7";
    await next(context);
});

app.MapGet("/account", () => "Private page").RequireAuthorization();
```

Question: Why must UseAuthentication come before UseAuthorization?
Answer: Authentication reads the token or cookie and finds out who the user is. Authorization needs that answer to decide what is allowed. In the wrong order, the user is unknown when the check runs.

## Service lifetimes
ASP.NET Core has dependency injection built in. You register a class once, and other classes ask for it in their constructor. The lifetime says how long an instance lives. Transient gives a new one each time it is asked for. Scoped gives one for each web request. Singleton gives one for the whole app. Database contexts are scoped, so all code in one request shares the same one, and requests do not disturb each other. A singleton is used by many threads at the same time, so it must be safe for that and must not hold data of one user.

```csharp
builder.Services.AddTransient<IPriceFormatter, PriceFormatter>();
builder.Services.AddScoped<OrderService>();
builder.Services.AddSingleton<IClock, UtcClock>();

public class OrderService(ShopContext db, IClock clock)
{
    public async Task CloseAsync(int id)
    {
        var order = await db.Orders.FindAsync(id);
        if (order is null) return;
        order.ClosedAt = clock.UtcNow;
        await db.SaveChangesAsync();
    }
}
```

Question: Which lifetime fits a database context, and why not a singleton?
Answer: Scoped fits, because each request gets its own context and disposes it at the end. A context is not safe for use by several threads, so sharing one between all requests leads to errors and mixed data.

# Intermediate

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

Question: What is the difference between status 401 and status 403?
Answer: 401 means the user is not identified, so they should sign in. 403 means the user is known but does not have the right to do this, so signing in again does not help.

# Advanced

## Captive dependencies and background work
If a singleton takes a scoped service in its constructor, it keeps that one instance for the life of the app. This is called a captive dependency. With a database context, the result is shared use by many threads, old cached data and growing memory. In development, the container checks for this when the app starts and throws an error. Do not silence it by making the context a singleton.

A `BackgroundService` is a singleton as well. It should create a scope for each unit of work and take the scoped services from there. Pass the stopping token to everything you await, so the app can shut down cleanly. An unhandled exception in the service stops the whole host by default, so catch and log errors for each item.

```csharp
public class CleanupWorker(IServiceScopeFactory scopes, ILogger<CleanupWorker> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<ShopContext>();
                await db.Carts.Where(c => c.Expired).ExecuteDeleteAsync(stop);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                log.LogError(e, "Cleanup failed");
            }
        }
    }
}
```

Question: How should a background service use a scoped database context?
Answer: It should create a new scope for each unit of work, get the context from that scope and dispose the scope afterward. Taking the context in the constructor would keep one instance alive for the whole app.

## Blocking calls starve the thread pool
Requests run on threads from a shared pool. When async code awaits a database call, the thread goes back to the pool and serves someone else. If you block with `.Result` or `.Wait()`, the thread is stuck until the call ends. Under load all threads get stuck. The pool adds new ones slowly, so response times jump to seconds while the CPU stays low. Unlike the older ASP.NET, there is usually no deadlock from a request context, so the problem hides until traffic grows.

The fix is to use async code all the way, from the endpoint to the database. Avoid `async void`, because an exception in it can end the process. Do not wrap blocking work in `Task.Run` inside a request either. It only takes another thread from the same pool.

```csharp
// Bad: holds a thread while waiting
app.MapGet("/slow", (PriceClient client) => client.GetAsync().Result);

// Good: gives the thread back while waiting
app.MapGet("/fast", async (PriceClient client, CancellationToken stop) =>
    await client.GetAsync(stop));
```

Question: Response times jump under load, but the CPU is almost idle. How can blocking calls explain this?
Answer: Blocked threads wait and do nothing, so the CPU is idle. The pool has no free threads and adds new ones slowly, so requests queue up. Replace calls such as Result and Wait with await all the way.

## HttpClient reuse and resilience
Creating an `HttpClient` for each call and disposing it looks tidy, but the closed connections stay reserved in the system for a while. Under load you run out of ports. One static client avoids that, but by default it can keep a connection for so long that it misses a DNS change. `IHttpClientFactory` solves both: it reuses the inner handlers and replaces them regularly. Do not store such a client in a singleton, or that instance keeps its old handler. A single long-lived client with `PooledConnectionLifetime` set is the other good choice.

Every outside call also needs a timeout. Retry only errors that may pass, wait longer between tries, and add some randomness. Retry a request that changes data only if the other side can recognize a repeat. A circuit breaker stops calls to a service that keeps failing.

```csharp
builder.Services
    .AddHttpClient<PriceClient>(c =>
    {
        c.BaseAddress = new Uri("https://api.example.com");
    })
    .AddStandardResilienceHandler();

public class PriceClient(HttpClient http)
{
    public Task<Price?> GetAsync(string sku, CancellationToken stop) =>
        http.GetFromJsonAsync<Price>($"/prices/{sku}", stop);
}
```

Question: Why is it wrong to create and dispose a new HttpClient for every request?
Answer: Each one opens new connections, and closed connections keep their port reserved for a while. Under load the machine runs out of ports. Use IHttpClientFactory or one long-lived client that renews its connections.
