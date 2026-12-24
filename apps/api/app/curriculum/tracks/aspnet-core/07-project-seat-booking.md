---
title: Project, a seat booking service
level: advanced
---

## Project part 1: rules, model and a safe hold
You build a service that sells seats for shows. It is small, and it contains the hard parts of real services: many people want the same thing, time runs out, and clients repeat requests. Write it yourself along the text.

### Rules first

1. A signed-in customer chooses one to six seats of a show and **holds** them for ten minutes.
2. A seat belongs to at most one valid hold or one order. All chosen seats are held, or none.
3. The customer confirms the hold in time, and it becomes an order.
4. An expired hold frees its seats, also if no job runs.
5. A repeated confirmation gives the same order and no second one.

Rule 4 is the interesting one. A cleaning job is always a little late. So a seat counts as free if its hold has expired, whether or not anybody has cleaned up.

### The model

```csharp
public class Seat
{
    public int Id { get; set; }
    public int ShowId { get; set; }
    public required string Label { get; set; }
    public decimal Price { get; set; }
    public Guid? HoldId { get; set; }
    public DateTimeOffset? HeldUntil { get; set; }
    public int? OrderId { get; set; }
}

public class Order
{
    public int Id { get; set; }
    public Guid HoldId { get; set; }
    public required string CustomerId { get; set; }
    public decimal Total { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class Hold
{
    public Guid Id { get; set; }
    public int ShowId { get; set; }
    public required string CustomerId { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }
}
```

In `OnModelCreating`, three indexes guard the rules:

```csharp
model.Entity<Seat>().HasIndex(s => new { s.ShowId, s.Label }).IsUnique();
model.Entity<Seat>().HasIndex(s => s.HoldId);
model.Entity<Order>().HasIndex(o => o.HoldId).IsUnique();
```

The last one is rule 5 in the database: one order for each hold, whatever the code does.

### Holding seats

The naive version loads the seats, checks that all are free and writes. Between the check and the write, another request can do the same. So the condition goes into the update:

```csharp
public class HoldService(BookingDb db, TimeProvider time)
{
    public static readonly TimeSpan HoldTime = TimeSpan.FromMinutes(10);

    public async Task<Hold?> HoldAsync(
        int showId, string customerId, int[] seatIds, CancellationToken stop)
    {
        DateTimeOffset now = time.GetUtcNow();
        var hold = new Hold
        {
            Id = Guid.NewGuid(), ShowId = showId, CustomerId = customerId,
            ExpiresAt = now + HoldTime,
        };
        await using var tx = await db.Database.BeginTransactionAsync(stop);

        int changed = await db.Seats
            .Where(s => s.ShowId == showId && seatIds.Contains(s.Id))
            .Where(s => s.OrderId == null
                && (s.HeldUntil == null || s.HeldUntil < now))
            .ExecuteUpdateAsync(set => set
                .SetProperty(s => s.HoldId, hold.Id)
                .SetProperty(s => s.HeldUntil, hold.ExpiresAt), stop);

        if (changed != seatIds.Length)
        {
            return null;
        }
        db.Holds.Add(hold);
        await db.SaveChangesAsync(stop);
        await tx.CommitAsync(stop);
        return hold;
    }
}
```

Read the decision in the middle. The statement changes only free seats and reports how many. Three wanted and three changed: we have them. Two changed means that one was taken. The method returns, the transaction is disposed without a commit, and the two seats are free again. That is "all or none".

If two customers want the same seat, the database locks the row for the first one. The second waits, looks at the row again, finds it held and changes nothing. No lock is needed in C#, and it works with ten servers.

One danger remains. Request A updates seats 1 and 2 while B updates 2 and 1, and each waits for the other. The database notices this **deadlock** and ends one of them with an error. It is rare here, and a retry of the whole method is the right answer. Restrict the retry to this error, and limit it to a few attempts.

### The endpoint

```csharp
public record HoldRequest([Required, Length(1, 6)] int[] SeatIds);

group.MapPost("/shows/{showId:int}/holds", async (
    int showId, HoldRequest input, ClaimsPrincipal user,
    HoldService holds, CancellationToken stop) =>
{
    int[] seats = input.SeatIds.Distinct().ToArray();
    Hold? hold = await holds.HoldAsync(showId, user.CustomerId(), seats, stop);
    return hold is null
        ? Results.Problem("One of the seats is taken", statusCode: 409)
        : Results.Created($"/holds/{hold.Id}", new { hold.Id, hold.ExpiresAt });
});
```

