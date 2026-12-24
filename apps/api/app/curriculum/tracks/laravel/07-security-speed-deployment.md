---
title: Security, speed and deployment
level: advanced
---

## Keep a Laravel application secure
Laravel protects you against many attacks without any work: it escapes output, uses prepared statements, checks CSRF tokens and hashes passwords. Applications are still broken into, because developers step outside these paths without noticing. This lesson lists the places where that happens.

### Where the protection ends

| Laravel protects | You lose it with |
|---|---|
| SQL injection through bindings | `whereRaw("name = '$name'")`, `DB::raw($input)`, `orderByRaw($input)` |
| cross-site scripting through `{{ }}` | `{!! $input !!}`, `javascript:` addresses in links |
| mass assignment through `$fillable` | `forceFill($request->all())`, an open `$guarded` |
| CSRF through the web group | exceptions that are too wide, changes by GET |
| hidden columns through `$hidden` | returning models from an API, `toArray()` in logs |

Raw parts of a query accept bindings too:

```php
<?php
// Wrong: the input becomes part of the query
Order::whereRaw("lower(city) = '{$request->city}'")->get();

// Right: the input stays a value
Order::whereRaw('lower(city) = ?', [strtolower($request->city)])->get();

$sort = $request->validate([
    'sort' => ['sometimes', Rule::in(['name', 'created_at'])],
])['sort'] ?? 'name';
Order::orderBy($sort)->get();
```

Column names cannot be bound, so check them against a list. Some Eloquent methods quote a column name for you, but the visitor could still sort or filter by a column that you meant to keep private.

### Broken access control

This is the most common serious hole. The route has `auth`, and the developer thinks that this is enough. But every logged-in user can change the id in the address. For each action ask: who may do this **with this row**? Then answer it in a policy, and write the test with the wrong user.

Pay special attention to ids inside the body. `'project_id' => ['exists:projects,id']` accepts projects of other companies. Limit the rule:

```php
<?php
$rules = [
    'project_id' => [
        'required',
        Rule::exists('projects', 'id')->where('company_id', $user->company_id),
    ],
];
```

The same holds for downloads, exports, websocket channels and routes for administrators.

### Secrets

- `APP_KEY` encrypts cookies and values. If it leaks, change it at once. The setting `APP_PREVIOUS_KEYS` lets old values still be read during a change.
- `APP_DEBUG=false` in production, always. The debug page shows the environment, queries and code.
- Tools such as Telescope and Horizon have pages. Protect them with their gates, and do not install Telescope in production without need.
- Sensitive columns, such as tokens for other services, can use the cast `'encrypted'`.

### Files and addresses

Check uploads with `mimes` or `mimetypes` and a size, store them with a random name on a private disk, and send them with a policy check. SVG files can contain scripts, so do not show uploaded ones directly.

If a feature loads an address from the user, a visitor can point it at your internal network. Allow only known hosts, or check that the name does not lead to a private address.

A **signed URL** proves that you made the link: `URL::temporarySignedRoute('unsubscribe', now()->addDays(7), ['user' => $user])`. The middleware `signed` refuses changed or expired links. It is right for "unsubscribe" links in mails. It replaces no login for sensitive data, since anyone with the link can open it.

### Slow down attackers

Put rate limits on login, password reset, registration, search and everything that costs money, such as sending SMS. Use two keys for a login: the account together with the address, and the address alone. Offer a second factor. Send the headers `Strict-Transport-Security` and `Content-Security-Policy` from a middleware or the web server.

### Dependencies

Run `composer audit` and `npm audit` in the pipeline. Update Laravel regularly, since each major version gets security fixes for a limited time only.

### Exercise

Find the problems: `Route::get('/users/{user}/delete', fn (User $user) => $user->delete())->middleware('auth');`

### Solution

- It changes data with GET. A link, a preview or an image tag on another page can trigger it, and CSRF protection does not cover GET. Use DELETE.
- Any logged-in user can delete any account. It needs a policy, for example `->can('delete', 'user')`.
- The route returns the result of `delete()` instead of a redirect with a message.

Deleting an account should also ask for the password again, which the middleware `password.confirm` does.

### Key points

- Raw queries, `{!! !!}` and `$request->all()` are the places where the built-in protection ends.
- `auth` says who the user is. A policy must say whether this row is theirs.
- `exists` rules need a condition for the tenant or owner.
- Never run production with `APP_DEBUG=true`.

### Questions

