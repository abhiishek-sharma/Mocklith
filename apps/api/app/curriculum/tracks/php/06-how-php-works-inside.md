---
title: How PHP works inside
level: advanced
---

## Generators, iterators and fibers
A function that returns an array must build all of it first. For ten rows nobody cares. For ten million rows the script dies with "Allowed memory size exhausted". A **generator** hands out one value at a time and waits until the next one is wanted.

```php
<?php
function numbers(): Generator
{
    echo "started\n";
    for ($n = 1; ; $n++) {
        yield $n;
    }
}

function squares(iterable $source): Generator
{
    foreach ($source as $n) {
        yield $n * $n;
    }
}

$squares = squares(numbers());
echo "nothing has run yet\n";
foreach ($squares as $square) {
    if ($square > 10) {
        break;
    }
    echo $square, "\n";
}
```

Output:
```text
nothing has run yet
started
1
4
9
```

A function that contains `yield` is a generator function. A call to it runs **none** of its body. It only returns a `Generator` object. When the loop asks for a value, the body runs to the next `yield`, hands over the value and stops there with all its local variables. So an endless loop is no problem, as long as the reader stops.

Generators can be chained like pipes. `squares` pulls one number, squares it and passes it on. Only one value is in memory at a time.

### Reading a large file

```php
<?php
function lines($handle): Generator
{
    while (($line = fgets($handle)) !== false) {
        yield rtrim($line, "\n");
    }
}

function onlyErrors(iterable $lines): Generator
{
    foreach ($lines as $number => $line) {
        if (str_starts_with($line, "ERROR")) {
            yield $number + 1 => $line;
        }
    }
}

$log = fopen("php://memory", "w+");
fwrite($log, "INFO start\nERROR disk full\nINFO end\nERROR no route\n");
rewind($log);
foreach (onlyErrors(lines($log)) as $number => $line) {
    echo "$number: $line\n";
}
```

Output:
```text
2: ERROR disk full
4: ERROR no route
```

`yield $key => $value` gives a key too. Three details matter in practice:

- You can loop over a generator **once**. A second loop throws an exception.
- Checks at the top of a generator function run only when the first value is asked for. If a bad argument should fail at once, check it in a normal function that returns the generator.
- `yield from $other` passes on all values of another generator or array. It keeps the keys, so `iterator_to_array` may overwrite values that share a key. Pass `preserve_keys: false` then.

A generator is slower per item than an array that is already in memory. Use it to save memory or to start work early, not to make small loops faster.

### Objects that can be looped over

`foreach` accepts any object that implements `Iterator` or `IteratorAggregate`. The second is easier, since one method is enough, and a generator is a good answer:

```php
<?php
final class Playlist implements IteratorAggregate, Countable
{
    /** @var string[] */
    private array $songs;

    public function __construct(string ...$songs)
    {
        $this->songs = $songs;
    }

    public function getIterator(): Iterator
    {
        yield from $this->songs;
    }

    public function count(): int
    {
        return count($this->songs);
    }
}

$list = new Playlist("Rain", "Sun");
foreach ($list as $song) {
    echo $song, " ";
}
echo count($list), "\n";
```

Output:
```text
Rain Sun 2
```

`Countable` makes `count($list)` work, and `ArrayAccess` would allow `$list[0]`. PHP's standard library, the **SPL**, also has ready structures: `SplQueue`, `SplPriorityQueue`, `SplObjectStorage` and `SplFixedArray`.

### Fibers

A generator can pause only in its own body. A **fiber** (PHP 8.1) can pause from any depth of function calls and continue later:

```php
<?php
$task = new Fiber(function (string $name): string {
    $answer = Fiber::suspend("$name needs data");
    return "$name got $answer";
});

echo $task->start("report"), "\n";
$task->resume("42 rows");
echo $task->getReturn(), "\n";
```

Output:
```text
report needs data
report got 42 rows
```

Fibers do not run at the same time. They take turns, and the code decides when. Libraries such as Revolt, AMPHP and ReactPHP use them: while one task waits for the network, an **event loop** continues another. You will rarely create fibers yourself. Remember what they are for: many waiting tasks in one process, not faster calculation.

### Exercise

Write a generator `chunks(iterable $items, int $size)` that yields arrays of up to `$size` items. For the numbers 1 to 5 and size 2, print the JSON of each chunk: `[1,2]`, `[3,4]`, `[5]`.

