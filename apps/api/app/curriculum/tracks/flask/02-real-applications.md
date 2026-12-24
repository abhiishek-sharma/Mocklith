---
title: Building a real application
level: intermediate
---

## App factory, blueprints and configuration
One file with a global `app` is good for a start. With twenty views it causes three problems. The file gets long. Modules import each other in a circle: `app.py` needs `views.py`, and `views.py` needs `app`. And tests cannot create the app with other settings. Two tools solve all three.

### Blueprints

A **blueprint** is a set of routes that is not an app yet. You collect views in it and attach it to an app later.

```python
from flask import Blueprint, Flask, current_app, url_for

trails = Blueprint("trails", __name__, url_prefix="/trails")


@trails.get("/")
def index():
    return {"page_size": current_app.config["PAGE_SIZE"]}


@trails.get("/<int:trail_id>")
def detail(trail_id):
    return {"self": url_for(".detail", trail_id=trail_id)}


def create_app(settings=None):
    app = Flask(__name__)
    app.config.from_mapping(PAGE_SIZE=20)
    app.config.update(settings or {})
    app.register_blueprint(trails)
    return app


app = create_app()
small = create_app({"PAGE_SIZE": 3})
print(app.test_client().get("/trails/").json)
print(small.test_client().get("/trails/").json)
print(app.test_client().get("/trails/8").json)
```

Output:
```text
{'page_size': 20}
{'page_size': 3}
{'self': '/trails/8'}
```

The endpoint names now carry the name of the blueprint: `trails.detail`. Inside the same blueprint, a dot in front is enough, as in `url_for(".detail", ...)`. The prefix is written once.

A blueprint can have its own templates and static files, its own error handlers with `errorhandler`, and code before each of its requests with `before_request`. This suits an area for staff: one check for the whole blueprint.

### The factory

`create_app` is an **application factory**: a function that builds and returns a new app. The program prints two different page sizes, because there are two apps with two configurations in one process. Tests profit from this most.

Views cannot import `app` any more, since it does not exist when the module is loaded. They use `current_app`, which always means the app that is handling the present request.

Flask looks for a function named `create_app` by itself, so `flask --app trails run` works.

### Extensions

Extensions such as Flask-WTF or Flask-Login follow the same idea. Create the object once without an app, and connect it in the factory:

```python
# trails/extensions.py
from flask_login import LoginManager
from flask_wtf import CSRFProtect

login = LoginManager()
csrf = CSRFProtect()

# trails/__init__.py, inside create_app
login.init_app(app)
csrf.init_app(app)
```

Other modules import from `extensions.py`, which imports nothing of yours. So no circle can appear.

### A structure for a medium app

```text
trails/
  pyproject.toml
  src/trails/
    __init__.py        create_app
    extensions.py
    models.py
    services.py        rules, without Flask
    web/               blueprint with pages
      routes.py
      forms.py
      templates/web/
    api/               blueprint with JSON
      routes.py
  tests/
```

Put templates into a folder with the name of the blueprint, `templates/web/index.html`. All template folders form one search path, so two files named `index.html` would hide each other.

`services.py` does not import Flask. It contains the rules as plain functions that take values and return values. You can test them without a request, and a command or a job can use them too.

### Configuration

Settings that differ between your computer and the server must not stand in the code. A common order: defaults, then an optional file, then the environment, then the settings of a test.

```python
def create_app(settings=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_mapping(PAGE_SIZE=20, DATABASE_URL="sqlite:///trails.db")
    app.config.from_pyfile("local.py", silent=True)
    app.config.from_prefixed_env()
    app.config.update(settings or {})
    if not app.config.get("SECRET_KEY"):
        raise RuntimeError("Set FLASK_SECRET_KEY")
    return app
```

`from_prefixed_env()` reads all variables that begin with `FLASK_`, so `FLASK_PAGE_SIZE=50` becomes the number 50. It tries to read each value as JSON. Only upper-case names count as settings. `instance_relative_config=True` looks for `local.py` in the folder `instance`, which does not go into Git.

The check at the end stops the app at once if the key is missing. An early, clear error is better than a strange one at night.

> A default such as `SECRET_KEY = "dev"` in the code sooner or later reaches production. Then anyone who reads your repository can forge sessions.

