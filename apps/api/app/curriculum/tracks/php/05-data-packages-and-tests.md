---
title: Data, packages and tests
level: intermediate
---

## PDO, prepared statements and transactions
PHP talks to databases through **PDO**, one set of classes for MySQL, PostgreSQL, SQLite and others. You need to know three things about it: how to connect with good settings, how to pass values safely, and how to make several changes succeed or fail together. The examples use SQLite in memory, so you can run them anywhere.

### Connect and query

```php
<?php
$db = new PDO("sqlite::memory:", options: [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
$db->exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, city TEXT)");

$insert = $db->prepare("INSERT INTO users (name, city) VALUES (:name, :city)");
foreach ([["Mina", "Oslo"], ["Omar", "Rome"], ["Ben", "Oslo"]] as [$name, $city]) {
    $insert->execute(["name" => $name, "city" => $city]);
}
echo "last id ", $db->lastInsertId(), "\n";

$select = $db->prepare("SELECT id, name FROM users WHERE city = ? ORDER BY name");
$select->execute(["Oslo"]);
foreach ($select as $row) {
    echo $row["id"], " ", $row["name"], "\n";
}
echo $db->query("SELECT COUNT(*) FROM users")->fetchColumn(), "\n";
```

Output:
```text
last id 3
3 Ben
1 Mina
3
```

The first argument of `PDO` is the **DSN**, which names the driver and the place. For MySQL it looks like `mysql:host=db;dbname=shop;charset=utf8mb4`, followed by user and password. Errors are thrown as `PDOException`, which has been the default since PHP 8.0.

| Method | Gives |
|---|---|
| `fetch()` | the next row, or `false` |
| `fetchAll()` | all rows as an array |
| `fetchColumn()` | one value from the next row |
| `rowCount()` | how many rows an INSERT, UPDATE or DELETE changed |
| `fetchAll(PDO::FETCH_KEY_PAIR)` | a map from the first column to the second |

### SQL injection

Never build a query by joining input into the text. Look at what a hostile value does:

```php
<?php
$db = new PDO("sqlite::memory:");
$db->exec("CREATE TABLE users (id INTEGER, email TEXT)");
$db->exec("INSERT INTO users VALUES (1, 'a@example.com'), (2, 'b@example.com')");

$input = "x' OR '1'='1";
$unsafe = "SELECT id FROM users WHERE email = '$input'";
echo $unsafe, "\n";
echo count($db->query($unsafe)->fetchAll()), " rows\n";

$safe = $db->prepare("SELECT id FROM users WHERE email = ?");
$safe->execute([$input]);
echo count($safe->fetchAll()), " rows\n";
```

Output:
```text
SELECT id FROM users WHERE email = 'x' OR '1'='1'
2 rows
0 rows
```

The quote in the input ended the text early, and the rest became part of the query. This is **SQL injection**. With `prepare`, the query and the values travel separately, so a value stays a value whatever it contains.

Placeholders stand only for values. A table name, a column name or the word `DESC` cannot be a placeholder. If a visitor chooses the sort column, compare the choice with a fixed list and use only a name from that list. For `IN (...)`, build one `?` per value: `implode(",", array_fill(0, count($ids), "?"))`, and handle an empty list before.

### Transactions

Moving money takes two updates. If the program stops between them, money disappears. A **transaction** makes several statements one unit: all of them count, or none.

```php
<?php
function transfer(PDO $db, int $from, int $to, int $cents): void
{
    $db->beginTransaction();
    try {
        $take = $db->prepare(
            "UPDATE accounts SET cents = cents - ? WHERE id = ? AND cents >= ?"
        );
        $take->execute([$cents, $from, $cents]);
        if ($take->rowCount() !== 1) {
            throw new RuntimeException("Not enough money");
        }
        $db->prepare("UPDATE accounts SET cents = cents + ? WHERE id = ?")
            ->execute([$cents, $to]);
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
}

$db = new PDO("sqlite::memory:");
$db->exec("CREATE TABLE accounts (id INTEGER, cents INTEGER)");
$db->exec("INSERT INTO accounts VALUES (1, 500), (2, 0)");
transfer($db, 1, 2, 200);
try {
    transfer($db, 1, 2, 900);
} catch (RuntimeException $e) {
    echo $e->getMessage(), "\n";
}
$rows = $db->query("SELECT id, cents FROM accounts");
echo json_encode($rows->fetchAll(PDO::FETCH_KEY_PAIR)), "\n";
```

