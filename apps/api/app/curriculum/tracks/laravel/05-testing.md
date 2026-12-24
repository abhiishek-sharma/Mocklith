---
title: Testing
level: intermediate
---

## Feature tests with a real database
You want to know that a guest cannot see an invoice, that a wrong form shows errors, and that a good one creates a row. Clicking through the pages after every change takes too long. Laravel can send a request to your application inside a test, without a browser and without a network, and look at the answer.

There are two kinds of tests in the skeleton. A **unit test** checks one class alone. A **feature test** sends a request through middleware, controller, validation and database. For most web applications, feature tests give the most safety for the least work.

```php
<?php
namespace Tests\Feature;

use App\Models\{Post, User};
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UpdatePostTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_author_can_change_a_post(): void
    {
        $post = Post::factory()->create(['title' => 'Old']);

        $response = $this->actingAs($post->author)
            ->put(route('posts.update', $post), [
                'title' => 'New',
                'slug' => 'new',
                'body' => 'Text',
            ]);

        $response->assertRedirect(route('posts.show', $post));
        $this->assertDatabaseHas('posts', ['id' => $post->id, 'title' => 'New']);
    }

    public function test_others_cannot_change_it(): void
    {
        $post = Post::factory()->create(['title' => 'Old']);

        $this->actingAs(User::factory()->create())
            ->put(route('posts.update', $post), ['title' => 'New'])
            ->assertForbidden();

        $this->assertSame('Old', $post->fresh()->title);
    }
}
```

Run all tests with `php artisan test`, one with `--filter=UpdatePostTest`, and several at a time with `--parallel`.

- `RefreshDatabase` builds the tables once, wraps each test in a transaction and rolls it back. So every test starts with an empty database.
- The **factory** makes exactly the data that the test needs. Avoid relying on seeders, since a reader of the test cannot see them.
- `actingAs` logs a user in without the login page.
- `fresh()` reads the row again. Your object `$post` does not know that the request changed the database.

### Useful checks

| Check | Meaning |
|---|---|
| `assertOk`, `assertCreated`, `assertNotFound`, `assertForbidden` | status |
| `assertRedirect($url)` | sent to another page |
| `assertSessionHasErrors(['title'])` | the form check failed for this field |
| `assertSee('text')`, `assertDontSee` | text in the page, escaped |
| `assertViewHas('posts')` | data passed to the view |
| `assertJsonPath('data.0.id', 5)` | one value in JSON |
| `assertDatabaseCount('orders', 1)` | number of rows |
| `assertSoftDeleted($post)`, `assertModelMissing($post)` | deleted |

For an API, use `getJson`, `postJson` and so on. They send the header that asks for JSON:

```php
<?php
public function test_total_is_required(): void
{
    Sanctum::actingAs(User::factory()->create(), ['orders:write']);

    $this->postJson('/api/v1/orders', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['lines']);
}
```

### Which database

The skeleton uses SQLite in memory for tests, which is fast. But SQLite is not your production database. It compares text in another way, handles locks differently and lacks some features. If your code uses raw SQL, JSON columns or locks, run the tests with the same database as in production. Your pipeline can start one in a container.

### What to test

For each action, think of these cases: it works, the visitor is a guest, the visitor has no right, the input is wrong, and one special case of your business. The rule for access is the one that people forget, and it is the one that hurts most.

Do not test Laravel itself. You need no test that `hasMany` works.

### Pest

New projects often use **Pest**, which runs on PHPUnit and reads like a sentence:

```php
<?php
it('hides drafts from guests', function () {
    $post = Post::factory()->draft()->create();

    $this->get(route('posts.show', $post))->assertForbidden();
});
```

Everything in this chapter works in both styles.

### Exercise

`GET /invoices` lists the invoices of the logged-in user. Write a test that the user sees the own invoice number and not the one of another user, and one that a guest is sent to the login page.

### Solution

```php
<?php
public function test_a_user_sees_only_own_invoices(): void
{
    $mine = Invoice::factory()->create(['number' => 'INV-100']);
    Invoice::factory()->create(['number' => 'INV-200']);

    $this->actingAs($mine->user)
        ->get('/invoices')
        ->assertOk()
        ->assertSee('INV-100')
        ->assertDontSee('INV-200');
}

public function test_a_guest_must_log_in(): void
{
    $this->get('/invoices')->assertRedirect(route('login'));
}
```

The second invoice belongs to another user, because the factory creates a new one. Without it, the first test would also pass if the page showed everything.

### Key points

- Feature tests send a request through the whole application.
- `RefreshDatabase` rolls back after each test, and factories make the data.
- Test the refused cases too: guest, wrong user, wrong input.
- Use the production database type in the pipeline if the SQL is not trivial.

### Questions

Question: What is the difference between a unit test and a feature test in Laravel?
Answer: A unit test checks one class in isolation and is very fast. A feature test sends a request through routing, middleware, validation and the database and checks the response, so it finds mistakes in how the parts work together.

Question: A test changes a row through a request, but $post->title still has the old value. Why?
Answer: The object in the test was loaded before the request. The controller changed another object and the row. Call refresh() or fresh() to read the row again, or use assertDatabaseHas.

Question: What is the risk of testing with SQLite when production uses MySQL or PostgreSQL?
Answer: They differ in text comparison, types, locks and functions. A query can pass in the tests and fail in production, or the other way round. Run the tests at least in the pipeline with the real database.

## Fakes, mocks and control over time
A test must not send mail, charge a card or wait three days. Laravel's services can be replaced by **fakes**, which record what would have happened. You then check the record.

