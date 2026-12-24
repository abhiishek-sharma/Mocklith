---
title: Containers, algorithms and other library types
level: intermediate
---

## Sequence containers and how vector grows
A **sequence container** keeps items in the order in which you put them. The standard library has five, plus three adapters built on top of them. Knowing what each does in memory tells you its speed, so start there.

### Inside a vector

A vector holds a pointer to one block of memory, its **size** (how many items exist) and its **capacity** (how many fit in the block). `push_back` with free space just writes the new item. When the block is full, the vector allocates a larger one, moves all items there and frees the old one.

```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v;
    v.reserve(4);
    for (int i = 0; i < 4; ++i) v.push_back(i);
    const int* before = v.data();
    std::cout << v.size() << " " << (v.capacity() >= 4) << "\n";

    v.reserve(v.capacity() + 1);
    std::cout << (v.data() == before ? "same block" : "new block") << "\n";

    std::vector<int> grown;
    int moves = 0;
    for (int i = 0; i < 1000; ++i) {
        if (grown.size() == grown.capacity()) ++moves;
        grown.push_back(i);
    }
    std::cout << (moves < 25 ? "few moves" : "many moves") << "\n";
}
```

Output:
```text
4 1
new block
few moves
```

The new block is larger by a fixed factor, 1.5 or 2 in common libraries. So the moves become rarer as the vector grows, and the cost of one `push_back`, averaged over many, is constant. This is called **amortized constant time**. If it grew by a fixed number of places, adding n items would take quadratic time.

Two results follow. Call `reserve(n)` if you know how many items will come. It saves the moves. And remember that growing changes the address of every item, so pointers and references into the vector become invalid.

`emplace_back(args...)` builds the new item directly in the vector from constructor arguments. `push_back(item)` takes a finished object and copies or moves it. The difference is usually small. Use `emplace_back` when you would otherwise create a temporary just to add it.

### The other sequences

| Container | Memory | Good at | Weak at |
|---|---|---|---|
| `vector` | one block | nearly everything | inserting at the front |
| `array` | one block, fixed size | small fixed sets | cannot grow |
| `deque` | several blocks | adding at both ends | slightly slower access |
| `list` | one node per item, links both ways | stable positions, moving nodes between lists | slow to visit, much extra memory |
| `forward_list` | one node per item, one link | smallest list | only forward |

| Operation | vector | deque | list |
|---|---|---|---|
| item by index | O(1) | O(1) | not offered |
| add at the end | O(1) amortized | O(1) | O(1) |
| add at the front | O(n) | O(1) | O(1) |
| insert at a known position | O(n) | O(n) | O(1) |
| find a value | O(n) | O(n) | O(n) |

The table suggests that a list wins when you insert often in the middle. In practice a vector is usually faster even then, for small and medium sizes. First you must find the position, and a list needs one jump through memory per item. Processors load memory in blocks of usually 64 bytes. Items side by side arrive together, while each list node may have to be fetched alone. Use `std::list` only when you need iterators that stay valid, or when you move nodes between lists with `splice`. The project chapter shows such a case.

### Stack, queue and priority queue

An **adapter** is a thin layer that allows only some operations.

```cpp
#include <functional>
#include <iostream>
#include <queue>
#include <stack>
#include <vector>

int main() {
    std::stack<int> last_first;
    std::queue<int> first_first;
    std::priority_queue<int> largest;
    std::priority_queue<int, std::vector<int>, std::greater<int>> smallest;
    for (int n : {5, 9, 1}) {
        last_first.push(n);
        first_first.push(n);
        largest.push(n);
        smallest.push(n);
    }
    std::cout << last_first.top() << first_first.front()
              << largest.top() << smallest.top() << "\n";
    largest.pop();
    std::cout << largest.top() << "\n";
}
```

Output:
```text
1591
5
```

`pop()` removes the item and returns nothing. Read `top()` or `front()` first. `std::priority_queue` is a heap inside a vector. Adding and removing take O(log n), and looking at the top takes O(1). It gives the largest item. To get the smallest first, pass `std::greater`. Calling `top` or `pop` on an empty adapter is undefined behavior, so check `empty()`.

`std::vector<bool>` is a special case. It packs its values into single bits, so `v[0]` gives a small helper object and not a `bool&`. This breaks some generic code. Use `std::vector<char>`, `std::deque<bool>` or `std::bitset` when it causes trouble.

### Exercise

Write `std::vector<int> top_k(const std::vector<int>& v, std::size_t k)` that returns the k largest numbers in falling order, without sorting everything. Keep a priority queue with at most k items. For `{4, 9, 2, 7, 5}` and 3 the result is `9 7 5`.

### Solution

```cpp
#include <functional>
#include <iostream>
#include <queue>
#include <vector>

std::vector<int> top_k(const std::vector<int>& v, std::size_t k) {
    std::priority_queue<int, std::vector<int>, std::greater<int>> best;
    for (int n : v) {
        best.push(n);
        if (best.size() > k) best.pop();
    }
    std::vector<int> result(best.size());
    for (auto i = result.size(); i > 0; --i) {
        result[i - 1] = best.top();
        best.pop();
    }
    return result;
}

int main() {
    for (int n : top_k({4, 9, 2, 7, 5}, 3)) std::cout << n << " ";
    std::cout << "\n";
}
```

Output:
```text
9 7 5
```

The queue has the smallest of the best at the top, so the weakest one is thrown out first. The time is O(n log k) and the memory O(k), which helps when n is huge.

