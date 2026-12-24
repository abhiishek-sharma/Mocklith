---
title: Pages, outside calls, background work and tests
level: intermediate
---

## Razor Pages and other ways to show HTML
Not every project needs a separate JavaScript frontend. An internal tool with forms and tables is built faster when the server makes the HTML. **Razor** is the template language of ASP.NET Core, and **Razor Pages** is the simplest way to use it: one file for the page and one class for its logic.

### A page

`dotnet new webapp` creates such a project. The file `Pages/Bikes/Index.cshtml` answers the address `/Bikes`:

```html
@page
@model BikeRental.Pages.Bikes.IndexModel

<h1>Bikes</h1>
<ul>
@foreach (var bike in Model.Bikes)
{
    <li><a asp-page="./Edit" asp-route-id="@bike.Id">@bike.Model</a></li>
}
</ul>
```

`@page` makes the file an endpoint. `@` switches to C#, for a value or for a statement such as `foreach`. Every value is encoded, so a model named `<script>` is shown as text. `asp-page` is a **tag helper**: an attribute that the server replaces with a real link. If the page moves, the link follows.

The logic stands in `Index.cshtml.cs`:

```csharp
public class IndexModel(BikeService service) : PageModel
{
    public IReadOnlyList<BikeView> Bikes { get; private set; } = [];

    public async Task OnGetAsync(CancellationToken stop) =>
        Bikes = await service.ListAsync(stop);
}
```

`OnGet` runs for a GET, `OnPost` for a POST. In `Program.cs` you need `AddRazorPages()` and `MapRazorPages()`.

### A form

```csharp
public class EditModel(BikeService service) : PageModel
{
    [BindProperty]
    public BikeInput Input { get; set; } = new();

    public async Task<IActionResult> OnGetAsync(int id)
    {
        if (await service.FindAsync(id) is not { } bike)
        {
            return NotFound();
        }
        Input = new BikeInput { Model = bike.Model, DayPrice = bike.DayPrice };
        return Page();
    }

    public async Task<IActionResult> OnPostAsync(int id)
    {
        if (!ModelState.IsValid)
        {
            return Page();
        }
        await service.UpdateAsync(id, Input);
        TempData["Message"] = "Saved";
        return RedirectToPage("./Index");
    }
}
```

```html
@page "{id:int}"
@model BikeRental.Pages.Bikes.EditModel

<form method="post">
    <label asp-for="Input.Model"></label>
    <input asp-for="Input.Model">
    <span asp-validation-for="Input.Model"></span>
    <label asp-for="Input.DayPrice"></label>
    <input asp-for="Input.DayPrice">
    <span asp-validation-for="Input.DayPrice"></span>
    <button>Save</button>
</form>
```

`[BindProperty]` fills `Input` from the form on a POST. `asp-for` writes the name, the value and the right input type. If validation fails, the same page appears again with the typed values and the messages, because `ModelState` remembers them. The form tag adds a hidden antiforgery token, and Razor Pages checks it.

After success the answer is a redirect, not a page. Otherwise a reload in the browser would send the form again. This is called **post, redirect, get**. `TempData` keeps a message for exactly one following request.

### Shared parts

- `_Layout.cshtml` is the frame around all pages. `@RenderBody()` marks where the page goes.
- `_ViewStart.cshtml` sets the layout for all pages of a folder.
- `_ViewImports.cshtml` holds common `@using` lines and tag helpers.
- A **partial view** is a piece of HTML, included with `<partial name="_BikeRow" model="bike" />`.
- A **view component** is a partial with its own logic, such as a shopping cart in the header.

Static files such as CSS lie in `wwwroot` and are served from the root address.

### MVC with views

The older **MVC** pattern splits the same work differently: a controller chooses a **view** and passes a **model**, as in `return View(bikes);`. The files lie in `Views/Bikes/Index.cshtml`. Large older sites use it. For new pages, Razor Pages keep together what changes together. Both can live in one app.

### Which kind of interface

| Technology | How it works | Good for |
|---|---|---|
| Razor Pages, MVC | server sends HTML for each request | forms, content, internal tools |
| Blazor | components in C#, on the server or in the browser through WebAssembly | rich pages by a team that prefers C# |
| JSON API with a JavaScript frontend | the browser builds the page | rich apps, shared API for mobile |
| SignalR | the server pushes messages | live data, chat |
| gRPC | binary calls with a contract | service to service, streams |

