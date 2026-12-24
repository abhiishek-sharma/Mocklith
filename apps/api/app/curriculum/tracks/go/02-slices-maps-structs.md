---
title: Slices, maps, structs and pointers
level: basic
---

## Arrays and slices
An **array** in Go has a fixed length, and the length is part of its type: `[3]int` and `[4]int` are different types. That is rarely what you want for a list of orders. The type you use every day is the **slice**, written `[]int`, which can grow.

```go
package main

import "fmt"

func main() {
	fixed := [3]int{1, 2, 3}
	copied := fixed // an array is copied as a whole
	copied[0] = 99
	fmt.Println(fixed, copied)

	names := []string{"Mina", "Omar"}
	names = append(names, "Lena")
	fmt.Println(names, len(names), names[1])
}
```

Output:
```text
[1 2 3] [99 2 3]
[Mina Omar Lena] 3 Omar
```

`append` adds items at the end and returns the slice to use from now on. Always write the result back: `names = append(names, ...)`. The next lesson shows why.

### Create a slice

```go
package main

import "fmt"

func main() {
	var empty []int               // nil, length 0
	ready := make([]int, 3)       // three zeros
	planned := make([]int, 0, 10) // empty, with room for ten

	fmt.Println(empty == nil, len(empty), ready, len(planned), cap(planned))
	empty = append(empty, 5)
	fmt.Println(empty)
}
```

Output:
```text
true 0 [0 0 0] 0 10
[5]
```

A slice has a **length**, the number of items, and a **capacity**, the room it has before it must move. `make([]int, 0, 10)` is worth writing when you know how many items will come, because the slice then never has to move.

A common mistake is `make([]int, 3)` followed by `append`. The new item lands behind three zeros.

A `nil` slice is a normal empty slice. You can ask its length, loop over it and append to it. So a function that found nothing may simply return `nil`, and callers check `len(items) == 0`, not `items == nil`.

### Cut out a part

`items[low:high]` gives the items from `low` up to but not including `high`. Either side can be left out.

| Expression | Meaning for `items := []int{10, 20, 30, 40}` |
|---|---|
| `items[1:3]` | `[20 30]` |
| `items[:2]` | `[10 20]` |
| `items[2:]` | `[30 40]` |
| `items[len(items)-1]` | the last item, `40` |
| `items[5]` | stops the program: index out of range |

There are no negative indexes. An index outside the length causes a **panic**, which ends the program unless it is handled.

### The slices package

Common work has ready-made functions in the package `slices`:

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	scores := []int{30, 4, 100, 4}
	fmt.Println(slices.Contains(scores, 100), slices.Index(scores, 4))
	fmt.Println(slices.Max(scores))

	slices.Sort(scores)
	fmt.Println(scores)
	scores = slices.Compact(scores)
	fmt.Println(scores)

	words := []string{"rice", "tea", "milk"}
	slices.SortFunc(words, func(a, b string) int { return len(a) - len(b) })
	fmt.Println(words[0])
}
```

Output:
```text
true 1
100
[4 4 30 100]
[4 30 100]
tea
```

`Sort` changes the slice in place. `Compact` removes repeated neighbors, so sort first, and keep its result, because the slice becomes shorter. `SortFunc` takes a function that returns a negative number, zero or a positive number, depending on which item comes first. For equal items the order is not fixed, unless you use `SortStableFunc`.

### Remove and insert

`slices.Delete(items, i, j)` removes the items from `i` up to `j`, and `slices.Insert(items, i, value)` adds before `i`. Both must move everything behind that place, so they are slow in the middle of long lists. If the order does not matter, put the last item in the gap and shorten the slice.

### Two dimensions

A table is a slice of slices. Each row is created on its own:

```go
package main

import "fmt"

func main() {
	board := make([][]int, 2)
	for row := range board {
		board[row] = make([]int, 3)
	}
	board[1][2] = 7
	fmt.Println(board)
}
```

Output:
```text
[[0 0 0] [0 0 7]]
```

### Exercise

Write `evens(numbers []int) []int`, which returns the even numbers in a new slice and leaves the input unchanged. For `[1 2 3 4]` the result is `[2 4]`.

### Solution

```go
package main

import "fmt"

func evens(numbers []int) []int {
	var result []int
	for _, number := range numbers {
		if number%2 == 0 {
			result = append(result, number)
		}
	}
	return result
}

