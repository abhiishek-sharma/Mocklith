---
title: Methods, interfaces and errors
level: basic
---

## Methods, receivers and embedding
A **method** is a function that belongs to a type. It has an extra parameter in front of its name, the **receiver**.

```go
package main

import "fmt"

type Account struct {
	owner   string
	balance int
}

func (a *Account) Deposit(amount int) {
	a.balance += amount
}

func (a Account) Summary() string {
	return fmt.Sprintf("%s has %d", a.owner, a.balance)
}

func main() {
	account := Account{owner: "Mina"}
	account.Deposit(50)
	fmt.Println(account.Summary())
}
```

Output:
```text
Mina has 50
```

Go has no classes. You can declare methods on any type that you define in the same package, also on types that are not structs. By habit, the receiver has a short name of one or two letters, the same in every method. The names `this` and `self` are not used.

### Pointer or value receiver

`Deposit` has a **pointer receiver**, so it works on the original. `Summary` has a **value receiver** and works on a copy. With a value receiver, `Deposit` would change the copy, and the deposit would be lost without any error.

You call both in the same way. For `account.Deposit(50)`, Go takes the address for you, because `account` is a variable.

Use a pointer receiver when

- the method changes the value,
- the struct is large, or
- it contains something that must not be copied, such as a mutex.

If one method of a type needs a pointer, give all of them one. Mixed receivers confuse readers, and they lead to the next rule.

### Method sets

Which methods a type has matters when you use interfaces, which the next lesson explains.

| You hold | Methods that count for an interface |
|---|---|
| a value of type `T` | those with a value receiver |
| a pointer `*T` | those with a value or a pointer receiver |

So `&account` fits an interface that asks for `Deposit`, and plain `account` does not. The reason is that an interface holds a copy of the value, and a change to that hidden copy would be useless.

### Types with one value

A type of your own can be based on any other type. That gives meaning and a place for methods:

```go
package main

import "fmt"

type Celsius float64

func (c Celsius) Fahrenheit() float64 {
	return float64(c)*9/5 + 32
}

type Names []string

func (n Names) Longest() string {
	longest := ""
	for _, name := range n {
		if len(name) > len(longest) {
			longest = name
		}
	}
	return longest
}

func main() {
	fmt.Println(Celsius(20).Fahrenheit())
	fmt.Println(Names{"Mina", "Leonora"}.Longest())
}
```

Output:
```text
68
Leonora
```

`Celsius` and `float64` are different types, so you cannot pass one for the other by accident. You convert on purpose, with `Celsius(20)`.

If a type has a method `String() string`, the `fmt` functions use it for printing. That is a good way to give statuses and ids a readable form.

### Embedding

Go has no inheritance. To reuse fields and methods, put one type inside another without a field name. This is **embedding**.

```go
package main

import "fmt"

type Base struct{ ID int }

func (b Base) Label() string { return fmt.Sprintf("#%d", b.ID) }

type Order struct {
	Base
	Total int
}

type Special struct{ Base }

func (s Special) Label() string { return "special " + s.Base.Label() }

func main() {
	order := Order{Base: Base{ID: 7}, Total: 90}
	fmt.Println(order.ID, order.Label())
	fmt.Println(Special{Base{ID: 8}}.Label())
}
```

Output:
```text
7 #7
special #8
```

The fields and methods of `Base` can be used directly on `Order`. They are **promoted**. If the outer type has a method with the same name, that one is used, and the inner one is still reachable through `s.Base`.

This is not inheritance. An `Order` **has** a `Base`, and it cannot be passed where a `Base` is expected. The methods of `Base` know nothing about `Order`, so they never call its methods. Embed a type when the outer one should really offer all methods of the inner one. In an exported struct, think twice: embedding a `sync.Mutex` gives every user your `Lock` method.

### Exercise

