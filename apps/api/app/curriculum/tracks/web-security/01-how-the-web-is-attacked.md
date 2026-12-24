---
title: How web applications are attacked
level: basic
---

## What you protect, and from whom
A web application is open to the whole world, all day. Most visitors want to use it. A few want something else: other people's data, money, or a machine to misuse. Security means that the application does what it should, **also** when somebody uses it in a way that you did not plan.

This course teaches how attacks work, because you can only prevent what you understand. All examples are small, run on your own machine, and come with the repair. Testing a system without the written permission of its owner is illegal in most countries, even if you mean well.

### Three goals

| Goal | Question | Example of a failure |
|---|---|---|
| **Confidentiality** | Who can read it? | a customer sees another one's invoice |
| **Integrity** | Who can change it? | somebody lowers the price of an order |
| **Availability** | Does it work when needed? | a flood of requests stops the shop |

People call them the CIA triad. For each feature, ask what would hurt most. For a hospital, a wrong value in a patient record may be worse than a leak. For a news site, being offline is worst.

### Threat, weakness, risk

- An **asset** is what has value: customer data, money, a good name, computing power.
- A **vulnerability** is a weakness, such as a missing check.
- A **threat** is somebody or something that could use it.
- **Risk** combines how likely it is and how bad it would be.

You never remove every risk. You repair the large ones first and accept small ones knowingly.

### Who attacks

Most attacks are not aimed at you. Programs scan the whole internet for known weaknesses, and they find a new server within minutes. "We are too small to be interesting" is therefore wrong. Besides these, there are people after money, competitors, curious persons, and also insiders: an employee with too many rights, or one whose laptop was stolen.

### Trust boundaries

Data crosses a **trust boundary** when it comes from a place that you control less than the place where it arrives. The most important one lies between the browser and the server:

```text
 browser  ---->  | server | ---->  | database |
 (the user       |        |        | other services |
  controls it)   ^        ^
              boundary  boundary
```

Everything in the browser belongs to the user. They can read the page's source, change scripts, skip your form and send any request by hand. So this rule stands above all others:

> Never trust anything that comes from the client. Checks in the browser are for comfort. Checks on the server are for security.

Things that a client controls include the address and its parameters, form fields (hidden ones too), cookies, all headers such as `User-Agent` and `Referer`, uploaded files and their names, and the order and speed of requests.

```python
def checkout_wrong(form):
    return int(form["quantity"]) * int(form["price"])


PRICES = {"lamp": 4000}


def checkout(form):
    quantity = int(form["quantity"])
    if not 1 <= quantity <= 100:
        raise ValueError("quantity out of range")
    return quantity * PRICES[form["product"]]


changed = {"product": "lamp", "quantity": "2", "price": "1"}
print(checkout_wrong(changed), checkout(changed))
try:
    checkout({"product": "lamp", "quantity": "-2"})
except ValueError as error:
    print(error)
```

Output:
```text
2 8000
quantity out of range
```

The first version takes the price from a hidden form field, and the visitor has changed it. The second takes only the choice from the client and looks up the price itself. The check of the range stops a negative quantity, which would lead to a payment in the wrong direction.

### Principles that you will use everywhere

- **Least privilege.** Every user, program and key gets only the rights that it needs. Then a break-in at one place does less damage.
- **Defense in depth.** Several layers, so that one mistake is not a catastrophe. For example: safe queries, plus a database user without the right to delete tables.
- **Deny by default.** What is not explicitly allowed is refused. A forgotten rule then blocks someone, who complains. The other way round, it opens a door, and nobody complains.
- **Fail safely.** If a check cannot be made, the answer is no.
- **Keep it simple.** Fewer features, open ports and dependencies mean fewer weak points.
- **No security by secrecy.** Assume that the attacker knows your code. Only keys and passwords are secret.

### The most common problems

The OWASP foundation publishes a list of the most important risks for web applications, the **OWASP Top 10**, renewed every few years. The groups in it, in simple words: broken access control, wrong configuration, weak points in dependencies and the build, weak cryptography, injection, insecure design, broken login, missing integrity checks, missing logs and alerts, and wrong handling of errors. This course covers all of them. The list is a good start for a conversation, not a complete checklist.

### Exercise

A shop's page shows the "delete product" button only to admins. The request behind it is `POST /products/17/delete`. The server checks only that the user is logged in. Which principle is broken, which goal is hurt, and what is the repair?

### Solution