### Exercise

`models.py` contains `from app import app`, and `app.py` contains `from models import Trail`. Starting fails with `ImportError: cannot import name ... (most likely due to a circular import)`. Explain and correct it.

### Solution

`app.py` starts and imports `models` before it has created `app`. `models` then asks for the name `app`, which does not exist yet. Put the shared object into a module of its own, `extensions.py`, that imports neither of them. Create the app in a function `create_app`, and use `current_app` where code needs the settings.

### Key points

- A blueprint groups routes and gets its prefix at one place.
- A factory creates apps with different settings and ends circular imports.
- Extensions are created without an app and connected with `init_app`.
- Settings come from the environment, and a missing secret stops the start.

### Questions

Question: What are the advantages of an application factory?
Answer: Each call makes a fresh app with its own configuration, so tests are independent. Modules do not import a global app, which avoids circular imports. Several versions of the app can live in one process.

Question: What is a blueprint?
Answer: A collection of routes, templates, static files and handlers that is registered on an app, with an optional prefix. It splits a large app into parts by topic, and its endpoint names get the name of the blueprint.

Question: Why do you use current_app inside a blueprint?
Answer: The blueprint is defined before any app exists, and with a factory there is no global app to import. current_app points to the app that handles the present request.

Question: How do you keep SECRET_KEY out of the repository?
Answer: Read it from an environment variable or a secret store and stop the start when it is missing. Locally it can stand in a file in the instance folder that Git ignores.

## Storing data with SQLAlchemy
Data in a Python list is lost at each restart. Flask has no database layer of its own. The most used library is **SQLAlchemy**, which maps classes to tables. The extension Flask-SQLAlchemy saves some setup. This lesson uses plain SQLAlchemy, so that you see what happens, and then shows the extension.

### Models and a session per request

The important question in a web app is not how to write a query. It is how long a database session lives. The answer: one **session** for one request. It is opened when it is first needed and closed at the end, also after an error.

```python
from flask import Flask, abort, g, request
from sqlalchemy import create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool


class Base(DeclarativeBase):
    pass


class Trail(Base):
    __tablename__ = "trails"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    km: Mapped[float]


engine = create_engine("sqlite://", poolclass=StaticPool)
Base.metadata.create_all(engine)
app = Flask(__name__)


def db():
    if "db" not in g:
        g.db = Session(engine)
    return g.db


@app.teardown_appcontext
def close_db(error):
    session = g.pop("db", None)
    if session is not None:
        session.close()


@app.post("/trails")
def create():
    data = request.get_json()
    trail = Trail(name=data["name"], km=data["km"])
    db().add(trail)
    db().commit()
    return {"id": trail.id}, 201


@app.get("/trails/<int:trail_id>")
def detail(trail_id):
    trail = db().get(Trail, trail_id) or abort(404)
    return {"name": trail.name, "km": trail.km}


@app.get("/trails")
def short():
    limit = request.args.get("max", 100, type=float)
    query = select(Trail).where(Trail.km <= limit).order_by(Trail.name)
    return [trail.name for trail in db().scalars(query)]


client = app.test_client()
for name, km in [("Lake", 6.5), ("Ridge", 18), ("Bridge", 4)]:
    client.post("/trails", json={"name": name, "km": km})
print(client.get("/trails?max=10").json)
print(client.get("/trails/2").json, client.get("/trails/9").status_code)
```

Output:
```text
['Bridge', 'Lake']
{'km': 18.0, 'name': 'Ridge'} 404
```

The **engine** exists once for the whole app. It holds a pool of connections. The session is short. `g` is an object for one request, a place where helpers can leave something for each other. `teardown_appcontext` runs at the end of each request, even if the view raised an exception. If nobody called `commit`, closing the session throws the changes away.

`StaticPool` is only needed here, because an SQLite database in memory belongs to one connection. With a file or a server you leave it out.

### Adding, changing, deleting

- Add: `db().add(trail)`, then `commit()`.
- Change: load the object, set an attribute, `commit()`. The session notices changes by itself.
- Delete: `db().delete(trail)`, then `commit()`.

Commit once at the end of the view or service. If you commit after each step, a failure in the middle leaves half of the work.

