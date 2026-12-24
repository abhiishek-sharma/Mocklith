---
title: First steps with pages and forms
level: basic
---

## Your first Flask app
A browser asks for an address, and your Python program should answer. Between the two lies a lot of work: read HTTP, compare the address, build a response with the right headers. **Flask** does this work and leaves the rest to you. It is a **microframework**: the core is small, and you add a database library, form checks or a login when you need them.

This course assumes that you know Python with functions, dictionaries and decorators. The examples are about a site for hiking trails.

### Setup

```bash
mkdir trails && cd trails
python -m venv .venv
source .venv/bin/activate
pip install flask
```

On Windows, the third line is `.venv\Scripts\activate`. The **virtual environment** keeps the packages of this project apart from others.

### The smallest app

Save this as `app.py`:

```python
from flask import Flask

app = Flask(__name__)


@app.get("/")
def home():
    return "Trails near you"


client = app.test_client()
response = client.get("/")
print(response.status_code, response.text)
```

Output:
```text
200 Trails near you
```

`Flask(__name__)` creates the application. `__name__` is the name of the module, and Flask uses it to find templates and static files next to your code. `@app.get("/")` connects the address `/` with the function below it. Such a function is called a **view**. What it returns becomes the response.

The last three lines are only here to show a result. `test_client()` calls the app without a network, and tests use it all the time. Remove these lines when you start the server:

```bash
flask run --debug
```

Flask finds the variable `app` in `app.py` by itself. For another file, write `flask --app main run`. Open `http://127.0.0.1:5000/` in the browser.

### Debug mode

`--debug` does two things. The server restarts when you save a file, and an error shows a page with the complete traceback. In this page you can even run Python code at each step.

> That console is protected only by a PIN. Never use debug mode on a server that others can reach. A visitor could run code on your machine.

The command `flask run` starts a **development server**. It is made for one developer and not for real visitors. A later chapter shows the servers for production.

### Useful commands

| Command | What it does |
|---|---|
| `flask run --debug` | start with reload and debugger |
| `flask run --port 8000` | use another port |
| `flask routes` | list all addresses and their views |
| `flask shell` | Python with the app loaded |
| `flask --app shop run` | use the app in `shop.py` or the package `shop` |

`flask routes` is the first thing to look at when an address gives 404 and you do not know why.

### Where files go

```text
trails/
  app.py
  templates/
    home.html
  static/
    style.css
  .venv/
```

The folders `templates` and `static` have fixed names. A file in `static` is served at `/static/style.css` without any code.

### Flask, Django or FastAPI

| Question | Flask | Django | FastAPI |
|---|---|---|---|
| Comes with | routing, templates, sessions | also database, admin, users, forms | routing, checks by type hints, API docs |
| What you choose | almost everything else | little | database, login |
| Good for | small and medium sites, own structure | sites with much data and staff | JSON APIs, many waiting calls |

Flask is easy to start and gives freedom. The price is that you decide on the structure and on every library. In a large team, that needs clear agreements.

### Common mistakes on the first day

- Naming the file `flask.py`. Then `import flask` finds your own file and fails.
- Two views with the same function name. Flask answers with `View function mapping is overwriting an existing endpoint function`.
- A view without `return`. Flask complains that the view did not return a valid response.

### Exercise

Add a page `/about` that shows "Made by hikers" and test it with the client. What status does `/About` give?

### Solution

```python
from flask import Flask

app = Flask(__name__)


@app.get("/about")
def about():
    return "Made by hikers"


client = app.test_client()
print(client.get("/about").text)
print(client.get("/About").status_code)
```

Output:
```text
Made by hikers
404
```

Addresses are case-sensitive, so `/About` is unknown.

### Key points

- Flask gives you routing, requests, templates and sessions. The rest is your choice.
- A view is a function that is connected to an address and returns a response.
- `flask run --debug` is for development only.
- `test_client()` calls the app without a server.

### Questions

Question: What does microframework mean for Flask?
Answer: The core is small: routing, request and response, templates and signed sessions. It does not decide on a database, form or login library. It does not mean that apps must be small.

Question: Why is debug mode dangerous on a public server?
Answer: The error page contains a console that can run Python code, and it shows source code and paths. Its PIN is only weak protection, so an attacker could take over the server.

Question: What is `__name__` in `Flask(__name__)` good for?
Answer: It tells Flask which module or package the app belongs to. From its location Flask finds the folders templates and static.

## Routes, requests and responses
The address of a page often contains data: trail 7, page 2, the search word "lake". This lesson shows how such input reaches your function, and how you control the answer.

