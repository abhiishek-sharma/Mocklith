---
title: Interview preparation
level: advanced
---

## Core questions and code to review
Flask interviews are short on theory and long on practice, because the framework is small. Expect some questions about how it works, a piece of code with mistakes, and a talk about how you would build and run something.

### Topics by experience

| Level | Typical topics |
|---|---|
| junior | routes, request, templates, forms, session, status codes |
| middle | factory, blueprints, database sessions, login, tests, error handling |
| senior | contexts, workers and threads, security, queues and caches, when not to use Flask |

Give the answer in one or two sentences, then the reason, then an example from your work. "The default session is a signed cookie, so users can read it. We kept only the user id in it and a version number, to be able to end all sessions."

### Short answers worth having ready

- **Flask or Django?** Flask when the app is small or special and the team wants to choose the parts. Django when it needs users, admin and many tables soon.
- **Flask or FastAPI?** FastAPI for typed JSON APIs with documentation and many waiting calls. Flask for pages with templates, existing extensions and simple synchronous code.
- **What does `abort` do?** It raises an HTTP exception, so the code after it does not run, and an error handler can catch it.
- **`redirect` with 302 or 307?** After 302, browsers go on with GET. With 307 they repeat the same method and body.
- **What is `after_this_request`?** A way to register a function for the response of the present request only, for example to set a cookie deep in a helper.
- **How do you run code once at the start?** In `create_app`. With several workers it runs once per worker, so database changes do not belong there.
- **What is `MethodView`?** A class with a method for each HTTP verb. It helps when several addresses share code.

### Review 1: what is wrong here?

```python
app = Flask(__name__)
app.secret_key = os.urandom(24)
cache = {}


@app.route("/profile/<user_id>", methods=["GET", "POST"])
def profile(user_id):
    if request.method == "POST":
        db.execute(f"UPDATE users SET bio = '{request.form['bio']}' "
                   f"WHERE id = {user_id}")
    if user_id not in cache:
        cache[user_id] = load_profile(user_id)
    return "<h1>" + cache[user_id].name + "</h1>" + cache[user_id].bio


app.run(host="0.0.0.0", debug=True)
```

1. The key is new at each start and in each worker, so sessions break.
2. Both values go into the SQL as text: injection.
3. Nobody checks who calls. Everybody can change every profile.
4. The HTML is joined by hand, so a bio with a script runs in the browsers of others.
5. The cache is not cleared after the POST. It differs between workers, and it grows without limit.
6. No redirect after the POST, no CSRF token, no commit.
7. Debug mode on all network interfaces, which lets strangers run code.

In an interview, name the most dangerous ones first: injection, missing access check, debug mode.

### Review 2: what does it print?

```python
from flask import Flask, g

app = Flask(__name__)


@app.before_request
def start():
    g.steps = ["before"]


@app.after_request
def first(response):
    g.steps.append("first")
    return response


@app.after_request
def second(response):
    g.steps.append("second")
    return response


@app.teardown_request
def end(error):
    print(g.steps, type(error).__name__)


@app.get("/ok")
def ok():
    g.steps.append("view")
    return "ok"


@app.get("/bad")
def bad():
    raise ValueError


client = app.test_client()
print(client.get("/ok").status_code)
app.logger.disabled = True
print(client.get("/bad").status_code)
```

Output:
```text
['before', 'view', 'second', 'first'] NoneType
200
['before', 'second', 'first'] ValueError
500
```

`after_request` functions run in reverse order of registration. For the failed view, Flask first makes a response with status 500, and the `after_request` functions still get it. Teardown receives the original error.

### Review 3: a list that remembers

```python
@app.get("/tags")
def tags(result=[]):
    result.append(request.args["name"])
    return result
```

Each call returns the tags of all earlier calls. The default list is created once, when the function is defined, and lives as long as the process. With several workers, the result also differs from call to call. This is ordinary Python, but in a web app it shows data of one user to another. Create the list inside the function.

### Review 4: why 404?

```python
api = Blueprint("api", __name__, url_prefix="/api")
app.register_blueprint(api)


@api.get("/ping")
def ping():
    return "pong"
```

The blueprint is registered before the route is added. Recent Flask versions stop with a clear error, because the setup method is called after the registration. In older ones the route was simply missing. Import the module with the views first, then register.

### Exercise

Explain in about a minute what happens between a click on "Send" in a form and the next page, in a Flask app behind nginx and Gunicorn.

### Solution

The browser sends a POST with the form fields and the session cookie. nginx ends HTTPS and passes the request to Gunicorn, where a free thread of a worker takes it and calls the app through WSGI. Flask matches the route, opens the contexts, checks the signature of the session cookie, and runs the `before_request` functions, which load the user and check the CSRF token. The view checks the input, stores the data in a transaction and returns a redirect. The `after_request` functions add headers, the session is written into the cookie, and teardown closes the database session. The browser follows the redirect with a GET, and the view for it renders a template with the flash message.

### Key points

- In reviews, name injection, missing access checks and debug mode first.
- `after_request` runs in reverse order and also for handled errors, and teardown always runs.
- Global and default objects live as long as the process, not as long as a request.
- Every answer gets better with a reason and a case.

### Questions

Question: When would you choose Flask over Django?
Answer: For a small or unusual app, or a service with few tables, where the team wants to choose its own parts. If users, permissions, an admin area and many forms are needed soon, Django saves much work.

Question: What is the order of before_request, view, after_request and teardown?
Answer: before_request functions in order of registration, then the view, then after_request in reverse order, and teardown at the very end. Teardown runs even after an unhandled exception and receives it.

