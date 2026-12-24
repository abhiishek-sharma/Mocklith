---
title: Project: a link service from first type to production
level: advanced
---

## Step 1: the rules, the store and their tests
In this chapter you build a complete small service. It turns a long address into a short code, sends visitors on, and counts visits. It uses only the standard library, and it has everything a real service has: rules, storage, an API, tests, settings, logs and a clean stop.

```text
links/
  go.mod                 module example.com/links
  main.go                settings, start and stop
  link/link.go           rules, knows nothing about HTTP
  link/memory.go         a store in memory
  link/link_test.go
  web/web.go             the HTTP API
  web/web_test.go
```

The direction matters: `main` imports `web` and `link`, `web` imports `link`, and `link` imports nothing of ours. You can test the rules without a server and change the storage without touching the API.

### The rules

`link/link.go`:

```go
// Package link shortens addresses and counts visits.
package link

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"net/url"
	"strings"
)

var (
	ErrNotFound = errors.New("link not found")
	ErrTaken    = errors.New("code is taken")
	ErrBadURL   = errors.New("url must be a full http or https address")
)

type Link struct {
	Code   string `json:"code"`
	URL    string `json:"url"`
	Visits int    `json:"visits"`
}

// Store keeps links. Create returns ErrTaken for a code that exists.
type Store interface {
	Create(ctx context.Context, link Link) error
	Get(ctx context.Context, code string) (Link, error)
	Visit(ctx context.Context, code string) (Link, error)
}

type Service struct {
	Store
	NewCode func() string
}

func New(store Store) *Service {
	return &Service{Store: store, NewCode: randomCode}
}

func randomCode() string {
	return strings.ToLower(rand.Text()[:7])
}

func (s *Service) Shorten(ctx context.Context, address string) (Link, error) {
	parsed, err := url.Parse(address)
	if err != nil || parsed.Host == "" ||
		(parsed.Scheme != "http" && parsed.Scheme != "https") {
		return Link{}, ErrBadURL
	}
	for range 5 {
		link := Link{Code: s.NewCode(), URL: address}
		err := s.Create(ctx, link)
		if errors.Is(err, ErrTaken) {
			continue
		}
		if err != nil {
			return Link{}, fmt.Errorf("shorten: %w", err)
		}
		return link, nil
	}
	return Link{}, errors.New("shorten: no free code found")
}
```

Look at the decisions.

- **The interface is small and has comments.** It says what an implementation must do, including which error it returns. The package that uses the store declares it.
- **The store is embedded** in `Service`, so `Get` and `Visit` are available on the service without extra code.
- **Codes come from `crypto/rand`**, through `rand.Text`, so nobody can guess the next one. Seven characters from an alphabet of 32 give about 34 billion codes. A collision is rare and still possible, so the code tries again, but not forever.
- **Only http and https are accepted.** Otherwise someone could store `javascript:...` and send visitors into a trap.
- **`NewCode` is a field**, so a test can decide which code comes next.

### The store

`link/memory.go`:

```go
package link

import (
	"context"
	"sync"
)

// Memory keeps links until the program ends.
type Memory struct {
	mu    sync.Mutex
	links map[string]Link
}

func NewMemory() *Memory {
	return &Memory{links: map[string]Link{}}
}

func (m *Memory) Create(_ context.Context, link Link) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, exists := m.links[link.Code]; exists {
		return ErrTaken
	}
	m.links[link.Code] = link
	return nil
}

func (m *Memory) Get(_ context.Context, code string) (Link, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	link, exists := m.links[code]
	if !exists {
		return Link{}, ErrNotFound
	}
	return link, nil
}

func (m *Memory) Visit(_ context.Context, code string) (Link, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	link, exists := m.links[code]
	if !exists {
		return Link{}, ErrNotFound
	}
	link.Visits++
	m.links[code] = link
	return link, nil
}
```

The check and the write in `Create` happen under one lock, and so do reading and adding in `Visit`. Two separate calls, "does it exist" and "write it", would let two requests take the same code.