### Solution

```php
<?php
function chunks(iterable $items, int $size): Generator
{
    $chunk = [];
    foreach ($items as $item) {
        $chunk[] = $item;
        if (count($chunk) === $size) {
            yield $chunk;
            $chunk = [];
        }
    }
    if ($chunk !== []) {
        yield $chunk;
    }
}

foreach (chunks(range(1, 5), 2) as $chunk) {
    echo json_encode($chunk), "\n";
}
```

Output:
```text
[1,2]
[3,4]
[5]
```

This is how imports work well: read rows with one generator and insert them in chunks of a few hundred, with one query per chunk. Do not forget the last, smaller chunk.

### Key points

- A generator runs only when a value is asked for and keeps one value in memory at a time.
- It can be looped over once.
- `IteratorAggregate` with a generator makes your own class work in `foreach`.
- Fibers let code pause at any depth, and async libraries are built on them.

### Questions

Question: A generator function checks its arguments on the first line, but a bad call raises no error at once. Why?
Answer: Calling a generator function only creates the generator object. Its body, including the check, starts when you first ask for a value. Put the check in a normal function that then returns the generator.

Question: When is a generator better than returning an array?
Answer: When the data is large or endless, or when the reader may stop early, because only one value is in memory and unneeded work never happens. For small data that is read several times, an array is simpler and faster.

Question: Do fibers make PHP code run in parallel?
Answer: No. Only one fiber runs at a time, and it gives up control on purpose. They help when many tasks wait for the network, since other tasks continue in the meantime. For calculation in parallel you need several processes.

## Memory, copies and references
Interviewers like to ask whether PHP passes arrays by value and what that costs. To answer well, and to find a script that eats memory, you need to know how PHP stores values.

### Values with a counter

Inside PHP, a variable is a small structure of 16 bytes called a **zval**. It holds the type and either the value itself, for ints, floats, bools and null, or a pointer to the data, for strings, arrays and objects. That data carries a **reference count**: the number of places that point at it. When the count falls to zero, PHP frees the memory at once.

### Copy on write

Assigning an array only copies the pointer and raises the count. The real copy happens when one side writes while the count is above one. This is **copy on write**.

```php
<?php
function read(array $list): int
{
    return count($list);
}

function change(array $list): int
{
    $list[] = 1;
    return count($list);
}

$big = range(1, 100_000);
$start = memory_get_usage();
$copy = $big;
read($big);
echo memory_get_usage() - $start < 1000 ? "shared" : "copied", "\n";

$copy[] = 1;
echo memory_get_usage() - $start > 1_000_000 ? "copied" : "shared", "\n";
echo change($big), " ", count($big), "\n";
```

Output:
```text
shared
copied
100001 100000
```

So passing a large array to a function that only reads it costs almost nothing. There is no reason to pass it with `&` for speed. A reference can even be slower, since it may force a copy that sharing would have avoided.

### Objects are handles

A variable with an object holds a handle, a number that leads to the object. Assigning copies the handle. So a function can change an object that it receives, but if it assigns a new object to its parameter, the caller does not notice:

```php
<?php
final class Box
{
    public int $n = 0;
}

function edit(Box $box): void
{
    $box->n = 5;
    $box = new Box();
    $box->n = 99;
}

$box = new Box();
edit($box);
echo $box->n, "\n";
```

Output:
```text
5
```

That is why "objects are passed by reference" is not quite right. The handle is passed by value.

### References and their trap

`&` ties two names to one value, so a write through either name is seen through both. The best known bug comes from a loop:

```php
<?php
$items = [1, 2, 3];
foreach ($items as &$item) {
    $item *= 10;
}
foreach ($items as $item) {
    // $item still points at the last element
}
echo implode(",", $items), "\n";
```

Output:
```text
10,20,20
```

After the first loop, `$item` is still tied to `$items[2]`. The second loop writes each value into it: first 10, then 20, and at the last step it copies the element onto itself. Call `unset($item)` after such a loop, or write `$items[$key] = ...`.

### Cycles and the garbage collector

Two objects that point at each other keep their counts above zero, even when nothing else uses them. A second mechanism, the **garbage collector**, looks for such cycles from time to time and frees them. In a normal web request it hardly matters, since all memory is freed at the end. In a process that runs for hours, it does.

