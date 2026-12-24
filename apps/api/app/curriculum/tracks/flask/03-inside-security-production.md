---
title: Inside Flask, security and production
level: advanced
---

## Contexts: how request and current_app work
You import `request` once at the top of a file. Yet each view sees its own request, even when eight threads work at the same time. How can one name mean eight things? The answer explains a well-known error message and is a favorite interview topic.

### A stand-in that asks "who is active?"

`request`, `session`, `current_app` and `g` are **proxies**. A proxy is a small object that holds no data. For every access it looks up the real object that is active at this moment and passes the access on.

"At this moment" is stored in a **context variable** from Python's module `contextvars`. Its value is separate for each thread and also for each async task. The principle fits into a few lines:

```python
from contextvars import ContextVar
from threading import Thread

active = ContextVar("active")


class Proxy:
    def __getattr__(self, name):
        try:
            return getattr(active.get(), name)
        except LookupError:
            raise RuntimeError("Working outside of request context") from None


class Request:
    def __init__(self, path):
        self.path = path


request = Proxy()
results = {}


def handle(path):
    token = active.set(Request(path))
    results[path] = request.path
    active.reset(token)


threads = [Thread(target=handle, args=(p,)) for p in ("/a", "/b")]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(sorted(results.items()))

try:
    request.path
except RuntimeError as error:
    print(error)
```

Output:
```text
[('/a', '/a'), ('/b', '/b')]
Working outside of request context
```

Flask does the same with more care. When a request begins, it sets the context. When it ends, it removes it.

### Two groups of names

| Name | Available | Meaning |
|---|---|---|
| `current_app` | with an app context | the active app |
| `g` | with an app context | storage for helpers, empty at each start |
| `request` | only during a request | the request |
| `session` | only during a request | the session of this browser |

During a request, all four work. In a command that you start with `flask`, only the first two do, since there is an app but no request.

### The errors

`Working outside of application context` means: you used `current_app`, `g`, or an extension that needs them, while nothing was active. Typical places are the top level of a module, a plain script, and a new thread.

```python
def nightly_clean_up():
    with app.app_context():
        remove_old_drafts(current_app.config["DRAFT_DAYS"])
```

`Working outside of request context` means that code needs `request` or `session` without a request. Opening a fake request only to silence it is the wrong cure outside of tests. Change the function so that it takes what it needs as arguments.

### Work in threads

A new thread has no context. If a view starts one, copy the plain values first:

```python
from flask import Flask, current_app, request
from threading import Thread

app = Flask(__name__)
app.config["SENDER"] = "info@example.com"
sent = []


def send_later(real_app, address):
    with real_app.app_context():
        sent.append((current_app.config["SENDER"], address))


@app.post("/invite")
def invite():
    real_app = current_app._get_current_object()
    thread = Thread(target=send_later, args=(real_app, request.form["to"]))
    thread.start()
    thread.join()
    return "", 204


app.test_client().post("/invite", data={"to": "ben@example.com"})
print(sent)
```

Output:
```text
[('info@example.com', 'ben@example.com')]
```

`_get_current_object()` takes the real app out of the proxy. The proxy itself would find nothing in the new thread. `join` is here only to make the output certain. For real work use a job queue, as a later lesson explains.

### The way of a request

1. The server calls `app(environ, start_response)`. This is the WSGI interface.
2. Flask builds the request object, finds the route and sets the contexts.
3. The functions of `before_request` run. If one returns something, the view is skipped.
4. The view runs. An exception goes to the matching error handler.
5. The functions of `after_request` get the response and may change it, in reverse order.
6. The session is written into the cookie, and the response is sent.
7. The functions of `teardown_request` and `teardown_appcontext` run, always, also after an error.

Use `after_request` for headers. Use teardown to close things. It is the only step that runs in every case.

If a response is **streamed** with a generator, the generator runs while the response is sent, when the view has already returned. If it needs `request`, wrap it with `stream_with_context`.

### Exercise

`g.count = 0` stands in one `before_request` function, and each view adds one. The page always shows 1, although many requests come. Why, and what would you use?

### Solution

`g` lives for one context, so it is new for each request. It is made for sharing things within a request, such as the user or a database session. A count over all requests needs a place outside: the database or a shared store such as Redis. A global variable would not do either, because each worker process has its own.

### Key points

- `request`, `session`, `current_app` and `g` are proxies to the active context.
- The active context is kept per thread and per async task.
- Outside of a request open `app.app_context()`, and pass plain values to threads.
- Teardown functions run always, and `before_request` can end a request early.

