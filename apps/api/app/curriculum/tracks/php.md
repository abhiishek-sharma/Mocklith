---
title: PHP
group: languages
summary: Write modern, typed PHP for the web and understand how each request runs.
aliases: PHP 8, PHP8, PHP7
---

# Basic

## Loose and strict comparison
PHP has two ways to test equality. `==` may convert the values to a common type first, and `===` is true only when both the type and the value match. The conversion rules surprise people: two strings that both look like numbers are compared as numbers, so `"10" == "1e1"` is true. Use `===` and `!==` by default. Some functions compare loosely too, so pass `true` as the third argument of `in_array`. Adding `declare(strict_types=1);` at the top of a file helps as well, because calls made in that file then throw an error if you pass a string where an int is expected.

```php
<?php
declare(strict_types=1);

var_dump("10" == "1e1");
var_dump("10" === "1e1");
var_dump(null == false);
var_dump(in_array("1e1", ["10"]));
var_dump(in_array("1e1", ["10"], true));
```

Output:
```text
bool(true)
bool(false)
bool(true)
bool(true)
bool(false)
```

Question: Why do most PHP teams use === instead of == everywhere?
Answer: The loose == may convert types before comparing, so two different values can count as equal. The strict === checks the type and the value, so the result is easy to predict.

## Arrays are ordered maps
PHP has one array type, and it does the work of both a list and a dictionary. Every array maps keys to values and remembers the order in which you added them. Without keys, PHP numbers the items from 0. Many functions keep the old keys, and this causes a common bug. After `array_filter`, a list may have gaps in its keys, so `json_encode` writes a JSON object instead of a JSON array. Call `array_values` to number the items again. Also note that a string key such as `"5"` is stored as the integer 5.

```php
<?php
$prices = ["tea" => 3, "coffee" => 5];
$prices["water"] = 1;
echo implode(", ", array_keys($prices)), "\n";

$large = array_filter([4, 12, 30], fn (int $n): bool => $n > 10);
echo json_encode($large), "\n";
echo json_encode(array_values($large)), "\n";
```

Output:
```text
tea, coffee, water
{"1":12,"2":30}
[12,30]
```

Question: Your API returned a JSON array until you added array_filter, and now it sometimes returns an object. Why?
Answer: array_filter keeps the original keys, so the result can have gaps and no longer counts as a list. json_encode then writes an object. Use array_values to number the items from 0 again.

## Escape values for the page
Data from a user can contain HTML. If you print it straight into a page, the browser treats it as part of the page, and a script tag in a comment runs for every visitor. This attack is called cross-site scripting. Pass each value through `htmlspecialchars` when you print it in HTML, so special characters are shown as text. Do this at output time and not when you save, because the right escaping depends on where the value goes. HTML, a URL and JavaScript each need their own kind. Template engines such as Twig and Blade can escape for HTML by default, so be careful with the syntax that turns this off.

```php
<?php
function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES, "UTF-8");
}

$comment = '<b>Asha & Ben</b>';
echo "<p>" . e($comment) . "</p>\n";
```

Output:
```text
<p>&lt;b&gt;Asha &amp; Ben&lt;/b&gt;</p>
```

Question: Why escape a comment when you print it instead of when you save it?
Answer: The right escaping depends on where the value is used, and HTML, URLs and JavaScript need different kinds. Store the original text and escape it for its target at the moment of output.

# Intermediate

## Classes with typed, readonly properties
Modern PHP classes can state their data clearly. In the constructor you can put a visibility and a type before a parameter, and PHP creates the property and fills it in. Mark a property `readonly` and it can be set only once, inside the class. This suits small value objects such as an amount of money. To change one, return a new object with the new value, as `add` does below. The trap is that readonly protects the property and not what it points to. If a readonly property holds an object, the inside of that object can still change.

```php
<?php
final class Money
{
    public function __construct(
        public readonly int $cents,
        public readonly string $currency,
    ) {}

    public function add(int $cents): self
    {
        return new self($this->cents + $cents, $this->currency);
    }
}

$price = new Money(500, "EUR");
$total = $price->add(250);
echo "{$price->cents} {$total->cents}\n";

try {
    $price->cents = 0;
} catch (Error $error) {
    echo $error->getMessage(), "\n";
}
```

Output:
```text
500 750
Cannot modify readonly property Money::$cents
```

Question: A readonly property holds a DateTime object. Can the date still change, and why?
Answer: Yes. Readonly stops you from putting another object into the property, but it does not freeze the object inside. A DateTime can still be modified, so use DateTimeImmutable when the value must not change.

## Enums and match
An enum is a type with a fixed set of cases, such as the states of an order. A function that takes an enum cannot receive a misspelled string. A backed enum also gives each case a plain value for the database, and `tryFrom` turns that value back into a case or returns `null` if it is unknown. `match` pairs well with enums. It returns a value, compares with `===` and never falls through to the next arm like `switch` does. If no arm fits, it throws an error. That is useful, because a forgotten case fails loudly. A `default` arm would hide it.