Output:
```text
Not enough money
{"1":300,"2":200}
```

The condition `cents >= ?` is inside the UPDATE. Reading the balance first and checking it in PHP would leave a gap in which another request could spend the same money. Catch `Throwable`, not only `Exception`, so that a `TypeError` also rolls back. Keep transactions short, and never call another service inside one, because the locks stay until the end.

### Many small queries

If you load 50 orders and then run one query per order for its customer, you send 51 queries. This is the **N+1 problem**, the most common reason for slow pages. Use a join, or load all customers in one query with `IN (...)` and match them in PHP.

### Exercise

Write `findUsers(PDO $db, string $city, string $sort): array`. It returns names from one city, sorted by `name` or `id`. Any other sort value must fall back to `name`.

### Solution

```php
<?php
function findUsers(PDO $db, string $city, string $sort): array
{
    $column = in_array($sort, ["name", "id"], true) ? $sort : "name";
    $query = $db->prepare("SELECT name FROM users WHERE city = ? ORDER BY $column");
    $query->execute([$city]);
    return $query->fetchAll(PDO::FETCH_COLUMN);
}

$db = new PDO("sqlite::memory:");
$db->exec("CREATE TABLE users (id INTEGER, name TEXT, city TEXT)");
$db->exec("INSERT INTO users VALUES (1,'Omar','Rome'),(2,'Mina','Rome')");
echo implode(",", findUsers($db, "Rome", "id")), "\n";
echo implode(",", findUsers($db, "Rome", "id; DROP TABLE users")), "\n";
```

Output:
```text
Omar,Mina
Mina,Omar
```

The variable in the SQL is safe here only because it can hold nothing but one of two fixed words.

### Key points

- Pass every value through a placeholder, and choose names of columns from a fixed list.
- A transaction makes several statements one unit. Roll back on `Throwable`.
- Put the condition into the UPDATE and check `rowCount()`, so two requests cannot spend the same money.
- Load related rows in one query, not in a loop.

### Questions

Question: Why can you not use a placeholder for the column in ORDER BY, and what do you do instead?
Answer: Placeholders stand only for values, and a column name is part of the query itself. Compare the user's choice with a fixed list of allowed names and put only a name from that list into the SQL.

Question: How does a prepared statement prevent SQL injection?
Answer: The database receives the query with placeholders and the values separately, so a value is never read as SQL. Quotes or keywords inside it have no effect.

Question: Why put the balance check inside the UPDATE statement?
Answer: If you read the balance first and then update, two requests can both read the old balance and both spend it. With the condition in the UPDATE, the database checks and changes the row in one step, and rowCount shows whether it worked.

## Files, streams and dates
Scripts import price lists, write exports and compare dates. These jobs look easy, and they produce a typical set of bugs: a file that does not fit into memory, two processes that write at once, and a date that is off by one hour.

### Read and write files

```php
<?php
$path = tempnam(sys_get_temp_dir(), "demo");

file_put_contents($path, "first\nsecond\n");
file_put_contents($path, "third\n", FILE_APPEND | LOCK_EX);
echo filesize($path), " bytes, ", count(file($path)), " lines\n";

$handle = fopen($path, "r");
while (($line = fgets($handle)) !== false) {
    echo strlen(rtrim($line)), " ";
}
fclose($handle);
echo "\n";
unlink($path);
var_dump(file_exists($path));
```

Output:
```text
19 bytes, 3 lines
5 6 5 
bool(false)
```

`file_get_contents`, `file_put_contents` and `file` handle the whole file at once and are perfect for small ones. For large files, open a **handle** and read line by line, so only one line is in memory. Compare with `!== false`, because a last line that holds only `0` counts as false.

