---
title: Files, data and web services
level: intermediate
---

## Readers, writers and streams
Files, network connections, compressed data, request bodies and strings in memory have one thing in common: bytes flow out of them or into them. Go describes this with two tiny interfaces, and a large part of the standard library is built on them.

```go
type Reader interface {
	Read(p []byte) (n int, err error)
}

type Writer interface {
	Write(p []byte) (n int, err error)
}
```

`Read` fills the slice `p` with up to `len(p)` bytes and says how many it was. At the end of the data it returns the error `io.EOF`, which means "nothing more" and is not a failure. `Write` takes all bytes of `p` or returns an error.

You rarely call `Read` yourself. Functions do it for you, and they work with **every** reader:

```go
package main

import (
	"fmt"
	"io"
	"os"
	"strings"
)

func countLines(source io.Reader) (int, error) {
	data, err := io.ReadAll(source)
	if err != nil {
		return 0, fmt.Errorf("count lines: %w", err)
	}
	return strings.Count(string(data), "\n"), nil
}

func main() {
	fmt.Println(countLines(strings.NewReader("pen\nink\n")))
	io.Copy(os.Stdout, strings.NewReader("straight through\n"))
}
```

Output:
```text
2 <nil>
straight through
```

Because `countLines` asks for an `io.Reader`, it works with a file, with a request body, and in a test with a string. A function that takes a file name can do none of that, so prefer readers in your signatures.

### Stream or read everything

`io.ReadAll` loads all data into memory. For a small file that is fine. For a file of 10 GB, or for data from strangers, it is not. `io.Copy` moves data in small pieces and needs little memory, whatever the size. For text, read line by line:

```go
package main

import (
	"bufio"
	"fmt"
	"io"
	"strings"
)

func longest(source io.Reader) (string, error) {
	scanner := bufio.NewScanner(source)
	best := ""
	for scanner.Scan() {
		if line := scanner.Text(); len(line) > len(best) {
			best = line
		}
	}
	return best, scanner.Err()
}

func main() {
	fmt.Println(longest(strings.NewReader("pen\npaper\nink")))
}
```

Output:
```text
paper <nil>
```

`Scan` returns false at the end **or** on an error, so check `scanner.Err()` after the loop. A scanner refuses lines longer than 64 KB by default. `scanner.Buffer` raises the limit. `scanner.Split(bufio.ScanWords)` gives words in place of lines.

### Buffers

Each `Write` to a file is a call to the operating system, which is slow for small pieces. `bufio.NewWriter` collects them and writes large blocks. You must call `Flush` at the end, or the last part is missing. Forgetting it is a classic bug.

```go
package main

import (
	"bufio"
	"fmt"
	"os"
)

func main() {
	out := bufio.NewWriter(os.Stdout)
	defer out.Flush()
	for n := range 3 {
		fmt.Fprintf(out, "row %d\n", n)
	}
}
```

Output:
```text
row 0
row 1
row 2
```

### Readers around readers

Since the interface is so small, one reader can wrap another and change what flows through. You stack them like pipes:

| Piece | What it does |
|---|---|
| `io.LimitReader(r, n)` | stops after n bytes |
| `io.TeeReader(r, w)` | copies everything that is read to w |
| `io.MultiReader(a, b)` | one after the other |
| `io.MultiWriter(a, b)` | writes to both |
| `gzip.NewReader(r)`, `gzip.NewWriter(w)` | unpacks or packs |
| `sha256.New()` | a writer that computes a checksum |

```go
package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"fmt"
	"io"
	"strings"
)

func main() {
	var packed bytes.Buffer
	zip := gzip.NewWriter(&packed)
	io.WriteString(zip, strings.Repeat("ink ", 1000))
	zip.Close()

	plain, err := gzip.NewReader(&packed)
	if err != nil {
		panic(err)
	}
	sum := sha256.New()
	size, err := io.Copy(sum, plain)
	fmt.Println(size, err, fmt.Sprintf("%x", sum.Sum(nil))[:8])
}
```

Output:
```text
4000 <nil> d731774c
```

The text is unpacked and its checksum computed without ever holding the whole text in one variable. `bytes.Buffer` is a reader and a writer in memory, which makes it perfect for tests.

### Write your own

One method is enough. This writer counts bytes and can stand anywhere in a chain:

```go
package main

import (
	"fmt"
	"io"
	"strings"
)

type byteCounter int

func (c *byteCounter) Write(p []byte) (int, error) {
	*c += byteCounter(len(p))
	return len(p), nil
}

func main() {
	var counter byteCounter
	io.Copy(&counter, strings.NewReader("twelve bytes"))
	fmt.Println(counter)
}
```

Output:
```text
12
```

### Exercise

Write `numberLines(w io.Writer, r io.Reader) error`, which copies text and puts a line number in front of each line, as in `1: pen`. Do not load all the text at once.

### Solution

```go
package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"strings"
)

func numberLines(w io.Writer, r io.Reader) error {
	scanner := bufio.NewScanner(r)
	for number := 1; scanner.Scan(); number++ {
		if _, err := fmt.Fprintf(w, "%d: %s\n", number, scanner.Text()); err != nil {
			return err
		}
	}
	return scanner.Err()
}

func main() {
	numberLines(os.Stdout, strings.NewReader("pen\nink"))
}
```

Output:
```text
1: pen
2: ink
```