### Questions

Question: How can request be a global import and still be correct in several threads?
Answer: It is a proxy. Each access looks up the active request in a context variable, and each thread or async task has its own value there.

Question: What is the difference between g and session?
Answer: g lives on the server for one request and is then thrown away. session belongs to one browser and comes back with each request, by default in a signed cookie.

Question: A function works in a view but fails in a background thread with "Working outside of application context". What do you do?
Answer: Open the app context in the thread with the real app object and pass the values from the request as arguments. The thread has no active context of its own.

Question: Where do you close a database connection?
Answer: In a function registered with teardown_appcontext. It runs at the end of every request, also when the view raised an exception, which is not certain for after_request.

## Security for Flask apps
Flask protects you in some places: templates escape, session cookies are signed, `send_from_directory` stays in its folder. Everything else is in your hands, because a small framework cannot know your rules. This lesson collects what a review looks for.

### The list

| Danger | How it happens | Protection |
|---|---|---|
| XSS | user text as HTML | escaping, no `safe`, a content policy |
| CSRF | another site posts a form | token in each form, `SameSite` cookie |
| SQL injection | joined SQL | parameters |
| Broken access | id in the address is not checked | owner in the query |
| Open redirect | unchecked `next` | only own paths |
| Template injection | input in the template source | pass values as variables |
| Path traversal | file name from the user | own names, `send_from_directory` |
| SSRF | server loads an address from the user | list of allowed hosts |
| Code execution | debug mode, `pickle`, `eval` | never with outside data |

### SQL injection, shown

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (name TEXT, secret TEXT)")
db.execute("INSERT INTO users VALUES ('ana', 'blue'), ('ben', 'red')")
name = "x' OR '1'='1"

joined = f"SELECT secret FROM users WHERE name = '{name}'"
print(db.execute(joined).fetchall())
print(db.execute("SELECT secret FROM users WHERE name = ?", (name,)).fetchall())
```

Output:
```text
[('blue',), ('red',)]
[]
```

In the first query, the quote in the input ends the text, and the rest becomes part of the command. In the second one, the value travels separately and stays a value. SQLAlchemy does this for you, except when you put an f-string into `text()`.

### Cookies and headers

```python
from flask import Flask, session

app = Flask(__name__)
app.config.update(
    SECRET_KEY="only-for-this-example",
    SESSION_COOKIE_SECURE=True,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    PERMANENT_SESSION_LIFETIME=8 * 3600,
)


@app.after_request
def add_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = "default-src 'self'"
    response.headers["Referrer-Policy"] = "same-origin"
    return response


@app.get("/")
def home():
    session["seen"] = True
    return "ok"


response = app.test_client().get("/")
cookie = response.headers["Set-Cookie"]
print([part in cookie for part in ("Secure", "HttpOnly", "SameSite=Lax")])
print(response.headers["Content-Security-Policy"])
```

Output:
```text
[True, True, True]
default-src 'self'
```

`Secure` sends the cookie only over HTTPS. `HttpOnly` hides it from JavaScript, so an XSS hole cannot simply steal it. This is on by default. `SameSite=Lax` keeps the browser from sending it with posts from other sites.

The **Content-Security-Policy** tells the browser where scripts and styles may come from. With `'self'`, scripts inside the page do not run, neither the attacker's nor yours. So move your own code into files, or allow single scripts by a random **nonce**. The extension Flask-Talisman sets such headers together.

`PERMANENT_SESSION_LIFETIME` has an effect only if you set `session.permanent = True` at login. Otherwise the cookie ends when the browser closes.

### Limits

Nothing in Flask stops a program that tries a thousand passwords per minute. The extension Flask-Limiter does: `@limiter.limit("5 per minute")` on the login view. Give it a shared storage such as Redis, or each worker counts on its own. Also limit the size of bodies with `MAX_CONTENT_LENGTH`, and the length of every text field.

### Secrets

`SECRET_KEY` must be long and random. Make one with this command:

```bash
python -c "import secrets; print(secrets.token_hex())"
```

It belongs in the environment. To change it without signing everybody out, recent Flask versions accept old keys for reading in `SECRET_KEY_FALLBACKS`. New cookies get the new key, and after some time you remove the old one.

Links in mails, for example for a password reset, can carry a signed value with an age. Flask's own library for signatures does this:

```python
from itsdangerous import BadSignature, URLSafeTimedSerializer

signer = URLSafeTimedSerializer("only-for-this-example", salt="reset-password")
token = signer.dumps({"user": 7})
print(signer.loads(token, max_age=3600))
try:
    signer.loads(token[:-2] + "xx", max_age=3600)