```php
<?php
enum Status: string
{
    case Paid = "paid";
    case Failed = "failed";

    public function label(): string
    {
        return match ($this) {
            self::Paid => "Payment received",
            self::Failed => "Please try again",
        };
    }
}

echo Status::from("paid")->label(), "\n";
var_dump(Status::tryFrom("lost"));
```

Output:
```text
Payment received
NULL
```

Question: Why might you leave the default arm out of a match on an enum?
Answer: Without a default, match throws an error when a case is not handled. If someone adds a new case later, the missing arm shows up quickly in tests instead of being handled wrongly in silence.

## Prepared statements stop SQL injection
Never build a query by joining user input into the SQL text. Input such as `' OR 1=1 --` would then become part of the query and change what it does. With PDO, `prepare` takes the query with placeholders and `execute` gives the values separately, so a value stays data whatever it contains. Placeholders work only for values, not for table or column names. If a user can choose the sort column, compare the choice with a fixed list of allowed names. Set the error mode to exceptions, which is the default since PHP 8.0, so that a failed query cannot pass unnoticed.

```php
<?php
function findUsers(PDO $db, string $email, string $sort): array
{
    $allowed = ["name", "created_at"];
    $column = in_array($sort, $allowed, true) ? $sort : "name";

    $statement = $db->prepare(
        "SELECT id, name FROM users WHERE email = :email ORDER BY $column"
    );
    $statement->execute(["email" => $email]);

    return $statement->fetchAll(PDO::FETCH_ASSOC);
}
```

Question: Why can you not use a placeholder for the column in ORDER BY, and what do you do instead?
Answer: Placeholders stand only for values, and a column name is part of the query itself. Compare the user's choice with a fixed list of allowed names and put only a name from that list into the SQL.

# Advanced

## Generators for large data
A function that returns an array must build all of it in memory first. A generator uses `yield` to hand out one value at a time and pauses until the next one is needed. You can then read a file with millions of lines while holding only one line in memory. Generators can be chained, so each step pulls from the one before it. Nothing in the function body runs until you start to loop, and this surprises people who expect its checks to run at the call. A generator can also be used only once. Looping over it again after it has finished throws an exception.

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
    if ($square > 10) break;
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

Question: A generator function checks its arguments on the first line, but a bad call raises no error at once. Why?
Answer: Calling a generator function only creates the generator object. Its body, including the check, starts when you first ask for a value. Put the check in a normal function that then returns the generator.

## Copies, handles and references
Assigning an array copies it by value, but PHP delays the real copy until one side changes. This is called copy on write, so passing a large array to a function that only reads it is cheap. Objects behave differently: the variable holds a handle, so both variables reach the same object until you use `clone`, which copies only one level deep. A reference made with `&` ties two names to one value. It is rarely faster and it causes a well known bug. After `foreach ($items as &$item)`, `$item` still refers to the last element, so the next loop that uses `$item` overwrites that element. Call `unset($item)` after such a loop.

```php
<?php
$items = [1, 2, 3];
foreach ($items as &$item) {
    // The reference stays alive after this loop.
}
foreach ($items as $item) {
    // Each value is written into the last element.
}
echo implode(",", $items), "\n";

$a = new ArrayObject([1]);
$b = $a;
$b->append(2);
echo count($a), "\n";
```

Output:
```text
1,2,2
2
```

Question: You pass a large array to a function that only reads it. Should you pass it by reference to save memory?
Answer: No. PHP shares the array and copies it only when one side writes to it, so a read costs almost nothing. A reference brings no gain here and lets the function change the caller's data by accident.

## PHP-FPM workers and OPcache
In a common setup, a web server passes each request to PHP-FPM, which keeps a pool of worker processes. A worker handles one request at a time and then clears all variables, so nothing in memory carries over to the next request. That keeps bugs apart, but shared state must live in a database or a cache. It also means that slow outside calls hold workers. When all of them are busy, new requests wait in a queue even if the CPU is idle. Set the pool size from the memory you have divided by the memory one worker uses. OPcache keeps compiled code in shared memory, so files are not parsed on every request. If you turn off its file checks for speed, you must reload PHP-FPM on each deploy, or old code keeps running.

```ini
; Pool settings for PHP-FPM
pm = dynamic
pm.max_children = 20
pm.start_servers = 5
pm.min_spare_servers = 5
pm.max_spare_servers = 10

; php.ini on the server
opcache.enable = 1
opcache.validate_timestamps = 0
```

Question: Requests are waiting although the server's CPU is almost idle. How can PHP-FPM explain this?
Answer: Each worker handles one request at a time. If every worker is waiting for a slow database or outside service, no worker is free for new requests. Make the slow calls faster, give them timeouts or move them to a queue before you add workers.
