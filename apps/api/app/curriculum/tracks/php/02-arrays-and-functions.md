---
title: Arrays and functions
level: basic
---

## Arrays are ordered maps
Many languages have one type for lists and another for dictionaries. PHP has one type for both. An **array** maps keys to values and remembers the order in which you added them. A list is simply an array whose keys are 0, 1, 2 and so on.

```php
<?php
$colors = ["red", "green"];
$colors[] = "blue";
echo $colors[2], " ", count($colors), "\n";

$prices = ["tea" => 3, "coffee" => 5];
$prices["water"] = 1;
unset($prices["tea"]);
echo implode(", ", array_keys($prices)), "\n";

$order = ["id" => 7, "lines" => [["sku" => "a1", "count" => 2]]];
echo $order["lines"][0]["count"], "\n";
```

Output:
```text
blue 3
coffee, water
2
```

`$colors[] = ...` appends with the next free number as key. `unset` removes an item. Arrays can hold arrays, which is how decoded JSON and database rows look.

### Keys

A key is an int or a string. PHP changes other types without telling you:

- a string that is a plain whole number, such as `"5"`, becomes the int 5,
- `true` becomes 1 and `false` becomes 0,
- a float loses its fraction, and recent versions warn about this,
- `null` becomes an empty string.

So `$a["5"]` and `$a[5]` are the same item, but `"05"` stays a string.

### Reading safely

Reading a key that does not exist gives `null` and a warning. Three tools help:

| Code | Result |
|---|---|
| `$a["x"] ?? "default"` | the value, or the default if missing or null |
| `isset($a["x"])` | false if the key is missing or its value is null |
| `array_key_exists("x", $a)` | true if the key exists, even with a null value |

The difference matters when null has a meaning, for example "the user cleared this field".

### Unpacking and joining

You can take an array apart into variables, and spread one array into another with `...`:

```php
<?php
[$first, $second] = [10, 20];
["id" => $id, "name" => $name] = ["id" => 3, "name" => "Mina"];
echo "$first $second $id $name\n";

[$first, $second] = [$second, $first];
echo "$first $second\n";

$defaults = ["size" => 10, "sort" => "name"];
$chosen = ["size" => 50];
echo json_encode([...$defaults, ...$chosen]), "\n";
echo json_encode($chosen + $defaults), "\n";
echo json_encode(array_merge([1, 2], [3])), " ";
echo json_encode([1, 2] + [3]), "\n";
```

Output:
```text
10 20 3 Mina
20 10
{"size":50,"sort":"name"}
{"size":50,"sort":"name"}
[1,2,3] [1,2]
```

With string keys, `array_merge` and `...` let the **later** array win. The `+` operator keeps the **first** value for each key. For lists, `array_merge` appends, but `+` compares the keys 0, 1, 2, so the 3 above is lost. Use `+` only for maps with defaults.

### Arrays are values

If you assign an array to another variable or pass it to a function, you get a copy. Changing the copy leaves the original alone. This is different from JavaScript or Python.

```php
<?php
function addTax(array $prices): array
{
    foreach ($prices as $key => $price) {
        $prices[$key] = $price * 1.2;
    }
    return $prices;
}

$net = ["tea" => 10];
$gross = addTax($net);
echo $net["tea"], " ", $gross["tea"], "\n";
```

Output:
```text
10 12
```

The copy is cheap, because PHP shares the memory until one side changes. An advanced lesson shows how.

### A list with gaps

`unset($list[1])` and `array_filter` keep the other keys. The array is then no longer a real list, and `json_encode` writes a JSON object instead of a JSON array. `array_values` numbers the items again.

```php
<?php
$large = array_filter([4, 12, 30], fn (int $n): bool => $n > 10);
echo json_encode($large), "\n";
echo json_encode(array_values($large)), "\n";
var_dump(array_is_list($large));
```

Output:
```text
{"1":12,"2":30}
[12,30]
bool(false)
```

### Exercise

Write `countWords(string $text): array` that returns how often each word appears, in the order of first appearance. For `"to be or not to be"`, print the JSON of the result: `{"to":2,"be":2,"or":1,"not":1}`.

### Solution

```php
<?php
function countWords(string $text): array
{
    $counts = [];
    foreach (explode(" ", $text) as $word) {
        $counts[$word] = ($counts[$word] ?? 0) + 1;
    }
    return $counts;
}

echo json_encode(countWords("to be or not to be")), "\n";
```

