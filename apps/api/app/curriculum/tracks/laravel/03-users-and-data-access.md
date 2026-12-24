---
title: Users, access and efficient data
level: intermediate
---

## Middleware, sessions and CSRF protection
Some work belongs to many pages and to none in particular: check a login, set the language, add a header, measure the time. You do not want to repeat it in every controller. **Middleware** is a layer around your controllers. Each one sees the request on its way in and the response on its way out.

```php
<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAccountIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->is_suspended) {
            abort(403, 'Your account is suspended.');
        }

        $response = $next($request);
        $response->headers->set('X-Account', 'active');

        return $response;
    }
}
```

`$next($request)` passes the request to the next layer. Code before that line runs on the way in. Code after it runs on the way out. If you do not call `$next`, the request ends here.

### Register it

Give it a name in `bootstrap/app.php`, or add it to a group:

```php
<?php
->withMiddleware(function (Middleware $middleware) {
    $middleware->alias(['active' => EnsureAccountIsActive::class]);
    $middleware->web(append: [SetLanguage::class]);
    $middleware->trustProxies(at: ['10.0.0.0/8']);
})
```

Then use it on routes with `->middleware(['auth', 'active'])`. The order counts: `active` needs a user, so `auth` stands first. Parameters follow a colon, as in `throttle:10,1`, which allows ten requests per minute.

`trustProxies` matters behind a load balancer. Without it, Laravel sees the address of the balancer and thinks that the connection is not HTTPS. Links then start with `http://`, and rate limits treat all visitors as one.

### The web group and the api group

Routes in `routes/web.php` get the group `web`. It encrypts cookies, starts the session, shares validation errors with the views and checks the CSRF token. Routes in `routes/api.php` get the group `api`, which has none of that, since API clients usually send a token with each request. This explains a frequent puzzle: `session()` and the logged-in web user are not there in an API route.

### Sessions and flash messages

```php
<?php
$request->session()->put('cart.count', 3);
$count = session('cart.count', 0);
$request->session()->forget('cart');

return back()->with('status', 'Profile saved');
```

`with` stores a **flash** message. It lives for the next request only, which is what you need after a redirect. The driver for sessions is a setting: `database` by default, and often `redis` for large sites. The driver `file` does not work with several servers, because each has its own disk.

### CSRF

A hostile page can make a visitor's browser send a form to your site, together with the visitor's cookies. Laravel therefore checks a secret token in every POST, PUT, PATCH and DELETE request of the web group. `@csrf` puts it into your forms. For JavaScript, Laravel sets a cookie named `XSRF-TOKEN`, and common HTTP libraries send its value back in a header.

A webhook comes from another server and cannot know the token. Exclude its address, or put the route into the `api` group, and check the signature of the sender instead:

```php
<?php
$middleware->validateCsrfTokens(except: ['webhooks/*']);
```

> Never switch the check off for forms of logged-in users because "it gives 419 errors". Find out why the token is missing.

### Work after the response

A middleware can have a method `terminate`, which runs after the response has been sent, when the server supports it. The helper `defer(fn () => ...)` does the same for small tasks. Anything important or slow belongs in a queue, because deferred work is lost if the process dies.

### Exercise

Write a middleware that sets the language from the query parameter `lang` if it is `en` or `no`, remembers it in the session and uses the remembered value otherwise.

### Solution

```php
<?php
class SetLanguage
{
    public function handle(Request $request, Closure $next): Response
    {
        $wanted = $request->query('lang');
        if (in_array($wanted, ['en', 'no'], true)) {
            $request->session()->put('lang', $wanted);
        }
        app()->setLocale($request->session()->get('lang', 'en'));

        return $next($request);
    }
}
```

It needs the session, so it must be in the `web` group and run after the session has started. `append` puts it at the end of the group.

### Key points

- Middleware wraps the controller, and code after `$next($request)` runs on the way out.
- The `web` group has sessions and CSRF checks, and the `api` group has neither.
- Behind a load balancer, configure the trusted proxies.
- Webhooks need a signature check in place of the CSRF token.

