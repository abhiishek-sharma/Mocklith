---
title: Security, speed and production
level: advanced
---

## Attacks on PHP applications and their defenses
You already know SQL injection, cross-site scripting, request forgery and session fixation from the earlier lessons. This lesson covers the other attacks that PHP code invites, and then the settings that limit the damage when something slips through. All of them share one cause: a value from outside is used as something more powerful than a value, such as a path, a command or a class name.

### Paths and included files

```php
<?php
function template(string $name): string
{
    $pages = ["home" => "home.php", "help" => "help.php"];
    return __DIR__ . "/pages/" . ($pages[$name] ?? "not-found.php");
}

echo basename(template("help")), "\n";
echo basename(template("../../etc/passwd")), "\n";
```

Output:
```text
help.php
not-found.php
```

Code such as `include $_GET["page"] . ".php"` lets a visitor walk through your folders with `../`. This is **path traversal**. If the visitor can also upload a file, including it runs their code. Choose the file from a fixed list, as above. If names must be free, resolve the path with `realpath` and check that the result still starts with your folder and a slash.

### Commands

`exec("convert $file out.png")` with a file called `x; rm -rf data` runs two commands. This is **command injection**. First ask whether a PHP extension can do the job without a shell. If you need a program, pass an array to `proc_open`, which starts it without a shell, or wrap every argument in `escapeshellarg`. Also guard against a value that starts with `-`, because the program may read it as an option.

### Unserialize

`unserialize` turns text back into objects and calls magic methods such as `__wakeup` and `__destruct` on them. With text from an attacker, that can lead through your libraries to running code. Never use it on data from outside, and that includes cookies. Use JSON. If you must read old data, pass `["allowed_classes" => false]`.

### Requests from your server

A feature such as "load a picture from this address" can be pointed at `http://127.0.0.1` or at internal machines. This is **server-side request forgery**, or SSRF. Allow only known hosts if you can. Otherwise allow only `https`, resolve the name, refuse private addresses, connect to the address that you checked, and do not follow redirects without checking them too.

### Access to the data of others

The most common hole today needs no trick at all. The address is `/invoices/17`, and a visitor tries 18. The code loads the invoice and never asks whose it is. Put the owner into the query: `WHERE id = ? AND user_id = ?`. Check rights on the server for each action. Hiding a button protects nothing.

### Random values and comparisons

```php
<?php
$token = bin2hex(random_bytes(16));
echo strlen($token), "\n";

$secret = "shared-secret-for-the-example";
$body = '{"id":7}';
$signature = hash_hmac("sha256", $body, $secret);
var_dump(hash_equals($signature, hash_hmac("sha256", $body, $secret)));
var_dump(hash_equals($signature, hash_hmac("sha256", '{"id":8}', $secret)));
```

Output:
```text
32
bool(true)
bool(false)
```

Use `random_bytes` and `random_int` for tokens, codes and passwords. `rand`, `mt_rand` and `uniqid` can be guessed. An **HMAC** proves that a message comes from someone who knows the secret, and this is how you check webhooks. Compare with `hash_equals`. For encryption, use the `sodium` functions, and do not design your own scheme.

### Settings and headers

| Setting | Why |
|---|---|
| web root is `public/` only | `.env`, `vendor` and logs cannot be downloaded |
| `display_errors = Off`, `log_errors = On` | visitors see no paths or queries |
| `expose_php = Off` | does not announce the version |
| database user with few rights | an injection can do less |
| `Content-Security-Policy` header | limits which scripts a page may run |
| `Strict-Transport-Security` header | the browser uses only HTTPS |
| `X-Content-Type-Options: nosniff` | the browser does not guess file types |

Keep secrets in environment variables or a secret store, not in the code. Run `composer audit` in your pipeline, and use a PHP version that still gets security fixes. Each release gets them for about four years.

### Exercise

Find three problems: `$f = $_GET["f"]; echo "<h1>$f</h1>"; readfile("/var/app/files/" . $f);`

### Solution

