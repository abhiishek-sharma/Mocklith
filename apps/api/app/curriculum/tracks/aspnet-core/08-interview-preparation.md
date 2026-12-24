---
title: Interview preparation
level: advanced
---

## What is asked and how to answer
An interview for ASP.NET Core usually has three parts: questions about concepts, a piece of code to review, and a larger situation. This lesson covers the first two.

### Topics by experience

| Level | Typical topics |
|---|---|
| junior | request pipeline, routing, dependency injection, status codes, async basics, simple EF Core |
| middle | lifetimes and captive dependencies, options, authentication, policies, N+1, transactions, integration tests |
| senior | starvation, caching strategy, concurrency, resilience, deployment, observability, API design and evolution |

Answer in three steps: what it is in one sentence, why it exists, and one case from practice with its limit. Then stop. The interviewer will go deeper where it matters. If you do not know something, say what you know nearby and how you would find out.

### Short answers worth having ready

| Question | Core of the answer |
|---|---|
| What does `Program.cs` do? | registers services, builds the app, orders middleware, maps endpoints |
| Middleware or filter? | all requests or chosen endpoints with their arguments |
| `Use`, `Map`, `Run`? | step with next, branch, final step |
| `AddScoped` or `AddSingleton` for a `DbContext`? | scoped, not safe for threads |
| `IOptions`, `Snapshot`, `Monitor`? | fixed, per request, always current |
| 401 or 403? | unknown or not allowed |
| `IQueryable` or `IEnumerable`? | runs in the database or in memory |
| `Include` or `Select`? | whole entities or only needed columns |
| What is Kestrel? | the web server inside the process |
| Why a proxy in front? | TLS, several apps, load balancing, limits |
| What does `[ApiController]` do? | automatic 400, body binding, problem details |
| REST or gRPC? | open to all clients or fast typed calls between services |

### Code review 1: find five problems

```csharp
public class ReportWorker(ShopDb db) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        while (true)
        {
            var orders = db.Orders.ToList().Where(o => !o.Reported);
            foreach (var order in orders)
            {
                var client = new HttpClient();
                await client.PostAsJsonAsync("https://reports.example.com", order);
                order.Reported = true;
                db.SaveChanges();
            }
            Thread.Sleep(60000);
        }
    }
}
```

1. The worker is a singleton with a scoped context in its constructor: a captive dependency. In Development the app does not even start.
2. `ToList()` before `Where` loads the whole table and tracks every row.
3. A new `HttpClient` for each order wastes ports, and the status of the answer is ignored. A 500 still marks the order as reported.
4. `Thread.Sleep` and `SaveChanges` block a thread, and `while (true)` ignores the stop token, so a shutdown hangs.
5. One exception ends the loop and by default the whole app.

Then name the open question: after a crash between the call and the save, the order is sent twice. So the receiver should accept a repeat, for example by the order id.

### Code review 2: what does this return?

```csharp
app.MapGet("/items/{id}", (string id) => $"text {id}");
app.MapGet("/items/{id:int}", (int id) => $"number {id}");
app.MapGet("/items/new", () => "form");
```

`/items/new` gives `form`, `/items/12` gives `number 12`, and `/items/x1` gives `text x1`. The order in the code plays no role. A literal segment is more exact than a parameter with a constraint, and that is more exact than a plain parameter.

### Code review 3: which objects are shared?

```csharp
builder.Services.AddTransient<A>();
builder.Services.AddScoped<B>();
builder.Services.AddSingleton<C>();

app.MapGet("/", (A a1, A a2, B b1, B b2, C c) =>
    $"{ReferenceEquals(a1, a2)} {ReferenceEquals(b1, b2)}");
```

The answer is `False True`. Two requests for a transient give two objects, even within one request. The scoped object is the same within the request and another one in the next. `C` is the same for ever.

