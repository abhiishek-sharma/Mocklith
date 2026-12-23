---
title: Web security
group: foundations
summary: Know the common attacks on web applications, why they work and which fix really stops them.
aliases: OWASP, OWASP Top 10, application security, AppSec, OAuth, JWT
---

# Basic

## SQL injection
SQL injection happens when user input becomes part of a SQL command. If you build the text yourself, a visitor can type characters that end your value and add their own condition. The database cannot tell your part from theirs. The fix is a query with parameters: you send the command and the values separately, so a value is always only a value. Removing quotes by hand is not a good defense, because you will miss a case. Parameters work for values, not for names of tables or columns. If a user may choose the sort column, compare the choice with a fixed list. As a second protection, give the application's database user only the rights it needs.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (name TEXT, secret TEXT)")
db.execute("INSERT INTO users VALUES ('mina', 'blue'), ('omar', 'green')")

typed = "x' OR '1'='1"
unsafe = "SELECT name FROM users WHERE name = '" + typed + "'"
print("unsafe:", db.execute(unsafe).fetchall())
print("safe:", db.execute("SELECT name FROM users WHERE name = ?", (typed,)).fetchall())
```

Output:
```text
unsafe: [('mina',), ('omar',)]
safe: []
```

Question: Why does a query with parameters stop SQL injection, while the joined text does not?
Answer: With parameters, the database gets the command and the value separately, so the value can never change the command. In joined text both are one string, and the input can add its own SQL.

## Cross-site scripting
In cross-site scripting, or XSS, an attacker gets their own script into a page that another person opens. The browser runs it as if it came from your site, so it can read the page, send requests as that user and change what they see. It happens when you put user text into HTML without encoding. The fix is to encode at the moment of output, for the place where the text goes: HTML, an attribute, a URL or a script each need different rules. Modern template engines do this by default, so be careful with functions that switch it off, such as `innerHTML`. If users may write formatted text, clean it with a proven library. A Content Security Policy is a good second layer, but not a replacement.

```python
from html import escape

comment = "<script>steal()</script>"
print("<p>" + comment + "</p>")
print("<p>" + escape(comment) + "</p>")
```

Output:
```text
<p><script>steal()</script></p>
<p>&lt;script&gt;steal()&lt;/script&gt;</p>
```

Question: Why should you encode user text when you show it, and not only clean it when it is saved?
Answer: The right encoding depends on where the text appears, such as HTML, a URL or a script, and you know that only at output. Text can also reach the database by other ways that skipped the cleaning.

## Who you are and what you may do
Authentication answers "who are you?". Authorization answers "may you do this?". Many leaks come from checking only the first. Example: a logged-in user opens `/invoices/1041`, changes the number to 1042 and sees another customer's invoice. The server checked the login but not the owner. This is called broken access control or an insecure direct object reference. Check on the server, for each request, that this user may use this object, best as part of the query itself. Hiding a button in the page protects nothing, because anyone can send the request directly. Random ids are harder to guess, but they are no replacement for the check. Refuse by default, and allow what a rule permits.

```python
invoices = {1041: ("mina", 90), 1042: ("omar", 250)}


def get_invoice(user, number):
    owner, amount = invoices.get(number, (None, None))
    if owner != user:
        return "404 not found"
    return f"invoice {number}: {amount}"


print(get_invoice("mina", 1041))
print(get_invoice("mina", 1042))
```

Output:
```text
invoice 1041: 90
404 not found
```

Question: Why is it not enough to hide the link to other people's invoices in the page?
Answer: Anyone can type the address or send the request without your page. Only a check on the server that the invoice belongs to the logged-in user protects the data.

# Intermediate

## Forged requests from another site
A browser can send your cookies with a request to your site even when another site started it. In cross-site request forgery, or CSRF, a bad page contains a hidden form that posts to your bank. If you are logged in, the bank sees a valid cookie. The attacker cannot read the answer, but the action happens. Cookies with `SameSite=Lax` are not sent with such posts from other sites, which stops most cases, and `Strict` is tighter. Add a CSRF token as well: a random value in your form that a foreign page cannot know. Never let a GET request change data, because Lax cookies are still sent when a user follows a link. An API that uses only a token in a header, and no cookie, does not have this problem.

```http
HTTP/1.1 200 OK
Set-Cookie: __Host-session=EXAMPLE; Path=/; Secure; HttpOnly; SameSite=Lax
```

Question: Why does a login token in an Authorization header not have the CSRF problem, while a cookie does?
Answer: The browser adds cookies by itself, also to some requests that another site starts. A header must be set by your own script, and a foreign page cannot read your token or add it.

## Storing passwords
Never store a password in a form that you can turn back. If the database is stolen, attackers get every account, and many people use the same password elsewhere. Store a hash made by a slow function for passwords, such as Argon2id, scrypt or bcrypt. A fast hash such as SHA-256 is wrong here, because an attacker can test billions of guesses per second. Slow functions make each guess expensive, and scrypt and Argon2 also need much memory. Add a random salt for each user. It is not secret. It makes equal passwords look different, so one calculation cannot be used against all users. Keep the settings with the hash, so that you can raise the cost later, when a user logs in.

```python
import hashlib, hmac


def make_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


