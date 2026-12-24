---
title: Project, an API for a tool library
level: advanced
---

## Tool library part one: the design
In a tool library, members borrow a drill or a ladder for some days. You design and build its API. The subject is simple on purpose. You can spend your attention on the design, and use nearly everything from the earlier chapters.

### What people want to do

1. Anyone browses the tools.
2. A member borrows a tool for 1 to 14 days, if nobody else has it.
3. A member sees their own loans and returns a tool.
4. Staff add tools and correct the description.
5. The display at the entrance wants to know at once when a tool comes back.

### The resources

Two nouns are enough: **tools** and **loans**. "Borrowing" sounds like an action on a tool, but a loan has a member, a number of days, a state and a history. So it is a thing.

| Request | Meaning | Answers |
|---|---|---|
| `GET /v1/tools` | browse, with pages | 200 |
| `GET /v1/tools/{id}` | one tool, with an ETag | 200, 304, 404 |
| `POST /v1/tools` | add, staff only | 201, 403, 422 |
| `PATCH /v1/tools/{id}` | correct, needs `If-Match` | 200, 404, 412, 422, 428 |
| `POST /v1/loans` | borrow, needs a key | 201, 409, 422 |
| `GET /v1/loans` | my own loans | 200 |
| `POST /v1/loans/{id}/return` | bring it back | 200, 404 |

Look at the decisions, since an interviewer will ask for them.

**Why not `PATCH /v1/loans/5` with `{"state": "returned"}`?** It would work. But the return triggers other things, such as the message for the display, and only this one step is allowed. A named action makes both clear. It is idempotent here: returning twice changes nothing the second time.

**Why `loans` and not `/v1/members/7/loans`?** The member comes from the token. A path with a member id would only invite people to try other numbers.

**Why is the loan not part of the tool?** `GET /v1/tools` is public and can be cached. If it said who has the drill, it would leak private data and change all the time. A field `available` can be added, with a short cache time.

### The representations

```json
{"id": "1", "name": "Drill", "note": "with two batteries"}
```

```json
{"id": "9", "tool_id": "1", "days": 7, "state": "open"}
```

Ids are texts. States are `open` and `returned`, and the documentation says that more may come. Lists are objects with `items` and `next`. Errors have the type `application/problem+json`, with `status`, `code` and `detail`, and `errors` for single fields.

### Borrowing in detail

```http
POST /v1/loans HTTP/1.1
Authorization: Bearer t-mina
Idempotency-Key: 5d1f7c52-0a7e
Content-Type: application/json

{"tool_id": 1, "days": 7}
```

The key is required, because members use the app in a cellar with a bad connection. What can go wrong gets its answer now, not while programming:

| Case | Status | Code |
|---|---|---|
| no or a wrong token | 401 | `unauthenticated` |
| 30 days, unknown field, no key | 422 | `invalid_input` |
| no such tool | 422 | `unknown_tool` |
| somebody has it | 409 | `already_lent` |
| same key, same content | 201 | the first loan again |
| same key, other content | 422 | `key_reused` |

An unknown tool gives 422 here and not 404. The address `/v1/loans` exists. The mistake is a value in the body.

### The tables

```sql
CREATE TABLE tools (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    note TEXT,
    version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE loans (
    id INTEGER PRIMARY KEY,
    tool_id INTEGER NOT NULL REFERENCES tools (id),
    member TEXT NOT NULL,
    days INTEGER NOT NULL,
    state TEXT NOT NULL
);
CREATE UNIQUE INDEX one_open_loan ON loans (tool_id) WHERE state = 'open';
CREATE TABLE keys (
    member TEXT,
    key TEXT,
    request TEXT,
    answer TEXT,
    PRIMARY KEY (member, key)
);
```

The most valuable line is the **partial unique index**. It allows any number of returned loans for a tool, but only one that is open. Two members who press "borrow" in the same moment both reach the INSERT, and the database refuses one. No lock and no check in the code is needed. `version` becomes the ETag. The keys belong to a member, so nobody can read the answer of someone else by using the same key.

### Exercise

The library wants reservations: "I would like the drill next, when it is back." Design the requests and the rule for who gets it. What happens to `POST /v1/loans` for others while a reservation waits?

### Solution