### Unique values

"Is the name free?" followed by an insert has a gap: two requests can both see that it is free. So the table has a unique constraint, and you react to its error:

```python
from sqlalchemy.exc import IntegrityError

try:
    db().commit()
except IntegrityError:
    db().rollback()
    return {"error": "This name is taken"}, 409
```

After an error you must call `rollback()`. Until then the session refuses further work.

### The N+1 problem

A trail has reports. If you show 50 trails and touch `trail.reports` in the loop, SQLAlchemy sends one query for the list and 50 more. Load them together:

```python
from sqlalchemy.orm import selectinload

query = select(Trail).options(selectinload(Trail.reports)).limit(50)
```

`selectinload` sends one more query for all reports. `create_engine(url, echo=True)` prints every statement. Look at it once for each page that you build.

### With the extension

Flask-SQLAlchemy does the part around the session for you:

```python
from flask_sqlalchemy import SQLAlchemy

database = SQLAlchemy(model_class=Base)

# in create_app
app.config["SQLALCHEMY_DATABASE_URI"] = app.config["DATABASE_URL"]
database.init_app(app)

# in a view
trail = database.get_or_404(Trail, trail_id)
page = database.paginate(select(Trail).order_by(Trail.name), per_page=20)
```

`database.session` is one session per request and is removed at the end. `paginate` reads the page number from the query string. In older code you see `Trail.query.filter_by(...)`. This is the old style. New code uses `select`.

### Changing tables

`create_all` creates missing tables but never changes existing ones. For that you need **migrations** with Alembic, or Flask-Migrate, which connects it with Flask:

```bash
flask db init
flask db migrate -m "add height to trails"
flask db upgrade
```

`migrate` compares the models with the database and writes a file with the steps. Read it before you use it. It cannot recognize a renamed column and would delete and add. In production, `flask db upgrade` runs once per release, before the new code starts.

### Exercise

Write a function `rename(session, trail_id, name)` that returns `"ok"`, `"missing"` or `"taken"`.

### Solution

```python
def rename(session, trail_id, name):
    trail = session.get(Trail, trail_id)
    if trail is None:
        return "missing"
    trail.name = name
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        return "taken"
    return "ok"
```

The view turns the three words into 200, 404 and 409. As the function knows nothing about Flask, a test can call it with a session directly.

### Key points

- One engine per app, one session per request, closed in a teardown function.
- Commit once, and roll back after an error.
- A unique constraint is the only safe check for a value that may exist once.
- `selectinload` prevents one query per row, and migrations change tables.

### Questions

Question: How long should a database session live in a Flask app?
Answer: As long as one request. It is opened on first use and closed in a teardown handler, also after errors. The engine with its connection pool lives as long as the app.

Question: Why is a check for an existing name not enough?
Answer: Another request can insert the name between the check and the insert. The unique constraint in the database decides, and the code catches the IntegrityError, rolls back and answers 409.

Question: What does db.create_all do when a model has a new column?
Answer: Nothing for a table that exists already. It only creates missing tables. A migration tool such as Alembic is needed to alter it.

Question: How do you notice an N+1 problem?
Answer: Print the SQL with echo or a toolbar. If one page sends many equal statements with different ids, a relation is loaded in a loop. Use selectinload or a joined query.

## Sessions, login and permissions
HTTP does not remember who you are. After the login, each request must carry a proof. Flask has the **session** for this: a dictionary that comes back with the next request of the same browser.

### What the session really is

```python
from flask import Flask, session

app = Flask(__name__)
app.secret_key = "only-for-this-example"


@app.get("/visit")
def visit():
    session["count"] = session.get("count", 0) + 1
    return {"count": session["count"]}


client = app.test_client()
client.get("/visit")
print(client.get("/visit").json)
print(client.get_cookie("session").value.count("."))

client.set_cookie("session", "eyJjb3VudCI6OTl9.forged.signature")
print(client.get("/visit").json)
```

Output:
```text
{'count': 2}
2
{'count': 1}
```

By default, all data of the session is stored in a cookie. It has three parts separated by dots: the data, a time and a **signature** made with your `SECRET_KEY`. The forged cookie in the example had a wrong signature, so Flask ignored it and began a new session.