In **Blazor**, a component can be static HTML, or interactive in one of two ways. On the server, each click travels over an open connection, so there is a small delay and memory per user. With WebAssembly, the .NET code runs in the browser, so the first load is bigger, and secrets must not be in it.

### Exercise

A user saves a form, presses reload, and the bike exists twice. The handler ends with `return Page();`. Explain and correct it.

### Solution

The last request of the browser was the POST, and reload repeats it. End with `return RedirectToPage("./Index")`. The browser then makes a GET, and reload repeats only that. For real protection against double clicks, a unique index or an idempotency key is still needed.

### Key points

- A Razor Page is a template with `@page` and a class with `OnGet` and `OnPost`.
- `@value` is encoded, and tag helpers keep links and field names right.
- Check `ModelState.IsValid`, and answer a successful POST with a redirect.
- Razor suits forms and content. Blazor, SignalR and gRPC solve other problems.

### Questions

Question: What is the difference between Razor Pages and MVC?
Answer: Both use Razor templates. In Razor Pages, one page has its template and its class side by side. In MVC, a controller with many actions chooses views from another folder. Razor Pages suits page-centered sites, and MVC suits many views on one topic.

Question: Why do you redirect after a successful form post?
Answer: Otherwise the browser's last request is the POST, and a reload repeats the action. After the redirect it is a harmless GET.

Question: What must you know about code and secrets in Blazor WebAssembly?
Answer: The code is downloaded and runs in the browser, so every user can read it. Secrets and checks belong in an API on the server.

## Calling other services with HttpClient
Your app asks a payment service, a map service, a mail service. Each is slow sometimes, and each fails sometimes. If you write these calls without thought, their problems become yours.

### Why not `new HttpClient()` each time

`HttpClient` looks like something to create and dispose for each call. But the connection belongs to an inner handler. If you dispose it, the connection closes, and the operating system keeps its port reserved for a while. Under load the machine runs out of ports, which is called **socket exhaustion**. Each call also pays again for the connection and for TLS.

One static client solves that and brings another problem. By default it may keep a connection open for as long as it is used, so it does not notice that the DNS name points to a new server.

`IHttpClientFactory` solves both. It keeps a pool of handlers and replaces them, every two minutes by default. The light `HttpClient` around a handler may be created as often as you like.

### Typed clients

```csharp
public class PriceClient(HttpClient http)
{
    public async Task<PriceInfo?> FindAsync(string code, CancellationToken stop)
    {
        using HttpResponseMessage response =
            await http.GetAsync($"prices/{Uri.EscapeDataString(code)}", stop);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<PriceInfo>(stop);
    }
}

builder.Services.AddHttpClient<PriceClient>(http =>
{
    http.BaseAddress = new Uri("https://prices.example.com/v1/");
    http.Timeout = TimeSpan.FromSeconds(10);
});
```

A **typed client** hides HTTP behind methods with clear names. The rest of your code does not know that a network is involved, and tests can replace it.

Details that matter:

- The base address ends with a slash, and the relative path starts without one. Otherwise `/v1` is lost.
- `EscapeDataString` keeps a code such as `a/b` from changing the path.
- `EnsureSuccessStatusCode` throws for 4xx and 5xx. Without a check, an error page would be read as data.
- The default timeout is 100 seconds. That is far too long while a user waits.

Typed clients are transient. If you put one into a singleton, it keeps its handler for ever, and the renewal is lost. In a singleton, inject `IHttpClientFactory` and create a client for each use, or use one long-lived client whose `SocketsHttpHandler` has `PooledConnectionLifetime` set.

### Adding something to each call

A `DelegatingHandler` is middleware for outgoing requests, for example to add a token:

```csharp
public class TokenHandler(TokenSource tokens) : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken stop)
    {
        string token = await tokens.GetAsync(stop);
        request.Headers.Authorization = new("Bearer", token);
        return await base.SendAsync(request, stop);
    }
}

builder.Services.AddTransient<TokenHandler>();
builder.Services.AddHttpClient<PriceClient>()
    .AddHttpMessageHandler<TokenHandler>();
```

