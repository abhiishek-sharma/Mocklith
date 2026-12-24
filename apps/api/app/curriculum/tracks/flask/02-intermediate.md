---
title: Going further
level: intermediate
---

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

### Key points

- Each test can create its own app with test settings, such as a separate database.

### Questions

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

### Key points

- They can read it, because the cookie is only encoded and signed.

### Questions

Question: Can a user read or change the data in a default Flask session?
Answer: They can read it, because the cookie is only encoded and signed. They cannot change it without breaking the signature, unless they know the secret key.
