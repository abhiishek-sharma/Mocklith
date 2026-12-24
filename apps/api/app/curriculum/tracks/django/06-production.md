---
title: Django in production
level: advanced
---

## Caching
The start page shows the ten most liked recipes. It is the same for everybody and changes slowly, but it is calculated again for each of a thousand visitors per minute. A **cache** keeps a finished result for a while and hands it out.

### The cache interface

```python
import django
from django.conf import settings
from django.core.cache import cache

settings.configure(
    CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
)
django.setup()

calls = 0


def top_recipes():
    global calls
    calls += 1
    return ["Omelet", "Pea soup"]


for _ in range(3):
    names = cache.get_or_set("top-recipes", top_recipes, timeout=300)
print(names, "calculated", calls, "time")

print(cache.get("missing"), cache.get("missing", "default"))
cache.set("visits", 1, timeout=None)
print(cache.incr("visits"), cache.add("visits", 100), cache.get("visits"))
cache.delete("top-recipes")
print(cache.get("top-recipes"))
```

Output:
```text
['Omelet', 'Pea soup'] calculated 1 time
None default
2 False 2
None
```

`get_or_set` reads the value or calculates and stores it. `add` stores only if the key is free. `timeout` is in seconds. The default is 300, and `None` means no end.

A cache may lose anything at any time. It is a copy, never the only place of a value.

| Backend | Shared by | For |
|---|---|---|
| Redis, Memcached | all processes and servers | production |
| database table | all | small sites without Redis |
| local memory | one process only | development |
| dummy | nobody | switched off |

The local memory backend is the default. With four worker processes, each has its own copy, and `cache.delete` clears only one of them. This looks like a random bug.

### What to cache

**A value**, as above. This is the most precise way, and you should start with it.

**A piece of a template:**

```html
{% load cache %}
{% cache 600 sidebar request.user.pk %}
  ... expensive part ...
{% endcache %}
```

The words after the name become part of the key. Here, each user has a copy. If a QuerySet is used only inside the block, it does not even run when the copy exists, because QuerySets are lazy.

**A whole page:** `@cache_page(60 * 15)` on a view stores the response by its address. It heeds the header `Vary`: a page that used the session or the user carries `Vary: Cookie`, so each visitor has an own copy. That is safe and nearly useless for signed-in users, since nobody shares. Use it for public pages without a session.

**In the browser and in proxies:** `cache_control(public=True, max_age=3600)` sets the header. For pages with private data use `never_cache` or `cache_control(private=True)`.

### When the data changes

This is the hard part. There are three ways, often combined.

1. **Wait.** A short timeout, and nobody minds that the list is five minutes old. Use this whenever you can.
2. **Delete.** Remove the key when the data changes, after the commit: `transaction.on_commit(lambda: cache.delete(key))`. Deleting before the commit lets another request store the old value again.
3. **Change the key.** Put the version into it: `f"recipe:{recipe.pk}:{recipe.updated_at.timestamp()}"`. A changed recipe has a new key, and old copies end by themselves.

`update()` and changes in the admin or by scripts must be thought of too, if you delete by hand.

### Dangers

**The wrong person's data.** If a cached value depends on the user, the language or the currency, that belongs in the key. A forgotten user id shows a stranger's orders. Ask of each cached thing: is it right for everybody who gets this key?

**The stampede.** A popular key ends, and 200 requests calculate it at the same moment. The database falls over just when most visitors are there. Let one request do the work:

```python
def cached_top():
    names = cache.get("top")
    if names is None:
        if cache.add("top-lock", 1, timeout=30):
            names = top_recipes()
            cache.set("top", names, 300)
            cache.set("top-old", names, 3600)
            cache.delete("top-lock")
        else:
            names = cache.get("top-old", [])
    return names
```

`add` succeeds for only one of them. The others show the old copy. Another way is a task that renews the value every few minutes, so no visitor ever waits.

**Caching a problem.** A page with 200 queries is quick from the cache and slow for the first visitor after each change. Repair the queries first.

