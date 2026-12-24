---
title: The collections framework
level: intermediate
---

## Lists, iteration and safe removal
An array cannot grow. Real data does: a basket, a page of results, the lines of a file. The **collections framework** is the part of the library that stores groups of objects. Its main interfaces are these:

| Interface | Idea | Usual implementation |
|---|---|---|
| `List` | items in order, with an index, duplicates allowed | `ArrayList` |
| `Set` | no duplicates | `HashSet` |
| `Map` | a value for each key | `HashMap` |
| `Queue`, `Deque` | items taken from an end | `ArrayDeque` |

`List`, `Set` and `Queue` extend `Collection`, which extends `Iterable`. `Map` stands on its own.

```java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<String> tasks = new ArrayList<>(List.of("wash", "cook"));
        tasks.add("shop");
        tasks.add(0, "plan");
        tasks.set(1, "clean");
        System.out.println(tasks + " " + tasks.size());
        System.out.println(tasks.indexOf("shop") + " " + tasks.contains("wash"));
        Collections.reverse(tasks);
        System.out.println(tasks.subList(0, 2));
    }
}
```

Output:
```text
[plan, clean, cook, shop] 4
3 false
[shop, cook]
```

`contains` and `indexOf` compare with `equals` and look at every item. `subList` is a view: a change in it changes the original list. Since Java 21, lists also have `getFirst()`, `getLast()` and `reversed()`.

### How ArrayList works

An `ArrayList` holds an array and a count. `get(i)` reads one place, which is immediate for any size. `add` at the end writes into the next free place. When the array is full, the list makes one that is about half as large again and copies everything. That copy is rare, so adding is still cheap on average. This average is called **amortized** constant time. Adding or removing in the middle moves all items behind it.

If you know that a million items will come, `new ArrayList<>(1_000_000)` avoids the copies on the way.

### ArrayList or LinkedList

A `LinkedList` keeps each item in its own small object with links to its neighbors. In theory it is good for changes in the middle. In practice you first have to walk there, one link at a time, and the scattered objects are slow for the processor to read. Choose `ArrayList` nearly always, and `ArrayDeque` for work at the ends.

| Action | ArrayList | LinkedList |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| add at the end | O(1) amortized | O(1) |
| add or remove at the front | O(n) | O(1) |
| `contains` | O(n) | O(n) |
| memory for each item | small | large |

O(1) means that the time does not depend on the size. O(n) means that it grows in line with the number of items.

### Removing while you iterate

```java
import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.Iterator;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<Integer> marks = new ArrayList<>(List.of(40, 90, 35, 70));
        try {
            for (Integer mark : marks) {
                if (mark < 50) {
                    marks.remove(mark);
                }
            }
        } catch (ConcurrentModificationException e) {
            System.out.println("changed during the loop: " + marks);
        }

        Iterator<Integer> it = marks.iterator();
        while (it.hasNext()) {
            if (it.next() < 50) {
                it.remove();
            }
        }
        System.out.println(marks);
        marks.removeIf(mark -> mark < 80);
        System.out.println(marks);
    }
}
```

Output:
```text
changed during the loop: [90, 35, 70]
[90, 70]
[90]
```

A for each loop uses an **iterator**, an object that walks through a collection. The list counts its structural changes. When the iterator sees a change that it did not make itself, it throws `ConcurrentModificationException`. The name is misleading, since one thread is enough. This check is called **fail fast**. It is a help for finding bugs, not a promise.

Remove with `it.remove()`, or better with `removeIf`. The arrow in `mark -> mark < 80` is a lambda, a small function that says which items go. The next chapter covers it.

### Unmodifiable lists

- `List.of(...)` makes a list that nobody can change. It rejects `null`.
- `List.copyOf(list)` makes such a copy of another collection.
- `Collections.unmodifiableList(list)` is a view. It has no `add` that works, but it shows later changes of the original.

All three throw `UnsupportedOperationException` when you try to change them. The items themselves can still change if their class allows it.

