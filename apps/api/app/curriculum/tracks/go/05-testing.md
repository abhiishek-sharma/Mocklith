---
title: Testing, benchmarks and fuzzing
level: intermediate
---

## Table tests and subtests
Testing is part of the Go tools, and no library is needed. A test is a function named `Test...` with the parameter `t *testing.T`, in a file whose name ends in `_test.go`. Such files are left out of the finished program.

Here is a function in `price.go`:

```go
package shop

import (
	"errors"
	"strconv"
	"strings"
)

// ParsePrice turns text such as "12.50" into cents.
func ParsePrice(text string) (int, error) {
	whole, part, found := strings.Cut(text, ".")
	if found && len(part) != 2 {
		return 0, errors.New("need two digits after the point")
	}
	cents, err := strconv.ParseUint(whole+part, 10, 31)
	if err != nil {
		return 0, errors.New("not a price")
	}
	if !found {
		cents *= 100
	}
	return int(cents), nil
}
```

And its test in `price_test.go`:

```go
package shop

import "testing"

func TestParsePrice(t *testing.T) {
	tests := []struct {
		name    string
		text    string
		want    int
		wantErr bool
	}{
		{name: "whole number", text: "12", want: 1200},
		{name: "two digits", text: "12.50", want: 1250},
		{name: "one digit", text: "12.5", wantErr: true},
		{name: "empty", text: "", wantErr: true},
		{name: "negative", text: "-1", wantErr: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := ParsePrice(test.text)
			if (err != nil) != test.wantErr {
				t.Fatalf("ParsePrice(%q) error = %v", test.text, err)
			}
			if got != test.want {
				t.Errorf("ParsePrice(%q) = %d, want %d", test.text, got, test.want)
			}
		})
	}
}
```

This form is a **table test**, the most common style in Go. The cases are a slice of small structs, and one loop runs them all. A new case is one more line. `t.Run` makes each case a **subtest** with its own name, so a failure tells you which one it was:

```text
$ go test ./...
--- FAIL: TestParsePrice (0.00s)
    --- FAIL: TestParsePrice/two_digits (0.00s)
        price_test.go:26: ParsePrice("12.50") = 125, want 1250
FAIL
```

### Error or Fatal

`t.Errorf` reports a failure and goes on. `t.Fatalf` reports it and ends this test. Use `Fatal` when the rest makes no sense, for example after an unexpected error or before you use a nil value. Call `Fatal` only from the goroutine of the test itself, not from one that you started.

A message should contain the input, what you got and what you wanted, in that order. The reader then need not open the test.

There is no `assert.Equal` in the standard library. A plain `if` is normal Go. To compare slices and maps, use `slices.Equal`, `maps.Equal` or `reflect.DeepEqual`. Many projects add a small module that prints the difference between two structures, which is worth it for large ones.

### Commands

| Command | Effect |
|---|---|
| `go test ./...` | all packages |
| `go test -run 'ParsePrice/empty'` | only tests whose name matches |
| `go test -v` | show every test, also those that pass |
| `go test -count=1` | do not use a stored result |
| `go test -race` | look for data races |
| `go test -cover` | show how much code ran |
| `go test -short` | tests may skip slow work if they check `testing.Short()` |
| `go test -shuffle=on` | run tests in random order |

If nothing changed, Go shows the stored result and marks it with `(cached)`.

### Inside or outside

A test file may have `package shop` or `package shop_test`. The first can use private names. The second sees only what other packages see, so it checks the public API, and it also avoids some import circles. Prefer the second for most tests: they survive when you rebuild the inside.

### Which cases?

Think of the borders: zero, one and many, empty text, the largest value, the first value that is refused, characters outside ASCII, `nil`. For each error that the function can return, have one case. When you fix a bug, first write the test that fails because of it.

### Exercise

Write a table test for `func Initials(name string) string`, which gives `ML` for `Mina Larsen`, and an empty string for an empty name. Then write the function. Choose at least one more useful case.

### Solution

