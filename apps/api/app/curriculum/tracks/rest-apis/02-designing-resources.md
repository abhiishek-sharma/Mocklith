---
title: Designing resources
level: basic
---

## Resources and their addresses
A good set of addresses explains itself. A developer who has used `/orders/17` will guess `/customers/5` without reading anything. This lesson shows how to find the resources and how to name them.

### Finding the resources

Start with what clients want to do, not with your tables. Write short sentences: "A customer lists their orders", "A clerk adds a line to an order", "A customer cancels". The nouns are candidates for resources. Then check each: does it need an address of its own? Will somebody read, change or link to it?

There are three common kinds.

- A **collection** holds many things: `/orders`.
- An **item** is one thing in it: `/orders/17`.
- A **singleton** exists once in its place: `/orders/17/invoice`, `/me`, `/settings`.

A resource may combine several tables or show only a part of one. `/dashboard` can be a fine resource without any table of that name.

### Naming

- Use **nouns**. The method is the verb.
- Use the **plural** for collections and keep it for items: `/orders/17`, not `/order/17`.
- Use small letters and hyphens: `/gift-cards`. Some systems treat capital letters as different, and underscores disappear under the line of a link.
- No file endings such as `.json`. The format is chosen with `Accept`.
- No slash at the end. Pick one form, and redirect or refuse the other.
- Use the words of the business, the same everywhere. If people say "booking", do not call it "reservation" in one place.

| Instead of | Write |
|---|---|
| `/getOrders` | `GET /orders` |
| `/order/17` | `/orders/17` |
| `/orders/17/getLines` | `GET /orders/17/lines` |
| `/OrderItems?order=17` | `/orders/17/lines` |
| `/orders?action=delete&id=17` | `DELETE /orders/17` |

### Nesting

`/orders/17/lines` says that these lines belong to order 17. This is good when the inner thing cannot live without the outer one. But deep paths are a burden:

```text
/customers/5/orders/17/lines/3/product/reviews/88
```

The client must know every id on the way, and the server must check that all of them belong together. A rule that works well: at most **one level** of nesting. If a thing has an id of its own and is used alone, give it a short address.

```text
GET  /customers/5/orders     the orders of a customer
GET  /orders/17              one order, without the customer in the path
GET  /orders/17/lines        its lines
GET  /reviews/88             one review
```

The first line is only a convenient view. `GET /orders?customer_id=5` would give the same. Offer both only if both are used.

If you nest, check the pair. `GET /orders/17/lines/3` must be 404 when line 3 belongs to order 18, or you have a security hole.

### Path or query?

The path **identifies**, and the query **shapes**. If the value names a certain thing, it belongs in the path. If it filters, sorts or cuts a list, it belongs in the query. A test: without the value, does the address still make sense? `/orders` without `?status=paid` does. `/orders/` without the 17 is another resource.

### Ids

| Kind | Good | Bad |
|---|---|---|
| counter: 17 | short, easy to say | shows how many orders you have, easy to guess |
| random UUID | cannot be guessed, clients can create it | long, random order in indexes |
| time-ordered UUID or similar | sortable, made anywhere | shows the time of creation |
| slug: `pea-soup` | readable | changes when the title changes |
| with a prefix: `ord_8fk2` | tells what it is, finds mix-ups | must be made by your code |

An id must never change and should not carry meaning. If you use the email as the id, a new email breaks every link. In JSON, send ids as text, even if they are numbers inside. Then you can change the kind later, and large numbers stay exact. The next lesson explains why.

Ids that are hard to guess are not a protection. The server must check the rights for each object anyway.

### The user's own things

`GET /me` and `GET /me/orders` are handy for apps, since they need not know their own id. The server takes the user from the token. For support staff, `/customers/5/orders` shows the same data, with other rights.

### Do not copy the database

If the API shows your tables one to one, every change of a table breaks clients, and they must know how your tables fit together. Design the representation for the reader. An order may contain the customer's name and a total, though these live in three tables.

