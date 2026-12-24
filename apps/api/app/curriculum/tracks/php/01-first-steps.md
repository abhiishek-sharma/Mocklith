---
title: First steps
level: basic
---

## Run PHP and read your first script
PHP is a language made for building web pages on a server. A browser asks for a page, the server runs a PHP script, and the text that the script prints is sent back as the answer. The visitor sees only that text and never the PHP code.

You can also run PHP in a terminal, without a browser. That is the easiest way to learn, and it is how scheduled scripts and tools run. Install PHP with your system's package manager and check it:

```bash
php --version
php hello.php
php -r 'echo 2 + 3, "\n";'
php -a
```

The second line runs a file, `-r` runs a piece of code, and `-a` opens a prompt where you can type code line by line.

### A complete script

```php
<?php
// hello.php
$name = "Asha";
$visits = 3;

echo "Hello, $name\n";
echo "Visits: ", $visits + 1, "\n";
print "Done\n";
```

Output:
```text
Hello, Asha
Visits: 4
Done
```

Read it from the top.

- `<?php` tells PHP that code starts here. Text outside these tags is printed as it is.
- `//` starts a comment. `#` works too, and `/* ... */` can cover several lines.
- A **variable** starts with `$`. You create it by giving it a value. Names are case sensitive, so `$name` and `$Name` are two variables.
- Every statement ends with a semicolon.
- `echo` prints one or more values. `print` prints one. Everyone uses `echo`.
- `\n` is a line break. It works in double quotes only.

### PHP inside HTML

A PHP file can mix HTML and code. This is what PHP was first built for, and templates still use it:

```php
<?php $items = ["Tea", "Coffee"]; ?>
<ul>
<?php foreach ($items as $item): ?>
  <li><?= $item ?></li>
<?php endforeach; ?>
</ul>
```

Output:
```text
<ul>
  <li>Tea</li>
  <li>Coffee</li>
</ul>
```

`<?= $item ?>` is a short way to write `<?php echo $item; ?>`. In a file that holds only PHP code, leave out the closing `?>`. An empty line after it would be sent to the browser, and that can break things such as redirects, as you will see in the web chapter.

### A server for development

PHP has a small web server for your own computer:

```bash
php -S localhost:8000 -t public
```

It serves the files of the folder `public`. Open `http://localhost:8000` and PHP runs `public/index.php`. Never use this server for real visitors. It is made for development and handles very little load. In production a web server such as nginx or Apache passes requests to PHP.

### What makes PHP different

In the usual setup, every request starts with empty memory. PHP runs your script from the first line, sends the answer and throws all variables away. So a variable from one request does not exist in the next one. Anything that must stay goes to a database, a file, a cache or a session. This model is simple and safe, because a bug in one request rarely damages another.

### See your errors

While you learn, show every error. Put this at the top of a script, or set it in the file `php.ini`, whose place `php --ini` prints:

```php
<?php
error_reporting(E_ALL);
ini_set("display_errors", "1");
```

On a real site you do the opposite: errors go to a log file, and visitors see a plain error page. Error messages show file names and queries, and those help an attacker.

To look inside a value, use `var_dump($value)`. It prints the type and the content, which `echo` does not.

### Exercise

Write a script with the variables `$product` ("Lamp"), `$price` (40) and `$count` (3). It prints one line: `3 x Lamp = 120`.

### Solution

```php
<?php
$product = "Lamp";
$price = 40;
$count = 3;

echo "$count x $product = ", $price * $count, "\n";
```

Output:
```text
3 x Lamp = 120
```

Variables are filled in inside double quotes, and the calculation is passed to `echo` as another value.

### Key points

- PHP runs on the server, and the browser gets only what the script prints.
- Every request starts with empty memory, so state lives in a database, cache, file or session.
- Leave out the closing `?>` in files with only PHP code.
- Show errors while you develop, and log them in production.

### Questions

Question: What happens to the variables of a PHP script after the request ends?
Answer: They are thrown away. In the usual setup each request starts with fresh memory, so data that must survive has to be stored in a database, cache, file or session.

Question: Why do PHP files with only code leave out the closing tag?
Answer: Anything after the closing tag, even an empty line, is sent as output. That can end up in the page and can stop headers, cookies and redirects from working, because headers must be sent before output.

