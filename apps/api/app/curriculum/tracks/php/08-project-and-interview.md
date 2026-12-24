---
title: Project and interview preparation
level: advanced
---

## Project part 1: the core of a link shortener
You will build a small service that turns long addresses into short ones and counts visits. It has everything a real PHP service has: rules, a database, routing, errors and tests, and no framework. Doing it once by hand makes every framework easier to understand.

### Decide what it does

- `POST /links` with a JSON body `{"url": "https://..."}` creates a link and answers 201 with its code.
- `GET /{code}` redirects to the long address and counts the visit.
- `GET /links/{code}` shows the address and the number of visits.
- A bad address gives 422, and an unknown code gives 404.

### Split it into parts

```text
public/index.php          the only file that the web server runs
src/Link.php              the data and its rules
src/LinkStore.php         interface for storing links
src/SqlLinkStore.php      the store with PDO
src/Shortener.php         what the service can do
src/Http/Router.php       connects addresses with code
tests/                    tests
```

Each part knows only the parts below it. `Shortener` knows nothing about HTTP, so you can use it from a console script too. It asks for a `LinkStore`, an interface, so a test can replace the database.

### The core

```php
<?php
declare(strict_types=1);

final class InvalidUrl extends DomainException {}
final class LinkNotFound extends DomainException {}

final readonly class Link
{
    public function __construct(
        public string $code,
        public string $url,
        public int $visits = 0,
    ) {}
}

interface LinkStore
{
    public function add(Link $link): bool;
    public function find(string $code): ?Link;
    public function countVisit(string $code): void;
}

final readonly class Shortener
{
    /** @param Closure(): string $newCode */
    public function __construct(
        private LinkStore $store,
        private Closure $newCode,
    ) {}

    public function shorten(string $url): Link
    {
        $scheme = parse_url($url, PHP_URL_SCHEME);
        if (!filter_var($url, FILTER_VALIDATE_URL) || $scheme !== "https") {
            throw new InvalidUrl("Send a complete https address");
        }
        for ($try = 0; $try < 5; $try++) {
            $link = new Link(($this->newCode)(), $url);
            if ($this->store->add($link)) {
                return $link;
            }
        }
        throw new RuntimeException("No free code found");
    }

    public function visit(string $code): Link
    {
        $link = $this->store->find($code) ?? throw new LinkNotFound($code);
        $this->store->countVisit($code);
        return $link;
    }
}
```

Look at the decisions in this code.

- The scheme is checked, so nobody can store a `javascript:` address that would run in the visitor's browser.
- `add` returns `false` if the code is taken. The service then tries another one. It does **not** ask first whether the code is free, because two requests could ask at the same moment. The unique index in the database decides.
- The code generator comes from outside. In production it is random, and in a test it is a fixed list.

### The store with SQL

```php
<?php
final readonly class SqlLinkStore implements LinkStore
{
    public function __construct(private PDO $db) {}

    public function add(Link $link): bool
    {
        $insert = $this->db->prepare(
            "INSERT INTO links (code, url, visits) VALUES (?, ?, 0)
             ON CONFLICT (code) DO NOTHING"
        );
        $insert->execute([$link->code, $link->url]);
        return $insert->rowCount() === 1;
    }

    public function find(string $code): ?Link
    {
        $select = $this->db->prepare(
            "SELECT code, url, visits FROM links WHERE code = ?"
        );
        $select->execute([$code]);
        $row = $select->fetch(PDO::FETCH_ASSOC);
        return $row ? new Link(...$row) : null;
    }

    public function countVisit(string $code): void
    {
        $this->db->prepare("UPDATE links SET visits = visits + 1 WHERE code = ?")
            ->execute([$code]);
    }
}
```

`ON CONFLICT` works in SQLite and PostgreSQL. In MySQL you write `INSERT IGNORE` or catch the exception for the duplicate key. `visits = visits + 1` lets the database add, so no visit is lost when two arrive together. `new Link(...$row)` spreads the row into named arguments, because its keys are strings.