### Exercise

Write `withoutDuplicates(List<String> items)`. It returns a new list with each text once, in the order of its first appearance. The input must stay unchanged. Then say how the time grows with the length of the list.

### Solution

```java
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;

public class Main {
    static List<String> withoutDuplicates(List<String> items) {
        return new ArrayList<>(new LinkedHashSet<>(items));
    }

    public static void main(String[] args) {
        List<String> items = List.of("tea", "milk", "tea", "rice", "milk");
        System.out.println(withoutDuplicates(items));
    }
}
```

Output:
```text
[tea, milk, rice]
```

A `LinkedHashSet` drops duplicates and keeps the order. Each item is added in constant time on average, so the total grows in line with the length. A loop that calls `result.contains(item)` would work too, but it searches the whole result each time, so its time grows with the square of the length.

### Key points

- `ArrayList` is the right list in nearly all cases.
- Reading by index is immediate, and inserting in the middle moves the rest.
- Changing a list inside a for each loop throws `ConcurrentModificationException`.
- Use `removeIf` or the `remove` method of the iterator.
- `List.of` is unmodifiable, and `Collections.unmodifiableList` is only a view.

### Questions

Question: What is the difference between ArrayList and LinkedList, and which do you use?
Answer: ArrayList stores its items in one array, so access by index is immediate and memory use is low, but inserting in the middle moves items. LinkedList links separate objects, so it must walk to any position. ArrayList is faster for almost all real work, even for many inserts.

Question: You get a ConcurrentModificationException in a program with one thread. How is that possible?
Answer: The list was changed directly while a for each loop or an iterator was running over it. The iterator notices that the change count differs from what it expects. Use removeIf, the remove method of the iterator, or collect the changes and apply them after the loop.

Question: How does an ArrayList grow?
Answer: When its inner array is full, it allocates a larger one, about 1.5 times the size, and copies the items. A single add can therefore be slow, but spread over many adds the cost is constant.

Question: What is the difference between List.copyOf and Collections.unmodifiableList?
Answer: List.copyOf makes an independent copy that never changes. Collections.unmodifiableList wraps the original. You cannot change it through the wrapper, but changes made to the original show up in it.

## Sets and maps in daily use
"How often does each word appear?" "Which orders belong to this customer?" "Have I seen this id before?" With lists, every such question means searching. A **set** answers "is it there?" and a **map** answers "what belongs to this key?" in about the same short time, however many entries there are.

```java
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

public class Main {
    public static void main(String[] args) {
        Set<String> seen = new HashSet<>();
        System.out.println(seen.add("A1") + " " + seen.add("A1"));

        Map<String, Integer> counts = new TreeMap<>();
        for (String word : "red blue red green blue red".split(" ")) {
            counts.merge(word, 1, Integer::sum);
        }
        System.out.println(counts);
        System.out.println(counts.get("pink"));
        System.out.println(counts.getOrDefault("pink", 0));

        Map<Integer, List<String>> byLength = new TreeMap<>();
        for (String word : counts.keySet()) {
            byLength.computeIfAbsent(word.length(), n -> new ArrayList<>())
                .add(word);
        }
        for (Map.Entry<Integer, List<String>> entry : byLength.entrySet()) {
            System.out.println(entry.getKey() + " -> " + entry.getValue());
        }
    }
}
```

Output:
```text
true false
{blue=2, green=1, red=3}
null
0
3 -> [red]
4 -> [blue]
5 -> [green]
```

`add` of a set tells you whether the item was new. `merge(word, 1, Integer::sum)` puts 1 if the key is missing and otherwise adds 1 to the old value. `computeIfAbsent` returns the list for the key and makes one first if there is none. These two lines replace most of the `if (map.containsKey(...))` code that beginners write.

### The methods of Map to know