### Key points

- A vector is one block with a size and a capacity, and it grows by a factor, so appending is amortized O(1).
- `reserve` prevents repeated moves when you know the size.
- Growing a vector invalidates all pointers, references and iterators into it.
- Items next to each other make a vector faster than a list in most real programs.
- `pop` returns nothing, and `top` on an empty adapter is undefined behavior.

### Questions

Question: Why is push_back on a vector amortized constant time?
Answer: Most calls only write into free space. When the block is full, all items move to a block that is larger by a constant factor. The number of moves over n insertions adds up to a multiple of n, so the average per insertion is constant, even though one single call can be O(n).

Question: What is the difference between size and capacity?
Answer: Size is the number of items that exist. Capacity is the number that fit into the current block before the vector must allocate again. reserve raises the capacity only, and resize changes the size and creates or destroys items.

Question: Inserting into the middle of a list is O(1). Why is a vector often faster anyway?
Answer: You must first find the position, which is O(n) in a list and jumps through scattered memory. The vector has its items side by side, so the processor cache works well, and shifting items is a fast block move. Only measurements for large items or stable positions favor the list.

Question: How do you get a min-heap from std::priority_queue?
Answer: The default comparison gives the largest item first. Pass std::greater as the third template argument, with the container as the second, or give a comparison of your own that reverses the order.

## Maps, sets and hashing
A **map** stores pairs of a key and a value and finds the value by the key. A **set** stores only keys and answers "is it in there?". The library has each of them in two forms: ordered and unordered.

```cpp
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <unordered_map>

int main() {
    std::map<std::string, int> count;
    std::istringstream text("red blue red green blue red");
    std::string word;
    while (text >> word) ++count[word];
    for (const auto& [name, times] : count) {
        std::cout << name << "=" << times << " ";
    }
    std::cout << "\n";

    std::unordered_map<int, std::string> users{{7, "Mina"}};
    users.try_emplace(8, "Omar");
    users.insert_or_assign(7, "Lena");
    if (auto it = users.find(7); it != users.end()) {
        std::cout << it->second << "\n";
    }
    std::cout << users.contains(9) << " " << users.size() << "\n";
}
```

Output:
```text
blue=2 green=1 red=3
Lena
0 2
```

`++count[word]` works because the brackets create a missing key with the value 0. That is handy for counting and dangerous for reading: `if (users[9] == "")` would silently add the key 9. For reading use `find`, `contains` (C++20) or `at`, which throws `std::out_of_range` if the key is missing. For the same reason the brackets do not work on a `const` map.

`insert` and `emplace` do nothing if the key is already there. `insert_or_assign` overwrites. `try_emplace` also leaves an existing value alone and does not even build the new one.

### Ordered or unordered

| Property | `map`, `set` | `unordered_map`, `unordered_set` |
|---|---|---|
| inside | balanced search tree | hash table |
| find, insert, erase | O(log n) | O(1) on average, O(n) at worst |
| order when visiting | sorted by key | no useful order |
| needs from the key | `<` | a hash and `==` |
| range questions | `lower_bound`, `upper_bound` | not possible |

Take the unordered form when you only look up by key. Take the ordered form when you need the keys sorted, the smallest key, or "all keys from A to B". `multimap` and `multiset` allow equal keys. For a small set of data that is built once and then only read, a sorted `std::vector` with binary search is often faster than both.

### How a hash table works

A **hash function** turns the key into a number. The table has many **buckets**, and the number chooses one. Different keys can land in the same bucket, a **collision**. The table then compares the keys in that bucket one by one. With few items per bucket the lookup is constant. When there are more items than buckets on average, the table makes more buckets and distributes everything again. This is **rehashing**, and it takes O(n) once in a while. `reserve(n)` avoids it.

If many keys land in one bucket, lookups become linear. An attacker who can choose the keys may cause this on purpose. For such data use an ordered map or a hash with a secret start value.

### Your own type as a key

For `std::map` the type needs `<`. For an unordered container it needs `==` and a hash.

```cpp
#include <cstddef>
#include <functional>
#include <iostream>
#include <set>
#include <unordered_set>

struct Cell {
    int row;
    int column;
    auto operator<=>(const Cell&) const = default;
};

struct CellHash {
    std::size_t operator()(const Cell& c) const {
        const std::size_t a = std::hash<int>{}(c.row);
        const std::size_t b = std::hash<int>{}(c.column);
        return a * 31 + b;
    }
};

int main() {
    std::unordered_set<Cell, CellHash> visited;
    visited.insert({1, 2});
    std::cout << visited.insert({1, 2}).second << visited.contains({2, 1}) << "\n";

    std::set<Cell> sorted{{2, 0}, {0, 5}, {1, 1}};
    const auto it = sorted.lower_bound({1, 0});
    std::cout << it->row << "," << it->column << "\n";
}
```

Output:
```text
00
1,1
```

`insert` returns a pair of an iterator and a `bool` that says whether the item was new. Equal keys must have equal hashes. If you break this, items get lost. Avoid combining hashes with a plain `^`: the cells (1, 2) and (2, 1) would then always collide.

The comparison for an ordered container must be a **strict weak ordering**. In simple words: nothing is less than itself, and if a is less than b, b is not less than a. A comparison written with `<=` breaks the container.

Keys in a map are `const`. Changing one would break the order. Take the node out with `extract`, change the key, and insert it again.

### Exercise