A version for a SQL database has the same three methods. `Create` runs an INSERT and turns the error of a repeated key into `ErrTaken`. `Visit` runs `UPDATE links SET visits = visits + 1 WHERE code = $1 RETURNING url, visits`, so the database does the counting in one step.

### The tests

`link/link_test.go`:

```go
package link_test

import (
	"context"
	"errors"
	"sync"
	"testing"

	"example.com/links/link"
)

func TestShortenRejectsBadAddresses(t *testing.T) {
	service := link.New(link.NewMemory())
	for _, address := range []string{"", "example.com", "ftp://example.com",
		"javascript:alert(1)", "https://"} {
		_, err := service.Shorten(t.Context(), address)
		if !errors.Is(err, link.ErrBadURL) {
			t.Errorf("Shorten(%q) error = %v, want ErrBadURL", address, err)
		}
	}
}

func TestShortenTriesAnotherCode(t *testing.T) {
	codes := []string{"aaa", "aaa", "bbb"}
	service := link.New(link.NewMemory())
	service.NewCode = func() string {
		next := codes[0]
		codes = codes[1:]
		return next
	}
	for _, want := range []string{"aaa", "bbb"} {
		got, err := service.Shorten(t.Context(), "https://example.com/a")
		if err != nil || got.Code != want {
			t.Fatalf("got %v, %v, want code %s", got, err, want)
		}
	}
}

func TestVisitsAreNotLost(t *testing.T) {
	store := link.NewMemory()
	store.Create(t.Context(), link.Link{Code: "a", URL: "https://example.com"})
	var wg sync.WaitGroup
	for range 100 {
		wg.Go(func() { store.Visit(context.Background(), "a") })
	}
	wg.Wait()
	if got, _ := store.Get(t.Context(), "a"); got.Visits != 100 {
		t.Errorf("visits = %d, want 100", got.Visits)
	}
}
```

Each test covers one risk: wrong input, a collision, and lost updates. Run them with `go test -race ./...`. The last test is useful mainly together with `-race`.

### Exercise

Add an expiry: a link has a field `Expires time.Time`, and visiting it after that time gives `ErrNotFound`. Where does the check belong, and how do you test it without waiting?

### Solution

It is a rule, so it belongs in the service and not in each store. Give `Service` a field `Now func() time.Time`, set to `time.Now` in `New`. Write a method `Visit` on `Service`, which hides the embedded one: it gets the link, returns `ErrNotFound` if `Expires` is set and `s.Now()` is after it, and otherwise calls `s.Store.Visit`. The test sets `service.Now` to a fixed time before and after the expiry. The zero value of `Expires` means "never", which you check with `link.Expires.IsZero()`.

### Key points

- Keep the rules in a package that knows nothing about HTTP or databases.
- Declare a small store interface, and state in its comments which errors it returns.
- Do the check and the change under one lock, or in one SQL statement.
- Make codes and clocks replaceable, so tests can force rare cases.

### Questions

Question: Why does the service try again when a code is taken, and why not forever?
Answer: Random codes can collide, and the store reports that, so a new code solves it. If it happens five times in a row, something else is wrong, for example a broken generator. An endless loop would then hang the request.

Question: Why is "check if the code exists, then insert it" wrong?
Answer: Another request can insert the same code between the two steps. The store must do both as one step, under a lock or with a unique key in the database, and report the conflict.

Question: Why use crypto/rand for the codes and not math/rand?
Answer: Codes from a normal random generator can be predicted when someone has seen a few. If a link should be known only to those who received it, guessing must be hard. crypto/rand gives values that cannot be predicted.

## Step 2: the HTTP API and its tests
The rules work. Now the outside world gets access: `POST /links` creates a link, `GET /links/{code}` shows its data, and `GET /{code}` sends the visitor on.

`web/web.go`:

```go
// Package web offers links over HTTP.
package web

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"example.com/links/link"
)

type server struct {
	links *link.Service
	log   *slog.Logger
}

// New returns the complete handler of the service.
func New(links *link.Service, log *slog.Logger) http.Handler {
	s := &server{links: links, log: log}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /links", s.create)
	mux.HandleFunc("GET /links/{code}", s.show)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte("ok"))
	})
	mux.HandleFunc("GET /{code}", s.visit)
	return s.logRequests(mux)
}

func (s *server) create(w http.ResponseWriter, r *http.Request) {
	var input struct {
		URL string `json:"url"`
	}
	body := json.NewDecoder(http.MaxBytesReader(w, r.Body, 10_000))
	if err := body.Decode(&input); err != nil {
		s.reply(w, http.StatusBadRequest, problem{"the body must be JSON"})
		return
	}
	created, err := s.links.Shorten(r.Context(), input.URL)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	w.Header().Set("Location", "/links/"+created.Code)
	s.reply(w, http.StatusCreated, created)
}

func (s *server) show(w http.ResponseWriter, r *http.Request) {
	found, err := s.links.Get(r.Context(), r.PathValue("code"))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.reply(w, http.StatusOK, found)
}

func (s *server) visit(w http.ResponseWriter, r *http.Request) {
	found, err := s.links.Visit(r.Context(), r.PathValue("code"))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	http.Redirect(w, r, found.URL, http.StatusFound)
}
```

Each handler has the same three parts: read and check the input, call the rules, write the answer. If a handler grows beyond that, some of it belongs in the `link` package.

`/healthz` and `/{code}` both fit the path `/healthz`. The router takes the more exact pattern, so the order of registration does not matter.

The status 302 (`StatusFound`) is a choice with a reason. Browsers remember a 301 and do not ask again, so later visits would not be counted.

### Errors in one place

The second half of the same file translates errors into answers:

```go
type problem struct {
	Error string `json:"error"`
}

func (s *server) fail(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, link.ErrBadURL):
		s.reply(w, http.StatusUnprocessableEntity, problem{err.Error()})
	case errors.Is(err, link.ErrNotFound):
		s.reply(w, http.StatusNotFound, problem{"link not found"})
	default:
		s.log.Error("request failed", "path", r.URL.Path, "err", err)
		s.reply(w, http.StatusInternalServerError, problem{"internal error"})
	}
}

func (s *server) reply(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		s.log.Warn("reply not sent", "err", err)
	}
}
```

Known errors get their own status. An unknown error goes to the log with all details, and the client only learns "internal error". That is the reason for wrapping errors with `%w` in the inner packages: `errors.Is` still recognizes them here.

### One middleware

```go
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

func (s *server) logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		recorder := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(recorder, r)
		s.log.Info("request", "method", r.Method, "path", r.URL.Path,
			"status", recorder.status)
	})
}
```

A `ResponseWriter` does not tell which status was sent. So a small type embeds it and changes only `WriteHeader`, to remember the value. That is embedding at its best: one method is new, and all others are passed through. A wrapper like this hides optional abilities such as `Flush`. If a handler needs them, add a method `Unwrap() http.ResponseWriter`, and use `http.NewResponseController`.

### Test through the front door

`web/web_test.go`:

```go
package web_test

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"example.com/links/link"
	"example.com/links/web"
)

func call(t *testing.T, h http.Handler, method, path, body string) *http.Response {
	t.Helper()
	recorder := httptest.NewRecorder()
	h.ServeHTTP(recorder, httptest.NewRequest(method, path, strings.NewReader(body)))
	return recorder.Result()
}

func TestCreateAndVisit(t *testing.T) {
	handler := web.New(link.New(link.NewMemory()), slog.New(slog.DiscardHandler))

	response := call(t, handler, "POST", "/links", `{"url":"https://example.com/a"}`)
	var created link.Link
	if err := json.NewDecoder(response.Body).Decode(&created); err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusCreated || created.Code == "" {
		t.Fatalf("got status %d and %+v", response.StatusCode, created)
	}

	response = call(t, handler, "GET", "/"+created.Code, "")
	if got := response.Header.Get("Location"); got != "https://example.com/a" {
		t.Errorf("redirect to %q", got)
	}
}

func TestErrors(t *testing.T) {
	handler := web.New(link.New(link.NewMemory()), slog.New(slog.DiscardHandler))
	tests := []struct {
		method, path, body string
		want               int
	}{
		{"POST", "/links", `{"url":"ftp://example.com"}`, 422},
		{"POST", "/links", `nonsense`, 400},
		{"GET", "/links/none", "", 404},
		{"GET", "/none", "", 404},
		{"DELETE", "/links", "", 405},
	}
	for _, test := range tests {
		response := call(t, handler, test.method, test.path, test.body)
		if response.StatusCode != test.want {
			t.Errorf("%s %s: status %d, want %d",
				test.method, test.path, response.StatusCode, test.want)
		}
	}
}
```