```go
package shop

import (
	"strings"
	"testing"
)

func Initials(name string) string {
	var out strings.Builder
	for _, word := range strings.Fields(name) {
		out.WriteRune([]rune(word)[0])
	}
	return strings.ToUpper(out.String())
}

func TestInitials(t *testing.T) {
	tests := map[string]string{
		"Mina Larsen":  "ML",
		"":             "",
		"  omar  ali ": "OA",
		"åse berg":     "ÅB",
	}
	for name, want := range tests {
		t.Run(name, func(t *testing.T) {
			if got := Initials(name); got != want {
				t.Errorf("Initials(%q) = %q, want %q", name, got, want)
			}
		})
	}
}
```

A map works well when each case has one input and one result. It also runs the cases in random order, which reveals hidden links between them. The extra cases check more than one space and a letter outside ASCII.

### Key points

- Tests live in `_test.go` files, as functions `TestX(t *testing.T)`.
- A table test lists cases as data and runs each one with `t.Run`.
- `Error` goes on after a failure, and `Fatal` stops the test.
- A test in the package `shop_test` checks only the public API.

### Questions

Question: What is a table test, and why is it popular in Go?
Answer: The cases are a list of structs with input and expected result, and one loop checks them. Adding a case is one line, all cases use the same code, and t.Run gives each a name. It fits functions with clear input and output.

Question: What is the difference between t.Error and t.Fatal?
Answer: Both mark the test as failed. Error lets it go on, so you see more failures at once. Fatal ends the test, which is right when later lines would crash or make no sense.

Question: Why does go test print "(cached)", and how do you force a real run?
Answer: If the code, the files it reads and the relevant settings did not change, Go shows the stored result. Use -count=1 to run again, for example when a test depends on an outside service.

## Test helpers, fakes and coverage
Real code reads files, asks for the time and calls other services. Tests need control over all of that, and Go does it mostly without special libraries.

### Fakes through small interfaces

The function under test asks for the smallest interface that it needs. The test passes a simple type.

```go
package remind

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

type Sender interface {
	Send(to, text string) error
}

type Reminder struct {
	Sender Sender
	Now    func() time.Time
}

func (r Reminder) Remind(name string, due time.Time) error {
	if r.Now().Before(due) {
		return nil
	}
	if err := r.Sender.Send(name, "Please pay"); err != nil {
		return fmt.Errorf("remind %s: %w", name, err)
	}
	return nil
}

type fakeSender struct {
	sent []string
	err  error
}

func (f *fakeSender) Send(to, _ string) error {
	f.sent = append(f.sent, to)
	return f.err
}

func TestRemind(t *testing.T) {
	due := time.Date(2026, 5, 1, 0, 0, 0, 0, time.UTC)
	offline := errors.New("offline")
	sender := &fakeSender{err: offline}
	reminder := Reminder{
		Sender: sender,
		Now:    func() time.Time { return due.AddDate(0, 0, 1) },
	}
	err := reminder.Remind("Mina", due)
	if !errors.Is(err, offline) {
		t.Errorf("error = %v, want it to wrap offline", err)
	}
	if len(sender.sent) != 1 || sender.sent[0] != "Mina" {
		t.Errorf("sent = %v, want one mail to Mina", sender.sent)
	}
}
```

The **fake** records calls and returns what the test wants. The clock is a function, `Now`, so the test decides what time it is. Code that calls `time.Now()` deep inside cannot be tested for "one day later". Do the same for random numbers and for ids.

Check what the code **achieved**, such as one mail to Mina, and not each inner call. Tests that repeat the steps of the code break with every change.

### Helpers

```go
package remind

import (
	"os"
	"path/filepath"
	"testing"
)

func writeConfig(t *testing.T, content string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "config.txt")
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestConfigFile(t *testing.T) {
	path := writeConfig(t, "days=3")
	data, err := os.ReadFile(path)
	if err != nil || string(data) != "days=3" {
		t.Fatalf("got %q, %v", data, err)
	}
}
```

- `t.Helper()` makes a failure show the line of the caller, not the line in the helper.
- `t.TempDir()` gives a new folder that is removed after the test.
- `t.Cleanup(func() { ... })` registers work for the end of the test, like a `defer` that also works from a helper.
- `t.Setenv("NAME", "value")` sets a variable and restores it afterwards.
- `t.Context()` gives a context that is cancelled just before the cleanup starts.

### Parallel tests

`t.Parallel()` at the start of a test lets it run at the same time as others that also call it. It saves time in tests that wait. Such tests must not share data, and they cannot use `t.Setenv`, since the environment belongs to the whole process.