func main() {
	fmt.Println(evens([]int{1, 2, 3, 4}), len(evens(nil)))
}
```

Output:
```text
[2 4] 0
```

`var result []int` is enough as a start, since `append` works on a nil slice. The function also accepts `nil`, because a loop over a nil slice runs zero times.

### Key points

- An array has a fixed length and is copied when assigned, and a slice can grow.
- Keep the result of `append`, and give `make` a capacity when you know the size.
- A nil slice works like an empty one, so check `len`, not `nil`.
- The `slices` package has search, sort, insert and delete.

### Questions

Question: What is the difference between an array and a slice?
Answer: An array has a fixed length that is part of its type, and assigning it copies all items. A slice is a small description of a part of an array, with a length and a capacity. It can grow with append, and copying it does not copy the items.

Question: What does `make([]int, 5)` give you, and how does it differ from `make([]int, 0, 5)`?
Answer: The first has length 5 and holds five zeros, so an append adds a sixth item. The second is empty and has room for five, so appends fill it from the start without moving.

Question: Should a function return nil or an empty slice when there are no results?
Answer: For Go callers both behave the same, and nil is fine. The difference shows up in JSON, where a nil slice becomes null and an empty one becomes []. Return an empty slice if the output needs [].

## How slices share memory
This is the most important detail about slices, and it is behind many bugs and interview questions. A slice does not contain its items. It is a small value with three parts: a **pointer** to the first item in an array, a **length** and a **capacity**.

```text
b := a[:2]

a: [ptr | len 4 | cap 4] ----+
                             v
                           [ 1 | 2 | 3 | 4 ]
                             ^
b: [ptr | len 2 | cap 4] ----+
```

Copying a slice, passing it to a function or cutting a part copies only those three values. All of them point at the same array.

```go
package main

import "fmt"

func main() {
	a := []int{1, 2, 3, 4}
	b := a[:2]
	b[0] = 100
	fmt.Println(a, len(b), cap(b))

	b = append(b, 99)
	fmt.Println(a)
}
```

Output:
```text
[100 2 3 4] 2 4
[100 2 99 4]
```

The first change is easy to understand: both see the same memory. The second one surprises people. `b` had length 2 but room for 4, so `append` wrote into the next free place **of b**, and that place is `a[2]`.

### What append really does

1. If the capacity is large enough, it writes into the existing array and returns a slice with a larger length.
2. If not, it creates a larger array, copies the items, adds the new one, and returns a slice that points at the **new** array.

After the second case, the old and the new slice no longer share anything:

```go
package main

import "fmt"

func main() {
	a := []int{1, 2}
	b := append(a, 3) // no room, so b gets a new array
	b[0] = 100
	fmt.Println(a, b)
}
```

Output:
```text
[1 2] [100 2 3]
```

So whether two slices share memory after an `append` depends on the capacity. Do not write code that relies on either case. This is also why you must keep the result of `append`: the old variable may still point at the old array, and it still has the old length.

When a slice grows, the new capacity is about double for small slices and grows more slowly for large ones. So adding n items one by one costs only a few moves in total, on average a constant amount for each item.

### Slices and functions

A function receives a copy of the three values. It can change the items, and the caller sees that. It cannot change the caller's length.

```go
package main

import "fmt"

func double(values []int) {
	for i := range values {
		values[i] *= 2
	}
}

func addBadly(values []int) {
	values = append(values, 5) // the caller never sees this
}

func add(values []int) []int {
	return append(values, 5)
}

func main() {
	numbers := []int{1, 2}
	double(numbers)
	addBadly(numbers)
	fmt.Println(numbers)
	numbers = add(numbers)
	fmt.Println(numbers)
}
```

Output:
```text
[2 4]
[2 4 5]
```

A function that may add items returns the new slice, just as `append` does.

### Cut the connection

There are three tools to keep two slices apart.

- `slices.Clone(s)` copies the items to a new slice.
- `copy(destination, source)` copies items into a slice that already exists. It copies as many as fit in the shorter of the two.
- `s[low:high:max]`, the **full slice expression**, also limits the capacity. The next `append` then has no room and must create a new array.

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	a := []int{1, 2, 3, 4}
	limited := a[:2:2]
	limited = append(limited, 7)
	fmt.Println(a, limited)

	saved := slices.Clone(a)
	a[0] = 50
	fmt.Println(saved[0])
}
```

Output:
```text
[1 2 3 4] [1 2 7]
1
```

If you store a slice that somebody passed to you, or return one that your type keeps inside, clone it. Otherwise the other side can change your data.

### Small slice, large memory

