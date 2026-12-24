---
title: First steps with a web API
level: basic
---

## Your first ASP.NET Core app
A program that answers requests from browsers and phones needs many parts: something that listens on a network port, reads HTTP, picks the right function, turns objects into JSON and writes the answer back. **ASP.NET Core** is the web framework of .NET and brings all of these. You write C#, and it runs on Windows, Linux and macOS.

This course assumes that you can read C# with classes, records, lambdas and `async`. Everything about the web is explained from the start. The examples build a service for a bike rental.

### Create and run a project

You need the .NET SDK. Then three commands are enough:

```bash
dotnet new web -o BikeRental
cd BikeRental
dotnet watch
```

`dotnet new web` makes the smallest web project. `dotnet watch` builds it, starts it and restarts when you save a file. `dotnet run` does the same without watching. The terminal shows the address, for example `http://localhost:5080`.

```text
BikeRental/
  BikeRental.csproj              target version and packages
  Program.cs                     the start of the program
  appsettings.json               settings
  appsettings.Development.json   settings for your own computer
  Properties/launchSettings.json ports and environment for local runs
```

### The whole program

```csharp
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<BikeStore>();

var app = builder.Build();

app.MapGet("/", () => "Bike rental");
app.MapGet("/bikes", (BikeStore store) => store.All());

app.Run();

public record Bike(int Id, string Model, decimal DayPrice);

public class BikeStore
{
    private readonly List<Bike> bikes =
    [
        new(1, "City 3", 12.50m),
        new(2, "Trail 7", 24.00m),
    ];

    public IReadOnlyList<Bike> All() => bikes;
}
```

Read it in two halves, with `Build()` as the border.

**Before `Build()`** you prepare. The **builder** collects settings, logging and **services**. A service is an object that other code may ask for, here the store. `AddSingleton` means that one object is made and shared by everyone.

**After `Build()`** you describe how requests are answered. `MapGet("/bikes", ...)` creates an **endpoint**: a method and a path that belong to a function, the **handler**. The handler for `/bikes` has a parameter of type `BikeStore`. You never pass it. ASP.NET Core sees the type, finds the service and hands it over.

`app.Run()` starts listening and does not return until the program stops. Code after it runs only at shutdown. Classes and records stand at the end of the file, because C# wants top-level statements first.

### What the client sees

A call to `/bikes` gives:

```text
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

[{"id":1,"model":"City 3","dayPrice":12.50},
 {"id":2,"model":"Trail 7","dayPrice":24.00}]
```

The list became JSON by itself, and `DayPrice` became `dayPrice`. Web clients expect names with a small first letter, so this is the default. A handler that returns a string gives plain text.

### Two styles

The style above is called **minimal APIs**: functions connected to paths. The older style is **controllers**: classes with attributes. Both use the same platform, and one app may contain both. New APIs usually start with minimal APIs. You will meet controllers in many existing projects, so this course teaches them too.

### The environment

The environment variable `ASPNETCORE_ENVIRONMENT` says where the app runs: `Development`, `Staging` or `Production`. Locally, `launchSettings.json` sets it to `Development`. Without any value it is `Production`, which is the safe choice, because development shows errors in detail.

```csharp
if (app.Environment.IsDevelopment())
{
    app.MapGet("/debug/settings", (IConfiguration c) => c.AsEnumerable());
}
```

> Detailed errors and debug pages help you and help an attacker as well. Never set a public server to Development.

### ASP.NET and ASP.NET Core

The old **ASP.NET** (versions up to 4.8) belongs to the .NET Framework, runs only on Windows and inside the IIS server. ASP.NET Core is a new design: it runs everywhere, contains its own web server called **Kestrel**, and has dependency injection and configuration built in. Old articles about `Global.asax` or `web.config` settings describe the old one.

### Exercise

Add an endpoint `/bikes/count` that returns an object with the number of bikes, as in `{"count":2}`.

### Solution

```csharp
app.MapGet("/bikes/count", (BikeStore store) => new { count = store.All().Count });
```

`new { ... }` makes an object of an anonymous type, and it becomes JSON like any other object. For a public API a named record is better, because it documents the shape.

### Key points

- Before `Build()` you register services and settings, after it you describe how requests are answered.
- An endpoint joins an HTTP method and a path with a handler function.
- Handler parameters are filled in by the framework, services included.
- Without an environment value the app runs as Production.