### Exercise

Design the addresses for a gym: members book places in courses. A course, such as yoga, takes place at many times. A member can book a time, cancel, and see their bookings. A trainer sees who comes.

### Solution

```text
GET    /courses                         all courses
GET    /courses/yoga-basics/sessions    the times of a course
GET    /sessions/812                    one time, with free places
POST   /bookings                        {"session_id": "812"}
GET    /me/bookings                     my bookings
DELETE /bookings/55                     cancel
GET    /sessions/812/bookings           who comes, trainers only
```

A booking is a resource of its own. It has a state and a history, and a member links to it. So it gets a short address, and `POST /sessions/812/book` with a verb is not needed.

### Key points

- Resources are nouns that clients care about, not tables.
- Plural names, small letters, hyphens, and the same words everywhere.
- Nest at most one level, and check that the parts belong together.
- The path identifies, and the query filters and shapes.
- Ids never change and carry no meaning.

### Questions

Question: Why do REST paths use nouns such as /orders and not verbs such as /createOrder?
Answer: The path names the thing, and the method says what to do. One address then supports several actions in a way that clients, caches and tools already understand, and developers can guess the next one.

Question: How deep would you nest resources?
Answer: One level, such as /orders/17/lines. Deeper paths force the client to know many ids and the server to check that they belong together. Things that have their own id get a short address of their own.

Question: What are the drawbacks of counting numbers as public ids?
Answer: They show how many objects exist and how quickly the number grows, and they are easy to try one after the other. The second is dangerous only when rights are not checked for each object, but random or prefixed ids avoid both.

Question: When does a value belong in the path and when in the query?
Answer: In the path when it identifies one resource, such as /orders/17. In the query when it filters, sorts or limits a collection, and the address makes sense without it.

## JSON representations
An answer is read by programs that others wrote, in languages that you do not know. Small choices, such as how to write a date, decide whether these programs work. This lesson collects the choices that hold up.

### Shape

```json
{
  "id": "17",
  "status": "paid",
  "created_at": "2026-05-04T09:30:00Z",
  "delivery_date": "2026-05-06",
  "total": {"amount": "24.90", "currency": "EUR"},
  "customer": {"id": "5", "name": "Mina Larsen"},
  "lines": [
    {"product_id": "7", "name": "Salt mill", "quantity": 1}
  ],
  "note": null
}
```

- **Names** are all `snake_case` or all `camelCase`. Both are fine. Mixing is not. Use whole words: `quantity`, not `qty`.
- **Booleans** read as a statement: `is_gift`, `has_invoice`. Before you add one, ask whether it will need a third state soon. `status: "paid"` can grow, and `is_paid: true` cannot.
- **States** are texts, not numbers. `"paid"` explains itself, and `3` does not.
- **Lists** are lists even with one or no element. A field that is sometimes a list and sometimes an object breaks typed languages.

### An object at the top

Return `{"items": [...]}` and not a bare list. When you need a cursor for the next page later, you can add a field to an object, but not to a list.

Some APIs wrap everything in `{"data": ..., "meta": ...}`. For single things this adds nothing. The status code and the headers already hold the rest.

### Dates and times

Use the format **ISO 8601** in its internet form (RFC 3339): `2026-05-04T09:30:00Z`. The `Z` means UTC. A time without an offset is useless, since nobody knows which noon is meant. Send UTC, and let the client show local time.

Some things are **dates**, not moments: a birthday, a delivery day. Write `"2026-05-06"`. If you send a birthday as midnight UTC, it becomes the day before in America.

For an event in the future, such as "every Monday at 9 in Oslo", a UTC time is not enough, because the clock changes in summer. Send the local time and the name of the zone, `"Europe/Oslo"`.

### Money and large numbers

JSON has only one kind of number, and most languages read it as a floating point number. That is not exact.