Question: Can you use the built-in server in production?
Answer: No. It is made for development and cannot handle real traffic well. Use nginx or Apache together with PHP-FPM, or another real application server.

## Types, conversion and comparison
A form field always reaches PHP as text, and a database may hand you a number as text too. So a value that looks like a number is often a string. PHP converts between types on its own in many places. This is comfortable, and it is also the source of many bugs, so learn the rules early.

### The types

| Type | Example | Meaning |
|---|---|---|
| `int` | `42` | whole number, 64 bits on most systems |
| `float` | `4.5` | number with a fraction |
| `string` | `"tea"` | text, stored as bytes |
| `bool` | `true` | true or false |
| `array` | `[1, 2]` | list or map |
| `object` | `new Order()` | instance of a class |
| `null` | `null` | no value |

A variable has no fixed type. Its value has one, and you can put a value of another type into the same variable. Parameters, return values and class properties can have a **declared type**, and PHP checks it while the program runs.

### Conversion

You convert on purpose with a cast such as `(int)`, `(float)`, `(string)` or `(bool)`.

```php
<?php
var_dump((int) "42 apples");
var_dump("5" + "2.5");
var_dump(7 / 2, intdiv(7, 2), 7 % 2);
var_dump(0.1 + 0.2 == 0.3);
var_dump((bool) "0", (bool) "0.0", (bool) []);
```

Output:
```text
int(42)
float(7.5)
float(3.5)
int(3)
int(1)
bool(false)
bool(false)
bool(true)
bool(false)
```

- A cast to int reads digits from the start and drops the rest, with no error.
- `+` on two numeric strings gives a number. If one side is a word, as in `"abc" + 1`, PHP throws a `TypeError`.
- `/` gives a float when the result is not whole. `intdiv` gives the whole part.
- Floats are not exact. Store money as whole cents in an int, and compare floats by checking that their difference is tiny.

These values count as false: `false`, `0`, `0.0`, `""`, `"0"`, `[]` and `null`. Everything else is true, also `"0.0"` and `"false"`. The string `"0"` is the one that surprises people.

### Loose and strict comparison

`==` may convert before it compares. `===` is true only if the type and the value are both the same.

```php
<?php
var_dump("10" == "1e1");
var_dump("10" === "1e1");
var_dump(0 == "a");
var_dump(null == false);
var_dump(in_array("1e1", ["10"]));
var_dump(in_array("1e1", ["10"], true));
```

Output:
```text
bool(true)
bool(false)
bool(false)
bool(true)
bool(true)
bool(false)
```

Two strings that both look like numbers are compared as numbers, so `"10" == "1e1"` is true. Since PHP 8, a number compared with a word is compared as text, so `0 == "a"` is false. In PHP 7 it was true. Use `===` and `!==` as your default. `in_array`, `array_search` and `switch` also compare loosely, and the first two take a third argument, `true`, that makes them strict.

The operator `<=>` returns -1, 0 or 1 for smaller, equal or larger. You will use it for sorting.

### Null and missing values

| Expression | Meaning |
|---|---|
| `$a ?? $b` | `$a` if it exists and is not null, otherwise `$b` |
| `$a ??= $b` | set `$a` to `$b` only if it is null or missing |
| `$a ?: $b` | `$a` if it counts as true, otherwise `$b` |
| `isset($a)` | true if it exists and is not null |
| `empty($a)` | true if it is missing or counts as false |
| `$user?->name` | null if `$user` is null, otherwise the name |

Prefer `??` when 0 or an empty text is a valid value. `$count ?: 10` turns a count of 0 into 10.

### Strict types

With `declare(strict_types=1);` as the first statement, calls made **in that file** no longer convert scalar arguments. Passing `"5"` to an `int` parameter throws a `TypeError`. The only exception is that an int is accepted for a float. Most modern projects put this line in every file, so mistakes show up where they happen.

> `strict_types` does not change `==` or arithmetic. It affects typed parameters, return values and typed properties.

### Exercise

Write `isWhole(string $text): bool`. It returns true only if the text consists of digits, so `"12"` is true, and `"12a"`, `""` and `"1.5"` are false. Do not use a cast.

### Solution