### Questions

Question: What are the two halves of Program.cs?
Answer: Before Build, the builder collects services, settings and logging. After Build, the code adds middleware and maps endpoints, which decides how requests are handled. Run then starts the server and blocks until shutdown.

Question: How does ASP.NET Core differ from the older ASP.NET?
Answer: The older one is tied to the .NET Framework, Windows and IIS. ASP.NET Core runs on all systems, has its own server Kestrel, and has dependency injection and configuration built in. Apps are ordinary console programs that start a web server.

Question: Which environment does an app use if nobody sets one, and why is that sensible?
Answer: Production. A forgotten setting then hides detailed errors and debug tools and does not expose them by mistake.

## Routes and where parameters come from
A request carries input in several places: in the path, after the question mark, in headers and in the body. Reading each by hand means text, missing values and conversions in every function. ASP.NET Core does this work, which is called **model binding** or parameter binding. You write a typed parameter, and it finds the value.

### Values from the path

```csharp
app.MapGet("/bikes/{id:int}", (int id, BikeStore store) =>
    store.Find(id) is { } bike ? Results.Ok(bike) : Results.NotFound());
```

`{id:int}` is a **route parameter** with a **constraint**. The path `/bikes/7` matches and gives `id = 7`. The path `/bikes/red` does not match, so the client gets 404. The name in braces must be the name of the C# parameter.

| Constraint | Matches |
|---|---|
| `{id:int}`, `{id:long}`, `{id:guid}` | a value of that type |
| `{name:minlength(3)}` | text with three or more characters |
| `{page:range(1,500)}` | a number in the range |
| `{code:regex(^[A-Z]{{2}}$)}` | text that fits the pattern |
| `{id?}` | the value may be missing |
| `{**path}` | the rest of the path, slashes included |

A constraint chooses between routes. It is not validation: a wrong value gives 404 without an explanation. Use it when two routes look alike or when the type is part of the address.

If several routes match, the most exact one wins. `/bikes/count` beats `/bikes/{id}`, in whatever order you wrote them. Two routes that are equally exact cause an error when such a request arrives.

### Values from the query

```csharp
app.MapGet("/bikes", (
    BikeStore store,
    string? model,
    decimal? maxPrice,
    int page = 1) =>
{
    return store.Search(model, maxPrice, page);
});
```

`/bikes?model=city&maxPrice=20` fills the parameters. A simple type that is not in the route comes from the query string. `string?` and `decimal?` are optional, and `page` has a default. A parameter that is neither nullable nor has a default is required, and without it the client gets status 400 before your code runs. The same happens with `maxPrice=cheap`.

Many query values fit well into one record with `[AsParameters]`:

```csharp
public record BikeFilter(string? Model, decimal? MaxPrice, int Page = 1);

app.MapGet("/bikes/search", ([AsParameters] BikeFilter filter, BikeStore store) =>
    store.Search(filter.Model, filter.MaxPrice, filter.Page));
```

### Values from the body

```csharp
public record NewBike(string Model, decimal DayPrice);

app.MapPost("/bikes", (NewBike input, BikeStore store) =>
{
    Bike bike = store.Add(input.Model, input.DayPrice);
    return Results.Created($"/bikes/{bike.Id}", bike);
});
```

A complex type that is not a service is read from the JSON body. Only one parameter can come from the body, because it is one stream that is read once. Broken JSON gives 400, and a wrong content type gives 415.

`NewBike` has no `Id`. That is intended: the server chooses the id. If you accepted the full `Bike`, a client could send values that it should not control. This attack is called **over-posting**. So use separate types for input, storage and output. The input and output types are called **DTOs**, data transfer objects.

### Who decides the source

For a minimal API, the rules in short:

1. An attribute wins: `[FromRoute]`, `[FromQuery]`, `[FromHeader]`, `[FromBody]`, `[FromForm]`, `[FromServices]`.
2. Special types are given directly: `HttpContext`, `HttpRequest`, `ClaimsPrincipal`, `CancellationToken`.
3. A name in the route comes from the route.
4. Simple types, and types with a `TryParse` method, come from the query.
5. A registered service comes from the container.
6. Everything else is the JSON body.

