---
title: Passwords, sessions and access control
level: intermediate
---

## Store passwords
Assume that your database will be stolen one day, by an attack, a lost backup or a careless employee. What does the thief find? If the passwords are readable, every account is open. And since many people use the same password in several places, their mail and bank accounts may follow.

### Hash, never encrypt

A **hash function** turns a password into a fixed text, and there is no way back. At login, you hash what the user typed and compare. **Encryption** is wrong here, because it can be reversed by anyone who has the key, and the key lies on the same server.

But not every hash function fits. SHA-256 is made to be fast. A single graphics card tests billions of passwords per second with it. For passwords you need a function that is **slow on purpose**, and whose cost can be raised:

| Function | Slowness | Note |
|---|---|---|
| Argon2id | time and memory | first choice for new systems |
| scrypt | time and memory | good, in many standard libraries |
| bcrypt | time | proven, uses only the first 72 bytes |
| PBKDF2 | time | weaker against graphics cards, needs a high count |
| SHA-256, MD5 | none | **wrong** for passwords |

Needing much memory matters, because a graphics card has thousands of small processors but not thousands of large memories.

### Salt

If two users have the same password, their hashes would be equal. An attacker could also prepare a table of hashes once and use it against every database. A **salt**, a random value for each user, prevents both:

```python
import hashlib
import hmac


def make_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


# In real code the salt is random: os.urandom(16).
first = make_hash("green tea", b"salt-of-user-one")
second = make_hash("green tea", b"salt-of-user-two")
print("same password, same hash:", first == second)
again = make_hash("green tea", b"salt-of-user-one")
print("login works:", hmac.compare_digest(first, again))
```

Output:
```text
same password, same hash: False
login works: True
```

The salt is not secret. It is stored next to the hash. Its job is that each account must be attacked separately. The value `n` is low here for a quick demonstration. Set it as high as your servers can bear, often so that one login costs around 100 to 500 milliseconds.

`hmac.compare_digest` compares in constant time. A normal comparison stops at the first different byte, and in some situations the time tells an attacker how much was right.

### Keep the settings with the hash

Computers get faster, so the cost must grow over the years. Store the function, its settings, the salt and the hash together in one text. Then old and new hashes can exist side by side, and you renew an old one when its owner logs in, the only moment when you know the password:

```python
import base64
import hashlib
import hmac
import os

N = 2**14


def create(password, n=N):
    salt = os.urandom(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=n, r=8, p=1)
    parts = [base64.b64encode(x).decode() for x in (salt, key)]
    return "$".join(["scrypt", str(n), *parts])


def check(password, stored):
    _, n, salt, key = stored.split("$")
    salt, key = base64.b64decode(salt), base64.b64decode(key)
    tried = hashlib.scrypt(password.encode(), salt=salt, n=int(n), r=8, p=1)
    return hmac.compare_digest(tried, key), int(n) < N


old = create("green tea", n=2**12)
print(old.split("$")[:2])
print(check("green tea", old), check("black tea", old)[0])
print(check("green tea", create("green tea")))
```

Output:
```text
['scrypt', '4096']
(True, True) False
(True, False)
```

The second value says whether the hash should be renewed. In a project, do not write this yourself. Use a maintained library, such as `argon2-cffi` in Python, Spring Security's `PasswordEncoder`, or `password_hash` in PHP. They create the salt, store the settings and compare correctly. Take the current recommended settings from their documentation.

### Pepper

A **pepper** is a secret key that is the same for all users and is **not** in the database, for example in a secret store. If only the database is stolen, the hashes are useless without it. It is an extra layer, not a replacement for the salt, and changing it needs a plan.

### Rules for users

Modern advice differs from the old rules:

- Length counts most. Require at least 8 characters, better 12 or more, and allow long ones, at least 64, with spaces and all characters.
- Do not force capital letters, digits and signs. People then choose `Summer2026!`.
- Do not force a change every few months. Ask for it only when there is a reason.
- Compare with a list of known stolen passwords and refuse those.
- Allow pasting, so that password managers work.

### Never

Never send a password by email, write it into a log, show it to support staff, or build a function "tell me my password". If your system can show a password, it is stored wrongly.

### Exercise