Question: Laravel uses prepared statements. Can you still have SQL injection?
Answer: Yes, when input is joined into raw parts such as whereRaw or DB::raw, or used as a column name. Pass values as bindings in the second argument, and choose column names from a fixed list.

Question: What is a signed URL, and when would you use one?
Answer: It is a link with a signature made from the application key, so Laravel can detect any change, and it can have an end time. Use it for links in mails, such as unsubscribe or confirm. It does not identify the person who opens it.

Question: An exists rule passes, but a user has attached a project of another company. What went wrong?
Answer: The rule only checks that the row exists somewhere in the table. It needs a condition on the company of the user, and the same check belongs in the policy of the action.

## Find and remove slowness
Speed problems in Laravel applications have a typical order: too many queries, missing indexes, work that should be in a queue, missing caches and, last, the framework itself. Work in this order, and measure before and after.

### Measure

In development, a debug toolbar or Telescope shows the queries of each page, with time and origin. In production, use **Pulse**, which shows slow requests, slow queries and busy jobs, or a monitoring service. A small guard in the code also helps:

```php
<?php
// AppServiceProvider::boot
DB::whenQueryingForLongerThan(500, function (Connection $connection) {
    Log::warning('Slow request', [
        'url' => request()->path(),
        'ms' => $connection->totalQueryDuration(),
    ]);
});
```

It calls your function when all queries of one request together take more than half a second.

### Queries

1. **Count them.** Remove N+1 with `with` and `withCount`.
2. **Look at the slow ones** with `EXPLAIN`: `Post::where(...)->explain()->dd()`. Add an index for the columns in `where` and `orderBy`. For `where user_id = ? order by created_at desc`, one index on both columns, in this order, serves both parts.
3. **Read less.** Select only the needed columns when rows are wide, and page through lists.
4. **Avoid functions on columns.** `whereDate('created_at', $day)` applies a function to every row and often cannot use the index. `whereBetween('created_at', [$start, $end])` can.

### Production caches

```bash
php artisan optimize
composer install --no-dev --classmap-authoritative
```

`optimize` stores the configuration, routes, events and compiled views in files. Run it on every deployment, after the new code and the environment are in place. If a new route is missing in production, an old route cache is the usual reason, and `optimize:clear` removes all of them. Never run it in development, or your changes seem to have no effect.

### Cache results

Cache what is read often and changes seldom: menus, settings, totals. Cache data for one user only with the user id in the key, or people will see the data of others. For public pages, a CDN or the web server can keep the whole page.

### Octane and state that stays

Under PHP-FPM, each request builds the application again. **Octane** starts it once with a server such as FrankenPHP, Swoole or RoadRunner and keeps it in memory. That saves the bootstrap time. But everything that you store in a static property or a singleton now survives the request:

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

Three kinds of mistakes appear with Octane: data of one visitor in the page of another, a singleton that keeps the first request object, and a static array that grows until memory is full. Queue workers live long as well, so the same rules apply there. Start workers with `--max-requests`, so that they are replaced from time to time.

Before you choose Octane, look at the numbers. If a page needs 400 ms and 350 ms are queries, a faster bootstrap changes almost nothing.

### More servers

A Laravel application can run on many servers if no state is on their disks. Move sessions, cache and queues to Redis or the database, and files to S3 or a similar service. Then add a load balancer. The database becomes the next limit: use read replicas, which Laravel supports with `read` and `write` hosts in the config. With `sticky`, a request that has written something reads from the main server, so users see their own changes.

### Exercise

A dashboard needs 2.4 seconds: 3 queries of 700 ms that count orders per month for the last year, and 40 queries of 5 ms that load product names. What do you do?

### Solution

The 40 small queries are an N+1 problem worth 200 ms, and `with('product:id,name')` removes them. The three large ones are the real cost. Check with `EXPLAIN` whether an index on `created_at` is used, and combine them into one query with `groupBy` if they read the same rows. Months in the past do not change, so store their totals in a table or cache them for long, and calculate only the current month.

### Key points

- Order of work: number of queries, indexes, queues, caches, then the framework.
- `php artisan optimize` belongs in every deployment and never in development.
- A function on a column often prevents the use of an index.
- Octane and workers keep state, so use `scoped` and avoid static data.

### Questions

Question: An app that was safe under PHP-FPM shows the data of another customer under Octane. What would you search for?
Answer: Search for state that survives a request, such as static properties and singletons that store a user, tenant or request. Under PHP-FPM this memory is cleared after each request, but Octane keeps it.