A reservation is a resource: `POST /v1/reservations` with `{"tool_id": 1}`, `GET /v1/reservations` for one's own, and `DELETE /v1/reservations/4`. It has a state: `waiting`, `ready`, `used` or `expired`. When a tool comes back, the oldest waiting one becomes `ready` for two days, and the member gets a message. During this time, `POST /v1/loans` by others gives 409 with the new code `reserved`. A unique index on tool and member for waiting reservations stops double ones. Since clients were told to expect new codes, this change breaks nobody.

### Key points

- Start from what people want to do. Things with a state and a history become resources.
- Decide all error cases in a table before you write code.
- Let the member come from the token, not from the path or the body.
- A partial unique index enforces "only one open loan" without any lock in the code.

### Questions

Question: Why is a loan a resource and not an action on the tool?
Answer: It has its own data, such as the member, the days and the state, it can be listed and looked up later, and one tool has many over time. An action such as POST /tools/1/borrow would leave no address for all that.

Question: How does the design prevent two members from borrowing the same tool at once?
Answer: A unique index on the tool for open loans. Both requests try to insert, and the database accepts one. The other gets an error that the API turns into 409. Checking first in the code would leave a gap between check and insert.

Question: Why does an unknown tool_id in the body give 422 and not 404?
Answer: 404 speaks about the address of the request, and /v1/loans exists. The problem is a value in the body. The code unknown_tool makes it clear for the client.

## Tool library part two: building and proving it
Now the design becomes a program. The example uses Python with FastAPI and SQLite, because it is short. The same steps apply in any language. Look at where each rule of the design ends up.

### One form for errors

```python
class Problem(Exception):
    def __init__(self, status, code, detail, **extra):
        self.status = status
        self.body = {"status": status, "code": code, "detail": detail, **extra}


def answer_problem(status, body):
    return JSONResponse(body, status, media_type="application/problem+json")


@app.exception_handler(Problem)
async def on_problem(request: Request, error: Problem):
    return answer_problem(error.status, error.body)


@app.exception_handler(RequestValidationError)
async def on_bad_input(request: Request, error: RequestValidationError):
    fields = [
        {"field": ".".join(map(str, e["loc"][1:])), "message": e["msg"]}
        for e in error.errors()
    ]
    body = {"status": 422, "code": "invalid_input", "errors": fields}
    return answer_problem(422, body)
```

Without the second handler, the framework's own checks would answer in another form.

### Borrowing

```python
class NewLoan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tool_id: int
    days: Annotated[int, Field(ge=1, le=14)] = 7


def create_loan(db, member, data):
    query = "SELECT 1 FROM tools WHERE id = ?"
    if not db.execute(query, [data.tool_id]).fetchone():
        raise Problem(422, "unknown_tool", "There is no such tool.")
    try:
        row = db.execute(
            "INSERT INTO loans (tool_id, member, days, state)"
            " VALUES (?, ?, ?, 'open')",
            [data.tool_id, member, data.days],
        )
    except sqlite3.IntegrityError:
        raise Problem(409, "already_lent", "Somebody has this tool.") from None
    return {
        "id": str(row.lastrowid),
        "tool_id": str(data.tool_id),
        "days": data.days,
        "state": "open",
    }
```

`extra="forbid"` refuses unknown fields. There is no check "is the tool free?". The code simply tries, and the index decides.

### The idempotency key

```python
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=8, max_length=80)]


@app.post("/v1/loans", status_code=201)
def post_loan(
    data: NewLoan, db: Db, member: Member, response: Response, key: Key
):
    request = data.model_dump_json()
    with db:
        db.execute("BEGIN IMMEDIATE")
        query = "SELECT request, answer FROM keys WHERE member = ? AND key = ?"
        seen = db.execute(query, [member, key]).fetchone()
        if seen and seen[0] != request:
            raise Problem(422, "key_reused", "The key belongs to another request.")
        if seen:
            loan = json.loads(seen[1])
        else:
            loan = create_loan(db, member, data)
            values = [member, key, request, json.dumps(loan)]
            db.execute("INSERT INTO keys VALUES (?, ?, ?, ?)", values)
    response.headers["Location"] = f"/v1/loans/{loan['id']}"
    return loan
```

The connection was opened with `isolation_level=None`, so the code begins the transaction itself. `with db` commits at the end and rolls back when a `Problem` is raised. The loan and the key are saved together or not at all. A 409 is not stored, so the member can try again later with the same key when the tool is back. `BEGIN IMMEDIATE` takes the write lock at once, so two equal requests run one after the other, and the second finds the key.

### Changing a tool