A database holds `md5(password)` without a salt for 200,000 users. You cannot ask all users to choose a new password today. How do you improve the situation at once?

### Solution

Wrap the old hashes: calculate `slow_hash(old_md5, salt)` for every row and delete the plain MD5 value. This needs no passwords, so it protects all accounts today. At login, calculate `slow_hash(md5(typed), salt)`. After a successful login, you know the password, so store a new clean `slow_hash(typed, salt)` and mark the row as new. After some months, reset the accounts that were never used. Old backups still contain the MD5 values, so delete or encrypt them.

### Key points

- Store only slow, salted hashes made by a password function such as Argon2id, scrypt or bcrypt.
- A salt is random for each user and not secret.
- Store the settings with the hash, and renew old hashes at login.
- Prefer long passwords and a check against stolen ones over complicated rules.
- Use a maintained library.

### Questions

Question: Why is SHA-256 wrong for storing passwords although it is secure?
Answer: It is designed to be fast, so an attacker with stolen hashes can test billions of guesses per second. Password functions are slow on purpose and can use much memory, which makes each guess expensive. A login needs only one calculation, so users do not notice.

Question: What does the salt do, and why does it not need to be secret?
Answer: It makes the hash of the same password different for each user, so prepared tables do not work and every account must be attacked separately. This holds even when the attacker knows the salt, because the work must be repeated for each one.

Question: What is the difference between a salt and a pepper?
Answer: A salt is random per user and stored next to the hash. A pepper is one secret for all users, kept outside the database. The salt defeats prepared tables, and the pepper makes a stolen database alone useless.

Question: How do you raise the cost of password hashing for existing users?
Answer: Store the settings with each hash. When a user logs in successfully and the settings are old, calculate a new hash from the password that you have at that moment and save it. For accounts that never return, wrap or reset the old hashes.

## Build a safe login
Hashing protects the stored passwords. The login page is the other side. Attackers do not need your database if they can simply try.

### How logins are attacked

- **Guessing**: many passwords for one account.
- **Spraying**: one common password for many accounts, so that no account sees many attempts.
- **Credential stuffing**: pairs of email and password stolen elsewhere are tried automatically. This is the most frequent and most successful form, because people reuse passwords.
- **Phishing**: a false page asks for the password, and also for the code from the phone.

### Slow down

Count failed attempts **per account** and **per network address**, and both. Per address alone misses attacks from thousands of machines. Per account alone lets one machine try many accounts.

```python
class LoginGuard:
    def __init__(self, clock, limit=5, pause=60):
        self.clock, self.limit, self.pause = clock, limit, pause
        self.failures = {}

    def wait_seconds(self, key):
        count, last = self.failures.get(key, (0, 0))
        if count < self.limit:
            return 0
        pause = min(self.pause * 2 ** (count - self.limit), 3600)
        return max(0, last + pause - self.clock())

    def failed(self, key):
        count, _ = self.failures.get(key, (0, 0))
        self.failures[key] = (count + 1, self.clock())

    def succeeded(self, key):
        self.failures.pop(key, None)


now = 0
guard = LoginGuard(lambda: now)
for _ in range(5):
    guard.failed("mina")
print(guard.wait_seconds("mina"), guard.wait_seconds("omar"))
now = 60
guard.failed("mina")
print(guard.wait_seconds("mina"))
```

Output:
```text
60 0
120
```

The pause grows. A hard lock, "account closed after 5 attempts", has a drawback: anyone can lock out anyone. Growing pauses, a second factor or a CAPTCHA after several failures are better. In production the counters are in a shared store, not in the memory of one process.

### Do not tell who has an account

If the page says "unknown user" in one case and "wrong password" in the other, an attacker can test which addresses are registered. This is **user enumeration**. Answer with the same text: "email or password is wrong". Look at three more places:

- **Timing.** For an unknown user, no hash is calculated, so the answer is faster. Calculate a dummy hash in this case.
- **Registration.** "This address is already in use" tells the same. Write "we sent you an email", and tell the owner of an existing account in that mail.
- **Password reset.** Always answer "if this account exists, we have sent a mail".

Whether the effort is worth it depends on the site. For a dating service or a clinic, it matters a lot that nobody can find out who has an account.

### Second factor

A password is something you **know**. A second factor is something you **have** (phone, key) or **are** (fingerprint). From weak to strong:

