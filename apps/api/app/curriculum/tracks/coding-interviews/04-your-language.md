---
title: Your language in the interview
level: intermediate
---

## Python in coding interviews
Python is popular in interviews because a solution is short and reads almost like a plan. The danger is hidden work: a single line can copy a whole list. This lesson assumes that you know the language, and collects what matters under time pressure.

### Tools to know without looking them up

| Need | Tool |
|---|---|
| Count things | `collections.Counter` |
| Dictionary with a start value | `collections.defaultdict(list)` |
| Queue, work at both ends | `collections.deque` |
| Heap, smallest first | `heapq.heappush`, `heappop`, `heapify` |
| Binary search | `bisect.bisect_left`, `bisect_right` |
| Position and value together | `enumerate(items)` |
| Two lists side by side | `zip(a, b)` |
| Sort by a rule | `sorted(items, key=...)` |
| Remember results | `functools.cache` |
| "No limit yet" | `float("inf")` |

```python
import heapq
from bisect import bisect_left
from collections import Counter

words = ["tea", "milk", "tea", "bread", "milk", "tea"]
print(Counter(words).most_common(2))

heap = []
for price in [7, 2, 9]:
    heapq.heappush(heap, -price)  # negated: the largest comes first
print(-heapq.heappop(heap))

print(bisect_left([10, 20, 20, 40], 20))

people = [("Lea", 30), ("Ben", 25), ("Ada", 30)]
print(sorted(people, key=lambda person: (-person[1], person[0])))
```

Output:
```text
[('tea', 3), ('milk', 2)]
9
1
[('Ada', 30), ('Lea', 30), ('Ben', 25)]
```

The heap module gives the smallest element first, so for the largest you store negated numbers. `bisect_left` gives the first position at which 20 could stand. The key `(-age, name)` sorts by age from old to young and by name for equal age.

### Hidden costs

- `x in some_list` walks through the list. `x in some_set` does not.
- `items[1:]` copies. In a recursion that passes `items[1:]`, this alone makes it quadratic. Pass a position instead.
- `items.pop(0)` and `items.insert(0, x)` move all elements. Use a `deque` with `popleft`.
- `text += part` in a loop can copy the text each time. Collect the parts in a list, and use `"".join(parts)`.
- `min(items)` inside a loop is a loop inside a loop.

### Traps that cost points

```python
grid = [[0] * 2] * 2
grid[0][0] = 5
print(grid)

good = [[0] * 2 for _ in range(2)]
good[0][0] = 5
print(good)

print(-7 // 2, int(-7 / 2), -7 % 3)
```

Output:
```text
[[5, 0], [5, 0]]
[[5, 0], [0, 0]]
-4 -3 2
```

`[[0] * 2] * 2` holds the same row twice. Always build a grid with a comprehension. `//` rounds down, also for negative numbers, and `%` then gives a result with the sign of the divisor. Tasks that want "rounded toward zero" need `int(a / b)` for small numbers, or an own rule for very large ones.

Further traps:

- A default value such as `def walk(node, path=[])` is created once and shared by all calls. Use `None` and create the list inside.
- The recursion limit is 1,000 calls by default. For a chain with 100,000 elements, write a loop with your own stack, or say that you would.
- When you store a path as a result, store a copy: `results.append(path[:])`.
- If you change a dictionary while you walk through it, you get an error. Walk through `list(d)`.
- `sorted` returns a new list, `items.sort()` returns `None`.

### What makes it look good

Unpack values (`for name, age in people`), compare in chains (`0 <= row < rows`), and use comprehensions while they fit on one line. Two nested ones with a condition are harder to read than a loop. Large integers do not overflow in Python. You may mention this, and say that you would have to watch out for it in other languages.

If you use a tool, know its cost and its idea. "What does `most_common` do inside?" is a likely question. If a task is about building a heap or sorting, ask first: "May I use the one from the library?"

### Exercise

Write `latest_orders(orders, k)`. It gets pairs of customer and amount in the order of arrival. For each customer, only the last k amounts count. Return a dictionary with the sum per customer. Use tools from the table.

### Solution

```python
from collections import defaultdict, deque


def latest_orders(orders, k):
    recent = defaultdict(lambda: deque(maxlen=k))
    for customer, amount in orders:
        recent[customer].append(amount)
    return {customer: sum(items) for customer, items in recent.items()}


orders = [("ada", 5), ("bo", 7), ("ada", 1), ("ada", 3)]
print(latest_orders(orders, 2))
```

