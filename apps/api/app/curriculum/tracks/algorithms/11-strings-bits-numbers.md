---
title: Strings, bits and numbers
level: advanced
---

## Search a text in linear time
You look for a pattern of length m in a text of length n. The simple way tries every start position and compares letter by letter. In normal text this is fast, because most comparisons fail at the first letter. But for the pattern "aaaab" in a text of many a's, each start needs m comparisons, so the worst case is O(n * m). The problem is wasted knowledge: after matching "aaaa", you already know what these letters are, and still you read them again.

### The prefix function

For each position i of a pattern, let `fail[i]` be the length of the longest proper prefix of `pattern[: i + 1]` that is also its suffix. **Proper** means not the whole text. For "ababac":

```text
position   0  1  2  3  4  5
letter     a  b  a  b  a  c
fail       0  0  1  2  3  0
```

At position 4 the part is "ababa". It begins and ends with "aba", so the value is 3. This table tells you where to continue after a mismatch. If "ababa" matched and the next letter does not fit, the last three letters "aba" are also the first three letters of the pattern. So continue with the pattern at position 3, without going back in the text.

This search method is known as **KMP**. The table is built with the same idea: the pattern is compared with itself.

```python
def prefix_function(pattern):
    fail = [0] * len(pattern)
    matched = 0
    for i in range(1, len(pattern)):
        while matched and pattern[i] != pattern[matched]:
            matched = fail[matched - 1]
        if pattern[i] == pattern[matched]:
            matched += 1
        fail[i] = matched
    return fail


def find_all(text, pattern):
    fail = prefix_function(pattern)
    starts, matched = [], 0
    for i, letter in enumerate(text):
        while matched and letter != pattern[matched]:
            matched = fail[matched - 1]
        if letter == pattern[matched]:
            matched += 1
        if matched == len(pattern):
            starts.append(i - len(pattern) + 1)
            matched = fail[matched - 1]
    return starts


print(prefix_function("ababac"))
print(find_all("abababacab", "ababac"), find_all("aaaa", "aa"))
```

Output:
```text
[0, 0, 1, 2, 3, 0]
[2] [0, 1, 2]
```

The invariant of the search: `matched` is the length of the longest prefix of the pattern that ends at the current letter of the text. After a full match, continue with `fail` as well, so that overlapping matches are found.

Why is it linear? `matched` grows by at most one per letter, and every round of the inner loop makes it smaller. It cannot shrink more often than it grew, so all inner rounds together are at most n. The total is O(n + m).

### What else the table tells you

**Repeated pattern.** If a text of length n consists of a shorter piece that is repeated, the shortest piece has the length `n - fail[-1]`, provided that this number divides n. For "abcabcabc", the last value is 6, so the piece has length 3.

**Borders.** All lengths of prefixes that are also suffixes are `fail[-1]`, then the `fail` value of that prefix, and so on.

**Shortest palindrome by adding letters in front.** Find the longest palindrome at the beginning of the text. Build text + "#" + reversed text, and take the last value of its prefix function. The separator must not occur in the text, so that a match cannot run across it.

### The Z function

`z[i]` is the length of the longest part that starts at i and equals the beginning of the text. For "aabxaab" the values from position 1 on are 1, 0, 0, 3, 1, 0. It gives the same power as the prefix function, and many people find it easier to use. To search, compute it for pattern + "#" + text. Every value equal to the length of the pattern is a match.

```python
def z_function(text):
    z = [0] * len(text)
    left = right = 0
    for i in range(1, len(text)):
        if i < right:
            z[i] = min(right - i, z[i - left])
        while i + z[i] < len(text) and text[z[i]] == text[i + z[i]]:
            z[i] += 1
        if i + z[i] > right:
            left, right = i, i + z[i]
    return z


print(z_function("aabxaab"))
joined = "ab" + "#" + "cabdab"
print([i - 3 for i, length in enumerate(z_function(joined)) if length == 2])
```

Output:
```text
[0, 1, 0, 0, 3, 1, 0]
[1, 4]
```

