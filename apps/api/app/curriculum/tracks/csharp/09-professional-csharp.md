---
title: Projects, services, tests and databases
level: advanced
---

## Projects, packages and code quality
A real system has several projects: the application, some libraries, the tests. The tools of .NET describe all of it in small text files. If you understand these files, build problems lose their terror.

### The project file

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Serilog" Version="4.2.0" />
    <ProjectReference Include="../Shop.Core/Shop.Core.csproj" />
  </ItemGroup>
</Project>
```

- All `.cs` files below the folder belong to the project. You do not list them.
- `TargetFramework` says which .NET you build for. A library can name several with `<TargetFrameworks>net8.0;net10.0</TargetFrameworks>`.
- A `PackageReference` is a library from a package feed, and a `ProjectReference` a project beside yours.
- `ImplicitUsings` brings in the most used namespaces everywhere.

A **solution** groups projects, so that editors and commands handle them together:

```bash
dotnet new sln -n Shop
dotnet new classlib -o src/Shop.Core
dotnet new console -o src/Shop.App
dotnet new xunit -o tests/Shop.Core.Tests
dotnet sln add src/Shop.Core src/Shop.App tests/Shop.Core.Tests
dotnet add src/Shop.App reference src/Shop.Core
dotnet build
```

References must not form a circle. A good direction: the application knows the core, and the core knows nobody. Rules and calculations live in the core, and files, databases and the web outside.

### Packages

**NuGet** is the package system. Versions follow a pattern, `4.2.0`: the first number changes when something breaks, the second for new features, the third for corrections. If you ask for 4.2.0, NuGet takes this version or the lowest that satisfies all other wishes.

A package brings others with it, the **transitive** ones. Two commands show problems:

```bash
dotnet list package --outdated
dotnet list package --vulnerable --include-transitive
```

`dotnet restore` also checks known security holes and warns. Before you add a package, look at who maintains it, its last release and its licence. Every dependency is code that runs with all rights of your program.

For many projects, write shared settings into `Directory.Build.props` in the top folder. With **central package management**, all versions stand in one file, `Directory.Packages.props`, and the projects name only the packages.

### Letting tools find mistakes

**Analyzers** run during the build and find suspicious code: a missing `await`, a query that may allow SQL injection, an object that is not disposed. Many come with the SDK. `<AnalysisLevel>latest-recommended</AnalysisLevel>` switches on a larger set.

The file `.editorconfig` holds the style and the weight of each rule:

```text
[*.cs]
indent_style = space
csharp_style_namespace_declarations = file_scoped:warning
dotnet_diagnostic.CA2016.severity = error
```

`dotnet format` brings all files into this style, and `dotnet format --verify-no-changes` in the pipeline refuses others. Then nobody needs to discuss spaces in a review.

### Names

| Thing | Style | Example |
|---|---|---|
| class, method, property, constant | PascalCase | `OrderService`, `MaxItems` |
| local variable, parameter | camelCase | `orderId` |
| private field | camelCase, often with `_` | `_orders` |
| interface | with `I` | `IOrderStore` |
| async method | ending `Async` | `SaveAsync` |

One type per file, and the file has its name. `namespace Shop.Core;` with a semicolon at the top is the **file-scoped** form, which saves one level of indentation.

### Building in a pipeline

Restore, build, test and publish, each once, and always with `-c Release`. Build the result one time and carry the same files to every environment. The version of the SDK can be fixed in a `global.json`, so that all machines use the same.

> A build that prints 300 warnings hides the one that matters. Bring the number to zero once, then switch on `TreatWarningsAsErrors`.

### Exercise

A solution has `Shop.App` (console), `Shop.Core` (rules) and `Shop.Data` (database). Today `Shop.Core` references `Shop.Data`, because the rules load orders. Why is that bad, and how do you turn it around?

### Solution

The rules depend on the database: you cannot test them without it, and a change of the database touches the core. Turn it around with an interface. `Shop.Core` declares `IOrderStore` with the methods that the rules need. `Shop.Data` references `Shop.Core` and implements the interface. `Shop.App` references both and puts them together. The core now knows nobody, and tests pass a store in memory. This is the **dependency inversion principle**.

### Key points

- The project file names the target, the packages and the rules. Source files are found by themselves.
- References go in one direction, towards the core.
- Check packages for security holes and keep few of them.
- Let analyzers and `dotnet format` do the small talk of reviews.

### Questions

Question: What is the difference between a PackageReference and a ProjectReference?
Answer: A PackageReference takes a compiled library in a certain version from a NuGet feed. A ProjectReference uses another project of the same source tree and builds it along. Use the project form while both change together.

Question: What is a transitive dependency, and why does it matter?
Answer: A package that comes in because another package needs it. It can bring security holes or version conflicts although you never named it. The commands with --include-transitive show them, and you can set a newer version directly.

Question: Why treat warnings as errors?
Answer: Warnings point at real problems such as possible null references or a forgotten await. If they are allowed, they pile up and nobody reads them. As errors, they must be solved or silenced on purpose with a reason.

Question: How do you share settings between twenty projects?
Answer: With a Directory.Build.props file in a common parent folder, which every project below reads automatically. Package versions go into Directory.Packages.props with central package management. The project files then contain only what is special.

## Dependency injection, configuration and logging
Larger programs share the same needs: create objects in the right order, read settings, write logs, start and stop cleanly. The **generic host** of .NET bundles this for console programs, workers and web applications.

```csharp
HostApplicationBuilder builder = Host.CreateApplicationBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IOrderStore, FileOrderStore>();
builder.Services.AddTransient<OrderService>();
builder.Services.AddHostedService<CleanupWorker>();