except BadSignature:
    print("changed or not from us")
```

Output:
```text
{'user': 7}
changed or not from us
```

`salt` separates purposes, so a token for a newsletter cannot reset a password. A reset link should work only once. Put a part of the present password hash into the data and compare it. After the change it no longer fits.

### Dependencies

Your app is mostly code by others. Pin versions in a lock file, let a tool such as `pip-audit` compare them with known holes in the build, and update regularly.

### Exercise

Find the problems:

```python
@app.get("/export")
def export():
    name = request.args["file"]
    rows = db.execute(f"SELECT * FROM reports WHERE user = {request.args['user']}")
    write_csv(f"/srv/exports/{name}", rows)
    return send_file(f"/srv/exports/{name}")
```

### Solution

There is no login check, and the user id comes from the address, so anybody exports data of anybody. The SQL is joined and open to injection. `name` can be `../../etc/cron.d/job`, so the view writes to and reads from any path the process may touch. And a GET changes files. Take the user from the session, use a parameter, build the CSV in memory with a fixed name, and send it as an attachment.

### Key points

- Parameters for SQL, variables for templates, own names for files.
- Set `Secure`, `HttpOnly` and `SameSite`, and a content policy without inline scripts.
- Limit login attempts with a shared counter.
- Use signed, timed tokens with a purpose for links in mails.

### Questions

Question: What do HttpOnly, Secure and SameSite protect against?
Answer: HttpOnly keeps JavaScript from reading the cookie after an XSS. Secure keeps it off plain HTTP connections. SameSite limits when the browser sends it from other sites, which reduces CSRF.

Question: How do you build a safe password reset link?
Answer: A signed token with the user id, a purpose and a maximum age, or a random token of which the database keeps only a hash. It works once, and the answer to the request is the same whether the address exists or not.

Question: Why does a Content-Security-Policy break inline scripts, and why is that good?
Answer: The browser cannot tell your inline script from an injected one, so a strict policy refuses both. Move your code to files or mark it with a nonce. Injected code then does not run even if escaping was forgotten.

Question: How do you change SECRET_KEY without signing everybody out?
Answer: Set the new key and put the old one into SECRET_KEY_FALLBACKS. Old cookies are still accepted, and new ones are signed with the new key. Remove the fallback when the old sessions have ended.

## WSGI servers, workers and deployment
`flask run` prints a warning: do not use it in production. So what do you use? To choose well, you need to know what stands between the network and your view.

### WSGI

**WSGI** is an agreement between Python web servers and apps. The app is a callable that takes a dictionary with the request and a function for the status:

```python
def app(environ, start_response):
    path = environ["PATH_INFO"]
    start_response("200 OK", [("Content-Type", "text/plain")])
    return [f"You asked for {path}".encode()]


def call(app, path):
    seen = {}

    def start_response(status, headers):
        seen["status"] = status

    environ = {"PATH_INFO": path, "REQUEST_METHOD": "GET"}
    body = b"".join(app(environ, start_response))
    return seen["status"], body.decode()


print(call(app, "/lake"))
```

Output:
```text
('200 OK', 'You asked for /lake')
```

`call` plays the server. A `Flask` object is such a callable too. So any WSGI server can run any WSGI app, and you can wrap one: a **WSGI middleware** is a callable that contains another one.

The call is synchronous. The worker is busy from the first line to the last. This single fact explains most questions about capacity.

### A production server

**Gunicorn** is a common choice on Linux. **Waitress** also runs on Windows.

```bash
gunicorn "trails:create_app()" \
  --workers 3 --threads 4 \
  --bind 0.0.0.0:8000 \
  --timeout 30 --max-requests 2000 --max-requests-jitter 200
```

- A **worker** is a process with its own memory and its own Python interpreter. Several workers use several processor cores.
- **Threads** inside a worker share memory. While one waits for the database, another can run. Because of Python's global lock, they do not calculate in parallel in the usual build.
- `--timeout` ends workers that hang.
- `--max-requests` replaces a worker after some time, which limits the effect of slow memory leaks. It does not repair them.

Here, 12 requests can run at once. A common start is one or two workers per core with a few threads. Then measure.

A small calculation helps: if a request takes 0.2 seconds, one thread serves 5 per second, and 12 threads serve 60. If a call to another service takes 3 seconds, the same 12 threads serve only 4 per second. That is why slow calls need time limits and long work needs a queue.

### What several processes mean

Each worker has its own copy of all variables. A counter, a cache or a login attempt list in a global variable gives a different answer depending on the worker. Shared data belongs in the database or in Redis. The same is true for files on the disk, once you have more than one server.

The number of database connections multiplies: workers times pool size. Compare it with the limit of the database.

### Behind a proxy

In front stands **nginx** or the load balancer of a platform. It ends HTTPS, serves static files, and holds slow clients, so that no worker waits for a phone with bad reception.

Your app then sees the address of the proxy and plain HTTP. `url_for(..., _external=True)` gives `http://` links, and `request.remote_addr` is the same for everybody. The proxy sends the original values in headers. Tell Flask to trust exactly one proxy:

```python
from werkzeug.middleware.proxy_fix import ProxyFix

app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
```

> Do this only if a proxy really stands in front and sets these headers. Otherwise any client can send them and invent its address.

### An image

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --no-create-home web
USER web
EXPOSE 8000
CMD ["gunicorn", "trails:create_app()", "--bind", "0.0.0.0:8000", "--threads", "4"]
```

The requirements are copied first, so the packages are installed again only when the list changes. The app runs without root rights. Migrations run as a separate step before the new version starts, and not in each container.

### Health and logs

Add `/health` that answers 200 without touching the database, and `/ready` that runs `SELECT 1`. The platform restarts a container only for the first and stops sending requests for the second.

Write logs to standard output. `app.logger` is an ordinary Python logger. Configure logging before you create the app, or Flask adds its own handler when the logger is first used. With `log.info("report %s saved", report.id)`, the text is built only if the level is on. An id for each request, set in `before_request` and added to each line, lets you follow one request. For exceptions, a service or tool that collects them with the traceback is worth its effort.

At a stop signal, Gunicorn lets running requests end. The limit is `--graceful-timeout`. Give the platform a bit more time than that.

### Exercise

Users say that the counter "visitors today" jumps between 41, 38 and 45 at each reload. The code uses a global variable. The server runs `--workers 3`. Explain it, and say why `--workers 1` is no solution.

### Solution

Each worker counts the requests that it got. A reload reaches one of the three by chance. With one worker, the number would be consistent, but it would be lost at each restart, and only one process would serve everybody. Two threads could also read and write the variable at the same time and lose a count. Store it outside, for example with the atomic `INCR` of Redis or an update in the database.

### Key points

- WSGI is a synchronous call, so a worker or thread is busy for the whole request.
- Workers use cores, threads use waiting time. Measure to find the numbers.
- Global variables are not shared between workers.
- Behind a proxy use `ProxyFix` with the exact number of proxies.
- The app runs without root, logs to standard output, and has separate health and readiness checks.

### Questions

Question: Why should flask run not serve real users?
Answer: The development server is not built for load, stability or attacks. Production uses a WSGI server such as Gunicorn with several workers, usually behind a proxy that handles HTTPS and static files.

Question: How do you choose the number of workers and threads?
Answer: Workers follow the number of cores, since each is a process. Threads help when requests mostly wait for the database or other services. I start with one or two workers per core and a few threads, then measure latency, CPU and memory.

Question: What does ProxyFix do, and when is it dangerous?
Answer: It takes the client address, protocol and host from the headers that the proxy sets. If no proxy stands in front, or the number is too high, clients can send these headers themselves and fake their address.

Question: What is WSGI, and how does it differ from ASGI?
Answer: The standard interface between Python web servers and apps: a callable that receives the environment and a start_response function and returns the body. It is synchronous. ASGI is the newer interface for async apps and WebSockets.

## Slow work, caching and finding what is slow
A visitor uploads a photo, and the page takes 14 seconds, because the view makes five sizes of it. During this time the worker serves nobody else. Three questions solve most such cases. Can it happen later? Can the result be kept? What is really slow?

### Later: a job queue

The view puts a **job** into a queue and answers at once. A separate process, the **worker**, does the job. Common libraries are Celery, RQ and Dramatiq, usually with Redis or RabbitMQ between the two.

```python
# jobs.py
from celery import shared_task


@shared_task(bind=True, max_retries=3)
def make_sizes(self, photo_id):
    try:
        resize_all(photo_id)
    except StorageDown as error:
        raise self.retry(exc=error, countdown=30 * 2 ** self.request.retries)


