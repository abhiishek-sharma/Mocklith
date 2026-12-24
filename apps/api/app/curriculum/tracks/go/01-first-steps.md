---
title: First steps
level: basic
---

## Set up Go and run a program
Go was made for programs that many people work on for many years: servers, command line tools and the infrastructure that runs other software. The language is small on purpose. It compiles fast to one executable file, it has built-in support for doing many things at once, and its tools for formatting, testing and dependencies come with the compiler.

After you install Go, check it and create a project:

```bash
go version
mkdir hello && cd hello
go mod init example.com/hello
```

The last line creates a file `go.mod`. It gives the project a name, the **module path**, and records which Go version and which other modules it uses. The path looks like a web address, because that is how others would find the module. For your own experiments any name works.

### The first program

Put this into `main.go`:

```go
package main

import (
	"fmt"
	"os"
)

func main() {
	name := "world"
	if len(os.Args) > 1 {
		name = os.Args[1]
	}
	fmt.Println("Hello,", name)
}
```

Output:
```text
Hello, world
```

Line by line:

- `package main` says that this file belongs to a program and not to a library. Every Go file starts with a package line.
- `import` lists the packages that the file uses. `fmt` prints and formats, and `os` talks to the operating system.
- `func main()` is where the program starts. It takes no parameters and returns nothing.
- `os.Args` holds the words of the command line. The first one is the program itself.
- `name := "world"` creates a variable. The type, `string`, is taken from the value.

There are no semicolons at the ends of lines, and the opening brace must stand on the same line as `if` or `func`. The compiler insists on it.

### The commands you use every day

| Command | What it does |
|---|---|
| `go run .` | compile the program in this folder and run it |
| `go build` | compile it to an executable file |
| `go test ./...` | run the tests of all packages below this folder |
| `go fmt ./...` | format all files in the standard way |
| `go vet ./...` | look for code that compiles and is probably wrong |
| `go mod tidy` | add missing dependencies and remove unused ones |
| `go doc strings.Split` | show the documentation of a function |
| `go install` | build and place the program in your Go `bin` folder |

`./...` means "this folder and everything below it".

`go run` is for trying things. For a real server you run `go build` and start the file that it creates. That file contains everything it needs, so the target machine needs no Go installation. To build for another system, set two variables: `GOOS=linux GOARCH=arm64 go build`.

### Rules that surprise newcomers

Go refuses some things that other languages only warn about.

- **An unused import or an unused local variable is a compile error.** It keeps code clean, and it is annoying while you experiment. Write `_ = value` for a moment, and remove it later.
- **There is one format.** `gofmt` uses tabs and decides where spaces go. Nobody discusses it. Let your editor run it on every save.
- **Case has a meaning.** A name that starts with a capital letter, such as `Println`, is visible outside its package. A name such as `println` is private to it.

### When it does not compile

```text
./main.go:9:2: declared and not used: count
./main.go:14:15: cannot use "5" (untyped string constant) as int value in assignment
```

Each line names the file, the line and the column, then the problem. Fix the first one first, because later ones are often a result of it.

### Exercise

Change the program so that it greets every name on the command line, one per line, and prints `Hello, world` when there are none. `go run . Mina Omar` prints two lines.

### Solution

```go
package main

import (
	"fmt"
	"os"
)

func main() {
	names := os.Args[1:]
	if len(names) == 0 {
		names = []string{"world"}
	}
	for _, name := range names {
		fmt.Println("Hello,", name)
	}
}
```

Output:
```text
Hello, world
```

`os.Args[1:]` is everything after the program name. The loop with `range` gives an index and a value, and `_` ignores the index. Both are explained in the next lessons.

### Key points

- `go mod init` starts a project, `go run .` tries it, and `go build` makes one executable file.
- A program needs `package main` and a function `main`.
- Unused imports and local variables do not compile, and `gofmt` sets the one format.
- A capital first letter makes a name visible outside its package.

### Questions

Question: What is the difference between go run and go build?
Answer: go run compiles to a temporary place and starts the program at once, which is handy while developing. go build leaves an executable file that you can copy to another machine and start without Go installed.

Question: What is in go.mod?
Answer: The module path, which is the name under which packages are imported, the Go version that the module is written for, and the list of required modules with their versions.