Write `int longest_unique(const std::string& s)`: the length of the longest part of `s` without a repeated letter. For `"abcabcbb"` it is 3. Use a map from letter to its last position, and go through the text once.

### Solution

```cpp
#include <algorithm>
#include <iostream>
#include <string>
#include <unordered_map>

int longest_unique(const std::string& s) {
    std::unordered_map<char, int> last;
    int start = 0;
    int best = 0;
    for (int i = 0; i < static_cast<int>(s.size()); ++i) {
        if (auto it = last.find(s[i]); it != last.end()) {
            start = std::max(start, it->second + 1);
        }
        last[s[i]] = i;
        best = std::max(best, i - start + 1);
    }
    return best;
}

int main() {
    std::cout << longest_unique("abcabcbb") << longest_unique("abba")
              << longest_unique("") << "\n";
}
```

Output:
```text
320
```

`start` is the beginning of the current part. It must never go back, which is why `std::max` is needed. The text `abba` tests this.

### Key points

- `map` is a sorted tree with O(log n), and `unordered_map` is a hash table with O(1) on average.
- The brackets insert a missing key, so read with `find`, `contains` or `at`.
- A key in an unordered container needs `==` and a hash, and equal keys must have equal hashes.
- An ordered container needs a strict comparison, so use `<` and never `<=`.

### Questions

Question: When do you use std::map rather than std::unordered_map?
Answer: When you need the keys in order, the nearest key, or all keys in a range. Also when the worst case matters, because a tree guarantees O(log n) while a hash table can degrade to O(n). For plain lookups the unordered map is usually faster.

Question: What does m[key] do when the key is missing?
Answer: It inserts the key with a default value and returns a reference to it. That is useful for counting, but reading this way changes the map and does not work on a const map. Use find, contains or at for lookups.

Question: What must you provide to use your own type as an unordered_map key?
Answer: An equality comparison and a hash function, given as a specialization of std::hash or as a template argument. Equal objects must produce equal hashes, and the hash should spread different objects well.

Question: Why is a comparison with <= wrong for std::set?
Answer: The set treats two keys as equal when neither is less than the other. With <=, a key counts as less than itself, so equal keys are never recognized. The rules of a strict weak ordering are broken, and the behavior is undefined.

## Iterators and when they become invalid
An **iterator** is an object that marks a position in a container. It works like a pointer: `*it` is the item, `++it` goes to the next one, and `it->name` reaches a member. Iterators are the glue of the standard library. An algorithm such as `std::find` works with iterators and so works with every container.

`begin()` is the first position. `end()` is the position after the last item. It marks the end and must not be read. An empty container has `begin() == end()`. A range is always written as two iterators, `[first, last)`, and the last one is not part of it.

```cpp
#include <algorithm>
#include <iostream>
#include <iterator>
#include <vector>

int main() {
    std::vector<int> v{10, 20, 30, 40};
    auto it = v.begin();
    std::advance(it, 2);
    std::cout << *it << " " << std::distance(v.begin(), it) << "\n";
    for (auto r = v.rbegin(); r != v.rend(); ++r) std::cout << *r << " ";
    std::cout << "\n";

    std::vector<int> copy;
    std::copy(v.begin(), v.begin() + 2, std::back_inserter(copy));
    std::cout << copy.size() << " " << copy.back() << "\n";
}
```

Output:
```text
30 2
40 30 20 10
2 20
```

`rbegin` and `rend` go backward. `cbegin` and `cend` give iterators that cannot change the items. `std::back_inserter(copy)` is an iterator that calls `push_back` for every write. Without it, `std::copy` would write into places that do not exist, because algorithms never make a container larger.

### Categories

Not every iterator can do everything. An algorithm states the least that it needs.

| Category | Can do | Examples |
|---|---|---|
| input | read once, go forward | reading from a stream |
| forward | read many times, go forward | `forward_list`, unordered containers |
| bidirectional | also go backward | `list`, `map`, `set` |
| random access | jump by n, subtract, compare with `<` | `deque` |
| contiguous | random access, items side by side in memory | `vector`, `array`, `string` |

`std::sort` needs random access. That is why `std::sort` does not compile for a `std::list`, which has its own `sort()` function. Old compilers answer such a mistake with pages of errors. The versions in `std::ranges` say which requirement is missing.

### Invalidation

When a container changes, iterators, pointers and references into it may stop being valid. Using them after that is undefined behavior. It often seems to work in a small test and fails in production. These are the rules you should know by heart.

| Container | After inserting | After erasing |
|---|---|---|
| `vector`, `string` | all invalid if it had to grow, otherwise those from the position on | the erased position and all after it |
| `deque` | all iterators invalid | all, unless the first or last item was erased |
| `list`, `map`, `set` | nothing | only the erased item |
| unordered containers | iterators invalid if it rehashes, references stay | only the erased item |

The classic bug is erasing inside a loop.

```cpp
for (auto it = v.begin(); it != v.end(); ++it) {
    if (*it < 0) v.erase(it);   // wrong: it is invalid now
}
```

After `erase`, `it` must not be used, and the `++it` does exactly that. `erase` returns the next valid position, so this is the right form:

```cpp
#include <iostream>
#include <map>
#include <string>
#include <vector>

int main() {
    std::map<std::string, int> stock{{"cup", 0}, {"lamp", 3}, {"pen", 0}};
    for (auto it = stock.begin(); it != stock.end();) {
        if (it->second == 0) {
            it = stock.erase(it);
        } else {
            ++it;
        }
    }
    std::cout << stock.size() << " " << stock.begin()->first << "\n";

    std::vector<int> v{4, -1, 7, -3};
    std::cout << std::erase_if(v, [](int n) { return n < 0; }) << " removed\n";
}
```

