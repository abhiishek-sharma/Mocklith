---
title: Project, shared costs of a group
level: advanced
---

## Project part 1: rules, money and storage
Friends go on a trip. One pays the hut, another the food. At the end nobody knows who owes what. You build a small site for this. It is one weekend of work, and it shows how to divide an app into parts that you can test one by one.

### Rules first

1. A group has members. Only members see it and add costs.
2. A cost has a payer, an amount, a text, and the members who share it.
3. An amount is split equally. No cent may be lost or appear.
4. The page shows the **balance** of each member: paid minus share. All balances add up to zero.
5. It suggests payments that settle everything.

Rule 3 decides the type for money. `0.1 + 0.2` is not exactly `0.3` with floats, so all amounts are whole cents in an `int`. They become text only in the template.

### The core without Flask

```python
def split(cents, people):
    base, rest = divmod(cents, len(people))
    ordered = sorted(people)
    return {p: base + (i < rest) for i, p in enumerate(ordered)}


def balances(members, costs):
    result = dict.fromkeys(members, 0)
    for payer, cents, shared_by in costs:
        result[payer] += cents
        for person, part in split(cents, shared_by).items():
            result[person] -= part
    return result


def settle(balance):
    owes = sorted([-v, p] for p, v in balance.items() if v < 0)
    gets = sorted([v, p] for p, v in balance.items() if v > 0)
    payments = []
    while owes:
        debt, credit = owes[-1], gets[-1]
        cents = min(debt[0], credit[0])
        payments.append((debt[1], credit[1], cents))
        debt[0] -= cents
        credit[0] -= cents
        owes = sorted(d for d in owes if d[0])
        gets = sorted(c for c in gets if c[0])
    return payments


if __name__ == "__main__":
    costs = [
        ("ana", 10000, ["ana", "ben", "cem"]),
        ("ben", 4000, ["ana", "ben"]),
    ]
    print(split(10000, ["ana", "ben", "cem"]))
    print(balances(["ana", "ben", "cem"], costs))
    print(settle(balances(["ana", "ben", "cem"], costs)))
```

Output:
```text
{'ana': 3334, 'ben': 3333, 'cem': 3333}
{'ana': 4666, 'ben': -1333, 'cem': -3333}
[('cem', 'ana', 3333), ('ben', 'ana', 1333)]
```

`split` gives each person the whole part and hands out the remaining cents one by one. `i < rest` is `True` or `False`, which count as 1 and 0. Sorting makes the result the same at each call. Otherwise the extra cent would jump from person to person when the page is loaded again.

`settle` always lets the largest debt pay the largest credit. Each step makes at least one of them zero, so there are fewer payments than members. It is not always the smallest possible number of payments. Finding that is a hard problem, and for a group of friends the difference does not matter.

