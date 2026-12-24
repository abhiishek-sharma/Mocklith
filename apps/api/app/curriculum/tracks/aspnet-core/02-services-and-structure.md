---
title: Services, settings and structure
level: basic
---

## Dependency injection and lifetimes
A class that writes `new MailClient("smtp.example.com")` inside its own code is tied to that client. You cannot test it without sending mail, and when the client needs one more argument you change every place that creates it. **Dependency injection** turns this around. A class says in its constructor what it needs, and something else provides it. In ASP.NET Core this something is the built-in **container**.

```csharp
public interface IClock
{
    DateTimeOffset Now { get; }
}

public class SystemClock : IClock
{
    public DateTimeOffset Now => DateTimeOffset.UtcNow;
}

public class RentalService(RentalDb db, IClock clock, ILogger<RentalService> log)
{
    public async Task CloseAsync(int id, CancellationToken stop)
    {
        Rental rental = await db.Rentals.SingleAsync(r => r.Id == id, stop);
        rental.EndedAt = clock.Now;
        await db.SaveChangesAsync(stop);
        log.LogInformation("Rental {RentalId} closed", id);
    }
}
```

`RentalService` makes nothing. In a test you give it a clock that always shows the same time. (.NET has a ready class for this purpose, `TimeProvider`. Here a small interface shows the idea.) The recipes stand in `Program.cs`:

```csharp
builder.Services.AddSingleton<IClock, SystemClock>();
builder.Services.AddScoped<RentalService>();
```

When a handler asks for `RentalService`, the container reads the constructor, creates or finds each argument, and their arguments, and passes everything in. If a recipe is missing you get `Unable to resolve service for type ... while attempting to activate ...`. The message names both sides: what is missing and who wanted it.

### Three lifetimes

The **lifetime** says how long one object is used.

| Method | One object for | Typical use |
|---|---|---|
| `AddTransient` | each time somebody asks | small helpers without state |
| `AddScoped` | one request | database context, services that use it |
| `AddSingleton` | the whole app | clocks, caches, clients, settings |

A **scope** is a time span with its own scoped objects. ASP.NET Core opens one for each request and closes it at the end. All code in one request that asks for `RentalDb` gets the same object, so the changes are saved together. The next request gets a new one.

At the end of the scope the container calls `Dispose` on the objects that it made. Do not dispose injected services yourself, since somebody else in the same request may still use them.

A singleton is used by many requests at the same moment, on several threads. It must be safe for that, and it must not hold data of one user.

### The captive dependency

What happens if a singleton takes a scoped service in its constructor? The singleton lives as long as the app and keeps that one object. It is **captive**. With a database context, many threads now use an object that allows only one, its memory grows, and its data gets old.

```csharp
public class PriceCache(RentalDb db)      // wrong: scoped inside a singleton
{
}

builder.Services.AddSingleton<PriceCache>();
```

In Development the container checks this at the start and throws `Cannot consume scoped service`. The check costs time, so it is off in Production. Do not repair the message by making the context a singleton too. Ask for a scope when you need one:

```csharp
public class PriceCache(IServiceScopeFactory scopes)
{
    public async Task ReloadAsync(CancellationToken stop)
    {
        await using AsyncServiceScope scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<RentalDb>();
        Prices = await db.Prices.AsNoTracking().ToListAsync(stop);
    }

    public IReadOnlyList<Price> Prices { get; private set; } = [];
}
```

### More ways to register

- **A factory**: `AddSingleton<IStorage>(sp => new DiskStorage(path))` for values that the container cannot guess.
- **Several implementations**: register `IDiscount` three times and ask for `IEnumerable<IDiscount>` to get all. If you ask for one `IDiscount`, the last registration wins.
- **Keyed services**: `AddKeyedSingleton<IStorage, DiskStorage>("local")`, and the consumer writes `[FromKeyedServices("local")] IStorage storage`.
- **Open generic types**: `AddScoped(typeof(IRepository<>), typeof(Repository<>))`.
- **`TryAddSingleton`** registers only if nobody else did. Libraries use it, so that your own choice wins.

> Avoid asking for `IServiceProvider` in ordinary classes. The class then hides what it needs, which is called the **service locator** pattern. Constructors should tell the truth. Factories and background workers are the exceptions.