# in the view
photo = save_photo(request.files["photo"])
db().commit()
make_sizes.delay(photo.id)
return {"id": photo.id, "state": "processing"}, 202
```

Rules that prevent trouble:

- Pass ids and not objects. The job loads the present state itself.
- Commit first, then add the job. Otherwise the worker may look for a row that does not exist yet.
- A job may run twice, for example after a crash. Write it so that a repeat does no harm.
- Give each job a time limit, and look at the length of the queue.
- A job has no request. If it needs settings, run it in an app context.

For very small apps, a table with jobs and a command that a timer starts each minute is enough. Do not start plain threads in views. They die with the worker, and nobody sees their errors.

### Kept: caching

Before you cache, decide how old the value may be and what it depends on. This small decorator shows the idea:

```python
from functools import wraps


def cached(store, seconds, now):
    def decorate(function):
        @wraps(function)
        def wrapper(*args):
            key = (function.__name__, args)
            hit = store.get(key)
            if hit and hit[0] > now():
                return hit[1]
            value = function(*args)
            store[key] = (now() + seconds, value)
            return value
        return wrapper
    return decorate


clock = [0]
calls = []


@cached(store={}, seconds=60, now=lambda: clock[0])
def weather(place):
    calls.append(place)
    return f"sun in {place}"


weather("Lake"), weather("Lake"), weather("Ridge")
clock[0] = 61
weather("Lake")
print(calls)
```

Output:
```text
['Lake', 'Ridge', 'Lake']
```

The arguments are part of the key. A forgotten argument, above all the user, shows one person the data of another.

A dictionary lives in one process. In production, use the extension Flask-Caching with Redis: `@cache.memoize(timeout=60)` for functions and `@cache.cached(timeout=60)` for whole views. The second one uses only the path as the key, so never put it on a page that looks different for each user.

The browser can also keep things. `response.cache_control.max_age = 3600` allows it for an hour. With an **ETag**, the browser asks "still the same?" and gets a short 304 without a body:

```python
from flask import Flask, make_response, request

app = Flask(__name__)


@app.get("/map")
def trail_map():
    response = make_response("a large map")
    response.add_etag()
    return response.make_conditional(request)


client = app.test_client()
tag = client.get("/map").headers["ETag"]
again = client.get("/map", headers={"If-None-Match": tag})
print(again.status_code, len(again.data))
```

Output:
```text
304 0
```

This saves transfer, not the work of the view.

### What is really slow

Measure before you change anything. In most Flask apps the time goes into the database or into other services, and rarely into Python.

1. Find the slow address in the log of the proxy or in a monitoring tool. Look at the slowest 5 percent and not at the average.
2. Count the SQL statements of this one request. Fifty statements mean an N+1 problem. One slow statement needs an index, so ask the database for its plan.
3. Look for calls to other services. Each needs a timeout: `requests.get(url, timeout=(3, 10))`. Without one, the call may wait for ever and hold the worker.
4. Only then use a profiler. `ProfilerMiddleware` from Werkzeug wraps the app and prints where the time went.

For calls to other services, use one `requests.Session` or HTTP client that keeps connections open. It saves a new handshake for each call. If one view needs three independent answers, ask at the same time with a small thread pool or an async view.

Large downloads should not be built in memory. Return a generator, which sends the CSV line by line, or let the proxy send the file.

### Exercise

A dashboard needs 4 seconds: 0.1 s for its own data, 1.3 s each for three calls to other services. The numbers may be five minutes old. What do you do?

### Solution

First the timeouts, so that a hanging service cannot block workers. Then run the three calls at the same time, and the page takes about 1.4 s. As the numbers may be old, a job can fetch them every five minutes and store them. Then the page takes 0.1 s, does not depend on the other services, and can show how old each number is.

### Key points

- Move work of more than a second out of the request, and pass ids to jobs.
- A job may run twice, so make a repeat harmless.
- The cache key contains everything the result depends on, also the user.
- Every outside call needs a timeout, and measuring comes before optimizing.

### Questions

Question: Why do you add the job only after the commit?
Answer: The worker is another process and may start at once. Before the commit it cannot see the new row and fails. If the transaction is rolled back, the job would also be about something that never existed.

Question: What is wrong with starting a thread in a view for a long task?
Answer: The thread has no context, its errors are lost, it competes with requests in the same process, and it dies when the worker is replaced. A queue stores the job, repeats it and shows its state.

Question: When does cache.cached show wrong data to users?
Answer: When the page depends on something that is not in the key, such as the signed-in user, the language or the query. The first visitor's version is then shown to everyone.

Question: A view hangs sometimes and all workers are busy, although the CPU is idle. What do you check?
Answer: Calls to other services without a timeout, and locks in the database. Waiting requests hold their threads. Add timeouts, look at the traces, and move slow calls into jobs.