| Factor | Weakness |
|---|---|
| code by SMS | the phone number can be taken over, and the code can be phished |
| code from an app (TOTP) | can be phished on a false page |
| push message "allow?" | people tap "yes" out of habit, so show a number to type |
| security key, **passkey** | bound to the real domain, so phishing does not work |

An app code is calculated from a shared secret and the current time:

```python
import hashlib
import hmac
import struct


def totp(secret, time, digits=6, step=30):
    counter = struct.pack(">Q", time // step)
    digest = hmac.new(secret, counter, hashlib.sha1).digest()
    at = digest[-1] & 15
    number = struct.unpack(">I", digest[at:at + 4])[0] & 0x7FFFFFFF
    return str(number % 10**digits).zfill(digits)


secret = b"12345678901234567890"   # the value of the public test case
print(totp(secret, 59, digits=8), totp(secret, 59) == totp(secret, 58))
```

Output:
```text
94287082 True
```

Accept the current code and perhaps the one before, accept each code only **once**, and limit attempts, since six digits are only a million possibilities. Give out backup codes, stored as hashes, for lost phones.

### Passkeys

With a **passkey**, the device creates a pair of keys. The server stores only the public key. At login, the server sends a random challenge, and the device signs it after a fingerprint or PIN. The browser gives the passkey only to the domain for which it was created. So a false page gets nothing, and a stolen database contains nothing usable. The standard behind it is WebAuthn. For new systems, offer passkeys first and passwords as an alternative.

### Password reset

The reset is a second front door, and often the weaker one.

1. Create a random token with at least 128 bits, for example `secrets.token_urlsafe(32)`.
2. Store only its **hash**, with the user and an end time of 15 to 60 minutes.
3. Send the link to the address on record. Build it from a configured host name, not from the `Host` header of the request, which the client controls.
4. Accept it once. Then delete it.
5. After the change, end all sessions of the user and send a notice.

Security questions such as "name of your first pet" are guessable. Do not use them. And ask for the password again before sensitive changes such as a new email address.

### Exercise

An online shop sees 40,000 failed logins in one night, from 8,000 addresses, with at most 3 attempts per account. What kind of attack is this, and which measures help?

### Solution

It is credential stuffing: many accounts, few attempts each, spread over many addresses. Limits per account or per address hardly notice it. What helps: compare the overall rate of failures with the usual one and raise an alarm. Demand a second step, such as a code by mail, when a login comes from a new device. Check passwords against lists of stolen ones. Offer passkeys. Find the logins that **succeeded** from these addresses during the night, end their sessions, ask these users to choose a new password, and look for orders and changed addresses.

### Key points

- Credential stuffing uses stolen pairs from other sites and is the most common login attack.
- Limit attempts per account, per address and overall, with growing pauses in place of hard locks.
- Give the same answer for unknown users and wrong passwords, in text and in time.
- Passkeys and security keys resist phishing, while codes do not.
- A reset link is random, short-lived, stored as a hash and usable once.

### Questions

Question: What is credential stuffing, and why does a limit per account not stop it?
Answer: Attackers try pairs of email and password that were stolen from other sites. Each account gets only one or two attempts, from many addresses, so a limit per account is never reached. A second factor, checks against stolen passwords, device recognition and watching the overall failure rate help.

Question: Why are passkeys resistant to phishing?
Answer: The key is bound to the domain, and the browser offers it only there. On a false page with a similar name, there is nothing to give away. The server stores only a public key, so a database leak does not help an attacker either.

Question: What makes a password reset function secure?
Answer: A long random token that is stored as a hash, valid for a short time and only once. The answer is the same whether the account exists or not. The link uses a configured domain. After the reset, all sessions end, and the user gets a notice.

Question: Why should you avoid locking an account after five wrong passwords?
Answer: Anyone who knows a user name could lock the owner out on purpose. Growing delays, an extra step such as a CAPTCHA or second factor, and limits per address slow attackers down without giving them this weapon.

## Sessions from login to logout
HTTP forgets everything after each request. After the login, the server needs a way to recognize the user in the next one. The classic way is a **session**: the server creates a random id, stores under it who the user is, and sends the id as a cookie. Whoever has the id **is** the user, as far as the server knows. So everything is about protecting it.

