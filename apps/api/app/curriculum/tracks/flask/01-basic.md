---
title: The basics
level: basic
---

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

### Key points

- Flask gives you routing, request handling and templates.

### Questions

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

### Key points

- Jinja escapes the value in HTML templates, so the tag is shown as plain text.

### Questions

Question: A user writes a script tag in a comment. Why does it not run on your page, and how could you break that protection?
Answer: Jinja escapes the value in HTML templates, so the tag is shown as plain text. Marking the value as safe, or building the HTML by hand in Python, removes that protection.