```csharp
app.MapGet("/reports/{year:int}", async (
    int year,
    [FromHeader(Name = "X-Tenant")] string tenant,
    ReportService reports,
    CancellationToken stop) =>
{
    return await reports.BuildAsync(tenant, year, stop);
});
```

The `CancellationToken` is signaled when the client closes the connection. Pass it on to the database and to other calls, so that nobody works on an answer that nobody reads.

> If you forget to register a service, the type falls through to the last rule. A GET then fails with a message that a body was inferred. The message speaks of the body, but the missing registration is the reason.

### Exercise

Which status does each request give for `MapGet("/rentals/{id:int}", (int id, int days) => ...)`: `/rentals/5?days=3`, `/rentals/five?days=3`, `/rentals/5`, `/rentals/5?days=x`?

### Solution

200, 404, 400, 400. The second path does not fit the constraint, so no route matches. In the last two, the route matches, but `days` is required and must be a number. Binding fails, and the handler does not run.

### Key points

- Path, query, headers, body and services all arrive as typed parameters.
- A failed route constraint gives 404, and a failed binding gives 400.
- Non-nullable parameters without a default are required.
- Accept a separate input type, so that clients cannot set fields that belong to the server.

### Questions

Question: Is a route constraint such as {id:int} a way to validate input?
Answer: No. It decides whether the route matches, so a wrong value gives 404 with no explanation. Validation should give 400 with a message, so it belongs after the match.

Question: What is over-posting, and how do you prevent it?
Answer: A client sends extra fields, such as an owner or a price, and the server stores them because it binds straight to the entity. Bind to a small input type that holds only the allowed fields and copy them over.

Question: Why should a handler take a CancellationToken?
Answer: It is signaled when the client disconnects. If you pass it to database and HTTP calls, they stop early and free their resources.

Question: A GET endpoint fails at the start with an error about an inferred body parameter. What is the usual reason?
Answer: A parameter type is not registered as a service. The framework then treats it as the JSON body, which a GET does not have. Register the service.

## Responses, results and status codes
A client is often another program, and it decides by the **status code** before it reads the body. If every answer is 200 and errors hide in the text, retries, caches and monitoring stop working. So choose the code with care.

### Codes that an API needs

| Code | Meaning | Use |
|---|---|---|
| 200 OK | worked, here is data | read, update with data |
| 201 Created | something new exists | POST, with a `Location` header |
| 202 Accepted | will be done later | long work in the background |
| 204 No Content | worked, nothing to say | delete, update |
| 400 Bad Request | the input is wrong | validation |
| 401 Unauthorized | I do not know who you are | no or bad sign-in |
| 403 Forbidden | I know you, but no | missing right |
| 404 Not Found | there is no such thing | unknown id |
| 409 Conflict | does not fit the present state | bike is already rented |
| 429 Too Many Requests | slow down | rate limit |
| 500 Internal Server Error | our mistake | unhandled exception |

### Results in a handler

If a handler returns an object, the code is 200. For everything else return a result:

```csharp
app.MapDelete("/bikes/{id:int}", (int id, BikeStore store) =>
{
    if (store.Find(id) is not { } bike)
    {
        return Results.NotFound();
    }
    if (bike.IsRented)
    {
        return Results.Conflict(new { message = "The bike is rented" });
    }
    store.Remove(id);
    return Results.NoContent();
});
```

`Results` has a method for each common case: `Ok`, `Created`, `NoContent`, `BadRequest`, `Conflict`, `File`, `Stream`, `Redirect`, `Problem` and `StatusCode(418)` for anything else.

### TypedResults

`Results.Ok(bike)` returns the interface `IResult`, which hides what is inside. `TypedResults.Ok(bike)` returns `Ok<Bike>`. That has two advantages. A unit test can check the type and read the value without a web server. And the API description learns which answers exist.

```csharp
static Results<Ok<Bike>, NotFound> GetBike(int id, BikeStore store)
{
    Bike? bike = store.Find(id);
    return bike is null ? TypedResults.NotFound() : TypedResults.Ok(bike);
}

app.MapGet("/bikes/{id:int}", GetBike);
```

`Results<Ok<Bike>, NotFound>` lists every possible answer. The types come from the namespace `Microsoft.AspNetCore.Http.HttpResults`, so add a `using` line for it. The compiler refuses to return anything else. The handler is an ordinary method here, which is easier to test and to read than a long lambda.

