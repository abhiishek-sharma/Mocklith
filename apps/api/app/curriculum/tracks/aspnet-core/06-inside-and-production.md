---
title: How it works inside, performance and production
level: advanced
---

## From the socket to your handler and back
When something is slow or strange, it helps to know the way of a request through the server. This lesson follows one request, and then looks at how routing and startup work.

### Kestrel

**Kestrel** is the web server inside your process. It accepts connections, handles TLS, reads HTTP/1.1, HTTP/2 and HTTP/3 and writes the answers. It uses few threads and never keeps one waiting for the network.

For each connection, the bytes flow through a pipe of reused buffers. The parser works on these bytes directly and creates few objects. For each request, Kestrel prepares a set of **features**, small interfaces for the request, the response, the connection and so on. `HttpContext` is a comfortable view on these features, and the object is reused for later requests.

That is why you must never keep `HttpContext` after the request, for example in a background task. The same object may already serve somebody else. Copy the values that you need.

For the same reason, `IHttpContextAccessor` needs care. It gives access to the current context from any class by a value that follows the async call. It is useful in a service that needs the user. But it hides a dependency, and it returns `null` in background work.

### The host

`WebApplication` is a host. At the start it does these steps:

1. Build the configuration and the container.
2. Call `StartAsync` of each hosted service, in the order of registration.
3. Build the middleware chain once and start Kestrel.
4. Signal `ApplicationStarted`.

At a stop signal the order turns around: Kestrel takes no new requests and waits for the running ones, the hosted services stop, the container disposes its singletons. This wait has a limit, 30 seconds by default.

### Endpoint routing

Routing has two halves. The first middleware, `UseRouting`, compares the path with all routes and stores the chosen **endpoint** in the context. The last one runs the endpoint. Between them, other middleware can read what was chosen:

```csharp
app.Use(async (context, next) =>
{
    Endpoint? endpoint = context.GetEndpoint();
    var limit = endpoint?.Metadata.GetMetadata<IAuthorizeData>();
    context.Items["needs-login"] = limit is not null;
    await next(context);
});
```

An endpoint is a function with a list of **metadata**. `RequireAuthorization()` does nothing more than add an object to that list. The authorization middleware finds it and checks. CORS, rate limiting, output caching and OpenAPI work in the same way. This is why routing must come before them.

The routes are not tested one after the other. They are compiled into a tree of path segments, so 1,000 routes cost hardly more than ten. If several match, literal segments beat parameters with constraints, and those beat parameters without.

### How a lambda becomes a handler

`MapGet("/bikes/{id:int}", (int id, BikeStore store) => ...)` accepts any delegate. At the start, the framework looks at the parameters and builds a function that reads `id` from the route, gets the store from the container, calls your lambda and writes the result. By default this happens with reflection and compiled expressions. If you set `EnableRequestDelegateGenerator`, a source generator writes the code at build time. This makes the start faster and is needed for **Native AOT**, which compiles the app to one native program without a JIT.

Native AOT gives a start within a fraction of a second and uses less memory. It does not support everything: no loading of code while running, and libraries that rely on reflection may fail. JSON types must be listed in a `JsonSerializerContext`. It suits small services and functions.

### The body is a stream

The request body can be read once, forward only. If a middleware reads it for a log, the handler finds nothing. `context.Request.EnableBuffering()` stores it so that you can set the position back to 0. This costs memory or disk, so use it for chosen requests only.

The response goes the other way. Headers are sent with the first byte of the body. After that `context.Response.HasStarted` is true, and status and headers are fixed.

> Synchronous reading and writing of the body is forbidden by default, because it blocks a thread. If an old library fails with "Synchronous operations are disallowed", give it a buffer in memory and copy that asynchronously.

### Exercise

A handler starts `Task.Run(() => Audit(httpContext))` and returns. In the audit log, some lines show the wrong user and the wrong path. Explain and correct it.

### Solution

The context belongs to the request and is reused after it. The task runs later and reads the values of another request, or fails. Read the values first, `var entry = new AuditEntry(http.User.Identity?.Name, http.Request.Path);`, and give only this record to a queue that a background service works on.

### Key points