Write a type `Stack` based on `[]int` with `Push(value int)` and `Pop() (int, bool)`. `Pop` returns `false` when the stack is empty. After pushing 1 and 2, the first pop gives `2 true`.

### Solution

```go
package main

import "fmt"

type Stack []int

func (s *Stack) Push(value int) { *s = append(*s, value) }

func (s *Stack) Pop() (int, bool) {
	old := *s
	if len(old) == 0 {
		return 0, false
	}
	*s = old[:len(old)-1]
	return old[len(old)-1], true
}

func main() {
	var stack Stack
	stack.Push(1)
	stack.Push(2)
	fmt.Println(stack.Pop())
	fmt.Println(stack.Pop())
	fmt.Println(stack.Pop())
}
```

Output:
```text
2 true
1 true
0 false
```

Both methods change the length of the slice, so they need a pointer receiver. The zero value `var stack Stack` works at once, because `append` accepts a nil slice.

### Key points

- A method is a function with a receiver, and any type that you define can have methods.
- A value receiver works on a copy, and a pointer receiver works on the original.
- Methods with pointer receivers count for an interface only if you hold a pointer.
- Embedding promotes fields and methods, but it is not inheritance.

### Questions

Question: A method changes a field, but the change is gone after the call. What is the likely cause?
Answer: The method has a value receiver, so it changed a copy of the struct. Give it a pointer receiver so that it works on the caller's value.

Question: Why does `Counter` not satisfy an interface when its method has the receiver `*Counter`?
Answer: The method set of a plain value contains only methods with value receivers. An interface stores a copy, and a method that wants to change the original could not do so. Store a pointer in the interface instead.

Question: How does embedding differ from inheritance?
Answer: The outer type gets the fields and methods of the inner one, but it is not a kind of the inner type and cannot replace it as an argument. Inner methods do not know about the outer type, so nothing is overridden from below. Shared behavior is expressed with interfaces.

## Interfaces
A function that writes a report should not care whether it writes to a file, to a network connection or to memory. It only needs something that can take bytes. An **interface** describes such an ability as a list of methods.

```go
package main

import "fmt"

type Notifier interface {
	Send(to, text string) error
}

type Mail struct{ from string }

func (m Mail) Send(to, text string) error {
	fmt.Printf("mail from %s to %s: %s\n", m.from, to, text)
	return nil
}

type Log struct{ lines []string }

func (l *Log) Send(to, text string) error {
	l.lines = append(l.lines, to+": "+text)
	return nil
}

func welcome(n Notifier, name string) error {
	return n.Send(name, "welcome")
}

func main() {
	memory := &Log{}
	welcome(Mail{from: "shop"}, "Mina")
	welcome(memory, "Omar")
	fmt.Println(memory.lines)
}
```

Output:
```text
mail from shop to Mina: welcome
[Omar: welcome]
```

`Mail` and `Log` never mention `Notifier`. A type satisfies an interface by having its methods, and the compiler checks that where you use it. There is no keyword like `implements`. `Log` needs `&`, because its method has a pointer receiver.

The example also shows the most practical benefit: a test can pass `*Log` and look at what was sent, and no mail goes out.

### Keep them small, and declare them where they are used

The best known interfaces have one method:

| Interface | Method | Meaning |
|---|---|---|
| `error` | `Error() string` | something went wrong |
| `fmt.Stringer` | `String() string` | can describe itself |
| `io.Reader` | `Read(p []byte) (int, error)` | a source of bytes |
| `io.Writer` | `Write(p []byte) (int, error)` | a place for bytes |
| `http.Handler` | `ServeHTTP(w, r)` | answers a request |

The larger an interface is, the fewer types fit, and the more a fake needs. Because types need not name the interface, the package that **uses** a behavior can declare exactly the methods it needs. The package that provides the type stays free of it. In short: accept interfaces, return concrete types.

Do not create an interface for every struct. As long as there is one implementation and no test needs a second, use the struct. An interface is easy to add later, since nothing has to change in the type.