| Method | What it does |
|---|---|
| `put(k, v)` | stores and returns the old value or `null` |
| `get(k)` | the value, or `null` |
| `getOrDefault(k, d)` | the value, or d |
| `putIfAbsent(k, v)` | stores only if the key has no value |
| `computeIfAbsent(k, f)` | the value, made by f if it is missing |
| `computeIfPresent(k, f)` | changes an existing value |
| `merge(k, v, f)` | stores v, or combines the old value with v |
| `remove(k)` | removes the entry |
| `keySet()`, `values()`, `entrySet()` | views of the map |

To walk through keys and values, use `entrySet()`. A loop over `keySet()` with a `get` inside looks up every key a second time. The views are connected with the map: removing from `keySet()` removes the entry.

`get` returns `null` both for a missing key and for a key with the value `null`. Use `containsKey` if the difference matters, or better, do not store `null`.

### Three kinds of order

| Type | Order | Time for add, find, remove |
|---|---|---|
| `HashMap`, `HashSet` | none you can rely on | O(1) on average |
| `LinkedHashMap`, `LinkedHashSet` | the order of insertion | O(1) on average |
| `TreeMap`, `TreeSet` | sorted by key | O(log n) |

O(log n) grows very slowly: about 20 steps for a million entries.

The order of a `HashMap` depends on the hash codes and the size, and it may change between Java versions. A test that compares the text of a `HashMap` can fail for no visible reason. `Set.of` and `Map.of` go further and use a different order on each start of the JVM.

`HashSet` is a `HashMap` inside, with the items as keys. So everything about keys is true for set items as well: they need a correct `equals` and `hashCode`, and they must not change while they are in the set.

### Set operations

```java
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class Main {
    public static void main(String[] args) {
        Set<String> mine = new TreeSet<>(List.of("go", "java", "sql"));
        Set<String> wanted = Set.of("java", "sql", "docker");

        Set<String> both = new TreeSet<>(mine);
        both.retainAll(wanted);
        Set<String> missing = new TreeSet<>(wanted);
        missing.removeAll(mine);
        System.out.println(both + " " + missing + " " + mine.containsAll(both));
    }
}
```

Output:
```text
[java, sql] [docker] true
```

`retainAll` keeps the common items, `removeAll` takes the others away, and `addAll` joins two sets. All three change the set they are called on, so work on a copy.

### Small maps and a simple cache

`Map.of("a", 1, "b", 2)` makes an unmodifiable map of up to ten entries, and `Map.ofEntries` takes more. Both reject `null` and duplicate keys.

A `LinkedHashMap` can also order its entries by the last access. That is enough for a small **LRU cache**, which drops the entry that was not used for the longest time.

### Exercise

Build an LRU cache for two entries. Extend `LinkedHashMap`, use its constructor with the access order, and override `removeEldestEntry`. Put `a` and `b`, read `a`, put `c`, and print the keys.

### Solution

```java
import java.util.LinkedHashMap;
import java.util.Map;

public class Main {
    static class LruCache<K, V> extends LinkedHashMap<K, V> {
        private final int limit;

        LruCache(int limit) {
            super(16, 0.75f, true);
            this.limit = limit;
        }

        @Override
        protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
            return size() > limit;
        }
    }

    public static void main(String[] args) {
        Map<String, Integer> cache = new LruCache<>(2);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.get("a");
        cache.put("c", 3);
        System.out.println(cache.keySet());
    }
}
```

Output:
```text
[a, c]
```

The third constructor argument `true` switches to access order, so reading `a` moved it to the end. The map calls `removeEldestEntry` after each `put`, and the entry `b` was the oldest. This cache is not safe for several threads.

### Key points

- A set drops duplicates, and a map finds a value by its key.
- `merge` counts, and `computeIfAbsent` groups.
- `HashMap` has no reliable order, `LinkedHashMap` keeps insertion order, and `TreeMap` sorts.
- Walk through a map with `entrySet()`.
- `retainAll` and `removeAll` change the set, so copy it first.

### Questions

