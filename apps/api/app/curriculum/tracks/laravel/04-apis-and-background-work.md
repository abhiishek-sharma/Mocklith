---
title: APIs and background work
level: intermediate
---

## Build a JSON API
A mobile app, a JavaScript front end or another company wants your data. They need JSON, stable field names, clear errors and a way to prove who they are. Run `php artisan install:api` once. It adds `routes/api.php`, whose routes get the prefix `/api`, and Sanctum, the package for tokens.

```php
<?php
// routes/api.php
Route::prefix('v1')
    ->middleware(['auth:sanctum', 'throttle:api'])
    ->group(function () {
        Route::apiResource('orders', OrderController::class);
    });
```

`apiResource` is like `resource` without the two routes for HTML forms.

### Resources decide what goes out

Returning a model directly sends every column. A new column with a secret note would then appear in the API without anyone noticing. An **API resource** lists the fields:

```php
<?php
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'total_cents' => $this->total_cents,
            'created_at' => $this->created_at->toIso8601String(),
            'lines' => LineResource::collection($this->whenLoaded('lines')),
            'note' => $this->when($request->user()->is_admin, $this->note),
        ];
    }
}
```

`whenLoaded` includes a relation only if it was loaded, so a resource never causes hidden queries. `when` includes a field on a condition. You can now rename a column without breaking clients.

```php
<?php
class OrderController extends Controller
{
    public function index(Request $request)
    {
        $orders = $request->user()->orders()
            ->with('lines')->latest()->cursorPaginate(50);

        return OrderResource::collection($orders);
    }

    public function store(StoreOrderRequest $request, PlaceOrder $placeOrder)
    {
        $order = $placeOrder($request->user(), $request->validated());

        return OrderResource::make($order)->response()->setStatusCode(201);
    }

    public function destroy(Order $order)
    {
        Gate::authorize('delete', $order);
        $order->delete();

        return response()->noContent();
    }
}
```

A paginated collection gets `data`, `links` and `meta`, so the client knows how to load more.

### Tokens and cookies

**Sanctum** covers two cases:

- **Tokens** for mobile apps and scripts. `$user->createToken('phone', ['orders:read'])->plainTextToken` returns the token once. The database keeps only a hash. The client sends `Authorization: Bearer <token>`. The list holds **abilities**, which you check with `$request->user()->tokenCan('orders:read')`.
- **Cookies** for a front end on your own domain. It logs in with the normal session. That is safer in a browser than a token in local storage, which any injected script can read.

If other companies must log in through you with OAuth, use **Passport**. Tokens should expire, and users need a page where they can delete them.

### Errors

Requests that want JSON get JSON errors: 401 without a login, 403 without the right, 404 for a missing model, 422 for failed rules and 429 for too many requests. Clients should send the header `Accept: application/json`. Without it, a failed check may answer with a redirect to a form, and this confuses many people who test with a simple tool. You can force JSON for all API routes:

```php
<?php
// bootstrap/app.php
->withExceptions(function (Exceptions $exceptions) {
    $exceptions->shouldRenderJsonWhen(
        fn (Request $request) => $request->is('api/*')
    );
    $exceptions->render(fn (OutOfStock $e) => response()->json(
        ['message' => 'Out of stock', 'product_id' => $e->productId], 409
    ));
})
```

### Rate limits

```php
<?php
RateLimiter::for('api', fn (Request $request) =>
    Limit::perMinute(60)->by($request->user()?->id ?: $request->ip()));
```

The key matters. If you limit only by address, a whole office behind one address shares the limit.

### Change without breaking

Adding a field is safe. Renaming or removing one, or changing its type, breaks clients that you do not control. Mobile apps stay on old versions for months. Put a version into the address, such as `/api/v1`, and make a new one only for changes that break something. Write the contract down, for example as an OpenAPI file, and test it.

### Exercise

A client sends an order twice because its first request timed out. Design a protection for `POST /orders` with an `Idempotency-Key` header.

### Solution

Store the key together with the user id on the order, with a unique index on both columns.