### Test the core without a database

```php
<?php
interface Store { public function add(string $code, string $url): bool; }

final class MemoryStore implements Store
{
    public array $links = [];

    public function add(string $code, string $url): bool
    {
        if (isset($this->links[$code])) {
            return false;
        }
        $this->links[$code] = $url;
        return true;
    }
}

function shorten(Store $store, Closure $newCode, string $url): string
{
    do {
        $code = $newCode();
    } while (!$store->add($code, $url));
    return $code;
}

$codes = ["aaa", "aaa", "bbb"];
$next = function () use (&$codes): string { return array_shift($codes); };
$store = new MemoryStore();
echo shorten($store, $next, "https://example.com/1"), "\n";
echo shorten($store, $next, "https://example.com/2"), "\n";
echo count($store->links), " links\n";
```

Output:
```text
aaa
bbb
2 links
```

This shortened version shows the idea of the test. The generator gives `aaa` twice on purpose, and the service must recover. With real random codes you could never test this case.

### Exercise

Write the production generator `randomCode(int $length): string`. It uses the characters a to z and 2 to 9 without `l`, and it must not be predictable.

### Solution

```php
<?php
function randomCode(int $length): string
{
    $alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
    $code = "";
    for ($i = 0; $i < $length; $i++) {
        $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    return $code;
}

echo strlen(randomCode(7)), "\n";
var_dump(preg_match('/^[a-km-z2-9]{7}$/', randomCode(7)) === 1);
```

Output:
```text
7
bool(true)
```

`random_int` cannot be guessed, and `rand` could. With 33 characters and 7 places there are more than 42 billion codes, so a collision is rare, and the loop handles it.

### Key points

- Keep the rules free of HTTP and SQL, and let them ask for interfaces.
- Let a unique index decide about duplicates, not a check before the insert.
- Pass in randomness and time, so tests can control them.

### Questions

Question: Why does the service not check first whether a code is free?
Answer: Two requests can check at the same moment, both see a free code and both insert it. The unique index is the only safe judge, so the code inserts, looks at the result and tries again with another code.

Question: What is gained by putting an interface between the service and the database?
Answer: The rules can be tested with a simple store in memory, quickly and without setup. The storage can also change later without touching the rules. The cost is one more file, which is worth it at borders such as the database, mail or payment.

Question: Why is visits = visits + 1 in SQL better than reading, adding and writing in PHP?
Answer: The database does it in one step on the current value. If PHP reads and writes separately, two requests can read the same number, and one visit is lost.

## Project part 2: routing, errors and the front controller
The core works. Now connect it to HTTP. You need three things: a router that finds the right code for an address, one place that turns exceptions into answers, and the front controller that builds everything.

### A request object and a response object

Reading `$_SERVER` everywhere makes code hard to test. Put what you need into a small object once, at the edge.

```php
<?php
declare(strict_types=1);

final readonly class Request
{
    public function __construct(
        public string $method,
        public string $path,
        public string $body = "",
    ) {}

    public function json(): array
    {
        $data = json_decode($this->body, true, flags: JSON_THROW_ON_ERROR);
        return is_array($data) ? $data : [];
    }
}

final readonly class Response
{
    public function __construct(
        public int $status,
        public array $data = [],
        public array $headers = [],
    ) {}
}

final class Router
{
    private array $routes = [];

    public function add(string $method, string $pattern, Closure $action): void
    {
        $regex = preg_replace('/\{(\w+)\}/', '(?<$1>[^/]+)', $pattern);
        $this->routes[] = [$method, "#^$regex$#", $action];
    }

    public function handle(Request $request): Response
    {
        $allowed = [];
        foreach ($this->routes as [$method, $regex, $action]) {
            if (!preg_match($regex, $request->path, $match)) {
                continue;
            }
            if ($method === $request->method) {
                $names = array_filter($match, "is_string", ARRAY_FILTER_USE_KEY);
                return $action($request, ...$names);
            }
            $allowed[] = $method;
        }
        return $allowed === []
            ? new Response(404, ["error" => "Not found"])
            : new Response(405, headers: ["Allow" => implode(", ", $allowed)]);
    }
}

$router = new Router();
$router->add("GET", "/links/{code}", fn (Request $r, string $code) =>
    new Response(200, ["code" => $code]));
$router->add("POST", "/links", fn (Request $r) =>
    new Response(201, ["url" => $r->json()["url"]]));

$tests = [
    new Request("GET", "/links/abc"),
    new Request("POST", "/links", '{"url":"https://example.com"}'),
    new Request("DELETE", "/links"),
    new Request("GET", "/nothing/here"),
];
foreach ($tests as $request) {
    $response = $router->handle($request);
    echo $response->status, " ";
    echo json_encode($response->data, JSON_UNESCAPED_SLASHES), "\n";
}
```

