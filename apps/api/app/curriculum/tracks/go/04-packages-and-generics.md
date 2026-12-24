---
title: Packages, modules, generics and iterators
level: intermediate
---

## Packages and project layout
A **package** is a folder of Go files that are compiled together. All files in it share their names without any import. Packages are how Go divides a program, and drawing the borders well is one of the harder skills.

```text
shop/
  go.mod                 module example.com/shop
  cmd/
    server/main.go       package main
    import/main.go       package main
  internal/
    order/order.go       package order
    order/order_test.go
    store/store.go       package store
```

In `cmd/server/main.go` you import with the module path plus the folder:

```go
import (
	"context"
	"fmt"

	"example.com/shop/internal/order"
)
```

The last part of the path is, by habit, the name of the package, so you write `order.New(...)`. Standard packages come first, then a blank line, then the others. There are no relative imports such as `./order`.

### What is visible

A name with a capital first letter is **exported**: other packages can use it. Everything else is private to the package. This holds for functions, types, constants, methods and struct fields alike.

```go
// Package order keeps the rules for orders.
package order

import "errors"

// ErrEmpty is returned for an order without lines.
var ErrEmpty = errors.New("order has no lines")

// Order is a list of prices in cents.
type Order struct {
	lines []int
}

// New checks the lines and returns an order.
func New(lines []int) (*Order, error) {
	if len(lines) == 0 {
		return nil, ErrEmpty
	}
	return &Order{lines: append([]int(nil), lines...)}, nil
}
```

`lines` is private, so no other package can create an order with wrong content except the empty `Order{}`. The comments start with the name that they describe. `go doc` and the editor show them.

The folder name `internal` has a special meaning. Packages below it can be imported only from inside the parent folder. Put code there that is not meant for other projects, and you may change it freely.

### Naming

Users always see the package name together with the member. So choose `order.New`, not `order.NewOrder`, and `http.Server`, not `http.HTTPServer`. Good package names are short, lower case, one word, and say what is inside. `util`, `common` and `helpers` say nothing and collect everything. Split such a package by topic.

### No import circles

If `order` imports `store` and `store` imports `order`, the program does not compile. Go forbids circles, and that forces a clear direction. Ways out:

- Let one side declare a small interface for what it needs, and pass the other side in from `main`.
- Move the shared types into a package that both import.
- Ask whether the two are really one package.

A good direction for services: `main` knows everything and connects the parts, the packages with the rules know nothing about HTTP or databases, and the outer packages depend on the inner ones.

### Start-up code

Package variables are set before `main` runs. A package can also have a function `init()`, which runs once after that. Avoid work in `init`: it runs for everyone who imports the package, it cannot return an error, and tests cannot skip it. Its accepted use is registration, for example a database driver. You import such a package only for its effect, with a blank name: `import _ "example.com/driver"`.

### How large should a package be?

Group by topic and not by kind. A package `models` with all structs and a package `handlers` with all handlers force every feature through all folders. A package `order` with its types, rules and storage interface can be read alone. Begin with few packages. A small program is fine with everything in `main`, and splitting later is easy, since the compiler finds each place.

### Exercise

A package `report` needs one method of `store.Database`, and `store` already imports `report` for a type. The build says "import cycle not allowed". Fix it without merging the packages.

### Solution

`report` declares what it needs, and nothing more:

```go
package report

// RowSource is the part of the database that a report needs.
type RowSource interface {
	Rows(month int) ([]string, error)
}

// Build collects the rows of a month.
func Build(source RowSource, month int) (int, error) {
	rows, err := source.Rows(month)
	return len(rows), err
}
```

`report` no longer imports `store`. `store.Database` fits the interface by having the method, and `main` passes it in. A test can pass a small fake.

### Key points

- A package is one folder, and its files share all names.
- Only names with a capital first letter are visible outside, and `internal` limits who may import.
- Name packages by topic, and let `main` connect them.
- Import circles are forbidden, and a small interface on one side usually breaks them.

### Questions

Question: What does the internal folder do?
Answer: Packages inside it can be imported only by code within the parent folder of internal. The go command enforces it. So you can share code between your own packages without making it part of the public API.