```php
<?php
public function store(StoreOrderRequest $request, PlaceOrder $placeOrder)
{
    $user = $request->user();
    $key = $request->header('Idempotency-Key');
    abort_if($key === null, 400, 'Idempotency-Key is required');
    try {
        $order = $placeOrder($user, $request->validated(), $key);
    } catch (UniqueConstraintViolationException) {
        $order = $user->orders()->where('request_key', $key)->firstOrFail();
    }

    return OrderResource::make($order);
}
```

The index decides, so two requests at the same moment cannot both create an order. The second one gets the first order back.

### Key points

- API resources list the fields on purpose, and `whenLoaded` avoids hidden queries.
- Sanctum gives tokens to apps and scripts, and session cookies to your own front end.
- Clients should send `Accept: application/json`, or errors may arrive as redirects.
- New fields are safe, and renamed or removed fields need a new version.

### Questions

Question: Why use an API resource instead of returning the model?
Answer: The model sends every column that is not hidden, so new or internal columns can leak, and a renamed column breaks clients. A resource is a fixed list of fields, separate from the table.

Question: A client gets a redirect or an HTML page instead of a validation error. Why?
Answer: It did not say that it wants JSON, so Laravel treats it like a browser and redirects back to a form. Send the header Accept: application/json, or configure JSON errors for all API routes.

Question: When do you use Sanctum tokens and when cookies?
Answer: Tokens suit mobile apps, scripts and other servers. A front end on your own domain should use the session cookie, because a cookie with HttpOnly cannot be read by injected JavaScript.

## Queues and jobs
A customer places an order. Your code saves it, makes a PDF, sends a mail and tells the warehouse. If the visitor has to wait for all of that, the page takes six seconds, and it fails when the mail server is down. A **queue** solves both problems: the request only writes down what must be done, and another process does it.

```php
<?php
namespace App\Jobs;

use App\Mail\ReceiptMail;
use App\Models\Order;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

class SendReceipt implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;
    public int $timeout = 60;
    public array $backoff = [10, 60, 300];

    public function __construct(public Order $order) {}

    public function handle(): void
    {
        if ($this->order->receipt_sent_at) {
            return;
        }
        Mail::to($this->order->email)->send(new ReceiptMail($this->order));
        $this->order->update(['receipt_sent_at' => now()]);
    }
}
```

`SendReceipt::dispatch($order)->afterCommit();` puts the job into the queue. A **worker**, started with `php artisan queue:work`, takes jobs and calls `handle`. The parameters of `handle` are filled by the container, as in a controller.

A model in a job is stored only as its class and id, and is loaded again when the job runs. So the job is small and sees the current data. If the row was deleted in the meantime, the job fails with `ModelNotFoundException`, unless you set `$deleteWhenMissingModels = true`.

### Drivers

| Driver | Use |
|---|---|
| `sync` | runs at once in the request, for simple tests |
| `database` | a table, good for small and middle loads |
| `redis` | fast, and Horizon gives it a dashboard |
| `sqs` | a managed service |

### What goes wrong

**Jobs can run more than once.** A worker may die after the mail was sent and before the job was marked as done. Then the job runs again. Make every job safe to repeat: check a flag, as above, use a unique key, or call the other service with an idempotency key.

**Timeouts must fit together.** `retry_after` in `config/queue.php` says when a job counts as lost and is given to another worker. If the job runs longer than that, two workers do it at the same time. So `retry_after` must be larger than the longest `$timeout`.

**Workers keep old code.** A worker loads your code once and keeps it. After each deployment run `php artisan queue:restart`. The workers finish their job and stop, and a process manager such as Supervisor starts them again.

**Dispatch inside a transaction.** The worker may be faster than the commit and not find the row. Use `afterCommit()`, or set `after_commit` to true in the queue configuration.

### Failed jobs

After the last attempt the job goes into the table `failed_jobs`. A method `failed(Throwable $e)` in the job can inform someone. `queue:failed` lists them, and `queue:retry all` tries again after you have fixed the cause. Throw a normal exception for problems that may pass. For problems that will never pass, such as an invalid address, call `$this->fail($e)` so the job does not try four more times.