`Distinct` is important. With the ids `[5, 5]` the update changes one row, the array has two, and the customer would hear that seat 5 is taken. `CustomerId()` is a small extension method that reads the id claim and throws if it is missing.

### Exercise

How do you show the plan of the hall with free and taken seats, for hundreds of people who load it again and again?

### Solution

A projection computes the state with the same rule as the update: `Taken = s.OrderId != null || s.HeldUntil >= now`. Cache the result for a few seconds with output caching. It is a hint for the eye and may be slightly old, because the truth is decided by `HoldAsync`. Keep the names of customers out of it. If live changes are wanted, SignalR can send the numbers of changed seats to a group for each show.

### Key points

- Write the rules down and give each one a guard, if possible in the database.
- One conditional update decides who gets a seat, and the count of changed rows tells the result.
- Expiry is part of the condition, so correctness does not depend on a job.
- Leaving the transaction without a commit undoes a partial success.

### Questions

Question: How do you prevent that two customers get the same seat?
Answer: The update has the condition that the seat is free. The database runs the two updates on a row one after the other, so the second finds the condition false and changes no row. The number of changed rows shows who won.

Question: Why is it not enough that a background job frees expired holds?
Answer: It runs only at intervals and may fail. Until then expired seats would look taken. If the expiry is part of every condition, the rule is right at any moment, and the job only cleans up.

Question: Why not use a lock statement in C#?
Answer: It works only within one process. With several servers each has its own lock. The database is the one place that all of them share.

## Project part 2: confirm, clean up, test and release
Holding is done. Now the hold becomes an order, exactly once. After that you add the job, the tests and the way to production.

### Confirming

```csharp
public enum ConfirmState { Done, NotFound, Expired }

public async Task<(ConfirmState State, int OrderId)> ConfirmAsync(
    Guid holdId, string customerId, CancellationToken stop)
{
    int existing = await db.Orders
        .Where(o => o.HoldId == holdId && o.CustomerId == customerId)
        .Select(o => o.Id).SingleOrDefaultAsync(stop);
    if (existing != 0) return (ConfirmState.Done, existing);

    DateTimeOffset now = time.GetUtcNow();
    Hold? hold = await db.Holds.AsNoTracking().SingleOrDefaultAsync(
        h => h.Id == holdId && h.CustomerId == customerId, stop);
    if (hold is null) return (ConfirmState.NotFound, 0);
    if (hold.ExpiresAt < now) return (ConfirmState.Expired, 0);

    await using var tx = await db.Database.BeginTransactionAsync(stop);
    decimal total = await db.Seats.Where(s => s.HoldId == holdId)
        .SumAsync(s => s.Price, stop);
    var order = new Order
    {
        HoldId = holdId, CustomerId = customerId,
        Total = total, CreatedAt = now,
    };
    db.Orders.Add(order);
    await db.SaveChangesAsync(stop);
    await db.Seats.Where(s => s.HoldId == holdId)
        .ExecuteUpdateAsync(set => set
            .SetProperty(s => s.OrderId, order.Id), stop);
    db.OutboxMessages.Add(OutboxMessage.For("order-confirmed", order.Id));
    await db.SaveChangesAsync(stop);
    await tx.CommitAsync(stop);
    return (ConfirmState.Done, order.Id);
}
```

Go through the decisions.

- The customer id is part of every condition. A stranger who guesses a hold id gets "not found".
- The first query answers a repeat. The hold id works as an **idempotency key**, because it is unique and the client already has it.
- If two confirmations arrive at the same moment, both pass that query. Then the unique index on `HoldId` lets the second insert fail. Catch `DbUpdateException` around the call, read the order again, and return it.
- The mail is not sent here. A row in the **outbox** is written in the same transaction, and a worker sends it later.

There is one more gap. The hold is checked at 9:59.9, and the seats are written after the ten minutes. In between, another customer could take them. So the last update must check too: compare the number of changed seats with the number that belongs to the hold, and roll back if it differs. A simpler cure: treat the hold as expired 30 seconds earlier in `ConfirmAsync` than in `HoldAsync`. Do both, since one is for the normal case and the other for the rare one.