```python
class ToolChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, Field(min_length=1)] = ""
    note: str | None = None


@app.patch("/v1/tools/{tool_id}")
def change_tool(
    tool_id: int,
    change: ToolChange,
    db: Db,
    staff: Staff,
    response: Response,
    if_match: Annotated[str | None, Header()] = None,
):
    if if_match is None:
        raise Problem(428, "version_needed", "Send If-Match with the ETag.")
    tool = get_tool(tool_id, db, response) | change.model_dump(exclude_unset=True)
    changed = db.execute(
        "UPDATE tools SET name = ?, note = ?, version = version + 1"
        " WHERE id = ? AND '\"v' || version || '\"' = ?",
        [tool["name"], tool["note"], tool_id, if_match],
    ).rowcount
    if not changed:
        raise Problem(412, "outdated", "The tool has changed. Load it again.")
    return get_tool(tool_id, db, response)
```

`exclude_unset=True` leaves out the fields that were not sent. The empty default of `name` is therefore never stored, and a `null` for the name is refused, while `"note": null` clears the note. The check of the version is in the UPDATE. `get_tool` answers 404 for an unknown tool and sets the header `ETag`.

### Pages

```python
@app.get("/v1/tools")
def list_tools(db: Db, limit: Limit = 20, after: After = 0):
    query = "SELECT id, name, note FROM tools WHERE id > ? ORDER BY id LIMIT ?"
    rows = db.execute(query, [after, limit + 1]).fetchall()
    items = [tool_json(row) for row in rows[:limit]]
    following = None
    if len(rows) > limit:
        following = f"/v1/tools?limit={limit}&after={items[-1]['id']}"
    return {"items": items, "next": following}
```

It reads one row more than needed. If that row exists, there is a next page.

### Prove it

The rule "one open loan" does not depend on the framework, so test it alone:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE loans (id INTEGER PRIMARY KEY, tool_id INT, member TEXT, state TEXT);
CREATE UNIQUE INDEX one_open_loan ON loans (tool_id) WHERE state = 'open';
""")


def borrow(tool_id, member):
    try:
        db.execute(
            "INSERT INTO loans (tool_id, member, state) VALUES (?, ?, 'open')",
            [tool_id, member],
        )
        return 201
    except sqlite3.IntegrityError:
        return 409


print(borrow(1, "mina"), borrow(1, "omar"), borrow(2, "omar"))
db.execute("UPDATE loans SET state = 'returned' WHERE tool_id = 1")
print(borrow(1, "omar"))
print(db.execute("SELECT count(*) FROM loans WHERE tool_id = 1").fetchone()[0])
```

Output:
```text
201 409 201
201
2
```

Then write one test per line of the table of errors, through HTTP: same key twice gives the same loan and one row, same key with other content gives 422, a foreign loan cannot be returned (404), an old ETag gives 412. Each line of the design is now a test.

### Before it goes live

- The display at the entrance gets a webhook `tool.returned`. Write it into an outbox in the same transaction as the return.
- `Cache-Control: public, max-age=60` for the tools, and `private, no-store` for loans.
- A rate limit per member, and a lower one for `POST /v1/loans`.
- The OpenAPI file in the repository, and a comparison in the build.
- A job that deletes keys older than a few days.

### Exercise

A member returns a tool, the connection breaks, and the app sends the return again. In between, another member has borrowed the tool. What does the second return do?

### Solution

Nothing harmful. The request is `POST /v1/loans/9/return`, and loan 9 belongs to the first member. It is already `returned`, and it is set to `returned` again. The new loan has another number and stays open. Had the address been `POST /v1/tools/1/return`, the repetition would have ended the loan of the other member. This is a good reason to name the exact thing in an address, and not "the current one".

### Key points

- Translate the framework's own errors into your form too.
- Save the effect and its idempotency key in one transaction, and do not store failures.
- Check versions and uniqueness inside the SQL statement, not before it.
- Each line of the error table becomes a test.

### Questions

Question: Why is the 409 for a lent tool not stored under the idempotency key?
Answer: The state can change. If the tool comes back, the same request may succeed. Only finished effects need protection against repetition. The transaction with the failed try is rolled back, so nothing remains.

Question: How does the PATCH tell "clear the note" from "leave the note alone"?
Answer: It uses only the fields that the client really sent. A missing note is not in the change, so it stays. A note with null is in the change and clears the value.

Question: What did the project gain from naming the loan, and not the tool, in the return request?
Answer: The request means one exact loan. If it is repeated after someone else has borrowed the tool, it only touches the old loan. An address for "the current loan of the tool" would hit the wrong one.