Question: How do you resolve an import cycle?
Answer: Find out which direction is natural. Then let the inner package declare an interface for what it needs and pass the implementation in from main, or move shared types to a third package. If the two are tightly bound, they may belong together.

Question: Why should you avoid init functions?
Answer: They run on import, whether the user wants it or not, their order across packages is hard to see, and they cannot return errors. Explicit setup in main or in a New function is easier to test and to understand. Registering a driver is the accepted exception.

## Modules and versions
A **module** is a set of packages that is released together. Its `go.mod` file stands at the root:

```text
module example.com/shop

go 1.26

require (
	example.com/money v1.4.2
	example.com/chart/v2 v2.0.1
)

require example.com/colors v0.3.0 // indirect
```

- `module` gives the path that all imports start with.
- `go` states the minimum Go version. It also turns on the language rules of that version, such as one loop variable per round.
- `require` lists modules and their versions. `// indirect` marks modules that only your dependencies need.

Next to it lies `go.sum`, with a checksum for every version. If a download does not match, the build stops. Commit both files.

### Daily commands

| Command | Effect |
|---|---|
| `go get example.com/money@v1.5.0` | add or change to a version |
| `go get example.com/money@latest` | newest release |
| `go get -u ./...` | update all dependencies to newer minor versions |
| `go mod tidy` | make `go.mod` match the imports |
| `go list -m -u all` | show available updates |
| `go mod why example.com/colors` | say why a module is needed |
| `go mod graph` | print all requirements |
| `govulncheck ./...` | known security problems in code you really call |

`govulncheck` is an extra tool of the Go project, which you install once. It is worth a place in the build.

### Version numbers

Versions have the form `v1.4.2`: major, minor, patch. A new patch fixes, a new minor adds, and a new major may break. Two rules follow.

From version 2 on, the major version is **part of the import path**: `example.com/chart/v2`. So version 1 and version 2 can live in one program, since they are different paths.

Versions below 1, `v0.x`, promise nothing and may change at any time.

### Which version is chosen?

Imagine that your program needs `colors` 0.3.0 through one dependency and 0.5.0 through another. Go takes the **highest version that somebody asks for**, here 0.5.0, and not the newest that exists. This is called minimal version selection. The effect is that builds are repeatable: a new release changes nothing until someone asks for it.

### Working on two modules together

While you change a library and a program at the same time, you want the program to use your local copy. A **workspace** does that without changing `go.mod`:

```bash
go work init ./shop ./money
```

It creates `go.work`, which is for your machine and usually not committed. The older way is a line `replace example.com/money => ../money` in `go.mod`. It works too, but it must not be forgotten there, since others do not have your folder.

### Private modules and vendoring

By default, Go downloads through a public proxy and checks the sums in a public database. For modules inside your company, set `GOPRIVATE=example.com/*`, so that their names are not sent out and Git is asked directly.

`go mod vendor` copies all dependencies into a folder `vendor`, and builds then use it. It helps where the build machine has no network, or where every line of foreign code must be reviewed.

### Choosing dependencies

Go programs often need few of them, because the standard library covers HTTP, JSON, encryption, testing and more. Before you add a module, look at its size, its own dependencies, its last releases and its license. A small function that you can write in ten minutes is often better copied than imported. Remember that every dependency can run code in your program.

### Tools

Development tools, such as code generators, can be recorded as well: `go get -tool example.com/gen` adds a `tool` line, and `go tool gen` runs it in the recorded version. So everyone uses the same one.

### Exercise

Your program compiles on your laptop. The build server says `missing go.sum entry for module providing package example.com/money`. What happened, and what do you do?

### Solution

You imported a new package or changed a version, but the updated `go.sum` was not committed, or `go.mod` was edited by hand. Run `go mod tidy`, check the difference, and commit `go.mod` and `go.sum` together. In the build, `go mod tidy -diff` can check that both files are in order.

### Key points

- `go.mod` names the module, its Go version and its requirements, and `go.sum` holds the checksums.
- `go mod tidy` keeps both in step with the code, and both are committed.
- From v2 on, the major version is part of the import path.
- Go picks the highest version that is asked for, so builds are repeatable.