Question: Why does Go treat unused imports as errors and not as warnings?
Answer: Warnings are ignored over time. An unused import slows the build and confuses the reader, and an unused variable is often a sign of a mistake. With an error, the code stays clean by force.

## Variables, zero values and constants
A variable in Go has a fixed type, and it has a value from the first moment. There are two ways to create one.

```go
package main

import "fmt"

func main() {
	var count int // no value given, so it is 0
	var city string = "Oslo"
	price := 9.5 // the short form, type float64
	width, height := 3, 4

	count = count + width*height
	fmt.Println(count, city, price)
	fmt.Printf("%T %T %T\n", count, city, price)
}
```

Output:
```text
12 Oslo 9.5
int string float64
```

`var name type` declares a variable, with or without a value. `name := value` declares and assigns in one step and takes the type from the value. The short form works only inside functions. Use `:=` for most local variables, and `var` when you want the start value of the type, or when the type should differ from what the value suggests.

`=` changes an existing variable, and `:=` creates a new one. At least one name on the left of `:=` must be new.

### Zero values

A variable without a value gets the **zero value** of its type. There is no "undefined" in Go.

| Type | Zero value |
|---|---|
| numbers | `0` |
| `bool` | `false` |
| `string` | `""`, never nil |
| pointers, slices, maps, channels, functions, interfaces | `nil` |
| structs and arrays | every field or item has its zero value |

Good Go types are designed so that the zero value is useful. An empty `bytes.Buffer` can be written to at once, and a `sync.Mutex` is ready to lock.

### The basic types

| Type | Use |
|---|---|
| `int` | the normal whole number, 64 bits on today's machines |
| `int64`, `int32`, `uint8` and others | when the size matters, for files or protocols |
| `float64` | the normal decimal number |
| `bool` | `true` or `false` |
| `string` | text, which cannot be changed |
| `byte` | another name for `uint8` |
| `rune` | another name for `int32`, holds one Unicode character |

Go never converts between number types by itself. `int` and `float64` cannot be mixed in one calculation, and not even `int` and `int64` can. You convert on purpose, by writing the type like a function:

```go
package main

import "fmt"

func main() {
	total := 7
	people := 2
	fmt.Println(total / people)
	fmt.Println(float64(total) / float64(people))
	average := 3.99
	fmt.Println(int(average), total%people)

	var small uint8 = 250
	small += 10
	fmt.Println(small)
}
```

Output:
```text
3
3.5
3 1
4
```

Dividing two whole numbers cuts off the rest. `int(average)` cuts too and does not round. The operator `%` gives the rest of a division. And `uint8` holds only 0 to 255, so adding 10 to 250 starts again at zero. This **overflow** gives no error, so choose a type that is large enough. For money, use whole cents in an `int64` and not `float64`, because decimal fractions such as 0.1 cannot be stored exactly.

### Constants

`const` names a value that is known when the program is compiled.

```go
package main

import "fmt"

const timeoutSeconds = 30

type Level int

const (
	Debug Level = iota // 0
	Info               // 1
	Error              // 2
)

func main() {
	var limit float64 = timeoutSeconds
	fmt.Println(limit/4, Info, Error)
}
```

Output:
```text
7.5 1 2
```

A constant without a type is **untyped**: it takes the type that the place needs. That is why `timeoutSeconds` can become a `float64` without a conversion.

`iota` counts the lines of a `const` block, starting at zero. Together with a type of your own, it makes a list of named values. If zero should mean "not set", start with `_ = iota` or name the first value `Unknown`, so a forgotten value is not taken for `Debug`.

### Shadowing

A `:=` inside an inner block creates a **new** variable, even if one with the same name exists outside.

```go
package main

import "fmt"

func main() {
	limit := 10
	if limit > 5 {
		limit := 99 // a new variable, only for this block
		fmt.Println("inside:", limit)
	}
	fmt.Println("outside:", limit)
}
```

Output:
```text
inside: 99
outside: 10
```

This is called **shadowing**. It is legal, and it causes real bugs, most often with `err`. If you mean the outer variable, write `=`.

### Exercise

An order has 3 items at 249 cents each and a discount of 10 percent, rounded down to whole cents. Calculate the discount and the total with whole numbers. The result is a discount of 74 and a total of 673.

### Solution