Question: What is the difference between HashMap, LinkedHashMap and TreeMap?
Answer: HashMap gives constant time on average and no order. LinkedHashMap adds links between entries, so it keeps the insertion or access order for a little more memory. TreeMap keeps the keys sorted, needs O(log n), and can answer range questions.

Question: How would you count words with one map call for each word?
Answer: `counts.merge(word, 1, Integer::sum)`. If the word is missing, 1 is stored. Otherwise the old count and 1 are added and the sum is stored.

Question: How does a HashSet know that an item is already there?
Answer: It stores items as keys of an inner HashMap. The hashCode picks a bucket and equals compares the items in it. So a class without correct equals and hashCode leads to duplicates.

Question: A test compares `map.toString()` with a fixed text and fails after a Java update. Why?
Answer: The iteration order of a HashMap is not specified and can change. Compare the maps with equals, or use a TreeMap or LinkedHashMap when the order is part of the result.

## How HashMap works inside
This is one of the most frequent Java interview questions, and knowing the answer also protects you from real bugs. The problem is: find one key among a million without looking at the others.

The idea is to compute the place from the key itself. A `HashMap` holds an array called the **table**. Each place in it is a **bucket**. The hash code of the key decides the bucket.

### The steps of put and get

1. Call `key.hashCode()`. The map mixes the upper 16 bits into the lower ones, because small tables use only the lower bits.
2. Compute the index: `(n - 1) & hash`, where n is the length of the table. The length is always a power of two, so this fast bit operation works like a remainder.
3. If the bucket is empty, `put` stores a new node there. A node holds the hash, the key, the value and a link to the next node.
4. If it is not empty, compare the stored hash first, and then the key with `==` or `equals`. On a match, `put` replaces the value and `get` returns it.
5. If nothing matches, `put` adds the node to the end of the chain, and `get` returns `null`.

A `null` key is allowed. Its hash counts as 0.

Two different keys in one bucket are a **collision**. That is normal and only means a few more comparisons. Here is the whole idea in a small version of your own.

```java
public class Main {
    static class TinyMap<K, V> {
        private static class Node<K, V> {
            final K key;
            V value;
            Node<K, V> next;

            Node(K key, V value, Node<K, V> next) {
                this.key = key;
                this.value = value;
                this.next = next;
            }
        }

        @SuppressWarnings("unchecked")
        private final Node<K, V>[] table = new Node[8];

        private int index(K key) {
            int hash = key.hashCode();
            return (table.length - 1) & (hash ^ (hash >>> 16));
        }

        void put(K key, V value) {
            int i = index(key);
            for (Node<K, V> node = table[i]; node != null; node = node.next) {
                if (node.key.equals(key)) {
                    node.value = value;
                    return;
                }
            }
            table[i] = new Node<>(key, value, table[i]);
        }

        V get(K key) {
            for (Node<K, V> n = table[index(key)]; n != null; n = n.next) {
                if (n.key.equals(key)) {
                    return n.value;
                }
            }
            return null;
        }
    }

    public static void main(String[] args) {
        TinyMap<Integer, String> map = new TinyMap<>();
        map.put(1, "one");
        map.put(9, "nine");
        map.put(1, "ONE");
        System.out.println(map.get(1) + " " + map.get(9) + " " + map.get(17));
    }
}
```

Output:
```text
ONE nine null
```

The keys 1, 9 and 17 all land in bucket 1 of a table with 8 places, and `equals` tells them apart.

### Growing

With more and more entries the chains would become long. So the map counts its entries. When there are more than **capacity times load factor**, it doubles the table. The defaults are a capacity of 16 and a load factor of 0.75, so the first growth comes with the 13th entry. The table itself is created at the first `put`.

After doubling, one more bit of the hash counts. Each entry either stays at its index or moves up by the old length. The hash is stored in the node, so `hashCode` is not called again. Still, a growing map moves every entry. If you expect many entries, give a size at the start. `HashMap.newHashMap(1000)`, available since Java 19, makes a map that takes 1000 entries without growing.

### Long chains become trees