The part from `left` to `right` is the match that reaches furthest to the right so far. Inside it, the text repeats its beginning, so the value of the matching position `i - left` can be copied, but only up to the border `right`. Beyond it, compare letters directly. Each comparison that succeeds beyond the border moves `right` forward, so the total is O(n).

### In practice

| Situation | Choice |
|---|---|
| everyday search in code | `text.find(pattern)` or `pattern in text` |
| guaranteed linear time, or a stream of letters | KMP |
| many questions "how long does the beginning match here" | Z function |
| compare many parts of one text | rolling hash |
| many patterns at once | a trie with failure links, called Aho-Corasick |

KMP reads the text once from left to right and never goes back. So it can search in a stream that you cannot store. Library functions are usually faster on ordinary text, because they can often skip parts of the text.

### The usual mistakes

- Setting `matched` to 0 after a mismatch instead of following `fail`.
- `if` instead of `while` when you follow `fail`. Several steps back can be necessary.
- An empty pattern, which has no `pattern[0]`. Handle it first.

### Exercise

Write `smallest_piece(text)`, the shortest piece whose repetition gives the text, or the text itself. `smallest_piece("xyzxyzxyz")` returns "xyz", and `smallest_piece("abab" + "a")` returns "ababa".

### Solution

```python
def smallest_piece(text):
    fail, matched = [0] * len(text), 0
    for i in range(1, len(text)):
        while matched and text[i] != text[matched]:
            matched = fail[matched - 1]
        matched += text[i] == text[matched]
        fail[i] = matched
    size = len(text) - fail[-1]
    return text[:size] if len(text) % size == 0 else text


for text in ("xyzxyzxyz", "ababa", "zz", "abc"):
    print(text, smallest_piece(text))
```

Output:
```text
xyzxyzxyz xyz
ababa ababa
zz z
abc abc
```

If the beginning of length `fail[-1]` equals the end, the text agrees with itself when you shift it by `size`. When `size` divides the length, the shifts cover the whole text, so it is a repetition. For "ababa" the shift is 2, which does not divide 5.

### Key points

- The prefix function gives, for each position, the longest beginning that is also an ending.
- After a mismatch, KMP continues at that length and never goes back in the text: O(n + m).
- `z[i]` says how far the text from i on equals its own beginning.
- `n - fail[-1]` is the length of the repeated piece if it divides n.

### Questions

Question: Why is the simple text search O(n * m) in the worst case, and what does KMP do differently?
Answer: After a partial match that fails, the simple search moves one position and reads the same letters again. KMP knows from the pattern alone which shorter beginning is still matched. So it never moves back in the text, and the time is O(n + m).

Question: What does the value of the prefix function at position i mean?
Answer: It is the length of the longest proper prefix of the first i + 1 letters that is also a suffix of them. In a search it tells how many letters are still matched after a mismatch at the next position.

Question: How do you prove that the inner while loop of KMP does not make it quadratic?
Answer: The number of matched letters grows by at most one per letter of the text, and each inner round lowers it by at least one. It never goes below zero, so the total number of inner rounds is at most n.

Question: When would you write KMP yourself instead of calling the library?
Answer: When the text arrives as a stream and cannot be stored, when a linear worst case must be guaranteed against hostile input, or when you need the prefix function itself, for example to find a repeated piece. Otherwise the library is simpler and usually faster.

## Rolling hashes and tries
Two tools make many questions about texts cheap. A **rolling hash** turns parts of a text into numbers, so that two parts can be compared in O(1). A **trie** stores many words so that words with a common beginning share their path.

### A hash that rolls

Read the letters as digits of a number in some base, and keep only the remainder modulo a large prime. When a window of length m moves by one letter, take away the first digit, multiply by the base, and add the new digit. That is O(1), whatever the length of the window. The search method built on this is called **Rabin-Karp**.