### Combine and check

Interfaces can be built from others:

```go
package main

import (
	"fmt"
	"io"
	"os"
	"strings"
)

type ReadWriter interface {
	io.Reader
	io.Writer
}

var _ ReadWriter = (*os.File)(nil) // checked by the compiler

func shout(w io.Writer, r io.Reader) error {
	data, err := io.ReadAll(r)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintln(w, strings.ToUpper(string(data)))
	return err
}

func main() {
	shout(os.Stdout, strings.NewReader("quiet text"))
}
```

Output:
```text
QUIET TEXT
```

The line with `var _` creates nothing useful at run time. It asks the compiler to prove that `*os.File` fits the interface. Write such a line when a type is meant to satisfy an interface, so that a changed method is reported there.

### any

`any` is another name for `interface{}`, the interface without methods. Every type satisfies it, so an `any` value can hold everything, and you can do almost nothing with it until you find out what it is. `fmt.Println` takes `any`, because it can print all types. In your own code it is mostly a sign that a generic function or a proper interface is missing.

### What an interface value contains

An interface value has two parts: the **type** of what is inside, and the **value** itself. A call through an interface looks up the method of that type at run time. This costs a little more than a direct call, which matters only in very hot loops.

### Exercise

Write an interface `Shape` with `Area() float64`, the types `Square` and `Rect`, and `largest(shapes []Shape) Shape`. For a square of side 3 and a rectangle of 2 by 6, print the area of the largest, which is 12.

### Solution

```go
package main

import "fmt"

type Shape interface{ Area() float64 }

type Square struct{ Side float64 }

type Rect struct{ Width, Height float64 }

func (s Square) Area() float64 { return s.Side * s.Side }

func (r Rect) Area() float64 { return r.Width * r.Height }

func largest(shapes []Shape) Shape {
	var best Shape
	for _, shape := range shapes {
		if best == nil || shape.Area() > best.Area() {
			best = shape
		}
	}
	return best
}

func main() {
	fmt.Println(largest([]Shape{Square{3}, Rect{2, 6}}).Area())
}
```

Output:
```text
12
```

`var best Shape` starts as nil, which means "nothing seen yet". For an empty list the function returns nil, and a caller must check that before it calls a method.

### Key points

- A type satisfies an interface by having its methods, with no declaration.
- Small interfaces, declared by the package that uses them, are the most useful.
- Accept interfaces and return concrete types.
- An interface value holds a type and a value.

### Questions

Question: How does a type implement an interface in Go?
Answer: By having all methods of the interface with the same signatures. Nothing is declared. The compiler checks it where a value is assigned to the interface, so even types from other packages can satisfy an interface that you write later.

Question: What does "accept interfaces, return structs" mean?
Answer: A function should ask only for the behavior it needs, so callers can pass many types, also fakes in tests. It should return a concrete type, so callers can use everything that it offers and methods can be added without breaking anyone.

Question: Where should an interface be declared, next to the type or next to the user?
Answer: Usually in the package that uses it. That package knows which methods it needs, and the interface stays small. The implementing package does not need to know it. Exceptions are general interfaces such as io.Reader that many packages share.

## Type assertions, type switches and the nil trap
When a value travels as an interface, its concrete type is hidden. Sometimes you need it back.

### Type assertion

`value.(T)` asks for the concrete type `T`:

```go
package main

import "fmt"

func main() {
	var value any = "tea"

	text, ok := value.(string)
	fmt.Println(text, ok)

	number, ok := value.(int)
	fmt.Println(number, ok)
}
```

Output:
```text
tea true
0 false
```

With two results, a wrong guess gives the zero value and `false`. With one result, `number := value.(int)`, a wrong guess panics. Use the short form only when another type would be a bug.

`T` may also be an interface. Then the question is "does it have these methods too?". Libraries use this for optional abilities: "if this writer can also flush, flush it".