```go
package main

import "fmt"

func main() {
	const percent = 10
	items, cents := 3, 249

	sum := items * cents
	discount := sum * percent / 100
	fmt.Println(discount, sum-discount)
}
```

Output:
```text
74 673
```

Multiply first and divide last. With `sum * (percent / 100)`, the part in parentheses would be 0, because 10 divided by 100 in whole numbers is 0.

### Key points

- `:=` declares and assigns inside functions, `var` declares with the zero value, and `=` only assigns.
- Every type has a zero value, so no variable is ever undefined.
- Number types are never mixed or converted silently, but overflow gives no error.
- `iota` numbers a list of constants from zero.
- A `:=` in an inner block can hide an outer variable.

### Questions

Question: What is a zero value, and why does Go have it?
Answer: It is the value that a variable gets when you give none, such as 0, false, an empty string or nil. So a variable is always in a known state, and types can be designed to work without a setup step.

Question: You assign to a variable with := inside an if block, but the outer variable does not change. Why?
Answer: The := declared a new variable with the same name that exists only in the inner block. This is called shadowing. Use = to assign to the outer variable.

Question: Why can you write `var x float64 = limit` when limit is `const limit = 30`, but not when limit is an int variable?
Answer: An untyped constant has no fixed type and takes the type that the context needs, if the value fits. A variable has the type int, and Go does not convert between number types without an explicit conversion.

## Conditions and loops
Go has one kind of loop and few forms of conditions. That makes code from different people look alike.

### if

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	for _, text := range []string{"42", "tea"} {
		if n, err := strconv.Atoi(text); err != nil {
			fmt.Println(text, "is not a number")
		} else if n > 10 {
			fmt.Println(n, "is large")
		}
	}
}
```

Output:
```text
42 is large
tea is not a number
```

There are no parentheses around the condition, and the braces are always required. The condition must be a `bool`. A number or a string is never "truthy", so you write `if count != 0` and `if name != ""`.

An `if` may start with a short statement and a semicolon. The variables `n` and `err` exist only in this `if` and its `else` branches, which keeps names out of the rest of the function.

Most Go code avoids `else` after an error. It handles the bad case, returns, and goes on without extra nesting.

### for is the only loop

```go
package main

import "fmt"

func main() {
	sum := 0
	for i := 1; i <= 3; i++ { // start; condition; step
		sum += i
	}

	n := 100
	for n > 10 { // like "while" in other languages
		n /= 3
	}

	tries := 0
	for { // endless, until break or return
		tries++
		if tries == 5 {
			break
		}
	}

	for i := range 3 { // 0, 1, 2
		fmt.Print(i, " ")
	}
	fmt.Println(sum, n, tries)
}
```

Output:
```text
0 1 2 6 3 5
```

`break` leaves the loop, and `continue` jumps to the next round. `i++` is a statement and not an expression, so `x = i++` does not exist.

### range

`range` goes through a collection. What it gives depends on the type:

| Range over | First value | Second value |
|---|---|---|
| slice, array | index | copy of the item |
| string | byte position | rune |
| map | key | value |
| channel | the received value | none |
| whole number `n` | 0 to n-1 | none |
| iterator function | depends on the function | depends on the function |

Leave out what you do not need: `for i := range items` gives only the index, and `for _, item := range items` only the item.

The item is a **copy**. Changing it does not change the slice:

```go
package main

import "fmt"

func main() {
	prices := []int{10, 20}
	for _, price := range prices {
		price *= 2 // changes only the copy
	}
	fmt.Println(prices)

	for i := range prices {
		prices[i] *= 2
	}
	fmt.Println(prices)
}
```

Output:
```text
[10 20]
[20 40]
```

Since Go 1.22, each round of a loop has its own loop variable. In older code, all functions created in a loop shared one variable, and you may still see the line `item := item` that worked around it.

### switch

```go
package main

import "fmt"

func shipping(country string, weight int) string {
	switch country {
	case "NO", "SE", "DK":
		return "2 days"
	case "DE":
		return "3 days"
	}
	switch {
	case weight > 1000:
		return "by ship"
	case weight > 10:
		return "by truck"
	default:
		return "by air"
	}
}