Output:
```text
1 lamp
2 removed
```

`std::erase_if`, from C++20, works for every standard container that can erase items. For a vector it moves every item at most once, so it takes linear time, while many single calls of `erase` take quadratic time. `[](int n) { return n < 0; }` is a small function without a name, the topic of the next lesson.

The same danger lies in a range-based for. It uses iterators inside. Adding or removing items of the container in its body is a bug.

Before C++20 people wrote `v.erase(std::remove_if(v.begin(), v.end(), test), v.end());`. `std::remove_if` does not make the vector shorter. It moves the items to keep to the front and returns the new end. `erase` then cuts the rest. This is the **erase-remove idiom**, and you will see it in much existing code.

### Exercise

What is wrong here? `int& first = v[0]; v.push_back(first);` followed by a use of `first`. Explain it, and write a version that is safe.

### Solution

```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};
    const int first = v[0];
    v.push_back(first);
    v.push_back(first * 10);
    std::cout << v.size() << " " << v.back() << "\n";
}
```

Output:
```text
5 10
```

`push_back(first)` itself is safe, since the library handles an item of the vector as its own argument. But if the vector grew, `first` refers to the old block, and its next use is undefined behavior. A copy of the value has no such problem. An index would work too.

### Key points

- A range is `[first, last)`, and `end()` must never be read.
- Algorithms do not change the size of a container, so use `back_inserter` or resize first.
- Growing a vector invalidates everything that points into it.
- In a loop use `it = c.erase(it)`, or better `std::erase_if`.

### Questions

Question: What is iterator invalidation? Give an example.
Answer: A change of a container can make existing iterators, pointers and references unusable. For example, when a vector grows beyond its capacity, its items move to a new block and all old positions point to freed memory. Using them is undefined behavior.

Question: How do you remove items from a map while looping over it?
Answer: Use a loop with an explicit iterator. If the item must go, write `it = m.erase(it)`, which returns the next position, and otherwise `++it`. In C++20 `std::erase_if(m, condition)` does it in one call.

Question: What does std::remove really do to a vector?
Answer: It moves the items that stay to the front and returns an iterator to the new logical end. The size does not change, and the rest holds unspecified values. You must call erase from that iterator to the end to shorten the vector.

Question: Why does std::sort not work with std::list?
Answer: sort needs random access iterators to jump to any position in constant time. A list has only bidirectional iterators, which move one step at a time. The list has a member function sort that relinks its nodes.

## Lambdas and std::function
Many library functions need a small piece of behavior from you: how to compare, what to keep, what to do with each item. A **lambda** is a function without a name, written right where it is needed.

```cpp
#include <algorithm>
#include <iostream>
#include <string>
#include <vector>

struct Book {
    std::string title;
    int pages;
};

int main() {
    std::vector<Book> books{{"Rivers", 320}, {"Birds", 90}, {"Maps", 210}};
    std::sort(books.begin(), books.end(), [](const Book& a, const Book& b) {
        return a.pages < b.pages;
    });
    const int limit = 100;
    const auto big = std::count_if(
        books.begin(), books.end(),
        [limit](const Book& b) { return b.pages > limit; });
    std::cout << books.front().title << " " << big << "\n";
}
```

Output:
```text
Birds 2
```

A lambda has three parts: `[captures]`, `(parameters)` and `{body}`. The return type comes from the `return` statement. You can state it with `-> type` if needed.

### Captures

The body can use its parameters, global names and what you list between the brackets. That list is the **capture**.

| Capture | Meaning |
|---|---|
| `[]` | nothing |
| `[x]` | a copy of x, made when the lambda is created |
| `[&x]` | a reference to x |
| `[=]` | copies of all local variables that are used |
| `[&]` | references to all local variables that are used |
| `[this]` | the pointer to the current object |
| `[p = std::move(ptr)]` | a new member p with this first value |

```cpp
#include <functional>
#include <iostream>
#include <memory>
#include <vector>

std::function<int()> make_counter(int start) {
    return [value = start]() mutable { return value++; };
}

int main() {
    int total = 0;
    int factor = 2;
    auto by_copy = [factor](int n) { return n * factor; };
    auto by_reference = [&total](int n) { total += n; };
    factor = 100;
    by_reference(by_copy(5));
    by_reference(1);
    std::cout << total << "\n";

    auto next = make_counter(7);
    next();
    std::cout << next() << "\n";

    auto owner = [p = std::make_unique<int>(3)] { return *p; };
    std::cout << owner() << "\n";
}
```

Output:
```text
11
8
3
```

`by_copy` keeps the 2 that `factor` had when the lambda was created. Copied captures cannot be changed in the body unless you write `mutable`. The counter does that, and its value lives inside the lambda from call to call.

> A reference capture must not outlive its variable. If `make_counter` captured `[&start]`, the returned lambda would refer to a parameter that is gone. Use `[&]` only for lambdas that are used before the function ends. Give copies to threads, stored callbacks and returned lambdas. `[this]` has the same danger: the object may be destroyed before the callback runs. `[*this]` captures a copy of the object.

### What a lambda really is