Memory in such long processes grows mostly for simpler reasons: a static array used as a cache without a limit, a list of log records that is never emptied, or an ORM that remembers every object it loaded. Useful tools:

- `memory_get_usage()` and `memory_get_peak_usage()` at several points,
- `unset($big)` or, better, small functions whose variables end with them,
- `WeakMap`, a map with objects as keys, which forgets an entry when its object is gone. It is right for data that you attach to objects of others.

`memory_limit` in `php.ini` stops a script that takes too much. Raising it hides the problem in most cases. First ask why the script needs all data at once.

### What arrays cost

A list of ints takes about 16 bytes per item, and a map takes about 32 bytes per item plus the space for its keys and values. A list of 100,000 rows, each a small map, can take tens of megabytes. Objects with declared properties take less than maps with the same fields, because the names are stored once in the class.

### Exercise

What does this print, and why? `$a = [1]; $b = &$a; $c = $a; $b[] = 2; echo count($a), count($c);`

### Solution

```php
<?php
$a = [1];
$b = &$a;
$c = $a;
$b[] = 2;
echo count($a), count($c), "\n";
```

Output:
```text
21
```

`$a` and `$b` are tied, so the new item is seen through both, and `$a` has 2 items. `$c` was assigned by value, so it keeps the array as it was.

### Key points

- Arrays and strings are copied only when one side writes. Reading a large array in a function is cheap.
- The handle of an object is passed by value, so changes to the object are seen, and a new assignment is not.
- Call `unset` on the loop variable after `foreach` with a reference.
- Reference counting frees most memory at once, and the garbage collector handles cycles.

### Questions

Question: You pass a large array to a function that only reads it. Should you pass it by reference to save memory?
Answer: No. PHP shares the array and copies it only when one side writes to it, so a read costs almost nothing. A reference brings no gain here and lets the function change the caller's data by accident.

Question: Are objects passed by reference in PHP?
Answer: Not exactly. The variable holds a handle, and the handle is passed by value. The function can change the object through it, but assigning a new object to the parameter does not affect the caller's variable.

Question: Why does PHP need a garbage collector if it counts references?
Answer: Objects that point at each other never reach a count of zero, even when the program cannot reach them any more. The collector finds these cycles and frees them. That matters mainly in processes that run for a long time.

Question: The memory of a queue worker grows until it is killed. What do you look for?
Answer: Things that live as long as the process: static properties, caches without a limit, collected log records and ORMs that keep every loaded object. Measure memory_get_usage after each job, free what is not needed, and restart the worker after a number of jobs as a safety net.

## Attributes, reflection and containers
Frameworks seem to do magic: they create your classes with the right arguments and connect a method to an address through a line above it. Behind this are two features, attributes and reflection. You can build a small version in a few minutes, and then the magic is gone.

### Reflection

**Reflection** lets code ask questions about code: which parameters does this constructor have, and what are their types?

```php
<?php
final class Mailer
{
    public function __construct(string $host, int $port = 25) {}
}

$class = new ReflectionClass(Mailer::class);
foreach ($class->getConstructor()->getParameters() as $parameter) {
    echo $parameter->getName(), " ", $parameter->getType();
    echo $parameter->isDefaultValueAvailable() ? " optional" : " required", "\n";
}
```

Output:
```text
host string required
port int optional
```

### A dependency injection container

With dependency injection, somebody has to create all the objects and pass them in. In a small program you do it by hand in one place. In a large one, a **container** does it. It reads the types of the constructor parameters and creates each needed object first. This is called **autowiring**.

```php
<?php
interface Clock {}
final class SystemClock implements Clock {}
final class Repository {}
final class Service
{
    public function __construct(public Repository $repo, public Clock $clock) {}
}

final class Container
{
    private array $made = [];

    /** @param array<string, Closure> $factories */
    public function __construct(private array $factories = []) {}

    public function get(string $id): object
    {
        return $this->made[$id] ??= isset($this->factories[$id])
            ? $this->factories[$id]($this)
            : $this->build($id);
    }

    private function build(string $id): object
    {
        $class = new ReflectionClass($id);
        if (!$class->isInstantiable()) {
            throw new LogicException("Do not know how to make $id");
        }
        $parameters = $class->getConstructor()?->getParameters() ?? [];
        return $class->newInstanceArgs(array_map(
            fn ($p) => $this->get($p->getType()->getName()),
            $parameters,
        ));
    }
}

$container = new Container([Clock::class => fn () => new SystemClock()]);
$service = $container->get(Service::class);
echo $service->repo::class, " ", $service->clock::class, "\n";
var_dump($container->get(Service::class) === $service);
try {
    (new Container())->get(Service::class);
} catch (LogicException $e) {
    echo $e->getMessage(), "\n";
}
```