Output:
```text
200 {"code":"abc"}
201 {"url":"https://example.com"}
405 []
404 {"error":"Not found"}
```

`{code}` in a pattern becomes a named group of a regular expression. The matches hold each group twice, once by number and once by name, so the filter keeps the names. `...$names` passes them as named arguments. An address that exists with another method gets 405 and the header `Allow`, as HTTP asks. The whole router can be tested without a web server, because a request is only an object.

### Turn exceptions into answers

The core throws `InvalidUrl` and `LinkNotFound`. It knows nothing about status codes. One function at the edge does the translation:

```php
<?php
function safely(callable $handle, Request $request, callable $log): Response
{
    try {
        return $handle($request);
    } catch (JsonException) {
        return new Response(400, ["error" => "The body is not valid JSON"]);
    } catch (InvalidUrl $e) {
        return new Response(422, ["error" => $e->getMessage()]);
    } catch (LinkNotFound) {
        return new Response(404, ["error" => "Unknown code"]);
    } catch (Throwable $e) {
        $log($e);
        return new Response(500, ["error" => "Something went wrong"]);
    }
}
```

The last `catch` is the safety net: write everything to the log, and tell the client nothing about the inside.

### The front controller

```php
<?php
// public/index.php
declare(strict_types=1);

require __DIR__ . "/../vendor/autoload.php";

$db = new PDO(getenv("DATABASE_DSN"), getenv("DB_USER"), getenv("DB_PASSWORD"));
$shortener = new Shortener(new SqlLinkStore($db), fn () => randomCode(7));
$router = new Router();

$router->add("POST", "/links", function (Request $r) use ($shortener): Response {
    $link = $shortener->shorten((string) ($r->json()["url"] ?? ""));
    return new Response(201, ["code" => $link->code]);
});
$visit = function (Request $r, string $code) use ($shortener): Response {
    $link = $shortener->visit($code);
    return new Response(302, headers: ["Location" => $link->url]);
};
$router->add("GET", "/{code}", $visit);

$request = new Request(
    $_SERVER["REQUEST_METHOD"],
    parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH) ?: "/",
    file_get_contents("php://input"),
);
$log = fn (Throwable $e) => error_log((string) $e);
$response = safely($router->handle(...), $request, $log);

http_response_code($response->status);
foreach ($response->headers as $name => $value) {
    header("$name: $value");
}
if ($response->data !== []) {
    header("Content-Type: application/json");
    echo json_encode($response->data);
}
```

This file is the only place that knows all parts. It is called the **composition root**. The status is 302 and not 301, because browsers remember a 301 and would then skip your server, so no later visit would be counted.

Try it with `php -S localhost:8000 public/index.php`, and send `curl -d '{"url":"https://example.com/a"}' localhost:8000/links` from another terminal.

### What is still missing for production

- a rate limit for creating links, and a check of addresses against known bad sites
- an index and a unique constraint on `code`, created by a migration
- a health address for the load balancer, logs with a request id, and metrics
- tests of the whole path with a real database in the pipeline
- if there are many visits, counting them in Redis and saving the totals now and then

### Exercise