```python
import hashlib
import secrets


class Sessions:
    def __init__(self, clock, idle=1800, longest=43200):
        self.clock, self.idle, self.longest = clock, idle, longest
        self.rows = {}

    @staticmethod
    def _key(token):
        return hashlib.sha256(token.encode()).hexdigest()

    def create(self, user):
        token = secrets.token_urlsafe(32)
        now = self.clock()
        self.rows[self._key(token)] = {"user": user, "made": now, "seen": now}
        return token

    def user(self, token):
        row = self.rows.get(self._key(token))
        now = self.clock()
        if row is None:
            return None
        if now - row["seen"] > self.idle or now - row["made"] > self.longest:
            del self.rows[self._key(token)]
            return None
        row["seen"] = now
        return row["user"]

    def end_all(self, user):
        self.rows = {k: r for k, r in self.rows.items() if r["user"] != user}


now = 0
sessions = Sessions(lambda: now)
phone, laptop = sessions.create("mina"), sessions.create("mina")
now = 1000
print(sessions.user(phone), sessions.user("guess"))
now = 2500
print(sessions.user(phone), sessions.user(laptop))
sessions.end_all("mina")
print(sessions.user(phone))
```

Output:
```text
mina None
mina None
None
```

### The details

- **Random**: 32 random bytes from a cryptographic source. Never a number that counts up, a time, or a hash of the user name.
- **Two time limits**: after half an hour without activity (the laptop above), and after 12 hours in any case. Choose shorter times for a bank and longer ones for a news site.
- **Stored as a hash**: if somebody reads the session table, they cannot use its content. A fast hash is enough here, because the token is long and random, not guessable like a password.
- **End everywhere**: one function ends all sessions of a user, for example after a password change or when a device is lost.

### The cookie

```http
Set-Cookie: __Host-session=EXAMPLE; Path=/; Secure; HttpOnly; SameSite=Lax
```

Each part has a purpose that you know from the first chapter. Never put the session id into an address: addresses are stored in the browser's history, in server logs, and are sent on in the `Referer` header.

### Session fixation

Suppose the server keeps the same id before and after the login. An attacker visits the site, gets an id, and makes the victim's browser use it, for example through a weakness on a subdomain that can set cookies. The victim logs in, and now the attacker's id belongs to a logged-in user. This is **session fixation**. The repair is one line: create a **new** id at every login and every change of rights, and delete the old one. Most frameworks have a function for it, such as `cycle_key()` in Django or `session_regenerate_id(true)` in PHP.

### Session hijacking

Taking over an existing session is **hijacking**. The ways to steal an id, and the answers:

| Way | Answer |
|---|---|
| reading on the network | HTTPS everywhere, `Secure`, HSTS |
| a script in the page | prevent XSS, `HttpOnly` |
| malware on the computer | short lifetime, ask again for important steps |
| logs, addresses, error reports | never write the id there |

Some sites bind a session to the network address. That annoys people on mobile phones, whose address changes. A softer way is to notice a sudden change of country or device and ask for the password again.

### Logout

Logout must delete the session **on the server**. If it only removes the cookie from the browser, a stolen copy of the id continues to work. Show users a list of their active devices, with a button to end each one.

### Where the sessions live

In memory of one process, they are gone after a restart and unknown to a second server. Use a shared store such as Redis or the database.

Some frameworks, Flask by default among them, put the whole session content **into the cookie** and sign it. That needs no store. But users can read the content, and you cannot end such a session on the server before it expires, except by changing the key for everybody. Put nothing secret in it, and prefer a server-side store when you need to end sessions.

### Exercise

A site keeps the user logged in for 30 days with a cookie `user_id=4711`. Name the worst problem and the smallest correct change.

### Solution

The value can be changed by hand: with `user_id=4712`, one is another person. It is not a secret, only a name. Replace it by a long random token, stored as a hash on the server together with the user and an end time, in a cookie with `HttpOnly`, `Secure` and `SameSite=Lax`. For the 30 days, use a separate "remember me" token that creates a new session, changes at each use, and does not allow sensitive actions without a new password check.

### Key points

