---
title: Objects and errors
level: intermediate
---

## Classes, properties and visibility
When data and the rules for it are spread over many functions, any code can put the data into a wrong state. A **class** keeps both together. It describes a kind of object: its **properties** hold data, and its **methods** work on that data.

```php
<?php
declare(strict_types=1);

final class Account
{
    private int $cents = 0;

    public function __construct(public readonly string $owner) {}

    public function deposit(int $cents): void
    {
        if ($cents <= 0) {
            throw new InvalidArgumentException("Amount must be positive");
        }
        $this->cents += $cents;
    }

    public function balance(): int
    {
        return $this->cents;
    }
}

$account = new Account("Mina");
$account->deposit(500);
$same = $account;
$same->deposit(100);
echo $account->owner, " ", $account->balance(), "\n";
```

Output:
```text
Mina 600
```

- `new Account("Mina")` creates an object and calls the **constructor**, the method `__construct`.
- `public readonly string $owner` inside the constructor declares a property and fills it. This is **constructor promotion**, and it saves you from writing each name four times.
- `$this` is the object that the method was called on, and `->` reaches its properties and methods.
- `readonly` allows a property to be set once, inside the class.
- `final` says that no other class may extend this one.

`$same = $account` does not copy the object. Both variables hold a **handle** to the same object, so the second deposit shows through both. This is the opposite of arrays, which are copied.

### Visibility

| Word | Who can use it |
|---|---|
| `public` | everyone |
| `protected` | the class and the classes that extend it |
| `private` | only this class |

Start with `private` and open up what others need. Here nobody can set the balance directly, so the rule about positive amounts always holds. That is what **encapsulation** means.

PHP 8.4 adds two features for this. With `public private(set) int $cents`, everyone may read the property and only the class may write it. **Property hooks** let you attach a `get` or `set` block to a property, so a check runs on every write. Before 8.4 you write methods for the same purpose.

### Typed properties

A typed property without a default starts as **uninitialized**, which is not the same as null. Reading it throws an error: "must not be accessed before initialization". Give it a default or set it in the constructor.

### Static members and constants

A `static` method or property belongs to the class and not to one object. You call it with `::`. Constants hold fixed values.

```php
<?php
final class Temperature
{
    public const float ABSOLUTE_ZERO = -273.15;

    private function __construct(public readonly float $celsius) {}

    public static function fromFahrenheit(float $value): self
    {
        return new self(($value - 32) * 5 / 9);
    }
}

echo Temperature::fromFahrenheit(212)->celsius, "\n";
echo Temperature::ABSOLUTE_ZERO, "\n";
```

Output:
```text
100
-273.15
```

A static method that returns an object is called a **named constructor**. It is a good use of `static`, since the name explains what the number means. Avoid static properties that change. They are global variables with another name, and they make tests depend on each other. Types on constants need PHP 8.3.

### Magic methods

PHP calls some methods by itself. Their names start with two underscores.

| Method | Called when |
|---|---|
| `__construct`, `__destruct` | an object is created or destroyed |
| `__toString` | the object is used as text |
| `__get`, `__set`, `__isset` | a property that is missing or not visible is used |
| `__call`, `__callStatic` | a method that is missing or not visible is called |
| `__invoke` | the object is called like a function |
| `__clone` | the object was cloned |

Frameworks build on `__get` and `__call`. In your own code use them rarely, since editors and analyzers cannot see what they provide.

### Comparing objects

`$a == $b` is true if both have the same class and equal properties. `$a === $b` is true only if both are the same object. `$x instanceof Account` checks the type.

### Exercise

Write a class `Cart` with a private array of lines, `add(string $sku, int $count): void`, which adds to an existing count, and `totalCount(): int`. After adding 2 of `a`, 1 of `b` and 3 of `a`, the total count is 6.

### Solution

```php
<?php
final class Cart
{
    /** @var array<string, int> */
    private array $lines = [];

    public function add(string $sku, int $count): void
    {
        $this->lines[$sku] = ($this->lines[$sku] ?? 0) + $count;
    }

    public function totalCount(): int
    {
        return array_sum($this->lines);
    }
}

$cart = new Cart();
$cart->add("a", 2);
$cart->add("b", 1);
$cart->add("a", 3);
echo $cart->totalCount(), "\n";
```

Output:
```text
6
```

The sku is the key, so adding the same product again changes its count. No other code can put a wrong line into the cart.

### Key points