`GET /links/{code}` should show the address and the visits **without** counting a visit. The class `Shortener` has only `visit`. Add what is missing and register the route.

### Solution

Add a method to `Shortener` that finds a link and throws if it is unknown. `visit` can then use it too.

```php
<?php
// in Shortener
public function show(string $code): Link
{
    return $this->store->find($code) ?? throw new LinkNotFound($code);
}

// in public/index.php
$show = function (Request $r, string $code) use ($shortener): Response {
    $link = $shortener->show($code);
    return new Response(200, ["url" => $link->url, "visits" => $link->visits]);
};
$router->add("GET", "/links/{code}", $show);
```

The translation of `LinkNotFound` into 404 already works, because it sits in one place for all routes.

### Key points

- Read the superglobals once, at the edge, and pass a request object inward.
- The core throws exceptions with meaning, and one place turns them into status codes.
- The front controller is the only file that creates and connects the parts.

### Questions

Question: What is a front controller?
Answer: It is a single entry script, usually public/index.php, that receives every request that is not a real file. It loads the autoloader, builds the application and passes the request to a router. That gives one place for errors, sessions and security.

Question: Why should the core classes not send HTTP status codes?
Answer: They could then be used only from the web. If they throw exceptions with a clear meaning, a console command, a queue job and a controller can each react in their own way, and tests need no HTTP.

Question: Why does a link shortener that counts visits use 302 and not 301?
Answer: A 301 is permanent, so browsers may remember it and go directly to the target next time. The server would no longer see these visits. It could also not change the target later.

## Tricky PHP questions
Interviews for PHP often include short pieces of code with the question "what does this print?". They test whether you know the rules or only your habits. Read each program, decide on an answer, and only then look at the output.

### Comparison and conversion

```php
<?php
var_dump("abc" == 0);
var_dump("1" == "01");
var_dump(100 == "1e2");
var_dump(null == 0, null === 0);
var_dump([] == false);
var_dump((int) "1e3");
var_dump("10" + 5 . "5");
```

Output:
```text
bool(false)
bool(true)
bool(true)
bool(true)
bool(false)
bool(true)
int(1000)
string(3) "155"
```

- Since PHP 8, a number and a word are compared as text, so `"abc" == 0` is false.
- Two numeric strings are compared as numbers, so `"1" == "01"` is true.
- `(int) "1e3"` understands the exponent and gives 1000.
- In PHP 8, `+` binds more strongly than `.`, so the last line calculates 15 and then joins "5".

### Increment and assignment

```php
<?php
$i = 5;
echo $i++ + ++$i, "\n";

$a = "z";
$a++;
echo $a, "\n";

$x = ["a" => 1];
$y = $x;
$y["a"]++;
echo $x["a"], "\n";
echo true ? "yes" : (false ? "a" : "b"), "\n";
```

Output:
```text
12
aa
1
yes
```

`$i++` gives 5 and then raises `$i` to 6. `++$i` raises it to 7 and gives 7, so the sum is 12. A good candidate adds that nobody should write such a line. `++` on a letter goes on like the columns of a spreadsheet, so `z` becomes `aa`. Recent versions discourage this and offer `str_increment` (PHP 8.3).

### Scope and closures

```php
<?php
function counter(): int
{
    static $n = 0;
    return ++$n;
}
counter();
counter();
echo counter(), "\n";

$functions = [];
for ($i = 0; $i < 3; $i++) {
    $functions[] = fn () => $i;
}
echo implode(",", array_map(fn ($f) => $f(), $functions)), "\n";
```

Output:
```text
3
0,1,2
```

A static variable keeps its value between calls, but only inside one request. The arrow functions copied `$i` when they were created, so each has its own value. In old JavaScript with `var`, the same loop would give 3 three times, and this is why the question is asked.

### Objects

```php
<?php
class A
{
    public static function make(): static { return new static(); }
    public static function old(): self { return new self(); }
    public function name(): string { return static::class; }
}
class B extends A
{
}

echo B::make()->name(), " ", B::old()->name(), "\n";

$first = new B();
$second = $first;
$third = clone $first;
var_dump($first === $second, $first === $third, $first == $third);
```