The function checks the error of the writer too. When the other end of a connection is gone, there is no sense in going on.

### Key points

- `io.Reader` and `io.Writer` are the common shape of everything that moves bytes.
- Take readers and writers as parameters, not file names, so code is reusable and testable.
- `io.EOF` is the normal end, and `scanner.Err()` must be checked after the loop.
- A `bufio.Writer` needs `Flush`, and large or foreign data should be streamed.

### Questions

Question: Why does Go have such small interfaces as io.Reader?
Answer: One method is easy to satisfy, so files, connections, buffers and decoders all fit. Functions such as io.Copy then work with all of them, and wrappers for compression, limits or checksums can be stacked freely.

Question: A program writes a file through bufio.Writer, and the end of the file is missing. Why?
Answer: The last bytes were still in the buffer when the program ended or the file was closed. Call Flush before closing, and check its error, because a full disk may show up only there.

Question: When is io.ReadAll a bad idea?
Answer: When the size is unknown or large, for example a request body or a log file. It loads everything into memory, and a stranger could send enough to stop the program. Stream the data, or limit it with io.LimitReader or http.MaxBytesReader.

## Files, paths and command line tools
Many useful Go programs are small tools: read some files, do something, print a result. This lesson collects what you need for them.

### Read and write whole files

```go
package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

func main() {
	folder, err := os.MkdirTemp("", "notes")
	if err != nil {
		fmt.Println(err)
		return
	}
	defer os.RemoveAll(folder)

	path := filepath.Join(folder, "list.txt")
	if err := os.WriteFile(path, []byte("pen\n"), 0o644); err != nil {
		fmt.Println(err)
		return
	}
	data, err := os.ReadFile(path)
	fmt.Printf("%q %v\n", data, err)

	_, err = os.Stat(filepath.Join(folder, "missing.txt"))
	fmt.Println(errors.Is(err, fs.ErrNotExist))
}
```

Output:
```text
"pen\n" <nil>
true
```

`0o644` are the permissions of a new file: the owner may read and write, others may read. For secrets use `0o600`. `filepath.Join` puts the right separator between the parts on every system. (The package `path` is for addresses with slashes, such as URLs.)

`os.WriteFile` replaces the file. If the program dies in the middle, the file is broken. For important data, write a temporary file in the same folder, close it, and `os.Rename` it over the old one, which happens in one step on common systems.

To add to a file, open it with flags: `os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)`.

### Walk through folders

```go
package main

import (
	"fmt"
	"io/fs"
	"path"
	"testing/fstest"
)

func findText(files fs.FS) ([]string, error) {
	var found []string
	visit := func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() && entry.Name() == "tmp" {
			return fs.SkipDir
		}
		if path.Ext(name) == ".txt" {
			found = append(found, name)
		}
		return nil
	}
	err := fs.WalkDir(files, ".", visit)
	return found, err
}

func main() {
	files := fstest.MapFS{
		"a.txt":      {Data: []byte("pen")},
		"docs/b.txt": {},
		"tmp/c.txt":  {},
		"main.go":    {},
	}
	fmt.Println(findText(files))
}
```

Output:
```text
[a.txt docs/b.txt] <nil>
```

`fs.FS` is an interface for a tree of files. `os.DirFS("/data")` gives you a real folder, `fstest.MapFS` one in memory for tests, and `embed.FS` files that are compiled into your program:

```go
//go:embed templates/*.html
var templates embed.FS
```

This line needs the import `embed`. The result is still a single executable, now with its templates inside.

> Never open a path that a user sends by just joining it to a folder. `../../etc/passwd` leads outside. `os.OpenRoot(folder)` gives an object whose methods refuse to leave the folder, also through symbolic links.

### Flags and arguments

```go
package main

import (
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
)

func run(args []string, in io.Reader, out io.Writer) error {
	flags := flag.NewFlagSet("shout", flag.ContinueOnError)
	times := flags.Int("times", 1, "how often to print")
	upper := flags.Bool("upper", false, "use capital letters")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if *times < 1 {
		return fmt.Errorf("-times must be at least 1, not %d", *times)
	}
	text := strings.Join(flags.Args(), " ")
	if *upper {
		text = strings.ToUpper(text)
	}
	for range *times {
		fmt.Fprintln(out, text)
	}
	return nil
}

func main() {
	args := []string{"-times", "2", "-upper", "buy", "ink"} // normally os.Args[1:]
	if err := run(args, os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "shout:", err)
		os.Exit(1)
	}
}
```

Output:
```text
BUY INK
BUY INK
```

This shape is worth copying. `main` does only two things: it calls `run` and turns an error into an exit code. `run` receives its arguments, its input and its output, so a test can call it like any function. And `os.Exit` appears only in `main`, where no `defer` is skipped.

The flag package accepts `-times 2`, `-times=2` and the same with two dashes. Flags must stand before the other arguments. `-h` prints a help text made from your descriptions.

### Good manners for tools

- Results go to standard output, and messages and errors to `os.Stderr`. Then `tool > file` works.
- The exit code is 0 for success and something else for failure.
- Without a file name, read from standard input, so the tool fits in a pipe.
- Stop on Ctrl+C with `signal.NotifyContext(context.Background(), os.Interrupt)`, and pass the context on.

### Run another program

