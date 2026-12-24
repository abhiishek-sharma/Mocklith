---
title: Laravel
group: frameworks
summary: Build PHP web apps with Eloquent, validation, queues and the service container.
aliases: Laravel PHP, Laravel framework
---

# Basic

## Routes, controllers and validation
A route in `routes/web.php` connects a URL and method to a controller. Laravel creates the controller and passes in what its methods ask for by type. With route model binding, a parameter such as `{post}` becomes the matching `Post` object, or a 404 answer if none exists. Check input with `$request->validate()`. If a rule fails, a browser is sent back to the form with the errors, and a request that expects JSON gets status 422. The method returns only the fields that have a rule, so use that result, not `$request->all()`. Web routes also check a CSRF token, so add `@csrf` to each form.

```php
<?php

use App\Http\Controllers\PostController;
use Illuminate\Support\Facades\Route;

Route::put('/posts/{post}', [PostController::class, 'update'])
    ->middleware('auth');

// in app/Http/Controllers/PostController.php
class PostController extends Controller
{
    public function update(Request $request, Post $post)
    {
        Gate::authorize('update', $post);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'body' => ['required', 'string'],
        ]);
        $post->update($data);

        return redirect()->route('posts.show', $post);
    }
}
```

Question: Why should you save the result of validate instead of everything in the request?
Answer: The result holds only fields that have a rule. The full request can contain extra fields that a user added, and saving those could change data you did not mean to open.

## Eloquent models and mass assignment
Eloquent maps a class to a table. `Post` uses the table `posts`, and each row becomes an object. Relations are methods: `hasMany`, `belongsTo` and others. Calling `create()` or `update()` with an array fills many fields at once, which is called mass assignment. To protect you, Eloquent fills only the fields named in `$fillable`. If a field is not saved and you see no error, check this list first. Casts turn column values into useful PHP types, such as dates and booleans. The table itself is changed with migrations, which you commit with the code.

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Post extends Model
{
    protected $fillable = ['title', 'body', 'published_at'];

    protected function casts(): array
    {
        return ['published_at' => 'datetime'];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
```

Question: You add a new column and pass it to create, but it stays empty in the database. What is the likely reason?
Answer: The field is probably missing from the fillable list, so Eloquent drops it as protection against unwanted input. Add it there if users may set it, or set it directly on the object.

# Intermediate

## Eager loading related data
Eloquent loads a relation when you first use it. In a loop over 40 posts, `$post->author->name` runs one query per post. Use `with('author')` to load all authors in one extra query. For a number, `withCount('comments')` lets the database count, so no comment is loaded. Note the difference between `$post->comments`, which uses the loaded records, and `$post->comments()`, which starts a new query each time.

You can turn lazy loading into an error outside production, so the problem is found while you develop. For large tables, do not load everything with `all()`. Use pages for users and `chunkById` or `lazyById` for scripts.

```php
<?php

// AppServiceProvider::boot
Model::preventLazyLoading(! app()->isProduction());

// in a controller
$posts = Post::query()
    ->with('author:id,name')
    ->withCount('comments')
    ->whereNotNull('published_at')
    ->latest('published_at')
    ->paginate(20);

return view('posts.index', ['posts' => $posts]);
```

Question: What is the difference between $post->comments and $post->comments() for performance?
Answer: The property uses the records already loaded, or loads them once. The method returns a new query, so using it in a loop hits the database each time, even if you loaded the relation before.

## Queues move slow work out of the request
Sending mail or calling a slow API makes the user wait. Put that work in a job class that implements `ShouldQueue`, and dispatch it. A separate process, started with `queue:work`, takes jobs and runs them. Models passed to a job are stored as an id and loaded again when the job runs, so the job sees the current data.

Three points matter in practice. A worker keeps the code in memory, so restart it with `queue:restart` after each deploy. A job can run more than once, so it must be safe to repeat. And a job started inside a database transaction may run before the commit, so use `afterCommit()`.

```php
<?php

class SendReceipt implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public array $backoff = [10, 60];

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

SendReceipt::dispatch($order)->afterCommit();
```

Question: You deployed a fix for a job, but the old behavior continues. Why?
Answer: Queue workers are long-running processes that loaded the old code at start. Run queue:restart, so they finish their current job and exit. A process manager then starts them again with the new code.

# Advanced

## The service container and providers
The service container creates objects. When a constructor asks for a class, the container builds it, together with everything it needs. For an interface, you tell it which class to use, in the `register` method of a service provider. Then your code depends on the interface, and a test can bind a fake. `bind` gives a new object each time, `singleton` keeps one, and `scoped` keeps one per request or job.

In `register`, only add bindings, because other providers may not be ready. Use services in `boot`. Facades such as `Cache::get()` look static, but they fetch an object from the container, so they can be replaced in tests. They hide what a class needs, so use the constructor for important dependencies. Read `env()` only in config files. Once the config is cached, the `.env` file is not loaded, and `env()` elsewhere can return null.

```php
<?php

class PaymentServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PaymentGateway::class, function ($app) {
            return new HttpPaymentGateway(
                $app->make(HttpClient::class),
                config('services.payments.url'),
            );
        });
    }
}

class CheckoutController extends Controller
{
    public function __construct(private PaymentGateway $payments) {}
}

// in a test
$this->app->instance(PaymentGateway::class, new FakePaymentGateway());
```

Question: A call to env in a service works locally but returns null in production. What is the reason?
Answer: Production usually caches the configuration, and then the .env file is not loaded. Read env only in config files and use the config function everywhere else.

## Long-lived workers and leaking state
With PHP-FPM, each request starts with fresh application memory, so mistakes with static data disappear at the end. Octane works differently: it starts the app once and keeps it in memory for many requests. This saves the startup time, but anything stored in a static property or a singleton stays for the next user. A singleton that received the request in its constructor keeps the old request. A static array that grows is a memory leak.

Use `scoped` for services that hold data of one request, and pass the request as a method argument. Give workers a maximum number of requests, so slow leaks are cut off. Queue workers have the same rules, because they also live long. Before you choose Octane, measure: if the time goes into slow queries, a faster startup changes little.

```php
<?php

class CurrentTenant
{
    private ?Tenant $tenant = null;

    public function set(Tenant $tenant): void
    {
        $this->tenant = $tenant;
    }

    public function get(): ?Tenant
    {
        return $this->tenant;
    }
}

// Wrong with Octane: one object for all requests of a worker
$this->app->singleton(CurrentTenant::class);

// Right: a new object for each request or job
$this->app->scoped(CurrentTenant::class);
```

Question: An app that was safe under PHP-FPM shows the data of another customer under Octane. What would you search for?
Answer: Search for state that survives a request, such as static properties and singletons that store a user, tenant or request. Under PHP-FPM this memory is cleared after each request, but Octane keeps it.