Hiding a button is a check in the browser. Any logged-in customer can send the request by hand, and the server accepts it. "Never trust the client" and "deny by default" are broken. Integrity and availability of the products are hurt. The server must check for every such request that this user has the admin right, and refuse if not. The hidden button may stay, for comfort.

### Key points

- Security protects confidentiality, integrity and availability, also against unplanned use.
- Everything that comes from the client can be changed, so the server must check it.
- Give least privilege, deny by default, and build several layers.
- Most attacks are automatic scans, so small sites are targets too.

### Questions

Question: Why is validation in the browser not a security measure?
Answer: The user controls the browser. They can switch off scripts, change the page or send the request with another program. Validation in the browser gives quick feedback, but the server must repeat every check that matters.

Question: What do confidentiality, integrity and availability mean?
Answer: Confidentiality means that only the right people can read data. Integrity means that only the right people can change it, so it stays correct. Availability means that the system works when it is needed. Most security measures serve one or more of these goals.

Question: What is defense in depth? Give an example.
Answer: Several independent layers protect the same thing, so that one failure is not enough. Against SQL injection, for example, I use parameters in all queries, and in addition the database user of the application has no rights that it does not need, and alerts report strange queries.

Question: What is a trust boundary?
Answer: It is a line where data passes from a less trusted place to a more trusted one, such as from the browser to the server or from a partner's API to ours. At each boundary, data must be authenticated, checked and handled as possibly hostile.

## HTTP, cookies and the same-origin policy
Most attacks use normal features of the web in an unexpected way. So you must know precisely what a browser sends, and what it allows a page to do.

### A request is only text

```http
POST /profile HTTP/1.1
Host: app.example.com
Cookie: session=EXAMPLE
Content-Type: application/x-www-form-urlencoded
Origin: https://app.example.com

name=Mina&city=Pune
```

Anybody can write such a text with a tool like `curl`. The server sees no difference between a click in your page and a request made by hand. HTTP also has no memory: each request stands alone. To recognize a user again, the server gives the browser a **cookie**.

### Cookies and their settings

The server sets a cookie in a response:

```http
Set-Cookie: __Host-session=EXAMPLE; Path=/; Secure; HttpOnly; SameSite=Lax
```

From then on, the browser adds it to **every** request to this site by itself. This is comfortable and dangerous at once, because it also happens for some requests that another site has started.

| Attribute | Effect | Protects against |
|---|---|---|
| `Secure` | sent only over HTTPS | reading on the network |
| `HttpOnly` | scripts cannot read it | theft by injected scripts |
| `SameSite=Strict` | never sent with requests from other sites | forged requests |
| `SameSite=Lax` | sent only when the user follows a link to you | most forged requests |
| `SameSite=None` | also sent with foreign requests, needs `Secure` | nothing, for embedding |
| `Domain=example.com` | also for all subdomains | nothing, it widens |
| `Max-Age=3600` | ends after an hour | long misuse |
| `__Host-` at the start of the name | the browser insists on `Secure`, `Path=/` and no `Domain` | cookies set by a subdomain |

### Origin

An **origin** is the combination of scheme, host and port. All three must be equal.

```python
from urllib.parse import urlsplit

DEFAULT = {"http": 80, "https": 443}


def origin(url):
    parts = urlsplit(url)
    return parts.scheme, parts.hostname, parts.port or DEFAULT[parts.scheme]


page = "https://app.example.com/start"
for other in [
    "https://app.example.com:443/orders",
    "http://app.example.com/start",
    "https://api.example.com/orders",
    "https://app.example.com:8443/",
]:
    print(origin(page) == origin(other), other)
```

Output:
```text
True https://app.example.com:443/orders
False http://app.example.com/start
False https://api.example.com/orders
False https://app.example.com:8443/
```

### The same-origin policy

You have your bank open in one tab and an unknown page in another. Without a rule, a script in the unknown page could load your bank's page, with your cookies, and read your balance. The **same-origin policy** prevents this. A script may not **read** data from another origin.

Learn exactly what it allows, because many weaknesses live in the gap:

| Action toward another origin | Allowed? |
|---|---|
| follow a link, submit a form | yes, the request is sent |
| embed images, scripts, styles, frames | yes, usually |
| read the answer of `fetch` in a script | no, unless the server allows it |
| read the content of a foreign frame | no |
| read cookies or `localStorage` of another origin | no |

So the policy blocks **reading**, not **sending**. A page can make your browser send a form to your bank. It cannot see the answer, but the action may still happen. This gap is called cross-site request forgery and has its own lesson. An embedded foreign `<script>` runs with all rights of **your** page, which is why you must trust every script that you include.

### Site and origin