### Questions

Question: What is minimal version selection?
Answer: For each module, Go looks at all versions that the requirements name and takes the highest of them. It does not search for newer releases. So the same go.mod gives the same build, until someone changes a requirement.

Question: Why does the import path contain /v2?
Answer: A new major version may break its users, so it counts as a different module. With the version in the path, both can be used in one program, and nobody moves to the new one by accident.

Question: What is the difference between go.mod and go.sum?
Answer: go.mod says which modules and versions are needed. go.sum holds checksums of their content, so a download that was changed is detected. Both belong in version control.

## Generic functions and types
Before generics, a function that finds the largest item had to be written once for `int`, once for `float64`, and so on, or it worked on `any` and lost its types. A **type parameter** lets one function work for many types and keep them exact.

```go
package main

import (
	"cmp"
	"fmt"
)

func Largest[T cmp.Ordered](items []T) (T, bool) {
	var best T
	if len(items) == 0 {
		return best, false
	}
	best = items[0]
	for _, item := range items[1:] {
		if item > best {
			best = item
		}
	}
	return best, true
}

func main() {
	fmt.Println(Largest([]int{3, 9, 4}))
	fmt.Println(Largest([]string{"tea", "ink"}))
	fmt.Println(Largest([]float64{}))
}
```

Output:
```text
9 true
tea true
0 false
```

`[T cmp.Ordered]` declares the type parameter `T` with a **constraint**. The constraint says which types are allowed, and so what the body may do. `cmp.Ordered` covers all types that support `<`: numbers and strings. `var best T` gives the zero value of whatever `T` is.

You rarely write the type at the call, because Go infers it from the arguments.

### Constraints

A constraint is an interface. It may list methods, types, or both.

| Constraint | Allowed types | You may use |
|---|---|---|
| `any` | all | assign, pass on |
| `comparable` | all that support `==` | `==`, use as map key |
| `cmp.Ordered` | numbers and strings | `<`, `>`, `==` |
| `fmt.Stringer` | types with `String()` | the method |
| your own, `~int \| ~float64` | types based on these | `+`, `-` and so on |

```go
package main

import "fmt"

type Number interface {
	~int | ~int64 | ~float64
}

func Sum[T Number](values []T) T {
	var total T
	for _, value := range values {
		total += value
	}
	return total
}

func Map[In, Out any](items []In, change func(In) Out) []Out {
	result := make([]Out, 0, len(items))
	for _, item := range items {
		result = append(result, change(item))
	}
	return result
}

type Cents int

func main() {
	fmt.Println(Sum([]Cents{250, 99}), Sum([]float64{0.5, 1}))
	fmt.Println(Map([]string{"a", "bcd"}, func(s string) int { return len(s) }))
}
```

Output:
```text
349 1.5
[1 3]
```

The sign `~` means "this type and every type that is based on it". Without it, `Cents` would be refused. `Map` has two type parameters, since the result may have another type than the input.

An interface that lists types can be used only as a constraint. You cannot declare a variable of the type `Number`.

### Generic types

Types can have parameters too, which is right for containers:

```go
package main

import "fmt"

type Set[T comparable] struct {
	items map[T]struct{}
}

func NewSet[T comparable](items ...T) *Set[T] {
	set := &Set[T]{items: map[T]struct{}{}}
	for _, item := range items {
		set.Add(item)
	}
	return set
}

func (s *Set[T]) Add(item T)      { s.items[item] = struct{}{} }
func (s *Set[T]) Has(item T) bool { _, ok := s.items[item]; return ok }
func (s *Set[T]) Len() int        { return len(s.items) }

func main() {
	tags := NewSet("new", "sale", "new")
	fmt.Println(tags.Len(), tags.Has("sale"), tags.Has("old"))
}
```

Output:
```text
2 true false
```

The receiver names the parameter again, `*Set[T]`. Up to Go 1.26, a method cannot have type parameters of its own. Go 1.27 allows that, but such a method does not help to satisfy an interface. In code for older versions, write a function: `MapSet(set, change)`.

### When not to use generics

The question to ask is: would I write the same code again for another type? Good uses are containers, functions on slices and maps, and helpers for channels.