```python
import json

print(json.loads("0.1") + json.loads("0.2"))
as_javascript = float(json.loads("9007199254740993"))
print(int(as_javascript))
print(json.dumps({"amount": "24.90", "currency": "EUR"}))
print(json.dumps({"amount_cents": 2490, "currency": "EUR"}))
```

Output:
```text
0.30000000000000004
9007199254740992
{"amount": "24.90", "currency": "EUR"}
{"amount_cents": 2490, "currency": "EUR"}
```

The first line shows why cents go missing. The second shows that JavaScript, whose numbers are all of this kind, cannot hold every whole number above 9 007 199 254 740 991. The last digit of an id would change, and the client would ask for another order. So:

- Send **money** as text, `"24.90"`, or as a whole number of the smallest unit. Name the unit in the field, and always send the currency. Some currencies have no cents, and a few have three digits.
- Send **ids** as text.

Put units into names: `duration_seconds`, `weight_grams`. A field `timeout: 30` leads to a mistake sooner or later.

### null, missing and empty

These are three different things. `"note": null` says "there is no note". A missing `note` says "this answer does not tell". `"note": ""` says "the note is an empty text". Choose a rule and write it down. A good one: always send every documented field, with `null` when there is no value. Then clients need no special case, and they see from an example which fields exist.

In requests, the difference decides what a partial update does, as the next lesson shows.

### Related things: id, link or whole object

An order belongs to a customer. You can send only `"customer_id": "5"`, which is small, but the client needs a second request for the name. You can put in the whole customer, which is large and may show more than intended. The middle way is a **summary**, the id with the two or three fields that nearly every client needs. For more, offer a choice, such as `?include=customer`.

Watch the direction. If the order contains the customer, and the customer contains all orders, you have a circle.

### Tell clients to be tolerant

Write in your documentation: "We may add new fields and new values. Ignore what you do not know." Without this sentence, some client fails when you add a field, and you can never change anything.

### Do not leak

Build each answer from a list of allowed fields. If you turn a database object into JSON as a whole, one day the password hash or an internal note is in it. Nobody notices, because clients ignore unknown fields.

### Exercise

Find at least five problems:

```json
{"OrderID": 17, "date": "05/04/2026", "total": 24.9,
 "paid": 1, "lines": {"sku": "A7", "qty": 1}, "custName": "Mina"}
```

### Solution

1. Three styles of names. 2. The id is a number. 3. The date can be the fourth of May or the fifth of April, and it has no time or zone. 4. The total is a floating point number without a currency. 5. `paid` is 1 and not `true`, and a `status` would be better. 6. `lines` is an object here and surely a list when there are two. 7. `qty` and `custName` are shortened, and the customer has no id.

### Key points

- One style for names, whole words, units in the name.
- Times in ISO 8601 with an offset, and plain dates for things that are only dates.
- Money and ids as text, or money in the smallest unit, always with a currency.
- Decide what null and a missing field mean, and write it down.
- Build answers from a list of allowed fields.

### Questions

Question: Why should an API not send money as a JSON number with decimals?
Answer: Most languages read it as a binary floating point number, which cannot hold values such as 0.1 exactly, so sums are off by small amounts. Send text such as "24.90" or a whole number of cents, together with the currency.

Question: Why return an object with a list inside and not the list itself?
Answer: An object can grow. You can add a cursor, a total or a warning later without breaking clients. A bare list has no place for that.

Question: What is the difference between a field that is null and a field that is missing?
Answer: null says that there is no value. Missing says that nothing is told about it. In answers, sending every field with null is easier for clients. In partial updates, null clears a value, and missing leaves it alone.

Question: How do you represent a birthday, and why not as a timestamp?
Answer: As a plain date such as "1990-05-06". It is not a moment. As midnight in UTC it becomes the previous day in time zones to the west.

## Creating, replacing and changing
Writing looks simple until you ask what happens to fields that the client did not send, to fields that it must not send, and to requests that arrive twice.

### Creating