### Type switch

For several possible types, use a `switch` with `.(type)`:

```go
package main

import "fmt"

func describe(value any) string {
	switch v := value.(type) {
	case nil:
		return "nothing"
	case int, int64:
		return fmt.Sprintf("whole number %v", v)
	case string:
		return fmt.Sprintf("text of %d bytes", len(v))
	case error:
		return "problem: " + v.Error()
	case fmt.Stringer:
		return v.String()
	default:
		return fmt.Sprintf("%T is not supported", v)
	}
}

func main() {
	for _, value := range []any{nil, 7, "tea", fmt.Errorf("no ink"), 2.5} {
		fmt.Println(describe(value))
	}
}
```

Output:
```text
nothing
whole number 7
text of 3 bytes
problem: no ink
float64 is not supported
```

In a case with one type, `v` has that type, so `len(v)` works for the string. In a case with several types, `v` keeps the type of the original value, here `any`.

If you find yourself writing the same type switch in many places, the types probably should have a method instead. A new type then needs one new method, and not a change in ten switches.

### The nil trap

This is the most famous trap of the language. Read the program and guess the output before you look.

```go
package main

import "fmt"

type InputError struct{ Field string }

func (e *InputError) Error() string { return "bad " + e.Field }

func checkBadly(age int) error {
	var problem *InputError
	if age < 0 {
		problem = &InputError{Field: "age"}
	}
	return problem
}

func check(age int) error {
	if age < 0 {
		return &InputError{Field: "age"}
	}
	return nil
}

func main() {
	fmt.Println(checkBadly(5) == nil)
	fmt.Println(check(5) == nil)
	fmt.Println(check(-1))
}
```

Output:
```text
false
true
bad age
```

`checkBadly(5)` found no problem, and yet its result is not nil. Remember that an interface value has two parts, a type and a value. It equals `nil` only when **both** are empty.

| Return statement | Type part | Value part | `== nil` |
|---|---|---|---|
| `return nil` | empty | empty | true |
| `return problem` with a nil pointer | `*InputError` | nil | false |

The pointer was nil, but putting it into the `error` interface filled the type part. The caller sees an error that is not nil, and calling a method on it may crash.

Two rules keep you safe. Declare variables as `error`, not as a pointer to your own error type. And on success, write `return nil` literally.

The same trap appears when you assign a nil pointer to any interface variable, for example an optional logger: `if s.logger != nil` is true for a nil `*FileLogger` that was put into the field.

### Comparing interface values

Two interface values are equal when their types are the same and their values are equal. If the value inside cannot be compared, for example a slice in an `any`, `==` compiles and panics at run time.

### Exercise

Write `total(values []any) (sum int, skipped int)`. It adds up all values of type `int` and counts the rest. A `string` that contains a number, such as `"4"`, counts as a number too. `[1 "4" "x" true]` gives 5 and 2.

### Solution

```go
package main

import (
	"fmt"
	"strconv"
)

func total(values []any) (sum, skipped int) {
	for _, value := range values {
		switch v := value.(type) {
		case int:
			sum += v
		case string:
			number, err := strconv.Atoi(v)
			if err != nil {
				skipped++
				continue
			}
			sum += number
		default:
			skipped++
		}
	}
	return sum, skipped
}

func main() {
	fmt.Println(total([]any{1, "4", "x", true}))
}
```

Output:
```text
5 2
```

`continue` inside the switch goes on with the next round of the loop, because `continue` belongs to loops only. `break` would leave just the switch.

### Key points

- `v, ok := x.(T)` asks for a concrete type safely, and the form with one result can panic.
- A type switch gives `v` the right type in each case with a single type.
- An interface is nil only if both its type and its value are empty.
- Return a literal `nil` for success, never a nil pointer of your own error type.

### Questions