Output:
```text
B A
bool(true)
bool(false)
bool(true)
```

### Return and finally

```php
<?php
function test(): string
{
    try {
        return "try";
    } finally {
        echo "finally ";
    }
}
echo test(), "\n";

function noisy(): string
{
    echo "called ";
    return "x";
}
$value = "set";
echo $value ?? noisy(), "\n";
```

Output:
```text
finally try
set
```

`finally` runs before the caller gets the value. `??` does not call `noisy`, since the left side is set.

### Topics that come up again and again

| Question | Short answer |
|---|---|
| `require` or `include`? | `require` stops with an error if the file is missing, `include` only warns |
| `echo` or `return` in a function? | return, so that the caller decides |
| `isset` or `empty`? | exists and not null, or missing or false |
| `sort` or `asort`? | loses the keys, or keeps them |
| What does `final` do? | forbids extending a class or replacing a method |
| `session` or token? | server state with a cookie, or a signed value that the client sends |
| Changes in PHP 8? | match, enums, readonly, named arguments, attributes, union types, `?->`, promotion |

### How to answer

Say the result, then the rule, then what you would write instead. For example: "It prints 2, because the closure copied the value when it was created. If it should see the change, I would capture by reference, or better, pass the value as an argument." This shows knowledge and judgment in two sentences.

### Exercise

Predict the output: `$a = ["1" => "a", 1 => "b", "01" => "c", true => "d"]; echo count($a), $a[1];`

### Solution

```php
<?php
$a = ["1" => "a", 1 => "b", "01" => "c", true => "d"];
echo count($a), $a[1], "\n";
```

Output:
```text
2d
```

The keys `"1"`, `1` and `true` all become the int 1, so the last value wins. `"01"` is not a plain number, so it stays a string and makes the second item.

### Key points

- Numeric strings compare as numbers, and `"0"` counts as false.
- `static` inside a method means the called class, and `self` means the class of the code.
- Closures copy values when they are created.
- Answer with the result, the rule and the better code.

### Questions

Question: What is the difference between include, require and their _once forms?
Answer: Both load and run a file. If the file is missing, require throws an error and include only gives a warning. The _once forms skip a file that was already loaded. With an autoloader you rarely need any of them for classes.

Question: Why is "abc" == 0 false in PHP 8 but true in PHP 7?
Answer: PHP 7 turned the word into the number 0 before it compared. PHP 8 compares a number with a non-numeric string as text, so "abc" is compared with "0" and they differ.

Question: What does new static() do in a parent class when it is called on a child?
Answer: It creates an object of the child, because static refers to the class used in the call. new self() would create an object of the parent class.

## Interview scenarios for PHP developers
Senior interviews move from syntax to situations. The interviewer describes a problem and watches how you think. Ask one or two short questions, name the likely causes in order, say how you would check them, and only then propose a fix. Here are the scenarios that come up most, with complete answers.

### The site is slow since this morning

First find out what "slow" means: every page or one, all users or some, and what changed this morning. Look at the graphs. If the CPU is low and all FPM workers are busy, they wait for something. The slow log of FPM shows the line where they hang. Often it is one query whose table has grown and lacks an index, or an outside service that has become slow and has no timeout.

Act in two steps. First bring the site back: roll back the last release, switch off the feature that hangs, or set a short timeout. Then fix the cause: add the index, cache the answer or move the call into a queue. At the end, add an alarm that would have told you earlier.

### Two customers bought the last item

The code reads the stock, sees 1 and then writes 0. Two requests did this at the same moment. This is a **race condition**. Do the check and the change in one statement and look at the number of changed rows:

```php
<?php
$db = new PDO("sqlite::memory:");
$db->exec("CREATE TABLE stock (sku TEXT PRIMARY KEY, count INTEGER)");
$db->exec("INSERT INTO stock VALUES ('lamp', 1)");

function buy(PDO $db, string $sku): bool
{
    $update = $db->prepare(
        "UPDATE stock SET count = count - 1 WHERE sku = ? AND count > 0"
    );
    $update->execute([$sku]);
    return $update->rowCount() === 1;
}

var_dump(buy($db, "lamp"), buy($db, "lamp"));
```

Output:
```text
bool(true)
bool(false)
```

If more steps depend on the row, open a transaction and lock it with `SELECT ... FOR UPDATE`. Add a constraint, `CHECK (count >= 0)`, as the last line of defense.

### A payment was made twice

The customer clicked twice, or the client sent the request again after a timeout. Give each payment attempt an **idempotency key**, a unique value that the client sends with every retry. Store it in a table with a unique index, together with the result. If the key is already there, return the stored result and do not charge again. Payment providers accept such a key too. Webhooks can arrive twice as well, so store the id of each event that you have handled.

### You inherit an old application

It has no tests, mixes HTML and SQL, and runs on PHP 7. Do not start with a rewrite. A sensible order is:

1. Put it into version control and make deployment repeatable.
2. Add error logging, so you know what fails now.
3. Write a few tests from the outside for the paths that earn money: log in, order, pay.
4. Introduce Composer and an autoloader, and run a static analyzer with a baseline.
5. Close the worst security holes, such as queries built from strings.
6. Upgrade PHP one version at a time, with a tool such as Rector for the mechanical changes.
7. Move code into classes whenever you touch it for another reason.

Say why: each step lowers the risk of the next one, and the business keeps getting value all the time.

### An import of two million rows fails

It fails with "Allowed memory size exhausted" or a timeout. Read the file line by line with a generator. Insert in chunks of some hundred rows, each chunk in a transaction. Run it as a console command or queue job and not in a web request. Make it possible to start again: remember the last finished row, and use an insert that ignores or updates rows that already exist. Write bad rows to a separate file with the reason, so one bad row does not stop everything.

### Would you choose PHP for this project?

Do not defend a language. Weigh. PHP fits web applications and APIs: hiring is easy, hosting is simple, frameworks are mature, and the fresh start at every request keeps errors apart. It fits less well for programs that hold many open connections, such as chat, for heavy calculation and for data science. Long-running servers for PHP exist, but other languages have more experience there.

### Exercise

Practice aloud, in two minutes: "Users report that they are logged out at random. We added a second web server last week." Give the likely cause, a check and a fix.

### Solution

Sessions are stored as files on the disk of each server. When the load balancer sends a visitor to the other server, that server has no such session, so the visitor appears logged out. To check this, look at `session.save_handler`, and see whether the problem goes away when only one server runs. The fix is a shared store, usually Redis, for all servers. Binding each visitor to one server hides the problem for a while, but sessions are still lost whenever a server is replaced.

### Key points

- Clarify, name causes in order of likelihood, say how you would check, then fix.
- First restore the service, then remove the cause, then add an alarm.
- Races are solved in the database: a condition in the UPDATE, a unique index or a lock.
- Make payments, webhooks and imports safe to repeat.

### Questions

Question: How do you prevent a double charge when a client repeats a request?
Answer: The client sends the same unique idempotency key with each retry. The server stores the key with a unique index and the result. When a key arrives again, it returns the stored result and does not charge.

Question: How would you start to improve a large PHP application without tests?
Answer: Make deployment repeatable, log errors and write a few tests from the outside for the most important paths. Then add Composer, an autoloader and static analysis with a baseline, close security holes, and upgrade step by step. A full rewrite is risky, because nothing tells you which behavior matters.

Question: Users are logged out at random after a second server was added. Why?
Answer: The sessions are files on one server, and the other server does not know them. Keep the sessions in a shared store such as Redis or the database.

Question: How do you make a long import safe to restart?
Answer: Process it in chunks with a transaction per chunk, store the position after each one, and use inserts that ignore or update existing rows. After a crash the import continues at the last position, and a repeated chunk does no harm.