```go
package main

import (
	"context"
	"fmt"
	"os/exec"
	"strings"
)

func main() {
	cmd := exec.CommandContext(context.Background(), "tr", "a-z", "A-Z")
	cmd.Stdin = strings.NewReader("quiet")
	out, err := cmd.Output()
	fmt.Println(string(out), err)
}
```

Output:
```text
QUIET <nil>
```

The arguments are passed directly to the program, and no shell reads them. So a file name with spaces or a semicolon does no harm. Never build a line for `sh -c` from user input.

### Exercise

A tool reads a settings file, changes one value and saves it with `os.WriteFile`. After a power cut, a user finds an empty file. Explain, and give the steps of a safe save.

### Solution

`os.WriteFile` first cuts the file to zero length and then writes. The power went off in between. A safe save writes to a new file in the **same folder**, calls `file.Sync()` to push the data to the disk, closes it and checks both errors, and then calls `os.Rename(temp, final)`. A reader sees either the old or the new content, never half of it. If a step fails, remove the temporary file.

### Key points

- `os.ReadFile` and `os.WriteFile` are for small files, and important files are replaced with a rename.
- Check for a missing file with `errors.Is(err, fs.ErrNotExist)`.
- Put the work in `run(args, in, out) error`, and keep `main` tiny.
- `exec.Command` passes arguments without a shell, which is safe with foreign input.

### Questions

Question: How do you check whether a file exists before you open it?
Answer: Best not at all. Open it and look at the error with `errors.Is(err, fs.ErrNotExist)`. Between a check and the opening, another program could create or remove the file, so the check proves nothing.

Question: Why should os.Exit be called only in main?
Answer: It ends the program at once, and deferred calls do not run, so files may stay unflushed. It also ends a test run. Functions should return errors, and main decides about the exit code.

Question: How can you test a command line tool without starting it?
Answer: Move the logic to a function that takes the arguments, a reader and a writer and returns an error. The test passes a slice of strings and a buffer and checks the text in the buffer.

## Work with JSON
JSON is how most services talk to each other. The package `encoding/json` turns Go values into JSON (**marshal**) and back (**unmarshal**). The names in JSON come from struct tags.

```go
package main

import (
	"encoding/json"
	"fmt"
)

type Product struct {
	ID    int      `json:"id"`
	Name  string   `json:"name"`
	Tags  []string `json:"tags"`
	Note  string   `json:"note,omitempty"`
	price int
}

func main() {
	data, err := json.Marshal(Product{ID: 7, Name: "Ink", price: 5})
	fmt.Println(string(data), err)

	var product Product
	text := `{"id": 8, "name": "Pen", "tags": ["new"], "color": "red"}`
	err = json.Unmarshal([]byte(text), &product)
	fmt.Printf("%+v %v\n", product, err)
}
```

Output:
```text
{"id":7,"name":"Ink","tags":null} <nil>
{ID:8 Name:Pen Tags:[new] Note: price:0} <nil>
```

There is much to see in this small example:

- Only **exported** fields take part. `price` is ignored in both directions, without a warning. An empty result after unmarshaling is most often caused by small field names.
- `Unmarshal` needs a pointer, since it must change your variable.
- Unknown keys, such as `color`, are ignored.
- A nil slice becomes `null`. If clients expect a list, start with `[]string{}`.
- `omitempty` leaves out empty values: `""`, `0`, `false`, nil and empty lists.

### Missing, null or zero?

After unmarshaling, a missing number and a real `0` look the same. When the difference matters, for example when a client changes only some fields, use pointers:

```go
package main

import (
	"encoding/json"
	"fmt"
)

type Change struct {
	Stock *int `json:"stock"`
}

func main() {
	for _, text := range []string{`{}`, `{"stock": 0}`} {
		var change Change
		if err := json.Unmarshal([]byte(text), &change); err != nil {
			fmt.Println(err)
			continue
		}
		if change.Stock == nil {
			fmt.Println("leave the stock alone")
		} else {
			fmt.Println("set the stock to", *change.Stock)
		}
	}
}
```

Output:
```text
leave the stock alone
set the stock to 0
```

For writing, `omitzero` (since Go 1.24) leaves out a field with its zero value, also for structs such as `time.Time`, where `omitempty` has no effect.

### Read from a stream, strictly

For a request body, use a decoder on the reader. This helper is close to what real services use:

```go
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
)

func decode[T any](source io.Reader) (T, error) {
	var value T
	decoder := json.NewDecoder(source)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&value); err != nil {
		return value, fmt.Errorf("invalid JSON: %w", err)
	}
	if _, err := decoder.Token(); !errors.Is(err, io.EOF) {
		return value, errors.New("invalid JSON: more than one value")
	}
	return value, nil
}

type Item struct {
	Name string `json:"name"`
}

func main() {
	for _, text := range []string{`{"name":"ink"}`, `{"nam":"ink"}`, `{} {}`} {
		_, err := decode[Item](strings.NewReader(text))
		fmt.Println(err)
	}
}
```

Output:
```text
<nil>
invalid JSON: json: unknown field "nam"
invalid JSON: more than one value
```

Unmarshaling checks only the **shape**. An empty name or a negative price passes, so validate the values afterwards.

### Types with their own form

A type can decide how it looks in JSON. For most value types it is enough to implement `MarshalText` and `UnmarshalText`, which also work for map keys and other formats:

```go
package main

import (
	"encoding/json"
	"fmt"
)

type Level int

func (l Level) MarshalText() ([]byte, error) {
	return []byte([]string{"low", "high"}[l]), nil
}

func (l *Level) UnmarshalText(text []byte) error {
	switch string(text) {
	case "low":
		*l = 0
	case "high":
		*l = 1
	default:
		return fmt.Errorf("unknown level %q", text)
	}
	return nil
}

func main() {
	data, _ := json.Marshal(map[string]Level{"disk": 1})
	fmt.Println(string(data))
	var levels map[string]Level
	fmt.Println(json.Unmarshal([]byte(`{"disk":"odd"}`), &levels))
}
```

Output:
```text
{"disk":"high"}
unknown level "odd"
```

`time.Time` works this way and uses the form `2026-05-01T10:00:00Z`. A `time.Duration` is written as a plain number of nanoseconds, which surprises people, so send seconds or a text.

### Unknown structure

Unmarshaling into `any` gives `map[string]any`, `[]any`, `string`, `bool`, `nil`, and `float64` for **all** numbers. Large whole numbers lose digits that way. Use `json.RawMessage` for a part that you want to decode later, once you know its type.

Go 1.27 adds a second package, `encoding/json/v2`. It is stricter: keys must match in upper and lower case, repeated keys are an error, and a nil slice is written as `[]`. In existing code you will meet the first package for years.

### Exercise

A message has the form `{"type": "...", "data": {...}}`. For the type `sale`, data holds `amount`. For `note`, it holds `text`. Write a function that returns a short description.

### Solution

```go
package main

import (
	"encoding/json"
	"fmt"
)

type Message struct {
	Type string          `json:"type"`
	Data json.RawMessage `json:"data"`
}

func describe(text string) (string, error) {
	var message Message
	if err := json.Unmarshal([]byte(text), &message); err != nil {
		return "", err
	}
	switch message.Type {
	case "sale":
		var sale struct{ Amount int }
		err := json.Unmarshal(message.Data, &sale)
		return fmt.Sprint("sold ", sale.Amount), err
	case "note":
		var note struct{ Text string }
		err := json.Unmarshal(message.Data, &note)
		return "note: " + note.Text, err
	}
	return "", fmt.Errorf("unknown type %q", message.Type)
}

func main() {
	fmt.Println(describe(`{"type":"sale","data":{"amount":3}}`))
	fmt.Println(describe(`{"type":"x"}`))
}
```

Output:
```text
sold 3 <nil>
 unknown type "x"
```

The first step reads only the type and keeps `data` as raw bytes. The small structs need no tags here, because this package matches keys without regard to case.

### Key points

- Only exported fields are written and read, and tags give them their JSON names.
- Use pointers when missing and zero mean different things.
- A decoder with `DisallowUnknownFields` finds misspelled keys, and values still need validation.
- `json.RawMessage` keeps a part for later, when its type depends on another field.

### Questions

Question: You unmarshal JSON into a struct, get no error, and all fields are empty. What is the likely cause?
Answer: The fields start with a small letter, so the package cannot see them, or the tags do not match the keys. Unknown keys are ignored without an error. Export the fields and check the tags.

Question: How do you tell a missing field from a field with the value 0?
Answer: Use a pointer such as *int. It is nil when the key was missing or null, and points to 0 when the value was sent. This matters for partial updates.

Question: What types do you get when you unmarshal into any?
Answer: Objects become map[string]any, lists become []any, and all numbers become float64, besides string, bool and nil. A float64 cannot hold every large whole number exactly, so decode ids into a struct or use json.Number.

## Databases with database/sql
The package `database/sql` gives one way to talk to many SQL databases. It needs a **driver** for yours, a module that you import. The driver registers itself, so you often import it with a blank name.

```go
import (
	"database/sql"

	_ "example.com/driver/postgres" // the driver you chose
)

func openDB(url string) (*sql.DB, error) {
	db, err := sql.Open("postgres", url)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(30 * time.Minute)
	return db, nil
}
```

`sql.DB` is not one connection. It is a **pool** of connections and is safe for many goroutines. Create it once at the start, and pass it to those who need it. `sql.Open` does not connect yet, so call `db.PingContext(ctx)` to find a wrong address early.

Set a limit for open connections. Without one, a burst of requests can open more than the database allows, and then everything fails at once.

### Three kinds of calls

| Method | For |
|---|---|
| `ExecContext` | INSERT, UPDATE, DELETE: returns the number of changed rows |
| `QueryRowContext` | at most one row |
| `QueryContext` | many rows |

