---
title: In depth
level: advanced
---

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

### Key points

- Calling a generator function only creates the generator object.

### Questions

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

### Key points

- No.

### Questions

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

### Key points

- Each worker handles one request at a time.

### Questions

Question: Requests are waiting although the server's CPU is almost idle. How can PHP-FPM explain this?
Answer: Each worker handles one request at a time. If every worker is waiting for a slow database or outside service, no worker is free for new requests. Make the slow calls faster, give them timeouts or move them to a queue before you add workers.