### Questions

Question: What is middleware used for in Laravel?
Answer: For work that belongs to many routes, such as authentication, rate limits, language or headers. Each middleware receives the request, can stop it or pass it on with $next, and can change the response on the way back.

Question: Why does session data not exist in a route from routes/api.php?
Answer: The api group does not start a session. API routes are meant to be without state, and clients identify themselves with a token on each request. Routes that need the session belong in the web group.

Question: Behind a load balancer all links of the site start with http. Why?
Answer: The balancer ends the HTTPS connection and talks plain HTTP to the application, so Laravel believes that the request was not secure. Configure the balancer as a trusted proxy, and Laravel reads the original scheme from the forwarded headers.

## Log users in and check what they may do
Two questions look alike and are different. **Authentication** asks who you are. **Authorization** asks whether you may do this. Laravel has tools for both, and mixing them up is the source of many security holes.

### Authentication

For a new project, choose a starter kit when you create it. It gives you pages and code for registration, login, password reset and email confirmation. You own this code and can change it. Underneath, it uses a few calls that you should know:

```php
<?php
public function store(Request $request)
{
    $credentials = $request->validate([
        'email' => ['required', 'email'],
        'password' => ['required', 'string'],
    ]);

    if (! Auth::attempt($credentials, $request->boolean('remember'))) {
        throw ValidationException::withMessages([
            'email' => 'These details do not fit any account.',
        ]);
    }
    $request->session()->regenerate();

    return redirect()->intended(route('home'));
}
```

- `Auth::attempt` finds the user by email, compares the password with the stored hash and logs the user in.
- `regenerate` changes the session id, so an id that was planted before the login is useless.
- `intended` sends the user to the page that they first wanted.
- The message does not say whether the email exists.

Limit the attempts with the middleware `throttle` or with `RateLimiter`. Passwords are stored as hashes. With the cast `'password' => 'hashed'` in the model, this happens on its own.

`auth()->user()` or `$request->user()` gives the current user or null. The middleware `auth` sends guests to the login page. A **guard** defines how users are recognized: the default guard `web` uses the session, and API guards use tokens.

### Authorization with policies

A **policy** is a class with one method per action for one model: `php artisan make:policy PostPolicy --model=Post`.

```php
<?php
class PostPolicy
{
    public function before(User $user): ?bool
    {
        return $user->is_admin ? true : null;
    }

    public function view(?User $user, Post $post): bool
    {
        return $post->published_at !== null || $user?->id === $post->user_id;
    }

    public function update(User $user, Post $post): bool
    {
        return $user->id === $post->user_id;
    }
}
```

`before` runs first. `true` allows everything, and `null` means "go on with the normal method". Returning `false` there would forbid everything to everyone who is not an admin. `?User` in `view` lets guests ask as well. Without the question mark, guests are always refused.

Laravel finds the policy by its name. Then ask it wherever something happens:

```php
<?php
public function update(UpdatePostRequest $request, Post $post)
{
    Gate::authorize('update', $post);           // 403 if not allowed
    $post->update($request->validated());

    return redirect()->route('posts.show', $post);
}

Route::put('/posts/{post}', [PostController::class, 'update'])
    ->middleware('can:update,post');

if ($request->user()->can('delete', $post)) { /* ... */ }
```

In Blade, `@can('update', $post)` shows a button only to those who may use it. That is comfort and not protection. The check on the server must exist too.

For rules without a model, define a **gate**: `Gate::define('see-reports', fn (User $user) => $user->team_id === 1);`.

### Lists need rules too

A policy checks one object. For a list, limit the query, so foreign rows are never loaded: `$request->user()->posts()->paginate()`. In an application for many companies, a **global scope** can add `where company_id = ...` to every query of a model. It is comfortable and easy to forget in raw queries and in jobs without a user, so test it.