```php
<?php
declare(strict_types=1);

function isWhole(string $text): bool
{
    return ctype_digit($text);
}

foreach (["12", "12a", "", "1.5"] as $text) {
    echo json_encode($text), " ", isWhole($text) ? "yes" : "no", "\n";
}
```

Output:
```text
"12" yes
"12a" no
"" no
"1.5" no
```

`ctype_digit` checks each character of a string and is false for an empty one. A cast would have turned `"12a"` into 12 without complaint. For user input, `filter_var($text, FILTER_VALIDATE_INT)` is also common, and it returns the int or `false`.

### Key points

- `==` may convert types first, and `===` compares type and value. Use `===` by default.
- `"0"`, `0`, `""`, `[]` and `null` count as false, but `"0.0"` counts as true.
- `??` checks only for null or missing, and `?:` replaces every value that counts as false.
- `declare(strict_types=1)` stops silent conversion of arguments in calls made in that file.

### Questions

Question: Why do most PHP teams use === instead of == everywhere?
Answer: The loose == may convert types before comparing, so different values can count as equal, for example "10" and "1e1". The strict === checks type and value, so its result is easy to predict.

Question: What is the difference between ?? and ?: in PHP?
Answer: ?? uses the right side only if the left side is null or does not exist, and it gives no warning for a missing key. ?: uses the right side for every value that counts as false, so it also replaces 0, "0" and an empty string.

Question: Which file decides whether strict_types applies to a call, the caller's or the function's?
Answer: The file in which the call is written. A function in a strict file still accepts converted arguments when it is called from a file without the declaration.

Question: Why should prices not be stored as floats?
Answer: Floats are stored in binary and cannot hold most decimal fractions exactly, so 0.1 + 0.2 is not equal to 0.3. Small errors add up in totals. Store whole cents in an integer, or use a decimal type in the database.

## Strings and text functions
Most of what a web program does is take text apart and put text together. PHP has a large set of functions for that. This lesson shows the ones you use every week, and the traps with quotes and with letters outside English.

### Quotes

Single quotes keep everything as written. Double quotes fill in variables and read codes such as `\n`.

```php
<?php
$user = ["name" => "Ben"];
$price = 12;

echo 'Price: $price\n', "\n";
echo "Price: $price EUR\n";
echo "Name: {$user['name']}\n";
echo "A" . "B" . 3, "\n";

$text = <<<TEXT
    Dear {$user['name']},
      your order is ready.
    TEXT;
echo $text, "\n";
```

Output:
```text
Price: $price\n
Price: 12 EUR
Name: Ben
AB3
Dear Ben,
  your order is ready.
```

Put anything more complex than a plain variable into `{}`. The dot joins strings. The last form is a **heredoc**: text over several lines between two markers. The spaces in front of the closing marker are removed from every line. With `<<<'TEXT'` in single quotes, called a nowdoc, nothing is filled in.

### The everyday functions

| Function | Does |
|---|---|
| `strlen($s)`, `mb_strlen($s)` | number of bytes, number of characters |
| `trim($s)`, `ltrim`, `rtrim` | remove spaces and line breaks at the ends |
| `str_contains`, `str_starts_with`, `str_ends_with` | search, return a bool |
| `strpos($s, "x")` | position of the first match, or `false` |
| `substr($s, 0, 5)` | part of a string |
| `str_replace("a", "b", $s)` | replace all matches |
| `explode(",", $s)`, `implode(",", $a)` | text to array, array to text |
| `strtolower`, `strtoupper`, `ucfirst` | change case |
| `number_format(1234.5, 2)` | `1,234.50` |
| `sprintf("%05.2f", $n)` | build text from a pattern |
| `str_pad($s, 8, " ", STR_PAD_LEFT)` | fill to a width |

`strpos` hides a classic trap. If the match is at the start, the position is 0, and 0 counts as false. So write `strpos($s, "x") !== false`, or better, `str_contains($s, "x")`.

```php
<?php
$line = "  sku-7; Desk lamp ;40 ";
[$sku, $title, $price] = array_map("trim", explode(";", $line));

echo strtoupper($sku), "\n";
printf("%-12s|%8.2f\n", $title, $price);
echo ucwords("green tea cup"), "\n";
var_dump(str_starts_with($sku, "sku-"));
```