```http
POST /v1/orders HTTP/1.1
Content-Type: application/json

{"product_id": "7", "quantity": 2}

HTTP/1.1 201 Created
Location: /v1/orders/18
Content-Type: application/json

{"id": "18", "product_id": "7", "quantity": 2, "status": "new",
 "created_at": "2026-05-04T09:30:00Z"}
```

Answer 201 with the address in `Location`, and send the new resource in the body. The server has filled in values, such as the id, the status and the time, and the client needs them.

The input is **smaller** than the output. `id`, `status` and `created_at` are set by the server. If a client sends them, refuse the request or ignore them, but never store them. Make two descriptions, one for the input and one for the output.

### Replacing with PUT

PUT sends the complete new state. If a field is left out, it is meant to be empty or to get its default. So a client must first read, then change its copy, and send everything back. The trap: an old client does not know a field that was added last month. It leaves it out, and the server deletes the value. This is why many teams prefer PATCH for changes, and use PUT only for small resources whose whole state is known, such as a setting.

### Changing with PATCH

PATCH sends a description of the change. There are two standard formats.

**JSON Merge Patch** (`application/merge-patch+json`) looks like the resource itself. A field with a value is set. A field with `null` is removed. A missing field stays as it is.

```python
def merge(target, patch):
    if not isinstance(patch, dict):
        return patch
    result = dict(target) if isinstance(target, dict) else {}
    for name, value in patch.items():
        if value is None:
            result.pop(name, None)
        else:
            result[name] = merge(result.get(name), value)
    return result


contact = {
    "name": "Mina",
    "phone": "555-0100",
    "address": {"city": "Oslo", "street": "Havnegata 3"},
    "tags": ["vip", "press"],
}
patch = {"phone": None, "address": {"street": "Torget 1"}, "tags": ["vip"]}
print(merge(contact, patch))
```

Output:
```text
{'name': 'Mina', 'address': {'city': 'Oslo', 'street': 'Torget 1'}, 'tags': ['vip']}
```

Nested objects are merged, and lists are replaced as a whole. That shows the limits: you cannot say "add one tag", and you cannot store a real `null`.

**JSON Patch** (`application/json-patch+json`) is a list of steps:

```json
[
  {"op": "test", "path": "/status", "value": "new"},
  {"op": "replace", "path": "/address/street", "value": "Torget 1"},
  {"op": "add", "path": "/tags/-", "value": "press"},
  {"op": "remove", "path": "/phone"}
]
```

It can do more, even check a value first with `test`, and all steps succeed or fail together. It is harder to write and to check. Use it when clients edit large documents. For normal APIs, merge patch, often simply sent as `application/json`, is enough.

### Missing or null

In many languages, a missing field and `null` become the same empty value after reading. Then your PATCH either deletes data that nobody mentioned, or can never clear a field. Look at the raw keys, or use a library that remembers which fields were sent.

### Only the allowed fields

```python
ALLOWED = {"name", "phone"}


def change_profile(user, body):
    unknown = sorted(set(body) - ALLOWED)
    if unknown:
        return 422, {"error": f"not allowed: {', '.join(unknown)}"}
    user.update(body)
    return 200, user


user = {"name": "Mina", "phone": None, "role": "member"}
print(change_profile(user, {"phone": "555-0100"}))
print(change_profile(user, {"name": "Mina L", "role": "admin"}))
```

Output:
```text
(200, {'name': 'Mina', 'phone': '555-0100', 'role': 'member'})
(422, {'error': 'not allowed: role'})
```

If the server copies every field into the database, a client can send `"role": "admin"`. This is **mass assignment**, one of the classic holes in APIs. Always work with a list of allowed fields, and make it depend on who is asking.

Refuse unknown fields, or ignore them? Refusing finds spelling mistakes at once. Ignoring lets a new client talk to an old server. Many public APIs refuse in requests and ask clients to ignore in answers.

### Deleting

Answer 204 without a body. Think about what "deleted" means. Often the row must stay for the accounts, and only a mark is set. This is a **soft delete**. For the client it is gone: the address gives 404 or 410, and lists leave it out.