Signed does not mean encrypted. Anybody can decode the first part and read it. So:

- Never put secrets into the session.
- Keep it small, since browsers accept about 4 KB per cookie. Store an id and not a whole object.
- If the key becomes known, anybody can create a session for any user. Change it at once. All users are then signed out.
- The server cannot delete a cookie that was stolen. If you must end sessions at once, store them on the server, for example with the extension Flask-Session and Redis, or keep a version number for each user and compare it.

Changing a nested value, as in `session["cart"].append(3)`, is not noticed. Set `session.modified = True` or assign a new list.

### Passwords

```python
from werkzeug.security import check_password_hash, generate_password_hash

stored = generate_password_hash("correct horse")
print(stored.startswith("scrypt:"), "correct" in stored)
print(check_password_hash(stored, "correct horse"))
print(check_password_hash(stored, "wrong"))
print(stored == generate_password_hash("correct horse"))
```

Output:
```text
True False
True
False
False
```

A **hash** is a one-way result. You store it instead of the password. The function is slow on purpose, so that an attacker with a stolen table can try only few passwords per second. Each hash contains a random **salt**, which is why the same password gives two different results.

### Login and logout

```python
@auth.post("/login")
def login():
    user = find_user(request.form["email"].strip().lower())
    known = user.password_hash if user else DUMMY_HASH
    if not check_password_hash(known, request.form["password"]) or user is None:
        flash("Wrong email or password")
        return redirect(url_for(".login_page"))
    session.clear()
    session["user_id"] = user.id
    return redirect(safe_next(request.args.get("next")))


@auth.post("/logout")
def logout():
    session.clear()
    return redirect(url_for("web.home"))
```

Three details are easy to miss. The message is the same for an unknown address and a wrong password, so nobody can find out who has an account. The check runs against a dummy hash for unknown users, so the time does not betray them either. And `session.clear()` before the login removes whatever was there before.

`next` is the page that the user wanted. It comes from the address, so it can be a trap: `?next=https://evil.example.com`. Accept only paths of your own site, for example values that begin with one `/`, not with two, and contain no backslash. An unchecked value is called an **open redirect**.

### Requiring a login

Load the user before each request, and write a decorator:

```python
from functools import wraps
from flask import Flask, abort, g, session

app = Flask(__name__)
app.secret_key = "only-for-this-example"
USERS = {1: {"name": "Ana", "role": "guide"}, 2: {"name": "Ben", "role": "hiker"}}


@app.before_request
def load_user():
    g.user = USERS.get(session.get("user_id"))


def needs_role(role):
    def decorate(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            if g.user is None:
                abort(401)
            if g.user["role"] != role:
                abort(403)
            return view(*args, **kwargs)
        return wrapped
    return decorate


@app.get("/tours")
@needs_role("guide")
def tours():
    return f"Tours of {g.user['name']}"


for user_id in [None, 2, 1]:
    client = app.test_client()
    with client.session_transaction() as s:
        s["user_id"] = user_id
    print(user_id, client.get("/tours").status_code)
```

Output:
```text
None 401
2 403
1 200
```

`@wraps` keeps the name of the view. Without it, every decorated view would be called `wrapped`, and Flask would refuse the second one. The route decorator must stand on top, because it registers the function that it gets. If your check stood above it, the unprotected function would be registered.

The extension **Flask-Login** offers the same with `login_required`, `current_user`, "remember me" and more. Use it in real projects, but know what it does.

### Whose record is it

A login check is not enough. `/reports/17/edit` must also check that report 17 belongs to the user. Put the owner into the query: `select(Report).where(Report.id == id, Report.user_id == g.user.id)`. If nothing is found, answer 404.

### Exercise

A view needs a login, but it can be opened without one:

```python
@login_required
@app.get("/admin")
def admin():
    return "secret"
```

Why?

### Solution

Decorators are applied from the bottom to the top. `app.get` registers the plain function `admin`. `login_required` then wraps it, but Flask keeps the plain one. Put `@app.get("/admin")` on the first line.

### Key points

- The default session is a cookie: signed, readable, small and not revocable.
- Store password hashes with salt, never passwords.
- Same message and same time for every failed login.
- The route decorator stands on top, and ownership is checked in the query.