Output:
```text
{'ada': 4, 'bo': 7}
```

A `deque` with `maxlen` drops the oldest element by itself. Each order costs constant time, and the memory is at most k amounts per customer. If you had forgotten `maxlen`, an `if len(items) > k: items.popleft()` does the same.

### Key points

- Know Counter, defaultdict, deque, heapq, bisect, enumerate, zip and sort keys by heart.
- Watch for hidden copies: slices, `pop(0)`, adding to a text in a loop.
- Build grids with a comprehension, and never use a list as a default value.
- Think of the recursion limit and of copying results.

### Questions

Question: Why is `queue.pop(0)` on a Python list a problem, and what do you use instead?
Answer: All remaining elements move one place forward, so each call costs linear time, and a breadth first search with it can become quadratic. `collections.deque` has `popleft` with constant time.

Question: How do you get a heap with the largest element first in Python?
Answer: `heapq` always gives the smallest, so I store the negated numbers and negate again when I take one out. For objects I store a tuple with the negated priority first, and a counter second if the objects cannot be compared.

Question: What is wrong with `[[0] * cols] * rows`?
Answer: The outer multiplication copies the reference and not the row, so all rows are the same list. A change in one row appears in each. `[[0] * cols for _ in range(rows)]` creates a new row each time.

Question: Your recursive solution stops with a RecursionError for large inputs. What can you do?
Answer: Python limits the depth, by default to 1,000 calls. I rewrite it as a loop with my own stack or work from small to large. Raising the limit is possible, but very deep recursion can still exhaust the memory of the call stack.

## Java in coding interviews
Java needs more characters than Python, but its types show the interviewer what you mean, and its collections are complete. Prepare the frame and the usual names, so that typing does not cost you the round.

### Which class for which need

| Need | Class |
|---|---|
| List with index | `ArrayList` |
| Hash map, hash set | `HashMap`, `HashSet` |
| Sorted map, next smaller or larger key | `TreeMap` (`floorKey`, `ceilingKey`) |
| Keeps the order of insertion | `LinkedHashMap` |
| Stack and queue | `ArrayDeque` |
| Heap, smallest first | `PriorityQueue` |
| Build a text | `StringBuilder` |
| Fixed number of values | `int[]`, `int[][]` |

Declare variables with the interface: `Map<String, Integer> counts = new HashMap<>();`. `ArrayDeque` is the normal choice for a stack as well, because the old class `Stack` is only kept for older code.

```java
import java.util.*;

public class Main {
    static List<String> topWords(String[] words, int k) {
        Map<String, Integer> counts = new HashMap<>();
        for (String word : words) {
            counts.merge(word, 1, Integer::sum);
        }
        List<String> result = new ArrayList<>(counts.keySet());
        result.sort(Comparator
            .comparing((String word) -> counts.get(word))
            .reversed()
            .thenComparing(Comparator.naturalOrder()));
        return result.subList(0, Math.min(k, result.size()));
    }

    public static void main(String[] args) {
        String[] words = {"tea", "milk", "tea", "bread", "milk"};
        System.out.println(topWords(words, 2));
    }
}
```

Output:
```text
[milk, tea]
```

`merge` puts 1 if the word is new, and otherwise adds 1. The comparator sorts by count from high to low and then by the alphabet. If such a chain does not come to you in the interview, write a lambda: `(a, b) -> { int byCount = Integer.compare(counts.get(b), counts.get(a)); return byCount != 0 ? byCount : a.compareTo(b); }`.

### Traps that cost points

```java
import java.util.*;

public class Main {
    public static void main(String[] args) {
        Integer a = 1000;
        Integer b = 1000;
        System.out.println((a == b) + " " + a.equals(b));

        int left = 2_000_000_000;
        int right = 2_100_000_000;
        System.out.println((left + right) / 2);
        System.out.println(left + (right - left) / 2);

        List<Integer> numbers = new ArrayList<>(List.of(5, 1, 7));
        numbers.remove(1);
        System.out.println(numbers);
        numbers.remove(Integer.valueOf(7));
        System.out.println(numbers);
    }
}
```

Output:
```text
false true
-97483648
2050000000
[5, 7]
[5]
```