When a key is added to a bucket that already holds 8 nodes, and the table has at least 64 places, the chain turns into a balanced tree. If the table is smaller, the map grows instead. A search in the tree takes O(log n) instead of O(n). This protects a server against someone who sends thousands of keys with the same hash. It works best when keys are `Comparable`. When a bucket shrinks to 6 nodes during a split, it becomes a chain again.

| Case | get and put |
|---|---|
| Good hash codes | O(1) |
| Everything in one bucket, as a tree | O(log n) |
| One put that makes the table grow | O(n) for this call |

### What breaks a HashMap

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Main {
    public static void main(String[] args) {
        Map<List<Integer>, String> places = new HashMap<>();
        List<Integer> key = new ArrayList<>(List.of(1));
        places.put(key, "home");
        key.add(2);
        System.out.println(places.get(key));
        System.out.println(places.get(List.of(1)));
        System.out.println(places.size());
    }
}
```

Output:
```text
null
null
1
```

The key changed after it was stored. With the new content the map looks in another bucket. With the old content it finds the right bucket, but the stored hash belongs to a key that is no longer equal. The entry is lost but still uses memory. So use immutable keys: strings, numbers, enums and records.

A `HashMap` is also not safe for several threads. Two threads that write at the same time can lose entries or damage the table. Use `ConcurrentHashMap` there.

### Exercise

A map uses the default settings. How large is the table after 12 entries, after 13 and after 25? In which bucket of a table with 16 places are the `Integer` keys 5, 21 and 37? The hash code of an `Integer` is its value.

### Solution

After 12 entries the table still has 16 places, because 16 times 0.75 is 12 and growth needs more than that. The 13th entry doubles it to 32. The next limit is 24, so the 25th entry doubles it to 64.

For small numbers the upper 16 bits are 0, so mixing changes nothing. The index is `value & 15`: 5 gives 5, 21 is 16 + 5 and gives 5, and 37 is 32 + 5 and gives 5. All three collide. In a table with 32 places, 21 moves to bucket 21, and 5 and 37 stay together.

### Key points

- `hashCode` chooses the bucket, and `equals` finds the key inside it.
- The table length is a power of two, and the index is `(n - 1) & hash`.
- The table doubles when the entries exceed capacity times load factor, 12 at the start.
- Long chains turn into trees, so the worst case is O(log n) for comparable keys.
- Never change a key that is in a map.

### Questions

Question: Explain what happens in `map.get(key)`.
Answer: The map calls hashCode on the key, mixes the bits, and computes a bucket index. It then compares the nodes in this bucket, first by the stored hash and then with equals. It returns the value of the match, or null if there is none.

Question: What happens when two keys have the same hash code?
Answer: Both go into the same bucket, as a chain or, for many nodes, a tree. The map uses equals to tell them apart, so both entries are kept. The lookup needs a few more comparisons.

Question: Why is the capacity of a HashMap always a power of two?
Answer: The index can then be computed with a fast bit operation instead of a division. And when the table doubles, each entry either keeps its index or moves by exactly the old capacity, so moving is cheap.

Question: Why should map keys be immutable?
Answer: The entry is stored in the bucket for the hash code at that time. If the key changes, its hash code changes, and later lookups search in another bucket. The entry cannot be found or removed by key any more.

Question: What does the load factor control?
Answer: How full the table may become before it grows. A higher value saves memory and gives more collisions. A lower value uses more memory for fewer collisions. The default of 0.75 is a good balance and is rarely changed.

## Sorting and sorted collections
To sort objects, Java must know which of two comes first. There are two ways to say it. The class can have a **natural order** by implementing `Comparable`. Or you pass a separate `Comparator` for the order you want now.

```java
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class Main {
    record Player(String name, int points, int age) implements Comparable<Player> {
        @Override
        public int compareTo(Player other) {
            return name.compareTo(other.name);
        }
    }

    public static void main(String[] args) {
        List<Player> team = new ArrayList<>(List.of(
            new Player("Mina", 70, 31),
            new Player("Ben", 90, 25),
            new Player("Asha", 70, 22)));

        Collections.sort(team);
        System.out.println(team.get(0).name());

        team.sort(Comparator.comparingInt(Player::points).reversed()
            .thenComparing(Player::name));
        for (Player player : team) {
            System.out.println(player.points() + " " + player.name());
        }
    }
}
```

Output:
```text
Asha
90 Ben
70 Asha
70 Mina
```

`compareTo` returns a negative number if this object comes first, zero if both are equal in order, and a positive number otherwise. `Player::points` is a **method reference**: it says "take the points of a player". `Comparator.comparingInt` builds a comparator from it, `reversed` turns the order around, and `thenComparing` decides when the first comparison is equal.

| Point | Comparable | Comparator |
|---|---|---|
| Method | `compareTo(other)` | `compare(a, b)` |
| Where | inside the class | outside, any number of them |
| Use | the one obvious order | every other order |

### Traps in comparators

- **Subtraction.** `return a.points - b.points` overflows for large numbers with different signs and then gives the wrong order. Write `Integer.compare(a.points, b.points)`.
- **Null values.** Comparing a `null` name throws. Use `Comparator.nullsLast(Comparator.naturalOrder())` as the second argument of `comparing`.
- **Contradictions.** If a comparator says that a is before b and b is before a, sorting can throw `IllegalArgumentException` with the message that the comparison method violates its contract.

`List.sort` is **stable**: equal items keep their earlier order. It takes O(n log n) and is faster for data that is already partly sorted.

### TreeMap and TreeSet

A `TreeMap` keeps its keys sorted all the time in a balanced tree, a **red-black tree**. Every operation takes O(log n). What you gain are questions about neighbors and ranges.

```java
import java.util.TreeMap;