### Questions

Question: Can a user read or change the data in a default Flask session?
Answer: They can read it, because it is only encoded and signed. They cannot change it, since the signature would not fit without the secret key.

Question: What happens if SECRET_KEY is generated new at each start?
Answer: All existing sessions become invalid, so everybody is signed out at each restart. With several worker processes, each might have its own key, and users seem to lose their login at random.

Question: Why must @app.route stand above @login_required?
Answer: The route decorator registers the function it receives. If it stands below, it registers the unprotected view, and the check is never called.

Question: How do you sign out a user on all devices?
Answer: With cookie sessions, store a version number in the user record and in the session and raise it. Sessions with an old number are refused. With sessions on the server, delete the entries of that user.

## JSON APIs and error handling
A mobile app or a JavaScript page does not want HTML. It needs JSON, exact status codes and errors in one format. Flask can do all of this, but it does not check input for you.

### Reading and checking

`request.get_json()` returns Python data. Broken JSON gives 400, and a wrong content type gives 415. What the data contains is your business. `{"km": "far"}` is valid JSON.

```python
from flask import Flask, request
from werkzeug.exceptions import HTTPException


class InvalidInput(Exception):
    def __init__(self, errors):
        self.errors = errors


app = Flask(__name__)


@app.errorhandler(InvalidInput)
def invalid_input(error):
    return {"title": "Invalid input", "errors": error.errors}, 422


@app.errorhandler(HTTPException)
def http_error(error):
    return {"title": error.name, "detail": error.description}, error.code


@app.errorhandler(Exception)
def unexpected(error):
    app.logger.exception("Unhandled error")
    return {"title": "Internal Server Error"}, 500


def read_trail(data):
    if not isinstance(data, dict):
        raise InvalidInput({"body": "must be an object"})
    errors = {}
    name, km = data.get("name"), data.get("km")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
        errors["name"] = "1 to 80 characters"
    if isinstance(km, bool) or not isinstance(km, (int, float)) or km <= 0:
        errors["km"] = "a number above 0"
    if errors:
        raise InvalidInput(errors)
    return {"name": name.strip(), "km": float(km)}


@app.post("/api/trails")
def create():
    trail = read_trail(request.get_json())
    return {"id": 1, **trail}, 201


client = app.test_client()
print(client.post("/api/trails", json={"name": "Lake", "km": 6}).json)
print(client.post("/api/trails", json={"name": "", "km": "far"}).json["errors"])
print(client.post("/api/trails", data="{").status_code)
print(client.get("/api/nothing").json["title"])
```

Output:
```text
{'id': 1, 'km': 6.0, 'name': 'Lake'}
{'km': 'a number above 0', 'name': '1 to 80 characters'}
415
Not Found
```

`isinstance(km, bool)` looks strange, but in Python `True` is also an `int`. The function returns a new dictionary with exactly the allowed fields. If a client sends `"is_admin": true` too, it is dropped. Never pass the input on with `Trail(**data)`.

In larger APIs, let a library do the checks: Pydantic, marshmallow, or one of the extensions that also produce API documentation.

### Error handlers

`errorhandler` catches an exception class or a status code. Flask takes the most exact handler. `abort(404)` raises an `HTTPException`, so the second handler sees it, and it also sees the errors for unknown addresses.

The third one catches everything else. It must log the error, because without `logger.exception` you would never learn about it. And it must not send the text of the exception, which may contain table names or paths.

If one app serves pages and an API, register the JSON handlers on the blueprint of the API. One exception: a 404 for an unknown address belongs to no blueprint. For this case, check in the handler of the app whether `request.path` begins with `/api/`.

### Design rules in short

- Nouns in the address, verbs as the method: `POST /api/trails`, `DELETE /api/trails/7`.
- 201 for created, 204 for done without a body, 400 or 422 for wrong input, 404 for unknown, 409 for a conflict.
- A list has a limit: `?limit=50&after=120`. Never return a whole table.
- Return dates as ISO text with a time zone. Return money as whole cents or as text, not as a float.
- Convert models to dictionaries by hand or with a schema, so that no internal field slips out.

