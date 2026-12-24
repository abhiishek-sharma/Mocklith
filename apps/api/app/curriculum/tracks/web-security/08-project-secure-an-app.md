---
title: Project, model and secure an application
level: advanced
---

## Threat modeling before you build
Repairing a design is cheap on paper and expensive in production. **Threat modeling** is a conversation of an hour in which a team looks at a planned feature and asks four questions:

1. What are we building?
2. What can go wrong?
3. What do we do about it?
4. Did we do it well enough?

You need no special tool. A whiteboard and people who know the feature are enough: a developer, somebody from operations, somebody who knows the business.

### 1. Draw it

Draw the parts, the data that flows between them, and the **trust boundaries**. As an example, take a function "share a document by link":

```text
 anyone with the link
        |
   =====|======================= boundary: internet
        v
   [ web server ] ---> [ database: links, documents ]
        |
        v
   [ file store ]           [ mail service ]  outside company
```

Then list what has value here: the documents, the links, the list of who shared what.

### 2. Ask what can go wrong

The list **STRIDE** helps not to forget a kind of threat. Go through it for each arrow and each box:

| Letter | Threat | Question for the example | Broken property |
|---|---|---|---|
| S | spoofing | can somebody pretend to be the owner? | authenticity |
| T | tampering | can somebody change the document or the link's rights? | integrity |
| R | repudiation | can somebody deny having shared it? | traceability |
| I | information disclosure | can a link be guessed, or show up in logs? | confidentiality |
| D | denial of service | can somebody load a large file a million times? | availability |
| E | elevation of privilege | can a link for reading be used for writing? | authorization |

Write down each idea as a full sentence with a consequence: "A person who gets the link by a forwarded mail can read the document for years, because links never expire." Such sentences can be judged. "Security of links" cannot.

### 3. Decide

For each threat there are four possible answers: **reduce** it with a measure, **avoid** it by leaving the function out, **transfer** it, for example by using a payment service, or **accept** it knowingly, with a name and a reason.

You cannot do everything. Order by likelihood and effect:

```python
threats = [
    ("link is guessed", 1, 5),
    ("link stays valid after an employee leaves", 4, 4),
    ("link appears in the Referer header", 3, 4),
    ("file is loaded very often", 3, 2),
]
for name, likely, effect in sorted(
    threats, key=lambda t: t[1] * t[2], reverse=True
):
    print(likely * effect, name)
```

Output:
```text
16 link stays valid after an employee leaves
12 link appears in the Referer header
6 file is loaded very often
5 link is guessed
```

The numbers from 1 to 5 are estimates. They are there to compare and to start a discussion, not to be exact.

The measures become ordinary tasks: links end after 30 days by default. The owner sees a list of active links and can end each one. All links of a person end when the account is closed. The page sends `Referrer-Policy: no-referrer`. The link contains 128 random bits. Loads per link are limited.

### 4. Check

After building, go through the list again. Is each measure there, and is there a test for it? "Expired link gives 404" is a test. Repeat the conversation when the function changes in an essential way, not on a fixed date.

### Attack trees

For a single important goal, an **attack tree** helps. Write the attacker's goal at the top, and under it the ways to reach it:

```text
read a foreign document
  - get the link
      - guess it
      - find it in logs, history, mail
  - log in as the owner
      - stolen password
      - take over the mail address, then reset
  - reach the file store directly
      - store is public by mistake
      - key found in the repository
```

You defend a whole branch or none: a perfect random link is useless when the store behind it is public.

### Signs that a feature needs it

Login and rights, money, uploads, addresses from users, sharing with outsiders, new connections to partners, personal data, administration. For a changed text color, you need nothing. Many teams add one line to each task: "What could somebody do with this who means harm?" That alone finds much.

### Security in the whole process