public class Main {
    public static void main(String[] args) {
        TreeMap<Integer, String> grades = new TreeMap<>();
        grades.put(0, "fail");
        grades.put(50, "pass");
        grades.put(80, "good");
        System.out.println(grades.floorEntry(73).getValue());
        System.out.println(grades.higherKey(50));
        System.out.println(grades.headMap(80));
        System.out.println(grades.firstKey() + " " + grades.descendingMap());
    }
}
```

Output:
```text
pass
80
{0=fail, 50=pass}
0 {80=good, 50=pass, 0=fail}
```

`floorEntry(73)` is the entry with the largest key that is not above 73. This solves "which price was valid on this day" and "which band does this value belong to" without a loop. `ceilingKey` looks upward, `headMap` and `tailMap` give parts.

A tree does not use `equals`. Two keys are the same if the comparison gives 0.

```java
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class Main {
    public static void main(String[] args) {
        List<BigDecimal> values = List.of(
            new BigDecimal("1.0"), new BigDecimal("1.00"));
        Set<BigDecimal> hashed = new HashSet<>(values);
        Set<BigDecimal> sorted = new TreeSet<>(values);
        System.out.println(hashed.size() + " " + sorted.size());
    }
}
```

Output:
```text
2 1
```

The two numbers are not equal for `equals`, but `compareTo` gives 0. So make your order **consistent with equals** when you can. If you sort players in a `TreeSet` only by points, a second player with the same points is silently dropped. Add the name with `thenComparing`.

### Binary search

`Collections.binarySearch(list, key)` finds an item in a sorted list in O(log n). If the item is missing, the result is negative and tells the place where it belongs: `-(place) - 1`. On a list that is not sorted, the result has no meaning, and no error tells you.

### Exercise

Sort file names so that shorter names come first, and names of the same length are in alphabetical order without looking at case. For `b.txt`, `A.txt`, `notes.md`, `a1.txt` the result is `A.txt, b.txt, a1.txt, notes.md`.

### Solution

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<String> files = new ArrayList<>(
            List.of("b.txt", "A.txt", "notes.md", "a1.txt"));
        files.sort(Comparator.comparingInt(String::length)
            .thenComparing(String.CASE_INSENSITIVE_ORDER));
        System.out.println(files);
    }
}
```

