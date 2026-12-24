---
title: Project: a small key-value store
level: advanced
---

## Project part 1: commands as types
In this chapter you build a program that stores texts under names, like a tiny version of the caches used behind web servers. A user types commands, the program answers, old entries are dropped when a limit is reached, and the data survive a restart. The project uses nearly every idea of the course: value types, containers, RAII, templates, error handling and tests.

### What it should do

| Command | Answer |
|---|---|
| `SET name some text` | `OK` |
| `GET name` | the text, or `(nothing)` |
| `DEL name` | `OK`, or `(nothing)` |
| `COUNT` | the number of entries |
| anything else | `error:` and a reason |

### Split the work first

Before you write code, decide which parts exist and what each one knows.

```text
kvstore/
  CMakeLists.txt
  src/command.h   command.cpp    text to command
  src/cache.h                    storage with a limit
  src/session.h   session.cpp    reads lines, runs commands, writes the log
  src/main.cpp                   connects cin and cout
  tests/                         one test file per part
```

The parser knows nothing about storage. The cache knows nothing about text. The session connects them, and it works with streams, so that a test can use strings where the real program uses the keyboard. Each part can be tested alone. This is the main reason for the split.

### A type for each command

You could pass the command on as a vector of words. Then every later function would have to check again how many words there are. It is better to check once and turn the text into a type that can only hold valid commands. This idea is often called "parse, do not validate".

```cpp
#include <iostream>
#include <string>
#include <string_view>
#include <variant>

struct Set { std::string key; std::string value; };
struct Get { std::string key; };
struct Del { std::string key; };
struct Count {};
struct Invalid { std::string reason; };
using Command = std::variant<Set, Get, Del, Count, Invalid>;

std::string_view next_word(std::string_view& rest) {
    const auto start = rest.find_first_not_of(' ');
    if (start == std::string_view::npos) {
        rest = {};
        return {};
    }
    rest.remove_prefix(start);
    const auto end = rest.find(' ');
    const auto word = rest.substr(0, end);
    rest.remove_prefix(end == std::string_view::npos ? rest.size() : end + 1);
    return word;
}

Command parse(std::string_view line) {
    const auto name = next_word(line);
    if (name.empty()) return Invalid{"empty line"};
    if (name == "COUNT") return Count{};

    const std::string key(next_word(line));
    if (name != "SET" && name != "GET" && name != "DEL") {
        return Invalid{"unknown command " + std::string(name)};
    }
    if (key.empty()) return Invalid{"missing key"};
    if (name == "GET") return Get{key};
    if (name == "DEL") return Del{key};
    if (line.empty()) return Invalid{"missing value"};
    return Set{key, std::string(line)};
}

int main() {
    const auto set = std::get<Set>(parse("SET city New Delhi"));
    std::cout << set.key << " -> " << set.value << "\n";
    std::cout << std::holds_alternative<Get>(parse("  GET city")) << "\n";
    for (const char* bad : {"", "GET", "SET a", "FLY a"}) {
        std::cout << std::get<Invalid>(parse(bad)).reason << "\n";
    }
}
```

Output:
```text
city -> New Delhi
1
empty line
missing key
missing value
unknown command FLY
```

### How the parser works

`next_word` takes the rest of the line by reference and shortens it. It skips spaces, finds the end of the word, and removes the word from the front. `remove_prefix` on a string view only moves the start, so nothing is copied while parsing. The value of `SET` is everything that is left, so it may contain spaces.

`end` can be `npos`. `substr(0, npos)` means "up to the end" and is fine. For `remove_prefix` that value would be far too large and undefined behavior, so this case is handled.

The parts of `Command` hold real strings and not views. The line that the user typed is gone soon after. A `Command` with views would dangle if somebody stored it. The copy costs little, and the type stays safe.

`Invalid` is one of the alternatives. With C++23 you could return `std::expected<Command, std::string>` in its place. Exceptions would work too, but wrong input from a user is a normal event here, so a value fits better.

### What the parser refuses

Decide what your program does with strange input, before a user finds out for you. Should a key have a maximum length? May it contain a tab? What about a line with ten million characters? In a program that reads from a network, limits are part of security. Here you could add a check at the start of `parse`: lines longer than, say, 64 kilobytes give `Invalid{"line too long"}`.

### Exercise

Add a command `RENAME old new`. Both names are required. Which parts of the program have to change, and how does the compiler help you to find them?

### Solution

```cpp
struct Rename { std::string from; std::string to; };
using Command = std::variant<Set, Get, Del, Count, Rename, Invalid>;

// in parse, after the check for an empty key; add RENAME to the known names:
if (name == "RENAME") {
    const std::string target(next_word(line));
    if (target.empty()) return Invalid{"missing new name"};
    return Rename{key, target};
}
```