1. **Compare objects with `equals`.** `==` asks if it is the same object. With small `Integer` values from -128 to 127 it often looks right by accident, because Java reuses these objects.
2. **`int` overflows without a message.** Its largest value is about 2.1 billion. For sums use `long`, and compute the middle as `left + (right - left) / 2`.
3. **`remove(1)` on a list of numbers** removes by position, and `remove(Integer.valueOf(7))` removes the value.

More of them:

- In a comparator, `(a, b) -> a - b` can overflow. Use `Integer.compare(a, b)`.
- Text in a loop: `StringBuilder` instead of `+=`.
- `Arrays.asList(array)` and `List.of(...)` do not give a list that can grow. Wrap it in `new ArrayList<>(...)`.
- An `int[]` as a key in a `HashMap` is compared by identity. Use a `record`, a `List<Integer>` or a text.
- `text.charAt(i) - 'a'` gives the position in the alphabet, handy for `int[26]` instead of a map.
- `map.get(key)` returns `null` if the key is missing, and assigning it to an `int` throws an exception. `getOrDefault(key, 0)` prevents this.

### Own classes for keys and pairs

A record is the shortest way to hold several values, and it brings `equals` and `hashCode`: `record Cell(int row, int col) {}`. Then `Set<Cell> seen` works as expected.

### Costs

`ArrayList.get` is constant, `add` at the end amortized constant, `remove(0)` linear. `HashMap` is constant on average. `TreeMap` and `PriorityQueue` need log n. `PriorityQueue.contains` is linear, and printing the queue does not show it in sorted order. Sorting an `int[]` is n log n in normal cases, and with objects it is stable.

### Read input fast

If a test sends you input as text, `BufferedReader` with `StringTokenizer` or `split` is clearly faster than `Scanner` for large amounts. In most interviews you only write the function.

### Exercise

Write `static int[] nearestFree(int[] taken, int seat)`. It returns the two nearest free seat numbers, first the one below and then the one above. `taken` holds occupied seats in any order, and seats begin at 1 and have no upper end. If there is no free seat below, the first value is -1.

### Solution

```java
import java.util.*;

public class Main {
    static int[] nearestFree(int[] taken, int seat) {
        Set<Integer> occupied = new HashSet<>();
        for (int number : taken) {
            occupied.add(number);
        }
        int below = seat - 1;
        while (below >= 1 && occupied.contains(below)) {
            below--;
        }
        int above = seat + 1;
        while (occupied.contains(above)) {
            above++;
        }
        return new int[] {below >= 1 ? below : -1, above};
    }

    public static void main(String[] args) {
        int[] taken = {4, 2, 3, 6};
        System.out.println(Arrays.toString(nearestFree(taken, 5)));
        System.out.println(Arrays.toString(nearestFree(taken, 1)));
    }
}
```

Output:
```text
[1, 7]
[-1, 5]
```

For one question this is linear in the number of occupied seats. `Arrays.toString` is needed for printing, because an array prints only its type and a code. For many questions one could store the free areas in a `TreeMap` and find them with `floorEntry`.

### Key points

- Know ArrayDeque, HashMap with merge and getOrDefault, TreeMap and PriorityQueue.
- `equals` for objects, `long` for sums, `Integer.compare` in comparators.
- Records are ready-made keys and pairs, and arrays are not suitable as keys.
- Distinguish `remove(index)` and `remove(Object)`.

### Questions

Question: Why can `==` with two Integer objects be true once and false another time?
Answer: `==` compares references. Java reuses objects for small values from -128 to 127, so there it happens to be true. For larger values new objects are usually created. With `equals`, the values are compared.

Question: What is the danger in the comparator `(a, b) -> a - b`?
Answer: The difference can overflow, for example with a large positive and a large negative number, and then the order is wrong. `Integer.compare(a, b)` or `Comparator.naturalOrder()` is safe.

Question: Which class do you take for a stack in Java, and why?
Answer: `ArrayDeque` with `push`, `pop` and `peek`. It is fast and meant for this. The class `Stack` is old, synchronizes each access and also allows access by index, which does not fit a stack.

Question: You want to store grid positions in a HashSet. Why does an int array not work?
Answer: Arrays inherit `equals` and `hashCode` from Object, so two arrays with the same content count as different. A record with row and column compares by value. A combined number such as `row * cols + col` works too.