Flask sorts the keys of a dictionary in JSON by default. If you want your own order, set `app.json.sort_keys = False`.

### Who calls

Browser apps on the same site can use the session cookie, together with CSRF protection. For other clients, send a token in a header:

```python
@api.before_request
def check_token():
    header = request.headers.get("Authorization", "")
    kind, _, token = header.partition(" ")
    g.client = find_client(token) if kind == "Bearer" else None
    if g.client is None:
        abort(401)
```

Store only a hash of each token, as with passwords. A fast hash such as SHA-256 is enough here, if the token is long and random. For JWT, use a library and check signature, issuer, audience and expiry.

If a script on another domain should call the API, the browser asks for permission by **CORS** headers. The extension Flask-CORS adds them. Name the allowed origins, and do not open everything.

### Async views

Flask accepts `async def` views if it is installed as `flask[async]`. That helps when one view waits for several calls at once. Each request still occupies one worker for its whole time, so it does not let you serve more users. For very many open connections, look at **Quart**, which has the same interface as Flask on top of async Python, or at another async framework.

### Exercise

`GET /api/trails` should accept `limit` from 1 to 100 with the default 20. Values outside are an error 422 in the format above. Write the helper.

### Solution

```python
def read_limit(args):
    text = args.get("limit", "20")
    if not text.isdecimal() or not 1 <= int(text) <= 100:
        raise InvalidInput({"limit": "a number from 1 to 100"})
    return int(text)
```

`request.args.get("limit", 20, type=int)` would turn `limit=abc` silently into 20. A client then never notices its mistake. In an API, a clear error is better.

### Key points

- Valid JSON is not valid input, so check types, ranges and unknown fields.
- `errorhandler` gives all errors one format. Log unexpected ones and hide their text.
- Return the right status code, limit lists, and build the output field by field.
- An async view helps with several waits in one view, not with more users.

### Questions

Question: How do you return all errors of an API as JSON?
Answer: Register error handlers for HTTPException, for your own validation error and for Exception. Each returns a dictionary with a status. The last one logs the traceback and shows no details.

Question: Why is Trail(**request.get_json()) a bad idea?
Answer: The client decides which attributes are set, so it can send fields such as owner or is_admin. Wrong types also reach the model. Copy the allowed fields after checking them.

Question: Does an async view make Flask handle more requests at once?
Answer: No. Flask is a WSGI framework, and each request keeps its worker or thread until the end. Async helps inside one view that waits for several things at the same time.

Question: Why check for bool when you want a number?
Answer: bool is a subclass of int in Python, so isinstance(True, int) is true. Without the check, the JSON value true would pass as a length of 1.

## Testing a Flask app
You changed the login. Does the page for reports still work? Clicking through the site after each change is slow, and you forget cases. Tests do it in seconds. Flask makes this easy, because the **test client** calls your app without a network.

### Fixtures

With **pytest**, a **fixture** prepares something that a test needs. These two stand in `tests/conftest.py`, and all test files can use them:

```python
import pytest

from trails import create_app
from trails.models import Base, engine_for


@pytest.fixture
def app(tmp_path):
    app = create_app({
        "TESTING": True,
        "SECRET_KEY": "test",
        "DATABASE_URL": f"sqlite:///{tmp_path}/test.db",
        "WTF_CSRF_ENABLED": False,
    })
    Base.metadata.create_all(engine_for(app))
    return app


@pytest.fixture
def client(app):
    return app.test_client()
```

Each test gets a new app and a new database file in a folder of its own, so no test can disturb another one. `TESTING` lets exceptions pass through to the test, instead of turning them into a page with status 500. The factory makes all this possible.

If your production database is PostgreSQL, run at least part of the tests against PostgreSQL. SQLite treats types and locks differently.

### Tests that read like sentences

This example is complete and needs no other file:

```python
import pytest
from flask import Flask, redirect, request, session


def create_app():
    app = Flask(__name__)
    app.config.update(TESTING=True, SECRET_KEY="test")

    @app.post("/login")
    def login():
        session["name"] = request.form["name"]
        return redirect("/me")

    @app.get("/me")
    def me():
        if "name" not in session:
            return {"error": "sign in"}, 401
        return {"name": session["name"]}

    return app


@pytest.fixture
def client():
    return create_app().test_client()


def test_stranger_is_refused(client):
    assert client.get("/me").status_code == 401


def test_login_leads_to_own_page(client):
    response = client.post("/login", data={"name": "Ana"}, follow_redirects=True)
    assert response.request.path == "/me"
    assert response.json == {"name": "Ana"}

```