The new type goes into the variant, and the parser creates it. Every `std::visit` over a `Command` now fails to compile until it handles `Rename`. The compiler gives you the list of places to change, which a chain of `if` on strings would not do.

### Key points

- Decide on the parts and what each may know before you write code.
- Turn text into a type that can hold only valid commands, at one place.
- A variant with one struct per command lets the compiler check that all are handled.
- Use views while parsing, and owned strings in what you keep.

### Questions

Question: Why turn input into a variant of command types and not pass on a list of words?
Answer: The input is checked once, at the border. After that, every function receives a value that is valid by its type, with named fields. A new command makes every incomplete visit a compile error. With words, each function must repeat the checks and can forget one.

Question: Why do the command structs hold std::string and not std::string_view?
Answer: A view refers to the input line, which is overwritten when the next line is read. A stored command would then dangle. Views are good inside the parser, and data that lives on must own its text.

Question: Why does the session read from std::istream and not from std::cin directly?
Answer: Any stream can then be passed in, so tests use string streams, and a file or the keyboard work without changes. The dependency comes from outside, which keeps the logic testable.

## Project part 2: a cache that forgets the oldest
Memory is limited. When the store is full, something has to go. A good guess is the entry that has not been used for the longest time. This rule is called **least recently used**, or LRU, and it is also one of the most frequent interview tasks.

### Two containers that work together

You need two things in constant time: find an entry by key, and know which entry is the oldest. One container cannot do both.

- A `std::list` keeps the entries in the order of use, the newest at the front.
- A `std::unordered_map` leads from the key to the position in the list.

This is one of the few cases where `std::list` is the right container. Its iterators stay valid when other entries are added, removed or moved, so they can be stored in the map. And `splice` moves a node to the front without copying anything.

```cpp
#include <cstddef>
#include <iostream>
#include <list>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <utility>

template <typename Key, typename Value>
class LruCache {
public:
    explicit LruCache(std::size_t limit) : limit_(limit) {
        if (limit == 0) throw std::invalid_argument("limit must not be 0");
    }

    void set(const Key& key, Value value) {
        if (auto found = index_.find(key); found != index_.end()) {
            found->second->second = std::move(value);
            touch(found->second);
            return;
        }
        if (entries_.size() == limit_) {
            index_.erase(entries_.back().first);
            entries_.pop_back();
        }
        entries_.emplace_front(key, std::move(value));
        index_.emplace(key, entries_.begin());
    }

    const Value* get(const Key& key) {
        const auto found = index_.find(key);
        if (found == index_.end()) return nullptr;
        touch(found->second);
        return &found->second->second;
    }

    bool erase(const Key& key) {
        const auto found = index_.find(key);
        if (found == index_.end()) return false;
        entries_.erase(found->second);
        index_.erase(found);
        return true;
    }

    std::size_t size() const { return entries_.size(); }

private:
    using Entries = std::list<std::pair<Key, Value>>;
    void touch(typename Entries::iterator position) {
        entries_.splice(entries_.begin(), entries_, position);
    }

    std::size_t limit_;
    Entries entries_;
    std::unordered_map<Key, typename Entries::iterator> index_;
};

int main() {
    LruCache<std::string, int> cache(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    std::cout << (cache.get("b") ? "b kept" : "b dropped") << "\n";
    std::cout << *cache.get("a") << *cache.get("c") << " " << cache.size() << "\n";
    std::cout << cache.erase("a") << cache.erase("a") << cache.size() << "\n";
}
```

Output:
```text
b dropped
13 2
101
```

### Reading the code

- `found->second` is the value in the map, a list iterator. `found->second->second` is the value in the list entry. If this is hard to read, use a struct with named members for the entry.
- `get` counts as a use, so it is not `const`. It returns a pointer because the value may be missing. The pointer is valid until the entry is changed, erased or dropped.
- The list also stores the key. When the last entry is dropped, the key is needed to remove it from the map.
- The order when dropping matters: first erase from the map, then from the list, since `entries_.back().first` must still exist.
- `typename Entries::iterator` needs the word `typename`, because `Entries` depends on the template parameters.

Every operation takes constant time on average.

### What if something throws?

Look at `set` for a new key. `emplace_front` may throw when there is no memory, and then the list is unchanged. If `index_.emplace` throws after that, the list has an entry that the map does not know. It can never be found, and it takes a place. That breaks the invariant "the map and the list have the same keys". For the strong guarantee you could catch the exception, remove the front entry and throw again:

```cpp
entries_.emplace_front(key, std::move(value));
try {
    index_.emplace(key, entries_.begin());
} catch (...) {
    entries_.pop_front();
    throw;
}
```