Not everything needs an interface. A class with one implementation that tests can use directly is fine without. Add an interface when there really are two: a real mail sender and a fake one, or two payment providers.

### Exercise

`ReportService` is registered as a singleton. It uses `RentalDb` (scoped) and `IClock` (singleton), and it has no state of its own. What is wrong, and what is the smallest correction?

### Solution

It captures the database context of its first use. As it has no state, nothing speaks for a singleton. Register it with `AddScoped<ReportService>()`. Then it lives as long as the context that it uses. The singleton clock inside a scoped service is no problem, because the clock lives longer.

### Key points

- A class names its needs in the constructor, and the container builds them.
- Transient is new each time, scoped is one per request, singleton is one per app.
- A service must not hold something that lives shorter than itself.
- The container disposes what it created, at the end of the scope.

### Questions

Question: Which lifetime fits a database context, and why not a singleton?
Answer: Scoped. Each request gets its own context, saves its changes together, and the context is disposed at the end. A context is not safe for several threads, so a shared one leads to errors and mixed data.

Question: What is a captive dependency?
Answer: A longer-lived service keeps a shorter-lived one, for example a singleton with a scoped context in its constructor. The context then lives for the whole app and is used by many requests. The container reports it in Development.

Question: How does a singleton use a scoped service correctly?
Answer: It takes IServiceScopeFactory, creates a scope for each piece of work, gets the service from that scope and disposes the scope afterward.

Question: What happens when you register the same interface twice?
Answer: Both stay in the container. A single request for the interface gives the last one, and IEnumerable of the interface gives all of them.

## Configuration, options and secrets
The address of the database differs between your computer and the server. If it stands in the code, you must build again for each place. So the code reads **settings** from outside.

### Where settings come from

`CreateBuilder` reads several sources. A later one overrides an earlier one:

1. `appsettings.json`
2. `appsettings.{Environment}.json`, for example `appsettings.Production.json`
3. user secrets, only in Development
4. environment variables
5. command line arguments

All sources end in one table of text keys. A colon shows the depth, so the file below has the key `Rental:MaxDays`.

```json
{
  "ConnectionStrings": { "Main": "Host=localhost;Database=rental" },
  "Rental": {
    "MaxDays": 14,
    "SupportMail": "help@example.com",
    "OpeningHours": { "From": "08:00", "To": "18:00" }
  }
}
```

In environment variables a colon is not allowed everywhere, so write two underscores: `Rental__MaxDays=30`. This is how servers and containers change a value without touching a file. A list item has its number as a key: `Rental__Cities__0=Bern`.

Reading a single value works with `builder.Configuration["Rental:MaxDays"]` or `GetValue<int>("Rental:MaxDays")`. If many classes do this, the text keys are spread over the code, and a typing mistake gives an empty value and no error. So bind a section to a class.

### The options pattern

```csharp
public class RentalOptions
{
    [Range(1, 60)]
    public int MaxDays { get; set; } = 7;

    [Required, EmailAddress]
    public string SupportMail { get; set; } = "";
}

builder.Services.AddOptions<RentalOptions>()
    .BindConfiguration("Rental")
    .ValidateDataAnnotations()
    .Validate(o => o.MaxDays % 7 == 0, "MaxDays must be full weeks")
    .ValidateOnStart();
```

The class has a property for each setting and sensible defaults. `BindConfiguration` fills it from the section. The checks run at the start because of `ValidateOnStart`. Without that line, a missing setting is found when the first user reaches the code, perhaps at night. With it, the bad deployment does not even start.

A service asks for the options in its constructor:

```csharp
public class RentalRules(IOptions<RentalOptions> options)
{
    private readonly RentalOptions rules = options.Value;

    public bool IsAllowed(int days) => days >= 1 && days <= rules.MaxDays;
}
```

There are three interfaces, and interviews like the difference:

| Interface | Values | Lifetime |
|---|---|---|
| `IOptions<T>` | read once, stay the same | singleton |
| `IOptionsSnapshot<T>` | read again for each request | scoped |
| `IOptionsMonitor<T>` | always the current value, can report a change | singleton |