Save it as `test_login.py` and run `pytest` in the terminal. The result says `2 passed`.

The client keeps cookies between calls like a browser, so the login works in the second request. Use a new client for a second user.

| Call | Purpose |
|---|---|
| `client.get("/x", query_string={"q": "a"})` | GET with a query |
| `client.post("/x", data={...})` | a form |
| `client.post("/x", json={...})` | JSON |
| `data={"photo": (io.BytesIO(b"..."), "a.png")}` | an upload |
| `headers={"Authorization": "Bearer t"}` | headers |
| `follow_redirects=True` | go on to the target |
| `response.text`, `.json`, `.status_code`, `.location` | the answer |

### Signing in quickly

If every test posts the login form, tests get slow, since password hashing is slow on purpose. Write the session directly:

```python
@pytest.fixture
def ana(client):
    with client.session_transaction() as session:
        session["user_id"] = 1
    return client
```

Keep one or two tests that use the real form.

### What needs a context

Code that uses `current_app` or `url_for` outside of a request needs an app context, and code that uses `request` needs a request context:

```python
def test_limit_is_read_from_query(app):
    with app.test_request_context("/api/trails?limit=5"):
        assert read_limit(request.args) == 5
```

If many tests need this, it is a sign. Rules that take plain values need no context at all. Move them into `services.py`.

### Replacing the outside world

Tests must not send mail or call a weather service. Replace the function with pytest's `monkeypatch`:

```python
def test_report_sends_mail(ana, monkeypatch):
    sent = []
    monkeypatch.setattr("trails.web.routes.send_mail", lambda *a: sent.append(a))
    ana.post("/reports/new", data={"trail": "Lake", "stars": "4"})
    assert sent == [("guide@example.com", "New report: Lake")]
```

Replace the name where it is **used**. `routes.py` has imported `send_mail` into its own module, so a change in the mail module would have no effect there.

### What to test

Test the rules in many small unit tests. For each view, test the good case, wrong input, no login and a foreign record. The last two are the tests that people leave out, and they protect your users. Do not compare whole HTML pages. Look for the one text or status that matters.

Commands made with `@app.cli.command()` have a runner of their own: `app.test_cli_runner().invoke(args=["clean-up"])`.

### Exercise

Write the tests for `POST /reports/<id>/delete`: the owner may delete, others may not. Assume fixtures `ana` and `ben` (two signed-in clients) and `report`, a report of Ana with an id.

### Solution

```python
def test_owner_deletes_report(ana, report):
    assert ana.post(f"/reports/{report.id}/delete").status_code == 302
    assert ana.get(f"/reports/{report.id}").status_code == 404


def test_stranger_cannot_delete_report(ben, ana, report):
    assert ben.post(f"/reports/{report.id}/delete").status_code == 404
    assert ana.get(f"/reports/{report.id}").status_code == 200
```

The second test does not stop at the status. It also checks that the report still exists. A view could answer 404 and have deleted it before.

### Key points

- A factory and a fixture give each test a new app and database.
- The client keeps cookies, so one client is one user.
- Patch a function where it is used, not where it is defined.
- Always test the refusals: no login, wrong input, foreign records.

### Questions

Question: What does TESTING=True change?
Answer: Exceptions in views are passed on to the test and not turned into a 500 page, so you see the real traceback. Some extensions also change their behavior, for example they do not send mail.

Question: How do you test a view that needs a login without posting the form each time?
Answer: Open client.session_transaction and set the user id in the session. The next request of this client then counts as signed in. A few tests should still use the real login.

Question: You patch mail.send_mail, but the real mail is still sent. Why?
Answer: The view module has imported the function by name, so it holds its own reference. Patch the name in the module that uses it.

Question: You get "Working outside of request context" in a test. What does it mean?
Answer: The code reads request or session, but no request is active. Use the test client or app.test_request_context, or change the function so that it takes plain values.
