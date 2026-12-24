---
title: Reliable APIs with a database
level: intermediate
---

## Validating input
Binding makes sure that a price is a number. It does not know that a price of -5 is nonsense. If such a value reaches the database, every later part of the system must cope with it. **Validation** checks input at the border, answers with status 400, and tells the client exactly which field is wrong.

### Rules as attributes

```csharp
public record NewRental
{
    [Range(1, int.MaxValue)]
    public int BikeId { get; init; }

    [Range(1, 14, ErrorMessage = "Choose 1 to 14 days")]
    public int Days { get; init; }

    [Required, StringLength(80, MinimumLength = 2)]
    public string Rider { get; init; } = "";

    [EmailAddress]
    public string? Email { get; init; }
}
```

The attributes come from `System.ComponentModel.DataAnnotations`. Useful ones are `Required`, `StringLength`, `Range`, `RegularExpression`, `EmailAddress`, `Url` and `Compare`.

Two details surprise people. `[Required]` on an `int` does nothing, because an `int` always has a value, and a missing field becomes 0. Use `int?` with `[Required]`, the C# keyword `required`, or a `Range` that excludes 0. And `[EmailAddress]` accepts `null`. Only `Required` complains about a missing value.

### Switching it on

- **Controllers** with `[ApiController]` validate every action parameter without further work.
- **Minimal APIs** need one line, `builder.Services.AddValidation();`, which exists since .NET 10. It covers body, query and header values and also nested objects.

Older projects with minimal APIs use a filter or a library for this. In both styles the answer looks like this:

```text
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json

{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Days": ["Choose 1 to 14 days"],
    "Rider": ["The Rider field is required."]
  }
}
```

A form in the browser can put each message next to its field.

### Rules that concern several fields

Implement `IValidatableObject` when a rule needs more than one property:

```csharp
public record Booking : IValidatableObject
{
    public DateOnly From { get; init; }
    public DateOnly To { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (To < From)
        {
            yield return new ValidationResult(
                "The end is before the start", [nameof(To)]);
        }
    }
}
```

The list at the end names the fields to blame. The method runs only if the attributes on the properties found nothing, so you need not check for missing values again.

### Rules that need the database

"The bike must exist and be free" cannot be an attribute. It needs a query, and the answer may change a moment later. Put such rules into the service, and let the handler translate the result:

```csharp
public enum StartOutcome { Started, NoSuchBike, AlreadyRented }

group.MapPost("/", async (NewRental input, RentalService rentals) =>
{
    (StartOutcome outcome, RentalView? view) = await rentals.StartAsync(input);
    return outcome switch
    {
        StartOutcome.Started => Results.Created($"/rentals/{view!.Id}", view),
        StartOutcome.NoSuchBike => Results.NotFound(),
        _ => Results.Conflict(new { message = "The bike is already rented" }),
    };
});
```

So there are three layers. The type system rejects wrong shapes. Validation rejects impossible values. The service rejects what does not fit the present state. A constraint in the database stands behind them for the moment when two requests come at once.

### Libraries

Many teams use a validation library such as FluentValidation. Rules are written in a separate class with a readable syntax, and they can use services. It is a good choice for complex forms. You add one more dependency, and somebody must call the validator, usually an endpoint filter.

> Never trust that the client has validated. A check in the browser helps the user. Anybody can call your API without that browser.

### Exercise

A discount has a `Percent` from 1 to 90 and an optional `Code` of exactly six capital letters. If the percent is above 50, the code is required. Write the record.

### Solution

```csharp
public record NewDiscount : IValidatableObject
{
    [Range(1, 90)]
    public int Percent { get; init; }

    [RegularExpression("^[A-Z]{6}$")]
    public string? Code { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (Percent > 50 && Code is null)
        {
            yield return new ValidationResult(
                "A discount above 50 percent needs a code", [nameof(Code)]);
        }
    }
}
```

Single fields are covered by attributes, and the rule that joins two fields stands in the method.

### Key points

- Validate at the border and answer 400 with a message for each field.
- `[Required]` has no effect on a plain `int`, because it always has a value.
- `AddValidation()` switches checks on for minimal APIs, and `[ApiController]` does it for controllers.
- Rules that need present data belong in the service, with a database constraint behind them.

### Questions