JSON files are watched for changes while the app runs, so the second and third can show a new value without a restart. Environment variables are read once at the start.

### Secrets

Passwords, keys and connection strings with a password do not belong in `appsettings.json`. The file is in Git, and Git remembers for ever.

- On your computer, use **user secrets**. They lie in your user folder, outside the project.

```bash
dotnet user-secrets init
dotnet user-secrets set "Mail:ApiKey" "local-test-value"
```

- On a server, use environment variables from the platform or a secret store. Packages exist that add such a store as one more source, so your code does not change.

User secrets are not encrypted. They only keep the value out of the repository. If a secret was committed once, replace it at the service that issued it. Deleting the line is not enough.

### Finding out what is really set

When a value surprises you, ask which source won. In Development you can print it:

```csharp
if (app.Environment.IsDevelopment())
{
    Console.WriteLine(((IConfigurationRoot)app.Configuration).GetDebugView());
}
```

The list shows each key with its value and the source. It contains secrets too, so never publish it in an endpoint.

### Exercise

`appsettings.json` has `MaxDays` 14, and `appsettings.Production.json` has 21. The server sets `Rental__MaxDays=28` and `ASPNETCORE_ENVIRONMENT=Production`. Which value counts? Which one counts on your computer, with no variable?

### Solution

On the server 28, because environment variables come after the files. On your computer 14: the environment is Development, so the Production file is not read. If `appsettings.Development.json` had the key, that value would count.

### Key points

- Later sources override earlier ones: file, environment file, user secrets, variables, arguments.
- Bind a section to a class and validate it at the start.
- `IOptions` stays fixed, `IOptionsSnapshot` is fresh per request, `IOptionsMonitor` is always current.
- Secrets never go into files in the repository.

### Questions

Question: Why is ValidateOnStart useful?
Answer: A missing or wrong setting stops the app at the start, so the deployment fails visibly. Without it the check runs at first use, and a user meets the error later.

Question: A singleton needs a setting that can change while the app runs. Which interface do you inject?
Answer: IOptionsMonitor. It is a singleton itself and gives the current value. IOptionsSnapshot is scoped and cannot go into a singleton, and IOptions never changes.

Question: How do you override Mail:Host with an environment variable?
Answer: Set Mail__Host with two underscores. They stand for the colon, and environment variables win over the JSON files.

## Organizing endpoints with groups, filters and controllers
Two endpoints fit into `Program.cs`. Sixty do not. You need a structure in which somebody finds the code for "cancel a rental" within seconds. There are two ways: groups of minimal endpoints, and controllers.

### One file per feature

A **route group** gives several endpoints a common prefix and common rules. An extension method moves them into their own file:

```csharp
public static class RentalEndpoints
{
    public static RouteGroupBuilder MapRentals(this IEndpointRouteBuilder app)
    {
        RouteGroupBuilder group = app.MapGroup("/rentals")
            .WithTags("Rentals")
            .RequireAuthorization();

        group.MapGet("/{id:int}", GetOne).WithName("GetRental");
        group.MapPost("/", Start);
        group.MapPost("/{id:int}/end", End);
        return group;
    }

    private static async Task<Results<Ok<RentalView>, NotFound>> GetOne(
        int id, RentalService rentals, CancellationToken stop) =>
        await rentals.FindAsync(id, stop) is { } view
            ? TypedResults.Ok(view)
            : TypedResults.NotFound();
}
```

`Start` and `End` look similar and are left out here. `Program.cs` then has one line, `app.MapRentals();`. The whole group requires a sign-in, so nobody can forget it on a new endpoint.

Handlers should stay thin. They read the input, call a service, and choose the status. Rules such as "no more than 14 days" live in `RentalService`, where a test or a background job can use them without HTTP.

### Endpoint filters

A **filter** runs around the handler of a minimal endpoint. It sees the arguments after binding, which middleware cannot.

```csharp
public class AuditFilter(ILogger<AuditFilter> log) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        object? result = await next(context);
        log.LogInformation("{User} called {Path}",
            context.HttpContext.User.Identity?.Name,
            context.HttpContext.Request.Path);
        return result;
    }
}

group.MapPost("/", Start).AddEndpointFilter<AuditFilter>();
```