func main() {
	fmt.Println(shipping("SE", 1), "/", shipping("BR", 50))
}
```

Output:
```text
2 days / by truck
```

Each case ends by itself, so there is no `break` to forget. One case may list several values. If you really want to go on into the next case, write `fallthrough`, which is rare. A `switch` without a value is a clean way to write a chain of `if` and `else if`.

### Leaving nested loops

Inside a `switch` or a `select`, `break` leaves only that `switch`, not the loop around it. Use a **label**:

```go
package main

import "fmt"

func main() {
	grid := [][]int{{1, 2}, {3, 4}}
search:
	for row, line := range grid {
		for column, value := range line {
			if value == 3 {
				fmt.Println("found at", row, column)
				break search
			}
		}
	}
}
```

Output:
```text
found at 1 0
```

Often a small function with a `return` is even clearer.

### Exercise

Print the numbers from 1 to 15, but `fizz` for multiples of 3, `buzz` for multiples of 5, and `fizzbuzz` for both, all on one line with spaces.

### Solution

```go
package main

import "fmt"

func word(n int) string {
	switch {
	case n%15 == 0:
		return "fizzbuzz"
	case n%3 == 0:
		return "fizz"
	case n%5 == 0:
		return "buzz"
	}
	return fmt.Sprint(n)
}

func main() {
	for n := 1; n <= 15; n++ {
		fmt.Print(word(n), " ")
	}
	fmt.Println()
}
```

Output:
```text
1 2 fizz 4 buzz fizz 7 8 fizz buzz 11 fizz 13 14 fizzbuzz
```

The cases are tried from top to bottom, so the strictest one, 15, must stand first.

### Key points

- Conditions must be `bool`, and an `if` can start with a short statement whose variables stay inside.
- `for` covers counting, while and endless loops, and `range` goes through collections.
- `range` gives a copy of each item, so write through the index to change a slice.
- A `switch` case ends by itself, and `break` inside it does not leave a surrounding loop.

### Questions

Question: You change the loop variable in `for _, user := range users`, and the slice stays the same. Why?
Answer: range copies each item into the loop variable. The change goes to the copy. Use the index, as in `users[i].Name = ...`, or store pointers in the slice.

Question: What changed with loop variables in Go 1.22?
Answer: Each round now has its own variable. Before that, one variable was shared by all rounds, so a goroutine or closure started in a loop often saw the last value. The new behavior applies to modules whose go.mod names Go 1.22 or later.

Question: A break inside a switch does not end the surrounding for loop. What do you do?
Answer: break leaves the innermost for, switch or select. Put a label on the loop and write `break label`, or move the loop into a function and return.

## Functions, several results and closures
A function in Go states the type of each parameter and of each result. It may return more than one value, and this feature shapes the whole language.

```go
package main

import (
	"errors"
	"fmt"
)

func divide(total, people int) (int, error) {
	if people == 0 {
		return 0, errors.New("nobody to share with")
	}
	return total / people, nil
}

func main() {
	share, err := divide(90, 4)
	fmt.Println(share, err)

	_, err = divide(90, 0)
	fmt.Println(err)
}
```

Output:
```text
22 <nil>
nobody to share with
```

`total, people int` is short for two `int` parameters. The results stand after the parentheses, and two or more need parentheses of their own. The pair "value and error" is the normal way in Go to say that something can fail. `nil` as error means that all went well.

The caller must take all results or none. `_`, the **blank identifier**, throws one away. Do this with an error only when you can say why the error does not matter.

### Arguments are copied

Go always passes a copy of the value. For a number or a struct, the function works on its own copy, and the caller sees no change. To let a function change something, pass a pointer, which you meet in the next chapter.

```go
package main

import "fmt"

func addOne(n int) { n++ }

func addOneTo(n *int) { *n++ }

func main() {
	count := 1
	addOne(count)
	fmt.Println(count)
	addOneTo(&count)
	fmt.Println(count)
}
```

Output:
```text
1
2
```

`&count` is the address of `count`, and `*n` is the value at that address.

### Any number of arguments

`...` before the type of the last parameter accepts any number of values. Inside, they are a slice. To pass a slice that you already have, put `...` after it.

```go
package main

import "fmt"

func sum(values ...int) int {
	total := 0
	for _, value := range values {
		total += value
	}
	return total
}