Question: A client leaves out an int field that is marked Required, and no error appears. Why?
Answer: A missing number becomes 0, which is a value, so Required is satisfied. Make the property nullable, use the C# keyword required, or add a Range that excludes 0.

Question: Where do you check that an email address is not used yet?
Answer: In the service, with a query, and with a unique index in the database. The query gives a friendly message, and the index protects against two requests at the same moment.

Question: Why is validation in the browser not enough?
Answer: Requests can be sent with any tool, so the browser checks can be skipped. They improve the experience, but only the check on the server protects the data.

## Errors and problem details
Something will fail: a database is down, a file is missing, a colleague has forgotten a case. The client then needs a clear answer in a known format, you need the details in the log, and nobody outside may see a stack trace.

### One format for all errors

**Problem details** is a standard JSON shape for errors, with the content type `application/problem+json`:

```text
{
  "type": "https://example.com/errors/bike-rented",
  "title": "The bike is already rented",
  "status": 409,
  "detail": "Bike 7 is rented until 14:00.",
  "instance": "/rentals",
  "traceId": "00-4bf9...-01"
}
```

`type` names the kind of problem and stays stable, so a program can react to it. `title` is a short text for people. `detail` describes this case. Own fields such as `traceId` are allowed.

Return one yourself with `TypedResults.Problem(title: "...", statusCode: 409)`. For answers without a body and for unhandled exceptions, let the framework do it:

```csharp
builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
        context.ProblemDetails.Instance = context.HttpContext.Request.Path;
});

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
```

`UseExceptionHandler` catches exceptions from everything after it, writes them to the log and answers 500. `UseStatusCodePages` fills empty answers such as a plain 404 with a body. In Development, a page with the full exception appears instead, because `WebApplication` adds it there.

### Your own exception handlers

Some exceptions have a clear meaning. A class that implements `IExceptionHandler` translates them in one place:

```csharp
public class DomainExceptionHandler(IProblemDetailsService problems)
    : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext context, Exception error, CancellationToken stop)
    {
        if (error is not BikeUnavailableException unavailable)
        {
            return false;
        }
        context.Response.StatusCode = StatusCodes.Status409Conflict;
        return await problems.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails =
            {
                Title = "The bike is not available",
                Detail = $"Bike {unavailable.BikeId} is rented",
                Status = StatusCodes.Status409Conflict,
            },
        });
    }
}

builder.Services.AddExceptionHandler<DomainExceptionHandler>();
```

Returning `false` means "not mine". The next handler gets its chance, and at the end the standard answer with 500 follows. Register several handlers, and they are asked in that order.

### Exceptions or results

Both styles exist, and interviewers ask for a reason.

- **Results** fit outcomes that you expect: the bike is taken, the code is expired. They are visible in the signature, and the handler must deal with them.
- **Exceptions** fit what should not happen: a broken connection, a rule that was already checked. They travel through many layers without extra code.

Throwing costs far more time than returning, because the runtime collects the stack. That does not matter for rare events. It does matter if every third request throws.

### Do not catch too much

```csharp
try
{
    await rentals.EndAsync(id, stop);
}
catch (Exception)
{
    return Results.Ok();
}
```

This hides every bug. The client believes that it worked, and the log is empty. Catch an exception only where you can do something about it: try again, use another source, add information. Everything else goes up to the handler at the top.

One exception is not an error. If the client leaves, the cancelled database call throws `OperationCanceledException`. Do not fill the log with it. Recent versions of the exception handler treat an aborted request quietly by themselves.

> The message of an exception often contains table names, paths or parts of SQL. Never copy `error.Message` of an unknown exception into the response.

### Finding the request in the log

Each request has a **trace id**. It appears in problem details as `traceId` and on each log line of the request, if the log is structured. Ask users for this id. With it you find the exact exception in seconds, and you have shown the user nothing internal.

### Exercise

A payment service throws `PaymentTimeoutException`. The client should get 503 and a hint to try again after 30 seconds. What do you write, and where?

### Solution

A second `IExceptionHandler`. It checks for the type, sets the header `Retry-After` to `30`, sets the status 503 and writes problem details with the title "Payment is not available at the moment". No handler or service needs a `try` for it. If retries with a wait should happen first, they belong in the client for the payment service.

### Key points