- Kestrel is part of the process, uses few threads and reuses its objects.
- Never keep `HttpContext` beyond the request. Copy values.
- Routing chooses the endpoint first, middleware reads its metadata, and the endpoint runs last.
- The body is a stream that is read once, and headers are fixed after the first byte.

### Questions

Question: Why does UseAuthorization know which policy an endpoint needs, although the endpoint has not run yet?
Answer: UseRouting has already chosen the endpoint and stored it in the context. RequireAuthorization put the policy into its metadata, and the authorization middleware reads it there.

Question: Why must you not use HttpContext in a background task?
Answer: It is reused for later requests as soon as the request ends. The task could see data of another user or a disposed object. Copy the needed values before.

Question: What is Native AOT, and what does it cost?
Answer: The app is compiled to native code at publish time. It starts very fast and needs less memory. In exchange there is no code generation at run time, and libraries with much reflection may not work.

Question: You log the request body in a middleware, and now model binding gets an empty body. Why?
Answer: The body is a forward-only stream, and the middleware has consumed it. Call EnableBuffering and reset the position, or log only what you need elsewhere.

## Threads, async code and measuring speed
A server answers thousands of requests with a few dozen threads. That works only if no thread waits. This lesson explains the most common reason for slow .NET servers, and how to find others.

### One pool for all

Requests run on threads of the **thread pool**. When your code awaits a database call, the thread goes back to the pool and serves another request. When the answer arrives, any free thread continues. A thousand waiting requests need no threads at all.

Now look at blocking code:

```csharp
// bad: holds a thread for the whole wait
app.MapGet("/slow", (PriceClient c) => c.FindAsync("a", default).Result);

// good: gives it back while waiting
app.MapGet("/fast", async (PriceClient c, CancellationToken stop) =>
    await c.FindAsync("a", stop));
```

With `.Result`, `.Wait()` or `.GetAwaiter().GetResult()`, the thread stands still. With enough requests, all threads stand still. The pool adds new ones only slowly, so requests queue, although the processor has nothing to do. This is **thread pool starvation**. The typical picture: long response times, low CPU, and a growing queue.

The rule is async all the way, from the endpoint to the driver. Three more points:

- Do not wrap blocking work in `Task.Run` inside a request. It only takes another thread from the same pool.
- Avoid `async void`. The caller cannot wait for it, and an exception in it can end the process.
- `ConfigureAwait(false)` is not needed in ASP.NET Core code, because there is no synchronization context. In libraries for all kinds of programs it is still good style.

Async does not make one request faster. It lets the server hold more of them at once. For heavy calculation, async gives nothing. There, only less work or more cores help.

### Measure first

Guessing is expensive. Ask in this order:

1. **Which endpoint is slow, and for whom?** Look at the 95th or 99th percentile and not at the average. An average of 80 ms can hide one user in twenty who waits three seconds.
2. **Where does the time go?** A trace of one slow request shows the database, other services and your own code. Most often it is the database.
3. **Can I see it again?** Use a load tool against a Release build with realistic data. The numbers of a Debug build mean nothing.

The command line tools attach to a running process:

```bash
dotnet-counters monitor --process-id 4711
dotnet-trace collect --process-id 4711 --duration 00:00:30
dotnet-dump collect --process-id 4711
dotnet-gcdump collect --process-id 4711
```

`dotnet-counters` shows live numbers: threads, queue length, CPU, memory, requests. `dotnet-trace` records what the processor does. A dump shows all stacks. If a hundred threads stand in `Task.Wait`, you have found the starvation. For small pieces of code, use a benchmark library such as BenchmarkDotNet and not a stopwatch.

### Typical findings

| Symptom | Common reason | Cure |
|---|---|---|
| low CPU, long waits | blocking calls | async all the way |
| many equal SQL statements | N+1 | projection or `Include` |
| memory grows for ever | static lists, event handlers, unlimited cache | limits, unsubscribe |
| high CPU, many collections | large temporary objects | streams, less copying |
| slow first requests after a start | JIT and cold caches | warm up, ReadyToRun, AOT |
| slow only in production | missing index, other data size | query plan with real data |