```python
def find_all(text, pattern, base=257, prime=1_000_000_007):
    m = len(pattern)
    if m > len(text):
        return []
    lead = pow(base, m - 1, prime)
    goal = window = 0
    for a, b in zip(pattern, text):
        goal = (goal * base + ord(a)) % prime
        window = (window * base + ord(b)) % prime
    starts = []
    for i in range(len(text) - m + 1):
        if window == goal and text[i : i + m] == pattern:
            starts.append(i)
        if i + m < len(text):
            window = (window - ord(text[i]) * lead) * base + ord(text[i + m])
            window %= prime
    return starts


print(find_all("abracadabra", "abra"))
```

Output:
```text
[0, 7]
```

Different texts can have the same hash, which is a **collision**. So after an equal hash, compare the letters. With this check the result is always right, and the expected time is O(n + m). Without the check the program is a bit faster, and there is a tiny risk of a wrong answer. If somebody can choose the input to cause collisions, pick the base at random.

In languages with fixed size integers, use 64-bit numbers for the products, or they overflow.

### Hash plus binary search

Find the longest part that occurs at least twice in a text. If a part of length L is repeated, then so is one of length L - 1. So the length can be found by binary search on the answer. For one length, collect the hashes of all windows and look for a repeat.

```python
def longest_repeat(text):
    def repeated(size):
        seen = {}
        for i in range(len(text) - size + 1):
            part = text[i : i + size]
            if part in seen:
                return part
            seen[part] = i
        return None

    low, high, best = 0, len(text) - 1, ""
    while low < high:
        size = (low + high + 1) // 2
        part = repeated(size)
        if part is None:
            high = size - 1
        else:
            low, best = size, part
    return best


print(longest_repeat("banana"), longest_repeat("abcd") == "")
```

Output:
```text
ana True
```

This version uses the parts themselves as keys, which copies and hashes `size` letters each time. With a rolling hash as the key, one check costs O(n), and the total is O(n log n). In an interview, write the simple version and describe this step.

### Tries

A **trie** is a tree in which each edge is a letter, and each node stands for the beginning of some words. A mark says where a word ends. Finding a word of length L costs O(L), no matter how many words are stored. A set can do that too. The strength of a trie is the **beginning**: "is there a word that starts with these letters" and "list all of them".

```python
class Trie:
    def __init__(self, words=()):
        self.root = {}
        for word in words:
            self.add(word)

    def add(self, word):
        node = self.root
        for letter in word:
            node = node.setdefault(letter, {})
        node["$"] = word

    def starting_with(self, prefix):
        node = self.root
        for letter in prefix:
            if letter not in node:
                return []
            node = node[letter]
        found, stack = [], [node]
        while stack:
            node = stack.pop()
            for key, value in node.items():
                if key == "$":
                    found.append(value)
                else:
                    stack.append(value)
        return sorted(found)


words = Trie(["car", "card", "care", "cat", "dog"])
print(words.starting_with("car"), words.starting_with("x"))
```

Output:
```text
['car', 'card', 'care'] []
```

Nested dictionaries are the shortest form in Python. The key "$" marks the end of a word and stores it. It must be a sign that cannot occur in a word. The memory can be large, up to one node per letter of all words.

If the words are sorted in a list, two binary searches also find all words with a given beginning. That is often the better answer when the words never change.

### A trie that cuts a search

A grid of letters and a list of 10,000 words: which words appear as paths? Running the single word search for each word repeats the same paths thousands of times. Put all words into a trie, and walk through the grid once. At each step, follow the letter in the trie. If the current node has no such child, no word begins like this, and the branch ends at once. So all words are searched together, and the trie does the pruning.

### Many patterns in one text

For many patterns and one long text, add failure links to the trie, which play the role of `fail` in KMP. This is the **Aho-Corasick** method. Its time is linear in the text, the total length of the patterns and the number of matches.

### Exercise

A list holds short roots, such as "cat" and "bat". In a sentence, replace each word by the shortest root that begins it, if there is one. `shorten(["cat", "bat", "ca"], "the cattle was battered")` returns "the ca was bat".

### Solution

```python
def shorten(roots, sentence):
    trie = {}
    for root in roots:
        node = trie
        for letter in root:
            node = node.setdefault(letter, {})
        node["$"] = root

    def replace(word):
        node = trie
        for letter in word:
            if "$" in node:
                return node["$"]
            if letter not in node:
                return word
            node = node[letter]
        return node.get("$", word)

    return " ".join(replace(word) for word in sentence.split())


print(shorten(["cat", "bat", "ca"], "the cattle was battered"))
```