### Cached properties

`@cached_property` from `django.utils.functional` keeps a result on **one object**, for the length of a request. It is good for a value that a template asks for three times. It has nothing to do with the cache backend.

### Exercise

The detail page of a recipe is cached with `@cache_page(600)`. Two complaints come in: a signed-in cook sees changes only after ten minutes, and the page is still slow for signed-in people. Explain both, and suggest something better.

### Solution

`cache_page` stores the whole response for ten minutes and knows nothing about changes. For signed-in people, the page varies by cookie, so each has an own copy, and the first call of each person is slow. Better: do not cache the page. Load its data with few queries, and cache only the expensive shared parts, such as "similar recipes", under a key that contains the recipe's `updated_at`. A change then makes a new key at once.

### Key points

- Cache values with `get_or_set`, and treat every value as something that may be gone.
- Local memory is not shared by processes. Use Redis or Memcached in production.
- Everything that the result depends on belongs in the key.
- Prefer short timeouts or keys with a version to deleting by hand.

### Questions

Question: What must you check before you cache something?
Answer: On what the result depends, since user, language and rights must be part of the key. How old it may be. What happens when it ends under load. And whether the slow part cannot be repaired instead.

Question: You delete a key after an edit, but some visitors still see the old value. Why?
Answer: Perhaps each process has its own local memory cache, so only one copy was deleted. Or the key was deleted before the commit, and another request stored the old data again. Use a shared cache, and delete in on_commit.

Question: Why does cache_page help little for signed-in users?
Answer: The response depends on the session cookie, so Django keeps a separate copy for each visitor. The copies are rarely used twice. Cache shared pieces instead of the whole page.

Question: What is a cache stampede?
Answer: Many requests find the same key missing at the same time and all do the expensive work. Prevent it with a lock so that one renews while the others get the old value, or renew it in the background before it ends.

## Slow work: tasks, mail and async views
A request should be over in a fraction of a second. Sending mail, making a PDF and asking other services take longer. This lesson shows how to move work out of the request, and where async views help.

### Tasks

Since version 6.0, Django has a common interface for background tasks:

```python
import django
from django.conf import settings

settings.configure(INSTALLED_APPS=["__main__"])
django.setup()

from django.tasks import task


@task()
def count_letters(text):
    print("working on", text)
    return len(text)


@task(priority=5)
def broken():
    raise ValueError("no oven")


result = count_letters.enqueue("soup")
print(result.status, result.return_value)
result = broken.enqueue()
print(result.status, result.errors[0].exception_class_path)
```

Output:
```text
working on soup
SUCCESSFUL 4
FAILED builtins.ValueError
```

`enqueue` puts the call into a queue, with arguments that can be written as JSON. Which queue this is depends on the setting `TASKS`. The two backends in Django are for development and tests. `ImmediateBackend`, the default, runs the task at once in the same process, as you see above. `DummyBackend` only stores it. For production you need a backend from a package that keeps tasks in a database or Redis, with a **worker** process of its own that runs them.

Older projects, and many large ones, use **Celery** directly:

```python
from celery import shared_task


@shared_task(autoretry_for=(ConnectionError,), retry_backoff=True, max_retries=5)
def send_receipt(order_id):
    order = Order.objects.get(pk=order_id)
    if order.receipt_sent_at:
        return
    mail_receipt(order)
    Order.objects.filter(pk=order_id).update(receipt_sent_at=timezone.now())
```

`send_receipt.delay(order.pk)` puts it into the queue. Celery adds second tries, schedules (Celery beat) and chains of tasks. The rules are the same everywhere:

- **Pass ids**, not objects. The object may have changed until the worker starts.
- **Start after the commit**, with `transaction.on_commit`. Otherwise the worker may not find the row.
- **Be ready to run twice.** Queues repeat a task when a worker dies. Check at the start whether the work is done.
- **Watch it.** The number of waiting tasks and of failed ones belong in your monitoring.

### Mail