- Use problem details for every error, with a stable `type` for programs.
- `UseExceptionHandler` logs unhandled exceptions and answers 500 without details.
- `IExceptionHandler` translates known exceptions in one place.
- Catch only what you can handle, and never send the text of an unknown exception.

### Questions

Question: How do you return errors in one format from the whole API?
Answer: Call AddProblemDetails and UseExceptionHandler, and add UseStatusCodePages for empty answers. Validation errors use the same format. Own exceptions are translated by IExceptionHandler classes.

Question: When do you return a result object, and when do you throw?
Answer: Return a result for outcomes that belong to normal business, such as a bike that is taken. Throw for situations that should not happen or that the caller cannot handle. Exceptions are slow, so they should be rare.

Question: A user reports an error 500. How do you find the cause without having shown it?
Answer: The response contains a trace id. I search the logs and traces for this id and find the exception and all lines of that request.

## Paging, API descriptions and versions
An API is a promise. Others write programs against it, and you cannot change those programs. Three things keep the promise: lists that stay small, a description that is always right, and changes that break nobody.

### Lists need limits

`GET /rentals` works with 50 rows in the test and falls over with two million. Every list needs a maximum.

**Offset paging** skips rows:

```csharp
group.MapGet("/", async (
    RentalDb db, CancellationToken stop, int page = 1, int size = 20) =>
{
    size = Math.Clamp(size, 1, 100);
    page = Math.Max(page, 1);
    var query = db.Rentals.AsNoTracking().OrderBy(r => r.Id);
    return new
    {
        total = await query.CountAsync(stop),
        items = await query.Skip((page - 1) * size).Take(size)
            .Select(r => new RentalRow(r.Id, r.Rider, r.StartedAt))
            .ToListAsync(stop),
    };
});
```

It is simple and can jump to page 7. It has two weaknesses. The database must walk over all skipped rows, so page 5,000 is slow. And if somebody adds a row while a user turns pages, one entry shows up twice or is missed.

**Keyset paging** remembers the last item, and the client asks for what comes after it:

```csharp
group.MapGet("/after", async (RentalDb db, CancellationToken stop, int after = 0) =>
{
    List<RentalRow> items = await db.Rentals.AsNoTracking()
        .Where(r => r.Id > after)
        .OrderBy(r => r.Id)
        .Select(r => new RentalRow(r.Id, r.Rider, r.StartedAt))
        .Take(50)
        .ToListAsync(stop);
    return new { items, next = items.Count == 50 ? items[^1].Id : (int?)null };
});
```

With an index, every page is equally fast. There is no jump to a page number, which nobody needs for endless scrolling or exports. If you sort by a column that is not unique, such as a date, add the id as a second column to both the order and the condition.

Without `OrderBy`, the database may return rows in any order, and pages overlap. Sorting by a name from the client needs a fixed list of allowed columns, never the raw text.

### The description of the API

**OpenAPI** is a standard format that describes endpoints, inputs and answers as JSON. Tools make documentation, clients and tests from it. The document comes out of your code:

```csharp
builder.Services.AddOpenApi();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
```

This needs the package `Microsoft.AspNetCore.OpenApi`, which the template `dotnet new webapi` includes. The document then stands at `/openapi/v1.json`. A page to try requests, such as Swagger UI, is a separate package that reads this document.

Its quality depends on your types. `TypedResults` and `Results<Ok<Bike>, NotFound>` appear by themselves. Add what the types cannot say:

```csharp
group.MapPost("/{id:int}/end", End)
    .WithName("EndRental")
    .WithSummary("Ends a rental and returns the price")
    .ProducesProblem(StatusCodes.Status409Conflict);
```

A generated client uses the name of the endpoint for its method, so names are worth some thought. In the CI build, compare the document with the last released one. Then a change that breaks clients is noticed in the review.

### Changing without breaking

These changes are safe: a new endpoint, a new optional input, a new field in the answer. These are not: removing or renaming a field, a new required input, another type, another meaning, a stricter rule.

Clients must ignore fields that they do not know. Tell them so in the documentation.

If you must break something, run two **versions** side by side:

| Way | Example | Notes |
|---|---|---|
| In the path | `/v2/rentals` | easy to see, to cache and to test |
| In a header | `X-Api-Version: 2` | clean addresses, harder to try out |
| In the query | `?api-version=2` | simple, easily forgotten |