### Files with test data

The go command ignores a folder named `testdata`. Put sample files there. For large outputs, many projects use **golden files**: the expected output lies in `testdata/report.golden`, the test compares, and a flag such as `-update` rewrites the file. Look at the difference before you commit it, or you only confirm the bug.

### Setup for a whole package

If a package needs something expensive, such as a test database, write `func TestMain(m *testing.M)`. It runs in place of the tests, prepares things, and calls `m.Run()`. Most packages do not need it.

Tests that need outside services are often kept apart with a **build tag**. The first line `//go:build integration` leaves the file out, unless you run `go test -tags=integration`.

### Coverage

```bash
go test -coverprofile=cover.out ./...
go tool cover -func=cover.out
go tool cover -html=cover.out
```

The last command opens a page that colors lines that never ran. **Coverage** shows which lines ran, not whether the results were checked. Use it to find forgotten branches, mostly error paths. A goal of 100 percent leads to tests without value. A sudden drop, however, is worth a question in the review.

### Exercise

`func Greeting() string { if time.Now().Hour() < 12 { return "Good morning" }; return "Hello" }` cannot be tested reliably. Change it with as little as possible and test both cases.

### Solution

```go
package remind

import (
	"testing"
	"time"
)

func Greeting(now time.Time) string {
	if now.Hour() < 12 {
		return "Good morning"
	}
	return "Hello"
}

func TestGreeting(t *testing.T) {
	tests := map[int]string{0: "Good morning", 11: "Good morning", 12: "Hello"}
	for hour, want := range tests {
		now := time.Date(2026, 1, 1, hour, 0, 0, 0, time.UTC)
		if got := Greeting(now); got != want {
			t.Errorf("at %d: got %q, want %q", hour, got, want)
		}
	}
}
```

The function takes the time as a parameter, and the caller passes `time.Now()`. No interface is needed. The hours 11 and 12 test the exact border.

### Key points

- Ask for small interfaces and pass clocks and random sources in, so tests control them.
- A fake is a small type that records calls and returns fixed answers.
- `t.Helper`, `t.TempDir`, `t.Cleanup` and `t.Setenv` cover most of the setup.
- Coverage finds code that no test ran, but it does not measure the quality of tests.

### Questions

Question: How do you test code that depends on the current time?
Answer: Do not call time.Now inside. Pass the time as an argument, or give the struct a field `Now func() time.Time`. The test then sets a fixed time and can check exact borders. For code with timers and goroutines, the package testing/synctest gives a fake clock.

Question: Do you need a mocking library in Go?
Answer: Usually not. Since interfaces are satisfied without a declaration, a small hand written fake with two or three methods is enough and easy to read. Generated mocks help with large interfaces, but a large interface is itself a sign that it should be split.

Question: What does 85 percent coverage tell you?
Answer: That 85 percent of the statements ran during the tests. It does not say that their results were checked or that the cases were good. The uncovered part is the useful information, because it shows paths that nobody tested.

## Benchmarks
"This version is faster" is a claim that needs a number. A **benchmark** measures a piece of code by running it many times. It lives in a `_test.go` file, next to the tests.

```go
package text

import (
	"strings"
	"testing"
)

func joinPlus(words []string) string {
	result := ""
	for _, word := range words {
		result += word
	}
	return result
}

func joinBuilder(words []string) string {
	var out strings.Builder
	for _, word := range words {
		out.WriteString(word)
	}
	return out.String()
}

func BenchmarkJoin(b *testing.B) {
	words := strings.Fields(strings.Repeat("word ", 1000))
	b.Run("plus", func(b *testing.B) {
		for b.Loop() {
			joinPlus(words)
		}
	})
	b.Run("builder", func(b *testing.B) {
		for b.Loop() {
			joinBuilder(words)
		}
	})
}
```

`for b.Loop()` repeats the body until the measurement is stable, about a second. It exists since Go 1.24. Everything before the loop is setup and is not measured. In older code you see `for i := 0; i < b.N; i++`. There, the setup is measured too, unless you call `b.ResetTimer()`, and the compiler may remove a call whose result nobody uses. `b.Loop` avoids both problems.

Run it with:

```bash
go test -bench=Join -benchmem
```

The result looks similar to this. The numbers depend on your machine.