The value is printed without escaping, so it allows cross-site scripting. The path accepts `../`, so any file that PHP can read can be downloaded. And nobody checks whether this visitor may read this file. A better design looks the file up in the database by id and owner, takes the stored name from there, and escapes the title on output.

### Key points

- Choose files from a fixed list, and never include a path that a visitor controls.
- Do not call `unserialize` on data from outside, and avoid the shell.
- Check on the server that the record belongs to the user.
- Use `random_bytes`, `hash_equals` and `password_hash`, not your own inventions.

### Questions

Question: Why is unserialize dangerous with user input?
Answer: It creates objects of classes that the attacker names, with properties that the attacker chooses, and PHP then calls their magic methods. Existing library classes can be combined so that this deletes files or runs code. Use JSON for data from outside.

Question: A user changes the id in the address and sees another customer's invoice. What is missing?
Answer: A check that the record belongs to the user. Logging in proves who someone is, not what they may see. Put the owner into the query or check a policy before you return the record.

Question: How do you verify that a webhook really comes from your payment provider?
Answer: The provider signs the body with a shared secret. Compute the HMAC of the raw body with the same secret and compare it with the header by using hash_equals. Also check the time stamp if there is one, so old messages cannot be sent again.

Question: Why should only the public folder be reachable from the web?
Answer: Files such as .env, logs, backups and the vendor folder must never be served. If the web root holds only the entry script and assets, a mistake in the server settings cannot expose them.

## PHP-FPM, OPcache and deployment
Your code works on your computer. On a server, many visitors arrive at once, and a new version must replace the old one without an outage. To set this up, and to explain a slow site, you must know what happens between the browser and your script.

### The path of a request

1. The browser connects to a web server such as nginx.
2. For a file such as an image, nginx answers alone.
3. For everything else, nginx passes the request to **PHP-FPM** over a socket.
4. FPM has a **pool** of worker processes. A free worker takes the request.
5. The worker loads the compiled code, runs it and sends the answer back.
6. The worker clears all variables and waits for the next request.

```nginx
location / {
    try_files $uri /index.php?$query_string;
}
location = /index.php {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root/index.php;
    fastcgi_pass unix:/run/php/php-fpm.sock;
}
```

`try_files` sends every address that is not a real file to `index.php`, the **front controller**. Only this one script can be run from outside.

### How many workers

A worker handles **one** request at a time. If all are busy, new requests wait, even when the CPU has nothing to do. So the pool size decides how many visitors you serve at once.

```ini
pm = dynamic
pm.max_children = 20
pm.start_servers = 5
pm.min_spare_servers = 5
pm.max_spare_servers = 10
pm.max_requests = 1000
request_terminate_timeout = 30s
slowlog = /var/log/php-fpm-slow.log
request_slowlog_timeout = 3s
```

Set `max_children` from memory: the memory that you can give to PHP, divided by what one worker uses. With 2 GB and 80 MB per worker, that is about 25. A larger number lets the server run out of memory, which is much worse than a queue. Also check the database, since each worker may open one connection.

`max_requests` restarts a worker after that many requests, so small leaks do no harm. The slow log writes the stack of each request that takes longer than three seconds. It is the quickest way to learn where a live site hangs.

If the workers wait for a slow outside service, more workers help only a little. Set timeouts, cache the answers, or move the call into a **queue**, where a separate long-running script does it after the answer has been sent.

### OPcache

PHP turns source code into instructions, the **opcodes**, before it runs them. **OPcache** keeps them in memory that all workers share, so files are parsed once and not at every request. It must be on in production.

```ini
opcache.enable = 1
opcache.memory_consumption = 192
opcache.max_accelerated_files = 20000
opcache.validate_timestamps = 0
```

With `validate_timestamps = 0`, PHP no longer checks whether a file has changed. That saves disk access, but after a deployment you must reload FPM, or the old code keeps running. The **JIT** goes one step further and turns hot opcodes into machine code. It helps with heavy calculation and does little for typical web pages, which mostly wait for the database.

### Deploy without an outage

A common method keeps every release in its own folder:

```bash
release=/srv/app/releases/$(date +%Y%m%d%H%M%S)
git clone --depth 1 --branch main "$REPO" "$release"
cd "$release"
composer install --no-dev --classmap-authoritative --no-interaction
ln -s /srv/app/shared/.env .env
php bin/migrate.php
ln -sfn "$release" /srv/app/current
sudo systemctl reload php8.3-fpm
```

The web server points at `current`. Switching the link takes one moment, and going back means pointing it at the previous folder. A **reload** lets running requests finish. Workers of a queue must be restarted too, because they keep the old code in memory.

With containers the idea is the same: you build an image with the code and the packages inside, and replace the running containers one by one.

For a short time, old and new code run side by side. So change the database in steps that both versions can live with. Add a column first, deploy the code that uses it, and remove the old column in a later release.

### Other ways to run PHP

Servers such as FrankenPHP, RoadRunner and Swoole can keep the application in memory between requests. That saves the start of the framework at each request. The price is that static variables and objects now survive, so one visitor's data can leak into the next request if the code is careless. Measure first whether the start is really what costs you time.

### Exercise

A server has 4 GB for PHP. Each worker uses about 100 MB. The database accepts 100 connections, and there are three such servers. Choose `max_children` and explain.

### Solution

Memory allows about 40 workers per server. Three servers with 40 workers could open 120 connections, which is more than the database allows. So choose about 30, which gives 90, and leaves some connections for queue workers and administration. If you need more, put a connection pooler in front of the database.

### Key points

- One FPM worker handles one request at a time, and memory limits the number of workers.
- OPcache keeps compiled code in shared memory. Without file checks, reload FPM at each deployment.
- Idle CPU and waiting requests mean that the workers wait for something slow.
- Switch releases with a link or by replacing containers, and keep database changes compatible with the old code.

### Questions

Question: Requests are waiting although the server's CPU is almost idle. How can PHP-FPM explain this?
Answer: Each worker handles one request at a time. If every worker is waiting for a slow database or outside service, no worker is free for new requests. Make the slow calls faster, give them timeouts or move them to a queue before you add workers.

Question: You deployed new code, but visitors still get the old behavior. What is the likely cause?
Answer: OPcache still holds the old compiled files because validate_timestamps is off. Reload PHP-FPM as a step of the deployment. Long-running queue workers also need a restart.

Question: How do you choose pm.max_children?
Answer: Divide the memory that PHP may use by the memory of one worker, and check that the database can take the resulting number of connections. Too many workers push the server out of memory, which is worse than a short queue.

Question: Does the JIT make a typical web application much faster?
Answer: Usually not. It speeds up calculation in PHP itself. Most web requests spend their time waiting for the database and other services, so queries, caching and OPcache matter more.

## Debugging and performance work
A page takes four seconds. A beginner starts to rewrite loops. An experienced developer first finds out where the four seconds go. This lesson shows how to look into a running program, both for wrong results and for slow ones.

### Find a wrong result

Start with the message. A PHP error names the type, the file, the line and, for an exception, the **stack trace**: the chain of calls that led there. Read the trace from the top and stop at the first line in your own code.

```php
<?php
function price(array $row): int
{
    return $row["price"]
        ?? throw new LogicException("No price: " . json_encode($row));
}

function sum(array $rows): int
{
    return array_sum(array_map(price(...), $rows));
}

try {
    sum([["price" => 5], ["prise" => 7]]);
} catch (LogicException $e) {
    echo $e->getMessage(), "\n";
    foreach ($e->getTrace() as $frame) {
        echo $frame["function"], "\n";
    }
}
```

Output:
```text
No price: {"prise":7}
price
array_map
sum
```

The message contains the bad row, so the typing mistake in the key is visible at once. Good messages save hours.

For anything harder, use **Xdebug**. It connects PHP to your editor. You set a **breakpoint** on a line, load the page, and the program stops there, so you can look at all variables and go on step by step. Xdebug makes PHP much slower, so never install it on a production server.

### Logs

On a live site, logs are your eyes. Use a logger that follows PSR-3, such as Monolog, and pass the values as data, not inside the text:

```php
<?php
$logger->error("Payment refused", [
    "order_id" => $order->id,
    "reason" => $result->reason,
    "exception" => $e,
]);
```