| Phase | Measure |
|---|---|
| planning | threat model, abuse cases |
| writing | safe frameworks, review with a checklist |
| build | static analysis (SAST), secret and dependency scan |
| test | permission tests, dynamic scan (DAST) of a test system |
| before release | penetration test for important changes |
| running | logs, alerts, updates, reports from outside |

A **static** scanner reads code and finds patterns such as SQL built from text. A **dynamic** scanner attacks a running system from outside. Neither understands that Omar may not see Mina's invoice. A **penetration test** by people finds such logical gaps, but it shows only one moment.

### Exercise

A shop plans "log in with a link by mail, without a password". Name one threat for each of four STRIDE letters, and a measure for each.

### Solution

- **Spoofing**: somebody who can read the mailbox logs in. Measure: links are valid for 10 minutes and once, a notice for logins from new devices, a second factor for sensitive actions.
- **Tampering**: the request sets another return address, so the link leads to a foreign page. Measure: build the link from a configured host, and allow only own paths as the destination.
- **Information disclosure**: the page says "address unknown" and shows who is a customer. Measure: always the same answer.
- **Denial of service**: somebody sends thousands of login mails to a victim. Measure: limits per address and per sender.

One more thing to discuss: mail programs open links automatically to check them, which would use up the one-time link. So the link should open a page with a button, and only the button performs the login.

### Key points

- Threat modeling asks what we build, what can go wrong, what we do about it, and whether it was enough.
- STRIDE reminds you of six kinds of threats for each part and each flow.
- Write threats as sentences with a consequence, order them, and turn measures into tasks with tests.
- Accept a risk only knowingly, with a name and a reason.

### Questions

Question: What is threat modeling, and when do you do it?
Answer: It is a structured look at a design from the attacker's point of view: draw the parts and trust boundaries, ask what can go wrong, decide on measures and check them. It is best done before building, for features with login, money, uploads, sharing or new connections, and again after large changes.

Question: What does STRIDE stand for?
Answer: Spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege. It is a list of threat kinds that you go through for each component and data flow, so that no kind is forgotten.

Question: What is the difference between SAST, DAST and a penetration test?
Answer: SAST reads the source code and finds dangerous patterns early, with some false alarms. DAST attacks a running application automatically from outside. In a penetration test, people search with experience and creativity and find logical gaps that tools miss. They complement each other.

## Step 1: find the holes in a small application
In this lesson and the next, you take a small application that somebody wrote in a hurry, find its weaknesses, prove each one with a test, and repair it. Everything runs in your own Python process, without a network. That is how you should always practice: on your own systems.

The application stores notes for users:

```python
import sqlite3

from flask import Flask, make_response, request

app = Flask(__name__)
db = sqlite3.connect(":memory:", check_same_thread=False)
db.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, password TEXT);
CREATE TABLE notes (id INTEGER PRIMARY KEY, owner INTEGER, body TEXT);
INSERT INTO users VALUES (1, 'mina', 'green tea'), (2, 'omar', 'red wine');
INSERT INTO notes VALUES (1, 1, 'call the bank'), (2, 2, 'gift for mina');
""")


@app.post("/login")
def login():
    name, password = request.form["name"], request.form["password"]
    row = db.execute(
        f"SELECT id FROM users WHERE name='{name}' AND password='{password}'"
    ).fetchone()
    if row is None:
        return "unknown user or password", 401
    answer = make_response("welcome")
    answer.set_cookie("user", str(row[0]))
    return answer


@app.get("/notes/<int:number>")
def show(number):
    row = db.execute("SELECT body FROM notes WHERE id=?", (number,)).fetchone()
    return f"<p>{row[0]}</p>"


@app.get("/notes/<int:number>/delete")
def delete(number):
    db.execute("DELETE FROM notes WHERE id=?", (number,))
    return "deleted"


client = app.test_client()
answer = client.post("/login", data={"name": "omar' --", "password": "?"})
print("1", answer.status_code, answer.headers["Set-Cookie"])

stranger = app.test_client()
print("2", stranger.get("/notes/1").text)

db.execute("INSERT INTO notes VALUES (3, 2, '<script>alert(1)</script>')")
print("3", stranger.get("/notes/3").text)

print("4", stranger.get("/notes/2/delete").text)
print("5", stranger.get("/notes/99").status_code)
```