`LOCK_EX` stops two PHP processes that both use locks from mixing their text. To replace a file that others read, write to a new file in the same folder and then `rename` it. The rename happens in one step, so no reader sees half a file.

Use `__DIR__ . "/data.csv"` for files next to your script. A plain `data.csv` is looked up from the directory in which PHP was started, and that differs between the web and the terminal.

### CSV

Do not split CSV lines with `explode`, because fields may contain commas and line breaks inside quotes.

```php
<?php
$out = fopen("php://memory", "w+");
$rows = [["name", "note"], ["Mina", 'says "hi", often'], ["Omar", ""]];
foreach ($rows as $row) {
    fputcsv($out, $row, escape: "");
}
rewind($out);
echo stream_get_contents($out);

rewind($out);
$header = fgetcsv($out, escape: "");
while (($row = fgetcsv($out, escape: "")) !== false) {
    echo json_encode(array_combine($header, $row)), "\n";
}
```

Output:
```text
name,note
Mina,"says ""hi"", often"
Omar,
{"name":"Mina","note":"says \"hi\", often"}
{"name":"Omar","note":""}
```

`escape: ""` switches off an old, odd escape rule. PHP 8.4 warns if you leave the parameter out, because its default will change. `php://memory` is a file that lives in memory.

> A cell that starts with `=`, `+`, `-` or `@` can be run as a formula when someone opens your export in a spreadsheet program. If the data comes from users, put a single quote in front of such cells.

### Streams

Everything that `fopen` opens is a **stream**: files, `php://stdin`, `php://output`, compressed files and addresses with `https://`. Functions such as `stream_copy_to_stream` move data in small pieces. So you can send a file of several gigabytes with `readfile($path)` and use little memory.

### Dates

Use `DateTimeImmutable`. Its methods return a new object, while the older `DateTime` changes itself, which surprises code that shares it.

```php
<?php
$start = new DateTimeImmutable("2026-01-31 10:00", new DateTimeZone("UTC"));
echo $start->modify("+1 day")->format("Y-m-d H:i"), "\n";
echo $start->modify("+1 month")->format("Y-m-d"), "\n";
echo $start->modify("last day of next month")->format("Y-m-d"), "\n";

$oslo = $start->setTimezone(new DateTimeZone("Europe/Oslo"));
echo $oslo->format("Y-m-d H:i T"), "\n";
echo $oslo->format(DATE_ATOM), "\n";
var_dump($oslo == $start);

$days = $start->diff(new DateTimeImmutable("2026-03-01", $start->getTimezone()));
echo $days->days, " days\n";
```

Output:
```text
2026-02-01 10:00
2026-03-03
2026-02-28
2026-01-31 11:00 CET
2026-01-31T11:00:00+01:00
bool(true)
28 days
```

One month after 31 January would be 31 February. PHP rolls over to 3 March. If you want the end of the month, say so, as in the third line. Billing code often gets this wrong. The two dates in `$oslo` and `$start` are equal, because they are the same moment. `days` counts whole days, so 28 days and 14 hours give 28.

Common format letters are `Y` year, `m` month, `d` day, `H` hour, `i` minute and `s` second. `i` for minutes is the one that people mix up with `m`.

Rules that keep you safe:

- Store moments in UTC, and convert to the visitor's time zone when you show them.
- For a future event, such as a meeting at 9 in Oslo, store the local time and the zone name too, because the rules for summer time can change.
- Parse a known format with `DateTimeImmutable::createFromFormat("!d.m.Y", $text)`. The `!` sets the time to zero. A wrong format gives `false`, but 31.02. rolls over, so compare the result with the input if it matters.

### Exercise

Write `totalByName($handle): array` that reads CSV lines with the columns name and amount from an open handle, without a header, and returns the sum per name. Do not load the whole file. The lines `tea,3`, `milk,2` and `tea,4` give `{"tea":7,"milk":2}`.

### Solution

```php
<?php
function totalByName($handle): array
{
    $totals = [];
    while (($row = fgetcsv($handle, escape: "")) !== false) {
        [$name, $amount] = $row;
        $totals[$name] = ($totals[$name] ?? 0) + (int) $amount;
    }
    return $totals;
}

$file = fopen("php://memory", "w+");
fwrite($file, "tea,3\nmilk,2\ntea,4\n");
rewind($file);
echo json_encode(totalByName($file)), "\n";
```