The word **site** is wider than origin. `https://app.example.com` and `https://api.example.com` are different origins but the same site, because the registered domain `example.com` and the scheme are the same. `SameSite` cookies use this wider idea. So a weakness on `blog.example.com` can affect `app.example.com`. Put content that users upload on a completely different domain.

### Where to keep things in the browser

- **Cookies** go to the server by themselves. With `HttpOnly`, scripts cannot read them.
- **localStorage** stays until it is deleted, and every script of the origin can read it, also an injected one. Do not keep session tokens there.
- **sessionStorage** is like it, but lives only as long as the tab.

### Look at it yourself

Open the developer tools of your browser, usually with F12. The network tab shows every request with its headers. The storage tab shows cookies and their attributes. Look at a site that you use: which cookies are `HttpOnly`? This is the most useful tool in this course.

### Exercise

A page on `https://news.example.net` runs `fetch("https://shop.example.com/cart")`. The user is logged in to the shop with a session cookie that has `SameSite=Lax`. Is the request sent? Is the cookie sent? Can the script read the answer?

### Solution

The request is sent, because a simple GET to another origin is allowed. The cookie is not sent, since `Lax` allows it only when the user navigates to the shop, for example by a link, and not for a request from a script on another site. The script cannot read the answer either, unless the shop allows it with CORS headers. The browser reports an error, although the server may have worked on the request.

### Key points

- Anyone can write any request by hand, and the server cannot see the difference.
- The browser adds cookies automatically, so set `Secure`, `HttpOnly` and `SameSite`.
- An origin is scheme, host and port together.
- The same-origin policy stops scripts from reading foreign answers, not from sending requests.
- Subdomains are the same site, and `localStorage` can be read by every script of the page.

### Questions

Question: What does the same-origin policy prevent, and what does it not prevent?
Answer: It prevents a script from reading data of another origin, such as the answer to a request or the content of a frame. It does not prevent sending requests, submitting forms or embedding images and scripts. That is why CSRF is possible and needs its own protection.

Question: What do the cookie attributes HttpOnly, Secure and SameSite do?
Answer: HttpOnly hides the cookie from scripts, so an injected script cannot steal it. Secure sends it only over HTTPS. SameSite limits sending it with requests that other sites start, which stops most forged requests.

Question: What is the difference between an origin and a site?
Answer: An origin is scheme, host and port. A site is wider: the scheme plus the registered domain, so app.example.com and api.example.com are the same site but different origins. The same-origin policy uses the first, and SameSite cookies use the second.

Question: Why should session tokens not be stored in localStorage?
Answer: Every script on the page can read localStorage, also one injected through a weakness or a hacked library. A cookie with HttpOnly cannot be read by scripts. An attacker could still act within the open page, but not take the token away.

## Validate input at the border
A field for the age receives `-5`, a field for the country receives a text of ten megabytes, and a sort parameter receives a piece of SQL. Many attacks begin with input of a form that the code did not expect. **Validation** means checking that data has the expected form before you use it.

### Allow what is right

There are two ways to check. A **deny list** names what is forbidden. An **allow list** names what is permitted. The first always has gaps, since attackers know more ways to write something than you do.

```python
import re


def deny_list(name):
    return name.replace("<script>", "")


def allow_list(name):
    if not re.fullmatch(r"[a-z][a-z0-9_]{2,19}", name):
        raise ValueError("use 3 to 20 letters, digits or _")
    return name


print(deny_list("<scr<script>ipt>"))
print(allow_list("mina_7"))
for bad in ("ab", "mina 7", "mina_7\n", "x" * 21):
    try:
        allow_list(bad)
    except ValueError:
        print("refused", repr(bad[:8]))
```

Output:
```text
<script>
mina_7
refused 'ab'
refused 'mina 7'
refused 'mina_7\n'
refused 'xxxxxxxx'
```

The filter removed a piece in the middle, and the rest formed exactly the text that it should prevent. This is why repairing bad input is a poor idea. **Refuse it** and tell the user what is expected.

Look also at `fullmatch`. With `re.match` and a `$` at the end, the value `"mina_7\n"` would pass, because `$` also fits before a final line break. Details like this decide whether a check works.

### What to check

1. **Type**: is it a number, a date, a list?
2. **Length and size**: every text needs a maximum. Limit the size of the whole request too.
3. **Range**: quantity from 1 to 100, a date not in the past.
4. **Form**: a fixed pattern for codes, or one of a few known values.
5. **Meaning**: does this product exist, and may this user order it?

Unknown fields should be refused or ignored, never passed on.