These tests use the real router, the real rules and the store in memory, and they run in milliseconds. No mock is needed. They describe the service as a client sees it, so you can rebuild the inside freely.

### Exercise

Add a limit: one address (IP) may create at most ten links per minute, and more give 429. Where do you put it, which data do you need, and what must you watch when the service runs behind a proxy?

### Solution

It is a middleware around the `create` handler alone, not around everything. It holds a map from address to a counter and the start of its minute, guarded by a mutex. A background task, or a check at each request, must remove old entries, or the map grows forever. `r.RemoteAddr` contains a port, so split it with `net.SplitHostPort`. Behind a proxy, `RemoteAddr` is the proxy, and the client is in a header that the proxy sets. Trust such a header only if the request really comes from your proxy, since anyone can send it. With several copies of the service, each has its own map, so the count must live in a shared store or in the proxy.

### Key points

- A handler reads input, calls the rules and writes the answer, and nothing else.
- Translate errors to status codes in one function, and log unknown errors without showing them.
- Embed `http.ResponseWriter` to remember the status for logs.
- Test through the complete handler with `httptest` and the store in memory.

### Questions

Question: Why translate errors into status codes in one place?
Answer: All handlers then answer in the same way, and a new error needs one new line. It also makes sure that unknown errors are logged with details, while the client gets only a general message.

Question: Why does the middleware wrap the ResponseWriter?
Answer: The interface has no way to ask for the status that was sent. The wrapper embeds the original, overrides WriteHeader to remember the value and passes the call on. If WriteHeader is never called, the status is 200, so that is the start value.

Question: Should tests of an API use a mock of the store?
Answer: A simple real store in memory is usually better. The test then checks results and not which methods were called. A fake that returns errors is useful for the few cases that a real store cannot produce easily, such as a lost connection.

## Step 3: settings, a clean stop and delivery
The last file connects the parts. It also handles two moments that beginners forget: the start, when a setting may be wrong, and the end, when requests are still running.

`main.go`:

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"example.com/links/link"
	"example.com/links/web"
)