Output:
```text
{"to":2,"be":2,"or":1,"not":1}
```

`?? 0` covers the first time a word appears. `array_count_values(explode(" ", $text))` does the same in one call.

### Key points

- One array type serves as list and map, and it keeps the order of insertion.
- The string key `"5"` is stored as the int 5.
- Assigning or passing an array gives a copy, not a shared array.
- After `array_filter` or `unset`, call `array_values` if you need a list.
- `array_merge` lets the later value win for string keys, and `+` keeps the first.

### Questions

Question: Your API returned a JSON array until you added array_filter, and now it sometimes returns an object. Why?
Answer: array_filter keeps the original keys, so the result can have gaps and no longer counts as a list. json_encode then writes an object. Use array_values to number the items from 0 again.

Question: What is the difference between isset($a["x"]) and array_key_exists("x", $a)?
Answer: isset is false when the key is missing and also when its value is null. array_key_exists is true whenever the key is there. Use the second when null is a valid value.

Question: How do $a + $b and array_merge($a, $b) differ?
Answer: For equal string keys, + keeps the value of the left array and array_merge takes the value of the right one. For numeric keys, + skips keys that already exist, while array_merge appends the values and numbers them again.

## Array functions for everyday work
Most code that handles data does four things: change every item, choose some items, combine items into one value, and sort. PHP has a function for each. They say what you want, and they save you from small loop mistakes.

### Map, filter, reduce

```php
<?php
$orders = [
    ["id" => 1, "total" => 40, "paid" => true],
    ["id" => 2, "total" => 25, "paid" => false],
    ["id" => 3, "total" => 90, "paid" => true],
];

$paid = array_filter($orders, fn (array $o): bool => $o["paid"]);
$totals = array_map(fn (array $o): int => $o["total"], $paid);
echo implode(",", $totals), " ", array_sum($totals), "\n";

$longest = array_reduce(
    ["fig", "banana", "kiwi"],
    fn (string $best, string $word): string =>
        strlen($word) > strlen($best) ? $word : $best,
    "",
);
echo $longest, "\n";
echo json_encode(array_column($orders, "total", "id")), "\n";
```

Output:
```text
40,90 130
banana
{"1":40,"2":25,"3":90}
```

`fn (...) => ...` is a short function. The next lesson explains it. `array_map` takes the function first, and `array_filter` takes the array first. Nobody remembers this order at first, so check it.

- `array_filter` without a function removes every value that counts as false, also 0 and `"0"`.
- `array_reduce` carries a result from item to item, starting with the last argument.
- `array_column` picks one field from every row. With a third argument it uses another field as the key. This is the quickest way to index rows by id.

### Useful helpers

| Function | Does |
|---|---|
| `in_array($x, $a, true)` | is the value there? |
| `array_search($x, $a, true)` | key of the value, or `false` |
| `array_unique($a)` | remove repeated values, keep keys |
| `array_slice($a, 0, 3)` | first three items |
| `array_splice($a, 1, 2)` | cut items out of the array itself |
| `array_diff($a, $b)`, `array_intersect` | values only in `$a`, values in both |
| `array_flip($a)` | swap keys and values |
| `array_combine($k, $v)` | keys from one, values from the other |
| `array_chunk($a, 100)` | groups of 100 |
| `range(1, 5)`, `array_fill(0, 3, 0)` | make arrays |
| `array_push`, `array_pop`, `array_shift`, `array_unshift` | add or remove at the ends |
| `min`, `max`, `array_sum`, `count` | one number from an array |
| `array_key_first`, `array_key_last` | first or last key |

PHP 8.4 adds `array_find`, `array_any` and `array_all`, which take an array and a function. In older versions you write a small loop with `return`.

### Sorting

All sort functions change the array itself and return `true`, not the sorted array. The name tells what is sorted and whether the keys stay with their values.

| Function | Sorts by | Keys |
|---|---|---|
| `sort`, `rsort` | value | lost |
| `asort`, `arsort` | value | kept |
| `ksort`, `krsort` | key | kept |
| `usort` | your function | lost |
| `uasort`, `uksort` | your function | kept |

```php
<?php
$people = [
    ["name" => "Omar", "age" => 31],
    ["name" => "Mina", "age" => 25],
    ["name" => "Ben", "age" => 31],
];

usort($people, fn (array $a, array $b): int =>
    [$b["age"], $a["name"]] <=> [$a["age"], $b["name"]]);
echo implode(", ", array_column($people, "name")), "\n";

$votes = ["red" => 4, "blue" => 9, "green" => 4];
arsort($votes);
echo json_encode($votes), "\n";
```