- Constructor promotion declares and fills properties in the parameter list.
- A variable holds a handle to an object, so an assignment does not copy the object.
- Make properties private and let methods guard the rules.
- `==` compares class and content of objects, and `===` asks whether they are the same object.

### Questions

Question: What does $b = $a do when $a holds an object, and when it holds an array?
Answer: For an object, both variables hold a handle to the same object, so a change through one is seen through the other. For an array, $b behaves as a separate copy, and changes to it do not affect $a.

Question: You read a typed property and get "must not be accessed before initialization". What happened?
Answer: A property with a type and no default value starts uninitialized, not null. Nothing set it before it was read. Set it in the constructor or give it a default value.

Question: When is a static method a good choice?
Answer: When it needs no object, such as a named constructor that builds an instance from another format. Static state that changes is a bad idea, because it behaves like a global variable and makes tests depend on each other.

## Inheritance, interfaces and traits
Two classes often share something. PHP offers three ways to express that, and choosing the right one is a favorite interview topic. An **interface** says what an object can do. A **parent class** passes on code and a type. A **trait** copies methods into a class.

### Interfaces

```php
<?php
interface Notifier
{
    public function send(string $to, string $text): void;
}

final class LogNotifier implements Notifier
{
    /** @var string[] */
    public array $lines = [];

    public function send(string $to, string $text): void
    {
        $this->lines[] = "$to: $text";
    }
}

final class Signup
{
    public function __construct(private Notifier $notifier) {}

    public function register(string $email): void
    {
        $this->notifier->send($email, "Welcome");
    }
}

$log = new LogNotifier();
(new Signup($log))->register("asha@example.com");
echo $log->lines[0], "\n";
```

Output:
```text
asha@example.com: Welcome
```

`Signup` does not know how the message travels. It asks for any `Notifier`. In production you pass a class that sends mail, and in a test you pass `LogNotifier` and look at the lines. Giving a class the objects it needs from outside is called **dependency injection**. It is the most useful design habit in PHP.

A class can implement several interfaces. Everything in an interface is public.

### Abstract classes

An **abstract class** cannot be created directly. It holds shared code and leaves some methods for its children to write.

```php
<?php
abstract class Report
{
    public function render(): string
    {
        return strtoupper($this->title()) . "\n" . implode("\n", $this->rows());
    }

    abstract protected function title(): string;

    /** @return string[] */
    abstract protected function rows(): array;
}

final class StockReport extends Report
{
    protected function title(): string
    {
        return "Stock";
    }

    protected function rows(): array
    {
        return ["tea 4", "coffee 0"];
    }
}

echo (new StockReport())->render(), "\n";
```

Output:
```text
STOCK
tea 4
coffee 0
```

A child can replace a method of its parent and reach the original with `parent::render()`. The new method must accept at least what the old one accepted, and its return type must be the same or narrower. Add the attribute `#[\Override]` (PHP 8.3) above such a method, and PHP reports an error if the parent has no method with that name. That catches typing mistakes and later renames.

A class extends only **one** parent, and the child depends on the parent's inner details. So keep the tree flat. Use inheritance if the child really is a kind of the parent. If you only want to reuse code, put it into its own class and pass an object of it in. This is called **composition**.

### self and static

Inside a parent class, `self` means the class in which the code is written. `static` means the class that was called. `return new static()` in a parent therefore creates an object of the child. This is called **late static binding**.

### Traits

A trait holds methods that several unrelated classes copy with `use`:

```php
<?php
trait HasTags
{
    private array $tags = [];

    public function tag(string $name): static
    {
        $this->tags[$name] = true;
        return $this;
    }

    public function tags(): string
    {
        return implode(",", array_keys($this->tags));
    }
}

final class Photo
{
    use HasTags;
}

$photo = (new Photo())->tag("sea")->tag("summer");
echo $photo->tags(), "\n";
var_dump($photo instanceof HasTags);
```

Output:
```text
sea,summer
bool(false)
```

A trait is not a type, so `instanceof` is false. If two traits have a method with the same name, you must choose one with `insteadof`. Traits hide where a method comes from and can touch the class's private data. Use them for small, independent abilities.

### Which one to choose

| You want | Use |
|---|---|
| a promise that several classes keep | interface |
| shared code for one family of classes | abstract class |
| the same small ability in unrelated classes | trait |
| to reuse a piece of logic | composition: pass in an object |

### Exercise