Output:
```text
{"tea":7,"milk":2}
```

Memory grows with the number of different names, not with the number of lines. Because the function takes a handle, the test needs no real file.

### Key points

- Read large files line by line, and compare with `!== false`.
- Write to a new file and rename it, so readers never see half a file.
- Use `fgetcsv` and `fputcsv` for CSV, not `explode`.
- Use `DateTimeImmutable`, store moments in UTC, and remember that "+1 month" can roll over.

### Questions

Question: How do you process a file of 5 GB in PHP?
Answer: Open it with fopen and read it piece by piece with fgets or fgetcsv, or wrap that in a generator. Only the current line is in memory. file_get_contents would try to load everything and hit the memory limit.

Question: Why prefer DateTimeImmutable over DateTime?
Answer: Methods of DateTime change the object itself, so another part of the code that holds the same object sees the change. DateTimeImmutable returns a new object and leaves the old one as it was.

Question: What does "+1 month" give for 31 January, and why?
Answer: It gives a date at the start of March, because February has no day 31 and PHP rolls over. Use "last day of next month" or your own rule when you need the end of the month.

## Namespaces, autoloading and Composer
A project soon has hundreds of classes and uses code from other people. Three questions follow. How do you avoid two classes with the same name? How does PHP find the file of a class? How do you get and update the code of others? Namespaces, autoloading and Composer answer them.

### Namespaces

A **namespace** is a prefix for names. Put it at the top of the file:

```php
<?php
// src/Billing/Invoice.php
declare(strict_types=1);

namespace App\Billing;

use App\Money\Amount;
use DateTimeImmutable;
use InvalidArgumentException as BadInput;

final class Invoice
{
    public function __construct(
        public readonly Amount $total,
        public readonly DateTimeImmutable $due,
    ) {}
}
```

The full name of the class is `App\Billing\Invoice`. `use` lets you write the short name in this file, and `as` gives another name when two clash. `use` loads nothing. It only tells PHP what the short name means.

Inside a namespace, a class name without a prefix means a class of that namespace. So `new DateTimeImmutable()` without the `use` line looks for `App\Billing\DateTimeImmutable` and fails. Write `use` or a leading backslash, `\DateTimeImmutable`. Functions and constants are different: PHP looks in the namespace first and then falls back to the global one, so `strlen` works everywhere.

`Invoice::class` gives the full name as text. It is safe to use for names of classes, because editors can follow it.

### Autoloading