- A session id is as valuable as a password, so it must be long, random and kept secret.
- Create a new id at login and when rights change, to prevent fixation.
- Limit sessions by inactivity and by total age.
- Logout and password changes must end sessions on the server.
- Never put session ids into addresses or logs.

### Questions

Question: What is session fixation, and how do you prevent it?
Answer: The attacker makes the victim use a session id that the attacker already knows. If the id stays the same at login, the attacker is logged in too. Create a new random id at every login and every change of rights, and invalidate the old one.

Question: Why must logout do more than delete the cookie?
Answer: The cookie in the browser is only one copy of the id. If someone stole it, their copy still works. The server must delete the session record, so that the id is worthless everywhere.

Question: Why store a hash of the session token in the database?
Answer: A person who can read the table, through a leak or a backup, could otherwise take over all active sessions at once. With a hash, they cannot calculate the token. A fast hash is enough, because the token is long and random and cannot be guessed.

Question: What are the drawbacks of storing the session content in a signed cookie?
Answer: The user can read it, its size is limited, and the server cannot end a single session before it expires. An old copy stays valid. It is simple and needs no store, so it fits small sites with harmless content.

## Access control
**Authentication** answers "who are you?". **Authorization** answers "may you do this?". Many serious leaks come from checking only the first. Broken access control has been at the top of the OWASP list for years, because no tool finds it reliably: only you know who may see what.

### Objects of other people

A logged-in user opens `/invoices/1041`, changes the number to 1042 and sees another customer's invoice. The server checked the login but not the owner. This is called **IDOR**, insecure direct object reference, or BOLA in the language of APIs.

```python
from flask import Flask, abort, request

app = Flask(__name__)
INVOICES = {1041: ("mina", 90), 1042: ("omar", 250)}


def current_user():
    return request.headers["X-Test-User"]   # stands for the session


@app.get("/unsafe/invoices/<int:number>")
def unsafe(number):
    return {"amount": INVOICES[number][1]}


@app.get("/invoices/<int:number>")
def invoice(number):
    owner, amount = INVOICES.get(number, (None, None))
    if owner != current_user():
        abort(404)
    return {"amount": amount}


client = app.test_client()
mina = {"X-Test-User": "mina"}
print(client.get("/unsafe/invoices/1042", headers=mina).json)
print(client.get("/invoices/1041", headers=mina).json)
print(client.get("/invoices/1042", headers=mina).status_code)
```

Output:
```text
{'amount': 250}
{'amount': 90}
404
```

The best place for the check is the query itself: `SELECT ... WHERE id = ? AND owner_id = ?`. Then a forgotten `if` cannot happen, because the foreign row is not even loaded.

404 and not 403 hides whether the number exists. Random ids such as UUIDs make guessing hard. They are a useful extra and **no replacement** for the check, because ids appear in links, logs and shared screens.

### Functions for certain roles

The second kind: a normal user calls an admin function directly. The menu did not show it, but the address works. Every function needs its check on the server. Do not write it by hand in each handler, where one gets forgotten. Turn the default around: everything is closed unless it is declared open.

```python
RULES = {}


def allow(*roles):
    def mark(function):
        RULES[function.__name__] = set(roles)
        return function
    return mark


@allow("user", "admin")
def read_report():
    return "report"


@allow("admin")
def delete_report():
    return "deleted"


def export_all():      # the author forgot the rule
    return "everything"


def call(function, role):
    if role not in RULES.get(function.__name__, set()):
        return "403"
    return function()


for function in (read_report, delete_report, export_all):
    print(function.__name__, call(function, "user"), call(function, "admin"))
```

Output:
```text
read_report report report
delete_report 403 deleted
export_all 403 403
```

The forgotten rule blocks everybody, so it is noticed on the first day. A test can also go through all routes and fail when one has no rule.

### Models

| Model | Decides by | Example |
|---|---|---|
| **RBAC** | role | editors may publish |
| **ABAC** | properties of user, object, situation | doctors may read files of their own ward during a shift |
| **ReBAC** | relations | members of a folder's team may read its documents |

Start with roles plus ownership. When rules get complicated, put them into one module or a policy service, so that they can be read and tested in one place. `if user.role == "admin"` scattered over a hundred files cannot be checked by anyone.

### More places where it fails