```python
from django.core.mail import EmailMultiAlternatives

message = EmailMultiAlternatives(
    subject="Your order",
    body=text,
    to=[order.email],
    reply_to=["help@example.com"],
)
message.attach_alternative(html, "text/html")
message.send()
```

`send_mail` is the short form for plain text. Sending waits for the mail server, so do it in a task. In development, the console backend prints mails, and in tests they land in `mail.outbox`. The backend is set in `MAILERS` in the newest version, and in `EMAIL_BACKEND` and its neighbors before that.

Never put user input into the subject without thought. Django refuses line breaks there, because they could add headers of an attacker.

### Async views

A normal worker process handles one request at a time per thread. If a view waits two seconds for three other services, the thread is blocked for all that time. An `async def` view gives the time back:

```python
import asyncio

import httpx
from django.http import JsonResponse


async def dashboard(request):
    async with httpx.AsyncClient(timeout=3) as client:
        weather, prices = await asyncio.gather(
            client.get("https://api.example.com/weather"),
            client.get("https://api.example.com/prices"),
        )
    return JsonResponse({"weather": weather.json(), "prices": prices.json()})
```

Both calls run together, so the view takes as long as the slower one. This works under any server. The gain in **capacity**, thousands of waiting requests in one process, comes only with an ASGI server such as Uvicorn, and only if all middleware layers support async. One old layer forces a thread for each request.

The ORM has async methods with an `a` in front: `await Recipe.objects.aget(pk=5)`, `async for recipe in queryset`, `await recipe.asave()`. Under the surface, they still use a thread. Transactions have no async form. Put such code into a normal function and call it with `await sync_to_async(place_order)(user.pk)`.

If you call a normal ORM method in an async view, Django raises `SynchronousOnlyOperation`. That is a protection. A blocking call would stop every other request on this event loop. Django cannot protect you from `time.sleep` or `requests.get`.

For five quick queries and a template, a normal view is simpler and just as fast. Use async for several outside calls, for long streams and for server-sent events. For WebSockets there is the package Channels.

### Which tool?

| Situation | Tool |
|---|---|
| must happen, may take long, may fail | task with a queue |
| the user needs the answer now, from several services | async view |
| every night | command with cron, or a schedule of the queue |
| tiny, may be lost | do it in the request, or leave it |

### Exercise

After an order, the view sends a mail and calls a warehouse service, all inside `transaction.atomic()`. Sometimes the warehouse is down, and the page shows an error, though the customer got a mail. Put it in order.

### Solution

The mail went out, then the call failed, and the transaction was undone. So there is a mail without an order. Inside the block, save only the order and its lines. After the commit, start two tasks: `transaction.on_commit(lambda: send_receipt.enqueue(order.pk))` and the same for the warehouse. The warehouse task repeats when the service is down and passes the order number as a key, so a repetition does not send the goods twice. The customer gets an answer at once, whatever state the warehouse is in.

### Key points

- Work that takes long or can fail goes to a queue with its own worker.
- Pass ids, start tasks after the commit, and make them safe to repeat.
- Django's built-in task backends are for development. Production needs a real one.
- Async views help while waiting for several services, not with queries or calculation.

### Questions

Question: Why do you pass an id to a task and not the object?
Answer: The arguments must be written as JSON or a similar form, and the row may change before the worker starts. With the id, the task loads the present state.

Question: Would you make a view async that runs five quick queries and renders a page?
Answer: Usually not. Async helps with long waits on several services or many open connections. Here it adds complexity, the ORM still uses a thread, and the queries do not become faster.

Question: What is sync_to_async for?
Answer: It runs a normal, blocking function in a thread, so that an async view can await it without stopping the event loop. You need it for transactions and for libraries without async support.

Question: A task runs twice and the customer gets two mails. What do you change?
Answer: Queues deliver at least once, so the task must check whether it has done its work. Store a time such as receipt_sent_at and return early if it is set. A small gap remains between sending and storing, which is acceptable for mail but not for payments, where you also pass a key to the payment service.

## Security
Django protects you from many attacks without any work of yours. Interviewers want to hear which ones, how, and where the protection ends.