### Variables in the path

```python
from flask import Flask, abort

app = Flask(__name__)
TRAILS = {1: "Lake loop", 2: "High ridge"}


@app.get("/trails/<int:trail_id>")
def trail(trail_id):
    if trail_id not in TRAILS:
        abort(404)
    return {"id": trail_id, "name": TRAILS[trail_id]}


client = app.test_client()
print(client.get("/trails/2").json)
print(client.get("/trails/9").status_code)
print(client.get("/trails/lake").status_code)
```

Output:
```text
{'id': 2, 'name': 'High ridge'}
404
404
```

`<int:trail_id>` is a variable part with a **converter**. It accepts only digits, and your function gets a real `int`. Without a converter you get text. `abort(404)` ends the view at once by raising an exception.

| Converter | Accepts |
|---|---|
| `string` | text without a slash, the default |
| `int`, `float` | positive numbers |
| `path` | text with slashes |
| `uuid` | a UUID |

A returned dictionary or list becomes JSON.

### Slash at the end

`@app.get("/trails/")` with a slash behaves like a folder: `/trails` is redirected to `/trails/`. Without the slash in the rule, `/trails/` gives 404. Choose one style for the whole site.

### Methods

`app.get`, `app.post`, `app.put`, `app.patch` and `app.delete` are short forms of `app.route("/x", methods=["POST"])`. A wrong method gives 405. GET must not change anything, because browsers and search engines call such addresses without asking anyone.

### The request object

```python
from flask import Flask, request

app = Flask(__name__)


@app.get("/search")
def search():
    text = request.args.get("q", "").strip()
    page = request.args.get("page", 1, type=int)
    tags = request.args.getlist("tag")
    return {"q": text, "page": page, "tags": tags}


client = app.test_client()
print(client.get("/search?q=lake&page=2&tag=easy&tag=dog").json)
print(client.get("/search?page=two").json)
```

Output:
```text
{'page': 2, 'q': 'lake', 'tags': ['easy', 'dog']}
{'page': 1, 'q': '', 'tags': []}
```

`request` belongs to the request that is being handled, although it is imported like a global variable. How that works is a topic of a later lesson.

| Attribute | Content |
|---|---|
| `request.args` | values after the question mark |
| `request.form` | fields of a posted form |
| `request.get_json()` | the JSON body as Python data |
| `request.files` | uploaded files |
| `request.headers`, `request.cookies` | headers and cookies |
| `request.method`, `request.path` | method and path |
| `request.remote_addr` | address of the caller |

`request.args["q"]` with a missing key gives status 400. `get` gives `None` or your default. With `type=int`, a value that cannot be converted counts as missing, as the second call shows. That is forgiving. Decide for each value whether you prefer a clear error.

> Everything in `request` comes from outside, headers and cookies too. Check it before you use it.

### Building the answer

A view may return text, a dictionary, a tuple or a response object:

```python
from flask import Flask, make_response

app = Flask(__name__)


@app.post("/trails")
def create():
    return {"id": 3}, 201, {"Location": "/trails/3"}


@app.get("/export")
def export():
    response = make_response("id,name\n1,Lake loop\n")
    response.mimetype = "text/csv"
    response.headers["Content-Disposition"] = "attachment; filename=trails.csv"
    return response


client = app.test_client()
created = client.post("/trails")
print(created.status, created.headers["Location"])
print(client.get("/export").content_type)
```

Output:
```text
201 CREATED /trails/3
text/csv; charset=utf-8
```

The tuple holds body, status and headers. Status and headers are optional. `make_response` gives you an object for everything else, such as cookies with `response.set_cookie(...)`. For files there are `send_file` and `send_from_directory`.

### Building addresses

Do not write addresses as text in your code. `url_for("trail", trail_id=2)` builds `/trails/2` from the name of the view, which is called the **endpoint**. If the path changes, all links follow. Unknown arguments go behind the question mark: `url_for("search", q="lake")` gives `/search?q=lake`.

### Exercise

Write `/convert` that takes `km` from the query and returns the miles, rounded to one digit. A missing or wrong number gives status 400 with a JSON error.

### Solution

```python
from flask import Flask, request

app = Flask(__name__)


@app.get("/convert")
def convert():
    km = request.args.get("km", type=float)
    if km is None:
        return {"error": "km must be a number"}, 400
    return {"miles": round(km * 0.621371, 1)}


client = app.test_client()
print(client.get("/convert?km=10").json)
print(client.get("/convert?km=far").status_code)
```

Output:
```text
{'miles': 6.2}
400
```

