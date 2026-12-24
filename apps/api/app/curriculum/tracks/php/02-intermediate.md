---
title: Going further
level: intermediate
---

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

### Key points

- Yes.

### Questions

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

### Key points

- Without a default, match throws an error when a case is not handled.

### Questions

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

### Key points

- Placeholders stand only for values, and a column name is part of the query itself.

### Questions

Question: Why can you not use a placeholder for the column in ORDER BY, and what do you do instead?
Answer: Placeholders stand only for values, and a column name is part of the query itself. Compare the user's choice with a fixed list of allowed names and put only a name from that list into the SQL.