You could load each file with `require`. An **autoloader** does it for you: when PHP meets an unknown class, it calls a function that turns the name into a path. The common rule is **PSR-4**: a namespace prefix belongs to a folder, and the rest of the name is the path below it. With `App\` for `src/`, the class `App\Billing\Invoice` lives in `src/Billing/Invoice.php`. Upper and lower case must match exactly. On a Mac or on Windows a wrong case may work, and then the Linux server cannot find the class.

### Composer

**Composer** installs packages and writes the autoloader. The file `composer.json` describes your project:

```json
{
    "require": {
        "php": "^8.3",
        "monolog/monolog": "^3.5"
    },
    "require-dev": {
        "phpunit/phpunit": "^11.0"
    },
    "autoload": { "psr-4": { "App\\": "src/" } },
    "autoload-dev": { "psr-4": { "Tests\\": "tests/" } },
    "scripts": { "test": "phpunit" }
}
```

Your entry file then needs one line, `require __DIR__ . "/../vendor/autoload.php";`.

| Command | Does |
|---|---|
| `composer require name/package` | add a package |
| `composer install` | install exactly what `composer.lock` says |
| `composer update` | find newer versions within the limits, and rewrite the lock |
| `composer dump-autoload` | rebuild the autoloader |
| `composer outdated` | list packages with newer versions |
| `composer audit` | list packages with known security problems |
| `composer why name/package` | show who needs a package |

### Versions and the lock file

Packages use **semantic versioning**: major, minor, patch. `^3.5` allows 3.5.0 up to, but not including, 4.0. `~3.5.2` allows only 3.5.2 up to 3.6. A new major version may break your code.

`composer.json` says what you accept. `composer.lock` says what you have, down to the exact version of every package, also the ones that your packages need. For an application, commit both files, and do not commit the folder `vendor`. In production and in CI run `composer install`, so every machine gets the same code:

```bash
composer install --no-dev --classmap-authoritative --no-interaction
```

`--no-dev` leaves out test tools. The other flag builds a complete list of classes, so PHP never searches the disk for them.

> Running `composer update` on the server is a mistake. It can bring in versions that nobody has tested. Update on your machine, run the tests, and commit the new lock file.

### Common standards

The PHP community agrees on shared rules called PSRs, so libraries fit together. You will meet PSR-4 for autoloading, PSR-12 and its successor PER for code style, PSR-3 for loggers, PSR-7 and PSR-15 for HTTP messages and middleware, and PSR-11 for containers.

### Exercise

`src/Mail/SmtpMailer.php` contains `namespace App\Mailer;` and `class SmtpMailer`. The prefix `App\` belongs to `src/`. Explain why `new \App\Mailer\SmtpMailer()` fails and give two fixes.

### Solution

The autoloader turns the name into `src/Mailer/SmtpMailer.php`, but the folder is called `Mail`. Either change the namespace to `App\Mail`, and with it every `use` line, or move the file into `src/Mailer`. The folder and the namespace must match letter by letter.

### Key points

- `use` creates a short name and loads nothing.
- PSR-4 maps a namespace prefix to a folder, and the case of letters matters on Linux.
- `composer.json` holds the accepted ranges, and `composer.lock` holds the exact versions. Commit both.
- Servers run `composer install --no-dev`, never `composer update`.

### Questions

Question: What is the difference between composer install and composer update?
Answer: install reads composer.lock and installs exactly those versions, so every machine gets the same code. update looks for newer versions that composer.json allows and writes a new lock file. Use update only on purpose, during development.

Question: What does ^2.3 allow?
Answer: Version 2.3.0 and everything newer below 3.0. The major version may not change, because by the rules of semantic versioning only a new major version may break existing code.

Question: Code works on a Mac, but the Linux server reports that a class was not found. What do you check first?
Answer: The upper and lower case of the file, the folder and the namespace. The Mac's file system usually ignores case, and Linux does not, so a file named mailer.php does not match the class Mailer.

## Tests, static analysis and code style
You change one line and want to know that nothing else broke. Three tools give you that confidence in PHP projects: a test runner, a static analyzer and a code formatter. In a job you will meet all three, usually run automatically for every pull request.

### A first test with PHPUnit

**PHPUnit** is the standard test tool. Suppose you have this class:

```php
<?php
namespace App;

final class PriceCalculator
{
    public function __construct(private TaxRates $rates) {}

    public function gross(int $cents, string $country): int
    {
        if ($cents < 0) {
            throw new \InvalidArgumentException("Negative price");
        }
        return (int) round($cents * (1 + $this->rates->for($country)));
    }
}
```

The test lives in `tests/PriceCalculatorTest.php`:

```php
<?php
namespace Tests;