### What Django does

| Attack | Protection | How you can break it |
|---|---|---|
| SQL injection | the ORM sends values apart from the SQL | f-strings in `raw()`, `extra()` or a cursor |
| Cross-site scripting | templates escape values | `\|safe`, `mark_safe`, values in `<script>` |
| Cross-site request forgery | a token in each POST | `csrf_exempt`, changes in a GET |
| Clickjacking | `X-Frame-Options: DENY` | removing the middleware |
| Forged host | `ALLOWED_HOSTS` | `["*"]` |
| Stolen passwords | slow salted hashes | setting `password` directly |

**Clickjacking** means that a foreign page loads your site in an invisible frame and leads the visitor to click there. A **forged host** could make the password reset mail contain a link to the attacker's site.

What Django cannot know are your rules. Whether Omar may see order 17 is your code. Missing checks of this kind are the most common serious holes in Django sites.

### Settings for production

```python
DEBUG = False
SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
ALLOWED_HOSTS = ["kitchen.example.com"]
CSRF_TRUSTED_ORIGINS = ["https://kitchen.example.com"]
SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 3600
```

- `DEBUG = True` shows code, settings and variables to every visitor who causes an error.
- `SECRET_KEY` signs sessions of the cookie engine, password reset links and other tokens. Whoever has it can forge them. If it leaks, replace it. `SECRET_KEY_FALLBACKS` can hold the old key for a while, so that running sessions survive.
- `SECURE_PROXY_SSL_HEADER` tells Django that the proxy ended HTTPS. Set it only if your proxy always sets or removes this header. Otherwise clients can fake it.
- `SECURE_HSTS_SECONDS` tells browsers to use only HTTPS for this time. Start small. You cannot take it back from browsers that have seen it.

`python manage.py check --deploy` reads your settings and lists what is missing. Run it in the build.

### Content Security Policy

A **Content Security Policy** (CSP) is a header that lists where scripts may come from. Even if an attacker gets a script into your page, the browser refuses to run it. Django has had the middleware since version 6.0:

```python
import django
from django.conf import settings
from django.http import HttpResponse
from django.test import Client
from django.urls import path
from django.utils.csp import CSP

settings.configure(
    ROOT_URLCONF="__main__",
    ALLOWED_HOSTS=["testserver"],
    MIDDLEWARE=[
        "django.middleware.security.SecurityMiddleware",
        "django.middleware.csp.ContentSecurityPolicyMiddleware",
        "django.middleware.clickjacking.XFrameOptionsMiddleware",
    ],
    SECURE_CSP={"default-src": [CSP.SELF], "img-src": [CSP.SELF, "data:"]},
)
django.setup()
urlpatterns = [path("", lambda request: HttpResponse("hello"))]

headers = Client().get("/").headers
for name in ("Content-Security-Policy", "X-Frame-Options", "Referrer-Policy"):
    print(name, "=", headers[name])
```

Output:
```text
Content-Security-Policy = default-src 'self'; img-src 'self' data:
X-Frame-Options = DENY
Referrer-Policy = same-origin
```

With `SECURE_CSP_REPORT_ONLY`, browsers only report problems. Begin with it on an existing site, since inline scripts will stop working. For single inline scripts, use `CSP.NONCE`, a random value per request that the template repeats in the script tag.

### Uploads

Serve uploaded files from another domain, or force a download. An HTML or SVG file on your own domain runs scripts with the rights of your site. Limit the size, check the content, and give files new names. Never put `MEDIA_ROOT` in a place where the server runs code.

### Login

Django does not limit login attempts. Add a package such as django-axes, or a limit in the proxy. Offer a second factor, at least for staff. Give the same answer for unknown users and wrong passwords, which Django's own views do.

### Pickle and other traps