Output:
```text
Ben, Omar, Mina
{"blue":9,"red":4,"green":4}
```

Your function returns a negative number, 0 or a positive number. The operator `<=>` gives exactly that. Comparing two arrays with `<=>` goes item by item, so you can sort by several fields. Here `$b` stands first for the age, which means falling order, and `$a` stands first for the name, which means rising order. Items that compare as equal keep their old order, which is called a **stable** sort.

### Speed of a search

`in_array` looks at the items one after another. In a loop over another large array, that becomes slow: 10,000 items checked against 10,000 values are up to 100 million comparisons. Turn the values into keys first and use `isset`, which finds a key at once however large the array is:

```php
<?php
$blocked = array_flip(["bad@example.com", "spam@example.com"]);
$emails = ["asha@example.com", "spam@example.com"];
foreach ($emails as $email) {
    echo $email, isset($blocked[$email]) ? " blocked" : " ok", "\n";
}
```

Output:
```text
asha@example.com ok
spam@example.com blocked
```

### When a loop is better

A chain of `array_map` and `array_filter` builds a new array at every step and reads from the inside out. If the chain gets long, or if you need two results from one pass, write a `foreach`. It is the normal tool in PHP and no sign of a beginner.

### Exercise

Write `groupBy(array $rows, string $field): array` that groups rows by the value of a field. For the rows `["city" => "Oslo", "n" => 1]`, `["city" => "Rome", "n" => 2]` and `["city" => "Oslo", "n" => 3]`, grouped by `city`, print the number of rows per city as JSON: `{"Oslo":2,"Rome":1}`.

### Solution

```php
<?php
function groupBy(array $rows, string $field): array
{
    $groups = [];
    foreach ($rows as $row) {
        $groups[$row[$field]][] = $row;
    }
    return $groups;
}

$rows = [
    ["city" => "Oslo", "n" => 1],
    ["city" => "Rome", "n" => 2],
    ["city" => "Oslo", "n" => 3],
];
echo json_encode(array_map("count", groupBy($rows, "city"))), "\n";
```

Output:
```text
{"Oslo":2,"Rome":1}
```

`$groups[$key][] = $row` creates the inner array on first use. `array_map` keeps string keys, so the cities stay.

### Key points

- `array_map` changes, `array_filter` chooses, `array_reduce` combines and `array_column` picks a field.
- Sort functions change the array in place and return true.
- `usort` with `<=>` on small arrays sorts by several fields.
- For many lookups, use values as keys and `isset`, not `in_array`.

### Questions

Question: What is wrong with $sorted = sort($items);?
Answer: sort changes $items itself and returns true, so $sorted holds true and not the array. Call sort($items) and then use $items.

Question: How would you sort products by price and then by name?
Answer: Use usort with a function that compares two small arrays: [$a["price"], $a["name"]] <=> [$b["price"], $b["name"]]. The arrays are compared item by item, so the name decides only when the prices are equal.

Question: A loop with in_array became slow when the list grew. What do you change?
Answer: in_array searches the list from the start each time, so the total work grows with the product of both sizes. Flip the list so that the values become keys, and check with isset, which takes the same short time for any size.

## Functions, parameters and closures
A function gives a name to a piece of work, so you can use it again and test it alone. Modern PHP functions state the types of what they take and what they give back. PHP checks these types on every call, and your editor uses them to help you.

```php
<?php
declare(strict_types=1);

function total(int $price, int $count = 1, float $discount = 0.0): float
{
    return $price * $count * (1 - $discount);
}

echo total(20), "\n";
echo total(20, 3), "\n";
echo total(price: 20, discount: 0.5), "\n";
```

Output:
```text
20
60
10
```

`$count = 1` is a **default value**. The last call uses **named arguments**: you name the parameters that you set and leave out the others. This is clearer than a row of values such as `total(20, 1, 0.5)`. It also means that parameter names are part of your public interface, so renaming one can break callers.

### Types you can declare

| Type | Meaning |
|---|---|
| `int`, `float`, `string`, `bool`, `array` | the basic types |
| `?int` | int or null |
| `int\|string` | one of several types, a union |
| `A&B` | an object that is both, an intersection |
| `iterable` | an array or an object you can loop over |
| `callable` | something that can be called |
| `mixed` | anything |
| `void` | returns nothing |
| `never` | never returns, because it exits or throws |
| `static`, `self` | an object of this class |