A favorite follow-up: what happens to a transient that is injected into a singleton? It lives as long as the singleton, since it is created once together with it. The lifetime of a service is at least as long as that of its owner.

### Code review 4: the vanishing change

```csharp
app.MapPost("/bikes/{id:int}/price", async (int id, decimal value, RentalDb db) =>
{
    var bike = await db.Bikes.AsNoTracking().SingleAsync(b => b.Id == id);
    bike.DayPrice = value;
    await db.SaveChangesAsync();
    return Results.NoContent();
});
```

It answers 204, and nothing is stored. `AsNoTracking` tells the context to forget the object, so it sees no change. Remove it, or use `ExecuteUpdateAsync`. Two more remarks: `SingleAsync` throws for an unknown id, which gives 500 and not 404, and nobody checks who may change prices.

### Exercise

In an interview you hear: "Explain what happens from the moment a request for `/orders/5` arrives until the JSON leaves." Prepare an answer of about one minute.

### Solution

Kestrel reads the bytes and fills an `HttpContext`. The request enters the middleware chain. The exception handler wraps the rest. Routing compares the path and chooses the endpoint for `/orders/{id:int}`. Authentication reads the cookie or token and sets the user, and authorization checks the policy from the metadata of the endpoint. Then the endpoint runs: the id is bound from the route, services come from the scope of this request, and the handler awaits a query, during which the thread serves others. The result sets the status and is written as JSON. The response passes the middleware backwards, and at the end the scope is disposed, with it the database context.

### Key points

- Answer with definition, reason, and a case from practice.
- In reviews, look for lifetimes, blocking, queries in memory, missing checks of status and rights.
- Transient gives a new object each time, even within one request.
- The more exact route wins, not the first one.

### Questions

Question: What happens to a transient service that a singleton takes in its constructor?
Answer: It is created once with the singleton and lives as long as it does. In effect it is a singleton, so it must be safe for several threads.

Question: Two routes match a path. Which one runs?
Answer: The more specific one: literal text before a constrained parameter, and that before a plain parameter. The order in the code does not matter. Equal precision gives an ambiguous match error.

Question: An update endpoint returns success, but the database does not change. What do you check first?
Answer: Whether the entity is tracked. AsNoTracking, an object from another context, or a missing SaveChangesAsync are the usual reasons. The SQL log shows whether an UPDATE was sent at all.

## Scenario questions with full answers
Here the interviewer wants to hear how you think. Ask one or two questions first: how many users, how exact, what exists already. Say what you assume. Start with the simplest thing that works, and name what would make you change it.

### The slow list

"The order overview takes six seconds since last month. How do you proceed?"

First I narrow it down: is it all users or some, all pages or one? Last month something changed, so I look at the releases and at the amount of data. A trace of a slow request shows where the time goes.

If I see hundreds of equal statements, it is an N+1 problem, and I write a projection. If it is one slow statement, I take the plan from the production database. Often an index is missing for the filter and the order, or the page number is high and `Skip` reads everything before it. If the database is fast and the request is still slow, I look at serialization, at the size of the answer, and at calls to other services.

I repair the cause and measure again under load. A cache comes last, because it hides the cause.

### Moving an old application

"We have a large ASP.NET MVC 5 application on the .NET Framework. How would you move it?"

Not all at once. A rewrite in one step takes long, and the business stands still. I put a proxy in front, for example YARP, a reverse proxy library for .NET. At first it sends everything to the old application. Then I move one part after the other to a new ASP.NET Core app, and the proxy sends its paths there. This is called the **strangler** pattern.

Shared libraries move first, to a target that both sides can use. Difficult points are the shared login, since the cookie formats differ, the session, `HttpContext.Current` spread over the code, and old packages without a successor. Before I move a part, I write tests through HTTP that describe how it behaves today. They then run against the new one.

### Two services and one order

"The shop service creates an order, and the stock service must reduce the stock. Sometimes they disagree. What do you do?"