A slice keeps its whole array in memory, even when it shows only a few items. If you read a file of 100 MB and keep `data[:20]`, all 100 MB stay in use. Clone the part that you need, and the rest can be freed. Strings that you cut from a long text have the same effect, and `strings.Clone` helps there.

### Exercise

What does this print, and why? Then make `first` and `second` independent of each other.

```go
package main

import "fmt"

func main() {
	base := make([]int, 0, 4)
	base = append(base, 1)
	first := append(base, 2)
	second := append(base, 3)
	fmt.Println(first, second)
}
```

### Solution

It prints `[1 3] [1 3]`. `base` has length 1 and capacity 4. Both appends write to index 1 of the same array, and the second one overwrites the first.

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	base := make([]int, 0, 4)
	base = append(base, 1)
	first := append(slices.Clone(base), 2)
	second := append(slices.Clone(base), 3)
	fmt.Println(first, second)
}
```

Output:
```text
[1 2] [1 3]
```

`base[:len(base):len(base)]` in place of the clone would work as well.

### Key points

- A slice is a pointer, a length and a capacity, and copying it does not copy the items.
- `append` writes in place when there is room and moves to a new array when there is none.
- A function can change items of a slice, but it must return the slice to change its length.
- Use `slices.Clone` or `s[a:b:b]` to stop two slices from sharing.

### Questions

Question: You append to a slice cut from a larger slice, and an item in the larger one changes. Why?
Answer: Both slices use the same array. The smaller slice still had spare capacity, so append wrote into the next place of that array, which is an item of the larger slice. Limit the capacity or clone the slice first.

Question: Why must you write `s = append(s, x)`?
Answer: append returns a new slice value with a larger length, and perhaps a pointer to a new array. The old variable still has the old length and maybe the old array, so without the assignment the new item is lost.

Question: What is the cost of appending n items one at a time?
Answer: In total it is proportional to n. Most appends only write one item. When the array is full, everything is copied to a larger one, but the size grows by a factor, so such copies are rare. The average per item is constant.

Question: How can a small slice waste a lot of memory?
Answer: The slice points into its array, and the garbage collector keeps the whole array while any slice uses it. If you keep a few bytes of a large buffer, clone them, so the buffer can be freed.

## Maps and sets
A **map** stores values under keys and finds them fast, without going through all entries. `map[string]int` has text as keys and numbers as values.

```go
package main

import "fmt"

func main() {
	stock := map[string]int{"pen": 0, "bag": 4}
	stock["lamp"] = 2
	delete(stock, "bag")

	count, ok := stock["pen"]
	fmt.Println(count, ok)
	count, ok = stock["desk"]
	fmt.Println(count, ok)
	fmt.Println(len(stock), stock)
}
```

Output:
```text
0 true
0 false
2 map[lamp:2 pen:0]
```

Reading a key that does not exist is no error. You get the zero value of the value type. So a plain read cannot tell "there are zero pens" from "nobody knows what a desk is". The second result, by habit called `ok`, says whether the key was there. This **comma ok** form appears again with type assertions and channels.

Deleting a missing key does nothing. `clear(stock)` removes all entries.

### A nil map cannot be written

```go
package main

import "fmt"

func main() {
	var ages map[string]int
	fmt.Println(ages["Mina"], len(ages))

	defer func() { fmt.Println("stopped:", recover()) }()
	ages["Mina"] = 31
}
```

Output:
```text
0 0
stopped: assignment to entry in nil map
```

`var ages map[string]int` declares a map but does not create one. Reading works, and writing panics. Create it with `make(map[string]int)` or `map[string]int{}`. This happens most often with a map inside a struct that nobody set up. The `defer` line catches the panic only so that this example can show the message.

### Order

The order in which `range` visits a map is not fixed. It can differ from one loop to the next, on purpose, so that nobody relies on it. When the order matters, sort the keys:

```go
package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	words := []string{"tea", "milk", "tea", "ink", "tea"}
	counts := map[string]int{}
	for _, word := range words {
		counts[word]++
	}
	for _, word := range slices.Sorted(maps.Keys(counts)) {
		fmt.Println(word, counts[word])
	}
}
```

Output:
```text
ink 1
milk 1
tea 3
```

`counts[word]++` works for a new word, because the missing count reads as 0. `maps.Keys` gives the keys one after another, and `slices.Sorted` collects and sorts them. (`fmt.Println` of a whole map also sorts the keys, which is handy for tests.)

### What can be a key

A key must be comparable with `==`: numbers, strings, booleans, pointers, arrays, and structs made of these. Slices, maps and functions cannot be keys. A struct as key is often the best answer to "I need two keys":

```go
package main