A filter can also return a result without calling `next`. Then the handler does not run. Use middleware for everything that concerns all requests, and a filter for something that belongs to a few endpoints or needs their arguments.

### Controllers

A **controller** is a class. Each public method with a verb attribute is an **action**.

```csharp
[ApiController]
[Route("bikes")]
public class BikesController(BikeService bikes) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<ActionResult<BikeView>> GetOne(int id, CancellationToken stop)
    {
        BikeView? bike = await bikes.FindAsync(id, stop);
        return bike is null ? NotFound() : bike;
    }

    [HttpPost]
    public async Task<ActionResult<BikeView>> Create(NewBike input)
    {
        BikeView bike = await bikes.AddAsync(input);
        return CreatedAtAction(nameof(GetOne), new { id = bike.Id }, bike);
    }
}

builder.Services.AddControllers();
app.MapControllers();
```

`ActionResult<BikeView>` allows both a plain object and a result such as `NotFound()`. A new controller object is made for each request, so its fields may hold data of the request.

`[ApiController]` adds behavior for APIs: invalid input gives 400 by itself, complex parameters come from the body without an attribute, and errors have a standard shape. Without it you must check `ModelState.IsValid` in each action. `ControllerBase` is for APIs. `Controller` adds support for HTML views.

Controllers have a family of filters that run in this order:

| Filter | Runs | Example |
|---|---|---|
| Authorization | first | `[Authorize]` |
| Resource | before and after binding | reject an upload early |
| Action | around the method, with arguments | logging, checks |
| Exception | when something throws | turn an exception into a result |
| Result | around writing the answer | add a header |

Action filters are not used by minimal endpoints, and endpoint filters are a different interface. The ideas are the same.

### Which style

| Question | Minimal APIs | Controllers |
|---|---|---|
| Code for one endpoint | little | more |
| Dependencies | per handler, only what it needs | per class, often more than an action needs |
| Structure | you create it | given by the class |
| Content types beyond JSON, OData | little support | good support |
| Compile to native code | supported | not fully |

Both perform well, minimal APIs with a bit less overhead. Choose one style per project, and choose it together with the team. In an existing project, stay with what is there.

### Folders

Small services often use a folder for each **feature**: `Rentals/` holds endpoints, service, DTOs and validation. Larger systems separate projects: a core with the rules, an infrastructure project with the database, and a web project. The core refers to nobody. Start with folders, and split when it hurts.

### Exercise

All endpoints under `/admin` need the role `Admin` and a header check with `KeyFilter`. Only `/admin/ping` is open for everyone. Write the mapping.

### Solution

```csharp
var admin = app.MapGroup("/admin")
    .RequireAuthorization(policy => policy.RequireRole("Admin"))
    .AddEndpointFilter<KeyFilter>();
admin.MapGet("/users", ListUsers);
admin.MapDelete("/users/{id:guid}", DeleteUser);

app.MapGet("/admin/ping", () => "ok");
```

The open endpoint is mapped outside the group, so neither rule applies to it. Inside the group, `AllowAnonymous()` would lift only the sign-in rule, and the filter would still run.

### Key points

- Group endpoints by feature, and give the group its prefix, tags and rules.
- Handlers and actions stay thin, and services hold the rules.
- Middleware is for all requests, filters are for chosen endpoints and see the arguments.
- `[ApiController]` gives automatic 400 answers and body binding.

### Questions

Question: What does the ApiController attribute change?
Answer: Invalid input is answered with 400 and problem details before the action runs. Complex parameters are read from the body without FromBody, attribute routing is required, and error codes get the standard error body.

Question: When do you use an endpoint filter and not middleware?
Answer: When the logic concerns only some endpoints or needs the bound arguments or the returned result. Middleware sees only the raw HTTP request and runs for everything.

Question: Minimal APIs or controllers for a new project?
Answer: Minimal APIs are a good default for JSON services, with less code and dependencies per handler. Controllers fit when the team knows them, or when the project needs content negotiation, OData or HTML views. Both share routing, services and security, so it is not a decision about abilities for most apps.

Question: Why keep business rules out of handlers?
Answer: A rule in a service can be tested without HTTP and used by background jobs and other endpoints. A handler that only translates between HTTP and the service is short and easy to check.