### Order the work

```php
<?php
GenerateReport::dispatch($report)->onQueue('slow')->delay(now()->addMinutes(5));

Bus::chain([
    new ImportFile($path),
    new RebuildIndex(),
    new NotifyTeam(),
])->dispatch();

Bus::batch($rows->chunk(500)->map(fn ($chunk) => new ImportRows($chunk->all())))
    ->then(fn () => Log::info('Import finished'))
    ->allowFailures()
    ->dispatch();
```

A chain runs one job after another and stops at a failure. A batch runs jobs side by side and tells you when all are done. Use separate queues for quick and slow work, and start workers for each, such as `queue:work --queue=high,default`. Then a large export does not block password mails.

If two jobs of the same kind must not overlap, add the job middleware `new WithoutOverlapping($this->order->id)`. If the same job should be in the queue only once, implement `ShouldBeUnique`.

### Exercise

A job calls a payment service to capture money, then saves `captured_at`. List what can go wrong if the worker is killed between the two steps, and fix it.

### Solution

The money is captured, but the flag is missing. The job runs again and captures a second time. A check of the flag alone does not help, because the flag was never written. Send a fixed idempotency key with the call, such as `capture-order-17`, so the service recognizes the repetition and returns the first result. Then the second run saves the flag and nothing is charged twice.

### Key points

- Put slow and unreliable work into jobs, so requests stay fast.
- Every job can run twice, so make it safe to repeat.
- `retry_after` must be longer than the longest job timeout.
- Restart the workers at each deployment, and dispatch after the commit.

### Questions

Question: You deployed a fix for a job, but the old behavior continues. Why?
Answer: Queue workers are long-running processes that loaded the old code at start. Run queue:restart, so they finish their current job and exit. A process manager then starts them again with the new code.

Question: A long job runs twice at the same time. What is the likely cause?
Answer: The value retry_after is shorter than the time the job needs. The queue believes that the job was lost and gives it to a second worker. Raise retry_after above the job's timeout, and make the job safe to repeat.

Question: Why does a job receive the model's id and not the whole object?
Answer: The queue stores a small text, and the job should see the current data when it runs, which may be minutes later. Laravel does this for you with models in the constructor.

Question: What is the difference between a chain and a batch?
Answer: A chain runs jobs one after another, and a failure stops the rest. A batch runs many jobs at the same time and calls a function when all of them are done.

## Events, mail, notifications and scheduled tasks
When an order is paid, several parts of the application want to know: the mail, the statistics, the stock. If the payment code calls each of them, it grows with every new wish. **Events** turn this around. The payment code says what happened, and others listen.

```php
<?php
class OrderPaid implements ShouldDispatchAfterCommit
{
    use Dispatchable, SerializesModels;

    public function __construct(public Order $order) {}
}

class ReserveStock implements ShouldQueue
{
    public function handle(OrderPaid $event): void
    {
        $event->order->lines->each->reserve();
    }
}

OrderPaid::dispatch($order);
```

Laravel finds listeners in `app/Listeners` by the type of the parameter of `handle`. A listener with `ShouldQueue` runs in the queue. The event itself waits for the commit because of its interface. `php artisan event:list` shows who listens to what.

Use events when the sender should not depend on the receivers. If one step must always follow another, call it directly. A direct call is easier to read and to debug.

### Mail

`php artisan make:mail ReceiptMail --markdown=mail.receipt` creates a class for one kind of message:

```php
<?php
class ReceiptMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public Order $order) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Receipt for order {$this->order->number}");
    }

    public function content(): Content
    {
        return new Content(markdown: 'mail.receipt');
    }

    public function attachments(): array
    {
        return [Attachment::fromStorage("receipts/{$this->order->id}.pdf")];
    }
}

Mail::to($order->email)->queue(new ReceiptMail($order));
```

In development, set the mailer to `log`, or use a local mail catcher, so no real person gets a test.