### Let a schema do it

Writing such checks by hand is boring, and one gets forgotten. Describe the expected data in one place. With Pydantic, which FastAPI uses:

```python
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError


class Booking(BaseModel):
    model_config = ConfigDict(extra="forbid")

    room: Literal["small", "large"]
    guests: int = Field(ge=1, le=8)
    day: date
    note: str = Field(default="", max_length=200)


good = {"room": "small", "guests": 2, "day": "2026-05-04"}
print(Booking.model_validate(good).guests)

bad = {"room": "attic", "guests": 0, "day": "soon", "admin": True}
try:
    Booking.model_validate(bad)
except ValidationError as error:
    print(sorted(problem["loc"][0] for problem in error.errors()))
```

Output:
```text
2
['admin', 'day', 'guests', 'room']
```

After this line, the rest of the program works with a `Booking` and not with raw data. Similar tools exist everywhere: JSON Schema, Zod for TypeScript, Bean Validation for Java.

### Bring it to one form first

The same text can be written in many ways: `%2e%2e%2f` is `../`, capital letters, or different Unicode characters that look alike. **Canonicalize** first, which means convert to one standard form, and validate afterwards. Never decode again after the check.

```python
from urllib.parse import unquote

path = "%252e%252e/secret"
once = unquote(path)
print(once, ".." in once)
print(unquote(once), ".." in unquote(once))
```

Output:
```text
%2e%2e/secret False
../secret True
```

A program that decodes, checks and then decodes a second time is fooled. Your framework has already decoded the request once. Do not do it again.

### Validation is not enough

A common wrong idea is: "if I check all input well, injection cannot happen". But the name `O'Brien` is valid and contains a quote that breaks a badly built SQL query. A comment about HTML may correctly contain `<b>`. Text is not dangerous by itself. It becomes dangerous when it is put into another language, such as SQL, HTML or a shell command, without the right handling. The next chapter deals with that. So there are two separate duties:

| Duty | Where | Question |
|---|---|---|
| validate | when data comes in | is this what I expect? |
| encode or use parameters | when data goes out into another language | is it safe for this place? |

### Where the border is

Validate where data enters the trusted zone: requests, uploaded files, messages from a queue, answers of partner systems, and rows imported from a file. "It comes from our own database" is not a reason for blind trust either, because the text may have been typed by a stranger last year.

### Exercise

An endpoint sorts a list: `/orders?sort=date&direction=desc`. The values go into the SQL text, since names of columns cannot be parameters. Write a function that is safe, with `date`, `total` and `status` as allowed columns.

### Solution

```python
COLUMNS = {"date": "created_at", "total": "total", "status": "status"}
DIRECTIONS = {"asc": "ASC", "desc": "DESC"}


def order_by(sort, direction):
    try:
        return f"ORDER BY {COLUMNS[sort]} {DIRECTIONS[direction]}"
    except KeyError:
        raise ValueError("unknown sort order") from None


print(order_by("date", "desc"))
try:
    order_by("date; DROP TABLE orders", "desc")
except ValueError as error:
    print(error)
```

Output:
```text
ORDER BY created_at DESC
unknown sort order
```

The user's text never reaches the query. It only selects one of our own texts. The names in the address also stay independent of the real column names.

### Key points

- Use allow lists, and refuse bad input in place of repairing it.
- Check type, length, range, form and meaning, best with a schema.
- Convert to one standard form first, then validate, and never decode again.
- Validation at the input does not replace encoding or parameters at the output.

### Questions

Question: Why is an allow list better than a deny list?
Answer: An allow list describes the few forms that are right, so everything unknown is refused. A deny list must know every bad form, and attackers find other spellings, encodings or combinations. A forgotten entry in an allow list only annoys a user, and in a deny list it opens a hole.

Question: Does good input validation prevent SQL injection and XSS?
Answer: Not reliably. Valid data can contain characters with a meaning in SQL or HTML, such as the quote in O'Brien. Injection is prevented at the output, with parameters or encoding for the target. Validation reduces the attack surface and catches mistakes early.

Question: What does canonicalize mean, and why must it happen before the check?
Answer: It means converting data to one standard form, for example decoding percent signs or resolving a path. If the check runs first, an encoded form passes, and a later decoding turns it into something forbidden. So decode once, then validate, then use exactly the checked value.

Question: Where should validation happen in a system with several services?
Answer: At every trust boundary, so in each service for the data that it receives, not only in the first one. A service cannot know which other callers it will have, and an internal system can be compromised. Shared schemas keep the effort small.