using IHost host = builder.Build();
await host.RunAsync();
```

`Services` is a list of recipes. `AddSingleton<IOrderStore, FileOrderStore>()` says: whoever asks for `IOrderStore` gets a `FileOrderStore`. The container reads the constructor of each class and passes what it needs. `OrderService` simply writes what it wants:

```csharp
class OrderService(IOrderStore store, TimeProvider time, ILogger<OrderService> log)
{
    public async Task PlaceAsync(Order order, CancellationToken token)
    {
        await store.AddAsync(order with { At = time.GetUtcNow() }, token);
        log.LogInformation("Order {OrderId} placed", order.Id);
    }
}
```

### Lifetimes

| Lifetime | One object per | Use |
|---|---|---|
| Singleton | program | caches, clients, stateless services |
| Scoped | scope, in a web application one request | database context, unit of work |
| Transient | each time somebody asks | light helpers |

The dangerous mix is a singleton that takes a scoped object in its constructor. It keeps the object for ever: the database context of the first request then serves all others, from several threads. This is a **captive dependency**. In development the host checks for it and throws.

A singleton that needs something scoped, such as a background worker, makes a scope for each piece of work:

```csharp
class CleanupWorker(IServiceScopeFactory scopes, ILogger<CleanupWorker> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(10));
        while (await timer.WaitForNextTickAsync(stop))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var orders = scope.ServiceProvider
                    .GetRequiredService<OrderCleaner>();
                await orders.RemoveExpiredAsync(stop);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                log.LogError(e, "Cleanup failed");
            }
        }
    }
}
```

The `try` inside the loop is important. An exception that leaves `ExecuteAsync` stops the whole host by default.

The container disposes what it has created: scoped objects at the end of the scope, singletons at the end of the program.

You can register several classes for one interface. A constructor that asks for `IEnumerable<IDiscountRule>` receives all of them, and one that asks for `IDiscountRule` gets the last. With **keyed services**, `AddKeyedSingleton<IStore, FileStore>("archive")`, a parameter picks one by name: `[FromKeyedServices("archive")] IStore store`. `TryAddSingleton` registers only if nobody has done so before, which is useful in libraries.

### What the container does, by hand

The idea needs no library. This is a tiny one:

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

var services = new TinyContainer();
services.Add<IClock, FixedClock>();
services.Add<Greeter, Greeter>();
Console.WriteLine(services.Get<Greeter>().Greet("Mina"));

interface IClock { int Hour { get; } }
class FixedClock : IClock { public int Hour => 9; }
class Greeter(IClock clock)
{
    public string Greet(string name) =>
        (clock.Hour < 12 ? "Good morning, " : "Hello, ") + name;
}

class TinyContainer
{
    private readonly Dictionary<Type, Type> recipes = new();
    private readonly Dictionary<Type, object> made = new();

    public void Add<TService, TClass>() where TClass : TService =>
        recipes[typeof(TService)] = typeof(TClass);

    public T Get<T>() => (T)Get(typeof(T));

    private object Get(Type service)
    {
        if (!made.TryGetValue(service, out object? instance))
        {
            var constructor = recipes[service].GetConstructors().Single();
            object[] needs = constructor.GetParameters()
                .Select(p => Get(p.ParameterType)).ToArray();
            instance = constructor.Invoke(needs);
            made[service] = instance;
        }
        return instance;
    }
}
```