```go
package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

type Task struct {
	ID    int64
	Title string
	Note  sql.Null[string]
}

type Store struct{ db *sql.DB }

func (s *Store) Get(ctx context.Context, id int64) (Task, error) {
	var task Task
	err := s.db.QueryRowContext(ctx,
		`SELECT id, title, note FROM tasks WHERE id = $1`, id,
	).Scan(&task.ID, &task.Title, &task.Note)
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, ErrNotFound
	}
	if err != nil {
		return Task{}, fmt.Errorf("get task %d: %w", id, err)
	}
	return task, nil
}

func (s *Store) Open(ctx context.Context) ([]Task, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, title, note FROM tasks WHERE NOT done ORDER BY id`)
	if err != nil {
		return nil, fmt.Errorf("list tasks: %w", err)
	}
	defer rows.Close()

	var tasks []Task
	for rows.Next() {
		var task Task
		if err := rows.Scan(&task.ID, &task.Title, &task.Note); err != nil {
			return nil, fmt.Errorf("read task: %w", err)
		}
		tasks = append(tasks, task)
	}
	return tasks, rows.Err()
}
```

`Scan` copies the columns into variables, in the order of the SELECT. Name the columns, never `SELECT *`, since the order may change. Four details separate working code from code that fails in production:

1. `defer rows.Close()`. An open result keeps its connection out of the pool. After 20 forgotten ones, the program stands still.
2. `rows.Err()` after the loop. The loop also ends when the connection breaks, and without this check you return half a list as if it were complete.
3. `sql.ErrNoRows` is translated to an error of your own, so other packages need not know about SQL.
4. A column that may be NULL needs `sql.Null[T]` or a pointer. A plain `string` gives an error for NULL.

### Never build SQL from text

`$1` is a **placeholder**. The value travels separately from the command, so it can never become part of it. If you write `"... WHERE name = '" + name + "'"`, a user can send `' OR '1'='1` and read everything, or worse. This is **SQL injection**. Some databases write placeholders as `?`. Names of tables and columns cannot be placeholders. If a user may choose the sort column, compare the input with a fixed list.

### Transactions

Several changes that belong together must all happen or none. A **transaction** does that:

```go
package store

import (
	"context"
	"database/sql"
	"fmt"
)