What if others point to it? Either refuse with 409 and say what is in the way, or remove the parts too, if they cannot live alone. Never leave references that lead nowhere.

### Checking input

Check in this order, from cheap to expensive: Is the body too large? Is it valid JSON of the right type? Do the fields have the right types and limits? Does it fit the present state? Report **all** mistakes in the fields at once, so the client needs one round and not five.

### Exercise

A client sends `PUT /v1/products/7` with `{"name": "Salt mill", "price": "12.00"}`. The stored product also has `description` and `is_active`. Afterwards the description is gone, and the client's team is angry. Who is right, and what do you propose?

### Solution

By the rules of PUT, the server is right: the body is the whole new state, and the description was not in it. But the design invites this mistake, above all when `description` was added after the client was written. Offer PATCH, and recommend it for changes. If PUT must stay, refuse a request in which a known field is missing, with 422 and the names of the fields. Then nothing disappears silently.

### Key points

- POST answers 201 with `Location` and the full resource.
- PUT replaces everything, and PATCH changes what is named.
- In a merge patch, missing means unchanged, and null means remove.
- Accept only a list of fields that this caller may set.

### Questions

Question: What is the difference between PUT and PATCH?
Answer: PUT sends the complete new state, so left out fields are cleared, and it is idempotent. PATCH sends only the change. Whether PATCH is idempotent depends on its content.

Question: In a merge patch, why must the server tell a missing field from a null?
Answer: Missing means leave it as it is, and null means remove the value. If the code treats both alike, it either deletes data that the client never mentioned or cannot clear a field at all.

Question: What is mass assignment?
Answer: The server stores every field that the client sends. Then a client can set fields such as role or price that it should not control. A list of allowed fields per operation and role prevents it.

Question: Should a POST answer contain the created object or only its id?
Answer: The object, together with 201 and Location. The server has set values such as the id, the state and the time. Without them, nearly every client would need a second request at once.

## Errors that help the caller
An error message is read twice: by a program, which must decide what to do, and by a developer, who must find the mistake at eleven in the evening. Give both what they need, in the same form everywhere.

### One form for all errors

There is a standard, **Problem Details** (RFC 9457), with the type `application/problem+json`:

```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json

{
  "type": "https://api.example.com/problems/invalid-input",
  "title": "The input is not valid",
  "status": 422,
  "detail": "2 fields need a correction.",
  "instance": "/v1/orders",
  "code": "invalid_input",
  "request_id": "5f0c21",
  "errors": [
    {"field": "quantity", "code": "too_small", "message": "must be at least 1"},
    {"field": "product_id", "code": "required", "message": "is missing"}
  ]
}
```

- `type` is an address that names the kind of problem and may lead to an explanation.
- `title` is a short text for this kind, always the same.
- `status` repeats the status code.
- `detail` explains this one case.
- `instance` names the place where it happened.

You may add fields of your own, here `code`, `request_id` and `errors`. You need not use this standard, but use **one** form. Do not let the framework answer a missing page in one way and your code in another.

### Codes for programs, text for people

A client must never look for words in a message. Texts change, get translated and corrected. Give a fixed `code`, such as `card_declined`, and treat it as part of the contract. The status alone is too rough. A payment can fail with 402 or 422 for ten reasons, and the app should say "Your card has expired" for one and "Try again later" for another.

Write messages that say what to do. "Invalid value" helps nobody. "quantity must be between 1 and 99" does.

### Building it in one place

```python
class ApiError(Exception):
    status = 500
    code = "internal_error"
    title = "Something went wrong"

    def __init__(self, detail="", **extra):
        self.detail = detail
        self.extra = extra


class NotFound(ApiError):
    status, code, title = 404, "not_found", "There is no such thing"


class OutOfStock(ApiError):
    status, code, title = 409, "out_of_stock", "Not enough in stock"


def respond(handler, request_id):
    try:
        return 200, handler()
    except ApiError as error:
        body = {"title": error.title, "code": error.code, "detail": error.detail}
        return error.status, body | error.extra | {"request_id": request_id}
    except Exception as error:
        print("LOG", request_id, repr(error))
        return 500, {"code": "internal_error", "request_id": request_id}


def order():
    raise OutOfStock("Only 1 left of product 7.", available=1)


for handler, request_id in [(order, "r-1"), (lambda: 1 / 0, "r-2")]:
    status, body = respond(handler, request_id)
    print(status)
    for name, value in body.items():
        print("  ", name, "=", value)
```