Now you can search by `order_id`. Give each request an id and write it in every line, so you can follow one request through several services. Never log passwords, tokens or card data.

### Find the slow part

Ask in this order, because the causes are common in this order:

1. **Queries.** How many run, and how long does each take? Dozens of similar queries mean an N+1 problem. A single slow one usually needs an index.
2. **Outside calls.** Mail, payment and other services take tenths of a second or more.
3. **PHP itself.** Only then look at loops and functions.

A **profiler** measures this for you. Xdebug has a profile mode for development. Excimer, SPX, Tideways and Blackfire can work with little overhead. They show time per function, often as a flame graph, in which wide bars cost the most time. For one piece of code, `hrtime(true)` gives the time in nanoseconds.

### Reduce the work

A cache keeps the result of expensive work. The usual pattern is **cache aside**: look in the cache, compute if it is missing, store with a lifetime.

```php
<?php
final class ArrayCache
{
    private array $items = [];

    public function __construct(private Closure $now) {}

    public function remember(string $key, int $seconds, callable $make): mixed
    {
        $item = $this->items[$key] ?? null;
        if ($item !== null && $item["until"] > ($this->now)()) {
            return $item["value"];
        }
        $value = $make();
        $until = ($this->now)() + $seconds;
        $this->items[$key] = ["value" => $value, "until" => $until];
        return $value;
    }
}

$time = 100;
$cache = new ArrayCache(function () use (&$time): int { return $time; });
$load = function (): string { echo "query\n"; return "rates"; };

$cache->remember("rates", 60, $load);
$cache->remember("rates", 60, $load);
$time = 161;
echo $cache->remember("rates", 60, $load), "\n";
```

Output:
```text
query
query
rates
```

Three calls ran the expensive part twice: once at the start and once after the lifetime was over. This class lives for one request only. In production the same pattern uses **APCu**, memory shared by the workers of one server, or **Redis**, shared by all servers. The hard part is stale data. Choose a lifetime that the business accepts, and delete the key when the data changes.

Other wins, in rough order of value:

- Send less: pages with a limit, only the columns you need, compressed answers.
- Let browsers and proxies cache with `Cache-Control` and `ETag` headers.
- Move work out of the request into a queue.
- Turn on OPcache and use a recent PHP version.
- Inside PHP, replace `in_array` in loops with keys and `isset`, and build large strings in an array with `implode` at the end.

Changing `"` to `'` or `foreach` to `for` gains nothing that anyone can measure. Leave readable code alone.

### Exercise

A product list takes 1.8 seconds. The profile shows 121 queries that take 1.5 seconds together, one call to an exchange rate service with 200 ms, and 100 ms of PHP. What do you do first, second and third?

### Solution

First remove the 121 queries. The number suggests one query for the list and two or three per product, so load the related rows with a join or with `IN (...)`. That may save more than a second. Second, cache the exchange rates for some minutes, since they do not change with each visit. Then measure again. The PHP part is not worth work at 100 ms.

### Key points

- Read the first line of the stack trace that is in your own code.
- Measure before you change anything: queries first, then outside calls, then PHP.
- Cache aside means look, compute, store with a lifetime. Delete the key when the data changes.
- Xdebug belongs on your machine and never on a production server.

### Questions

Question: A page is slow. Describe how you find the reason.
Answer: Measure first with a profiler or timing in the logs. Look at the number and time of the queries, then at calls to other services, then at PHP functions. Fix the largest part, measure again, and stop when the target is met.

Question: What is the difference between APCu and OPcache?
Answer: OPcache stores the compiled code of your PHP files and works by itself. APCu is a key-value store for your own data in the shared memory of one server, which you read and write in code.

Question: What is an N+1 query problem?
Answer: One query loads a list, and then the code runs one more query for each item, for example to get its category. The number of queries grows with the list. Load the related rows with a join or one IN query.

Question: Why should log messages carry data in a context array?
Answer: The text stays the same for each event, so you can group and count it, and the values can be searched as fields, such as all errors for one order. Values inside the text make both harder.