Output:
```text
the ca was bat
```

The walk stops at the first end mark, which belongs to the shortest root. It also stops as soon as no root continues with the next letter. So the cost per word is at most the length of the longest root plus one.

### Key points

- A rolling hash updates the hash of a window in O(1) when it moves.
- Equal hashes can be a collision, so compare the letters or accept a small risk.
- A monotonic length plus hashes gives the longest repeated part in O(n log n).
- A trie finds all words with a given beginning in O(length of the beginning + output).
- Use a trie to search many words in a grid at once.

### Questions

Question: What is a collision in Rabin-Karp, and how do you handle it?
Answer: Two different texts have the same hash value, because many texts map to a limited range of numbers. After equal hashes, compare the actual letters. A large prime keeps collisions rare, and a random base stops an attacker from preparing bad input.

Question: When is a trie better than a hash set of words?
Answer: When you ask about beginnings: autocomplete, the longest stored beginning of a text, or cutting a search early. For exact words only, a set is simpler and uses less memory.

Question: How do you find the longest substring that appears twice?
Answer: Search the length by binary search, because if a length works, every shorter length works too. For each length, move a window with a rolling hash over the text and look for a hash that was seen before, with a check of the letters. The total is O(n log n) expected time.

Question: How would you build autocomplete for 100,000 product names that change once a day?
Answer: Sort the names once a day and use two binary searches to find the range with the typed beginning. That is simple and compact. A trie with the best suggestions stored in each node answers even faster and fits when the ranking matters. Mention normalizing upper and lower case.

## Bit manipulation
A computer stores a whole number as bits. Operations on bits are fast, and one number can hold a set of small flags. Some interview problems have a surprisingly short solution with bits.

| Operation | Python | Result bit is 1 when |
|---|---|---|
| and | `a & b` | both bits are 1 |
| or | `a \| b` | at least one bit is 1 |
| exclusive or, XOR | `a ^ b` | the bits differ |
| not | `~a` | the bit was 0; equals `-a - 1` |
| shift left | `a << k` | multiplies by 2^k |
| shift right | `a >> k` | divides by 2^k and rounds down |

### Small building blocks

```python
x = 0b10110100
print(x >> 2 & 1, x >> 3 & 1)
print(bin(x | 1 << 3), bin(x & ~(1 << 2)), bin(x ^ 1 << 7))
print(bin(x & -x), bin(x & (x - 1)), x.bit_count(), x.bit_length())
```

Output:
```text
1 0
0b10111100 0b10110000 0b110100
0b100 0b10110000 4 8
```

The first line reads bits 2 and 3, counted from the right, starting with 0. The second line sets bit 3, clears bit 2 and flips bit 7. The third line has two tricks to remember:

- `x & -x` keeps only the lowest 1 bit.
- `x & (x - 1)` removes the lowest 1 bit. Subtracting 1 turns this bit into 0 and all zeros below it into 1, and the `&` clears them.

The second trick tests for a power of two: `x > 0 and x & (x - 1) == 0`, because such a number has a single 1 bit. It also counts the 1 bits in as many steps as there are ones.

> Shifts bind stronger than `&`, `^` and `|`. In Python all of these bind stronger than `==`, but in C, Java and JavaScript `==` binds stronger than `&`. Use parentheses when in doubt.

### XOR makes pairs disappear

XOR has three useful rules: `a ^ a` is 0, `a ^ 0` is a, and the order does not matter. So in a list where every number occurs twice except one, the XOR of all numbers is the single one. It needs O(1) memory.

What if two numbers occur once? The XOR of all numbers is `a ^ b`, which is not 0. Take any bit that is 1 in it. In this bit a and b differ. So divide all numbers into two groups by this bit. Each pair stays together, and a and b are in different groups.