### Roles

For a few roles, an enum column and policies are enough. If administrators must create roles and rights themselves, use a package for permissions. In the code, still ask for an ability such as `can('update', $post)`, not for a role. Then a change of the roles does not touch your controllers.

### Exercise

Members of a team may see its documents. Only the owner of a document may delete it, and never when it is locked. Write the policy.

### Solution

```php
<?php
class DocumentPolicy
{
    public function view(User $user, Document $document): bool
    {
        return $user->teams()->whereKey($document->team_id)->exists();
    }

    public function delete(User $user, Document $document): Response
    {
        if ($document->locked_at !== null) {
            return Response::deny('The document is locked.');
        }

        return $user->id === $document->owner_id
            ? Response::allow()
            : Response::denyAsNotFound();
    }
}
```

A policy can return a bool or a `Response` with a reason (`Illuminate\Auth\Access\Response`). `denyAsNotFound` answers 404, which does not reveal that the document exists.

### Key points

- Authentication says who you are, and authorization says what you may do.
- Regenerate the session after login and limit the attempts.
- Put rules into policies, and check them on the server for every action.
- Limit lists in the query, because a policy checks only one object.

### Questions

Question: What is the difference between a gate and a policy?
Answer: A gate is a named closure for a rule that does not belong to a model, such as seeing reports. A policy is a class that groups the rules for one model, with a method for each action.

Question: The edit button is hidden with @can. Is the page safe?
Answer: No. Anyone can send the request without the button. The controller, the form request or the route middleware must check the same ability on the server.

Question: How do you make sure that users see only their own invoices, in the list and on the detail page?
Answer: For the list, start the query from the relation, such as $user->invoices(), so other rows are never loaded. For the detail page, check the policy after the model is loaded, or load the invoice through the same relation.

## Eager loading and collections
A page with 40 posts shows the author of each. It is fast on your computer with three test posts and slow in production. The reason is nearly always the same, and every Laravel interview asks about it.

### The N+1 problem

```php
<?php
$posts = Post::latest()->limit(40)->get();

foreach ($posts as $post) {
    echo $post->author->name;
}
```

The first line runs one query. Each round of the loop then loads one author, which is 40 more. This is called **lazy loading**, and the pattern is called **N+1**. Tell Eloquent before the loop what you will need:

```php
<?php
$posts = Post::query()
    ->with(['author:id,name', 'tags'])
    ->withCount('comments')
    ->latest()
    ->paginate(40);
```

`with` is **eager loading**. It runs one more query per relation, `select ... from users where id in (...)`, and connects the results. The number of queries no longer depends on the number of posts. `author:id,name` loads only these columns. The id must be among them, or Eloquent cannot connect the rows.

`withCount` lets the database count. Loading all comments only to write `$post->comments->count()` moves thousands of rows for one number.

More forms that you will need:

- nested relations: `with('comments.author')`
- with conditions: `with(['comments' => fn ($q) => $q->where('spam', false)->latest()])`
- on models that are already loaded: `$posts->load('tags')` or `loadMissing('tags')`

### Find them early

```php
<?php
// AppServiceProvider::boot
Model::shouldBeStrict(! app()->isProduction());
```

Outside production, this throws an exception when code loads a relation lazily, when `fill` drops a field that is not fillable, and when code reads a column that was not loaded. The mistakes then appear in development and in tests. Recent versions can also load missing relations for the whole list automatically, but knowing what your page loads remains your job.

### Collections

`get()` returns a **collection**, an array with many methods. They can be chained:

```php
<?php
$byCity = $orders
    ->where('paid', true)
    ->groupBy('city')
    ->map(fn ($group) => $group->sum('total'))
    ->sortDesc();

$names = $users->pluck('name')->filter()->unique()->values();
[$active, $rest] = $users->partition(fn ($u) => $u->is_active);
$first = $users->firstWhere('email', 'mina@example.com');
$byId = $users->keyBy('id');
```