## C++ in coding interviews
C++ gives you speed and exact control, and it punishes small mistakes without a message. If you choose it, you should know the containers and the places where the behavior is undefined.

### Containers and algorithms

| Need | Tool |
|---|---|
| Array that grows | `std::vector` |
| Hash map, hash set | `std::unordered_map`, `std::unordered_set` |
| Sorted map, next key | `std::map`, `std::set` with `lower_bound` |
| Queue, both ends | `std::queue`, `std::deque` |
| Heap, largest first | `std::priority_queue` |
| Sorting | `std::sort(v.begin(), v.end())` |
| Binary search | `std::lower_bound`, `std::upper_bound` |
| Sum | `std::accumulate` with a start value of the right type |
| Two values | `std::pair`, a small `struct` |

```cpp
#include <iostream>
#include <queue>
#include <string>
#include <unordered_map>
#include <vector>

std::vector<int> kLargest(const std::vector<int>& values, int k) {
    std::priority_queue<int, std::vector<int>, std::greater<int>> heap;
    for (int value : values) {
        heap.push(value);
        if (static_cast<int>(heap.size()) > k) {
            heap.pop();  // drop the smallest
        }
    }
    std::vector<int> result;
    while (!heap.empty()) {
        result.push_back(heap.top());
        heap.pop();
    }
    return result;
}

int main() {
    for (int value : kLargest({5, 9, 1, 7, 3}, 3)) {
        std::cout << value << ' ';
    }
    std::cout << '\n';

    std::unordered_map<std::string, int> counts;
    ++counts["tea"];
    std::cout << counts.size() << ' ' << counts["milk"];
    std::cout << ' ' << counts.size() << '\n';
}
```

Output:
```text
5 7 9 
1 0 2
```

`priority_queue` gives the largest element first. With `std::greater` it gives the smallest, and that is what one needs in order to keep the k largest. The second part shows a trap: asking with `counts["milk"]` creates the entry. Use `counts.count(key)`, `counts.find(key)` or, since C++20, `counts.contains(key)` if you only want to look.

### Traps that cost points

- **`size()` has no sign.** `values.size() - 1` is a huge number for an empty vector, and `for (int i = 0; i < values.size() - 1; ++i)` then runs far over the end. Convert to `int` first, or write `i + 1 < values.size()`.
- **Overflow of `int` is undefined behavior.** Use `long long` for sums and products. `int * int` is computed as `int`, even if the result goes into a `long long`. `std::accumulate(v.begin(), v.end(), 0)` also adds as `int`. Write `0LL`.
- **Access outside of the vector** with `[]` is undefined. It may seem to work and fail elsewhere. `at()` checks and throws.
- **Copies.** `for (auto row : grid)` copies each row. Use `const auto&`. Pass vectors and strings as `const std::vector<int>&`.
- **Invalid references.** After `push_back`, pointers, references and iterators into a vector may be invalid, because it may have moved.
- **Comparators must be strict.** `a <= b` in `std::sort` is an error. Use `a < b`, so that an element is never smaller than itself.
- **`substr` copies.** For large texts pass positions, or a `std::string_view`, as long as the original lives.
- **`map` and `set` have their own `lower_bound`.** `std::lower_bound(s.begin(), s.end(), x)` on a set is linear in its steps. `s.lower_bound(x)` needs log n.

### Compare your own types

```cpp
#include <algorithm>
#include <iostream>
#include <string>
#include <tuple>
#include <vector>

struct Task {
    std::string name;
    int priority;
};

int main() {
    std::vector<Task> tasks{{"wash", 2}, {"cook", 5}, {"buy", 2}};
    std::sort(tasks.begin(), tasks.end(),
              [](const Task& a, const Task& b) {
                  return std::tie(b.priority, a.name) <
                         std::tie(a.priority, b.name);
              });
    for (const auto& task : tasks) {
        std::cout << task.name << ' ' << task.priority << '\n';
    }
}
```

Output:
```text
cook 5
buy 2
wash 2
```

`std::tie` compares value after value. By exchanging a and b for the priority, the larger one comes first.

### Order in the head

Interviewers accept `using namespace std;` in a single file, and you may say that you would not do it in a header file. If they ask about memory, say who owns it: a vector frees its memory by itself. For trees and lists in interviews, raw pointers are usual. Mention that you would use `std::unique_ptr` in a real project.