If you only need to call a method, use an interface: `func Save(w io.Writer)` is simpler than `func Save[W io.Writer](w W)`. If the code differs for each type, generics do not help either. And before you write a helper, look at the packages `slices`, `maps` and `cmp`, which probably have it.

### Exercise

Write `Unique[T comparable](items []T) []T`, which keeps the first of each value and the original order. `[3 1 3 2 1]` gives `[3 1 2]`.

### Solution

```go
package main

import "fmt"

func Unique[T comparable](items []T) []T {
	seen := make(map[T]bool, len(items))
	var result []T
	for _, item := range items {
		if !seen[item] {
			seen[item] = true
			result = append(result, item)
		}
	}
	return result
}

func main() {
	fmt.Println(Unique([]int{3, 1, 3, 2, 1}), Unique([]string{"a", "a"}))
}
```

Output:
```text
[3 1 2] [a]
```

The items become keys of a map, so the constraint must be `comparable`. With `any`, the function would not compile. `slices.Compact` removes only neighbors, so it needs a sorted slice and changes the order.

### Key points

- A type parameter with a constraint lets one function serve many types and keep them exact.
- The constraint decides which types fit and which operations the body may use.
- `~int` includes types that are based on `int`.
- Use an interface when you only call methods, and generics when the type must be kept.

### Questions

Question: What does `~` mean in a constraint?
Answer: `~int` stands for int and every type whose underlying type is int, such as `type Cents int`. Without it, only int itself would be allowed.

Question: When do you use an interface and when a type parameter?
Answer: Use an interface when the function only calls methods and does not care about the exact type. Use a type parameter when types must be connected, for example an input slice and an output of the same item type, or for containers.

Question: Why must the key type of a generic set be comparable?
Answer: The set stores its items as map keys, and map keys need ==. The constraint comparable guarantees that, so the compiler refuses slices, maps and functions as items.

## Iterators and the slices and maps packages
A slice holds all items at once. But a database query may return a million rows, and a caller may want only the first ten. An **iterator** hands out values one by one, while the loop asks for them. Since Go 1.23, `range` works over functions of a certain form:

```go
package main

import (
	"fmt"
	"iter"
)

func Countdown(from int) iter.Seq[int] {
	return func(yield func(int) bool) {
		for n := from; n > 0; n-- {
			if !yield(n) {
				return
			}
		}
	}
}

func main() {
	for n := range Countdown(5) {
		if n == 2 {
			break
		}
		fmt.Print(n, " ")
	}
	fmt.Println("done")
}
```

Output:
```text
5 4 3 done
```

Step by step:

1. `Countdown(5)` returns a function. `iter.Seq[int]` is only a name for the type `func(yield func(int) bool)`.
2. `range` calls that function and passes its own `yield`.
3. Each call of `yield(n)` runs the body of the loop once with `n`.
4. When the loop ends early, through `break` or `return`, `yield` returns `false`. The iterator must then stop. If it calls `yield` again, the program panics.

`iter.Seq2[K, V]` gives two values for each round, such as key and value, or value and error.

### Clean up inside

The iterator is an ordinary function, so `defer` works in it. That is a strong point: the code that opens a resource also closes it, even when the caller breaks out of the loop.

```go
package main

import (
	"bufio"
	"fmt"
	"io"
	"iter"
	"strings"
)

func Lines(source io.ReadCloser) iter.Seq2[int, string] {
	return func(yield func(int, string) bool) {
		defer source.Close()
		scanner := bufio.NewScanner(source)
		for number := 1; scanner.Scan(); number++ {
			if !yield(number, scanner.Text()) {
				return
			}
		}
	}
}

func main() {
	text := io.NopCloser(strings.NewReader("pen\nink\ncup"))
	for number, line := range Lines(text) {
		fmt.Println(number, line)
	}
}
```

Output:
```text
1 pen
2 ink
3 cup
```

This version hides one problem: an error while reading ends the loop silently. A real one would yield `iter.Seq2[string, error]`, or offer the error separately after the loop.

### Combine iterators

Small functions can filter and change a stream without a slice in between:

```go
package main

import (
	"fmt"
	"iter"
	"slices"
)

func Filter[T any](items iter.Seq[T], keep func(T) bool) iter.Seq[T] {
	return func(yield func(T) bool) {
		for item := range items {
			if keep(item) && !yield(item) {
				return
			}
		}
	}
}

func main() {
	numbers := []int{5, 8, 1, 6}
	even := Filter(slices.Values(numbers), func(n int) bool { return n%2 == 0 })
	fmt.Println(slices.Sorted(even))
}
```

Output:
```text
[6 8]
```

### From and to slices and maps

| Function | Does |
|---|---|
| `slices.Values(s)` | iterator over the items |
| `slices.All(s)`, `maps.All(m)` | index and item, or key and value |
| `maps.Keys(m)`, `maps.Values(m)` | the keys or the values |
| `slices.Collect(seq)` | a new slice |
| `slices.Sorted(seq)` | a new sorted slice |
| `maps.Collect(seq2)` | a new map |
| `strings.SplitSeq(s, ",")` | parts of a text without building a list |
| `slices.Chunk(s, n)` | pieces of n items |

The most common line in daily code is `slices.Sorted(maps.Keys(m))`, which you have used already.

Sorting by a field is easy with `cmp`:

```go
package main

import (
	"cmp"
	"fmt"
	"slices"
)

type Person struct {
	Name string
	Age  int
}

func main() {
	people := []Person{{"Omar", 31}, {"Mina", 31}, {"Lena", 28}}
	slices.SortFunc(people, func(a, b Person) int {
		return cmp.Or(
			cmp.Compare(a.Age, b.Age),
			cmp.Compare(a.Name, b.Name),
		)
	})
	fmt.Println(people)
}
```

Output:
```text
[{Lena 28} {Mina 31} {Omar 31}]
```

`cmp.Compare` returns -1, 0 or 1. `cmp.Or` returns the first value that is not zero, so the name decides when the ages are equal.

### When to use an iterator

Return a slice when the result is small and complete. It is simple, it can be indexed, and its length is known. Return an iterator when the data is large, comes slowly, or is often not needed to the end, or when your container should not show how it stores things. Do not turn every function into an iterator: a chain of five filters is harder to read and to debug than one loop.

### Exercise

Write `Take[T any](items iter.Seq[T], limit int) iter.Seq[T]`, which passes on at most `limit` items. Use it to get the first three numbers of an endless counter that starts at 1.

### Solution

```go
package main

import (
	"fmt"
	"iter"
	"slices"
)

func Take[T any](items iter.Seq[T], limit int) iter.Seq[T] {
	return func(yield func(T) bool) {
		if limit <= 0 {
			return
		}
		count := 0
		for item := range items {
			count++
			if !yield(item) || count == limit {
				return
			}
		}
	}
}

func Naturals(yield func(int) bool) {
	for n := 1; yield(n); n++ {
	}
}

func main() {
	fmt.Println(slices.Collect(Take(Naturals, 3)))
}
```

Output:
```text
[1 2 3]
```

The check stands after the `yield`, so the source is not asked for a fourth item. `Naturals` has the right form itself, so it can be passed without a call.

### Key points

- An iterator is a function that calls `yield` for each value and stops when it returns false.
- `iter.Seq` gives one value per round, and `iter.Seq2` gives two.
- `defer` inside an iterator cleans up even if the caller leaves the loop early.
- `slices.Collect`, `slices.Sorted` and `maps.Keys` connect iterators with slices and maps.

### Questions

Question: What happens in an iterator function when the caller uses break?
Answer: yield returns false. The iterator must stop and return, and its deferred calls run. If it ignores the result and calls yield again, the program panics.

Question: When is an iterator better than returning a slice?
Answer: When the data is large or endless, when each item is costly to get, or when callers often stop early. The items are produced on demand and need not fit in memory together. For small complete results, a slice is simpler.

Question: How do you sort a slice of structs by two fields?
Answer: Use slices.SortFunc with a comparison that returns `cmp.Or(cmp.Compare(a.X, b.X), cmp.Compare(a.Y, b.Y))`. The second comparison counts only when the first says equal.