func main() {
	week := []int{5, 6, 7}
	fmt.Println(sum(), sum(1, 2), sum(week...))
}
```

Output:
```text
0 3 18
```

Go has no default values for parameters and no two functions with the same name in a package. For many options, pass a struct: fields that the caller leaves out have their zero value.

### Functions are values

You can store a function in a variable, pass it on, and return it. A function that uses variables from around it is a **closure**. It keeps those variables alive.

```go
package main

import "fmt"

func counter() func() int {
	count := 0
	return func() int {
		count++
		return count
	}
}

func apply(values []int, change func(int) int) []int {
	result := make([]int, 0, len(values))
	for _, value := range values {
		result = append(result, change(value))
	}
	return result
}

func main() {
	next, other := counter(), counter()
	next()
	fmt.Println(next(), other())

	rate := 3
	fmt.Println(apply([]int{1, 2}, func(n int) int { return n * rate }))
}
```

Output:
```text
2 1
[3 6]
```

`counter` has ended when `next` runs, but `count` still exists, because the returned function uses it. Each call of `counter` makes a new `count`. A closure sees the variable itself, not a copy of it: if `rate` changes later, the closure uses the new value.

### Named results

Results can have names. They are then variables that start at their zero value, and a `return` without values sends them back:

```go
package main

import "fmt"

func split(total int) (half, rest int) {
	half = total / 2
	rest = total - half
	return half, rest
}

func main() {
	fmt.Println(split(7))
}
```

Output:
```text
3 4
```

The names are good documentation when two results have the same type. A bare `return` is hard to follow in a long function, so write the values. Later you will see one case where a named result is necessary: changing the error in a deferred function.

### Exercise

Write `minMax(first int, rest ...int) (min, max int)`. `minMax(4, 9, 2)` gives 2 and 9. Why is there a separate first parameter?

### Solution

```go
package main

import "fmt"

func minMax(first int, rest ...int) (lowest, highest int) {
	lowest, highest = first, first
	for _, value := range rest {
		lowest = min(lowest, value)
		highest = max(highest, value)
	}
	return lowest, highest
}

func main() {
	fmt.Println(minMax(4, 9, 2))
	fmt.Println(minMax(7))
}
```

Output:
```text
2 9
7 7
```

With `first`, a call without any number does not compile, so there is no empty case to handle. `min` and `max` are built-in functions, and that is why the results have other names here.

### Key points

- Functions can return several values, and the last one is usually an `error`.
- Arguments are copied, so a function needs a pointer to change the caller's variable.
- `...T` collects arguments into a slice, and `slice...` spreads one.
- A closure keeps the variables around it alive and sees their current value.

### Questions

Question: How does Go pass arguments, by value or by reference?
Answer: Always by value: the parameter is a copy. If the value is a pointer, a slice or a map, the copy still refers to the same underlying data, so the function can change that data. It cannot make the caller's variable point to something else.

Question: What is a closure?
Answer: A function together with the variables from its surroundings that it uses. The variables live as long as the function does. Closures are used for counters, for callbacks and for wrapping handlers with settings.

Question: How do you give a Go function optional settings?
Answer: Go has no default parameters. Pass an options struct whose zero values mean the defaults, or use functional options, which are functions that change a settings struct. For two or three settings the struct is simpler.

## Strings, bytes and runes
Text seems simple until someone types `é` or an emoji. In Go, a **string** is a sequence of **bytes** that cannot be changed. By convention, the bytes are UTF-8, an encoding in which plain English letters take one byte and other characters take two to four.

```go
package main

import "fmt"

func main() {
	word := "café"
	fmt.Println(len(word), len([]rune(word)))
	fmt.Println(word[0], string(word[0]))

	for position, char := range word {
		fmt.Print(position, ":", string(char), " ")
	}
	fmt.Println()
}
```

Output:
```text
5 4
99 c
0:c 1:a 2:f 3:é
```

- `len(word)` counts bytes. The `é` takes two, so the result is 5.
- `word[0]` is a byte, that is, a number. `string(word[0])` turns it into text.
- `range` over a string decodes the characters. Each one is a **rune**, a number that stands for a Unicode character. The position jumps where a character needs more than one byte.
- `[]rune(word)` makes a slice of characters, which you need when you want the third character or want to cut by characters.

So never cut text with `word[:n]` unless you know that it is plain ASCII. You could cut a character in half.

### Strings do not change

There is no `word[0] = 'C'`. Every change makes a new string. That is safe and cheap to share, but it has a price in loops: adding to a string again and again copies the whole text each time. Use a `strings.Builder`:

```go
package main