Output:
```text
SKU-7
Desk lamp   |   40.00
Green Tea Cup
bool(true)
```

In a pattern, `%s` stands for text, `%d` for a whole number and `%.2f` for two decimals. `%-12s` pads to 12 characters on the right, and `%8.2f` pads on the left. `printf` prints the result, and `sprintf` returns it.

### Text is bytes

A PHP string is a row of bytes. In **UTF-8**, the encoding of nearly all web text, an English letter takes one byte, and many other characters take two to four. The plain functions count bytes. The `mb_` functions, from the `mbstring` extension, count characters.

```php
<?php
$city = "Köln";
echo strlen($city), " ", mb_strlen($city), "\n";
echo mb_strtoupper($city), "\n";
echo mb_substr($city, 0, 2), "\n";
```

Output:
```text
5 4
KÖLN
Kö
```

`substr($city, 0, 2)` would cut the second letter in half and give broken text. So use `mb_substr`, `mb_strlen` and `mb_strtoupper` for text that people read. Use the plain ones for bytes, such as the size of a file.

### Regular expressions

A **regular expression** is a pattern for text. PHP's functions start with `preg_`. The pattern sits between two delimiters, usually `/`.

```php
<?php
$log = "GET /orders/42 200";
if (preg_match('/^(\w+) \/orders\/(\d+)/', $log, $match) === 1) {
    echo $match[1], " ", $match[2], "\n";
}
echo preg_replace('/\s+/', " ", "too   many\n spaces"), "\n";
echo implode("|", preg_split('/[,;]\s*/', "a, b;c")), "\n";
```

Output:
```text
GET 42
too many spaces
a|b|c
```

`preg_match` returns 1 for a match, 0 for none and `false` for a broken pattern. The third argument receives the match and its groups. Add `u` after the last delimiter for UTF-8 text. For fixed text, `str_contains` and `str_replace` are faster and easier to read.

### Exercise

Write `slug(string $title): string` for page addresses. `slug("  Hello, New World! ")` returns `hello-new-world`.

### Solution

```php
<?php
function slug(string $title): string
{
    $text = preg_replace('/[^a-z0-9]+/', "-", strtolower($title));
    return trim($text, "-");
}

echo slug("  Hello, New World! "), "\n";
```

Output:
```text
hello-new-world
```

Every run of other characters becomes one dash, and `trim` with a second argument removes the dashes at the ends.

### Key points

- Double quotes fill in variables and codes, and single quotes do not.
- `strpos` can return 0, which counts as false, so compare with `!== false` or use `str_contains`.
- `strlen` counts bytes, and `mb_strlen` counts characters.
- Use `preg_` functions for patterns and plain functions for fixed text.

### Questions

Question: A check with if (strpos($text, "abc")) fails although the text starts with abc. Why?
Answer: strpos returns the position 0, and 0 counts as false. Compare with !== false, or use str_contains or str_starts_with, which return a bool.

Question: Why does strlen("Köln") return 5?
Answer: strlen counts bytes, and in UTF-8 the letter with two dots takes two bytes. mb_strlen counts characters and returns 4.

Question: What is the difference between a heredoc and a nowdoc?
Answer: Both hold text over several lines. A heredoc behaves like double quotes and fills in variables. A nowdoc has its opening marker in single quotes and keeps the text exactly as written.

## Conditions, match and loops
A program must choose and repeat. PHP has the forms that you know from other languages, and one newer form, `match`, that prevents a common class of mistakes.

### if and the short forms

```php
<?php
$total = 80;
$member = true;

if ($total >= 100) {
    $shipping = 0;
} elseif ($member && $total >= 50) {
    $shipping = 3;
} else {
    $shipping = 6;
}
echo $shipping, "\n";

$label = $member ? "member" : "guest";
echo $label, "\n";
```

Output:
```text
3
member
```

`&&` means and, `||` means or, and `!` means not. Both `&&` and `||` stop as soon as the result is known. So `$user !== null && $user->active` is safe, because the right side does not run when the user is null. PHP also has the words `and` and `or`, but they bind more weakly than `=`. In `$ok = true and false;`, `$ok` becomes true. Use the symbols.

### match and switch