With route groups, `app.MapGroup("/v2")` is enough for a small API. A versioning package helps with many. Do not copy the whole application for a version. Keep one set of services, and let the endpoints of version 1 translate to the old shape. Announce the end of the old version, and measure who still calls it.

### Exercise

The field `price` holds a number. Now several currencies are needed, so it should become an object with an amount and a currency. Mobile apps in the field cannot be updated at once. What do you do?

### Solution

Keep `price` as it is and add a new field, for example `cost` with `amount` and `currency`. Old apps ignore it, and new ones use it. Mark `price` as deprecated in the description. For a rental in another currency the old field cannot be right, so decide what old apps see, for example a converted amount. When the measurements show that nobody uses the old field, remove it with the next version.

### Key points

- Give every list a maximum size and a fixed order.
- Offset paging can jump but gets slow and shifts, and keyset paging is fast and stable.
- The OpenAPI document comes from the code, so typed results make it better.
- Adding is safe. Removing, renaming and stricter rules need a new version.

### Questions

Question: Why does offset paging become slow, and what is the alternative?
Answer: The database reads and throws away all skipped rows. Keyset paging uses a condition on the last seen key, which an index answers directly, so each page costs the same. It cannot jump to a page number.

Question: Which changes to a JSON response are safe?
Answer: Adding a field is safe if clients ignore unknown fields. Removing or renaming a field, changing its type or its meaning breaks clients, so those need a new version or a parallel field.

Question: What is OpenAPI good for?
Answer: It describes the API in a standard format that is produced from the code. People read it as documentation, tools generate clients, and the build can compare it with the previous version to find breaking changes.

## Reading data with EF Core
Entity Framework Core, or **EF Core**, maps C# classes to tables and turns LINQ into SQL. It is very easy to use and very easy to use slowly. This lesson sets it up in a web app and shows how to write queries that stay fast.

### Setup

```bash
dotnet add package Npgsql.EntityFrameworkCore.PostgreSQL
dotnet add package Microsoft.EntityFrameworkCore.Design
dotnet tool install --global dotnet-ef
```

```csharp
public class Bike
{
    public int Id { get; set; }
    public required string Model { get; set; }
    public decimal DayPrice { get; set; }
    public List<Rental> Rentals { get; } = [];
}

public class Rental
{
    public int Id { get; set; }
    public int BikeId { get; set; }
    public Bike Bike { get; set; } = null!;
    public required string Rider { get; set; }
    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset? EndedAt { get; set; }
}

public class RentalDb(DbContextOptions<RentalDb> options) : DbContext(options)
{
    public DbSet<Bike> Bikes => Set<Bike>();
    public DbSet<Rental> Rentals => Set<Rental>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Bike>().Property(b => b.Model).HasMaxLength(60);
        model.Entity<Bike>().Property(b => b.DayPrice).HasPrecision(8, 2);
        model.Entity<Rental>().HasIndex(r => new { r.BikeId, r.EndedAt });
    }
}

builder.Services.AddDbContext<RentalDb>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Main")));
```

Each database has its own **provider** package, here the one for PostgreSQL. SQL Server, MySQL and SQLite work the same way with another `Use...` call. Some types behave differently, so develop with the database that you use in production.

`AddDbContext` registers the context as **scoped**. Everything in one request shares it, and it is disposed at the end. `Id` becomes the key, and `BikeId` with `Bike` becomes a foreign key, both because of their names.

One context allows one operation at a time. `Task.WhenAll` with two queries on the same context throws `A second operation was started on this context instance`. Await them one after the other. Where you need several contexts at once, register `AddDbContextFactory` and create one for each task.

### The schema follows by migrations

`dotnet ef migrations add Start` compares your classes with the last state and writes a C# file with the difference. `dotnet ef database update` applies it on your computer. Read each file before you commit it: a renamed property can come out as "drop and add", which deletes the data. For production, create a script or a **bundle** and let the deployment run it once. If every copy of the app calls `Database.Migrate()` at its start, several may try at the same moment.

### A query runs when you ask for results

LINQ methods such as `Where` and `Select` only build a description. SQL is sent by `ToListAsync`, `SingleAsync`, `FirstOrDefaultAsync`, `CountAsync`, `AnyAsync` or a loop. The type until then is `IQueryable<T>`. Everything after the sending works in memory.