`type=float` turns both cases, missing and wrong, into `None`, so one check is enough.

### Key points

- Converters check and convert parts of the path, and a mismatch gives 404.
- `request.args` is the query, `request.form` a form, `get_json()` a JSON body.
- A view returns text, a dictionary, or a tuple of body, status and headers.
- Build links with `url_for`, not by hand.

### Questions

Question: What is the difference between request.args, request.form and request.get_json?
Answer: args holds the values after the question mark in the address. form holds the fields of a posted HTML form. get_json reads a body with the content type application/json.

Question: What happens when you read request.form["email"] and the field is missing?
Answer: Flask answers with status 400, because the missing key raises a special KeyError that is also a bad request error. With get you receive None and can write your own message.

Question: Why use url_for and not a fixed text?
Answer: It builds the address from the name of the view, escapes the values, and stays right when the path or the prefix of the app changes.

Question: A page works at /trails/ but /trails is redirected. Why?
Answer: The rule ends with a slash, so Flask treats it like a folder and redirects the form without it. A rule without a slash accepts only the exact path.

## Templates with Jinja
HTML inside Python strings is hard to read and dangerous. **Jinja** separates the two: a **template** is an HTML file with places for values, and the view passes the values.

### Values, conditions and loops

```html
<h1>{{ title }}</h1>
{% if trails %}
  <ul>
  {% for trail in trails %}
    <li class="{{ 'long' if trail.km > 15 else 'short' }}">
      <a href="{{ url_for('trail', trail_id=trail.id) }}">{{ trail.name }}</a>
      {{ "%.1f"|format(trail.km) }} km
    </li>
  {% endfor %}
  </ul>
{% else %}
  <p>No trails yet.</p>
{% endif %}
```

Double braces print a value. `{% ... %}` holds logic and prints nothing. `{# ... #}` is a comment that does not reach the browser. With a dot you reach attributes and also keys of a dictionary.

The file lies in `templates/trails.html`, and the view calls it with `render_template("trails.html", title="Trails", trails=trails)`. In all templates you can use `request`, `session`, `g`, `url_for` and `config`.

If a name does not exist, Jinja prints nothing. That hides typing mistakes. During development you can set `app.jinja_env.undefined = jinja2.StrictUndefined`, and a wrong name then raises an error.

### Filters

A **filter** changes a value and stands after a bar: `{{ name|upper }}`.

| Filter | Result |
|---|---|
| `default("none")` | another value if it is undefined |
| `length` | number of items |
| `join(", ")` | one text from a list |
| `truncate(80)` | shortened text |
| `round(1)` | rounded number |
| `sort(attribute="km")` | sorted list |
| `tojson` | safe JSON for use in a script |

Write your own with a decorator:

```python
from flask import Flask, render_template_string

app = Flask(__name__)


@app.template_filter("hours")
def hours(minutes):
    return f"{minutes // 60} h {minutes % 60:02d}"


with app.app_context():
    page = "{{ name }} takes {{ minutes|hours }}, {{ tags|join(', ') }}"
    print(render_template_string(
        page, name="<b>Lake</b>", minutes=125, tags=["easy", "dog"]
    ))
```

Output:
```text
&lt;b&gt;Lake&lt;/b&gt; takes 2 h 05, easy, dog
```

`render_template_string` takes the template from a string, which is handy for short examples. `app_context()` is needed because there is no request here.

### Escaping

Look at the output again. The `<b>` was turned into harmless text. This is **autoescaping**. If a visitor names a trail `<script>steal()</script>`, others see the text, and nothing runs. The attack that is stopped here is called **cross-site scripting**, XSS.

Flask escapes in templates with the endings `.html`, `.htm`, `.xml`, `.xhtml` and `.svg`, and in strings. You lose the protection in these cases:

- `{{ text|safe }}` or `Markup(text)` with text from users.
- HTML that you join yourself: `return "<h1>" + name + "</h1>"`. Use `markupsafe.escape` there.
- Attributes without quotes: `<img alt={{ text }}>`. Always write quotes.
- Links: `<a href="{{ url }}">` with an address that starts with `javascript:`. Check that it starts with `https://`.

Never build the template itself from input, as in `render_template_string("Hello " + name)`. Jinja would run the expressions in it, and an attacker could read your configuration. Pass values as arguments.

### One frame for all pages

```html
<!doctype html>
<title>{% block title %}Trails{% endblock %}</title>
<link rel="stylesheet" href="{{ url_for('static', filename='style.css') }}">
<nav><a href="{{ url_for('home') }}">Home</a></nav>
<main>{% block content %}{% endblock %}</main>
```