Output:
```text
409
   title = Not enough in stock
   code = out_of_stock
   detail = Only 1 left of product 7.
   available = 1
   request_id = r-1
LOG r-2 ZeroDivisionError('division by zero')
500
   code = internal_error
   request_id = r-2
```

Business code raises errors with a meaning. One place turns them into responses. For an unknown error, the details go into the log, and the client gets only the request id. With that id, the support finds the line in the log in seconds.

### What must not be in an error

- **Inner details**: a traceback, SQL, file paths, versions, host names. They help attackers.
- **Secrets from the request**: passwords, tokens, card numbers. Do not repeat the rejected value of a sensitive field.
- **The existence of private things**: "This order belongs to another customer" tells too much. Say "not found".
- **Whether an email is registered**, in a login or a password reset. Give the same answer in both cases, and take the same time.

### Errors in one or many fields

For a form with ten fields, report all problems together. Name the field in a way that works for nested data: `lines[2].quantity`, or a JSON Pointer such as `/lines/2/quantity`. Then a front end can put the message next to the right input.

Some checks are only possible after others. If the product id has the wrong type, you cannot check the stock. Report what you know.

### Tell when to try again

For 429 and 503, send `Retry-After` with a number of seconds. For errors that will never go away by repeating, the 4xx status says so. If your clients are simple, add a field such as `"retryable": false`. It removes a guess.

### Languages

If people see your messages, there are two ways. The client translates by `code`, which keeps the texts in the app. Or the server translates by `Accept-Language`. The first is more common. In that case, `message` is for developers and stays in English.

### Document them

List for each endpoint which errors can occur, with an example. Developers write the good path first. The list of errors is what they need for the rest, and what most documentation lacks.

### Exercise

`POST /v1/transfers` moves money between two accounts of the caller. Write down the status and the code for: the amount is negative, the source account belongs to someone else, the balance is too low, the bank's system is down, and the same transfer was already sent.

### Solution

| Case | Status | Code |
|---|---|---|
| negative amount | 422 | `invalid_input`, with the field `amount` |
| foreign account | 404 | `account_not_found` |
| balance too low | 409 or 422 | `insufficient_funds` |
| bank is down | 503 with `Retry-After` | `bank_unavailable` |
| already sent | 200 or 201 with the first result | no error, if the idempotency key is the same |

For the foreign account, the answer is the same as for one that does not exist. For the low balance, the exact status matters less than the clear code. The last case belongs to safe repetition, which has a lesson of its own.

### Key points

- One error form for the whole API, with a fixed code, a clear message and a request id.
- Programs decide by status and code, never by the text.
- Report all wrong fields at once and name them exactly.
- Never show tracebacks, SQL, secrets or the existence of private things.

### Questions

Question: What belongs in a good error response?
Answer: The right status, a fixed code for programs, a message that says what to do, the fields concerned, and a request id for support. The form is the same for all endpoints, for example Problem Details.

Question: Why should clients not check the text of an error message?
Answer: Texts are for people and change when somebody corrects or translates them. A client that searches for words then breaks. A code is part of the contract and stays the same.

Question: What do you return to the client for an unexpected exception?
Answer: 500 with a general message and a request id. The traceback and the details go to the log, where the id finds them. Showing them outside would help attackers and confuse users.

Question: Why is "This email is not registered" a bad login error?
Answer: It lets anyone find out who has an account by trying addresses. Answer the same for an unknown email and a wrong password, and take care that both take the same time.