# In real code the salt is random, os.urandom(16), and n is set
# as high as your servers can bear. It is low here for a quick demo.
first = make_hash("green tea", b"salt-of-user-one")
second = make_hash("green tea", b"salt-of-user-two")
print("same password, same hash:", first == second)
print("login works:", hmac.compare_digest(first, make_hash("green tea", b"salt-of-user-one")))
```

Output:
```text
same password, same hash: False
login works: True
```

Question: What does the salt do, and why does it not need to be secret?
Answer: It makes the hash of the same password different for each user, so attackers must attack each account separately and cannot use prepared tables. It helps even when it is known, because the work must still be repeated for each salt.

## What CORS really controls
The browser follows the same-origin rule: a script from one site may not read answers from another. CORS lets a server relax this. With `Access-Control-Allow-Origin` it names the sites whose scripts may read its answers. For requests that are not simple, such as one with a JSON body, the browser first sends an `OPTIONS` request to ask. Two misunderstandings are common. First, CORS does not protect your server. Tools such as curl ignore it, and simple requests reach the server even if the script cannot read the answer. Second, an error about CORS is fixed on the server that is called, not in the page. Never return any origin the request names together with permission to send cookies, because then every site can read your users' data.

```http
OPTIONS /orders HTTP/1.1
Origin: https://shop.example.com
Access-Control-Request-Method: POST
Access-Control-Request-Headers: content-type

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: https://shop.example.com
Access-Control-Allow-Methods: POST
Access-Control-Allow-Headers: content-type
Vary: Origin
```

Question: A developer says that the API is safe because CORS allows only our own site. What is wrong with that?
Answer: CORS only tells browsers which scripts may read the answers. Any other program can call the API directly, so the server still needs its own authentication and access checks.

# Advanced

## Making the server send requests
Some features fetch an address that the user gives, such as a picture by URL or a webhook. In server-side request forgery, or SSRF, an attacker gives an internal address. Your server is inside the network, so it reaches things the attacker cannot: admin pages, databases or the cloud's metadata service, which may give out credentials. Checking the text of the URL is weak. A public name can point to a private address, a redirect can lead inside, and the name can change between your check and the request. If possible, allow only a fixed list of hosts. Otherwise resolve the name, check every address, connect to exactly the address you checked, and refuse or recheck redirects. Run such fetchers in a separate network that cannot reach internal systems.

```python
import ipaddress


def allowed(address):
    ip = ipaddress.ip_address(address)
    return ip.is_global and not ip.is_multicast


for address in ("8.8.8.8", "10.0.0.5", "127.0.0.1", "169.254.169.254", "::1"):
    print(address, allowed(address))
```

Output:
```text
8.8.8.8 True
10.0.0.5 False
127.0.0.1 False
169.254.169.254 False
::1 False
```

Question: You check that the host name in a URL is not an internal one. Name two ways an attacker can still reach an internal address.
Answer: They can use a public name whose DNS record points to a private address, also one that changes after your check. Or their server can answer with a redirect to an internal address that your client follows.

## Sessions and signed tokens
With a server session, the cookie holds a random id and the server looks up the rest. You can end a session at once by deleting it. A signed token, such as a JWT, holds the data itself, and any service can check the signature without a lookup. The price is that you cannot easily take it back: until it expires, it works, even after a logout or a change of rights. So use short lifetimes with a refresh token that you can cancel. A JWT is signed, not encrypted, so anyone who has it can read it. When you check one, fix the allowed algorithm yourself and check issuer, audience and expiry. For a normal website with one server side, a session cookie is usually simpler and safer. Tokens in `localStorage` can be read by any injected script.

```python
import base64, hashlib, hmac, json

KEY = b"example only"


def b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def sign(claims):
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = b64(json.dumps(claims).encode())
    mac = hmac.new(KEY, f"{head}.{body}".encode(), hashlib.sha256).digest()
    return f"{head}.{body}.{b64(mac)}"


def valid(token):
    head, body, mac = token.split(".")
    good = hmac.new(KEY, f"{head}.{body}".encode(), hashlib.sha256).digest()
    return hmac.compare_digest(mac, b64(good))


token = sign({"sub": "mina", "role": "user"})
head, body, mac = token.split(".")
print("readable:", base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)).decode())
changed = b64(json.dumps({"sub": "mina", "role": "admin"}).encode())
print(valid(token), valid(f"{head}.{changed}.{mac}"))
```

Output:
```text
readable: {"sub": "mina", "role": "user"}
True False
```

Question: An admin removes a user's rights, but the user can still act for ten minutes. The system uses JWTs. Why?
Answer: Services trust the signed data in the token and do not look up the current rights, so the old rights last until the token expires. Use short lifetimes, and for sensitive actions check the current state.

## Signing in through another service
With OAuth 2.0, a user lets your application act for them at another service without giving you their password. OpenID Connect adds a standard way to learn who the user is. In the authorization code flow, the browser goes to the service, the user agrees, and the browser returns with a short-lived code. Your application exchanges the code for tokens in a direct call. PKCE protects the exchange. You make a random secret, send only its hash at the start, and show the secret at the end, so a stolen code is useless alone. The `state` value ties the answer to the browser that began, and stops an attacker from putting their login into your user's browser. Register exact return addresses, or a code may be sent to another place.

```python
import base64, hashlib


def challenge(verifier):
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


# In real code the verifier is random and new for each login.
verifier = "example-verifier-" + "x" * 30
sent_at_start = challenge(verifier)

print("own verifier accepted:", challenge(verifier) == sent_at_start)
print("guess accepted:", challenge("something else") == sent_at_start)
```

Output:
```text
own verifier accepted: True
guess accepted: False
```

Question: An attacker steals the authorization code from a redirect. How does PKCE stop them from using it?
Answer: The exchange also needs the original random verifier, and only its hash was sent at the start. The attacker has the code but not the verifier, so the service refuses to give tokens.