This is `base.html`. A page fills the **blocks**:

```html
{% extends "base.html" %}
{% block title %}{{ trail.name }} - {{ super() }}{% endblock %}
{% block content %}
  <h1>{{ trail.name }}</h1>
  {% include "_weather.html" %}
{% endblock %}
```

`extends` must be the first tag. `super()` inserts the content of the parent block. `include` puts another file in place. For small pieces with parameters, such as a form field, write a **macro**:

```html
{% macro field(name, label, kind="text") %}
  <label for="{{ name }}">{{ label }}</label>
  <input id="{{ name }}" name="{{ name }}" type="{{ kind }}">
{% endmacro %}
```

Another file uses it with `{% from "_forms.html" import field %}` and `{{ field("km", "Length", "number") }}`.

### Values for every page

If each page shows the number of open reports, do not pass it in every view. A **context processor** adds it everywhere:

```python
@app.context_processor
def add_counts():
    return {"open_reports": count_open_reports()}
```

It runs each time a template is rendered, so keep it cheap.

### Keep logic out

A template decides how something looks. Sorting by complex rules, prices and database queries belong in Python, where you can test them. If a template needs a long condition, compute a value with a clear name in the view.

### Exercise

Render a list of trails given as `(name, km)`. Show `name: km` in one line each, only trails up to 10 km, and "Nothing found" if none is left. Use the loop's own condition and `else`.

### Solution

```python
from flask import Flask, render_template_string

app = Flask(__name__)
PAGE = """
{%- for name, km in trails if km <= 10 %}
{{ name }}: {{ km }}
{%- else %}
Nothing found
{%- endfor %}"""

with app.app_context():
    print(render_template_string(PAGE, trails=[("Lake", 6), ("Ridge", 18)]))
    print(render_template_string(PAGE, trails=[("Ridge", 18)]))
```

Output:
```text

Lake: 6

Nothing found
```

A `for` in Jinja may have an `if`, and its `else` runs when no item was shown. The minus sign in `{%-` removes the white space before the tag.

### Key points

- Views compute, and templates show.
- Values are escaped in HTML templates. `safe` and joined strings switch the protection off.
- `extends` and `block` give all pages one frame, `include` and macros share pieces.
- Never put user input into the source of a template.

### Questions

Question: How does Flask protect a page from a script in a user's comment?
Answer: Jinja escapes values in HTML templates, so the angle brackets are shown as text. The protection is gone if the value is marked safe or if the HTML is built by joining strings.

Question: What is template injection?
Answer: User input becomes part of the template source, for example through render_template_string with a joined string. Jinja then runs expressions from the attacker, who can read the configuration or worse. Pass input only as variables.

Question: What is the difference between extends and include?
Answer: extends takes a parent page and fills its blocks. include inserts another template at one place. A page has one parent and may include many pieces.

## Forms, redirects, messages and uploads
A form sends data to your server. The basic pattern has not changed for decades, and most mistakes come from leaving out one of its steps.

### The pattern

1. GET shows the empty form.
2. POST checks the input. If something is wrong, show the form again with the typed values and the messages.
3. If all is well, store the data and **redirect** to another page.

```python
from flask import Flask, flash, get_flashed_messages, redirect
from flask import render_template_string, request, url_for

app = Flask(__name__)
app.secret_key = "only-for-this-example"
REPORTS = []
FORM = """<form method="post">
<input name="trail" value="{{ values.trail }}"> {{ errors.trail }}
<input name="stars" value="{{ values.stars }}"> {{ errors.stars }}
<button>Send</button></form>"""


def check(form):
    errors = {}
    if not form.get("trail", "").strip():
        errors["trail"] = "Which trail?"
    if form.get("stars") not in {"1", "2", "3", "4", "5"}:
        errors["stars"] = "Choose 1 to 5"
    return errors


@app.route("/reports/new", methods=["GET", "POST"])
def new_report():
    errors = {}
    if request.method == "POST":
        errors = check(request.form)
        if not errors:
            REPORTS.append((request.form["trail"], int(request.form["stars"])))
            flash("Thank you for the report")
            return redirect(url_for("reports"))
    page = render_template_string(FORM, values=request.form, errors=errors)
    return page, 422 if errors else 200


@app.get("/reports")
def reports():
    return {"messages": get_flashed_messages(), "count": len(REPORTS)}


client = app.test_client()
bad = client.post("/reports/new", data={"trail": "Lake", "stars": "9"})
print(bad.status_code, "Choose 1 to 5" in bad.text, 'value="Lake"' in bad.text)
good = client.post("/reports/new", data={"trail": "Lake", "stars": "4"})
print(good.status_code, good.location)
print(client.get("/reports").json)
print(client.get("/reports").json)
```