The old `switch` compares loosely and falls through to the next case if you forget `break`. `match` fixes both and returns a value.

```php
<?php
function describe(int $status): string
{
    return match (true) {
        $status === 404 => "not found",
        $status >= 500 => "server error",
        $status >= 400 => "client error",
        default => "fine",
    };
}

$method = "PUT";
$action = match ($method) {
    "GET", "HEAD" => "read",
    "POST" => "create",
    "PUT", "PATCH" => "change",
};
echo $action, "\n";
echo describe(404), ", ", describe(503), ", ", describe(200), "\n";
```

Output:
```text
change
not found, server error, fine
```

`match` compares with `===`. Several values can share an arm. If no arm fits and there is no `default`, it throws an `UnhandledMatchError`. That is useful: a forgotten case fails loudly and does not give a wrong result in silence. With `match (true)` each arm holds a condition, and the first true one wins, so put the most specific first.

| Point | `switch` | `match` |
|---|---|---|
| Comparison | loose `==` | strict `===` |
| Falls through | yes, without `break` | never |
| Gives a value | no | yes |
| No fit | does nothing | throws an error |

### Loops

`foreach` goes through an array and is the loop you will use most. `for` counts, `while` runs as long as a condition is true, and `do ... while` checks after the first round.

```php
<?php
$stock = ["tea" => 4, "coffee" => 0, "water" => 9];

foreach ($stock as $name => $count) {
    if ($count === 0) {
        continue;
    }
    echo "$name: $count\n";
}

for ($i = 3; $i > 0; $i--) {
    echo $i, " ";
}
echo "\n";

$n = 100;
while (true) {
    $n = intdiv($n, 3);
    if ($n < 5) {
        break;
    }
}
echo $n, "\n";
```

Output:
```text
tea: 4
water: 9
3 2 1 
3
```

`continue` skips to the next round, and `break` leaves the loop. In nested loops, `break 2` leaves two of them. If you need that often, move the inner loop into a function and use `return`.

`foreach` works on the values as they were at the start, so adding items to the array inside the loop does not make the loop longer. With `foreach ($items as &$item)` you get a reference and can change the items in place. That has a trap that the lesson on copies and references explains. The safe way is to write through the key: `$items[$key] = ...`.

### Leave early

Deeply nested conditions are hard to read. Handle the special cases first and return, so the normal path stays at the left edge:

```php
<?php
function fee(?int $weight): string
{
    if ($weight === null) {
        return "unknown weight";
    }
    if ($weight > 30) {
        return "too heavy";
    }
    return "fee " . (5 + $weight);
}

echo fee(null), "; ", fee(40), "; ", fee(10), "\n";
```

Output:
```text
unknown weight; too heavy; fee 15
```

These early checks are called **guard clauses**.

### Exercise

Print the numbers from 1 to 15 on one line, separated by spaces. Print `Fizz` for multiples of 3, `Buzz` for multiples of 5 and `FizzBuzz` for multiples of both. Use `match (true)`.

### Solution

```php
<?php
$parts = [];
for ($i = 1; $i <= 15; $i++) {
    $parts[] = match (true) {
        $i % 15 === 0 => "FizzBuzz",
        $i % 5 === 0 => "Buzz",
        $i % 3 === 0 => "Fizz",
        default => $i,
    };
}
echo implode(" ", $parts), "\n";
```

Output:
```text
1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz
```

The test for 15 comes first, because the first true arm wins.

### Key points

- `match` compares strictly, never falls through, returns a value and throws if nothing fits.
- `switch` compares loosely and needs `break`.
- `&&` and `||` stop as soon as the result is known.
- Guard clauses keep the normal path free of nesting.

### Questions

Question: How does match differ from switch?
Answer: match compares with ===, returns a value, never falls through and throws an UnhandledMatchError if no arm fits. switch compares with ==, needs break, returns nothing and skips silently when no case fits.

Question: What does $ok = true and false; store in $ok, and why?
Answer: It stores true. The word and binds more weakly than the assignment, so PHP reads it as ($ok = true) and false. Use && to avoid this.

Question: Why might you leave out the default arm in a match?
Answer: Without a default, an unexpected value throws an error at once. If someone adds a new case later, the missing arm shows up in tests and logs and is not handled wrongly in silence.