func main() {
	ctx, stop := signal.NotifyContext(
		context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(ctx, log, os.Getenv); err != nil {
		log.Error("stopped", "err", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, log *slog.Logger, env func(string) string) error {
	address := env("LISTEN")
	if address == "" {
		address = ":8080"
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	server := &http.Server{
		Handler:           web.New(link.New(link.NewMemory()), log),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       time.Minute,
	}

	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()
	log.Info("ready", "address", listener.Addr().String())

	select {
	case err := <-failed:
		return fmt.Errorf("serve: %w", err)
	case <-ctx.Done():
	}

	log.Info("stopping")
	grace, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(grace); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	if err := <-failed; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
```

### The clean stop, step by step

When a platform replaces a running version, it sends the signal `SIGTERM` and waits, often 30 seconds, before it kills the process. Without preparation, requests in progress are cut off at each release. This is what happens here:

1. `signal.NotifyContext` cancels `ctx` when the signal arrives.
2. The `select` wakes up.
3. `server.Shutdown` closes the listener, so no new connection comes in. It then waits until the running requests have finished, for at most ten seconds.
4. `Serve` returned `http.ErrServerClosed` at the start of the shutdown. That is the normal case and not a failure.
5. After it, you would close the database, since no handler uses it any more.

The context for the shutdown starts from `context.Background()`. The old `ctx` is already cancelled, so a child of it would end at once, and nobody would get any time. This mistake is common.

`failed` has a buffer of one. So the goroutine can always end, even if nobody reads the value.

`Shutdown` does not wait for your own background goroutines. If you have some, give them the context, and wait for them with a WaitGroup.

### Test the whole program

Since `run` takes its context and settings as parameters, a test can start and stop the real thing: call it in a goroutine with `LISTEN` set to `127.0.0.1:0`, send a request, cancel the context, and check that `run` returns nil. To learn the port, pass the listener in, or read it from the log.

### Build and deliver

```bash
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o links .
```

`CGO_ENABLED=0` makes a file that needs no libraries of the system. `-trimpath` removes the paths of your machine, and `-ldflags="-s -w"` leaves out debug tables to make the file smaller. Stack traces still work.

```dockerfile
FROM golang:1.26 AS build
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -o /links .

FROM scratch
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=build /links /links
USER 65534:65534
EXPOSE 8080
ENTRYPOINT ["/links"]
```

The first stage has the compiler. The second begins empty (`scratch`) and gets only the program and the certificates that it needs to call https addresses. `USER` takes away the special rights of root. If you have dependencies, copy `go.sum` as well before the download. The program is process number 1 and receives `SIGTERM` directly, because `ENTRYPOINT` is written as a list. As plain text, a shell would stand in between and might not pass the signal on.

To know which version is running, ask the program itself: `debug.ReadBuildInfo()` contains the module versions and the commit, and `go version -m links` prints them from the file.

### Before the first real traffic

| Check | Why |
|---|---|
| `go vet`, `go test -race`, `govulncheck` in the build | mistakes, races and known holes |
| Timeouts for the server, clients and the database | one slow part must not stop everything |
| Memory limit with `GOMEMLIMIT` | the container is not killed at the peak |
| `/healthz` for "alive", another address for "ready" | traffic goes only to copies that can serve |
| Metrics: requests, errors, time per request, goroutines | you see a problem before users call |
| Logs with a request id | one request can be followed |
| pprof on an internal port | the next slow day can be explained |
| Secrets from the environment or a file, never in the code | they are not in the repository or the image |

### Exercise

After each release, a few clients get "connection refused", although `Shutdown` works. The platform runs three copies behind a load balancer. What happens, and what helps?

### Solution

The platform sends `SIGTERM` and tells the load balancer at about the same time. For a moment, the balancer still sends new requests to a copy that no longer listens. So the program should first report "not ready" and go on serving for a few seconds, and only then call `Shutdown`. A short wait after the signal does this. The time that the platform allows before it kills the process must be longer than the wait plus the shutdown. Clients should also retry a refused connection, which is always safe, since nothing was sent.

### Key points

- `main` creates the context for signals and calls `run`, which returns an error.
- `Shutdown` stops new connections and waits for running requests, and it needs a fresh context with a timeout.
- Build a static file in one stage and ship only that file, running without special rights.
- Timeouts, limits, health checks, metrics and logs belong to the first release.

### Questions

Question: How do you shut down a Go HTTP server gracefully?
Answer: Wait for SIGTERM with signal.NotifyContext. Then call server.Shutdown with a new context that has a timeout. It closes the listener and waits for active requests. Afterwards stop the background work and close the database. ErrServerClosed from Serve is the expected result.

Question: Why must the context for Shutdown not come from the one that was cancelled by the signal?
Answer: A child of a cancelled context is cancelled too. Shutdown would return at once with an error, and running requests would be cut off when the program ends. Start from context.Background and add a timeout.

Question: Why put the logic in run and not in main?
Answer: run takes a context, a logger and settings and returns an error, so tests can start and stop the program. Deferred calls also run, because os.Exit is called only in main after run has returned.

Question: Why is a Go container image often so small?
Answer: The compiler produces one file that contains all code. Without cgo, it needs no system libraries, so the final image holds little more than that file, certificates and perhaps zone data. A smaller image also has fewer parts that could have security holes.