```text
BenchmarkJoin/plus-8        4216    274310 ns/op   2137612 B/op   999 allocs/op
BenchmarkJoin/builder-8   309480      3860 ns/op     12536 B/op    12 allocs/op
```

| Column | Meaning |
|---|---|
| `-8` | number of processors that Go used |
| `4216` | how often the body ran |
| `ns/op` | nanoseconds for one run |
| `B/op` | bytes allocated in one run |
| `allocs/op` | number of allocations in one run |

The last two are often the most useful. They hardly change between runs, and fewer allocations nearly always mean faster code. Here, `+=` copies the growing text a thousand times.

### Compare honestly

One run proves little, since other programs disturb it. Repeat, and compare with a tool:

```bash
go test -bench=Join -count=10 > old.txt
# change the code
go test -bench=Join -count=10 > new.txt
benchstat old.txt new.txt
```

`benchstat`, a tool from the Go project that you install once, shows the average, the spread and whether the difference is more than noise. If it says that the difference is not significant, you have no result, whatever the numbers look like.

### Common mistakes

- **Measuring the setup.** Prepare the data before the loop.
- **Input that is not realistic.** Ten items may fit in the processor cache, and ten million do not. Test several sizes with `b.Run`, and look at how the time grows.
- **Data that changes.** A benchmark for sorting sorts the same slice again and again, and after the first round it is already sorted. Copy the input in each round, and remember that you measure the copy too.
- **Optimizing the wrong place.** Making a function ten times faster is useless if it takes one percent of the time. First find the slow part with a profile, which a later chapter shows. Then write a benchmark for that part.

### Parallel benchmarks

To see how code behaves when many goroutines use it at once, for example a cache with a lock, use `b.RunParallel`:

```go
package text

import (
	"sync"
	"testing"
)

func BenchmarkCounter(b *testing.B) {
	var mu sync.Mutex
	total := 0
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			mu.Lock()
			total++
			mu.Unlock()
		}
	})
}
```

Run it with `-cpu=1,4,8` to compare different numbers of processors. If the time per operation grows with more processors, the goroutines spend their time waiting for each other.

### Exercise

A colleague shows a benchmark: version A takes 105 ns and version B takes 98 ns, one run each. B is much harder to read. What do you answer?

### Solution

First, one run each says nothing, since the usual noise is several percent. Ask for `-count=10` and a comparison with `benchstat`. Second, even if the 7 percent are real, ask how much this function matters for the whole program. A profile shows that. If it is not among the top places, keep version A, because code that is easy to read is worth more than 7 nanoseconds.

### Key points

- A benchmark is `BenchmarkX(b *testing.B)` with the measured code in `for b.Loop()`.
- Run with `-bench` and `-benchmem`, and look at allocations as well as time.
- Compare several runs with `benchstat`, because single numbers are noise.
- Profile first, then benchmark the part that matters.

### Questions

Question: What do ns/op, B/op and allocs/op mean?
Answer: The time, the allocated bytes and the number of allocations for one run of the loop body. Allocations matter because each one costs time and gives the garbage collector work. They are also more stable than times.

Question: What is the advantage of b.Loop over the older loop with b.N?
Answer: It measures only the loop, so setup needs no ResetTimer, and it keeps the compiler from removing calls whose results are unused. The benchmark function also runs only once per measurement, so setup is not repeated.

Question: How do you prove that a change made the code faster?
Answer: Run the same benchmark several times before and after, on the same quiet machine, and compare with benchstat, which reports whether the difference is significant. Then check with a profile or real load that the whole program profits.

## Fuzzing and example functions
You write test cases for inputs that you think of. Bugs live in inputs that nobody thought of. **Fuzzing** lets the computer search: it changes known inputs again and again, watches which lines of code run, and keeps the inputs that reach new code.

A fuzz test cannot know the right answer for a random input. So it checks a **property**, something that must be true for every input. Take a function that shortens text:

```go
package text

import (
	"testing"
	"unicode/utf8"
)

// Shorten returns at most limit characters of text.
func Shorten(text string, limit int) string {
	count := 0
	for position := range text {
		if count == limit {
			return text[:position]
		}
		count++
	}
	return text
}

func FuzzShorten(f *testing.F) {
	f.Add("hello", 2)
	f.Add("café", 4)
	f.Fuzz(func(t *testing.T, text string, limit int) {
		if limit < 0 || !utf8.ValidString(text) {
			t.Skip()
		}
		got := Shorten(text, limit)
		if utf8.RuneCountInString(got) > limit {
			t.Errorf("Shorten(%q, %d) = %q is too long", text, limit, got)
		}
		if !utf8.ValidString(got) {
			t.Errorf("Shorten(%q, %d) cut a character", text, limit)
		}
	})
}
```

- The name starts with `Fuzz`, and the parameter is `f *testing.F`.
- `f.Add` gives start values, the **seed corpus**.
- The function in `f.Fuzz` gets `t` and one parameter for each value in `f.Add`, with the same types. Allowed are texts, byte slices, numbers and booleans.
- `t.Skip` drops inputs that make no sense.

If the function used `text[:limit]`, the seed `"café"` with 4 would already show the bug: it cuts the last character in half.

### Run it

```bash
go test                       # only the seeds, like a normal test
go test -fuzz=FuzzShorten -fuzztime=30s
```

Without `-fuzz`, the seeds run as ordinary cases, so the test is useful in every build. With it, the search goes on until it finds a failure or the time is over.

When something fails, Go makes the input as small as it can and saves it in `testdata/fuzz/FuzzShorten/`. Commit that file. From then on it runs with every `go test`, and the bug cannot come back unseen.

### Good properties

| Property | Example |
|---|---|
| Round trip | decoding what you encoded gives the original |
| No crash | a parser returns an error, but it never panics |
| Two ways, one result | the fast version equals the simple one |
| Always true | the sorted list has the same length, and the text is valid |
| Doing it twice changes nothing | `clean(clean(x)) == clean(x)` |

Fuzzing pays off for code that reads input from outside: parsers, decoders, anything with positions and lengths. For business rules, tables are better.

### Examples that are checked

The third kind of function in a `_test.go` file is an **example**. It appears in the documentation of the package, and `go test` checks its output:

```go
package text_test

import (
	"fmt"

	"example.com/text"
)

func ExampleShorten() {
	fmt.Println(text.Shorten("tea and ink", 3))
	// Output: tea
}
```

The comment `// Output:` holds the expected text. If the behavior changes, the example fails, so the documentation cannot become wrong. Without this comment, the function is compiled but not run. `// Unordered output:` ignores the order of the lines, which helps with maps. The name links the example: `ExampleShorten` belongs to the function `Shorten`, and `ExampleSet_Add` to the method `Add` of `Set`. `go vet` reports an example whose name does not exist in the package.

### A set of tests that works

Think of the kinds together. Table tests check the known cases and run in milliseconds. A few fuzz tests guard the code that reads foreign input. Examples show how to use the package. A small number of integration tests check that the parts fit, with a real database or server. And `-race` runs over all of them in the build.

### Exercise

You have `Encode(fields []string) string`, which joins fields with commas, and `Decode(line string) []string`, which splits at commas. Which property would you fuzz, and which input breaks it at once?

### Solution

The round trip: `Decode(Encode(x))` must equal `x`. A field that contains a comma breaks it, since one field becomes two. An empty list breaks it as well: it encodes to an empty text, and `strings.Split` of an empty text gives one empty field. The repair is to escape commas and to decide how an empty list is written, or to use the package `encoding/csv`. Since fuzz parameters cannot be `[]string`, take two or three text parameters and build the slice from them.

### Key points

- Fuzzing changes inputs automatically and checks a property that must always hold.
- Seeds run with every normal `go test`, and the search starts only with `-fuzz`.
- A failing input is saved in `testdata/fuzz` and becomes a permanent case.
- Example functions with `// Output:` are documentation that is tested.

### Questions

Question: What does a fuzz test check, if it does not know the expected result?
Answer: Properties that hold for every input: the code does not panic, encoding and decoding give the original, or a fast version agrees with a simple one. The tool then searches for an input that breaks the property.

Question: What happens when fuzzing finds a failure?
Answer: Go reduces the input to a small one that still fails and stores it in the testdata/fuzz folder of the package. After you commit it, normal test runs include it, so it works as a regression test.

Question: When does go test run an example function?
Answer: Only if it ends with an `// Output:` or `// Unordered output:` comment. Then the printed text is compared with the comment. Without it, the example is only compiled.