### When the other side is ill

| Tool | What it does |
|---|---|
| Timeout | stops waiting |
| Retry | tries again, with growing and slightly random pauses |
| Circuit breaker | after many failures, fails at once for a while without calling |
| Concurrency limit | allows only so many calls at the same time |
| Fallback | gives an older or simpler answer |

The package `Microsoft.Extensions.Http.Resilience` brings a tested combination with one line, `.AddStandardResilienceHandler()`. It uses a total time limit, retries, a circuit breaker and a time limit for each attempt.

Think before you retry. A GET may be repeated. A POST that charges a card may not, unless the other side accepts an idempotency key, because the first call may have worked although the answer was lost. The standard handler retries all methods, so switch it off for unsafe ones: `options.Retry.DisableForUnsafeHttpMethods()`.

Also, retries multiply. If three services in a chain each make three attempts, the last one gets 27 calls at the moment when it is already weak. Retry in one place only.

> Never call another service inside a database transaction, and never call a service in a loop with one call per row. Ask for many at once, or limit how many run at the same time.

### Exercise

The page of a bike needs price, reviews and weather from three services, each about 200 ms. Reviews and weather are nice to have. Write the calls.

### Solution

```csharp
Task<PriceInfo?> price = prices.FindAsync(code, stop);
Task<Review[]> reviewTask = OrEmpty(reviews.ListAsync(code, stop));
Task<Forecast[]> weatherTask = OrEmpty(weather.TodayAsync(stop));
await Task.WhenAll(price, reviewTask, weatherTask);

static async Task<T[]> OrEmpty<T>(Task<T[]> call)
{
    try { return await call; }
    catch (Exception e) when (e is HttpRequestException or TimeoutException
        or TaskCanceledException)
    {
        return [];
    }
}
```

All three run at the same time, so the page takes about 200 ms and not 600. A failure of the two extras gives an empty list. A failure of the price is not caught, because the page makes no sense without it. In real code, log the failures too.

### Key points

- Use `IHttpClientFactory` or one long-lived client with renewed connections, never one client per call.
- Typed clients hide HTTP, check the status and escape input.
- Every call needs a timeout that fits the waiting user.
- Retry only what may be repeated, in one place, with growing and random pauses.

### Questions

Question: Why is it wrong to create and dispose an HttpClient for every request?
Answer: Each one opens new connections, and closed ones keep their port reserved for a while. Under load the machine runs out of ports. The factory reuses handlers and replaces them in time to notice DNS changes.

Question: What does a circuit breaker do?
Answer: After many failures it refuses further calls at once for some time. The caller does not wait for timeouts, and the weak service gets time to recover. Then it lets a few calls through to test.

Question: Which requests may be retried?
Answer: Those that have the same effect when repeated, such as GET, PUT and DELETE in a proper API. A POST only with an idempotency key, since the first attempt may have succeeded without an answer arriving.

## Background work and live updates
Some work does not fit into a request. Sending 2,000 mails takes minutes, and old carts must go every night although nobody asks. And sometimes the server has news and wants to tell the browser. Both need code that runs outside of request and answer.

### A background service

A class derived from `BackgroundService` starts with the app and stops with it.

```csharp
public class ReminderWorker(
    IServiceScopeFactory scopes, ILogger<ReminderWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try
            {
                await using AsyncServiceScope scope = scopes.CreateAsyncScope();
                var sender = scope.ServiceProvider
                    .GetRequiredService<ReminderSender>();
                await sender.SendDueAsync(stop);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                log.LogError(e, "Reminders failed, next try in 5 minutes");
            }
        }
    }
}

builder.Services.AddHostedService<ReminderWorker>();
```

Three points decide whether this is right. The worker is a **singleton**, so it makes a scope for each round to use scoped services. Errors are caught inside the loop, because an unhandled exception stops the whole application by default. And the token `stop` is passed everywhere, so that a shutdown does not wait.

If two copies of the app run, both have this worker, and each reminder could go out twice. Let the database decide who takes a row, with a conditional update as in the lesson on saving, or use a scheduler library with a shared store.

### Work after an answer

For "register and send a mail", do not start `Task.Run` and forget it. Its errors vanish, scoped services are disposed while it still runs, and a shutdown kills it. Put the work into a queue, which one background service reads:

```csharp
builder.Services.AddSingleton(Channel.CreateBounded<int>(500));

app.MapPost("/reports", async (Channel<int> queue, ReportDb db) =>
{
    int id = await db.CreateAsync();
    await queue.Writer.WriteAsync(id);
    return Results.Accepted($"/reports/{id}");
});

// inside the worker
await foreach (int id in queue.Reader.ReadAllAsync(stop))
{
    await BuildReportAsync(id, stop);
}
```

A **channel** is a queue in memory for one or more writers and readers. `Bounded` limits it, so a flood of requests waits and does not fill the memory. The client gets 202 and an address where it can ask for the state.

The queue in memory is lost when the process ends. For work that must not be lost, store it: a table with jobs, a job library, or a message broker such as RabbitMQ. A good pattern is the **outbox**. Write the order and a row "send mail" in the same database transaction, and let a worker send what stands in the table. Such a worker may do something twice after a crash, so each step should be harmless when repeated.

### Pushing news with SignalR

HTTP waits for a question. For live data, **SignalR** keeps a connection open, over WebSockets where possible, and lets the server call functions in the client.

```csharp
public interface IBikeClient
{
    Task BikeMoved(int bikeId, double latitude, double longitude);
}

[Authorize]
public class BikeHub : Hub<IBikeClient>
{
    public Task Follow(int stationId) =>
        Groups.AddToGroupAsync(Context.ConnectionId, $"station-{stationId}");
}

builder.Services.AddSignalR();
app.MapHub<BikeHub>("/live/bikes");
```

Clients call `Follow`, and the server puts their connection into a **group**. Other code sends through the hub context:

```csharp
public class PositionService(IHubContext<BikeHub, IBikeClient> hub)
{
    public Task PublishAsync(int station, int bike, double lat, double lon) =>
        hub.Clients.Group($"station-{station}").BikeMoved(bike, lat, lon);
}
```

A hub object lives only for one call, so keep no state in it. When a client reconnects, it has a new connection id and must join its groups again. Messages that were sent in between are lost, so the client loads the present state after each reconnect.

With several servers, a message from server A does not reach clients of server B. A **backplane** such as Redis passes it on. Unless all clients use only WebSockets directly, the load balancer must also send a client always to the same server. For simple one-way news, **server-sent events** are lighter. Since .NET 10 a minimal endpoint can return them with `TypedResults.ServerSentEvents`.

### Exercise

A colleague writes `_ = Task.Run(() => mailer.SendAsync(user.Email));` in a handler, where `mailer` uses the scoped database context. Name three things that can go wrong.

### Solution

The request ends, its scope is disposed, and the mailer then uses a disposed context. If sending fails, nobody sees the exception. When the app restarts, unfinished mails are lost without a trace. A stored job that a background service works on solves all three.

### Key points

- A `BackgroundService` is a singleton: create a scope per round, catch errors inside, pass the token.
- Never start work with `Task.Run` and forget it. Use a queue, and a stored one if nothing may be lost.
- With several copies of the app, every worker runs several times.
- SignalR pushes to connections and groups. After a reconnect, clients join again and reload.

### Questions

Question: How does a background service use a scoped database context?
Answer: It takes IServiceScopeFactory, creates a scope for each unit of work and gets the context from it. In the constructor, the context would be captured for the life of the app.

Question: What happens if ExecuteAsync throws an exception?
Answer: By default the host logs it and stops the whole application. So errors of one round are caught and logged inside the loop, and only real shutdown leaves it.

Question: How do you make sure that a mail is sent after an order, even if the server crashes?
Answer: Write a row to an outbox table in the same transaction as the order. A worker reads the table, sends and marks the row. After a crash it goes on, and because a repeat is possible, the sending should tolerate it.

Question: What do you need to run SignalR on three servers?
Answer: A backplane such as Redis, so that messages reach clients on every server, and sticky sessions in the load balancer unless all clients connect by WebSockets only. Clients must also handle reconnects.

## Testing the whole path
You can test a service class with a few lines. But many bugs of a web app sit between the classes: a wrong route, a missing registration, middleware in the wrong order, a query that the database refuses. ASP.NET Core can start your complete app in memory, so a test can send real requests to it.