Output:
```text
[A.txt, b.txt, a1.txt, notes.md]
```

`String.CASE_INSENSITIVE_ORDER` is a ready comparator of the library. Without it, all capital letters would come before all small letters.

### Key points

- `Comparable` is the one natural order inside the class, and `Comparator` is any order from outside.
- Never compare numbers by subtraction, use `Integer.compare`.
- Build comparators with `comparing`, `thenComparing` and `reversed`.
- `TreeMap` keeps keys sorted and answers range questions in O(log n).
- A tree treats two keys as the same when the comparison returns 0.

### Questions

Question: What is the difference between Comparable and Comparator?
Answer: Comparable is implemented by the class itself and defines its natural order with compareTo. A Comparator is a separate object, so you can have many orders and can also sort classes that you cannot change.

Question: Why is `(a, b) -> a.age() - b.age()` a risky comparator?
Answer: The subtraction can overflow. With a large positive and a large negative number the sign becomes wrong, and so does the order. For ages it may work, but Integer.compare or Comparator.comparingInt is always right.

Question: You add two different employees to a TreeSet sorted by salary, and only one is in it. Why?
Answer: A TreeSet decides equality with the comparator. Both have the same salary, so the comparison gives 0 and the second counts as a duplicate. Add a unique field to the comparator with thenComparing.

Question: What does it mean that a sort is stable, and why does it matter?
Answer: Items that compare as equal keep the order they had before. So you can sort by name first and then by city, and people in each city are still sorted by name. List.sort guarantees this.

## Queues, stacks and choosing a collection
Some work must be done in the order in which it arrives. Other work needs the newest item first, or the most urgent one. A **queue** hands out items one at a time by such a rule.

```java
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.PriorityQueue;
import java.util.Queue;

public class Main {
    record Job(String name, int priority) {}

    public static void main(String[] args) {
        Queue<String> line = new ArrayDeque<>();
        line.offer("first");
        line.offer("second");
        System.out.println(line.poll() + " " + line.peek() + " " + line.size());

        Deque<String> pages = new ArrayDeque<>();
        pages.push("home");
        pages.push("cart");
        System.out.println(pages.pop() + " " + pages.pop() + " " + pages.poll());

        Queue<Job> jobs = new PriorityQueue<>(
            Comparator.comparingInt(Job::priority));
        jobs.add(new Job("report", 5));
        jobs.add(new Job("alarm", 1));
        jobs.add(new Job("mail", 3));
        while (!jobs.isEmpty()) {
            System.out.print(jobs.poll().name() + " ");
        }
        System.out.println();
    }
}
```

Output:
```text
first second 1
cart home null
alarm mail report 
```

- A plain queue gives back the oldest item first (**FIFO**, first in, first out).
- A **stack** gives back the newest first (**LIFO**, last in, first out). Use a `Deque` for it. The old class `Stack` is synchronized and built on `Vector`, and should not be used in new code.
- A `PriorityQueue` gives back the smallest item by its order.

Each action exists in two forms.

| Action | Throws when it cannot | Returns a special value |
|---|---|---|
| Add | `add(e)` | `offer(e)` gives `false` |
| Take | `remove()` | `poll()` gives `null` |
| Look | `element()` | `peek()` gives `null` |

`ArrayDeque` is an array used as a ring, with a start and an end that move. Adding and removing at both ends takes O(1). It does not allow `null`, because `null` means "empty" for `poll`.

### How a PriorityQueue works

Inside is a **binary heap**: an array in which each item is not larger than its two children. The smallest is always at index 0. `offer` and `poll` take O(log n), `peek` takes O(1). The items are not sorted. If you print the queue or loop over it, you see the order of the array. Only repeated `poll` gives the sorted order. For the largest item first, use `Comparator.reverseOrder()`.

