---
title: In depth
level: advanced
---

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

### Key points

- It should create a new scope for each unit of work, get the context from that scope and dispose the scope afterward.

### Questions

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

### Key points

- Blocked threads wait and do nothing, so the CPU is idle.

### Questions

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

### Key points

- Each one opens new connections, and closed connections keep their port reserved for a while.

### Questions

Question: Why is it wrong to create and dispose a new HttpClient for every request?
Answer: Each one opens new connections, and closed connections keep their port reserved for a while. Under load the machine runs out of ports. Use IHttpClientFactory or one long-lived client that renews its connections.