import (
	"fmt"
	"strings"
)

func list(items []string) string {
	var out strings.Builder
	for i, item := range items {
		if i > 0 {
			out.WriteString(", ")
		}
		fmt.Fprintf(&out, "%d. %s", i+1, item)
	}
	return out.String()
}

func main() {
	fmt.Println(list([]string{"pen", "ink"}))
}
```

Output:
```text
1. pen, 2. ink
```

### Useful functions

| Function | Result |
|---|---|
| `strings.Contains(s, "x")` | is it in there? |
| `strings.HasPrefix`, `HasSuffix` | starts or ends with |
| `strings.Split(s, ",")`, `strings.Join(list, ",")` | text to list and back |
| `strings.Fields(s)` | split at any white space |
| `strings.TrimSpace(s)` | remove space at both ends |
| `strings.Cut(s, "=")` | before, after, and whether it was found |
| `strings.ReplaceAll(s, old, new)` | replace everywhere |
| `strings.EqualFold(a, b)` | compare without regard to case |
| `strconv.Atoi(s)`, `strconv.Itoa(n)` | text to `int` and back |
| `strconv.ParseFloat(s, 64)` | text to a decimal number |

`string(65)` is a trap: it gives `"A"`, the character with number 65, and not `"65"`. For that, use `strconv.Itoa`. `go vet` warns about it.

### Formatting

`fmt.Printf` prints with a pattern, and `fmt.Sprintf` returns the text. The placeholders are called **verbs**.

| Verb | Meaning |
|---|---|
| `%v` | the value in its default form |
| `%+v` | a struct with its field names |
| `%#v` | the value in Go syntax |
| `%T` | the type |
| `%d` | a whole number, `%05d` with zeros in front |
| `%.2f` | a decimal number with two places |
| `%s`, `%q` | text, and text in quotes |
| `%x` | hexadecimal |
| `%-10s`, `%10s` | ten places wide, left or right |
| `%w` | wrap an error, only in `fmt.Errorf` |

```go
package main

import "fmt"

type Item struct {
	Name  string
	Price float64
}

func main() {
	item := Item{"pen", 2.5}
	fmt.Printf("%v | %+v | %T\n", item, item, item)
	fmt.Printf("%-6s|%6.2f|%q\n", item.Name, item.Price, "a\tb")
}
```

Output:
```text
{pen 2.5} | {Name:pen Price:2.5} | main.Item
pen   |  2.50|"a\tb"
```

`%q` shows hidden characters, which helps when you search for a stray space.

Text over several lines goes between backquotes. There, a backslash has no special meaning, which is good for patterns and JSON examples.

### Exercise

Write `reverse(text string) string` that works for `"café"`. The result is `éfac`.

### Solution

```go
package main

import (
	"fmt"
	"slices"
)

func reverse(text string) string {
	runes := []rune(text)
	slices.Reverse(runes)
	return string(runes)
}

func main() {
	fmt.Println(reverse("café"))
}
```

Output:
```text
éfac
```

Reversing bytes would tear the two bytes of `é` apart. Reversing runes is right for most text. Some characters are built from several runes, for example a letter followed by a separate accent, and for those you need a package that knows about such groups.

### Key points

- A string is an unchangeable sequence of bytes, usually in UTF-8, and `len` counts bytes.
- `range` over a string gives runes, and indexing gives bytes.
- Build long text with `strings.Builder`, not with `+=` in a loop.
- Convert numbers with `strconv`, because `string(65)` is a character.

### Questions

Question: What is the difference between a byte and a rune?
Answer: A byte is 8 bits, one unit of the stored text. A rune is a Unicode code point, a number for a character. In UTF-8 a rune takes one to four bytes, so counting bytes and counting characters give different results.

Question: Why is `s += part` slow in a long loop?
Answer: Strings cannot change, so each step allocates a new string and copies everything so far. The cost grows with the square of the length. A strings.Builder grows its buffer in larger steps and copies much less.

Question: How do you get the first three characters of a text safely?
Answer: Convert it to a slice of runes, check its length, and convert the first three back to a string. Cutting the string by index works on bytes and can split a character.