Collections work in PHP memory, on rows that are already loaded. Query methods with the same names, `where`, `sum`, `count`, work in the database. Look at where `get()` stands: everything after it happens in PHP. `Order::where('paid', true)->sum('total')` returns one number, and `Order::all()->where('paid', true)->sum('total')` loads the whole table first.

After `filter` and `where`, the keys have gaps. Call `values()` before you turn the result into JSON, or it becomes an object.

### Large tables

`all()` and `get()` keep every model in memory. For scripts that touch many rows, work in pieces:

```php
<?php
Order::where('exported', false)->chunkById(500, function ($orders) {
    foreach ($orders as $order) {
        Exporter::write($order);
    }
    Order::whereKey($orders->modelKeys())->update(['exported' => true]);
});

foreach (User::lazyById(1000) as $user) {
    // one model at a time, loaded in groups of 1000
}
```

Use the forms with `ById`. Plain `chunk` uses offsets. If the loop changes the column that the query filters by, rows move up and half of them are skipped.

For lists on a page there are three kinds. `paginate` counts all rows and shows page numbers. `simplePaginate` skips the count. `cursorPaginate` remembers the last row, so it stays fast on page 5,000, but it has no page numbers.

### Exercise

A page lists 25 customers with the name of their account manager, the number of open orders and the date of the last order. Write one query without N+1.

### Solution

```php
<?php
$customers = Customer::query()
    ->with('manager:id,name')
    ->withCount(['orders as open_orders' => fn ($q) => $q->where('status', 'open')])
    ->withMax('orders', 'created_at')
    ->orderBy('name')
    ->paginate(25);
```

`open_orders` is the name of the counted value. `withMax` adds the attribute `orders_max_created_at`. The page needs three queries in total: the count for the pages, the customers with both values, and the managers.

### Key points

- Lazy loading in a loop gives N+1 queries, and `with` reduces them to one per relation.
- `withCount` and `withMax` let the database calculate.
- Methods before `get()` run in the database, and methods after it run in PHP.
- Use `chunkById` or `lazyById` for many rows.

### Questions

Question: How do you find N+1 problems in a Laravel application?
Answer: Switch on strict mode outside production, so lazy loading throws an exception. Look at the list of queries in a debug tool or log. Many equal queries that differ only in the id are the sign. A test can also check the number of queries of a page.

Question: Why is chunkById safer than chunk when you update the rows inside?
Answer: chunk uses an offset. If the update changes the column in the filter, the rows that are done disappear from the result, and the next offset skips rows that were not done yet. chunkById continues after the last id, so nothing is skipped.

Question: What is the difference between $query->where() and $collection->where()?
Answer: The first adds a condition to the SQL, so the database returns only fitting rows. The second filters models that are already in PHP memory. On a large table the second is slow, because everything was loaded before.

## Transactions, events and query scopes
Real applications change several tables at once and react to changes. Eloquent has tools for that. Each of them has a trap that shows up only under load or after a failure.

### Transactions

```php
<?php
$order = DB::transaction(function () use ($cart, $user) {
    $order = $user->orders()->create(['total' => $cart->total()]);
    foreach ($cart->lines as $line) {
        $changed = Product::whereKey($line->product_id)
            ->where('stock', '>=', $line->count)
            ->decrement('stock', $line->count);
        if ($changed === 0) {
            throw new OutOfStock($line->product_id);
        }
        $order->lines()->create($line->only(['product_id', 'count']));
    }

    return $order;
}, attempts: 3);
```

If the closure throws, every change is taken back and the exception goes on. `attempts` runs the closure again after a **deadlock**, when two transactions wait for each other. So the closure must be safe to run twice.

The condition on `stock` is part of the update. Reading the stock first and writing later would let two customers buy the last item. When you must read first and decide in PHP, lock the row:

```php
<?php
DB::transaction(function () use ($id) {
    $account = Account::whereKey($id)->lockForUpdate()->firstOrFail();
    if ($account->balance >= 500) {
        $account->decrement('balance', 500);
    }
});
```