Output:
```text
Repository SystemClock
bool(true)
Do not know how to make Clock
```

The container cannot guess which class to use for an interface, so you tell it with a factory. It keeps each object, so everyone gets the same one. Real containers add error messages for cycles, values from the configuration and a compiled version, so no reflection runs in production.

Pass the needed objects through the constructor. Do not pass the container itself into your classes. A class that calls `$container->get(...)` inside hides what it needs. This is known as the **service locator** problem.

### Attributes

An **attribute** is a structured note in front of a class, method, property or parameter. It does nothing by itself. Code that looks for it through reflection gives it a meaning.

```php
<?php
#[Attribute(Attribute::TARGET_METHOD)]
final class Route
{
    public function __construct(
        public string $path,
        public string $method = "GET",
    ) {}
}

final class TaskController
{
    #[Route("/tasks")]
    public function list(): string
    {
        return "all tasks";
    }

    #[Route("/tasks", method: "POST")]
    public function create(): string
    {
        return "created";
    }
}

$routes = [];
foreach ((new ReflectionClass(TaskController::class))->getMethods() as $method) {
    foreach ($method->getAttributes(Route::class) as $attribute) {
        $route = $attribute->newInstance();
        $routes["$route->method $route->path"] = $method->getName();
    }
}
echo json_encode($routes, JSON_UNESCAPED_SLASHES), "\n";
echo (new TaskController())->{$routes["POST /tasks"]}(), "\n";
```

Output:
```text
{"GET /tasks":"list","POST /tasks":"create"}
created
```

`#[Attribute(...)]` marks the class `Route` as usable as an attribute and limits it to methods. `newInstance()` creates the object from the arguments. The last line calls a method whose name is in a variable.

Before PHP 8, frameworks put such notes into comments. PHP itself has some attributes: `#[\Override]`, `#[\Deprecated]` (PHP 8.4) and `#[\SensitiveParameter]`, which hides a value such as a password in stack traces.

### What it costs

Reflection is slower than a plain call, but a few hundred uses per request are not what makes a page slow. Frameworks do the work once and store the result as a PHP file. If you change a route and nothing happens, an old cache of this kind is the usual reason.

### Exercise

Write an attribute `Max` with an int limit for properties, and a function `check(object $o): array` that returns the names of the string properties that are longer than their limit.

### Solution

```php
<?php
#[Attribute(Attribute::TARGET_PROPERTY)]
final class Max
{
    public function __construct(public int $length) {}
}

final class Signup
{
    #[Max(5)]
    public string $code = "ABCDEFG";
    #[Max(20)]
    public string $city = "Oslo";
}

function check(object $o): array
{
    $bad = [];
    foreach ((new ReflectionObject($o))->getProperties() as $property) {
        foreach ($property->getAttributes(Max::class) as $attribute) {
            $limit = $attribute->newInstance()->length;
            if (mb_strlen($property->getValue($o)) > $limit) {
                $bad[] = $property->getName();
            }
        }
    }
    return $bad;
}

echo implode(",", check(new Signup())), "\n";
```

Output:
```text
code
```

This is how validation by attributes works in frameworks. The rule stands next to the data that it is about.

### Key points

- Reflection reads types, parameters and attributes while the program runs.
- A container creates objects by reading constructor types, and it needs your help for interfaces.
- Inject the objects a class needs, not the container.
- An attribute is only a note until some code reads it.

### Questions

Question: How does autowiring work?
Answer: The container uses reflection to read the constructor of the wanted class. For each parameter with a class type it creates or fetches that object first, in the same way, and then calls the constructor. For interfaces and plain values you must configure what to use.

Question: What is the difference between dependency injection and a service locator?
Answer: With injection, a class lists what it needs in its constructor and receives it. With a service locator, the class asks a global container inside its methods. That hides the dependencies and makes the class harder to test and to understand.

Question: What does an attribute do when no code reads it?
Answer: Nothing. It is structured metadata. PHP does not even create the attribute object until some code calls newInstance through reflection.