Objects of 85,000 bytes and more go to the **large object heap**, which is cleaned only with the most expensive collection. Reading whole files or bodies into a `byte[]` or a string fills it quickly. Pass streams on, as in `await file.CopyToAsync(target, stop)`.

ASP.NET Core uses the **server garbage collector** on machines with several cores. It works with a heap per core, is fast, and takes more memory. In small containers this can be too much. Current versions adapt the number of heaps to the load.

### Cheap improvements

Turn on **response compression** if no proxy does it. Use HTTP/2 towards browsers. Send less: a projection with five fields instead of forty. Logging costs too. Write `log.LogDebug("Bike {Id}", id)` and not `log.LogDebug($"Bike {id}")`, because the second builds the text even when the level is off. For very hot paths, `[LoggerMessage]` generates a method without that cost.

### Exercise

Under load, response times jump from 50 ms to 8 s. CPU is at 15 percent, the database is bored, and the counters show 400 pool threads and a growing queue. What do you suspect, and how do you prove it?

### Solution

Thread pool starvation by blocking calls. Low CPU, many threads and a queue fit. Take a dump under load and look at the stacks: many of them will stand in `Task.Wait`, `GetResult` or a synchronous method such as `SaveChanges()`. The top frame of your own code shows the place. Replace it by the async version all the way up. Raising the minimum number of threads only hides it for a while.

### Key points

- Waiting must not hold a thread, so never use `.Result` or `.Wait()`.
- Low CPU with long response times points to starvation or to waiting for another system.
- Look at percentiles, traces and dumps before you change code.
- Async improves how many requests fit, not how fast one is.

### Questions

Question: Response times explode under load while the CPU is almost idle. Explain a possible reason.
Answer: Blocking calls hold the threads of the pool while they wait. No thread is free for new requests, and the pool grows slowly. A dump shows many stacks in Wait or Result. The cure is async code all the way.

Question: Does async make an endpoint faster?
Answer: A single request takes about the same time. The gain is that waiting requests hold no thread, so the server handles many more at once. CPU-bound work does not profit.

Question: Why is the average response time a bad measure?
Answer: It hides the slow part. A few very slow requests barely move the average, but they are real users. The 95th and 99th percentile show them.

Question: Should you use ConfigureAwait(false) in ASP.NET Core?
Answer: It has no effect in application code, because there is no synchronization context. In general-purpose libraries it still makes sense, because they may run in desktop programs.

## Caching at every level
The fastest query is the one that you do not send. A **cache** keeps a result for the next time. It also creates a new problem: the copy can be old. So the first question is never "how", but "how old may this be?"

### Memory cache

```csharp
builder.Services.AddMemoryCache();

public class StationList(IMemoryCache cache, RentalDb db)
{
    public async Task<IReadOnlyList<Station>> AllAsync(CancellationToken stop) =>
        (await cache.GetOrCreateAsync("stations", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10);
            return await db.Stations.AsNoTracking().ToListAsync(stop);
        }))!;
}
```

The first call loads, and later calls get the list from memory. **Absolute expiration** ends the entry after a fixed time. **Sliding expiration** extends it with each use, so a popular entry could live for ever. Combine it with an absolute limit.

Three traps:

- The cache returns the same object to everyone. If somebody changes the list, all others see it. Store immutable data.
- Keys must contain everything that the result depends on: the user, the language, the filter. A forgotten user id in a key shows one customer the data of another.
- An unlimited cache is a memory leak. Never build keys from free text of a user without a limit.

### Several servers

Each process has its own memory cache. With four servers, four copies get old at different times, and a user sees prices jump. A **distributed cache** such as Redis is shared: `IDistributedCache` has the methods to read and write bytes. It costs a network call and serialization, but it survives a restart.

### Hybrid cache

`HybridCache`, from the package `Microsoft.Extensions.Caching.Hybrid`, puts both together: memory first, then the shared cache, then the source.

```csharp
builder.Services.AddHybridCache();

public class PriceService(HybridCache cache, PriceClient client)
{
    public async Task<PriceInfo?> GetAsync(string code, CancellationToken stop) =>
        await cache.GetOrCreateAsync(
            $"price:{code}",
            async token => await client.FindAsync(code, token),
            new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(5) },
            tags: ["prices"],
            cancellationToken: stop);
}
```