- Never `pickle.loads` data from outside. It can run code. Django's cache uses pickle, so keep Redis unreachable from outside.
- `redirect(request.GET["next"])` without a check sends visitors to foreign sites.
- Logs must not hold passwords or tokens. Mark views with `@sensitive_post_parameters("password")`, so that error reports leave them out.
- Update quickly. Django announces security releases, and your own list of packages needs the same care. A tool such as `pip-audit` in the build compares it with known holes.

### Exercise

Find four problems.

```python
@csrf_exempt
def search(request):
    word = request.GET["q"]
    sql = f"SELECT * FROM recipes_recipe WHERE title LIKE '%{word}%'"
    recipes = Recipe.objects.raw(sql)
    return HttpResponse(f"<h1>Results for {word}</h1>" + make_list(recipes))
```

### Solution

1. SQL injection: `word` becomes part of the command. Use `Recipe.objects.filter(title__icontains=word)`. 2. Cross-site scripting: `word` goes into the HTML without escaping. Use a template or `format_html`. 3. `csrf_exempt` is not needed for a GET and will be copied one day. 4. All recipes are found, also drafts of others. Start from the QuerySet of visible ones. A missing `q` also gives an error page, because `request.GET["q"]` raises. Use `.get("q", "")`.

### Key points

- Django guards against injection, scripts, forged requests and frames, unless you go around it.
- It cannot know your rules: check rights on every object.
- `DEBUG` off, a secret key from the environment, real hosts, secure cookies, and `check --deploy`.
- A Content Security Policy limits the damage of a script that gets through.

### Questions

Question: Which attacks does Django prevent by default?
Answer: SQL injection through the ORM's parameters, cross-site scripting through escaping, forged requests through the CSRF token, clickjacking through a header, and it stores passwords as slow salted hashes. Rules about who may see which object are not included.

Question: What can happen if DEBUG stays on in production?
Answer: Every error shows visitors the code, local variables, installed packages and parts of the settings. That helps attackers a lot. Django also records every query, which costs time and memory.

Question: How can SQL injection happen in a Django project?
Answer: By building SQL text with user input for raw(), extra(), RawSQL or a cursor. Give values as parameters, and take table or column names only from a fixed list.

Question: What is the SECRET_KEY used for, and what do you do when it leaks?
Answer: It signs things such as password reset links, signed cookies and messages, so a thief can forge them. Set a new key at once. Old signatures then become invalid. Fallback keys help with planned changes, not after a leak.

## Deployment, static files and logs
`runserver` handles one developer. A real site needs several processes, HTTPS, files served quickly, and a way to see what goes wrong.

### The pieces

```text
browser -> proxy (HTTPS, limits) -> gunicorn (workers) -> Django
                                                       -> PostgreSQL
                                                       -> Redis (cache, queue)
           static files: WhiteNoise, proxy or CDN         worker (tasks)
           media files: object storage
```

**WSGI** is the standard way in which a server calls a Python web app, one request at a time per thread. **ASGI** is the async one. `startproject` made an entry point for each.

```bash
gunicorn config.wsgi --workers 4 --threads 4 --bind 0.0.0.0:8000
```

Four processes with four threads each serve up to 16 requests at the same moment. A common starting point is two workers per core plus one, and then you measure. Each worker opens its own database connections. For async views and streams, run an ASGI server, for example `uvicorn config.asgi:application --workers 4`.

### Settings for several places

The same code runs on laptops, in tests and in production. What differs comes from the environment:

```python
DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ["DB_NAME"],
        "USER": os.environ["DB_USER"],
        "PASSWORD": os.environ["DB_PASSWORD"],
        "HOST": os.environ["DB_HOST"],
        "OPTIONS": {"pool": {"min_size": 2, "max_size": 4}},
    }
}
```

Read `DEBUG` so that the default is off. If someone forgets the variable, the site is safe. Note that `bool("False")` is true, which is a classic bug here.

By default, Django opens a new database connection for each request. The `pool` option (PostgreSQL with psycopg 3) keeps some open, and `CONN_MAX_AGE` is the older way to reuse them. With many workers, a pooler such as PgBouncer in front of the database is common.

### Static files

With `DEBUG = False`, Django does not serve static files. The page appears without styles, and this is the most common question after a first deployment.