### Notifications

A **notification** is one message that can travel in several ways. The user or the class decides which:

```php
<?php
class OrderShipped extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public Order $order) {}

    public function via(object $notifiable): array
    {
        return $notifiable->wants_mail ? ['mail', 'database'] : ['database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your order is on its way')
            ->action('Track it', route('orders.show', $this->order));
    }

    public function toArray(object $notifiable): array
    {
        return ['order_id' => $this->order->id];
    }
}

$user->notify(new OrderShipped($order));
```

The channel `database` fills the list behind the bell in the page: `$user->unreadNotifications`. Use a mailable for a rich mail to anyone, and a notification for a short message to a user over one or more channels.

### Live updates

With **broadcasting**, an event that implements `ShouldBroadcast` is also sent to browsers over a WebSocket. Reverb is Laravel's own server for that. Private channels have a rule in `routes/channels.php` that decides who may listen. If a page only needs fresh numbers every 30 seconds, simple polling is less work.

### The scheduler

Instead of many lines in the server's cron table, you write the plan in code:

```php
<?php
// routes/console.php
Schedule::command('invoices:remind')
    ->weekdays()->at('08:00')->timezone('Europe/Oslo')
    ->withoutOverlapping()
    ->onOneServer();

Schedule::job(new RefreshRates)->hourly();
Schedule::command('model:prune')->daily();
```

The server needs one cron line that runs every minute: `* * * * * php artisan schedule:run`. Locally use `schedule:work`. `withoutOverlapping` skips a run while the last one is still going. `onOneServer` prevents three servers from sending three reminders, and it needs a cache that all servers share.

Your own commands come from `make:command`. Return a status code, print progress, and keep the logic in a class that others can use too.

### Exercise

Every night at 02:00, users who have not logged in for a year should get a warning mail, once. Which parts do you use, and how do you make sure that nobody gets it twice?

### Solution

A command `users:warn-inactive`, scheduled with `dailyAt('02:00')`, `withoutOverlapping()` and `onOneServer()`. It goes through the users with `lazyById`, where `last_login_at` is older than a year **and** `inactive_warned_at` is null. For each one it sends a queued notification and sets `inactive_warned_at`. The column is what prevents repetition, also when the command is started again by hand. Set it back to null at the next login.

### Key points

- Events decouple the code that causes something from the code that reacts.
- Mailables are for mail, and notifications can use several channels.
- The scheduler needs one cron line, and `onOneServer` and `withoutOverlapping` prevent double runs.
- Remember in the database what was sent.

### Questions

Question: When would you use an event, and when a direct call?
Answer: An event fits when several independent parts react and the sender should not know them. A direct call fits when the step is an essential part of the process, because it is easier to follow and an error stops the process.

Question: A scheduled mail arrives three times since you added servers. How do you fix it?
Answer: Every server runs the scheduler. Add onOneServer to the task, with a cache driver that all servers share, so that only one of them gets the lock for each run.

Question: What is the difference between a mailable and a notification?
Answer: A mailable describes one email with a template and attachments. A notification describes a message to a user that can go out by mail, database, chat or other channels, chosen in the via method.

## Cache, files and calls to other services
Three tasks appear in nearly every project: remember something expensive, store a file, and ask another service. Laravel gives each one a common interface, so you can change the technology in the configuration and not in the code.

### Cache

```php
<?php
$stats = Cache::remember('stats:today', now()->addMinutes(10), function () {
    return Order::whereDate('created_at', today())->sum('total_cents');
});

Cache::forget('stats:today');
Cache::put("rates:$day", $rates, 3600);
$views = Cache::increment("views:$post->id");
```

`remember` returns the stored value, or runs the closure, stores the result and returns it. The driver can be `database`, `redis`, `memcached`, `file` or `array` for tests.

Three problems to know:

- **Stale data.** After a change, forget the key. A clear naming scheme such as `post:17:summary` makes that possible. Another trick is to put `updated_at` into the key, so a change leads to a new key.
- **Stampede.** When a popular key ends, a hundred requests may all run the slow query at once. `Cache::flexible('stats', [300, 600], fn () => ...)` returns the old value for a while and refreshes it in the background. A lock is the other way.
- **Objects.** Store arrays and simple values rather than whole models. Stored models break when the class changes, and they take a lot of space.

A **lock** makes sure that only one process does something:

```php
<?php
$lock = Cache::lock("report:$user->id", 120);
if (! $lock->get()) {
    return back()->with('status', 'The report is already being made.');
}
try {
    $reports->build($user);
} finally {
    $lock->release();
}
```

### Files

A **disk** is a named place for files, set in `config/filesystems.php`.

```php
<?php
$path = $request->file('contract')->store('contracts', 's3');

Storage::disk('s3')->exists($path);
$url = Storage::disk('s3')->temporaryUrl($path, now()->addMinutes(5));
return Storage::disk('s3')->download($path, 'contract.pdf');
```

`store` makes a random name, so a visitor cannot choose it. The disk `local` is private, `public` can be reached through a link made by `storage:link`, and `s3` stands for S3 and services like it. With several servers, or with containers whose disk disappears, use a shared disk such as S3. Keep private files off the public disk, check the policy, and hand out a temporary address.

### HTTP client

```php
<?php
$response = Http::baseUrl(config('services.rates.url'))
    ->withToken(config('services.rates.token'))
    ->connectTimeout(2)
    ->timeout(5)
    ->retry(3, 200, fn ($e) => $e instanceof ConnectionException)
    ->get('/latest', ['base' => 'EUR'])
    ->throw();

$usd = $response->json('rates.USD');
```

`throw` turns a status of 400 or more into an exception. Without it, you must check `$response->failed()`. With `retry`, the last failure is thrown on its own, unless you switch that off. Always choose timeouts that fit a web request. The default of 30 seconds is long when every worker can serve only one visitor. Retry only requests that are safe to repeat.

Wrap each service in one class of yours, for example `RatesClient`. Then the rest of the application does not know the address or the format, and a test can replace the class.

### What if the service is down?

Decide this before it happens. Options are: use the last cached value, show the page without that part, or accept the order and do the call later in a job. After several failures in a row, stop asking for a minute. This is called a **circuit breaker**, and it keeps your own site fast.

### Exercise

`RatesClient::latest()` is called on every product page. Write it so that the rates are cached for an hour, and the last known rates are used for up to a day when the service fails.

### Solution

```php
<?php
class RatesClient
{
    public function latest(): array
    {
        return Cache::remember('rates:fresh', 3600, function () {
            try {
                $rates = Http::timeout(3)
                    ->get(config('services.rates.url'))
                    ->throw()
                    ->json('rates');
                Cache::put('rates:last', $rates, 86400);

                return $rates;
            } catch (ConnectionException|RequestException $e) {
                report($e);

                return Cache::get('rates:last') ?? throw $e;
            }
        });
    }
}
```

`report` writes the problem to the log and goes on. One detail to discuss in an interview: after a failure this version keeps the old rates for another hour. A shorter time for that case would try again sooner.

### Key points

- `Cache::remember` covers most needs, and every cached value needs a plan for changes.
- `Cache::flexible` or a lock prevents a stampede.
- Use disks, and keep private files behind temporary addresses.
- Every outside call needs a timeout, an error check and a decision for the case of failure.

### Questions

Question: What is a cache stampede, and how do you prevent it?
Answer: A popular key expires, and many requests at the same moment all compute it again, which overloads the database. Serve the old value while one process refreshes it, as Cache::flexible does, or let only the holder of a lock compute.

Question: Uploaded files disappear after each deployment with containers. Why?
Answer: They were written to the disk of the container, which is replaced. Use a shared disk such as S3, or a mounted volume.

Question: Does a plain Http::get throw an exception when the service answers with status 500?
Answer: No, only when no connection was possible. You must call throw() on the response or check failed(). Otherwise the code goes on with an error page as its data.