It also solves the **cache stampede**. When a popular entry ends, a hundred requests would all load it at the same moment. `HybridCache` lets one of them load, and the others in this process wait for its result. `IMemoryCache` does not do this by itself. With `RemoveByTagAsync("prices")`, a whole group is dropped at once.

### Whole responses

**Output caching** stores the finished answer on the server:

```csharp
builder.Services.AddOutputCache(options =>
    options.AddPolicy("bikes", policy => policy
        .Expire(TimeSpan.FromSeconds(30))
        .SetVaryByQuery("model", "page")
        .Tag("bikes")));

app.UseOutputCache();
app.MapGet("/bikes", ListBikes).CacheOutput("bikes");
```

The handler does not run for a hit. By default only GET and HEAD with status 200 are stored, and not if the user is signed in or a cookie is set. After a change, call `EvictByTagAsync("bikes", stop)` on `IOutputCacheStore`.

This differs from **HTTP caching**, where headers tell the browser and proxies what they may keep:

| Header | Meaning |
|---|---|
| `Cache-Control: public, max-age=3600` | anyone may keep it for an hour |
| `Cache-Control: private` | only the browser of this user |
| `Cache-Control: no-store` | nobody may keep it |
| `ETag: "v7"` | a version, the client asks again with `If-None-Match` |

With an **ETag**, the server answers 304 without a body if nothing has changed. Files in `wwwroot` with a hash in the name can be cached for a year, since a change gives them a new name. You cannot call back what a browser has stored, so choose long times only for things that never change.

### When data changes

Either wait until entries expire, or remove them when you write. Expiry is simple and always a little wrong. Removing is exact but easily forgotten in one place. Do both: remove on write and set a short expiry as a safety net. Remove after the transaction is committed. If you remove before, another request may load the old value again.

Do not cache what must be exact at the moment of a decision. The price in a list may be a minute old. The price on the invoice comes from the database.

### Exercise

`cache.GetOrCreateAsync("rentals", ...)` stores the open rentals of the signed-in user for one minute. What happens, and what else would you change?

### Solution

The key is the same for all users, so the second user sees the rentals of the first. The key needs the user id: `$"rentals:{userId}"`. Also ask whether it is worth it. Data of one user is seldom read again within a minute, while the entries fill the memory. An indexed query is probably fast enough, and then no cache is the better solution.

### Key points

- Decide first how old a value may be and what the key depends on.
- A memory cache is per process, and a distributed cache is shared. `HybridCache` joins them and prevents stampedes.
- Output caching saves whole answers on the server, and HTTP headers control browsers and proxies.
- Remove entries after the commit, and set an expiry as a safety net.

### Questions

Question: What is a cache stampede, and how do you prevent it?
Answer: A popular entry expires, and many requests load it at once and overload the source. Let only one caller load while others wait, as HybridCache does, or renew entries before they end.

Question: What is the difference between output caching and response caching with headers?
Answer: Output caching keeps the answer on the server, and the server decides when to drop it. HTTP cache headers let browsers and proxies keep it, and you cannot take it back from there.

Question: Why do you need both removal on write and an expiry?
Answer: Removal keeps the data correct after changes that your code makes. The expiry limits the damage when a removal is forgotten, fails, or the data was changed by another system.

Question: One customer sees data of another. How can a cache be the cause?
Answer: The key does not contain the user, or a private page went into an output cache or a shared proxy. Put the user into the key, and mark private answers as private or no-store.

## Running in production: logs, health and deployment
A program that works on your computer is half of the job. In production, you must see what it does, a machine must know whether it is healthy, and a new version must replace the old one without lost requests.

### Structured logs

```csharp
log.LogInformation("Rental {RentalId} ended after {Days} days", id, days);
```

The words in braces are names, not positions. The log keeps `RentalId = 318` as a field, so you can search for it. If you build the text with `$"..."`, the fields are lost.

| Level | For |
|---|---|
| Trace, Debug | details while searching for a mistake |
| Information | normal events that matter |
| Warning | strange, but handled |
| Error | this request or job has failed |
| Critical | the app cannot work |