### Exercise

What does this function return for an empty vector, and why? Repair it.

```cpp
long long pairSum(const std::vector<int>& v) {
    long long total = 0;
    for (int i = 0; i < v.size() - 1; ++i) {
        total += v[i] * v[i + 1];
    }
    return total;
}
```

### Solution

For an empty vector, `v.size() - 1` is a huge positive number, so the loop reads outside of the vector. The behavior is undefined, often a crash. Second, `v[i] * v[i + 1]` is computed as `int` and can overflow before it is added.

```cpp
#include <iostream>
#include <vector>

long long pairSum(const std::vector<int>& v) {
    long long total = 0;
    for (std::size_t i = 0; i + 1 < v.size(); ++i) {
        total += static_cast<long long>(v[i]) * v[i + 1];
    }
    return total;
}

int main() {
    std::cout << pairSum({}) << ' ';
    std::cout << pairSum({100000, 100000, 2}) << '\n';
}
```

Output:
```text
0 10000200000
```

`i + 1 < v.size()` cannot slip below zero, and converting one factor makes the whole product `long long`.

### Key points

- `priority_queue` gives the largest first, `operator[]` of a map creates missing keys.
- `size()` is unsigned, `int` can overflow, and access with `[]` is not checked.
- Pass and walk with `const&`, and do not keep references over a `push_back`.
- Comparators must be strict, and sorted containers have their own `lower_bound`.

### Questions

Question: Why is `for (int i = 0; i < v.size() - 1; ++i)` dangerous?
Answer: `size()` returns an unsigned type. For an empty vector, minus one becomes a very large number, and the loop reads beyond the end. I write `i + 1 < v.size()` or first store the size as an int.

Question: How do you check whether a key exists in an unordered_map without changing it?
Answer: With `find` and a comparison with `end()`, with `count`, or with `contains` since C++20. `operator[]` would create the missing key with a default value, which changes the size and can falsify later loops.

Question: When does a reference to an element of a vector become invalid?
Answer: When the vector allocates new memory, for example in a `push_back` that exceeds the capacity, and after erasing at or before that position. I store an index instead, or reserve enough space beforehand.

Question: Why must a comparator for std::sort not use `<=`?
Answer: The sort needs a strict order: an element must not be smaller than itself. With `<=`, equal elements claim that each is before the other. The behavior is then undefined and can end in a crash.

## JavaScript in coding interviews
JavaScript is close at hand for many frontend people, and in most rounds it is allowed for any problem. Its library for algorithms is small, and some defaults are surprising. Those who know both can work quickly.

### The tools

| Need | Tool |
|---|---|
| Hash map | `new Map()` with `get`, `set`, `has` |
| Set | `new Set()` |
| Stack | Array with `push` and `pop` |
| Queue | Array with a moving start index |
| Sort numbers | `values.sort((a, b) => a - b)` |
| Fill an array | `Array.from({ length: n }, () => 0)` |
| Split and join | `text.split("")`, `[...text]`, `parts.join("")` |
| Largest value | `Math.max(...values)` for small arrays |
| No limit yet | `Infinity` |

There is no heap in the standard library. If a task needs one, say so: "I need a heap, and there is none here. I would assume a class `MinHeap` with push and pop and write it at the end if you want." Often this is accepted. You should be able to write a small one in about ten minutes, so practice it once a week.

### Defaults that surprise

```javascript
console.log([10, 9, 1].sort());
console.log([10, 9, 1].sort((a, b) => a - b));

const wrong = Array(2).fill([]);
wrong[0].push("x");
console.log(JSON.stringify(wrong));

const right = Array.from({ length: 2 }, () => []);
right[0].push("x");
console.log(JSON.stringify(right));

console.log(-7 % 3, Math.floor(-7 / 2), Math.trunc(-7 / 2));
console.log(9007199254740992 === 9007199254740993);
```

Output:
```text
[ 1, 10, 9 ]
[ 1, 9, 10 ]
[["x"],["x"]]
[["x"],[]]
-1 -4 -3
true
```