```python
def two_singles(numbers):
    both = 0
    for number in numbers:
        both ^= number
    bit = both & -both
    a = 0
    for number in numbers:
        if number & bit:
            a ^= number
    return sorted((a, a ^ both))


print(two_singles([4, 1, 7, 4, 9, 1]))
```

Output:
```text
[7, 9]
```

The same rule finds a missing number: XOR all positions 0 to n with all values. When every other number occurs **three** times, XOR does not help. Count for each bit how many numbers have it, and take the count modulo 3.

### Count bits for all numbers

How many 1 bits have the numbers 0 to n? The number `i >> 1` is i without its last bit, and it is smaller, so its answer is known: `bits[i] = bits[i >> 1] + (i & 1)`. This is DP with one step per number.

### The largest XOR of two numbers

For 100,000 numbers, all pairs are too many. Build the answer from the highest bit down. Assume that the next bit can be 1, and check whether two numbers exist whose beginnings give this result. The check uses the rule that `a ^ b = c` means `a ^ c = b`.

```python
def largest_xor(numbers):
    best = 0
    for shift in range(max(numbers).bit_length() - 1, -1, -1):
        heads = {number >> shift for number in numbers}
        wanted = best << 1 | 1
        if any(head ^ wanted in heads for head in heads):
            best = wanted
        else:
            best <<= 1
    return best


print(largest_xor([3, 10, 5, 25, 2, 8]))
```

Output:
```text
28
```

A higher bit is worth more than all lower bits together, so taking it whenever possible is a safe greedy choice. The cost is O(n * number of bits). A trie of bits gives the same result.

### Negative numbers and fixed sizes

Most languages store whole numbers in 32 or 64 bits and use **two's complement** for negative values: -1 is all ones. Python numbers have no fixed size, and a negative number behaves as if it had endless ones on the left. So `-8 >> 1` is -4, and `x >>= 1` never reaches 0 for a negative x. To imitate 32 bits, cut with a mask: `x & 0xFFFFFFFF`. Then a result of 2^31 or more stands for a negative number, and you subtract 2^32 from it.

```python
def add_without_plus(a, b, mask=0xFFFFFFFF):
    a, b = a & mask, b & mask
    while b:
        a, b = a ^ b, (a & b) << 1 & mask
    return a if a < 1 << 31 else a - (1 << 32)


print(add_without_plus(13, 29), add_without_plus(-7, 3))
```

Output:
```text
42 -4
```

XOR adds without carrying, and `(a & b) << 1` is the carry. Repeat until no carry is left. Without the mask, the loop never ends for some negative numbers in Python.

### Exercise

Write `common_bits(low, high)`, the result of `&` over all numbers from low to high, without going through all of them. `common_bits(5, 7)` returns 4, and `common_bits(12, 15)` returns 12.

### Solution

```python
def common_bits(low, high):
    while high > low:
        high &= high - 1
    return high


print(common_bits(5, 7), common_bits(12, 15), common_bits(1, 2**40))
```

Output:
```text
4 12 0
```

If high is larger than low, then high - 1 is in the range too, and `high & (high - 1)` has lost the lowest 1 bit of high. A bit that is 0 in one number of the range is 0 in the result, so removing it is right. Repeat until high is not larger than low. What remains is the common beginning of both numbers in binary, followed by zeros. At most one step per bit is needed.

### Key points

- `x & (x - 1)` removes the lowest 1 bit, and `x & -x` isolates it.
- XOR cancels pairs, which finds a single or missing number with O(1) memory.
- Build a largest XOR greedily from the highest bit.
- Python integers have no fixed size, so mask with 0xFFFFFFFF to imitate 32 bits.
- Use parentheses, because the precedence of bit operators differs between languages.

### Questions

Question: How do you find the only number that has no partner, without extra memory?
Answer: XOR all numbers. Equal numbers cancel to 0, and the order does not matter, so the single number remains. This takes O(n) time and O(1) memory.

Question: What does `x & (x - 1)` do, and what is it used for?
Answer: It clears the lowest 1 bit of x. It tests whether a positive number is a power of two, because then the result is 0. Repeating it until 0 counts the 1 bits with one step per bit.