Output:
```text
Good morning, Mina
```

### Configuration

The host reads settings from several places, and later ones win: `appsettings.json`, `appsettings.Production.json` for the environment, environment variables, command line. A nested key `Mail:Port` is written `Mail__Port` as an environment variable. Bind a group to a class and check it at the start:

```csharp
builder.Services.AddOptions<MailSettings>()
    .BindConfiguration("Mail")
    .ValidateDataAnnotations()
    .ValidateOnStart();

class MailSettings
{
    [Required] public string Host { get; init; } = "";
    [Range(1, 65535)] public int Port { get; init; } = 587;
}
```

A class receives `IOptions<MailSettings>` and reads `.Value`. `IOptionsSnapshot` is read again for each scope, and `IOptionsMonitor` tells about changes. Passwords do not belong in `appsettings.json`. Use environment variables or a secret store, and `dotnet user-secrets` on your own machine.

### Logging

Write `log.LogInformation("Order {OrderId} placed", id)` and not `$"Order {id} placed"`. With the template, the value is stored as a field that you can search, and nothing is formatted when the level is off. Levels go from `Trace` to `Critical` and are set for each namespace in the configuration.

> Do not inject `IServiceProvider` and ask it for services in your classes. The constructor should show what a class needs. The exceptions are factories and workers, as above.

### Exercise

`ReportCache` is a singleton with a constructor parameter `ShopDbContext`, which is scoped. In production, reports show strange errors about parallel use. Explain, and give a correct constructor.

### Solution

The cache keeps the first context for ever. A context is made for one unit of work and one thread, but now all requests use it at the same time. Also its tracked data gets old. Take a factory: `ReportCache(IDbContextFactory<ShopDbContext> factory)`, registered with `AddDbContextFactory`. Each time the cache must load, it writes `await using var db = await factory.CreateDbContextAsync(token);`. An `IServiceScopeFactory` works as well.

### Key points

- The container builds objects from their constructors. You register recipes with a lifetime.
- A singleton must not hold a scoped object. Workers create a scope for each piece of work.
- Settings come from files, environment and command line, and are checked at the start.
- Log with templates and named fields, never with ready-made strings.

### Questions

Question: Explain singleton, scoped and transient.
Answer: A singleton is created once for the program. A scoped service is created once for each scope, which is one request in a web application. A transient service is created every time it is requested. Stateless services can be singletons, and a database context is scoped.

Question: What is a captive dependency?
Answer: A service with a long lifetime that holds one with a shorter lifetime, such as a singleton with a scoped database context. The short-lived object is never renewed and is used by many threads. The cure is a factory or a new scope for each use.

Question: Why log with message templates and not with string interpolation?
Answer: The template keeps the names and values as separate fields, so a log system can search for OrderId = 7. All lines with the same template can be grouped. And if the level is disabled, no string is built.

Question: How does a background worker use a scoped service?
Answer: The worker is a singleton, so it takes an IServiceScopeFactory, creates a scope for each round, gets the service from the scope and disposes it afterwards. That way each round has a fresh database context.

## Testing with xUnit
A test is a small program that checks another one. Good tests let you change code without fear, and they describe what the code should do. The most used library in .NET is **xUnit**. NUnit and MSTest have the same ideas with other names.