### 201 and the address of the new thing

After a POST, tell the client where the new item is. Instead of building the path by hand, give the other route a name:

```csharp
app.MapGet("/bikes/{id:int}", GetBike).WithName("GetBike");

app.MapPost("/bikes", (NewBike input, BikeStore store) =>
{
    Bike bike = store.Add(input.Model, input.DayPrice);
    return TypedResults.CreatedAtRoute(bike, "GetBike", new { id = bike.Id });
});
```

The framework builds the address from the route. When the path changes, the header stays right.

### How JSON is written

The library is `System.Text.Json` with web defaults: names in camelCase, and reading ignores the case. Enums are written as numbers unless you change it, which is hard to read and breaks when somebody inserts a value. Change it once for the whole app:

```csharp
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.DefaultIgnoreCondition =
        JsonIgnoreCondition.WhenWritingNull;
});
```

This setting is for minimal APIs. Controllers have their own, `AddControllers().AddJsonOptions(...)`. In an app with both, set both.

Two entities that point at each other, such as a rental with a bike that has rentals, form a circle, and the serializer throws. The cure is not a setting. Return a DTO that contains exactly what the client needs.

### Large answers

`Results.File` and `Results.Stream` send files without loading them into memory. A handler that returns `IAsyncEnumerable<T>` writes the JSON array while the items arrive:

```csharp
app.MapGet("/export", (RentalStore store, CancellationToken stop) =>
    store.ReadAllAsync(stop));
```

Once the first bytes are sent, the status code cannot change any more. An error in the middle can only cut the connection. So check what you can before you start to stream.

### Exercise

Write `PUT /bikes/{id}` with a body `ChangePrice(decimal DayPrice)`. It answers 404 for an unknown bike, 400 if the price is not above zero and 204 if it worked. `store.SetPrice(id, price)` returns false when the bike does not exist.

### Solution

```csharp
public record ChangePrice(decimal DayPrice);

app.MapPut("/bikes/{id:int}", (int id, ChangePrice input, BikeStore store) =>
{
    if (input.DayPrice <= 0)
    {
        return Results.BadRequest(new { message = "The price must be above 0" });
    }
    return store.SetPrice(id, input.DayPrice)
        ? Results.NoContent()
        : Results.NotFound();
});
```

The input is checked first, because that needs no lookup. The next chapters replace the hand-made message with the standard error format.

### Key points

- The status code is the answer for machines, so choose it exactly.
- `TypedResults` keeps the type of the answer for tests and for the API description.
- A POST that creates something answers 201 with the address of the new item.
- Return DTOs and not entities, which also avoids circles in the JSON.

### Questions

Question: What does TypedResults give you that Results does not?
Answer: The concrete type of the answer, such as Ok of Bike. Tests can read the value directly, the compiler checks the list of allowed results, and the OpenAPI document knows the possible answers.

Question: Which code fits when somebody wants to rent a bike that is already rented?
Answer: 409 Conflict. The request itself is well formed, but it does not fit the present state. A 400 would tell the client to change its input, which would not help.

Question: What happens if an exception occurs after the response has started?
Answer: The status and headers are already sent, so no error page is possible. The server can only end the connection, and the client sees a broken response. That is why checks belong before the first write.

## Middleware and why its order matters
Every request needs work that has nothing to do with bikes: catch errors, force HTTPS, find out who calls, write a log line. Copying that into each handler would be endless. **Middleware** is code that every request passes on the way to the endpoint, and every response on the way back.

### The chain

Each middleware gets the request and a function `next`, which calls the rest of the chain. It has three choices: do something before `next`, do something after it, or not call it at all.

```csharp
app.Use(async (context, next) =>
{
    var watch = Stopwatch.StartNew();
    await next(context);
    app.Logger.LogInformation("{Method} {Path} gave {Status} in {Ms} ms",
        context.Request.Method, context.Request.Path,
        context.Response.StatusCode, watch.ElapsedMilliseconds);
});
```

The first line runs on the way in. The log line runs on the way out, when the status is known. `HttpContext` holds everything about one request: `Request`, `Response`, `User`, `RequestServices` and a dictionary `Items` for your own values.

The idea can be shown without a web server. This small program builds the same kind of chain:

```csharp
var steps = new List<Func<Func<string, string>, Func<string, string>>>();
steps.Add(next => path => "[errors " + next(path) + "]");
steps.Add(next => path => path == "/admin" ? "401" : next(path));
steps.Add(next => path => "(log " + next(path) + ")");

Func<string, string> chain = path => $"200 for {path}";
for (int i = steps.Count - 1; i >= 0; i--)
{
    chain = steps[i](chain);
}

Console.WriteLine(chain("/bikes"));
Console.WriteLine(chain("/admin"));
```

Output:
```text
[errors (log 200 for /bikes)]
[errors 401]
```

The chain is built from the inside to the outside, once, at the start. Each step holds a reference to the next one. For `/admin` the second step answers itself, so the log step never sees the request. This is called **short-circuiting**.

### The usual order

The order in `Program.cs` is the order of execution.

```csharp
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseHttpsRedirection();
app.UseStaticFiles();
app.UseRouting();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseOutputCache();

app.MapGet("/account", () => "private").RequireAuthorization();
```

| Rule | What goes wrong otherwise |
|---|---|
| Error handling near the top | errors in earlier parts are not caught |
| Authentication before authorization | the user is unknown at the check, so everybody gets 401 |
| CORS before authorization | the browser's preflight request has no login and is refused |
| Routing before everything that looks at the endpoint | authorization does not know which rule applies |
| Authorization before output cache | a cached private page goes to strangers |

A wrong order gives no error at the start. The app only behaves wrongly, so look here first when a signed-in user always gets 401.

You seldom write `UseRouting()` yourself. `WebApplication` adds it at the beginning and runs the endpoints at the end. If a middleware must run before the route is chosen, for example to rewrite the path, call `UseRouting()` after it.

### A middleware as a class

```csharp
public class TenantMiddleware(RequestDelegate next, ILogger<TenantMiddleware> log)
{
    public async Task InvokeAsync(HttpContext context, TenantStore tenants)
    {
        string? key = context.Request.Headers["X-Tenant"];
        if (key is null || await tenants.FindAsync(key) is not { } tenant)
        {
            log.LogWarning("Unknown tenant {Tenant}", key);
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }
        context.Items["tenant"] = tenant;
        await next(context);
    }
}

app.UseMiddleware<TenantMiddleware>();
```

One object of this class serves all requests. So its constructor may take only services that live as long as the app. Anything that belongs to one request, such as `TenantStore`, goes into the parameters of `InvokeAsync`. And never keep data of a request in a field: another request would overwrite it.

### Other ways to add

- `app.UseWhen(condition, branch => ...)` sends some requests through extra steps and joins the main chain again.
- `app.Map("/legacy", branch => ...)` makes a separate branch that does not come back.
- `app.Run(handler)` ends the chain. Whatever stands after it is never reached.

> Do not change headers after `next` has returned if the body was already written. The response has started, and you get an exception. Set headers before, or use `context.Response.OnStarting`.

### Exercise

Write a middleware as a lambda that adds the header `X-Frame-Options: DENY` to every response, also to errors from later steps.

### Solution

```csharp
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers["X-Frame-Options"] = "DENY";
        return Task.CompletedTask;
    });
    await next(context);
});
```

The exception handler clears the response before it writes the error, so a header that was set directly could be lost. `OnStarting` runs at the last moment before the headers are sent.

### Key points

- Middleware wraps the rest of the chain and can act before it, after it or instead of it.
- The order in the code is the order for requests, and responses pass it backwards.
- Authentication, then authorization. Error handling near the top.
- A middleware class is one object for all requests: scoped services go into `InvokeAsync`.

### Questions

Question: Why must UseAuthentication come before UseAuthorization?
Answer: Authentication reads the cookie or token and sets the user. Authorization needs this user to decide. In the wrong order the user is still unknown at the check, and signed-in people get 401.

Question: Why must a middleware class not take a scoped service in its constructor?
Answer: The object is made once for the whole app. It would hold the scoped service of one moment for ever and share it between requests. Services per request are parameters of InvokeAsync.

Question: What does it mean that a middleware short-circuits?
Answer: It answers the request itself and does not call next, so later middleware and the endpoint do not run. Static files, a cached answer and a refused login work this way.

Question: What is the difference between Use, Map and Run?
Answer: Use adds a step that can call the next one. Map creates a branch for a path. Run adds the final step that never calls anything further.