And the payment? Do not call the payment service inside the transaction. Usually the customer pays first, the payment service reports success by a signed call to your API, and this call confirms the hold. If the hold has expired by then, you must refund. So extend the hold when the payment starts.

### Cleaning up

A `BackgroundService` runs each minute. In a new scope it deletes holds that expired more than a day ago, and it clears old marks:

```csharp
await db.Seats
    .Where(s => s.OrderId == null && s.HeldUntil < now)
    .ExecuteUpdateAsync(set => set
        .SetProperty(s => s.HoldId, (Guid?)null)
        .SetProperty(s => s.HeldUntil, (DateTimeOffset?)null), stop);
```

If it runs on three servers at once, nothing bad happens. The statement gives the same result however often it runs. Always look for such a form before you think about choosing one leader.

### Tests

The rules about time need a clock that you control. The package `Microsoft.Extensions.TimeProvider.Testing` has a `FakeTimeProvider`:

```csharp
[Fact]
public async Task Expired_seats_can_be_held_by_somebody_else()
{
    Hold? first = await Holds().HoldAsync(1, "ana", [5, 6], default);
    Hold? tooEarly = await Holds().HoldAsync(1, "ben", [6], default);
    clock.Advance(TimeSpan.FromMinutes(11));
    Hold? later = await Holds().HoldAsync(1, "ben", [6], default);

    Assert.NotNull(first);
    Assert.Null(tooEarly);
    Assert.NotNull(later);
}

[Fact]
public async Task Only_one_of_many_gets_the_seat()
{
    Task<Hold?>[] calls = Enumerable.Range(0, 20)
        .Select(i => Holds().HoldAsync(1, $"customer-{i}", [9], default))
        .ToArray();

    Hold?[] results = await Task.WhenAll(calls);

    Assert.Single(results, hold => hold is not null);
}
```

`Holds()` is a helper of the test class that makes a new scope, and with it a new context, for each call. The second test must run against the real kind of database, since it checks locks. Add HTTP tests with `WebApplicationFactory`: no sign-in, zero seats, seven seats, a foreign hold, a confirmation sent twice.

### Before the release

1. Every endpoint requires a user, by the fallback policy.
2. The hold endpoint has a rate limit for each customer, or a program could block the whole hall.
3. One customer may have at most two valid holds. Otherwise the limit of six seats has no meaning.
4. Logs carry the hold id and the order id. A metric counts failed holds, since a sudden rise means a popular show or an attack.
5. The migration runs as a step of the deployment, and the readiness check asks the database.
6. Load test the start of a sale: 2,000 customers, 300 seats, one minute.

### Exercise

Customers can cancel an order until 24 hours before the show. The seats become free, and the money goes back. Describe the steps of the service method.

### Solution

Load the order with id and customer id, and the start of the show. Too late gives 409. In one transaction, mark the order as cancelled with a conditional update (`WHERE CancelledAt IS NULL`), and stop if no row changed, because somebody cancelled it before. Clear `OrderId`, `HoldId` and `HeldUntil` of its seats, and write an outbox row "refund". A worker calls the payment service with the order id as idempotency key, so a repeated attempt refunds only once.

### Key points

- A natural unique value, here the hold id, makes a repeated request harmless.
- Mails and refunds go through an outbox in the same transaction.
- Jobs that can run twice without harm need no leader.
- Test time with a fake clock and competition with parallel calls on a real database.

### Questions

Question: The client sends the confirmation twice. How does the service answer with one order?
Answer: The hold id is unique in the orders table. The service first looks for an order with it and returns that one. If both arrive at once, the unique index stops the second insert, and the service then reads and returns the first order.

Question: Why is the mail not sent inside ConfirmAsync?
Answer: If the mail is sent and the commit fails, the customer has a confirmation without an order. If the commit works and the process dies, the mail is lost. An outbox row is committed together with the order, and a worker sends it.

Question: How do you test that a hold expires after ten minutes without waiting?
Answer: The service takes TimeProvider and never asks the system clock. The test injects a fake one and moves it forward by eleven minutes.