`lockForUpdate` makes other transactions that want the same lock wait until this one ends. It works only inside a transaction.

> Do not send mail or call other services inside a transaction. A rollback cannot take the mail back, and a slow service keeps the locks. Dispatch a job with `afterCommit()`.

### Query scopes

A condition that you use in many places deserves a name:

```php
<?php
class Post extends Model
{
    public function scopePublished(Builder $query): void
    {
        $query->whereNotNull('published_at')->where('published_at', '<=', now());
    }

    public function scopeSearch(Builder $query, ?string $term): void
    {
        $query->when($term, fn ($q) => $q->where('title', 'like', "%$term%"));
    }
}

$posts = Post::published()->search($request->query('q'))->latest()->get();
```

The prefix `scope` is not part of the call. Recent versions also accept a method with the attribute `#[Scope]`. A **global scope** applies to every query of the model, such as the one behind soft deletes. Use it with care, since it is invisible where the query is written.

### Accessors

```php
<?php
protected function fullName(): Attribute
{
    return Attribute::make(
        get: fn () => trim("$this->first_name $this->last_name"),
    );
}
```

`$user->full_name` now works like a column. It exists only in PHP, so you cannot use it in `where`.

### Model events and observers

Eloquent fires events: `creating`, `created`, `updating`, `updated`, `saving`, `saved`, `deleting`, `deleted` and more. The names that end in "ing" run before the write and can stop it. An **observer** collects the handlers in one class.

```php
<?php
class PostObserver implements ShouldHandleEventsAfterCommit
{
    public function updated(Post $post): void
    {
        if ($post->wasChanged('title')) {
            Cache::forget("post:$post->id");
        }
    }
}
```

`isDirty('title')` asks before saving, and `wasChanged` asks after it. The interface makes the observer wait until the transaction is committed.

Two warnings. Queries that change many rows at once, such as `Post::where(...)->update()`, fire **no** events, because no models are loaded. And observers hide behavior: someone writes `save()` and does not know that a mail goes out. Use them for small technical tasks, such as clearing a cache. Put business steps where they can be read, in an action class.

### Exercise

`transfer(Account $from, Account $to, int $cents)` locks both rows. Two transfers in opposite directions at the same moment can block each other. Show how to lock in a safe order.

### Solution

```php
<?php
DB::transaction(function () use ($from, $to, $cents) {
    $accounts = Account::whereKey([$from->id, $to->id])
        ->orderBy('id')
        ->lockForUpdate()
        ->get()
        ->keyBy('id');

    if ($accounts[$from->id]->balance < $cents) {
        throw new NotEnoughMoney();
    }
    $accounts[$from->id]->decrement('balance', $cents);
    $accounts[$to->id]->increment('balance', $cents);
}, attempts: 3);
```

Both transfers now lock the smaller id first, so one waits for the other and no circle can form. The balance is checked on the locked rows and not on the old objects.

### Key points

- `DB::transaction` rolls back on every exception and can try again after a deadlock.
- Put conditions into the update, or lock the row with `lockForUpdate`.
- Bulk updates fire no model events.
- Observers suit small technical tasks, and business steps belong in visible code.

### Questions

Question: An observer clears the cache on update, but after a bulk update the cache is stale. Why?
Answer: An update through the query builder changes the rows with one SQL statement and loads no models, so no events are fired. Clear the cache yourself after such an update, or update the models one by one if there are few.

Question: What does lockForUpdate do, and when does it have no effect?
Answer: It locks the selected rows until the transaction ends, so another transaction that wants to lock or change them must wait. Outside a transaction the lock ends with the statement and protects nothing.

Question: Why should a mail not be sent inside a database transaction?
Answer: The transaction can still roll back, and then the customer has a mail about an order that does not exist. The mail server may also be slow while locks are held. Send it from a job that is dispatched after the commit.