Output:
```text
422 True True
302 /reports
{'count': 1, 'messages': ['Thank you for the report']}
{'count': 1, 'messages': []}
```

Read the output. The wrong form comes back with the message and with "Lake" still in the field. The right one leads to a redirect. The message appears once and is gone at the next call.

### Why the redirect

Without it, the last thing that the browser did is the POST. If the user reloads the page, the browser sends the form again, and you have two reports. After a redirect, a reload repeats only the GET. This is called **post, redirect, get**.

`flash` stores a message in the session until the next page shows it. In a template, loop over `get_flashed_messages(with_categories=true)`, and call `flash("Saved", "success")` with a category to choose a color. The session needs a **secret key**. In real projects it comes from the environment, as the lesson on configuration shows.

### A library for larger forms

Checks by hand are fine for two fields. For more, use Flask-WTF, which connects the WTForms library with Flask:

```python
from flask_wtf import FlaskForm
from wtforms import IntegerField, StringField
from wtforms.validators import DataRequired, Length, NumberRange


class ReportForm(FlaskForm):
    trail = StringField("Trail", validators=[DataRequired(), Length(max=80)])
    stars = IntegerField("Stars", validators=[NumberRange(min=1, max=5)])


@app.route("/reports/new", methods=["GET", "POST"])
def new_report():
    form = ReportForm()
    if form.validate_on_submit():
        save_report(form.trail.data, form.stars.data)
        return redirect(url_for("reports"))
    return render_template("report_form.html", form=form)
```

`validate_on_submit()` is true only for a valid POST. In the template, `{{ form.trail.label }}`, `{{ form.trail() }}` and `form.trail.errors` give the parts of a field.

The library also protects you from **cross-site request forgery**, CSRF. Another website could contain a hidden form that posts to your address. The browser of a signed-in user might send the cookie along. A random token inside your form, which the other site cannot know, proves that the form came from you. In each form write `{{ form.hidden_tag() }}`. If you do not use a library, you need this token too.

### Uploads

The form needs `enctype="multipart/form-data"`, or only the file name arrives.

```python
import secrets
from pathlib import Path

app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024
ALLOWED = {".jpg", ".png"}


@app.post("/photos")
def upload():
    photo = request.files.get("photo")
    if photo is None or photo.filename == "":
        return {"error": "No file"}, 400
    ending = Path(photo.filename).suffix.lower()
    if ending not in ALLOWED:
        return {"error": "Only jpg and png"}, 400
    name = secrets.token_hex(16) + ending
    photo.save(Path(app.config["UPLOAD_DIR"]) / name)
    return {"name": name}, 201
```

`MAX_CONTENT_LENGTH` lets Flask refuse larger bodies with 413. The file name comes from the user and may be `../../app.py`. Here only its ending is used, and the server invents the name. If you want to keep the original, pass it through `werkzeug.utils.secure_filename` first. An ending proves nothing about the content, so open images with an image library before you trust them. Keep uploads outside of `static`, and send them with `send_from_directory`, which refuses paths outside of the folder.

### Exercise

A colleague deletes with a link: `<a href="/reports/5/delete">`, handled by `@app.get`. Name two problems and the correction.

### Solution

A GET must not change data. Browsers may load links in advance, and search engines follow them, so reports vanish without a click. And any page on the web can contain an image with this address, which deletes the report as soon as a signed-in user looks at that page. Use a small form with `method="post"`, a CSRF token and a button, and handle it with `@app.post`.

### Key points

- Show, check, store, redirect. On errors, show the form with its values again.
- The redirect after a POST prevents double entries at a reload.
- Every form that changes something needs a CSRF token.
- Limit the size of uploads and never use the file name of the user as a path.

### Questions

Question: Why do you redirect after a successful POST?
Answer: A reload would otherwise send the form again and create the entry twice. After the redirect the last request is a GET, which can be repeated without harm.

Question: What does flash do, and what does it need?
Answer: It stores a message in the session, and the next page that asks for messages gets it and removes it. The default session is a signed cookie, so the app needs a secret key.

Question: How does a CSRF token protect a form?
Answer: The server puts a random value into the session and into the form. A form on another site cannot know it, so its request is refused, even if the browser sends the session cookie.

Question: What can go wrong if you save an upload under its own file name?
Answer: The name may contain a path that leads out of the folder, or it may overwrite an existing file. Create a new random name, or clean it with secure_filename.