```csharp
public class PriceCalculatorTests
{
    private readonly PriceCalculator calculator = new();

    [Fact]
    public void Large_orders_get_five_percent()
    {
        decimal total = calculator.Total(price: 50m, pieces: 4);

        Assert.Equal(190m, total);
    }

    [Theory]
    [InlineData(1, 50)]
    [InlineData(2, 95)]
    [InlineData(0, 0)]
    public void Total_depends_on_pieces(int pieces, decimal expected)
    {
        Assert.Equal(expected, calculator.Total(50m, pieces));
    }

    [Fact]
    public void Negative_pieces_are_refused()
    {
        var error = Assert.Throws<ArgumentOutOfRangeException>(
            () => calculator.Total(50m, -1));
        Assert.Equal("pieces", error.ParamName);
    }
}
```

`[Fact]` is a test without parameters. `[Theory]` runs once for each line of data. Run all with `dotnet test`, and some with `dotnet test --filter "Name~pieces"`.

xUnit makes a **new object of the class for each test**. So a field such as `calculator` is fresh every time. The constructor is the place for preparation, and `Dispose` for cleaning. For something expensive that several tests share, such as a database, use a fixture: `IClassFixture<DatabaseFixture>`.

A good test has three parts, separated by an empty line: prepare, act, check. It tests one behavior, and its name says the rule. If it fails, the name should be enough to know what is broken.

### Asynchronous code and time

A test can be `async Task`. For errors use `await Assert.ThrowsAsync<...>(() => service.PayAsync(...))`. Without the `await`, the test passes always. Never write `async void` tests.

Code that uses `DateTime.Now` cannot be tested on demand. Take a `TimeProvider` in the constructor. The package `Microsoft.Extensions.TimeProvider.Testing` has a fake whose time you move by hand:

```csharp
[Fact]
public void Token_ends_after_ten_minutes()
{
    var time = new FakeTimeProvider(
        new DateTimeOffset(2026, 5, 10, 9, 0, 0, TimeSpan.Zero));
    var token = new Token(time);

    time.Advance(TimeSpan.FromMinutes(10));

    Assert.True(token.IsExpired);
}
```

### Replacing what is outside

Your class needs a store and a mail sender. In a test you do not want a disk and a mail server.

- A **fake** is a small working version, such as a store with a list inside. It is often the best choice, and many tests can share it.
- A **mock** is made by a library such as NSubstitute or Moq. You say what it returns and can check how it was used.

```csharp
[Fact]
public async Task No_mail_when_saving_fails()
{
    var store = Substitute.For<IOrderStore>();
    var mail = Substitute.For<IMailSender>();
    store.AddAsync(default!, default).ThrowsAsyncForAnyArgs(new IOException());
    var service = new OrderService(store, mail);

    await Assert.ThrowsAsync<IOException>(() => service.PlaceAsync(new Order(7)));

    await mail.DidNotReceiveWithAnyArgs().SendAsync(default!, default!);
}
```

Check calls only for effects that matter, such as "a mail was sent". A test that checks each inner call breaks with every improvement of the code.

### Tests of the whole application

For ASP.NET Core, `WebApplicationFactory<Program>` starts the application in memory and gives you an `HttpClient`. You can replace services and send real requests, including JSON and access rules. For the database use the real product in a container, with the library Testcontainers. The provider in memory of EF Core does not behave like a real database, so do not rely on it.

### How many of which kind?

Many fast tests for rules, fewer for the cooperation with the database and the web layer, and a handful through the whole system. **Coverage**, `dotnet test --collect:"XPlat Code Coverage"`, shows lines that no test touches. It does not show whether the tests check anything. Use it to find holes and not as a goal.

When you repair a bug, write the test that fails first. Then you know that the test finds it, and it will never come back unnoticed.

> xUnit runs test classes in parallel. Tests that share a file, a port or a static variable then disturb each other, and only sometimes. Give each test its own data, or put the classes into one `[Collection]`.

### Exercise

Name the test cases for `bool IsStrong(string password)`: at least 12 characters, with at least one digit and one letter. Then write it, with a small table of cases in a normal program.