### Two kinds of tests

- **Unit tests** check one class with its rules: prices, dates, states. They run in milliseconds and find mistakes exactly.
- **Integration tests** start the app and call it by HTTP. They are slower and find mistakes in the connections.

Write many of the first for logic with cases, and one or a few of the second for each endpoint. Do not test a handler that only passes things on with ten mocks. Such a test repeats the code and breaks at each change.

### Starting the app in a test

The package `Microsoft.AspNetCore.Mvc.Testing` contains `WebApplicationFactory`. It runs your real `Program.cs` without a network port.

```csharp
public class BikesApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Unknown_bike_gives_404_with_problem_details()
    {
        HttpClient client = factory.CreateClient();

        HttpResponseMessage response = await client.GetAsync("/bikes/9999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json",
            response.Content.Headers.ContentType?.MediaType);
    }
}
```

`IClassFixture` creates the factory once for all tests of the class. In projects older than .NET 10, `Program` is not visible to the test project. Add `public partial class Program { }` at the end of `Program.cs`.

### Replacing parts

The tests should not send mail or ask a real payment service. Derive a factory and replace the registrations:

```csharp
public class RentalFactory : WebApplicationFactory<Program>
{
    public FakeMailer Mailer { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IMailer>();
            services.AddSingleton<IMailer>(Mailer);
            services.AddSingleton<IClock>(new FixedClock("2026-05-04T10:00Z"));
        });
    }
}
```

`ConfigureTestServices` runs after the registrations of the app, so the last one wins. `FakeMailer` is a small class of your own that puts mails into a list. Replace only what lies outside your system. Everything inside runs as in production, and that is the value of the test.

### The database

There is an in-memory provider for EF Core. Avoid it for tests. It is not a relational database: it knows no transactions, no unique indexes and no SQL, so tests pass that fail in production. SQLite in memory is better, but its types and behavior differ from PostgreSQL or SQL Server. The most honest choice is the same database as in production, started in a container for the test run. A library such as Testcontainers does this from the test code.

Tests must not disturb each other. Give each its own data, or reset the tables before each test. Do not rely on the order of tests.

### Signed-in users

Do not switch authorization off in tests, since then you never test it. Add a scheme for tests that builds a user from a header:

```csharp
public class TestAuth(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        string? user = Request.Headers["X-Test-User"];
        if (user is null)
        {
            return Task.FromResult(AuthenticateResult.NoResult());
        }
        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, user)], Scheme.Name);
        var ticket = new AuthenticationTicket(new(identity), Scheme.Name);
        return Task.FromResult(AuthenticateResult.Success(ticket));
    }
}
```

Register it only in the factory with `AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", null)`. The important tests are then short: Ana reads her rental and gets 200, Ben asks for it and gets 404, nobody gets 401.

> Test the refusals. A happy path is tried by every user. The case "Ben may not read Ana's rental" is noticed only when it is in the news.

### Exercise

List the tests that you would write for `POST /rentals`, which starts a rental, needs a sign-in, and allows 1 to 14 days.

### Solution

As integration tests: a valid request gives 201 with a `Location`, and the rental can then be read there. No sign-in gives 401. 0 days and 15 days give 400 with an error on `Days`. An unknown bike gives 404, and a rented bike gives 409. Two requests for the same bike at the same time give one 201 and one 409. As unit tests: the price calculation with its limits.

### Key points

- `WebApplicationFactory` runs the real app in memory, with routes, middleware and services.
- Replace only what lies outside your system.
- Test with the real kind of database, not with the EF Core in-memory provider.
- Keep authorization on, use a test scheme, and test the refusals.

### Questions

Question: What does an integration test find that a unit test does not?
Answer: Mistakes in the wiring: routes, binding, missing registrations, middleware order, JSON names, authorization rules and SQL that the database refuses.

Question: Why is the EF Core in-memory provider a poor test database?
Answer: It is not relational. It ignores foreign keys and unique indexes, has no real transactions and accepts queries that cannot be translated to SQL. Tests pass, and production fails.

Question: How do you test endpoints that need a signed-in user?
Answer: Register a test authentication scheme in the WebApplicationFactory that creates a principal from a header. Authorization stays active, so you can test allowed, forbidden and anonymous calls.
