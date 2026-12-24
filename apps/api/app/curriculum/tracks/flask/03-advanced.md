---
title: In depth
level: advanced
---

## Contexts, current_app and g
`request`, `session`, `current_app` and `g` look like global variables, but each request sees its own values. Flask sets a context when a request starts and removes it at the end, and these names point to the active one. This is why several threads can use them safely. It is also why you get the error "Working outside of application context" in a script or a new thread, where no context is active. Open one with `app.app_context()`, and pass plain values, not `request`, to background jobs.

`g` stores something for the length of one context, such as a database connection. It is not kept for the next request. Close such resources in a function marked with `teardown_appcontext`, which also runs after an error.

```python
import sqlite3
from flask import current_app, g


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(current_app.config["DB_PATH"])
    return g.db


@app.teardown_appcontext
def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def nightly_job():
    with app.app_context():
        get_db().execute("DELETE FROM drafts WHERE expired = 1")
        get_db().commit()
```

### Key points

- Names such as current_app and request point to the context of the active request.

### Questions

Question: Your function works in a view but fails with a context error in a background thread. Why?
Answer: Names such as current_app and request point to the context of the active request. A new thread has none. Open an app context there, and pass the data from the request as normal values.

## Workers and concurrency in production
The built-in server is only for development. Its debugger can let a visitor run code on your machine, so debug mode must be off in production. Run the app under a WSGI server such as Gunicorn, usually behind a proxy that handles HTTPS. Each worker process handles one request at a time, or one per thread if you use threads. Slow calls to other services can keep all workers busy, so set timeouts and move long work to a job queue.

Each process has its own memory. A counter or cache in a global variable differs between workers, so use a shared store. Flask also accepts `async def` views, but each request still occupies one worker or thread. That helps when one view makes several waiting calls at once, not for serving more users. For very many long connections, choose an ASGI framework.

```bash
gunicorn "shop:create_app()" \
  --workers 4 \
  --threads 8 \
  --timeout 30 \
  --bind 0.0.0.0:8000
```

### Key points

- The server runs several worker processes, and each has its own copy of the variable.

### Questions

Question: A visit counter in a global variable jumps up and down in production. What is the reason?
Answer: The server runs several worker processes, and each has its own copy of the variable. Requests reach different workers and see different counts. Store the counter in a shared database or cache.