### Solution

```csharp
using System;
using System.Linq;

(string Input, bool Expected)[] cases =
{
    ("abcdefghijk1", true),
    ("abcdefghij1", false),
    ("abcdefghijkl", false),
    ("123456789012", false),
    ("", false)
};
foreach (var (input, expected) in cases)
{
    bool ok = IsStrong(input) == expected;
    Console.WriteLine($"{(ok ? "pass" : "FAIL")} '{input}'");
}

static bool IsStrong(string password) =>
    password.Length >= 12
    && password.Any(char.IsDigit)
    && password.Any(char.IsLetter);
```

Output:
```text
pass 'abcdefghijk1'
pass 'abcdefghij1'
pass 'abcdefghijkl'
pass '123456789012'
pass ''
```

The cases stand at the edges: exactly 12, one less, one rule broken each time, and the empty text. In xUnit this table would be a `[Theory]` with five `[InlineData]` lines.

### Key points

- `[Fact]` for one case, `[Theory]` for a table of cases, and a new object for each test.
- Prepare, act, check. One behavior for each test, and a name that says it.
- Inject time and everything outside. Prefer simple fakes.
- Await assertions about async code.
- Coverage finds untested lines, not good tests.

### Questions

Question: What is the difference between Fact and Theory in xUnit?
Answer: A Fact is a single test without parameters. A Theory has parameters and runs once for each data row, given with InlineData or MemberData. Each row appears as its own result, so you see which case failed.

Question: How do you test code that depends on the current time?
Answer: The class takes a TimeProvider and calls GetUtcNow on it. In production it is TimeProvider.System, in the test a FakeTimeProvider that can be set and moved. The test then covers exact moments, such as the end of a period, without waiting.

Question: When is a fake better than a mock?
Answer: When several tests need the same behavior or when state matters, such as add and then find. A fake with a list is easy to read and does not depend on which calls the code makes. Mocks fit errors that are hard to cause and checks that something was sent.

Question: What do 90 percent coverage tell you?
Answer: That 90 percent of the lines ran during the tests. It says nothing about whether results were checked or whether important cases are missing. The uncovered part is the useful information, because there surely is no test.

## Databases with EF Core
**Entity Framework Core** maps classes to tables. You work with objects and LINQ, and it writes the SQL. It is the usual way to a relational database in .NET.

```csharp
public class Customer
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public List<Order> Orders { get; } = new();
}

public class Order
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public decimal Total { get; set; }
    public bool Paid { get; set; }
}

public class ShopContext(DbContextOptions<ShopContext> options)
    : DbContext(options)
{
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Order> Orders => Set<Order>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Order>().Property(o => o.Total).HasPrecision(12, 2);
        model.Entity<Order>().HasIndex(o => new { o.CustomerId, o.Paid });
        model.Entity<Customer>().Property(c => c.Name).HasMaxLength(200);
    }
}
```

Much is found by names: `Id` is the key, and `CustomerId` with `Customer` is a relation. The rest is configured in `OnModelCreating`. A `DbContext` is one unit of work. Make it, use it for one task, throw it away. It is not safe for several threads, and in web applications it is registered as scoped.

### Changing data

```csharp
Order order = await db.Orders.SingleAsync(o => o.Id == 7, token);
order.Paid = true;
db.Orders.Add(new Order { CustomerId = 3, Total = 19.90m });
await db.SaveChangesAsync(token);
```

The context remembers every object that it loaded, with the original values. This is **change tracking**. `SaveChangesAsync` compares, writes an `UPDATE` and an `INSERT` and puts them in one transaction. Either both happen or none. You never call "update" for a loaded object.

### Reading data

```csharp
List<OrderRow> rows = await db.Orders
    .Where(o => !o.Paid && o.Total > 100)
    .OrderBy(o => o.Id)
    .Select(o => new OrderRow(o.Id, o.Customer.Name, o.Total))
    .Take(50)
    .ToListAsync(token);
```

This becomes one SQL statement with a join and only three columns. A `Select` into a record is the best form for everything that is only shown. If you load whole entities just for reading, add `AsNoTracking()`, which saves memory and time.