A typical task is "the k largest of a very long stream". Keep a heap with k items, and drop the smallest each time it grows larger. That needs memory for k items only and O(n log k) time.

### Choosing a collection

| You need | Take |
|---|---|
| items in order, access by index | `ArrayList` |
| no duplicates | `HashSet` |
| no duplicates, in the order of insertion | `LinkedHashSet` |
| a value by key | `HashMap` |
| keys in sorted order or ranges | `TreeMap` |
| enum keys | `EnumMap`, `EnumSet` |
| a queue or a stack | `ArrayDeque` |
| always the smallest or most urgent | `PriorityQueue` |
| several threads share a map | `ConcurrentHashMap` |
| a fixed list nobody may change | `List.of`, `List.copyOf` |

Ask three questions: Do I need order? Do I search by key or by position? Do several threads use it?

### Time at a glance

| Collection | Add | Find an item | Remove |
|---|---|---|---|
| `ArrayList` | O(1) at the end | O(n), by index O(1) | O(n) |
| `HashSet`, `HashMap` | O(1) | O(1) | O(1) |
| `TreeSet`, `TreeMap` | O(log n) | O(log n) | O(log n) |
| `ArrayDeque` | O(1) at both ends | O(n) | O(1) at both ends |
| `PriorityQueue` | O(log n) | O(n), smallest O(1) | O(log n) for the smallest |

The hash values are averages with good hash codes.

Old classes such as `Vector`, `Hashtable` and `Stack` still exist. They lock on every call, which is slow and does not make a sequence of calls safe. You will meet them in old code only.

> Return an interface such as `List` or `Map` from your methods, and an empty collection instead of `null`. Callers can then loop without a check.

### Exercise

Write `topThree(int[] values)`. It returns the three largest numbers in ascending order, using a `PriorityQueue` that never holds more than four items. For `5, 1, 9, 7, 3, 8` it returns `[7, 8, 9]`.

### Solution

```java
import java.util.ArrayList;
import java.util.List;
import java.util.PriorityQueue;

public class Main {
    static List<Integer> topThree(int[] values) {
        PriorityQueue<Integer> best = new PriorityQueue<>();
        for (int value : values) {
            best.offer(value);
            if (best.size() > 3) {
                best.poll();
            }
        }
        List<Integer> result = new ArrayList<>();
        while (!best.isEmpty()) {
            result.add(best.poll());
        }
        return result;
    }

    public static void main(String[] args) {
        System.out.println(topThree(new int[] {5, 1, 9, 7, 3, 8}));
    }
}
```

Output:
```text
[7, 8, 9]
```

The smallest of the current best is on top, so it is exactly the one to drop. `new ArrayList<>(best)` would give the right numbers but not in sorted order.

### Key points

- Use `ArrayDeque` for queues and stacks, not `LinkedList` or `Stack`.
- `offer`, `poll` and `peek` return a special value instead of throwing.
- A `PriorityQueue` is a heap, so only its first item is in a known place.
- Choose by order, by the way you search, and by the number of threads.
- `Vector`, `Hashtable` and `Stack` are old classes that new code avoids.

### Questions

Question: Why should you use ArrayDeque instead of Stack?
Answer: Stack extends Vector, so every call takes a lock and you can insert in the middle, which a stack should not allow. ArrayDeque is faster and has a clean set of operations for both ends.

Question: You print a PriorityQueue and the items are not sorted. Is it broken?
Answer: No. It is a heap, which only guarantees that the smallest item is first. The rest is in the order of the inner array. Call poll repeatedly to get the items in sorted order.

Question: What is the difference between poll and remove on a queue?
Answer: Both take the first item. On an empty queue poll returns null and remove throws NoSuchElementException. Use poll when an empty queue is normal and remove when it would be a bug.

Question: How do you find the 100 largest values among a billion numbers that do not fit in memory?
Answer: Read them one by one and keep a PriorityQueue with the 100 largest so far. When a new number is larger than the smallest in the heap, replace that one. The memory stays constant, and each number costs at most O(log 100).