Whether this is worth it depends on the program. It is good to be able to discuss it.

Copying is another trap. The copy constructor that the compiler creates would copy the map with iterators that point into the **old** list. So a copy must be forbidden or written by hand. Add these two lines to the class:

```cpp
LruCache(const LruCache&) = delete;
LruCache& operator=(const LruCache&) = delete;
```

### Several threads

`get` changes the order, so even two readers at once would be a data race. A mutex inside the class solves it, but then `get` must not return a pointer. Another thread could drop the entry while the caller still reads it. Return a copy in a `std::optional<Value>`, or store `std::shared_ptr<const Value>` and return that. For very high load, large systems use several caches, each with its own lock, and choose one by the hash of the key.

### Exercise

Add counters for hits and misses to the cache and a function `hit_rate()` that returns a percentage as `int`, and 0 before the first call of `get`. Show only the parts that change.

### Solution

```cpp
const Value* get(const Key& key) {
    const auto found = index_.find(key);
    if (found == index_.end()) {
        ++misses_;
        return nullptr;
    }
    ++hits_;
    touch(found->second);
    return &found->second->second;
}

int hit_rate() const {
    const long long total = hits_ + misses_;
    return total == 0 ? 0 : static_cast<int>(hits_ * 100 / total);
}

// private:
long long hits_ = 0;
long long misses_ = 0;
```

The test for zero avoids a division by zero, which is undefined behavior for whole numbers. Multiplying first keeps the digits. A low hit rate in production means that the cache is too small or the access pattern does not fit this rule.

### Key points

- An LRU cache combines a list in order of use with a hash map from key to list position.
- `std::list` fits because its iterators stay valid and `splice` moves nodes without copying.
- A stored iterator makes the default copy of the class wrong, so forbid or write it.
- `get` changes the order, so it needs the same protection against threads as `set`.

### Questions

Question: How do you build an LRU cache with O(1) operations?
Answer: Keep the entries in a doubly linked list ordered by last use, and a hash map from key to the list node. get finds the node and moves it to the front. set updates or inserts at the front, and when the limit is reached it removes the last node and its key from the map.

Question: Why is std::list better than std::vector here?
Answer: The map stores positions of entries. List iterators stay valid while other entries move or disappear, and moving an entry to the front only changes a few links. In a vector, every move would shift items and make the stored positions wrong.

Question: Why must the class not use the copy constructor made by the compiler?
Answer: It would copy the map member by member, so the copied map would hold iterators into the original's list. Using them would change the wrong object or, after its destruction, be undefined behavior. Delete the copy, or rebuild the map in a hand-written copy constructor.

## Project part 3: session, log file and tests
The parts exist. Now connect them, let the data survive a restart, and prove with tests that it works.

### Saving with a log

There are two simple ways to store the data. You can write all entries to a file from time to time. Changes since the last save are lost after a crash. Or you can add each change to the end of a **log** and run the log again at the next start. The log needs little code here, because its lines can be the commands themselves.

The rule for the order: write the change to the log first, then apply it in memory and answer `OK`. If the program dies between the two steps, the log has the change, and the next start applies it. This is called a **write-ahead log**, and databases work the same way.

```cpp
#include <iostream>
#include <map>
#include <sstream>
#include <string>

class Session {
public:
    explicit Session(std::ostream& log) : log_(log) {}

    void replay(std::istream& old_log) {
        std::string line;
        while (std::getline(old_log, line)) apply(line);
    }

    void run(std::istream& in, std::ostream& out) {
        std::string line;
        while (std::getline(in, line)) out << execute(line) << "\n";
    }

private:
    std::string execute(const std::string& line) {
        std::string name;
        std::istringstream(line) >> name;
        if (name == "SET" || name == "DEL") {
            log_ << line << "\n" << std::flush;
            if (!log_) return "error: cannot write the log";
        }
        return apply(line);
    }

    std::string apply(const std::string& line) {
        std::istringstream words(line);
        std::string name, key, value;
        words >> name >> key;
        std::getline(words >> std::ws, value);
        if (name == "SET" && !value.empty()) {
            data_[key] = value;
            return "OK";
        }
        if (name == "GET" && data_.contains(key)) return data_[key];
        if (name == "DEL" && data_.erase(key) == 1) return "OK";
        if (name == "COUNT") return std::to_string(data_.size());
        if (name == "GET" || name == "DEL") return "(nothing)";
        return "error: cannot understand '" + line + "'";
    }

    std::map<std::string, std::string> data_;
    std::ostream& log_;
};

int main() {
    std::ostringstream log;
    Session first(log);
    std::istringstream input("SET a red\nSET b dark blue\nDEL a\nGET b\nFLY\n");
    first.run(input, std::cout);

    std::cout << "-- restart --\n";
    std::istringstream saved(log.str());
    std::ostringstream new_log;
    Session second(new_log);
    second.replay(saved);
    std::istringstream questions("COUNT\nGET a\nGET b\n");
    second.run(questions, std::cout);
}
```