Question: Why may whereDate be slow on a large table?
Answer: It applies a date function to the column of each row, so a normal index on the column often cannot be used. A range with whereBetween on the plain column gives the same result and can use the index.

Question: What must you change before running the application on several servers?
Answer: Nothing may depend on the disk or memory of one server. Put sessions, cache and queues into a shared store, files on a shared disk, make scheduled tasks run on one server only, and trust the load balancer as a proxy.

## Deploy and operate the application
A deployment replaces running code with new code while people use the site. The steps are always the same, whether a service does them for you, you write a script, or you build containers.

### The steps

```bash
composer install --no-dev --classmap-authoritative --no-interaction
npm ci && npm run build
php artisan migrate --force
php artisan optimize
php artisan queue:restart
sudo systemctl reload php8.4-fpm
```

- `npm run build` creates CSS and JavaScript with a hash in the file names, so browsers load new files at once. It is best done in the pipeline and not on the server.
- `--force` is needed, because `migrate` asks for confirmation in production.
- `queue:restart` lets the workers end their current job and stop. A process manager starts them with the new code. Use `horizon:terminate` if you use Horizon, and `octane:reload` for Octane.
- The reload empties OPcache, which otherwise keeps the old code.

Put each release into its own folder and switch a link at the end, or replace containers one by one. Then no visitor sees a half-copied application, and going back is quick. Folders that must survive, such as `storage`, are shared between the releases.

### Containers

One image can run in several roles, only the command differs:

| Role | Command |
|---|---|
| web | FrankenPHP, or nginx with PHP-FPM |
| worker | `php artisan queue:work --max-time=3600` |
| scheduler | `php artisan schedule:work` |
| release task | `php artisan migrate --force`, once per deployment |

Do not run `migrate` in the start command of the web container. With three containers, three would start it at the same time. `--isolated` takes a lock and helps if you cannot avoid it. Build the config cache when the container **starts**, because the environment variables are not known when the image is built.

### Change the database without an outage

Old and new code run side by side for a while. A migration must suit both.

To rename `name` to `full_name`:

1. Add the new column, nullable. Deploy code that writes both and reads the old one.
2. Copy the old values in groups, from a command or a job.
3. Deploy code that reads and writes only the new column.
4. In a later release, drop the old column.

It is four small steps instead of one, and at no point does anything break. On large tables, use the options of your database for changes without a long lock, and set a lock timeout, so a migration gives up quickly and does not block the site.

### Know what is going on

- `/up` is the health address of the skeleton. Load balancers use it.
- Logs go to `stderr` in containers, with one JSON object per line, so a log service can search them.
- `Log::withContext(['request_id' => $id])` or the `Context` facade adds values to every line. `Context` also travels into queued jobs.
- An error tracker collects exceptions with the user, the address and the release.
- Watch the length of the queue and the age of the oldest job, not only whether workers run.
- Alert on what users feel: the share of failed requests and the slowest five percent of responses.

`php artisan down --secret="..."` shows a maintenance page to everyone except you. `php artisan up` ends it. With the steps above you will rarely need it.

### Backups

Copy the database every day and store it in another place and account. Restore a copy into a test system now and then. A backup that nobody has restored is only a hope.

### Exercise

After a deployment, the site works, but mails still have the old text, and a new route gives 404. Explain both.

### Solution

Mails are sent by queue workers. They still run the old code, because nobody called `queue:restart`. The route is missing because `routes` were cached in the release before and the cache was not rebuilt. Run `php artisan optimize` and `php artisan queue:restart`, and add both to the deployment script.

### Key points

- Build, migrate, optimize, restart workers and reload PHP, in this order.
- Database changes go in small steps that old and new code can both live with.
- Run migrations once per deployment, and not from every container.
- Watch the queue, the errors and the response times.

### Questions

Question: Which steps belong in a Laravel deployment?
Answer: Install packages without the development ones, build the assets, run the migrations with --force, rebuild the caches with optimize, restart the queue workers and reload PHP-FPM or Octane. Switch to the new release only when it is complete, so you can go back quickly.

Question: How do you rename a column without downtime?
Answer: Add the new column, write to both, copy the old data in groups, switch reads to the new column and drop the old one in a later release. At each step the running code and the table fit together.

Question: Why should the config cache not be built into the container image?
Answer: The cache stores the values of the environment at the moment when it is built. In the image build, the production variables are not there, so the application would run with wrong or empty settings. Build the cache when the container starts.