Output:
```text
1 200 user=2; Path=/
2 <p>call the bank</p>
3 <p><script>alert(1)</script></p>
4 deleted
5 500
```

Wait before you read on. Look at the code and make your own list.

### The findings

**1. SQL injection in the login.** The name `omar' --` closes the value and turns the rest of the query into a comment. The password is never checked. Effect: log in as anybody. Severity: critical.

**2. The cookie is only a user number.** `user=2` is not signed and not random. Setting `user=1` by hand makes you Mina. Also, `HttpOnly`, `Secure` and `SameSite` are missing. Critical.

**3. No check of login and owner.** A visitor without a cookie reads note 1. This is a missing authentication and an IDOR in one. Critical.

**4. Stored XSS.** The text of the note is put into the page without encoding. High.

**5. Changing data with GET, without a token.** `GET /notes/2/delete` can be triggered by an image tag on any page, or by a program that follows links. High, together with the missing check of the owner.

**6. Passwords in plain text.** Whoever reads the database has all accounts. High.

**7. Errors.** Note 99 leads to a crash with status 500 and not to a clean 404. In debug mode, details would be visible. Low, but a sign that nobody thought about the bad cases.

**8. Missing**: limits for login attempts, security headers, logs of failed logins. Medium.

### How to write a finding

A list of names is not enough for those who must repair it. A good finding has:

| Part | Example |
|---|---|
| title | Login can be bypassed with SQL injection |
| where | `POST /login`, field `name`, `login()` |
| how to repeat | the exact request and the answer |
| effect | access to every account without a password |
| severity | critical, reachable without login |
| repair | parameterized query, password check in the program |
| test | login with `omar' --` must give 401 |

Write in a neutral tone. The author worked under time pressure and will be your ally if you explain well.

### Turn proofs into tests

The five calls at the end of the program are proofs. In the next lesson they become tests that must **fail to attack**. That way, nobody brings the hole back later without noticing. Order the repairs by severity and by how easy a weakness is to use. Here, everything critical is reachable from outside without a login, so the application should be taken offline until 1 to 3 are closed.

### Look for the pattern

One SQL query built from text is rarely the only one. For each finding, ask: where else? Search for `f"SELECT`, for cookies that are set by hand, for routes without a check. And ask why it was possible: the framework's session was not used, and each route has to remember its own checks. The best repair makes the mistake impossible for the next route too.

### Exercise

The author says: "The name in the login is limited to 20 characters in the form, so nobody can enter an attack." Give two answers.

### Solution

First, the limit is in the browser's form. A request made by hand, as the test client does here, ignores it. Checks that matter belong on the server. Second, `omar' --` has only eight characters, so even a real limit on the server would not stop it. Length limits are useful, but the cause is that data is mixed with the command. Only a parameterized query removes it.

### Key points

- Test only systems that belong to you or for which you have written permission.
- Prove each weakness with a small, harmless request that you can later use as a test.
- A finding needs place, steps, effect, severity and a proposed repair.
- For each hole, look for the same pattern elsewhere and for the reason behind it.

### Questions

Question: How do you report a security weakness so that it gets fixed?
Answer: I describe where it is, give exact steps to repeat it, explain the effect in business terms, rate the severity, and propose a repair with a test. The tone is factual. I share it only with those who need it until it is fixed.

Question: You have one hour to look at an unknown web application. Where do you start?
Answer: At the places with the greatest effect: login and sessions, access to objects by id with two test users, places where input reaches SQL, HTML, files or other addresses, and functions for admins. I read the central parts first, such as routing, the permission layer and the database access.

Question: Why is a GET request for deleting a problem?
Answer: Browsers, search engines and mail scanners call GET addresses without asking, and SameSite=Lax cookies are sent when a user follows a link. So a picture tag or link is enough to delete data. Changing actions need POST or DELETE with CSRF protection.

## Step 2: repair it and keep it repaired
Now we repair the notes application. The aim is not only to close each hole, but to build it so that the next route is safe by default.

### Decisions first

- Sessions: the framework's signed session holds a user id and a CSRF token. All attributes of the cookie are set in one place.
- Passwords: slow hash with a salt.
- Default: every route needs a login, unless it is marked as public.
- Owner: one helper loads a note **for a user**. There is no function that loads a note without one.
- Output: templates with automatic encoding.

### Part one: the login

```python
import hashlib
import hmac
import secrets
import sqlite3