Question: A function returns a nil *InputError as an error, and the caller's err != nil check is true. Why?
Answer: The interface holds a type and a value. Here the type is *InputError and only the value is nil, so the interface as a whole is not nil. Return a plain nil when there is no error.

Question: What is the difference between `x.(T)` with one result and with two?
Answer: With one result, the program panics if x does not hold a T. With two, the second result is false and the first is the zero value. Use the two result form unless another type would be a programming mistake.

Question: When is a type switch a sign of a design problem?
Answer: When the same list of types is checked in several places. Each new type then needs changes everywhere. A method in an interface puts the behavior next to the type. Type switches are fine at borders, such as formatting or decoding unknown data.

## Errors as values
Files are missing, networks fail, users type nonsense. In Go, a failure is a normal value that a function returns. The type `error` is an interface with one method, `Error() string`, and `nil` means that all is well.

```go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

func find(id int) (string, error) {
	if id != 1 {
		return "", ErrNotFound
	}
	return "Mina", nil
}

func load(id int) (string, error) {
	name, err := find(id)
	if err != nil {
		return "", fmt.Errorf("load user %d: %w", id, err)
	}
	return name, nil
}

func main() {
	_, err := load(7)
	fmt.Println(err)
	fmt.Println(err == ErrNotFound, errors.Is(err, ErrNotFound))
}
```

Output:
```text
load user 7: not found
false true
```

The block `if err != nil` appears everywhere in Go. It is a lot of typing, and it has a purpose: every place that can fail is visible, and each one gets a decision. You have four choices: handle the error, return it with context, retry, or stop the program (only in `main`).

### Wrap with context

"not found" alone does not help at three in the morning. `fmt.Errorf` with `%w` **wraps** the error: it adds text in front and keeps the original inside. Each level says what it was trying to do, so the final message reads like a path: `load user 7: not found`.

Good messages start with a small letter, have no period at the end, and do not begin with "failed to" or "error", since several of them are joined.

### Is and As

After wrapping, the error is a new value, so `==` fails. Two functions look through the whole chain.

- `errors.Is(err, target)` asks: is this known error somewhere in the chain? Use it with **sentinel errors**, package variables such as `ErrNotFound`, `io.EOF` or `os.ErrNotExist`.
- `errors.As(err, &target)` asks: is there an error of this type in the chain? It then fills `target`, so you can read its fields.

```go
package main

import (
	"errors"
	"fmt"
	"os"
)

type StatusError struct {
	Code int
	URL  string
}

func (e *StatusError) Error() string {
	return fmt.Sprintf("%s answered %d", e.URL, e.Code)
}

func fetch(url string) error {
	return fmt.Errorf("sync prices: %w", &StatusError{Code: 503, URL: url})
}

func main() {
	err := fetch("/prices")
	var status *StatusError
	if errors.As(err, &status) && status.Code >= 500 {
		fmt.Println("try again later:", status.URL)
	}

	_, err = os.Open("/no/such/file")
	fmt.Println(errors.Is(err, os.ErrNotExist))
}
```

Output:
```text
try again later: /prices
true
```

`errors.As` needs a pointer to a variable of the wanted type, here `**StatusError`, which is why there is an `&`. Go 1.26 added a shorter form, `status, ok := errors.AsType[*StatusError](err)`.

### Which kind of error?

| Situation | Use |
|---|---|
| Nobody needs to react to this case | `fmt.Errorf("...")` |
| Callers check for one known case | a sentinel, `var ErrX = errors.New(...)` |
| Callers need details such as a code or a field | your own type with an `Error` method |

A sentinel or an exported type becomes part of your API: callers will depend on it. If you wrap a database error with `%w`, callers can check for it, and then you cannot change the database without breaking them. Use `%v` in place of `%w` when you want to keep the text and hide the original.

### Several errors at once

`errors.Join(err1, err2)` makes one error out of several and ignores nil ones. It fits validation, where the user wants to see all problems and not only the first. `errors.Is` and `errors.As` look into joined errors too.