There is no shared transaction between the two databases. Today the shop probably saves and then calls the other service, and a crash or a timeout in between leaves them different.

I write the order and an outbox row in one transaction. A worker publishes the message. The stock service handles it and stores the message id in the same transaction as its change, so a repeated message has no effect. If there is no stock, it answers with a message, and the shop cancels the order and informs the customer. This chain of steps with counter steps is called a **saga**.

The data is equal after a short delay and not at once. I ask the business whether that is acceptable. For a last piece, one can reserve the stock before the payment.

### Login for everything

"A web app, a mobile app and three APIs need one login. Outline it."

I use a login server with OpenID Connect, a product or a cloud service, and do not write one. The mobile app uses the authorization code flow with PKCE in the system browser and keeps its refresh token in the secure storage of the phone. The web app gets a small backend that holds the tokens and gives the browser an `HttpOnly` cookie. Each API checks signature, issuer and its own audience, and has policies for scopes. Rights on single records stay in each API, since only it knows its data. Calls between services use client credentials.

### Black Friday

"Tomorrow we expect ten times the traffic. What do you do today?"

Large changes on the last day are a risk, so I choose small and safe ones. I run a load test on the most important path to find the first thing that breaks. It is often the number of database connections: instances times pool size must stay below the limit of the database.

I scale the app out early, because new copies need time to warm up. I cache the start page and lists for a few seconds, which already removes most reads. I set rate limits and short timeouts to other services, and I prepare switches that turn off extras such as recommendations. Then I check alarms and dashboards, agree who decides what, and stop other releases.

### A design in fifteen minutes

"Design an API to upload videos that are converted."

The client asks for an upload, and the API checks rights and size and answers with an id and a signed address of the object storage. The file goes there directly and not through the API, so no server is occupied for minutes. When the upload is complete, a message goes into a queue. Workers convert the video, and they scale with the length of the queue. `GET /videos/{id}` shows the state: uploading, converting, ready, failed. A push by SignalR or a webhook tells the client that it is done.

Points to raise by yourself: retries of a conversion must be harmless, broken files go to a separate queue after some attempts, unfinished uploads are deleted, and each user has a limit.

### Exercise

"After a release, memory grows by 200 MB an hour until the container is killed. What do you do?" Answer in steps.

### Solution

First protect the users: go back to the last version if that is possible, since the release is suspicious. Then look for the cause. Take two memory dumps an hour apart with `dotnet-gcdump` and compare which types grow. The path from a growing object to its root shows who holds it. Usual suspects are a static dictionary, a memory cache without a limit, event handlers that are never removed, a singleton that collects data for each request, or a captive database context that tracks every entity. Repair it, run a load test and watch the memory, and add an alarm before the limit.

### Key points

- Ask, assume aloud, start simple, and name the limits of your solution.
- Find the cause with a trace or a dump before you suggest a cure.
- Between services there is no common transaction: use an outbox, messages that may repeat, and counter steps.
- In an emergency, first protect the users, then search.

### Questions

Question: How do you move a large ASP.NET MVC 5 application to ASP.NET Core with little risk?
Answer: Step by step behind a proxy that sends single paths to the new app. Shared libraries move first, HTTP tests record the present behavior, and the login is made to work in both. The old app shrinks until it can be switched off.

Question: Why should large files not pass through your API?
Answer: They occupy connections, memory and bandwidth of the servers for minutes. With a signed address the client uploads directly to the storage, and the API only checks rights and stores the state.

Question: How many database connections may each copy of the app use?
Answer: The number of copies times the pool size must stay below the limit of the database, with room for jobs and administrators. When scaling out, this limit is often reached first, so make the pool smaller or put a connection pooler in between.

Question: When is a cache the wrong first answer to a slow page?
Answer: When the cause is not known. A missing index or an N+1 problem stays and returns with every miss, and the cache adds old data and removal rules. Repair the query first and cache what is still worth it.
