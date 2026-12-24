---
title: The basics
level: basic
---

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

### Key points

- Before Build you register services and read configuration.

### Questions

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

### Key points

- Authentication reads the token or cookie and finds out who the user is.

### Questions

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

### Key points

- Scoped fits, because each request gets its own context and disposes it at the end.

### Questions

Question: Which lifetime fits a database context, and why not a singleton?
Answer: Scoped fits, because each request gets its own context and disposes it at the end. A context is not safe for use by several threads, so sharing one between all requests leads to errors and mixed data.