1. `sort()` without a function compares as text, so 10 comes before 9. Always pass a function for numbers. It also changes the array itself. Copy it first if the input must not change: `[...values].sort(...)`.
2. `fill([])` puts the same array in each place. Use `Array.from` with a function.
3. `%` keeps the sign of the left number. For a position in a ring, write `((i % n) + n) % n`.
4. Integers are exact only up to 2^53 - 1 (`Number.MAX_SAFE_INTEGER`). For larger ones there is `BigInt`, which you cannot mix with normal numbers in a calculation.

### Map or object?

Use `Map` for keys that come from data. It keeps the type of the key, knows its `size`, and has no inherited names. A plain object turns each key into text, so `1` and `"1"` fall together, and names such as `"constructor"` already exist through inheritance. Objects are fine for fixed fields.

Objects and arrays as keys in a `Map` are compared by identity. For grid positions, use a text such as `${row},${col}` or a number such as `row * cols + col`.

### A queue without shift

`array.shift()` moves the remaining elements and can cost linear time. For breadth first search, a start index is enough:

```javascript
function fewestSteps(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  const steps = grid.map((row) => row.map(() => -1));
  const queue = [[0, 0]];
  steps[0][0] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [row, col] = queue[head];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
      if (grid[r][c] === 1 || steps[r][c] !== -1) continue;
      steps[r][c] = steps[row][col] + 1;
      queue.push([r, c]);
    }
  }
  return steps[rows - 1][cols - 1];
}

console.log(fewestSteps([[0, 1, 0], [0, 0, 0], [1, 1, 0]]));
```

Output:
```text
4
```

The array keeps the old entries, so it needs memory for all visited cells. That is acceptable here, because `steps` is just as large.

### More traps

- `for (const i in array)` gives text keys. Use `for (const value of array)` or `array.entries()`.
- `==` converts types. Use `===`.
- `array.includes(x)` in a loop is a hidden walk. Use a `Set`.
- `Math.max(...values)` can fail with very many values, because each becomes an argument. Use a loop or `reduce`.
- A missing key gives `undefined`, and `undefined + 1` is `NaN`. Write `(counts.get(key) ?? 0) + 1`.
- `text.length` counts units of 16 bits, so some symbols count as two.

If you know TypeScript and may use it, types such as `function find(values: number[], target: number): number` show the contract in one line.

### Exercise

Write `groupByFirstLetter(words)`. It returns a `Map` from first letter (lowercase) to the words, and in each group the words are sorted by length, for the same length in alphabetical order. The input must not be changed.

### Solution

```javascript
function groupByFirstLetter(words) {
  const groups = new Map();
  for (const word of words) {
    const letter = word[0].toLowerCase();
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(word);
  }
  for (const group of groups.values()) {
    group.sort((a, b) => a.length - b.length || a.localeCompare(b));
  }
  return groups;
}

const words = ["pear", "Plum", "fig", "peach"];
console.log(groupByFirstLetter(words).get("p").join(" "));
console.log(words.join(" "));
```

Output:
```text
pear Plum peach
pear Plum fig peach
```

`a.length - b.length || ...` uses the second comparison only if the first gives 0. The groups are new arrays, so sorting them does not touch the input. An empty word would fail at `word[0]`, so ask whether it can occur.

### Key points

- Pass a function when you sort numbers, and remember that `sort` changes the array.
- `Map` and `Set` for data, and a text or number as the key for positions.
- Queue with a start index instead of `shift`, and practice a small heap.
- Create nested arrays with `Array.from`, use `===`, and give missing keys a start value with `??`.

### Questions

Question: What does `[10, 9, 1].sort()` return in JavaScript, and why?
Answer: 1, 10, 9, because without a comparison function the elements are compared as text. For numbers I pass `(a, b) => a - b`. I also remember that sort changes the original array.

Question: Why do you use a Map and not a plain object for counting?
Answer: A Map keeps the type of the key, has a size, and contains no inherited names. In an object, all normal keys become text, and a word such as "constructor" can meet an existing property.

Question: JavaScript has no heap in its library. What do you do if your solution needs one?
Answer: I say so and suggest assuming a small class with push and pop, and I write it if the interviewer wants to see it. I also check whether sorting is enough for the given size. I have practiced a short heap so that it does not surprise me.

Question: From which size on do whole numbers become a problem in JavaScript?
Answer: Above 2 to the power of 53 minus 1, normal numbers can no longer represent each integer exactly. Two different values may then be equal. For larger ones I use BigInt, and I do not mix it with normal numbers.