Write an interface `Discount` with `apply(int $cents): int`, a class `Percent` that lowers by a percent, and a class `Chain` that applies several discounts in order and is a `Discount` itself. 10 percent and then 50 percent of 1000 give 450.

### Solution

```php
<?php
interface Discount
{
    public function apply(int $cents): int;
}

final class Percent implements Discount
{
    public function __construct(private int $percent) {}

    public function apply(int $cents): int
    {
        return intdiv($cents * (100 - $this->percent), 100);
    }
}

final class Chain implements Discount
{
    /** @var Discount[] */
    private array $steps;

    public function __construct(Discount ...$steps)
    {
        $this->steps = $steps;
    }

    public function apply(int $cents): int
    {
        foreach ($this->steps as $step) {
            $cents = $step->apply($cents);
        }
        return $cents;
    }
}

echo (new Chain(new Percent(10), new Percent(50)))->apply(1000), "\n";
```

Output:
```text
450
```

`Chain` can stand wherever one discount is expected, so the calling code does not change when a second discount appears.

### Key points

- An interface describes what an object can do, and a class can implement several.
- An abstract class shares code, and a class can extend only one parent.
- A trait copies methods into a class and is not a type.
- Pass dependencies in through the constructor, typed as interfaces, so tests can replace them.

### Questions

Question: When do you choose an interface over an abstract class?
Answer: Choose an interface when you only need a promise about methods and the classes are otherwise unrelated, since a class can implement many. Choose an abstract class when a family of classes should also share code and state.

Question: What is the difference between self and static in a method of a parent class?
Answer: self always means the class where the code is written. static means the class that was used in the call, so new static() called on a child creates a child object. This is late static binding.

Question: Why is composition often better than inheritance for reusing code?
Answer: Inheritance ties the child to the parent's inner details and allows only one parent. With composition you pass in an object that does the work, so you can replace it, combine several and test each part alone.

Question: How does dependency injection make testing easier?
Answer: The class receives its collaborators through the constructor and does not create them. A test can pass a simple fake that implements the same interface, so no mail is sent and no database is needed.

## Value objects, enums and cloning
Look at `function pay(int $amount, string $currency, string $status)`. Every caller can pass a wrong currency, a misspelled status or euros where cents were meant. Small types of your own remove these mistakes. PHP has two good tools for them: readonly classes and enums.

### Value objects

A **value object** is a small object that stands for a value, such as an amount of money or an email address. It checks its data in the constructor and never changes afterwards.

```php
<?php
declare(strict_types=1);

final readonly class Money
{
    public function __construct(public int $cents, public string $currency)
    {
        if (!in_array($currency, ["EUR", "USD"], true)) {
            throw new InvalidArgumentException("Unknown currency $currency");
        }
    }

    public function add(Money $other): self
    {
        if ($other->currency !== $this->currency) {
            throw new InvalidArgumentException("Currencies differ");
        }
        return new self($this->cents + $other->cents, $this->currency);
    }
}

$price = new Money(500, "EUR");
$total = $price->add(new Money(250, "EUR"));
echo $price->cents, " ", $total->cents, "\n";
var_dump($total == new Money(750, "EUR"));

try {
    $price->cents = 0;
} catch (Error $error) {
    echo $error->getMessage(), "\n";
}
```

Output:
```text
500 750
bool(true)
Cannot modify readonly property Money::$cents
```

`readonly class` makes all properties readonly (PHP 8.2). To "change" the object, `add` returns a new one. Every function that receives a `Money` can trust it, because a wrong one cannot exist. Compare two value objects with `==`, since you care about the content.

> `readonly` protects the property, not what it points to. If a readonly property holds an object that can change, such as `DateTime`, that object can still be modified.

### Enums

An **enum** is a type with a fixed set of values, its cases.

```php
<?php
enum Status: string
{
    case Paid = "paid";
    case Failed = "failed";
    case Refunded = "refunded";

    public function isFinal(): bool
    {
        return match ($this) {
            self::Refunded => true,
            self::Paid, self::Failed => false,
        };
    }
}

$status = Status::from("paid");
echo $status->name, " ", $status->value, "\n";
var_dump($status === Status::Paid, $status->isFinal());
var_dump(Status::tryFrom("lost"));
echo implode(",", array_column(Status::cases(), "value")), "\n";
```

Output:
```text
Paid paid
bool(true)
bool(false)
NULL
paid,failed,refunded
```