Question: How does the solution for one single number change if two numbers have no partner?
Answer: The XOR of all is the XOR of the two singles. Pick one bit that is set in it. The two numbers differ in this bit, so split all numbers by it and XOR each group separately. Each group gives one of the two.

Question: Why can a loop with `while x: x >>= 1` run forever?
Answer: For a negative number the right shift keeps the sign, so the value goes to -1 and stays there. This is true in Python and for signed shifts in many other languages. Mask the number to a fixed size first or use an unsigned shift.

## Number theory and counting
Many tasks need a small set of facts about whole numbers: divisors, primes, remainders and the number of ways to choose. This lesson collects the tools that come up again and again.

### Greatest common divisor

The **greatest common divisor**, gcd, of a and b does not change if you replace a by `a % b`. Repeat until b is 0. This is **Euclid's algorithm**. The numbers shrink fast, so it needs O(log min(a, b)) steps. The least common multiple is `a // gcd(a, b) * b`. Python has `math.gcd` and `math.lcm`.

A typical use is a fraction as a key: divide both parts by their gcd, so that 2/4 and 3/6 become equal.

The **extended** version also finds x and y with `a * x + b * y = gcd(a, b)`. This tells you which amounts can be measured with jugs or paid with two coin types if change is allowed: exactly the multiples of the gcd.

### Primes

To test one number n, try divisors up to the square root of n. If n = a * b, one of the two is at most the root. That is O(sqrt(n)). To find all primes up to n, use the **sieve of Eratosthenes**: start with all numbers as candidates, and for each prime p, cross out its multiples.

```python
def primes_up_to(n):
    is_prime = [False, False] + [True] * (n - 1)
    for p in range(2, int(n**0.5) + 1):
        if is_prime[p]:
            for multiple in range(p * p, n + 1, p):
                is_prime[multiple] = False
    return [number for number, prime in enumerate(is_prime) if prime]


def factors(n):
    found, p = [], 2
    while p * p <= n:
        while n % p == 0:
            found.append(p)
            n //= p
        p += 1
    return found + ([n] if n > 1 else [])


print(primes_up_to(40))
print(factors(360), factors(97), factors(2 * 10007))
```

Output:
```text
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]
[2, 2, 2, 3, 3, 5] [97] [2, 10007]
```

Begin at p * p, because smaller multiples have a smaller prime factor and are already crossed out. The sieve costs O(n log log n), which is nearly linear. In `factors`, every number that divides n here is prime, since all smaller factors were removed before. A rest above 1 is a prime itself.

To count or list all **divisors** of n, also go up to the root and take both i and n // i. Mind squares, where the two are equal.

### Remainders

Results are often asked "modulo 1,000,000,007", so that numbers stay small. You may take the remainder after every addition, subtraction and multiplication. In Python the result of `%` is never negative for a positive modulus. In C, Java and JavaScript, `-1 % 5` is -1, so add the modulus.

Division is different. You cannot divide remainders. For a prime p, dividing by a means multiplying by its **inverse**, a number that gives 1 when multiplied by a. By Fermat's little theorem it is `a^(p - 2) mod p`, if p does not divide a. The power is computed by repeated squaring, as in the first chapter. In Python `pow(a, -1, p)` gives the inverse directly.

### Count choices

The number of ways to choose k of n items is the binomial coefficient C(n, k) = n! / (k! * (n - k)!). For many questions with a prime modulus, prepare factorials and inverse factorials once, and each answer costs O(1).

```python
MOD = 1_000_000_007


def prepare(limit):
    fact = [1] * (limit + 1)
    for i in range(1, limit + 1):
        fact[i] = fact[i - 1] * i % MOD
    inverse = [1] * (limit + 1)
    inverse[limit] = pow(fact[limit], MOD - 2, MOD)
    for i in range(limit, 0, -1):
        inverse[i - 1] = inverse[i] * i % MOD
    return fact, inverse


fact, inverse = prepare(1000)


def choose(n, k):
    if not 0 <= k <= n:
        return 0
    return fact[n] * inverse[k] % MOD * inverse[n - k] % MOD


print(choose(5, 2), choose(52, 5), choose(1000, 500), choose(3, 4))
```