Question: A form handler has a parameter with an empty list as default. What can happen?
Answer: The list is created once and shared by all calls in the process, so data of one user appears for another. Use None as the default and create the list inside.

## Scenarios with full answers
Now the questions are open. Ask back first: how many users, what may fail, what exists already. Then go from the simple solution to the point where it stops being enough.

### A slow app after a campaign

"Traffic has tripled. Pages take ten seconds, and some give 502. What do you do?"

A 502 usually means that the proxy got no proper answer from the workers. They are all busy or were killed by the timeout. First I look at what they do: CPU high or idle?

If the CPU is idle, they wait. The slow query log and the traces show whether it is the database or an outside service. A missing timeout to one service can hold all threads. I set the timeout, and if the service is not essential, the page is shown without it.

If the CPU is high, I profile one slow page. Often it is a template with thousands of rows, or JSON of a whole table. Paging solves that.

To win time, I cache the public pages in the proxy for 30 seconds and add workers, as long as the database accepts the connections. Then I repair the cause.

### From one file to a structure

"You take over a Flask app: one file with 4,000 lines, no tests. How do you begin?"

Not with a rewrite. I first write tests from the outside with the test client for the ten most important pages, also for wrong input and foreign users. They record how the app behaves.

Then I add `create_app` and `extensions.py`, so that tests can have their own configuration. I move one topic after the other into a blueprint, beginning with one that changes often. In doing so, I pull rules out of views into plain functions and test them directly. Each step is small and goes live alone. Endpoint names change with blueprints, so I search all `url_for` calls and let a test build all links.

### Sessions that vanish

"Users are signed out at random. It happens only in production, where three containers run."

Random and several containers point to something that differs between them. I compare `SECRET_KEY`: if it is created at the start, a cookie from container A is not valid in B. The same happens if sessions lie in the memory or on the disk of one container.

If the key is the same, I check the cookie: does the domain or path differ, does another app on the same domain write a cookie with the name `session`, is the cookie over 4 KB, so that the browser drops it, or is `Secure` set while a part of the site runs on HTTP?

The correction is one key from the secret store, and a start that fails without it.

### Large exports

"Customers export 500,000 rows as CSV. The page runs into the timeout."

The simple step is streaming. The view returns a generator that reads rows in portions and yields lines. Memory stays small, and the first byte leaves at once. But the worker is busy for minutes, and an interrupted download starts again from zero.

So for this size I use a job. The click stores an export with the state "waiting" and answers 202 or shows a page. A worker writes the file to object storage and changes the state. The page asks every few seconds, and at the end it shows a link that is valid for an hour. A mail can tell the user as well. The export runs with the rights of the user who asked, and old files are deleted by a rule of the storage.

I also mention that a cell that begins with `=`, `+`, `-` or `@` may be run as a formula by a spreadsheet program. If the text comes from users, it needs a protection such as a leading quote.

### Live updates

"The dashboard should show new orders at once. Can Flask do that?"

The first question is what "at once" means. If ten seconds are fine, the page asks every ten seconds. This is simple, and with an ETag it is cheap.

For real live data, each open page needs an open connection. In a synchronous server, each one holds a thread, so 500 viewers need 500 threads. **Server-sent events** from Flask work for a handful of viewers. For many, I leave the pages in Flask and add a small async service only for the connections. Flask publishes the event to Redis, and this service passes it on. Many extensions for WebSockets need a special server mode, which I would test well before I commit to it.

### Is Flask still right?

"Our Flask API now has 200 endpoints and 12 developers. Should we move to another framework?"

I ask what hurts. If it is missing input checks and documentation, a schema library with OpenAPI output can be added to Flask. If it is a missing structure, a new framework does not bring one by itself. If it is thousands of slow parallel calls, an async framework is a real gain, but only where that happens.

A complete change costs months in which nothing new is built. I would move a new or a painful part to the new framework behind the same proxy and compare, and I would keep what works.

### Exercise

"Two people edit the same trail description. The second one overwrites the first. Design a solution for a Flask app with forms." Answer in four or five sentences.

### Solution

Give the row a `version` number and put it into the form as a hidden field. The update is `UPDATE trails SET text = ?, version = version + 1 WHERE id = ? AND version = ?`. If no row was changed, somebody else was faster. Then show the form again with both texts, status 409 and a message, so the user can join them. The check and the write are one statement, so there is no gap between them, and nobody has to wait for a lock while another person is typing.

### Key points

- Ask what the workers do before you add more of them.
- Random behavior with several containers points to state that is not shared.
- Long work becomes a job with a state that the client can ask for.
- Change a framework only for a pain that it really removes, and in small steps.

### Questions

Question: All Gunicorn workers are busy and the proxy answers 502. What is your first step?
Answer: Find out whether they calculate or wait, by CPU load, traces and the slow query log. Waiting for a service without a timeout is a common cause. Adding workers only helps for a while and may overload the database.

Question: How do you begin to clean up a large Flask app without tests?
Answer: Write tests through the client for the most important pages to record the present behavior. Then add a factory and move one topic at a time into blueprints and plain functions, with small releases.

Question: Why are many open live connections a problem for Flask?
Answer: WSGI holds one thread or worker for each open response. Hundreds of viewers would need hundreds of threads. An async service for the connections, fed by Redis, fits better.

Question: How do you prevent that two editors overwrite each other?
Answer: With a version number in the form and in the condition of the UPDATE. Zero changed rows means that the text was changed in between, and the user gets both versions to join.