### Habits that hurt

- **Ignoring:** `value, _ := parse(text)` hides the failure, and the zero value travels on.
- **Log and return:** the same failure then appears three times in the log. Do one of the two. Usually you return it, and the top level logs it once.
- **Comparing text:** `strings.Contains(err.Error(), "not found")` breaks when somebody improves the wording.

### Exercise

Write `validate(name string, age int) error`, which reports all problems at once: `name is empty` and `age is negative`. For a valid pair it returns nil. Show both cases.

### Solution

```go
package main

import (
	"errors"
	"fmt"
)

func validate(name string, age int) error {
	var problems []error
	if name == "" {
		problems = append(problems, errors.New("name is empty"))
	}
	if age < 0 {
		problems = append(problems, errors.New("age is negative"))
	}
	return errors.Join(problems...)
}

func main() {
	fmt.Println(validate("", -1))
	fmt.Println(validate("Mina", 31) == nil)
}
```

Output:
```text
name is empty
age is negative
true
```

`errors.Join` returns nil when there is nothing to join, so no extra check is needed at the end.

### Key points

- Errors are returned values, and `nil` means success.
- Wrap with `fmt.Errorf("doing x: %w", err)`, so the message tells the path and the cause stays inside.
- `errors.Is` finds a known error in the chain, and `errors.As` finds an error of a type.
- Handle an error or return it, but do not log it and return it.

### Questions

Question: Why should you use errors.Is instead of == to check for a known error?
Answer: The error may have been wrapped with extra context on its way up, so it is no longer the same value. errors.Is looks through the whole chain of wrapped errors.

Question: What is the difference between %w and %v in fmt.Errorf?
Answer: Both put the text of the error into the message. %w also keeps the original error inside, so Is and As can find it. %v drops it, which is right when you do not want callers to depend on an inner detail.

Question: When do you write your own error type?
Answer: When callers need more than a yes or no, for example an HTTP status, the name of a field or whether a retry makes sense. For one known case without details, a sentinel error is enough.

Question: What do you say to someone who finds `if err != nil` too repetitive?
Answer: It is repetitive, but each failure is visible and gets a decision with context. You can reduce it with small helper functions, or with types that remember the first error and are checked once at the end, as bufio.Scanner does.

## defer, panic and recover
A function opens a file, and then it has five places where it may return. Each one would have to close the file. **defer** solves this: it registers a call that runs when the surrounding function ends, whatever the reason.

```go
package main

import (
	"fmt"
	"os"
)

func firstBytes(path string, count int) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()

	data := make([]byte, count)
	n, err := file.Read(data)
	if err != nil {
		return "", err
	}
	return string(data[:n]), nil
}

func main() {
	_, err := firstBytes("/no/such/file", 4)
	fmt.Println(err)
}
```

Output:
```text
open /no/such/file: no such file or directory
```

Put the `defer` right after the check of the error. Then the opening and the closing stand together, and nobody can forget the second.

### Three rules

```go
package main

import "fmt"

func main() {
	n := 1
	defer fmt.Println("first registered, n was", n)
	defer func() { fmt.Println("closure sees", n) }()
	for i := range 3 {
		defer fmt.Print("step ", i, "\n")
	}
	n = 5
	fmt.Println("end of main")
}
```

Output:
```text
end of main
step 2
step 1
step 0
closure sees 5
first registered, n was 1
```

1. Deferred calls run in reverse order, last in, first out. That is right for cleanup, since later resources often depend on earlier ones.
2. The **arguments** are evaluated at the `defer` line. That is why the last line of the output shows 1. A closure reads the variable when it runs, so it shows 5.
3. A deferred call waits for the end of the **function**, not of the block. In a loop over 10,000 files, `defer file.Close()` keeps all of them open until the function ends. Move the body of the loop into its own function.

### Changing the result

