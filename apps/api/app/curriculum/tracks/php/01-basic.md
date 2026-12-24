---
title: The basics
level: basic
---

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

### Key points

- The loose == may convert types before comparing, so two different values can count as equal.

### Questions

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

### Key points

- array_filter keeps the original keys, so the result can have gaps and no longer counts as a list.

### Questions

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

### Key points

- The right escaping depends on where the value is used, and HTML, URLs and JavaScript need different kinds.

### Questions

Question: Why escape a comment when you print it instead of when you save it?
Answer: The right escaping depends on where the value is used, and HTML, URLs and JavaScript need different kinds. Store the original text and escape it for its target at the moment of output.