from flask import Flask, request, session

app = Flask(__name__)
app.config.update(SECRET_KEY=secrets.token_bytes(32),
                  SESSION_COOKIE_SAMESITE="Lax")
db = sqlite3.connect(":memory:", check_same_thread=False)
db.execute("CREATE TABLE users (id INTEGER, name TEXT, password TEXT)")
NOBODY = "00" * 16 + "$" + "00" * 64


def hash_password(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt.hex() + "$" + key.hex()


def password_fits(password, stored):
    salt = bytes.fromhex(stored.split("$")[0])
    return hmac.compare_digest(hash_password(password, salt), stored)


@app.post("/login")
def login():
    row = db.execute("SELECT id, password FROM users WHERE name=?",
                     (request.form["name"],)).fetchone()
    fits = password_fits(request.form["password"], row[1] if row else NOBODY)
    if not (row and fits):
        return "name or password is wrong", 401
    session.clear()
    session.update(user=row[0], csrf=secrets.token_urlsafe(32))
    return "welcome"


db.execute("INSERT INTO users VALUES (2, 'omar', ?)",
           (hash_password("red wine"),))
for name, password in [("omar' --", "?"), ("nobody", "?"),
                       ("omar", "wrong"), ("omar", "red wine")]:
    answer = app.test_client().post(
        "/login", data={"name": name, "password": password})
    print(name, answer.status_code)
print("HttpOnly" in answer.headers["Set-Cookie"])
```

Output:
```text
omar' -- 401
nobody 401
omar 401
omar 200
True
```

- The query has a parameter, and the password is checked in the program. The old attack is now only a strange name.
- **`NOBODY`** is a hash that fits no password. For unknown names the same slow calculation runs, so the time does not show whether the name exists.
- **`session.clear()`** at login throws away what was there before. The framework signs the cookie, so `user=1` cannot be written by hand. `HttpOnly` is Flask's default.
- The secret key is random at each start here, which logs everyone out. In production, it comes from the secret manager, and there you also set `SESSION_COOKIE_SECURE=True`. It is missing here only because the test client uses plain HTTP.

### Part two: protection for every route

```python
import hmac
import sqlite3

from flask import (Flask, abort, g, render_template_string, request,
                   session)

app = Flask(__name__)
app.secret_key = "example only"
db = sqlite3.connect(":memory:", check_same_thread=False)
db.executescript("""
CREATE TABLE notes (id INTEGER PRIMARY KEY, owner INTEGER, body TEXT);
INSERT INTO notes VALUES (1, 1, 'bank'), (2, 2, '<b>gift</b>');
""")
PUBLIC = {"login"}


@app.before_request
def protect():
    if request.endpoint in PUBLIC:
        return
    g.user = session.get("user") or abort(401)
    if request.method not in ("GET", "HEAD"):
        sent = request.form.get("csrf", "")
        if not hmac.compare_digest(sent, session["csrf"]):
            abort(403)


def own_note(number):
    row = db.execute("SELECT id, body FROM notes WHERE id=? AND owner=?",
                     (number, g.user)).fetchone()
    return row or abort(404)


@app.get("/notes/<int:number>")
def show(number):
    return render_template_string("<p>{{ body }}</p>",
                                  body=own_note(number)[1])


@app.post("/notes/<int:number>/delete")
def delete(number):
    db.execute("DELETE FROM notes WHERE id=?", (own_note(number)[0],))
    return "deleted"


omar = app.test_client()
with omar.session_transaction() as data:     # as if Omar had logged in
    data.update(user=2, csrf="token")
print("own note", omar.get("/notes/2").text)
print("no login", app.test_client().get("/notes/1").status_code)
print("foreign note", omar.get("/notes/1").status_code)
print("delete by GET", omar.get("/notes/2/delete").status_code)
print("no token", omar.post("/notes/2/delete").status_code)
for number in (1, 2):
    answer = omar.post(f"/notes/{number}/delete", data={"csrf": "token"})
    print("delete", number, answer.status_code)
```

Output:
```text
own note <p>&lt;b&gt;gift&lt;/b&gt;</p>
no login 401
foreign note 404
delete by GET 405
no token 403
delete 1 404
delete 2 200
```

- **`protect` runs before every route.** A new route needs a login automatically. Only the names in `PUBLIC` do not. An unknown address gives 401 to strangers as well.
- **`own_note`** contains the owner in the query. Reading and deleting use the same way, so they cannot differ.
- **Only the template** creates HTML, with encoding.

### What is still missing

Security headers in one `after_request` function, limits for login attempts, protection for the login form itself, a second factor, ending sessions on the server, logs of security events, TLS and HSTS at the web server, a maximum length for notes, updates and a dependency scan. You know all of these from earlier lessons. Order them by risk: for this application, first the limits for the login and the logs.

### Keep it that way

1. **Tests stay.** The attacks above belong into the normal test run.
2. **A test for the default**: go through `app.url_map` and check that each route without an entry in `PUBLIC` answers 401 to a stranger.
3. **Rules for the scanner**: SQL built with f-strings and `|safe` in templates break the build.
4. **Review question**: "Which user may do this, and where is it checked?"

```python
def unprotected(routes, public, answer_for_stranger):
    return [
        route for route in routes
        if route not in public and answer_for_stranger(route) != 401
    ]


answers = {"show": 401, "delete": 401, "export": 200, "login": 200}
print(unprotected(answers, {"login"}, answers.get))
```

Output:
```text
['export']
```

Such a test finds the route that somebody adds in half a year.

### Exercise

A new function lets a user share a note with another user for reading. Which places change, and which tests do you write first?

### Solution

A table `shares (note, user)` comes in addition. Reading uses a new helper: a note is visible if the user is the owner **or** there is a share. `own_note` stays as it is for deleting, editing and sharing, so that a reader cannot do these. Creating a share needs the check that the caller owns the note. Tests: Omar reads the shared note (200). Omar deletes it (404 or 403). Omar shares it with a third person (refused). A third person reads it (404). After the share is removed, Omar gets 404. Decide on purpose what happens when the owner's account is deleted.

### Key points

- Build protection so that new routes are safe by default: login, CSRF check and headers in one central place.
- Put the owner into the query and use one helper for all accesses.
- Keep each old attack as a test, and test that normal use still works.
- A test over all routes finds a forgotten protection later.

### Questions

Question: Why is a central check before every request better than a decorator on each route?
Answer: With a decorator, a forgotten line leaves the route open, and nobody notices. With a central check and a short list of public routes, a forgotten entry blocks the route, which is noticed at once. The default is then safe.

Question: Why calculate a password hash for a user name that does not exist?
Answer: Otherwise the answer for unknown names is much faster than for known ones, because the slow hash is skipped. An attacker could measure this and find out who has an account. The dummy calculation makes both cases take about the same time.

Question: How do you make sure that a repaired weakness does not come back?
Answer: I keep the attack as an automated test that must fail, and add a more general guard, such as a scanner rule or a test over all routes. I also change the design, for example one helper for loading objects with the owner, so that the mistake is hard to repeat.