A deferred closure can change a **named result**. This is used to report an error from closing a file after writing:

```go
package main

import (
	"errors"
	"fmt"
	"io"
)

type fakeFile struct{}

func (fakeFile) Write(p []byte) (int, error) { return len(p), nil }
func (fakeFile) Close() error                { return errors.New("disk full") }

func save(file io.WriteCloser, text string) (err error) {
	defer func() {
		err = errors.Join(err, file.Close())
	}()
	_, err = io.WriteString(file, text)
	return err
}

func main() {
	fmt.Println(save(fakeFile{}, "note"))
}
```

Output:
```text
disk full
```

For a file that you only read, the error of `Close` does not matter. For one that you wrote, it does, because some systems report a failed write only when the file is closed.

### panic and recover

A **panic** stops the normal flow. The function ends, its deferred calls run, then those of its caller, and so on. If nothing stops it, the program ends with a message and a stack trace. The runtime panics on an index out of range, a nil pointer, a division of whole numbers by zero, and some others. You can start one with `panic("...")`.

`recover` stops a panic. It works only when it is called directly in a deferred function.

```go
package main

import "fmt"

func safely(work func()) (err error) {
	defer func() {
		if reason := recover(); reason != nil {
			err = fmt.Errorf("recovered: %v", reason)
		}
	}()
	work()
	return nil
}

func main() {
	items := []int{1, 2}
	index := 5
	fmt.Println(safely(func() { fmt.Println(items[index]) }))
	fmt.Println(safely(func() {}))
}
```

Output:
```text
recovered: runtime error: index out of range [5] with length 2
<nil>
```

Panic is not Go's version of exceptions. Use it for broken assumptions: a bug, or a setup that can never work. For everything that may happen in normal use, return an error. By convention, functions named `Must...`, such as `regexp.MustCompile`, panic instead of returning an error. They are meant for fixed values at the start of a program.

Use `recover` at a border where one failure must not take down everything. A web server that recovers in each request is the usual example. Do not go on with data that the panic may have left half changed.

A panic can be recovered only in the goroutine where it happened. If you start a goroutine and it panics, no `recover` in your function helps, and the whole program ends. The chapter on concurrency comes back to this.

`os.Exit` and `log.Fatal` end the program at once, and deferred calls do **not** run. Use them only in `main`.

### Exercise

What does this function print when it is called, and why? `func f() { for i := range 2 { defer func() { fmt.Print(i) }() } }`

### Solution

It prints `10`. The calls run in reverse order, so the one from the second round comes first. Each closure has its own `i`, because since Go 1.22 every round of the loop has its own variable. With older rules, both closures would share one variable. With a counting loop such as `for i := 0; i < 2; i++`, they printed `22`.

### Key points

- `defer` runs a call when the function ends, so cleanup stands next to the opening.
- Deferred calls run last in, first out, and their arguments are evaluated at once.
- Panic is for bugs and impossible states, and errors are for expected failures.
- `recover` works only in a deferred function of the same goroutine.

### Questions

Question: When are the arguments of a deferred call evaluated?
Answer: At the defer statement, not when the call runs. So `defer fmt.Println(n)` prints the value that n had at that line. To use the final value, defer a closure that reads the variable.

Question: What is wrong with defer inside a long loop?
Answer: The deferred calls run at the end of the function, not of each round. Files or locks stay open until then and can run out. Put the body into its own function, or close the resource by hand at the end of each round.

Question: Your server recovers from panics in its request handler, but a panic in a goroutine started by the handler still ends the program. Why?
Answer: recover works only in the goroutine that panicked. The new goroutine has its own stack, so it needs its own deferred recover, or better, should return its errors to the handler.

Question: When is it right to call panic yourself?
Answer: When the program cannot continue in a sensible way because of a mistake in the code, for example an impossible state or a fixed pattern that does not compile. Input, files and networks fail in normal use, so those return errors.
