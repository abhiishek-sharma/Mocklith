---
title: Flask
group: frameworks
summary: Build small and clear Python web apps, then structure and deploy them safely.
aliases: Flask Python, Python Flask
---

# Basic

## Routes and the request object
Flask is a small Python framework. It gives you routing, request handling and templates, and leaves choices such as the database to you. You connect a function to a path with `@app.route`. A part in angle brackets becomes an argument, and `int:` converts it. The `request` object holds the input: `request.args` for the query string, `request.form` for form fields and `request.get_json()` for JSON. Return text, a template, or a dictionary, which Flask turns into JSON. All of this input comes from the user, so check it before you use it.

```python
from flask import Flask, abort, request

app = Flask(__name__)
BOOKS = {1: "Python basics", 2: "Web design"}


@app.get("/books/<int:book_id>")
def book(book_id):
    if book_id not in BOOKS:
        abort(404)
    return {"id": book_id, "title": BOOKS[book_id]}


@app.get("/search")
def search():
    text = request.args.get("q", "").lower()
    return {"results": [t for t in BOOKS.values() if text in t.lower()]}
```

Question: What do you get from Flask itself, and what must you choose yourself?
Answer: Flask gives you routing, request handling and templates. You choose the rest, such as the database layer, form checks and login, usually from extensions or other libraries.

## Templates escape user text
`render_template` loads an HTML file from the `templates` folder and fills it with Jinja. Double braces show a value, and `{% for %}` and `{% if %}` add simple logic. In HTML templates, Flask escapes values, so `<script>` typed by a user is shown as text and does not run. This protects you from cross-site scripting. You lose the protection if you mark a value as `safe`, or if you build HTML by joining strings in Python. Use `url_for` to create links, so a changed path does not break them. A base template with blocks avoids repeating the same page frame.

```html
{% extends "base.html" %}
{% block content %}
  <h1>Comments</h1>
  {% for comment in comments %}
    <p>
      <a href="{{ url_for('profile', user_id=comment.user_id) }}">{{ comment.name }}</a>:
      {{ comment.text }}
    </p>
  {% else %}
    <p>No comments yet.</p>
  {% endfor %}
{% endblock %}
```

Question: A user writes a script tag in a comment. Why does it not run on your page, and how could you break that protection?
Answer: Jinja escapes the value in HTML templates, so the tag is shown as plain text. Marking the value as safe, or building the HTML by hand in Python, removes that protection.

# Intermediate

## App factory and blueprints
One global `app` in one file is fine for a demo. It becomes a problem when you need different settings for tests, or when modules import each other in a circle. An app factory is a function that creates and returns a new app. Tests can call it with test settings. Extensions such as the database object are created at module level without an app, and connected in the factory with `init_app`.

A blueprint groups the routes of one topic, for example everything under `/orders`. You register it in the factory. Endpoint names then get a prefix, so the link is `url_for("orders.order_list")`. In code that has no direct access to the app, use `current_app` instead of importing it.

```python
from flask import Blueprint, Flask, current_app
from .extensions import db

orders = Blueprint("orders", __name__, url_prefix="/orders")


@orders.get("/")
def order_list():
    return {"page_size": current_app.config["PAGE_SIZE"]}


def create_app(config=None):
    app = Flask(__name__)
    app.config.from_mapping(PAGE_SIZE=20)
    if config:
        app.config.from_mapping(config)
    db.init_app(app)
    app.register_blueprint(orders)
    return app
```

Question: How does an app factory make testing easier?
Answer: Each test can create its own app with test settings, such as a separate database. With one global app, the settings are fixed at import time and shared by all tests.

## Sessions are signed, not encrypted
`session` lets you remember small facts between requests, such as the user id. By default Flask stores this data in a cookie in the browser. The cookie is signed with your `SECRET_KEY`, so the user cannot change it without being noticed. But it is not encrypted, so the user can read it. Never put secrets in it, and keep it small, because browsers limit cookie size.

If the key leaks, anyone can create a valid session for any user. If you generate a new key at each start, everyone is logged out at each deploy. A signed cookie also cannot be cancelled on the server. If you must end a session at once, store it on the server or check a version number of the user. Set the cookie flags for production, and add CSRF protection to forms.

```python
import os

app.config.update(
    SECRET_KEY=os.environ["SECRET_KEY"],
    SESSION_COOKIE_SECURE=True,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)


@app.post("/login")
def login():
    user = check_password(request.form["email"], request.form["password"])
    if user is None:
        return {"error": "Wrong email or password"}, 401
    session.clear()
    session["user_id"] = user.id
    return {"ok": True}
```

Question: Can a user read or change the data in a default Flask session?
Answer: They can read it, because the cookie is only encoded and signed. They cannot change it without breaking the signature, unless they know the secret key.

# Advanced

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

Question: A visit counter in a global variable jumps up and down in production. What is the reason?
Answer: The server runs several worker processes, and each has its own copy of the variable. Requests reach different workers and see different counts. Store the counter in a shared database or cache.