A function with a parameter `Status $status` cannot receive a misspelled word. This is a **backed enum**: every case has a string or int, which you store in the database. `from` turns the stored value into a case and throws if it is unknown. `tryFrom` returns null instead, which suits user input. `cases` lists all cases, for example for a select box.

An enum without values, `enum Suit { case Hearts; ... }`, is called a pure enum. Enums can have methods and implement interfaces, but they hold no changing data. Each case exists exactly once, so `===` works.

### Cloning

Sometimes you do want a copy of an object. `clone $x` makes a new object with the same property values. The copy is **shallow**: if a property holds another object, both copies share it. The method `__clone` runs on the new object, and there you can copy the inner objects too.

```php
<?php
final class Address
{
    public function __construct(public string $city) {}
}

final class Person
{
    public function __construct(public string $name, public Address $home) {}
}

$a = new Person("Mina", new Address("Oslo"));
$b = clone $a;
$b->name = "Ben";
$b->home->city = "Rome";
echo $a->name, " ", $a->home->city, "\n";
```

Output:
```text
Mina Rome
```

The name is separate, but the address is shared, so Mina moved to Rome as well. Add `public function __clone() { $this->home = clone $this->home; }` to `Person` to fix it. If `Address` were readonly, sharing would do no harm, and that is one more reason to prefer objects that never change.

For a changed copy of a readonly object, you often see a method with a name such as `withCity`, which builds a new object with one different value.

### Exercise

Write a readonly class `DateRange` with two `DateTimeImmutable` values, `$from` and `$to`. The constructor throws if `$to` is before `$from`. Add `contains(DateTimeImmutable $day): bool`, where both ends count. For the range from 2026-03-01 to 2026-03-10, the 10th is inside and the 11th is not.

### Solution

```php
<?php
final readonly class DateRange
{
    public function __construct(
        public DateTimeImmutable $from,
        public DateTimeImmutable $to,
    ) {
        if ($to < $from) {
            throw new InvalidArgumentException("The range ends too early");
        }
    }

    public function contains(DateTimeImmutable $day): bool
    {
        return $day >= $this->from && $day <= $this->to;
    }
}

$day = fn (string $text) => new DateTimeImmutable($text);
$range = new DateRange($day("2026-03-01"), $day("2026-03-10"));
var_dump($range->contains($day("2026-03-10")));
var_dump($range->contains($day("2026-03-11")));
```

Output:
```text
bool(true)
bool(false)
```

Date objects can be compared with `<` and `>=`. `DateTimeImmutable` never changes, so the range stays valid after it was checked.

### Key points

- A value object checks its data once and never changes, so all code can trust it.
- `readonly` stops a new assignment, but an object inside can still change.
- A backed enum turns stored strings into a safe type with `from` and `tryFrom`.
- `clone` copies one level, and inner objects are shared unless `__clone` copies them.

### Questions

Question: A readonly property holds a DateTime object. Can the date still change, and why?
Answer: Yes. Readonly stops you from putting another object into the property, but it does not freeze the object inside. A DateTime can still be modified, so use DateTimeImmutable when the value must not change.

Question: What is the difference between from and tryFrom on a backed enum?
Answer: Both turn a stored value into a case. from throws a ValueError for an unknown value, which fits data that must be right. tryFrom returns null, which fits user input that you want to check yourself.

Question: Why use an enum instead of class constants for an order status?
Answer: A parameter typed as the enum accepts only real cases, while a constant is just a string and any string would pass. Enums can also have methods, list their cases and work with match, which throws when a new case was forgotten.

## Errors and exceptions
Things go wrong: a file is missing, a payment is refused, a programmer passes null. If you ignore a failure, the program goes on with wrong data and breaks somewhere else. An **exception** stops the normal path and jumps to the nearest code that says it can handle the problem.

```php
<?php
function readPort(array $config): int
{
    $port = $config["port"] ?? throw new RuntimeException("No port set");
    if ($port < 1 || $port > 65535) {
        throw new RangeException("Bad port $port");
    }
    return $port;
}

foreach ([["port" => 80], [], ["port" => 70000]] as $config) {
    try {
        echo readPort($config), "\n";
    } catch (RangeException $e) {
        echo "range: ", $e->getMessage(), "\n";
    } catch (RuntimeException $e) {
        echo "runtime: ", $e->getMessage(), "\n";
    } finally {
        echo "checked\n";
    }
}
```

Output:
```text
80
checked
runtime: No port set
checked
range: Bad port 70000
checked
```