```python
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"
    },
}
```

`python manage.py collectstatic` copies all files into `STATIC_ROOT`. WhiteNoise, with its middleware directly after `SecurityMiddleware`, lets Django's process serve them well. The manifest storage puts a hash into each name, such as `site.4f2a81.css`. Browsers may then keep the file for a year, because a changed file has a new name.

Uploaded files need another place. The disk of a container disappears with each deployment. Use object storage with the package django-storages as the `default` storage.

### A deployment, step by step

1. The build runs the tests, `check --deploy` and `makemigrations --check`.
2. It makes a container image with the code, the packages and the collected static files.
3. `python manage.py migrate` runs once, before the new code. The change must also suit the old code, which still runs.
4. New containers start, answer a health check, and get requests.
5. Old containers finish their requests and stop.
6. The task workers are replaced as well. A forgotten worker runs old code against a new database.

To go back, deploy the previous image. Migrations are rarely reversed. That works only if they were compatible in both directions.

### Logs

Django uses Python's `logging`. In a container, write everything to the standard output:

```python
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "line": {"format": "{levelname} {name} {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "line"},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {"django.request": {"level": "WARNING"}},
}
```

In your code, use `logger = logging.getLogger(__name__)` and `logger.info("order %s paid", order.pk)`. Inside an `except` block, `logger.exception("...")` adds the traceback. Unhandled errors go to the logger `django.request`. Add an error tracker that groups them and tells you about new ones.

### What to watch

- The share of answers with 5xx, and the time that 95 percent of requests stay below.
- Slow queries, in the database's own log or with `pg_stat_statements`.
- The length of the task queue, and the number of failed tasks.
- Free disk space, database connections and the end date of the certificate.

A health check at a simple address should be quick. If it also asks the database, use it only to take a server out of the traffic, not to restart it.

### When it gets slow

Work in this order: count queries per page and remove N+1, add missing indexes, cache shared results, move slow work into tasks, and add workers. Only then think of read-only copies of the database, for which Django has **database routers**. Most Django sites with speed problems have a query problem.

### Exercise

After the first deployment, the pages have no styles, uploaded pictures vanish after each release, and forms answer 403 although the token is there. The site runs behind a proxy with HTTPS. Name the causes.

### Solution

1. No styles: with `DEBUG = False`, Django does not serve static files. Run `collectstatic`, and use WhiteNoise or the proxy. 2. Vanishing pictures: they are stored in the container, which is replaced. Use object storage. 3. The 403: Django compares the origin of the request, `https://...`, with what it sees itself. Behind the proxy it sees `http`. Set `SECURE_PROXY_SSL_HEADER`, or add the address with `https://` to `CSRF_TRUSTED_ORIGINS`.

### Key points

- Use gunicorn or an ASGI server behind a proxy, never `runserver`.
- Settings come from the environment, and `DEBUG` is off unless somebody turns it on.
- `collectstatic` plus WhiteNoise, a proxy or a CDN serve static files. Media goes to object storage.
- Migrate once before the new code, and replace the task workers too.

### Questions

Question: What is the difference between WSGI and ASGI for a Django site?
Answer: WSGI handles one request per thread from start to end. ASGI is asynchronous, so one process can hold many waiting requests, streams and WebSockets. Normal views work under both. ASGI pays off when you have async views or long connections.

Question: Static files work locally but not in production. Why?
Answer: runserver serves them only during development. With DEBUG off nobody does. Collect them with collectstatic into STATIC_ROOT and let WhiteNoise, the proxy or a CDN deliver them.

Question: What is wrong with DEBUG = bool(os.environ.get("DEBUG", "False"))?
Answer: Any text that is not empty is true, so also "False". Debug mode would be on in production. Compare with a certain value, such as == "1".

Question: In which order do you deploy a change that needs a migration?
Answer: First the migration, which must also work with the old code, then the new code, step by step over all servers, and the workers too. Removing old columns comes in a later release, when no old code runs any more.