Levels are set per category in `appsettings.json`, and the longest matching name wins:

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning",
      "BikeRental.Payments": "Debug"
    }
  }
}
```

In containers, write JSON to standard output with `AddJsonConsole()` and let the platform collect it. Never log passwords, tokens or whole request bodies.

### Traces and metrics

Logs tell single events. **Metrics** are numbers over time: requests per second, duration, errors. A **trace** follows one request through all services. ASP.NET Core, `HttpClient` and the database libraries produce both, and **OpenTelemetry** is the standard way to export them:

```csharp
builder.Services.AddOpenTelemetry()
    .WithTracing(t => t.AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddOtlpExporter())
    .WithMetrics(m => m.AddAspNetCoreInstrumentation()
        .AddRuntimeInstrumentation()
        .AddOtlpExporter());
```

Each of these extensions comes from its own OpenTelemetry package. Set alarms on what users feel, such as the rate of errors and slow answers, and not on the CPU.

### Health checks

```csharp
builder.Services.AddHealthChecks()
    .AddDbContextCheck<RentalDb>(tags: ["ready"]);

app.MapHealthChecks("/health/live", new() { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new()
{
    Predicate = check => check.Tags.Contains("ready"),
});
```

**Liveness** asks: is the process working at all? If not, the platform restarts it. **Readiness** asks: may it get requests now? If not, the load balancer leaves it out. Do not check the database in the liveness probe. If the database is down, restarting all copies of your app helps nobody and makes the recovery harder.

### Building an image

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY BikeRental.csproj .
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "BikeRental.dll"]
```

The first stage has the SDK, the second only the runtime, so the image is smaller and contains no source. The project file is copied before the code, so the packages are restored again only when they change. `USER $APP_UID` runs the app without root rights. The images listen on port 8080.

A **framework-dependent** publish needs the runtime on the server. A **self-contained** one (`-r linux-x64 --self-contained`) brings it along.

### Behind a proxy

Usually nginx, a cloud load balancer or IIS stands in front and ends HTTPS. Your app then sees plain HTTP from the address of the proxy. Links get the wrong protocol, and all users seem to have one address. The proxy passes the original values in headers:

```csharp
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders =
        ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownProxies.Add(IPAddress.Parse("10.0.0.5"));
});

app.UseForwardedHeaders();
```

It must be the first middleware. Trust only known proxies, because anybody can send such a header and invent an address.

### Replacing a version

At a stop signal the app finishes running requests and then ends. Give the platform a grace period longer than your slowest normal request. For the database, change the schema in steps that both versions understand: add the new column, release code that fills both, move the old data, then remove the old column in a later release. Build once and move the same image from test to production. Only the settings differ.

### Exercise

After the move behind a load balancer, the browser reports too many redirects. `UseHttpsRedirection` is active. Why, and what do you do?

### Solution

The load balancer ends HTTPS and talks HTTP to the app. The app sees HTTP and redirects to HTTPS, which again arrives as HTTP, and so on. Configure `UseForwardedHeaders` with the known proxy as the first middleware. Then the app sees the original protocol and does not redirect. Alternatively, let only the balancer do the redirect.

### Key points

- Log with named fields, and export logs, metrics and traces.
- Liveness checks only the process, and readiness checks what a request needs.
- Build in one stage, run in another without root, and use the same image everywhere.
- Behind a proxy, use forwarded headers first and trust only known proxies.

### Questions

Question: What is wrong with log.LogInformation($"Rental {id} ended")?
Answer: The text is built before the call, so the id is no longer a separate field and cannot be searched well. It also costs time when the level is switched off. Use a template with a name and pass the value.

Question: What is the difference between liveness and readiness?
Answer: Liveness says whether the process should be restarted. Readiness says whether it may receive requests now. A database that is down belongs to readiness, because a restart would not repair it.

Question: Why does the Dockerfile copy the project file before the rest?
Answer: Each instruction is a cached layer. As long as the project file is the same, the restore of packages comes from the cache, and a code change rebuilds only the later layers.

Question: How do you rename a database column without downtime?
Answer: In several releases. Add the new column, write to both, copy the old values, read from the new one, and remove the old column when no running version uses it.