Output:
```text
OK
OK
OK
dark blue
error: cannot understand 'FLY'
-- restart --
1
(nothing)
dark blue
```

To keep this listing short and complete, the storage is a plain map and the parsing is done in place. In the real project `apply` calls `parse` from part 1, uses `std::visit` on the result, and stores the data in the `LruCache` from part 2.

`replay` calls `apply` and not `execute`, so the old lines are not written to the log again. The test in `main` is a good one: it runs a session, "restarts" with the log, and asks questions. No file and no keyboard is needed.

### The real main

```cpp
int main() {
    const std::string path = "store.log";
    std::ofstream log(path, std::ios::app);
    if (!log) {
        std::cerr << "cannot open " << path << "\n";
        return 1;
    }
    Session session(log);
    std::ifstream old_log(path);
    session.replay(old_log);
    session.run(std::cin, std::cout);
}
```

`std::ios::app` adds to the end of the file. The order matters too: `log` is created before `session` and destroyed after it, because the session holds a reference to it.

### Where it could still fail

- **Half a line.** If the machine stops while a line is written, the last line of the log may be cut. A real log stores the length and a checksum with each record, and ignores a broken last one.
- **Data in the system's buffer.** `std::flush` hands the text to the operating system. After a power failure it can still be lost. Databases call `fsync`, which waits for the disk and is much slower.
- **An endless log.** A thousand changes of one key are a thousand lines. From time to time write the current state as a new, short log under another name, and then rename it over the old one. On common systems a rename within one file system replaces the old file in one step, so there is always a complete file.

### A list of tests

A useful set for this project has these cases: an empty line, a missing key, a value with spaces, an overwritten key, deleting twice, the limit plus one entry, the drop order after a `GET`, replay of an empty log, and replay after a deletion. Build the tests with `-fsanitize=address,undefined` and run them on every change.

### Next steps

If you want to go on, add an expiry time to `SET`, with a clock that is passed in, so that tests can move the time. Then serve several clients with one thread each and a mutex around the store. Then replace the threads with an event loop. Each step brings up questions that interviewers like, and you can tell how you solved them.

### Exercise

Write the function that shortens the log: `void compact(const std::map<std::string, std::string>& data, std::ostream& out)`. Show that a session that replays the result has the same data.

### Solution

```cpp
#include <iostream>
#include <map>
#include <sstream>
#include <string>

using Data = std::map<std::string, std::string>;

void compact(const Data& data, std::ostream& out) {
    for (const auto& [key, value] : data) {
        out << "SET " << key << " " << value << "\n";
    }
}

Data replay(std::istream& log) {
    Data data;
    std::string name, key, value;
    while (log >> name >> key && std::getline(log >> std::ws, value)) {
        if (name == "SET") data[key] = value;
    }
    return data;
}

int main() {
    const Data data{{"a", "red"}, {"b", "dark blue"}};
    std::ostringstream out;
    compact(data, out);
    std::istringstream in(out.str());
    std::cout << out.str() << (replay(in) == data) << "\n";
}
```

Output:
```text
SET a red
SET b dark blue
1
```

One line per entry is enough, since only the last value of each key counts. The comparison of the two maps is the whole test. It would find a value that loses its spaces on the way.

### Key points

- Write the change to the log before you answer OK, and rebuild the state from the log at start.
- Give the session its streams from outside, so that tests need no files.
- Flushing a stream does not guarantee that the data are on the disk.
- Members and local objects that others refer to must be created first and destroyed last.
- Replace an important file by writing a new one and renaming it.

### Questions

Question: What is a write-ahead log and why is the order important?
Answer: Each change is written to a log before it is applied and confirmed. After a crash, the log is run again to rebuild the state. If the change were confirmed first and logged later, a crash in between would lose data that the user believes is safe.

Question: How would you make this store safe for several clients at once?
Answer: Protect the store and the log with one mutex, so that the order in the log matches the order in memory. Return copies of the values and not pointers into the store. If the lock becomes a bottleneck, split the keys over several stores with their own locks.

Question: What would you test in such a program, and how, without touching real files?
Answer: Parser edge cases, drop order at the limit, overwrite, delete twice, and a restart by replaying the log. Because the session takes streams, tests use string streams for input, output and log, so they are fast and independent of the machine.