- **Every method**: `GET` is protected, but `PUT` or `DELETE` on the same address is not.
- **Fields**: a user may change their own profile, and sends `"role": "admin"` along. This is **mass assignment**. Accept only listed fields.
- **Lists and searches**: the single page is protected, but the export contains everything.
- **Files**: the page is protected, and the picture address works without a login.
- **Tenants**: in a system for many companies, every query needs the company. Take it from the session, never from the request. Row-level security in the database is a good second layer.
- **Steps**: somebody calls step 3 of an order directly and skips the payment.
- **Old rights**: a person changes the department and keeps the old rights.

### Test it

Write tests with **two** users: create an object as Mina, and try to read, change and delete it as Omar and as a visitor without a login. All must fail. This is the most valuable security test that you can write, and it is simple.

### Exercise

`POST /teams/7/members` with `{"user": "omar", "role": "owner"}` adds a member. The server checks that the caller is a member of team 7. What is missing?

### Solution

Being a member is not enough to add members, and even less to give out the role of owner. The check must be: may this caller, with their role in **this** team, do this action with this value? For example, only owners and admins may add members, and only owners may give the role of owner. Also check that Omar may be added at all, for example that he belongs to the same company or has accepted an invitation. Write down who gave which right to whom.

### Key points

- Authentication says who you are, and authorization says what you may do. Check both for every request.
- Check ownership of each object on the server, best inside the query.
- Deny by default, so that a forgotten rule closes a function and does not open it.
- Random ids do not replace a check.
- Test with two users: one must not reach the objects of the other.

### Questions

Question: What is an IDOR, and how do you prevent it?
Answer: The application uses an id from the request to load an object and does not check whether this user may access it. So changing the number shows foreign data. Prevent it by checking the owner or the permission on the server for each request, preferably in the database query.

Question: Is it enough to use random UUIDs in place of numbers?
Answer: No. They make guessing impractical, but ids leak through links, logs, exports or former members. Whoever has the id could still read the object. The permission check is the real protection, and random ids are an additional layer.

Question: What is the difference between a 401 and a 403 response?
Answer: 401 means that the caller is not authenticated: there is no valid login, so try with credentials. 403 means that the server knows the caller, but the action is not allowed. For foreign objects, many APIs answer 404, so that nobody learns whether they exist.

Question: How do you make sure that no endpoint is forgotten?
Answer: Deny by default in one central place, so that a route without a declared rule is refused. Add an automatic test that lists all routes and checks that each has a rule, and tests with two users for each kind of object.

## JSON Web Tokens
A session needs a lookup in a store for each request. With many services, each one would have to ask. A **JSON Web Token**, JWT, works differently: it contains the statements itself, and a signature proves that they are genuine.

### What is inside

A JWT has three parts, separated by dots: header, content and signature. The first two are only encoded with Base64URL. **Anyone can read them.**

```python
import base64
import hashlib
import hmac
import json

KEY = b"example only"


def b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def unb64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def sign(claims):
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = b64(json.dumps(claims).encode())
    mac = hmac.new(KEY, f"{head}.{body}".encode(), hashlib.sha256).digest()
    return f"{head}.{body}.{b64(mac)}"


def read(token, now, audience):
    head, body, mac = token.split(".")
    if json.loads(unb64(head)).get("alg") != "HS256":
        raise ValueError("algorithm not allowed")
    good = hmac.new(KEY, f"{head}.{body}".encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(unb64(mac), good):
        raise ValueError("bad signature")
    claims = json.loads(unb64(body))
    if claims["exp"] <= now:
        raise ValueError("expired")
    if claims["aud"] != audience:
        raise ValueError("not for this service")
    return claims


token = sign({"sub": "mina", "role": "user", "aud": "shop", "exp": 900})
print(read(token, now=100, audience="shop")["sub"])
head, body, mac = token.split(".")
forged = b64(json.dumps({"sub": "mina", "role": "admin"}).encode())
for text, now, audience in [
    (f"{head}.{forged}.{mac}", 100, "shop"),
    (token, 1000, "shop"),
    (token, 100, "bank"),
]:
    try:
        read(text, now, audience)
    except ValueError as error:
        print(error)
```

Output:
```text
mina
bad signature
expired
not for this service
```

This shows how it works. In a project, use a maintained library and never your own code.