import "fmt"

type Seat struct {
	Row    int
	Number int
}

func main() {
	taken := map[Seat]string{{1, 4}: "Mina"}
	taken[Seat{2, 1}] = "Omar"
	fmt.Println(taken[Seat{1, 4}], taken[Seat{9, 9}] == "")

	seen := map[string]struct{}{}
	seen["a"] = struct{}{}
	_, found := seen["a"]
	fmt.Println(found)
}
```

Output:
```text
Mina true
true
```

The second half shows a **set**. Go has no set type, so you use a map with values that carry nothing. `struct{}` takes no memory. `map[string]bool` is just as common and nicer to read: `if seen[word]` works directly, because a missing key gives `false`.

### Maps are shared

Assigning a map or passing it to a function does not copy the entries. Both names refer to the same map, so a function can add entries and the caller sees them. `maps.Clone` copies the top level.

Two limits come up in real code:

- You cannot change a field of a struct inside a map: `users["a"].Age = 5` does not compile, because the value has no fixed address. Read the struct, change it, and store it again, or keep pointers as values.
- A map is not safe when several goroutines use it and at least one writes. The runtime often notices and stops the program with "concurrent map writes". Protect it with a mutex, as shown in the chapter on concurrency.

Reading, writing and deleting take constant time on average. While you range over a map, you may delete entries safely. An entry that is added during the loop may or may not be visited.

### Exercise

Write `groupByFirst(words []string) map[string][]string`, which groups words by their first letter. `tea`, `ink`, `toast` gives `t` with `[tea toast]` and `i` with `[ink]`. Empty words are skipped.

### Solution

```go
package main

import "fmt"

func groupByFirst(words []string) map[string][]string {
	groups := map[string][]string{}
	for _, word := range words {
		if word == "" {
			continue
		}
		key := word[:1]
		groups[key] = append(groups[key], word)
	}
	return groups
}

func main() {
	fmt.Println(groupByFirst([]string{"tea", "ink", "", "toast"}))
}
```

Output:
```text
map[i:[ink] t:[tea toast]]
```

`append(groups[key], word)` needs no special case for a new letter, since the missing entry is a nil slice. `word[:1]` is one byte, which is right for plain English letters only.

### Key points

- A missing key reads as the zero value, and `value, ok := m[key]` tells the difference.
- A nil map can be read but not written, so create it with `make` or a literal.
- The order of `range` over a map is not fixed, so sort the keys when it matters.
- A struct can be a key, and a map with `struct{}` or `bool` values is a set.

### Questions

Question: How do you tell the difference between a key that is missing and a key whose value is zero?
Answer: Use the two result form, value, ok := m[key]. The value is zero in both cases, but ok is true only when the key is in the map.

Question: What happens when you write to a map declared with `var m map[string]int`?
Answer: The program panics with "assignment to entry in nil map". The declaration gives a nil map, which can be read but has no storage. Create it with make or a map literal first.

Question: Why does `users["a"].Age = 5` not compile when the map holds structs?
Answer: Values in a map have no stable address, because the map may move them when it grows. Copy the struct out, change it and store it again, or let the map hold pointers.

Question: Your test compares printed output from a loop over a map and fails now and then. Why?
Answer: The order of a loop over a map is random on purpose. Collect the keys, sort them and loop over the sorted list, or compare the maps themselves with maps.Equal.

## Structs and pointers
A **struct** groups fields under one name. It is Go's way to describe a thing from your problem: an order, a user, a set of options.

```go
package main

import "fmt"

type Address struct {
	Street string
	City   string
}

type Customer struct {
	Name    string
	Points  int
	Address Address
}

func main() {
	mina := Customer{Name: "Mina", Address: Address{City: "Oslo"}}
	mina.Points += 10
	copied := mina
	copied.Name = "Omar"
	fmt.Println(mina.Name, mina.Points, copied.Address.City)
	fmt.Printf("%+v\n", copied)
}
```

Output:
```text
Mina 10 Oslo
{Name:Omar Points:10 Address:{Street: City:Oslo}}
```

Write the field names in a literal. `Customer{"Mina", 10, address}` also works, but it breaks when somebody adds a field. Fields you leave out get their zero value.

Assigning a struct copies all its fields, including structs inside it. Two structs of the same type can be compared with `==` if all their fields can be compared.

### Pointers

A **pointer** holds the address of a value. `&x` gives the address of `x`, and `*p` is the value at the address in `p`. The type of a pointer to a `Customer` is `*Customer`.

```go
package main