### The tables

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE members (
  group_id INTEGER NOT NULL REFERENCES groups(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  PRIMARY KEY (group_id, user_id)
);
CREATE TABLE groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE costs (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  payer_id INTEGER NOT NULL REFERENCES users(id),
  cents INTEGER NOT NULL CHECK (cents > 0),
  text TEXT NOT NULL,
  form_key TEXT NOT NULL UNIQUE
);
CREATE TABLE cost_shares (
  cost_id INTEGER NOT NULL REFERENCES costs(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  PRIMARY KEY (cost_id, user_id)
);
```

Decisions to notice:

- The balance is not stored. It is computed from the costs. A stored balance can disagree with them, and nobody knows then which one is right.
- The primary key of `members` prevents a double membership.
- `CHECK (cents > 0)` refuses nonsense, even from a script.
- `form_key` is a random value that is created with each empty form. If the same form arrives twice, after a double click for example, the unique column refuses the second one.

The project uses `sqlite3` from the standard library. For a few hundred users, one file is enough. SQLAlchemy would work just as well.

### The access layer

```python
def add_cost(db, group_id, payer_id, cents, text, shared_by, form_key):
    with db:
        members = {row["user_id"] for row in db.execute(
            "SELECT user_id FROM members WHERE group_id = ?", (group_id,)
        )}
        if payer_id not in members or not set(shared_by) <= members:
            raise ValueError("Only members can pay and share")
        cost_id = db.execute(
            "INSERT INTO costs (group_id, payer_id, cents, text, form_key)"
            " VALUES (?, ?, ?, ?, ?)",
            (group_id, payer_id, cents, text, form_key),
        ).lastrowid
        db.executemany(
            "INSERT INTO cost_shares VALUES (?, ?)",
            [(cost_id, user_id) for user_id in shared_by],
        )
    return cost_id
```

`with db:` is a transaction in `sqlite3`: commit at the end, rollback after an exception. So there is never a cost without shares. The check for members stands here and not in the form, because this function is the only way to a new cost.

### Exercise

Extend `split` for unequal parts: `split_by_weight(1000, {"ana": 2, "ben": 1})` should give Ana two thirds. No cent may be lost.

### Solution

```python
def split_by_weight(cents, weights):
    total = sum(weights.values())
    parts = {p: cents * w // total for p, w in weights.items()}
    rest = cents - sum(parts.values())
    for person in sorted(weights)[:rest]:
        parts[person] += 1
    return parts


print(split_by_weight(1000, {"ana": 2, "ben": 1}))
```

Output:
```text
{'ana': 667, 'ben': 333}
```

Rounding down leaves fewer cents than there are people, so each person gets at most one extra. The sum is exact by construction.

### Key points

- Money is a whole number of cents, and a split hands out the rest explicitly.
- Put the rules into functions without Flask and without a database.
- Compute a balance from its costs and do not store it twice.
- A unique form key makes a double click harmless.

### Questions

Question: Why do you not use floats for money?
Answer: Most decimal fractions have no exact float, so sums drift by tiny amounts and comparisons fail. Whole cents are exact. Decimal is the other choice when more digits are needed.

Question: Why is the balance not stored in a column?
Answer: It follows from the costs. A second copy must be changed at every edit and delete, and one forgotten place makes it wrong. If computing gets slow, a cache or a periodic snapshot is better.

Question: How do you prevent a cost from being saved twice after a double click?
Answer: The form carries a random key, and the column is unique. The second insert fails, and the view treats this as already saved and redirects to the group.

## Project part 2: pages, access and release
The core and the tables stand. Now the web part connects them. It should be thin: read input, call a function, choose a page.

### A complete small version

This program contains the center of the site in one file: membership, a form, and the page with balances. It uses a shortened core and a table with fewer columns, so that you can run it.

```python
import sqlite3
from flask import Flask, abort, g, redirect, render_template_string
from flask import request, session, url_for

PAGE = """{% for name, cents in balance|dictsort %}
{{- name }} {{ "%+.2f"|format(cents / 100) }}{{ ", " if not loop.last }}
{%- endfor %}"""


def parse_cents(text):
    whole, _, part = text.strip().replace(",", ".").partition(".")
    if not whole.isdecimal() or not (part + "0").isdecimal() or len(part) > 2:
        return None
    return int(whole) * 100 + int(part.ljust(2, "0"))


def create_app():
    app = Flask(__name__)
    app.secret_key = "only-for-this-example"
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.execute("CREATE TABLE members (group_id INT, name TEXT)")
    db.execute("CREATE TABLE costs (group_id INT, payer TEXT, cents INT)")
    db.executemany("INSERT INTO members VALUES (?, ?)",
                   [(1, "ana"), (1, "ben"), (2, "cem")])

    def member_or_404(group_id):
        names = [row[0] for row in db.execute(
            "SELECT name FROM members WHERE group_id = ? ORDER BY name",
            (group_id,))]
        if g.user not in names:
            abort(404)
        return names

    @app.before_request
    def load_user():
        g.user = session.get("name")
        if g.user is None:
            abort(401)

    @app.get("/groups/<int:group_id>")
    def group(group_id):
        names = member_or_404(group_id)
        balance = dict.fromkeys(names, 0)
        for payer, cents in db.execute(
            "SELECT payer, cents FROM costs WHERE group_id = ?", (group_id,)):
            balance[payer] += cents
            base, rest = divmod(cents, len(names))
            for i, name in enumerate(names):
                balance[name] -= base + (i < rest)
        return render_template_string(PAGE, balance=balance)

    @app.post("/groups/<int:group_id>/costs")
    def add_cost(group_id):
        member_or_404(group_id)
        cents = parse_cents(request.form.get("amount", ""))
        if not cents:
            return "Enter an amount such as 12.50", 422
        with db:
            db.execute("INSERT INTO costs VALUES (?, ?, ?)",
                       (group_id, g.user, cents))
        return redirect(url_for("group", group_id=group_id))

    return app


def client_for(app, name):
    client = app.test_client()
    with client.session_transaction() as s:
        s["name"] = name
    return client


app = create_app()
ana, cem = client_for(app, "ana"), client_for(app, "cem")
print(ana.post("/groups/1/costs", data={"amount": "25,01"}).status_code)
print(ana.get("/groups/1").text)
print(ana.post("/groups/1/costs", data={"amount": "1.234"}).status_code)
print(cem.get("/groups/1").status_code)
print(app.test_client().get("/groups/1").status_code)
```

Output:
```text
302
ana +12.50, ben -12.50
422
404
401
```

The five lines at the end are the tests in short form: a good case, the page, a wrong amount, a stranger, nobody.

### What to look at

- `parse_cents` reads the text without a float. `25,01` and `25.01` both work, since people write both. Three digits after the point are refused, because `1.234` may mean a thousand in some countries.
- `member_or_404` is called by every view with a group. In the real project it becomes a `url_value_preprocessor` or a decorator of the blueprint, so that nobody can forget it.
- A stranger gets 404 and not 403, and so does not learn that the group exists.
- The payer is `g.user` from the session. If the form could name another payer, the function must check that this person is a member.

### Growing into the real project

1. Create `create_app` in a package, with the blueprints `auth` and `groups`. Move the functions of part 1 into `core.py` and the SQL into `store.py`.
2. Open one connection per request in `g` and close it in a teardown function. Switch on foreign keys with `PRAGMA foreign_keys = ON` for each connection, since SQLite has them off by default.
3. Add templates with a base page, and Flask-WTF for forms and CSRF tokens.
4. Invite members with a signed link that is valid for two days, made with `URLSafeTimedSerializer`. The person must sign in first, and then the link adds them.
5. Edit and delete costs. Only the payer may do so. Write a line into a log table, because money and trust belong together.

### Tests that matter

Beside the examples above, let random input test the core. Two statements must hold for every group: the balances add up to zero, and after the suggested payments everybody is at zero.

```python
import random
from core import balances, settle


def test_every_group_can_be_settled():
    rng = random.Random(7)
    people = ["ana", "ben", "cem", "dia"]
    for _ in range(500):
        costs = [
            (rng.choice(people), rng.randint(1, 9999),
             rng.sample(people, rng.randint(1, 4)))
            for _ in range(rng.randint(0, 8))
        ]
        result = balances(people, costs)
        assert sum(result.values()) == 0
        for giver, taker, cents in settle(result):
            result[giver] += cents
            result[taker] -= cents
        assert set(result.values()) == {0}
```

A test that checks a rule for many inputs is called a **property test**. The fixed seed makes a failure repeatable.

### Release

Put Gunicorn with one worker and several threads behind a proxy with HTTPS. SQLite allows one writer at a time, which is no problem here. Set the journal mode to WAL, so that readers do not wait for the writer. Copy the database file with the backup command of SQLite and not with a plain file copy, and try once to restore it. The secret key comes from the environment. When you need several servers, move to PostgreSQL first.

### Exercise

A member wants to leave the group while their balance is not zero. What should happen, and where do you put this rule?

### Solution

Refuse it with a message such as "Settle 13.33 first", since otherwise the debt would hang in the air. The rule belongs into the function that removes a member, in the same transaction as the check. If a member with balance zero leaves, keep their old costs and only mark the membership as ended. Deleting the row would change the shares of old costs.

### Key points

- Views read, call and redirect. Rules live in the core and in the store.
- One function checks membership, and every view with a group goes through it.
- Parse money from text without floats, and accept point and comma.
- Property tests check rules such as "the sum is zero" for many inputs.

### Questions

Question: How do you make sure that every view checks the membership?
Answer: Put the check into one place that runs for the whole blueprint, such as a before_request function or a preprocessor that loads the group for the user. Then a new view is protected without extra code, and a test calls every route as a stranger.

Question: Why does a stranger get 404 and not 403?
Answer: 403 would confirm that the group exists. With 404, the answer is the same for an unknown id and for a foreign one, so ids cannot be explored.

Question: What is a property test, and why does it fit here?
Answer: It checks a statement for many generated inputs, for example that all balances add up to zero. Rounding errors appear only with certain amounts, and random input finds cases that nobody thinks of.