func inTx(ctx context.Context, db *sql.DB, work func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin: %w", err)
	}
	defer tx.Rollback() // does nothing after a commit
	if err := work(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func move(ctx context.Context, db *sql.DB, from, to int64, cents int) error {
	return inTx(ctx, db, func(tx *sql.Tx) error {
		result, err := tx.ExecContext(ctx,
			`UPDATE accounts SET cents = cents - $1 WHERE id = $2 AND cents >= $1`,
			cents, from)
		if err != nil {
			return err
		}
		changed, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if changed != 1 {
			return fmt.Errorf("account %d cannot pay %d cents", from, cents)
		}
		_, err = tx.ExecContext(ctx,
			`UPDATE accounts SET cents = cents + $1 WHERE id = $2`, cents, to)
		return err
	})
}
```

`defer tx.Rollback()` right after the begin covers every way out, also a panic. Inside, use only `tx`, never `db`: a call through `db` runs on another connection, outside the transaction, and with a small pool it can even wait forever.

The rule "not below zero" is part of the UPDATE. Reading the balance first and deciding in Go would leave a gap in which another request could take the money.

### Higher level tools

Writing `Scan` for every query is dull. Some tools generate Go code from your SQL, others map structs to tables. Generated code keeps the SQL visible and checked. A full mapper saves typing for simple cases and hides what is sent to the database. Whichever you use, learn what this lesson shows, because it lies underneath. Changes of the tables themselves belong in numbered **migration** files that run before the new version starts.

### Exercise

Under load, a service stops answering. `db.Stats()` shows 20 open connections, all in use, and hundreds of waiting requests. The queries are fast. Where do you look?

### Solution

Something takes connections and does not give them back. Look for `QueryContext` without `rows.Close()`, also on paths that return early, for `QueryRowContext` without a `Scan`, and for transactions that are neither committed nor rolled back. Check whether code inside a transaction calls another service or uses `db` again. A higher limit would only move the moment when it stops. A timeout in the context limits the damage in the meantime.

### Key points

- `sql.DB` is a pool: create it once, share it, and limit its connections.
- Always close rows, and check `rows.Err()` after the loop.
- Pass values through placeholders, never by joining text.
- Use a transaction for changes that belong together, with a deferred rollback.

### Questions

Question: Should you open a sql.DB for every request?
Answer: No. It is a pool that is made to be shared by all goroutines. Opening one per request would create new connections each time and lose the benefit. Create one at the start and close it at the end of the program.

Question: What happens if you forget rows.Close()?
Answer: The connection stays reserved for that result. If you read to the end of the rows, it is released automatically, but on an early return or error it is not. After enough leaks the pool is empty, and new queries wait.

Question: How do you prevent SQL injection in Go?
Answer: Pass every value as an argument for a placeholder, so the database receives it apart from the command. For parts that cannot be placeholders, such as a column to sort by, map the input to a fixed list of allowed names.

Question: Why is `defer tx.Rollback()` safe even when the transaction is committed?
Answer: After a commit, Rollback does nothing and returns sql.ErrTxDone, which can be ignored. In every other case, such as an error or a panic, it ends the transaction and frees the connection.

## Time and structured logs
Two topics that every service needs, and that are often done carelessly: handling time, and leaving a useful trace of what happened.

### Moments and durations

A `time.Time` is a moment. A `time.Duration` is a length of time, stored as a whole number of nanoseconds.

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	start := time.Date(2026, time.January, 30, 22, 30, 0, 0, time.UTC)
	end := start.Add(90 * time.Minute)
	fmt.Println(end.Format("2006-01-02 15:04"), end.Sub(start))
	fmt.Println(start.AddDate(0, 0, 3).Weekday(), start.Before(end))

	parsed, err := time.Parse(time.RFC3339, "2026-01-31T01:00:00+01:00")
	fmt.Println(parsed.Equal(end), parsed == end, err)

	wait, _ := time.ParseDuration("1m30s")
	fmt.Println(wait.Seconds())
}
```

Output:
```text
2026-01-31 00:00 1h30m0s
Monday true
true false <nil>
90
```

**Layouts** are Go's odd way to describe a format. You write how the fixed moment `Mon Jan 2 15:04:05 2006` would look. The parts are 1 for the month, 2 for the day, 3 (or 15) for the hour, 4 for minutes, 5 for seconds, 6 for the year. If you write `2026-01-02` as a layout, you get nonsense.

**Compare with `Equal`**, not `==`. The two moments above are the same, but one is written in another zone, and `==` also compares the zone.

**A duration needs a unit.** `time.Sleep(5)` sleeps five nanoseconds. With a variable, convert: `time.Duration(seconds) * time.Second`.

**Store moments in UTC** and convert for display: `t.In(location)`, with a location from `time.LoadLocation("Europe/Oslo")`. A day is not always 24 hours, because clocks change. For "tomorrow at the same time", use `AddDate(0, 0, 1)` in the local zone, not `Add(24 * time.Hour)`. In a small container image there may be no zone data. Importing `time/tzdata` puts it into your program.

To measure how long something takes, use `time.Since(start)`. `time.Now` contains a second clock that only runs forward, so the result is right even if somebody changes the system time.

### Structured logs

`fmt.Println` is not a log. A line for a machine to search needs a level and fields. The package `log/slog` writes both:

```go
package main

import (
	"errors"
	"log/slog"
	"os"
)

func main() {
	options := &slog.HandlerOptions{
		Level: slog.LevelInfo,
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				return slog.Attr{} // only so that this example is repeatable
			}
			return a
		},
	}
	logger := slog.New(slog.NewJSONHandler(os.Stdout, options))
	request := logger.With("request_id", "r-17")

	request.Debug("not shown at this level")
	request.Info("order saved", "order", 88, "cents", 4200)
	request.Error("payment failed", "err", errors.New("card refused"))
}
```

Output:
```text
{"level":"INFO","msg":"order saved","request_id":"r-17","order":88,"cents":4200}
{"level":"ERROR","msg":"payment failed","request_id":"r-17","err":"card refused"}
```

After the message come pairs of key and value. `With` returns a logger that adds the same fields to every line, which is ideal for a request id. `NewTextHandler` writes lines that are easier to read on your own machine.

| Level | Use it for |
|---|---|
| Debug | details for finding a fault, normally off |
| Info | normal events worth knowing: started, order saved |
| Warn | unusual but handled: a retry, a slow call |
| Error | something failed and somebody should look |

Some habits keep logs useful:

- Keep the message constant and put the variable parts into fields. "order saved" can be counted, "order 88 saved for Mina" cannot.
- Log an error once, at the place that handles it.
- Never log passwords, tokens or personal data. A type can hide itself by implementing `LogValue() slog.Value`.
- Pass the logger as a dependency, or set it once with `slog.SetDefault`.

Logs tell what happened in one case. For "how many" and "how fast", use metrics, and for one request through several services, traces.

### Exercise

Write `Token`, a string type that appears as `[hidden]` in logs, whatever its value, and show it with a text handler.

### Solution

```go
package main

import (
	"log/slog"
	"os"
)

type Token string

func (Token) LogValue() slog.Value { return slog.StringValue("[hidden]") }

func main() {
	options := &slog.HandlerOptions{
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				return slog.Attr{}
			}
			return a
		},
	}
	logger := slog.New(slog.NewTextHandler(os.Stdout, options))
	logger.Info("signed in", "user", 7, "token", Token("abc123"))
}
```

Output:
```text
level=INFO msg="signed in" user=7 token=[hidden]
```

`LogValue` is asked by slog. `fmt.Println(token)` would still print the text, so add a `String() string` method with the same result.

### Key points

- Layouts are written with the fixed moment 2006-01-02 15:04:05.
- Compare times with `Equal`, store them in UTC, and give every duration a unit.
- Use `slog` with constant messages and fields, and add shared fields with `With`.
- Log an error once and keep secrets out of logs.

### Questions

Question: Why can two time.Time values for the same moment be different with ==?
Answer: The struct also holds the time zone and sometimes a reading of the monotonic clock, and == compares all of it. The method Equal compares only the moment. For map keys, convert with UTC and round or strip the clock reading.

Question: What is wrong with `time.Sleep(timeout)` when timeout is an int with the value 30?
Answer: It does not compile, because an int is not a Duration. Converting it as `time.Duration(timeout)` compiles and sleeps 30 nanoseconds. You must multiply by the unit: `time.Duration(timeout) * time.Second`.

Question: What are the advantages of structured logs?
Answer: Each line has a level and named fields, so tools can filter and count by order, user or request id without guessing at text. The message stays constant, and shared fields are added once to a logger.

## Build an HTTP server
The standard library contains a complete web server that is good enough for production. The center is one interface: a **handler** has a method `ServeHTTP(w http.ResponseWriter, r *http.Request)`. `r` is the request, and `w` is where you write the answer.

```go
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
)

func newRouter() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /hello/{name}", func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"hello": name})
	})
	return mux
}

func main() {
	router := newRouter() // in a real program: http.ListenAndServe(":8080", router)
	for _, path := range []string{"/hello/mina", "/nothing"} {
		response := httptest.NewRecorder()
		router.ServeHTTP(response, httptest.NewRequest("GET", path, nil))
		fmt.Print(response.Code, " ", response.Body)
	}
}
```

Output:
```text
200 {"hello":"mina"}
404 404 page not found
```

`http.ServeMux` is the router. Since Go 1.22, a pattern can contain a method and named parts in braces. `r.PathValue` reads them, and `{path...}` at the end takes the whole rest. If two patterns fit, the more exact one wins. A pattern that ends in a slash, such as `/static/`, matches everything below it, and `/{$}` matches only the root. A known path with the wrong method gets the status 405 by itself.

`httptest` calls the handler without a network. The examples use it to be repeatable, and your tests should too.

### Reading a request

| You need | Write |
|---|---|
| part of the path | `r.PathValue("id")` |
| query, `?page=2` | `r.URL.Query().Get("page")` |
| a header | `r.Header.Get("Authorization")` |
| the body | `r.Body`, a reader |
| a form field | `r.FormValue("email")` |
| the context | `r.Context()`, ends when the client leaves |

All of these are text from a stranger. Convert and check them. Limit the body with `r.Body = http.MaxBytesReader(w, r.Body, 1<<20)`, which refuses more than one megabyte.

### Writing an answer, in the right order

First the headers, then the status, then the body. The first write of the body sends status 200 if you have not chosen one, and from then on headers and status can no longer change. A typical bug is this:

```go
if err != nil {
	http.Error(w, "not found", http.StatusNotFound)
	// a "return" is missing here
}
json.NewEncoder(w).Encode(task)
```

The error is sent, and then the task follows. The log says "superfluous response.WriteHeader call". Always return after an error.

### Middleware

A **middleware** is a function that takes a handler and returns a new one around it. It fits logging, authentication, limits, and recovery from panics.

```go
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func recoverPanic(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if reason := recover(); reason != nil {
				fmt.Println("panic:", reason)
				http.Error(w, "internal error", http.StatusInternalServerError)
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func requireKey(key string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Key") != key {
			http.Error(w, "no access", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	broken := http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("no database")
	})
	handler := recoverPanic(requireKey("made-up", broken))
	for _, key := range []string{"wrong", "made-up"} {
		request := httptest.NewRequest("GET", "/", nil)
		request.Header.Set("X-Key", key)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		fmt.Println(response.Code)
	}
}
```

Output:
```text
401
panic: no database
500
```

`http.HandlerFunc` turns a plain function into a handler. The outermost middleware runs first. For a real secret, compare with `subtle.ConstantTimeCompare`, so that the time taken reveals nothing.

### Settings for production

`http.ListenAndServe(":8080", handler)` has no timeouts. A client that sends one byte per minute keeps its connection forever, and enough of them stop the server. Create the server yourself:

```go
server := &http.Server{
	Addr:              ":8080",
	Handler:           handler,
	ReadHeaderTimeout: 5 * time.Second,
	ReadTimeout:       10 * time.Second,
	WriteTimeout:      30 * time.Second,
	IdleTimeout:       2 * time.Minute,
}
```

Every request runs in its own goroutine, so handlers run at the same time. Any data that they share needs a mutex or another protection. The project chapter shows how to stop a server without cutting off running requests.

### Dependencies

Handlers need a database, a logger and settings. Do not use global variables. Make the handlers methods of a struct that holds these things, `func (s *Server) getTask(w, r)`, or write functions that take them and return a handler. Tests can then pass fakes.

### Exercise

Write a handler for `GET /square/{n}` that answers with the square as text. For something that is not a whole number, it answers 400 with `n must be a whole number`.

### Solution

```go
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
)

func square(w http.ResponseWriter, r *http.Request) {
	n, err := strconv.Atoi(r.PathValue("n"))
	if err != nil {
		http.Error(w, "n must be a whole number", http.StatusBadRequest)
		return
	}
	fmt.Fprintln(w, n*n)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /square/{n}", square)
	for _, path := range []string{"/square/7", "/square/x"} {
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, httptest.NewRequest("GET", path, nil))
		fmt.Print(response.Code, " ", response.Body)
	}
}
```

Output:
```text
200 49
400 n must be a whole number
```

The test goes through the `mux`, because only the router fills `PathValue`. If you call the handler directly, set the value with `request.SetPathValue("n", "7")`.

### Key points

- A handler has one method, `ServeHTTP`, and middleware wraps one handler in another.
- `http.ServeMux` patterns may contain a method and named parts, read with `r.PathValue`.
- Set headers before the status and the status before the body, and return after an error.
- Set timeouts and a limit for the body, because clients can be slow or hostile.

### Questions

Question: What is middleware in Go?
Answer: A function that takes an http.Handler and returns another one. The new handler does something before or after it calls the inner one, for example logging or checking access, or it answers itself and does not call it.

Question: Why should you not use http.ListenAndServe directly in production?
Answer: It uses a server without timeouts, so slow or hostile clients can hold connections forever. Create an http.Server with timeouts for headers, reading, writing and idle connections. You also need that value to call Shutdown.

Question: The log says "superfluous response.WriteHeader call". What is the usual cause?
Answer: The status was sent twice. Most often a return is missing after http.Error, so the handler goes on and writes a normal answer. It also happens when code sets a status after the body has begun.

Question: Are handlers called one after the other?
Answer: No. The server starts a goroutine for each connection and serves requests at the same time. Shared data such as maps or counters needs a mutex, an atomic value or a database.

## Build an HTTP client
Calling another service looks like one line, `http.Get(url)`. In production, that line causes outages: it has no timeout. If the other service hangs, your goroutines pile up behind it.

### One client, with a timeout

```go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"time"
)

type Client struct {
	BaseURL string
	HTTP    *http.Client
}

type StatusError struct {
	Code int
	Body string
}

func (e *StatusError) Error() string {
	return fmt.Sprintf("status %d: %s", e.Code, e.Body)
}

func (c *Client) Price(ctx context.Context, id string) (int, error) {
	request, err := http.NewRequestWithContext(
		ctx, http.MethodGet, c.BaseURL+"/prices/"+id, nil)
	if err != nil {
		return 0, err
	}
	response, err := c.HTTP.Do(request)
	if err != nil {
		return 0, fmt.Errorf("price of %s: %w", id, err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		text, _ := io.ReadAll(io.LimitReader(response.Body, 1000))
		return 0, &StatusError{Code: response.StatusCode, Body: string(text)}
	}
	var reply struct{ Cents int }
	err = json.NewDecoder(response.Body).Decode(&reply)
	return reply.Cents, err
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /prices/ink", func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, `{"cents": 420}`)
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	client := &Client{
		BaseURL: server.URL,
		HTTP:    &http.Client{Timeout: 2 * time.Second},
	}
	fmt.Println(client.Price(context.Background(), "ink"))
	_, err := client.Price(context.Background(), "gold")
	fmt.Print(err)
}
```

Output:
```text
420 <nil>
status 404: 404 page not found
```

Go through the points that matter:

1. **Create one `http.Client` and share it.** It keeps connections open and reuses them, and it is safe for many goroutines. A new client with a new transport for each call opens a new connection each time, until the machine runs out of ports.
2. **Set a timeout** for the client, and pass the context of the caller. The shorter one wins.
3. **`err` is nil for status 404 or 500.** An error means that no answer came. Check `StatusCode` yourself.
4. **Close the body** when there was no error, or the connection leaks. To reuse the connection, the body must also be read to its end.
5. **Limit what you read** from the other side.

`httptest.NewServer` starts a real server on a free local port. It is the best way to test a client, since everything is real except the other company.

If `id` comes from a user, escape it with `url.PathEscape(id)`. Build queries with `url.Values`, whose `Encode` method does the escaping.

### Send data

```go
body, err := json.Marshal(order)
if err != nil {
	return err
}
request, err := http.NewRequestWithContext(
	ctx, http.MethodPost, c.BaseURL+"/orders", bytes.NewReader(body))
if err != nil {
	return err
}
request.Header.Set("Content-Type", "application/json")
request.Header.Set("Idempotency-Key", order.Key)
```

### When may you retry?

Networks fail for moments, so retries help, and careless retries make things worse. Ask three questions.

- **Is it safe to repeat?** A GET is. A POST that charges a card is not, unless the service accepts a key that marks repeated requests as the same one. That is the header in the example.
- **Can it succeed next time?** Retry after a network error, or a status 429, 502, 503 or 504. A 400 will be a 400 again.
- **How long do you wait?** Double the pause each time and add a random part. If the answer has a `Retry-After` header, follow it. Stop after three or four attempts, or when the context ends.

If a service is down for minutes, retries from all sides keep it down. A **circuit breaker** counts failures, stops calling for a while, and then tries one request.

### Settings of the transport

The `Transport` of the client manages the connections. By default it keeps only two idle connections for each host. A service that calls one other service a lot should raise that:

```go
transport := http.DefaultTransport.(*http.Transport).Clone()
transport.MaxIdleConnsPerHost = 50
client := &http.Client{Transport: transport, Timeout: 5 * time.Second}
```

A `RoundTripper` is the interface behind the transport. By wrapping it, you can add a header, logs or metrics to every request in one place, as middleware does on the server.

### Exercise

A service checks 200 addresses with `http.Get` in a loop and never closes the bodies. After an hour it reports "too many open files". Name all the problems and the order in which you fix them.

### Solution

First, `defer response.Body.Close()`, in a function for one address and not in the loop, because a `defer` in the loop would wait until the end. This repairs the message. Second, a shared client with a timeout, or one address that hangs stops the whole round. Third, the status is never checked, so a page with an error counts as fine. Fourth, speed: check several at once, with a limit such as `errgroup.SetLimit(10)`.

### Key points

- Share one `http.Client` with a timeout, and pass a context with every request.
- No error means only that an answer arrived, so check the status code.
- Always close the response body, and read only a limited amount of it.
- Retry only what is safe to repeat, with growing and random pauses.

### Questions

Question: What is wrong with calling http.Get in a server?
Answer: It uses the default client, which has no timeout, and it does not take the context of the request. If the other side hangs, your goroutine hangs too, and requests pile up. Use a shared client with a timeout and NewRequestWithContext.

Question: Why must you close the response body?
Answer: The body holds the network connection. If it is not closed, the connection and its file handle stay in use, and the client opens new ones until a limit is reached. Closing also allows the connection to be reused.

Question: Which requests may be retried automatically?
Answer: Those that have the same effect when they arrive twice, such as GET, and PUT if it replaces the whole value. A POST may be retried only if the service recognizes repeats, for example with an idempotency key. Even then, limit the attempts and wait longer each time.

Question: How do you test code that calls another service?
Answer: Start an httptest server in the test, give the client its address, and let its handlers return the answers that you need, including errors and slow replies. The real client code runs, and no outside service is involved.