```csharp
// loads the whole table, then filters in memory
var slow = (await db.Rentals.ToListAsync(stop)).Where(r => r.EndedAt == null);

// the database filters, and three columns travel
List<OpenRental> open = await db.Rentals
    .Where(r => r.EndedAt == null)
    .OrderBy(r => r.Id)
    .Select(r => new OpenRental(r.Id, r.Rider, r.Bike.Model))
    .ToListAsync(stop);
```

A method that returns `IEnumerable<T>` hides this trap: a `Where` added to it runs in memory. If EF Core cannot translate an expression in a `Where`, for example your own C# method, it throws and tells you.

### Projections, tracking and Include

A `Select` into a record is called a **projection**. It reads only what it needs, joins by itself through `r.Bike.Model`, and needs no tracking. Use it for everything that is only shown.

If you load entities, the context keeps a reference and a copy of the original values, in order to find changes later. For reading only, `AsNoTracking()` saves that work.

Related objects are not loaded unless you ask:

```csharp
Bike? bike = await db.Bikes
    .Include(b => b.Rentals.Where(r => r.EndedAt == null))
    .SingleOrDefaultAsync(b => b.Id == id, stop);
```

Without `Include`, the list is empty, and that looks like "no rentals". Several collections in one query multiply the rows: 100 rentals and 50 photos give 5,000 rows for one bike. `AsSplitQuery()` sends a separate statement for each collection.

### The N+1 problem

A query inside a loop sends one statement for the list and one for each element. **Lazy loading**, an optional feature that loads a relation when you touch it, does this invisibly. Leave it off in web apps. To see what is sent, set the log level of `Microsoft.EntityFrameworkCore.Database.Command` to `Information` in Development, and count the statements of one request.

### Exercise

Write one query for the five bikes with the most rentals: model and number, highest first.

### Solution

```csharp
var top = await db.Bikes
    .Select(b => new { b.Model, Count = b.Rentals.Count })
    .OrderByDescending(b => b.Count)
    .ThenBy(b => b.Model)
    .Take(5)
    .ToListAsync(stop);
```

`b.Rentals.Count` becomes a subquery in SQL. No rental is loaded. `ThenBy` gives bikes with equal numbers a fixed order.

### Key points

- The context is scoped, one unit of work, and allows one operation at a time.
- SQL is sent at `ToListAsync` and similar calls. Filter and choose columns before that.
- Projections are the best form for reading, and `AsNoTracking` is second.
- A query in a loop is an N+1 problem, so look at the SQL log.

### Questions

Question: What is the difference between IQueryable and IEnumerable here?
Answer: IQueryable describes a query that the provider translates to SQL, so further conditions run in the database. With IEnumerable, further operators run in memory on rows that were already loaded.

Question: You load a bike, and its Rentals list is empty although rentals exist. Why?
Answer: Relations are not loaded by default. Use Include, or project the needed values with Select. The empty list only means that nobody asked for the data.

Question: Why does EF Core complain about a second operation on the same context?
Answer: Two calls ran at once, often through Task.WhenAll or a missing await. A context is not made for that. Await the calls in order or use a separate context for each.

Question: How do you find an N+1 problem?
Answer: Log the SQL commands or look at a trace of one request. Many equal statements that differ only in the id show it. Replace them by a projection or an Include.

## Saving data safely
Reading wrong data is annoying. Writing wrong data costs money. Three things go wrong most often: a change is saved by half, two users overwrite each other, or one request is carried out twice.

### Change tracking and one transaction

```csharp
Rental rental = await db.Rentals
    .Include(r => r.Bike)
    .SingleAsync(r => r.Id == id, stop);

rental.EndedAt = clock.Now;
db.Invoices.Add(new Invoice { RentalId = id, Total = Price(rental) });
await db.SaveChangesAsync(stop);
```

The context knows that `EndedAt` changed and that an invoice is new. `SaveChangesAsync` sends an `UPDATE` and an `INSERT` in one transaction, so both happen or neither. You do not call an update method for a loaded object.

So call `SaveChangesAsync` once, at the end of the unit of work. A call after each step makes several transactions, and a failure in the middle leaves half of the work.

Sometimes you need several calls, for example with `ExecuteUpdateAsync`, which goes to the database at once. Then open a transaction yourself:

```csharp
await using var tx = await db.Database.BeginTransactionAsync(stop);
await db.Rentals.Where(r => r.EndedAt < limit)
    .ExecuteUpdateAsync(set => set.SetProperty(r => r.Rider, "removed"), stop);
db.AuditEntries.Add(new AuditEntry("Old riders removed"));
await db.SaveChangesAsync(stop);
await tx.CommitAsync(stop);
```

Without `CommitAsync`, disposing the transaction rolls everything back. Do not call other services by HTTP while a transaction is open. The locks stay until the other side answers.

If you switch on automatic retries for lost connections (`EnableRetryOnFailure`), a transaction of your own must run inside `db.Database.CreateExecutionStrategy().ExecuteAsync(...)`, so that the whole block can be repeated.

### Two users, one row

Ana and Ben both open bike 7. Ana saves a new price, and a minute later Ben saves a new model with his old copy. Without care, the later write can undo the earlier one. This is a **lost update**.

**Optimistic concurrency** adds a version to each row. SQL Server has a row version type for it, and with other databases you raise a number or use what the provider offers.

```csharp
public class Bike
{
    public int Id { get; set; }
    public required string Model { get; set; }
    [ConcurrencyCheck]
    public int Version { get; set; }
}

bike.Version++;
try
{
    await db.SaveChangesAsync(stop);
}
catch (DbUpdateConcurrencyException)
{
    return Results.Conflict(new { message = "Somebody changed this bike" });
}
```

EF Core puts the old value into the condition: `UPDATE ... WHERE "Id" = 7 AND "Version" = 3`. If another request was faster, no row matches, and the exception follows. In an API, send the version to the client and take it back with the change. Otherwise you compare only within your own short request and miss the minute in which Ben was typing.

### Let the database be the judge

"Is the bike free?" followed by "then rent it" has a gap between the two steps. Two requests can both see a free bike. Close the gap in the database, where one of them must lose:

```csharp
model.Entity<Rental>()
    .HasIndex(r => r.BikeId)
    .IsUnique()
    .HasFilter("\"EndedAt\" IS NULL");
```

This unique index allows only one open rental for each bike. The second insert fails with a `DbUpdateException`. Catch it, check that this index was the reason, and answer 409. The other way is one conditional statement: `ExecuteUpdateAsync` with the condition "is free" returns the number of changed rows, and 0 means that you were too late.

### The same request twice

A phone sends "pay", the connection breaks, and the app sends it again. If the first one had arrived, the customer pays twice. For actions that must not repeat, let the client send a unique **idempotency key** in a header. Store the key with a unique index in the same transaction as the work. When the key is already there, return the stored answer and do nothing.

### Exercise

A handler loads a voucher, checks `voucher.Used == false`, sets it to true, creates an order and saves. A load test shows vouchers that were used twice. Correct it with one statement.

### Solution

```csharp
int changed = await db.Vouchers
    .Where(v => v.Code == code && !v.Used)
    .ExecuteUpdateAsync(set => set.SetProperty(v => v.Used, true), stop);
if (changed == 0)
{
    return Results.Conflict(new { message = "This voucher is not valid" });
}
```

Condition and change are one statement, so only one request can change the row. The order must be created in the same transaction, or a failure afterward burns the voucher.

### Key points

- One `SaveChangesAsync` is one transaction, so call it once per unit of work.
- A concurrency token turns a silent overwrite into an exception that you can answer with 409.
- Checking first and writing later has a gap. Unique indexes and conditional updates close it.
- An idempotency key makes a repeated request harmless.

### Questions

Question: What does SaveChangesAsync guarantee?
Answer: All changes that the context has collected go to the database in one transaction. Either all succeed or none. That holds for one call, so several calls need an explicit transaction.

Question: How does optimistic concurrency work in EF Core?
Answer: A column is marked as a concurrency token. The update includes the old value in its condition, and if no row matches, somebody else was faster and EF Core throws DbUpdateConcurrencyException. No lock is held while the user thinks.

Question: Two requests rent the last bike at the same time, although the code checks first. How do you prevent it?
Answer: The check and the write must be decided in one place. A filtered unique index on open rentals lets the second insert fail, or one conditional update reports zero changed rows. The code turns this into a 409.

Question: Why should a payment endpoint accept an idempotency key?
Answer: Networks fail after the work was done, and clients then repeat the call. With a stored key the server recognizes the repeat and returns the first result, so nobody pays twice.