```php
<?php
public function test_paying_an_order_queues_a_receipt(): void
{
    Queue::fake([SendReceipt::class]);
    $order = Order::factory()->create();

    $this->actingAs($order->user)
        ->post(route('orders.pay', $order))
        ->assertRedirect();

    Queue::assertPushed(
        SendReceipt::class,
        fn (SendReceipt $job) => $job->order->is($order)
    );
}
```

### The fakes

| Call | Then check with |
|---|---|
| `Queue::fake()` | `assertPushed`, `assertNotPushed`, `assertPushedOn` |
| `Mail::fake()` | `assertSent`, `assertQueued`, `assertNothingSent` |
| `Notification::fake()` | `assertSentTo($user, OrderShipped::class)` |
| `Event::fake([OrderPaid::class])` | `assertDispatched` |
| `Bus::fake()` | `assertChained`, `assertBatched` |
| `Storage::fake('s3')` | `Storage::disk('s3')->assertExists($path)` |
| `Http::fake([...])` | `Http::assertSent(fn ($request) => ...)` |

Call the fake before the code runs. A mail class that implements `ShouldQueue` is checked with `assertQueued` and not with `assertSent`, which is a frequent source of confusion.

`Event::fake()` without a list also stops the events of Eloquent models, so observers do not run and your test data may be incomplete. Name the events that you want to catch.

### A fake says only that something was asked for

The test above proves that the job was queued. It does not prove that the job works. So write a second test that runs the job itself:

```php
<?php
public function test_the_receipt_is_sent_only_once(): void
{
    Mail::fake();
    $order = Order::factory()->create(['receipt_sent_at' => null]);

    (new SendReceipt($order))->handle();
    (new SendReceipt($order->fresh()))->handle();

    Mail::assertSentCount(1);
}
```

This runs the job twice and shows that it is safe to repeat.

### Outside services

```php
<?php
public function test_old_rates_are_used_when_the_service_is_down(): void
{
    Http::preventStrayRequests();
    Http::fake([
        'rates.example.com/*' => Http::sequence()
            ->push(['rates' => ['USD' => 1.1]])
            ->pushStatus(503),
    ]);
    $client = app(RatesClient::class);

    $client->latest();
    $this->travel(2)->hours();

    $this->assertSame(['USD' => 1.1], $client->latest());
}
```

`sequence` gives a different answer to each request. `preventStrayRequests` throws an exception if the code calls an address that has no fake, so no test can reach the real internet by accident. Put it into the base class of your tests.

### Time

`$this->travel(2)->hours()`, `$this->travelTo($date)` and `$this->freezeTime()` change what `now()` returns. That works because Laravel's code asks its own date class for the time. PHP's plain `time()` and the clock of the database do not follow. So use `now()` in your code and pass it into queries.

### Replace your own classes

If a class receives a service from the container, a test can put another object there:

```php
<?php
$this->mock(PaymentGateway::class, function (MockInterface $mock) {
    $mock->shouldReceive('charge')->once()->with(500)->andReturn('pay_1');
});

$fake = new FakePaymentGateway();
$this->app->instance(PaymentGateway::class, $fake);
```

A **mock** checks how it is called. A hand-written **fake** behaves like a simple version of the real thing, and several tests can share it. For something as central as payment, the fake is usually easier to read. This works only if your code receives the gateway through the constructor. Code that writes `new HttpPaymentGateway()` cannot be tested this way.

### Keep tests fast and honest

Name a test after the behavior and not after the method. One reason to fail per test is a good aim. If a test needs ten lines to set up fakes, the code under test may do too much. And never let tests depend on their order: each one prepares what it needs.

You can also protect speed. `$this->expectsDatabaseQueryCount(4)` in a test of a list page fails as soon as somebody brings back an N+1 problem.

### Exercise

A user uploads a contract at `POST /contracts`, and the file must land on the disk `s3`. Write the test, including one for a file type that is not allowed.

### Solution

```php
<?php
public function test_a_pdf_is_stored(): void
{
    Storage::fake('s3');
    $user = User::factory()->create();
    $file = UploadedFile::fake()->create('contract.pdf', 100, 'application/pdf');

    $this->actingAs($user)->post('/contracts', ['file' => $file])->assertRedirect();

    Storage::disk('s3')->assertExists(Contract::sole()->path);
}

public function test_other_types_are_refused(): void
{
    Storage::fake('s3');
    $file = UploadedFile::fake()->create('run.exe', 10);

    $this->actingAs(User::factory()->create())
        ->post('/contracts', ['file' => $file])
        ->assertSessionHasErrors('file');

    $this->assertDatabaseCount('contracts', 0);
}
```

`sole` returns the only row and throws if there is none or more than one, so it is a check of its own.

### Key points

- Fakes record mail, jobs, events and requests, so nothing leaves the test.
- A fake proves that a job was queued. Test the job itself too.
- `Http::preventStrayRequests()` keeps tests away from the real internet.
- `travel` moves the time of `now()`, but not of `time()` or the database.

### Questions

Question: Mail::assertSent fails although the mail class is used. What could be the reason?
Answer: The mailable is queued, either because it implements ShouldQueue or because the code calls queue. Then you must check with assertQueued. Also make sure that Mail::fake() runs before the code under test.

Question: Your test uses Queue::fake and passes, but in production the receipt is never sent. How can that be?
Answer: The fake only shows that the job was put into the queue. Its handle method never ran in the test. Add a test that runs the job, and check that workers are running in production.

Question: How do you test code that calls a payment provider?
Answer: Put the provider behind an interface and bind a fake in the test, or use Http::fake for the provider's address. Test both a success and a refusal. Block all other requests with preventStrayRequests.