The compiler turns each lambda into a small class. The captures become its members, and the body becomes its `operator()`. Creating the lambda creates an object of that class. So there is no hidden heap allocation, and a call can be inlined like any normal function. This is why `std::sort` with a lambda is usually faster than C's `qsort` with a function pointer. Every lambda has its own type, even if two have the same text. That is why you store it in `auto`.

A lambda without captures converts to a plain function pointer, which helps with interfaces in C. A lambda with an `auto` parameter is a **generic lambda**: `[](const auto& a, const auto& b) { return a < b; }` works for all types.

### std::function

Sometimes you need one type for "anything that can be called with an int and returns a bool", for example to store callbacks in a vector. `std::function<bool(int)>` does that. It can hold a lambda, a function pointer or a function object. The price is an indirect call and possibly a heap allocation for a larger lambda. It must also be able to copy its content, so a lambda that owns a `unique_ptr` does not fit. C++23 adds `std::move_only_function` for that. An empty `std::function` throws `std::bad_function_call` when it is called.

For a parameter that is only called and not stored, a template is faster: `template <typename F> void each(F action)`. Use `std::function` when you must store callables of different types.

### Exercise

Write `std::function<int(int)> compose(std::vector<std::function<int(int)>> steps)`. It returns a function that applies all steps in order. With the steps "add 1" and "times 10", the input 4 gives 50.

### Solution

```cpp
#include <functional>
#include <iostream>
#include <utility>
#include <vector>

using Step = std::function<int(int)>;

Step compose(std::vector<Step> steps) {
    return [steps = std::move(steps)](int value) {
        for (const Step& step : steps) value = step(value);
        return value;
    };
}

int main() {
    const Step both = compose({[](int n) { return n + 1; },
                               [](int n) { return n * 10; }});
    std::cout << both(4) << "\n";
}
```

Output:
```text
50
```

The vector is moved into the lambda. A capture by reference would refer to the parameter `steps`, which ends when `compose` returns.

### Key points

- A lambda is an object of a class made by the compiler, with the captures as members.
- `[x]` copies when the lambda is created, and `[&x]` refers to the variable itself.
- Never let a reference capture or `this` outlive what it refers to.
- `std::function` stores any callable of one signature, at the cost of an indirect call and maybe an allocation.

### Questions

Question: What does the compiler create for a lambda?
Answer: A unique class with a member for each capture and a call operator with the body. The lambda expression creates an object of this class. A call is a normal member function call, which can be inlined, and nothing goes on the heap.

Question: What is the danger of [&] in a lambda that is stored as a callback?
Answer: The captured references point to local variables of the function that created the lambda. When that function has returned, they dangle, and calling the callback is undefined behavior. Capture by value, or make sure that the captured objects live long enough.

Question: When would you use std::function and when a template parameter?
Answer: std::function when callables of different types must be stored or passed through a compiled interface. A template parameter when the callable is only used directly, because the compiler then knows the exact type and can inline the call.

Question: Why is a copied capture const inside the body by default?
Answer: The generated call operator is a const member function, so the members, which are the copies, cannot be changed. The keyword mutable removes this const, and then changes are kept in the lambda object between calls.

## The algorithms library
Most loops do one of a few jobs: find something, count, sort, change every item, add everything up. The headers `<algorithm>` and `<numeric>` have more than a hundred tested functions for this. Using them makes the purpose readable at a glance and avoids errors at the edges.

### The ones you use every week

| Job | Function |
|---|---|
| find a value, find by a test | `find`, `find_if` |
| test all, any or none | `all_of`, `any_of`, `none_of` |
| count | `count`, `count_if` |
| largest, smallest | `max_element`, `min_element`, `minmax_element` |
| sort, keep equal items in order | `sort`, `stable_sort` |
| only the first k in order | `partial_sort`, `nth_element` |
| search in a sorted range | `lower_bound`, `upper_bound`, `binary_search` |
| change every item | `transform`, `fill`, `replace` |
| copy with a test | `copy_if` |
| remove neighbors that are equal | `unique` |
| add up, combine | `accumulate`, `reduce`, `inner_product` |
| running sums | `partial_sum` |
| fill with 0, 1, 2 and so on | `iota` |

```cpp
#include <algorithm>
#include <iostream>
#include <numeric>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::vector<int> v{5, 3, 8, 3, 1};
    std::sort(v.begin(), v.end());
    v.erase(std::unique(v.begin(), v.end()), v.end());
    for (int n : v) std::cout << n << " ";
    std::cout << "\n";

    const auto it = std::lower_bound(v.begin(), v.end(), 4);
    std::cout << "first not below 4: " << *it << "\n";

    const int sum = std::accumulate(v.begin(), v.end(), 0);
    const auto joined = std::accumulate(
        v.begin(), v.end(), std::string{},
        [](std::string text, int n) {
            return std::move(text) + std::to_string(n);
        });
    std::cout << sum << " " << joined << "\n";
    const auto is_big = [](int n) { return n > 7; };
    std::cout << std::any_of(v.begin(), v.end(), is_big) << "\n";
}
```

Output:
```text
1 3 5 8
first not below 4: 5
17 1358
1
```

### Details that matter