### The usual claims

| Claim | Meaning |
|---|---|
| `iss` | who issued the token |
| `sub` | whom it is about |
| `aud` | for which service it is meant |
| `exp` | when it ends |
| `iat`, `nbf` | when it was made, from when it is valid |
| `jti` | a unique id of the token |

### Two kinds of signature

With **HS256**, the same secret signs and checks. Everyone who can check can also create tokens. It fits one application. The key must be long and random, since a short word can be guessed offline from any token. With **RS256**, **ES256** or **EdDSA**, a private key signs, and a public key checks. Many services can check, and only one can issue. Public keys are usually offered at an address in the JWKS format, and the header's `kid` names the right one.

### Typical mistakes

1. **Trusting the header's algorithm.** Old libraries accepted `"alg": "none"`, which means no signature at all. Others could be tricked into using the public key as an HMAC secret. Always pass the allowed algorithms to the library yourself.
2. **Only decoding, not checking.** Many libraries have a function `decode` that does not check the signature. It is for debugging.
3. **Not checking `aud` and `iss`.** A token for another service of the same company would then be accepted.
4. **Secrets in the content.** It is signed, not encrypted.
5. **Long lifetimes.**
6. **Following an address from the token**, such as `jku`, to fetch the key. The attacker then provides both.

### The price: it cannot be taken back

A session can be deleted at once. A JWT is valid until it expires, even after logout, a change of rights, or when an account is closed. The usual design softens this:

- An **access token** lives 5 to 15 minutes and is sent with every request.
- A **refresh token** lives longer, is stored on the server, and is used only at one address to get a new access token. It can be cancelled.
- With **rotation**, each use of a refresh token gives a new one, and the old one is dead. If an old one appears again, somebody has a copy: end the whole family of tokens.

For very sensitive actions, check the current state in the database in any case.

### Where to keep it in a browser

`localStorage` can be read by every script, so one XSS weakness gives away the token. An `HttpOnly` cookie is safer, and then you need protection against forged requests. A strong design for single-page applications is a small server part, called **backend for frontend**: it holds the tokens, and the browser gets only a normal session cookie.

### Session or JWT?

| Point | Session | JWT |
|---|---|---|
| lookup per request | yes | no |
| end at once | yes | no |
| several services | shared store needed | each can check alone |
| size | small | larger, sent every time |

For a normal website with one server side, a session cookie is simpler and safer. JWTs are good between services and for tokens that a login provider issues.

### Exercise

An admin removes a user's rights, but the user can still act for ten minutes. The system uses JWTs with 15 minutes. Is this a bug, and what can be done without a lookup for every request?

### Solution

It is a property of the design: services trust the signed content, so the old rights last until the end of the token. Options: shorten the lifetime to 5 minutes. Check the current rights in the database only for sensitive actions. Or keep a small list of cancelled tokens or users, distributed to all services, whose entries can be deleted when the tokens have expired. Which one fits depends on how much harm ten minutes can do. For deleting data or paying money, check the current state.

### Key points

- A JWT is signed and readable by anyone, not encrypted.
- Fix the allowed algorithm, and check signature, expiry, issuer and audience.
- HS256 uses one shared secret. RS256, ES256 and EdDSA use a private and a public key.
- A token cannot be cancelled easily, so use short lifetimes with refresh tokens that rotate.
- For a simple website, a server-side session is usually better.

### Questions

Question: Is the content of a JWT secret?
Answer: No. It is only encoded, so anyone who has the token can read it. The signature protects against changes, not against reading. Do not put private data or secrets in it.

Question: What was the "alg none" problem?
Answer: The token's header says which algorithm was used, and some libraries believed it, even when it said none. An attacker could then write any content without a signature. The server must decide which algorithms are allowed and ignore other claims of the header.

Question: How do you log out a user who has a JWT?
Answer: Delete the refresh token on the server, so no new access tokens are issued, and remove the tokens in the client. The current access token stays valid until it expires, which is why it should live only a few minutes. If that is too long, use a deny list or a server-side session.

Question: When would you use RS256 in place of HS256?
Answer: When several services check tokens. With HS256, each would need the shared secret and could also forge tokens. With RS256, only the login service has the private key, and all others use the public key, which is no secret.