`throw` leaves the function at once. PHP looks at the `catch` blocks from top to bottom and runs the first whose type fits. `RangeException` is a child of `RuntimeException`, so it must come first. `finally` runs in every case, also after a `return` in the `try` block. Use it to give back a lock or a file.

### Error and Exception

Everything that can be thrown implements `Throwable`. It has two branches:

| Branch | Meaning | Examples |
|---|---|---|
| `Exception` | something in the world went wrong | `RuntimeException`, `PDOException`, `JsonException` |
| `Error` | the code itself is wrong | `TypeError`, `DivisionByZeroError`, `ArgumentCountError` |

`catch (Exception $e)` does not catch a `TypeError`. That is mostly good: a programming mistake should be seen and fixed, not hidden. Only the outermost code of an application catches `Throwable`, writes it to the log and shows a plain error page.

PHP also has an older system with warnings and notices. Reading a missing file with `file_get_contents` gives a warning and returns `false`, and the script goes on. Many teams and all large frameworks register a handler that turns every warning into an exception:

```php
<?php
set_error_handler(function (int $level, string $text, string $file, int $line) {
    throw new ErrorException($text, 0, $level, $file, $line);
});

try {
    $list = [1, 2];
    echo $list[9];
} catch (ErrorException $e) {
    echo $e->getMessage(), "\n";
}
```

Output:
```text
Undefined array key 9
```

### Your own exceptions

Give a problem its own class when the caller should react to it in a special way. Wrap a low level exception in one of your own when you cross a border between layers, and pass the old one as `previous`, so the log shows both.

```php
<?php
final class ProfileUnavailable extends RuntimeException {}

function loadProfile(string $json): array
{
    try {
        return json_decode($json, true, flags: JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        throw new ProfileUnavailable("Profile is broken", previous: $e);
    }
}

try {
    loadProfile("{oops");
} catch (ProfileUnavailable $e) {
    echo $e->getMessage(), " / ", $e->getPrevious()->getMessage(), "\n";
}
```

Output:
```text
Profile is broken / Syntax error
```

### Good habits

- Throw when a function cannot do what its name promises. Return `null` when "nothing found" is a normal answer.
- Catch only what you can handle: try again, use a fallback or show a message. If you cannot, let it pass.
- Never write an empty `catch`. If you decide to ignore a problem, log it and say why.
- Do not use exceptions for normal decisions in a loop. They cost more than an `if`, and they hide the flow.
- Do not show exception messages to visitors. They can contain paths, queries and user data.

### Exercise

Write `retry(int $times, callable $work): mixed`. It calls `$work` with the attempt number and returns its result. If `$work` throws a `RuntimeException`, it tries again, up to `$times` attempts, and then lets the last exception pass. Test it with work that fails twice and then returns `ok`.

### Solution

```php
<?php
function retry(int $times, callable $work): mixed
{
    for ($attempt = 1; ; $attempt++) {
        try {
            return $work($attempt);
        } catch (RuntimeException $e) {
            if ($attempt >= $times) {
                throw $e;
            }
        }
    }
}

echo retry(3, function (int $attempt): string {
    if ($attempt < 3) {
        echo "attempt $attempt failed\n";
        throw new RuntimeException("busy");
    }
    return "ok";
}), "\n";
```

Output:
```text
attempt 1 failed
attempt 2 failed
ok
```

A real version would also wait between attempts, a little longer each time. It would only retry work that is safe to repeat.

### Key points

- Order `catch` blocks from the most specific class to the most general.
- `Exception` is for problems in the world, and `Error` is for mistakes in the code. Both are `Throwable`.
- Pass the original exception as `previous` when you wrap it.
- Catch where you can act, and log everything else at the outer edge.

### Questions

Question: Why does catch (Exception $e) not catch a TypeError?
Answer: TypeError belongs to the Error branch, which is separate from Exception. Both implement Throwable. The split keeps programming mistakes from being swallowed by code that only expects outside failures.

Question: What does finally do if the try block returns?
Answer: It still runs, just before the function returns to its caller. That makes it the right place to release locks and close resources. Do not return from finally, because that replaces the first return value or hides an exception.

Question: When should a function return null instead of throwing?
Answer: When the absence of a result is a normal answer that the caller expects, such as searching for a user by email. Throw when the function cannot keep its promise, such as loading a configuration that must exist.

Question: Why pass the previous exception when you throw your own?
Answer: The caller deals with an exception that fits its level, and the log still shows the original cause with its message and stack trace. Without it, the real reason of the failure is lost.