- An algorithm that finds nothing returns the end iterator. Compare with it before you use the result.
- The type of the first value decides the type in `accumulate`. With `0` and a vector of `double`, every step is cut to an `int`. Write `0.0`.
- `lower_bound` and `binary_search` need a range that is already sorted by the same comparison. If it is not, the answer is wrong, and nobody tells you.
- On a `std::map` or `std::set` use the member functions `find` and `lower_bound`. The free functions must walk step by step there.
- `std::unique` removes only neighbors, so sort first if you want all duplicates gone.
- `std::sort` takes O(n log n) comparisons in every case. It does not keep the order of equal items. `std::stable_sort` does, and may use extra memory.
- If you need only the ten best of a million, `partial_sort` does less work. `nth_element` puts one item, such as the median, in its place in O(n) on average.

The comparison follows the same rule as for ordered containers. It must say "less than", never "less than or equal". `std::sort` with a wrong comparison can read outside the vector and crash.

### Projections with ranges

C++20 has a second set of these functions in `std::ranges`. They take the whole container in place of two iterators, and most accept a **projection**, a member or function that is applied to each item first.

```cpp
#include <algorithm>
#include <functional>
#include <iostream>
#include <string>
#include <vector>

struct Player {
    std::string name;
    int score;
};

int main() {
    std::vector<Player> players{{"Ana", 7}, {"Bo", 12}, {"Cy", 9}};
    std::ranges::sort(players, std::greater{}, &Player::score);
    for (const auto& p : players) std::cout << p.name << " ";
    std::cout << "\n";
    const auto it = std::ranges::find(players, "Cy", &Player::name);
    std::cout << (it != players.end() ? it->score : -1) << "\n";
}
```

Output:
```text
Bo Cy Ana
9
```

`std::greater{}` compares with "greater than", so the order falls. `&Player::score` says which member to compare. This is shorter than a lambda with two parameters and has one place less for a typing mistake.

### Parallel versions

Many algorithms accept an execution policy as their first argument, for example `std::sort(std::execution::par, v.begin(), v.end())`. The library may then use several threads. It helps only for large data, and some compilers need an extra library for it. With `std::reduce` the order of combining is free, so use it only with an operation like addition of whole numbers, where the order does not change the result.

### When a loop is better

Algorithms are not a goal. If a lambda needs several captured variables and the reader must puzzle, write a plain loop. A good rule: use an algorithm when its name says what you do.

### Exercise

Given the numbers `{12, 4, 9, 4, 30, 7}`, find the median, the middle one after sorting, using the lower of the two middle items for an even count. Do not sort everything.

### Solution

```cpp
#include <algorithm>
#include <iostream>
#include <vector>

int median(std::vector<int> v) {
    const auto middle = v.begin() + (v.size() - 1) / 2;
    std::nth_element(v.begin(), middle, v.end());
    return *middle;
}

int main() {
    std::cout << median({12, 4, 9, 4, 30, 7}) << "\n";
}
```

Output:
```text
7
```

The sorted order is 4 4 7 9 12 30, and the lower middle item is 7. The parameter is taken by value on purpose, because `nth_element` changes the order. The function assumes that the vector is not empty.

### Key points

- Prefer an algorithm whose name states the purpose over a hand-written loop.
- A search that fails returns the end iterator.
- The first value given to `accumulate` fixes the result type.
- Binary searches need a sorted range, and on maps and sets use the member functions.
- `std::ranges` versions take the container and accept a projection.

### Questions

Question: What is wrong with `std::accumulate(prices.begin(), prices.end(), 0)` for a vector of double?
Answer: The type of the running sum comes from the first value, which is an int here. Every addition is cut to a whole number. Write 0.0 so that the sum is a double.

Question: What is the difference between sort and stable_sort?
Answer: Both sort in O(n log n) comparisons, or slightly more for stable_sort when it has no extra memory. stable_sort keeps the original order of items that compare equal, which matters when you sort by one field after another.

Question: You need the 10 smallest of a million numbers. Which algorithm do you use?
Answer: std::partial_sort, which puts the first ten in order without sorting the rest. If their order does not matter, nth_element is enough and takes linear time on average. A heap of ten items works well when the data arrive as a stream.

Question: Why use set.lower_bound(x) and not std::lower_bound(set.begin(), set.end(), x)?
Answer: The free function needs random access to jump. On a set it must move the iterator step by step, so it takes linear time. The member function walks down the tree in O(log n).

## optional, variant, tuple and expected
Some small types in the library describe the shape of a value: maybe missing, one of several kinds, or several values at once. They replace special numbers, output parameters and unsafe unions. They make a function's signature tell the truth.

### optional: a value or nothing

What should `find_age("Zed")` return if there is no Zed? A special number such as -1 works only until somebody forgets to check. `std::optional<int>` says it in the type.

```cpp
#include <charconv>
#include <iostream>
#include <optional>
#include <string_view>

std::optional<int> parse_int(std::string_view text) {
    int value = 0;
    const char* end = text.data() + text.size();
    const auto [stop, error] = std::from_chars(text.data(), end, value);
    if (error != std::errc{} || stop != end) return std::nullopt;
    return value;
}

int main() {
    if (const auto port = parse_int("8080")) {
        std::cout << "port " << *port << "\n";
    }
    std::cout << parse_int("80x").value_or(80) << "\n";
    std::cout << parse_int("").has_value() << "\n";
}
```

Output:
```text
port 8080
80
0
```

`*port` reads the value without a check, so an empty optional is undefined behavior there. `port.value()` checks and throws `std::bad_optional_access`. `value_or(80)` gives a replacement. The value lives inside the optional, and no heap is used. There is no optional reference in C++20, so use a pointer for "maybe an existing object". Do not wrap everything in an optional either. If an empty string or an empty vector already means "nothing found", a second way to say it only adds a case that everybody must handle.