import "fmt"

type Customer struct {
	Name   string
	Points int
}

func rewardCopy(c Customer) { c.Points += 5 }

func reward(c *Customer) { c.Points += 5 }

func main() {
	mina := Customer{Name: "Mina"}
	rewardCopy(mina)
	fmt.Println(mina.Points)
	reward(&mina)
	fmt.Println(mina.Points)

	same := &mina
	same.Name = "Mina L"
	fmt.Println(mina.Name, *same == mina)
}
```

Output:
```text
0
5
Mina L true
```

`c.Points` works on a pointer too. Go follows it for you, so you do not write `(*c).Points`. There is no arithmetic on pointers.

Returning the address of a local variable is safe. The compiler sees that the value is still needed and keeps it alive.

```go
package main

import "fmt"

type Counter struct{ total int }

func NewCounter(start int) *Counter {
	return &Counter{total: start}
}

func main() {
	counter := NewCounter(3)
	counter.total++
	fmt.Println(counter.total)
}
```

Output:
```text
4
```

A function named `New...` that returns a ready value is the usual replacement for a constructor. You need one only when the zero value is not enough.

### nil pointers

The zero value of a pointer is `nil`: it points at nothing. Using a field through it causes a panic with "invalid memory address or nil pointer dereference". It is the most common crash in Go programs. When a function can return `nil`, it should say so in its comment, or better, return a second value.

### Value or pointer?

| Use a pointer when | Use a value when |
|---|---|
| a function must change the original | the data is small and only read |
| the struct is large and passed around a lot | copies should be independent |
| the struct must not be copied, for example one with a mutex | it is a simple value such as a point or an amount of money |
| "no value" is a real possibility | the zero value already says that |

Do not use pointers only because you think they are faster. A copy of a small struct is cheap, and a pointer may force the value onto the heap, which gives the garbage collector work. A slice or map is already a small value that refers to its data, so a pointer to one is rarely needed.

For an optional number in JSON or a database row, a pointer such as `*int` is common: `nil` means "not given" and `0` means zero.

### Tags and anonymous structs

Fields may carry a **tag**, a piece of text for other packages: `` Name string `json:"name"` `` tells the JSON package which key to use. The compiler ignores the content, so a typing mistake there is silent, but `go vet` finds many of them.

A struct type can be written without a name, for a value that you use in one place. Table tests, which you will meet soon, use this all the time.

### Exercise

Write a type `Rect` with a width and a height, a function `area(r Rect) int`, and a function `scale(r *Rect, factor int)` that changes the original. Start with 2 by 3, scale by 2, and print the area, which is 24.

### Solution

```go
package main

import "fmt"

type Rect struct {
	Width, Height int
}

func area(r Rect) int { return r.Width * r.Height }

func scale(r *Rect, factor int) {
	r.Width *= factor
	r.Height *= factor
}

func main() {
	rect := Rect{Width: 2, Height: 3}
	scale(&rect, 2)
	fmt.Println(area(rect))
}
```

Output:
```text
24
```

`area` only reads, so a copy is fine. `scale` must change the caller's value, so it takes a pointer. An alternative is to return a new `Rect`, which is often easier to follow for small values.

### Key points

- A struct groups named fields, and assigning it copies them all.
- `&x` takes the address of a value, `*p` reads through it, and field access follows the pointer for you.
- Pass a pointer to change the original or to avoid copying something large or uncopyable.
- Reading a field through a nil pointer panics.

### Questions

Question: When do you pass a struct by pointer and when by value?
Answer: By pointer when the function must change it, when it is large, or when it must not be copied, such as a struct with a mutex. By value when it is small and only read. Small copies are cheap and avoid surprises.

Question: Is it safe to return a pointer to a local variable in Go?
Answer: Yes. The compiler notices that the value outlives the function and places it on the heap. The garbage collector frees it when nobody refers to it any more.

Question: Are pointers always faster than values?
Answer: No. A small copy costs almost nothing. A pointer can force a heap allocation and extra work for the garbage collector, and reading through it may miss the processor cache. Choose by meaning first, and measure if speed matters.

Question: What is a nil pointer dereference?
Answer: Reading or writing through a pointer that points at nothing. The program panics. Check for nil when a function may return it, or design the function so that it returns a value and an error or a bool.