PHP has no type for "array of ints". Teams write it in a comment, `@param int[] $ids`, and a tool called a static analyzer checks it. A later lesson covers this.

### Many arguments, and references

```php
<?php
function joinAll(string $separator, string ...$parts): string
{
    return implode($separator, $parts);
}

function addOne(int &$number): void
{
    $number++;
}

echo joinAll("-", "a", "b", "c"), "\n";
echo joinAll("/", ...["home", "docs"]), "\n";

$n = 5;
addOne($n);
echo $n, "\n";
```

Output:
```text
a-b-c
home/docs
6
```

`...$parts` in a definition collects the remaining arguments in an array. `...` in a call does the opposite and spreads an array. A parameter with `&` is a **reference**: the function works on the caller's variable. `sort` works this way. In your own code, return a new value instead, because a reader of `addOne($n)` cannot see that `$n` changes.

### Scope

A function does not see the variables outside it. It has only its parameters and what it creates itself. The keyword `global` brings in an outside variable, but it hides what the function depends on, so pass values as arguments. A `static` variable inside a function keeps its value between calls in the same request.

### Functions as values

You can store a function in a variable and pass it on. A function without a name is called a **closure**.

```php
<?php
$rate = 1.2;

$withTax = function (float $net) use ($rate): float {
    return $net * $rate;
};
$short = fn (float $net): float => $net * $rate;

$rate = 9.9;
echo $withTax(10), " ", $short(10), "\n";

function counter(): Closure
{
    $count = 0;
    return function () use (&$count): int {
        return ++$count;
    };
}
$next = counter();
$next();
echo $next(), "\n";

$upper = strtoupper(...);
echo implode(" ", array_map($upper, ["a", "b"])), "\n";
```

Output:
```text
12 12
2
A B
```

A long closure must list the outside variables that it needs in `use`. A short **arrow function** `fn` takes them automatically, and it holds exactly one expression. Both copy the value at the moment when the closure is **created**, so the later change of `$rate` has no effect. With `use (&$count)`, the closure shares the variable, and this is how the counter remembers.

`strtoupper(...)` makes a closure from an existing function. It is called the first-class callable syntax. It also works for methods, such as `$mailer->send(...)`. It is better than the string `"strtoupper"`, because editors and analyzers understand it.

### The pipe operator

PHP 8.5 adds `|>`, which passes the left value to the function on the right. `$title |> trim(...) |> strtolower(...)` reads from left to right, where nested calls read from the inside out. Check the version of your project before you use it.

### Exercise

Write `compose(callable ...$steps): Closure`. It returns a function that passes its argument through all steps from left to right. With the steps `trim(...)`, `strtolower(...)` and `ucfirst(...)`, the text `"  hELLO "` becomes `Hello`.

### Solution

```php
<?php
function compose(callable ...$steps): Closure
{
    return function (mixed $value) use ($steps): mixed {
        foreach ($steps as $step) {
            $value = $step($value);
        }
        return $value;
    };
}

$clean = compose(trim(...), strtolower(...), ucfirst(...));
echo $clean("  hELLO "), "\n";
```

Output:
```text
Hello
```

The closure keeps the list of steps through `use`. Each step gets the result of the one before.

### Key points

- Declare parameter and return types, and use named arguments for optional values.
- A function sees no outside variables. A closure lists them in `use`, and an arrow function takes them automatically.
- Closures copy outside variables when they are created, unless you write `use (&$x)`.
- `name(...)` turns any function or method into a closure.

### Questions

Question: What is the difference between function () use ($x) {} and fn () => $x?
Answer: The long form must list outside variables in use and can hold many statements. The arrow function captures them automatically by value and holds a single expression whose value is returned.

Question: A closure captured $rate, and then you changed $rate. Which value does the closure use?
Answer: The old one. Values are copied when the closure is created. Only with use (&$rate) does the closure share the variable and see the change.

Question: Why is it risky to rename a parameter of a public function?
Answer: Callers may pass it by name since PHP 8. After the rename, such a call fails with an error about an unknown named parameter, so names are part of the interface.

Question: Why avoid passing parameters by reference?
Answer: The call does not show that the variable will change, so the code is harder to follow and test. It also rarely saves memory, because PHP does not copy an array until one side writes to it. Return a new value instead.