Related objects are not loaded by themselves. Say what you need: `db.Customers.Include(c => c.Orders)`. Without `Include`, the list is empty, which looks like "no orders". Several collections with `Include` multiply the rows of the result. `AsSplitQuery()` then makes several statements.

A query in a loop is the **N+1 problem**: one query for 100 customers and 100 more for their orders. Look at the log of SQL statements and replace the loop by one query.

### Changing many rows

```csharp
int changed = await db.Orders
    .Where(o => !o.Paid && o.Total < 1)
    .ExecuteUpdateAsync(set => set.SetProperty(o => o.Paid, true), token);
```

`ExecuteUpdateAsync` and `ExecuteDeleteAsync` send one statement and load nothing. They run at once and go past change tracking, so objects that are already loaded keep their old values.

### When two people change the same row

Both load order 7, and both save. The second overwrites the first, and nobody notices. Mark a column as a **concurrency token**, for example a row version. EF Core then adds it to the condition of the `UPDATE`. If no row is changed, it throws a `DbUpdateConcurrencyException`. Load the row again, and decide: try again, or show the user the difference.

### The schema

**Migrations** keep the tables in step with the classes:

```bash
dotnet ef migrations add AddPaidToOrder
dotnet ef migrations script --idempotent -o update.sql
dotnet ef database update
```

The first writes a C# file with the change. Read it, since a renamed property may come out as "drop and add", which loses the data. For production, make a script from it and let it run in the deployment, not in every copy of the application at its start.

### SQL by hand

For special queries use `db.Orders.FromSql($"SELECT * FROM \"Orders\" WHERE \"Total\" > {min}")`. It looks like joined text, but the values become parameters, so it is safe. `FromSqlRaw` with a string that you have built yourself is not. For reports with much SQL, a light library such as Dapper beside EF Core is a good match.

> Do not put a "generic repository" around `DbSet` out of habit. `DbSet` is one already. An own class makes sense when it has meaningful methods, such as `FindOverdueAsync`.

### Exercise

This code takes 12 seconds for 5,000 customers. Name two problems and write one query.

```csharp
foreach (Customer c in await db.Customers.ToListAsync())
{
    decimal sum = db.Orders.Where(o => o.CustomerId == c.Id)
        .ToList().Sum(o => o.Total);
    report.Add($"{c.Name}: {sum}");
}
```

### Solution

It runs 5,001 queries, and each loads complete orders only to add one column. In addition, `ToList` blocks the thread.

```csharp
var rows = await db.Customers
    .AsNoTracking()
    .Select(c => new { c.Name, Sum = c.Orders.Sum(o => o.Total) })
    .ToListAsync(token);
```

The database adds, and one query returns 5,000 small rows. If the report is shown on a page, add `OrderBy`, `Skip` and `Take`.

### Key points

- A `DbContext` is one short unit of work and not made for several threads.
- Loaded objects are tracked, and `SaveChangesAsync` writes all changes in one transaction.
- Project into records for reading, and use `Include` or a projection for relations.
- Bulk changes with `ExecuteUpdateAsync` skip tracking.
- Read migrations before they run, and use a concurrency token against lost updates.

### Questions

Question: What does change tracking do in EF Core?
Answer: The context keeps a copy of the original values of each loaded entity. SaveChanges compares them with the current values and creates the needed inserts, updates and deletes in one transaction. For read-only queries, AsNoTracking saves this work.

Question: Why must a DbContext not be a singleton?
Answer: It is not thread-safe, it collects tracked objects without end, and its data gets old. It is meant for one unit of work, so it is registered as scoped. Singletons use a context factory.

Question: An order has customers in the database, but order.Customer is null. Why?
Answer: Related data is not loaded automatically. Use Include, a projection that reads the needed fields, or load it explicitly. It can also be filled by accident when the customer is already tracked, which hides the mistake in tests.

Question: How do you prevent lost updates with EF Core?
Answer: Configure a concurrency token, such as a row version column. The update then has the old version in its condition. If no row matches, EF Core throws DbUpdateConcurrencyException, and the application reloads and retries or asks the user.