Output:
```text
10 2598960 159835829 0
```

Learn to see these models:

| Question | Count |
|---|---|
| orders of n different items | n! |
| orders of a word with repeated letters | n! divided by the factorial of each letter count |
| paths in a grid with r down and c right steps | C(r + c, r) |
| k equal coins to n children, zero allowed | C(k + n - 1, n - 1) |
| valid texts with n pairs of brackets | C(2n, n) / (n + 1), the Catalan number |
| at least one | all minus none |

**Inclusion and exclusion** corrects double counting: the numbers up to 100 that are divisible by 2 or 3 are 50 + 33 - 16 = 67, because the multiples of 6 were counted twice.

The **pigeonhole principle** says that if n + 1 items are in n boxes, some box has two. It proves that a repeat must exist, such as two equal remainders among n + 1 prefix sums modulo n.

### Fast steps for linear recurrences

If each value is a fixed combination of a few earlier ones, as with Fibonacci numbers, one step is a multiplication by a small matrix. The power of this matrix by repeated squaring gives the n-th value in O(log n) multiplications. This is how you handle n = 10^18.

```python
def fibonacci(n, mod=1_000_000_007):
    def times(p, q):
        return [
            [sum(p[i][k] * q[k][j] for k in (0, 1)) % mod for j in (0, 1)]
            for i in (0, 1)
        ]

    result, step = [[1, 0], [0, 1]], [[1, 1], [1, 0]]
    while n:
        if n & 1:
            result = times(result, step)
        step = times(step, step)
        n >>= 1
    return result[0][1]


print([fibonacci(n) for n in range(10)], fibonacci(10**18))
```

Output:
```text
[0, 1, 1, 2, 3, 5, 8, 13, 21, 34] 209783453
```

### The usual mistakes

- 1 treated as a prime.
- `sqrt` as a floating point number for large n. Use `math.isqrt` or the test `p * p <= n`.
- Dividing remainders instead of multiplying by the inverse.
- Overflow of `a * b` before the remainder, in languages with fixed size integers.

### Exercise

How many zeros are at the end of n! ? Write `end_zeros(n)` without computing the factorial. `end_zeros(25)` returns 6.

### Solution

```python
def end_zeros(n):
    zeros = 0
    while n:
        n //= 5
        zeros += n
    return zeros


print(end_zeros(4), end_zeros(25), end_zeros(1000))
```

Output:
```text
0 6 249
```

A zero at the end needs a factor 10 = 2 * 5. There are always more factors 2 than 5, so count the fives. Every 5th number gives one, every 25th gives one more, every 125th another one. The time is O(log n).

### Key points

- Euclid's gcd needs O(log n) steps, and lcm follows from it.
- One prime test costs O(sqrt(n)), and a sieve finds all primes up to n in nearly linear time.
- Modulo a prime, divide by multiplying with `a^(p - 2)`.
- Prepare factorials and inverse factorials for many binomial coefficients.
- Matrix powers give the n-th value of a linear recurrence in O(log n).

### Questions

Question: Why is it enough to test divisors up to the square root of n?
Answer: If n = a * b, both factors cannot be larger than the root, because their product would then be larger than n. So if a divisor other than 1 and n exists, one of the pair is at most the root.

Question: How do you compute a binomial coefficient modulo a large prime?
Answer: Multiply the factorial of n with the modular inverses of the factorials of k and n - k. The inverse of a is a to the power p - 2, by Fermat's little theorem. If many values are needed, prepare the factorials and their inverses once.

Question: What is the time complexity of the sieve, and why does crossing out start at p squared?
Answer: It is O(n log log n), since each prime p causes about n/p steps, and the sum of 1/p over primes grows very slowly. Multiples below p squared have a smaller prime factor, so they were crossed out earlier.

Question: You must compute the 10^18-th Fibonacci number modulo a prime. How?
Answer: Write one step as a multiplication by a 2 by 2 matrix and raise this matrix to the power n by repeated squaring. That takes about 60 squarings of small matrices, with the remainder taken after each step.