### variant: exactly one of several types

`std::variant<A, B, C>` holds one value of one of the listed types and knows which one. It is a safe replacement for a `union`. You usually read it with `std::visit`, which calls the right overload for the current type.

```cpp
#include <iostream>
#include <string>
#include <type_traits>
#include <variant>
#include <vector>

struct Circle { int radius; };
struct Rect { int width; int height; };
using Shape = std::variant<Circle, Rect>;

template <typename... Fs>
struct overloaded : Fs... {
    using Fs::operator()...;
};

int area(const Shape& shape) {
    return std::visit(overloaded{
        [](const Circle& c) { return 3 * c.radius * c.radius; },
        [](const Rect& r) { return r.width * r.height; },
    }, shape);
}

int main() {
    const std::vector<Shape> shapes{Circle{2}, Rect{4, 5}};
    for (const Shape& s : shapes) std::cout << area(s) << " ";
    std::cout << std::holds_alternative<Rect>(shapes[1]) << " "
              << std::get<Rect>(shapes[1]).height << "\n";
}
```

Output:
```text
12 20 1 5
```

The small helper `overloaded` inherits from several lambdas and makes one object with all their call operators. You can copy it as it is. A later lesson explains the `...`. If you add a `Triangle` to the variant and forget it in `area`, the program does not compile. That is the great strength of `visit`.

`std::get<T>` throws `std::bad_variant_access` if the variant holds another type. `std::get_if<T>(&v)` returns a pointer or `nullptr`.

How does this compare with virtual functions? With a variant the set of types is closed and the set of operations is open: a new function is easy, a new type touches every `visit`. With inheritance it is the other way round. A variant also stores its values directly, without heap and pointers, and is as large as its largest type plus a small marker.

### pair and tuple

`std::pair<A, B>` and `std::tuple<A, B, C>` group values without names. You read them with `first` and `second`, with `std::get<0>`, or best with a structured binding. `std::tie(a.year, a.month) < std::tie(b.year, b.month)` compares several members in order. For function results prefer a small struct. `result.width` says more than `std::get<1>(result)`.

### expected: a value or an error

`std::optional` cannot say why there is no value. `std::expected<T, E>`, new in C++23, holds either the result or an error value.

```cpp
std::expected<Config, std::string> load(const std::string& path);

if (auto config = load("app.conf")) {
    start(*config);
} else {
    log(config.error());
}
```

With an older compiler you can write a small class around `std::variant<T, E>` for the same purpose. The next chapter compares this way with exceptions.

`std::any` can hold a value of any type. You get it back only by naming the exact type. It gives up the checks of the compiler, so it is rarely the right choice.

### Exercise

A setting is either a number, a text or a switch: `using Setting = std::variant<int, std::string, bool>`. Write `std::string show(const Setting&)` that gives `42`, `"text"` with quotes, and `on` or `off`.

### Solution

```cpp
#include <iostream>
#include <string>
#include <variant>

using Setting = std::variant<int, std::string, bool>;

struct Show {
    std::string operator()(int n) const { return std::to_string(n); }
    std::string operator()(const std::string& s) const { return "\"" + s + "\""; }
    std::string operator()(bool b) const { return b ? "on" : "off"; }
};

std::string show(const Setting& setting) { return std::visit(Show{}, setting); }

int main() {
    std::cout << show(42) << " " << show(std::string("dark")) << " "
              << show(true) << "\n";
}
```

Output:
```text
42 "dark" on
```

A struct with several call operators is the plain form of what `overloaded` builds from lambdas. The visitor must handle every type, or the code does not compile.

### Key points

- `std::optional` makes a missing value part of the type.
- `std::variant` holds exactly one of a closed list of types, and `std::visit` forces you to handle all of them.
- `*opt` on an empty optional is undefined behavior, while `value()` throws.
- Return a small struct with names, not a tuple, when a function has several results.
- `std::expected` (C++23) carries either the result or the reason of the failure.

### Questions

Question: What does std::optional give you compared with returning -1 or a pointer?
Answer: The type itself says that a value may be missing, so the caller is reminded to check, and no legal value has to be given up as a marker. Unlike a pointer to a new object, it needs no heap and has no question of ownership.

Question: When is std::variant better than a class hierarchy?
Answer: When the set of types is small and fixed and you often add operations. The values are stored directly without heap or pointers, and the compiler reports every visit that misses a type. A hierarchy is better when others must be able to add new types.

Question: How does std::variant differ from a union?
Answer: A union does not remember which member is active, and reading another one is undefined behavior. A variant stores which type it holds, checks on access, and runs the right constructors and destructors for types such as std::string.

## Files, streams and time
Programs read configuration, write logs and process data files. C++ does this with **streams**. A file stream works like `std::cout` and `std::cin`, only the other end is a file. The header is `<fstream>`: `std::ofstream` writes, `std::ifstream` reads, `std::fstream` does both.

```cpp
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>

int main() {
    namespace fs = std::filesystem;
    const fs::path path = fs::temp_directory_path() / "course_scores.txt";
    {
        std::ofstream out(path);
        if (!out) {
            std::cerr << "cannot write\n";
            return 1;
        }
        out << "Mina 81\nOmar 64\nbad line\nLena 90\n";
    }
    std::ifstream in(path);
    std::string name;
    int score = 0;
    int sum = 0;
    while (in >> name) {
        if (in >> score) {
            sum += score;
        } else {
            in.clear();
            in.ignore(1000, '\n');
        }
    }
    std::cout << sum << "\n" << fs::file_size(path) << " bytes\n";
    in.close();
    fs::remove(path);
}
```