use App\{PriceCalculator, TaxRates};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PriceCalculatorTest extends TestCase
{
    #[DataProvider("prices")]
    public function testAddsTax(int $net, float $rate, int $expected): void
    {
        $rates = $this->createStub(TaxRates::class);
        $rates->method("for")->willReturn($rate);

        $gross = (new PriceCalculator($rates))->gross($net, "NO");

        self::assertSame($expected, $gross);
    }

    public static function prices(): array
    {
        return [
            "normal" => [1000, 0.25, 1250],
            "free" => [0, 0.25, 0],
            "rounds up" => [999, 0.25, 1249],
        ];
    }

    public function testRefusesNegativePrices(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        (new PriceCalculator($this->createStub(TaxRates::class)))->gross(-1, "NO");
    }
}
```

Run it with `vendor/bin/phpunit`. A test has three parts: prepare, act, check. The **data provider** runs the same test with several rows, and the names show up in the report. A good test checks what the caller sees, not how the class does it inside.

`assertSame` compares with `===`, and `assertEquals` compares loosely. Prefer `assertSame`, or a returned `"1250"` would pass as 1250.

### Stubs, mocks and fakes

- A **stub** gives fixed answers, as above.
- A **mock** also checks that it was called in a certain way: `$mailer->expects($this->once())->method("send")`.
- A **fake** is a small working class that you write, such as a repository that stores rows in an array.

You can replace a part only if the class receives it from outside. A class that calls `new SmtpMailer()` or `time()` inside is hard to test. Pass in a mailer or a clock instead. Mock the borders of your program, such as mail and payment. For the database, tests against a real one find more mistakes. Many teams run each test in a transaction and roll it back at the end.

**Pest** is another popular tool. It runs on top of PHPUnit and has a shorter style: `it("adds tax", fn () => expect($x)->toBe(1250));`.

### Static analysis

PHPUnit runs your code. **PHPStan** and **Psalm** read it without running it and find mistakes in types: a method that does not exist, a null that nobody handles, a wrong array shape. They understand more than PHP itself does, through comments:

```php
<?php
/**
 * @param list<array{sku: string, count: int}> $lines
 * @return array<string, int>
 */
function countBySku(array $lines): array
{
    $counts = [];
    foreach ($lines as $line) {
        $counts[$line["sku"]] = ($counts[$line["sku"]] ?? 0) + $line["count"];
    }
    return $counts;
}
echo json_encode(countBySku([["sku" => "a", "count" => 2]])), "\n";
```

Output:
```text
{"a":2}
```

The analyzers have levels from loose to strict. In an old project, start low and write the existing problems into a **baseline** file, so only new code must be clean. Then raise the level step by step.

### Style and automatic upgrades

PHP-CS-Fixer and PHP_CodeSniffer check and fix the layout, so reviews can talk about content. Rector rewrites old code to newer syntax. A typical pipeline runs these four steps:

```bash
composer validate --strict
vendor/bin/php-cs-fixer check
vendor/bin/phpstan analyse src tests
vendor/bin/phpunit
```

### Exercise

`Reminder` has a method `isDue(): bool` that compares `$this->due` with `new DateTimeImmutable()`. Change the design so that a test can decide what "now" is, and show the check for one second before and exactly at the due time.

### Solution

```php
<?php
final readonly class Reminder
{
    public function __construct(private DateTimeImmutable $due) {}

    public function isDue(DateTimeImmutable $now): bool
    {
        return $now >= $this->due;
    }
}

$reminder = new Reminder(new DateTimeImmutable("2026-05-01 09:00:00"));
var_dump($reminder->isDue(new DateTimeImmutable("2026-05-01 08:59:59")));
var_dump($reminder->isDue(new DateTimeImmutable("2026-05-01 09:00:00")));
```

Output:
```text
bool(false)
bool(true)
```

The time is now an argument, so the test needs no waiting and no tricks. For a class that needs the time in many places, pass in a clock object.

### Key points

- A test prepares, acts and checks what the caller sees.
- `assertSame` is strict, and `assertEquals` is loose.
- Pass dependencies and the time in from outside, so a test can replace them.
- Static analysis finds type mistakes without running the code. A baseline makes it possible in old projects.

### Questions

Question: What is the difference between a stub and a mock?
Answer: A stub only returns prepared answers, so the code under test can run. A mock also has expectations about how it is called, and the test fails if they are not met. Use mocks for effects such as sending a mail.

Question: Why prefer assertSame over assertEquals?
Answer: assertSame compares type and value like ===. assertEquals compares loosely, so the text "10" passes for the number 10, and a wrong type can go unnoticed.

Question: What can PHPStan find that your tests may miss?
Answer: It checks every line, also those that no test runs. It reports calls to missing methods, values that may be null and wrong argument types. It does not know whether the logic is right, so you still need tests.

Question: A class creates its own mailer inside a method. Why is that a problem for tests?
Answer: The test cannot replace the mailer, so running it would send real mail or fail without a mail server. Receive the mailer through the constructor, typed as an interface, and pass a fake in the test.