Output:
```text
235
33 bytes
```

The inner block closes the file by its destructor, so everything is written before the file is opened again. A stream does not throw by default when something fails. It goes into a failed state, and you must look: `if (!out)` after opening, and again after writing something important. `out.flush()` hands the buffered text to the operating system.

`std::cerr` is the stream for errors. It is not mixed into the normal output when a user redirects the program to a file.

### Lines, not words

Reading with `>>` splits at every space. For data files it is safer to read a whole line with `std::getline(in, line)` and then take the line apart with an `std::istringstream` or with string views. One bad line then cannot confuse the rest.

```cpp
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

std::vector<std::string> split(const std::string& line, char separator) {
    std::vector<std::string> parts;
    std::istringstream stream(line);
    std::string part;
    while (std::getline(stream, part, separator)) parts.push_back(part);
    return parts;
}

int main() {
    std::istringstream file("id,name,city\n1,Mina,Oslo\n2,Omar,Lima\n");
    std::string line;
    std::getline(file, line);
    while (std::getline(file, line)) {
        const auto fields = split(line, ',');
        if (fields.size() == 3) std::cout << fields[2] << ":" << fields[1] << "\n";
    }
}
```

Output:
```text
Oslo:Mina
Lima:Omar
```

This simple split is not a full CSV reader. Real CSV files can have commas inside quotes. Use a library for those.

### Text and binary

By default a file is opened as text. On Windows, line ends are then translated. For images or your own binary formats open with `std::ios::binary` and use `read` and `write`, which take a pointer and a number of bytes. Do not write whole structs with it, unless you control both sides. The layout and the byte order can differ between machines. Other useful open modes are `std::ios::app` to add at the end and `std::ios::trunc` to empty the file first.

### Formatting output

Settings for streams, called manipulators, are in `<iomanip>`: `std::setw(8)` for the width of the next value, `std::fixed << std::setprecision(2)` for two decimals, `std::hex`. Most stay active until you change them, only `setw` applies once. `std::format` is easier to read and has no hidden state.

`std::endl` writes a line break and also flushes the stream. In a loop with many lines this can be very slow. Write `"\n"`.

### Paths and directories

`std::filesystem` handles paths on all systems. `/` joins parts. `fs::exists(p)`, `fs::create_directories(p)`, `fs::remove(p)`, `p.extension()` and `p.filename()` do what they say. `for (const auto& entry : fs::directory_iterator(dir))` visits a directory, in no fixed order. Most functions throw when something fails. Each also has a version with an `std::error_code&` parameter that does not. Between a check such as `exists` and the use of the file, another program can change it. So open the file and handle the failure, and do not rely on the check.

### Time and random numbers

`<chrono>` makes units part of the type, so seconds and milliseconds cannot be mixed up.

```cpp
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono_literals;
    const std::chrono::milliseconds pause = 2s + 250ms;
    std::cout << pause.count() << "\n";
    const auto minutes = std::chrono::duration_cast<std::chrono::minutes>(150s);
    std::cout << minutes.count() << "\n";
}
```

Output:
```text
2250
2
```

Measure how long something takes with `std::chrono::steady_clock`, which never jumps. `system_clock` is the time of day and can be corrected at any moment.

For random numbers use `<random>`: an engine such as `std::mt19937 rng(seed)` and a distribution such as `std::uniform_int_distribution<int> dice(1, 6)`, called as `dice(rng)`. The old `rand() % 6` is of poor quality and favors some values. None of these is safe for passwords or keys.

### Exercise

Write `int sum_column(std::istream& in, int column)`. Each line has whole numbers separated by spaces. Return the sum of the given column, counted from 0, and skip lines that are too short.

### Solution

```cpp
#include <iostream>
#include <sstream>
#include <string>

int sum_column(std::istream& in, int column) {
    int sum = 0;
    std::string line;
    while (std::getline(in, line)) {
        std::istringstream fields(line);
        int value = 0;
        int index = 0;
        while (fields >> value) {
            if (index++ == column) sum += value;
        }
    }
    return sum;
}

int main() {
    std::istringstream data("1 10 100\n2 20\n\n3 30 300\n");
    std::cout << sum_column(data, 2) << "\n";
}
```

Output:
```text
400
```

The parameter is `std::istream&`, the common base of file streams, string streams and `std::cin`. That is why the test needs no file.

### Key points

- File streams close their file in the destructor.
- Streams do not throw by default, so test them after opening and after important writes.
- Read line by line and take each line apart separately.
- `"\n"` is cheaper than `std::endl`, which also flushes.
- Use `steady_clock` to measure durations.

### Questions

Question: What is the difference between "\n" and std::endl?
Answer: Both start a new line, but std::endl also flushes the stream, so the buffer is written out each time. In loops with much output this can slow the program down a lot. Flush only when the text must appear at once.

Question: How do you find out that opening or reading a file failed?
Answer: Streams enter a failed state and do not throw by default. Test the stream after opening, as in `if (!in)`, and use each read as a loop condition. You can also switch on exceptions with the stream's exceptions function.

Question: Why should a function take std::istream& and not a file name?
Answer: It then works with files, with standard input and with string streams. Tests can pass text directly without creating files, and the decision about where the data come from stays with the caller.
