---
title: OAuth, OpenID Connect and API security
level: advanced
---

## OAuth 2 and the authorization code flow
A printing service offers to print pictures from your photo account. In the past, such services asked for your photo password. Then they could do **everything** in your account, forever, and you could stop them only by changing the password. **OAuth 2** solves this: the photo service asks you, and gives the printing service a limited key.

### Who is who

| Role | In the example |
|---|---|
| resource owner | you |
| client | the printing service |
| authorization server | the login and consent page of the photo service |
| resource server | the API with your pictures |

The key is an **access token**. It has a limited **scope**, such as "read pictures", and a limited lifetime. The client never sees your password.

### The flow

The **authorization code flow** is the right one for web applications, mobile apps and single-page applications:

```text
1  client   -> browser: go to the authorization server
              (client_id, redirect_uri, scope, state, code_challenge)
2  user     logs in there and agrees
3  server   -> browser: go back to redirect_uri with ?code=...&state=...
4  client   -> server, directly: code + code_verifier (+ client secret)
5  server   -> client: access token (and a refresh token)
6  client   -> API: Authorization: Bearer <access token>
```

Why this detour with a code? The answer in step 3 passes through the browser, where it can end up in the history, in logs or with other apps. The code is short-lived and usable once, and it alone is worth nothing. The valuable tokens travel only in the direct call of step 4.

### PKCE

What if somebody steals the code anyway, for example another app on the phone that listens for the same address? **PKCE** (say "pixy") binds the code to the client that started:

```python
import base64
import hashlib


def challenge(verifier):
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


# In real code: verifier = secrets.token_urlsafe(48), new for each login.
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

At the start, the client sends only the hash of a random secret, the **challenge**. At the exchange, it sends the secret itself, the **verifier**. The server calculates the hash and compares. A thief has the code but not the verifier. Use PKCE always, also for server applications that have a client secret.

### state

The `state` value ties the answer to the browser that began. The client creates a random value, stores it in the user's session, and compares it at the return. Without it, an attacker can start a login with **their own** account, stop before the last step, and send the victim the link with the code. The victim's account in the client would then be connected to the attacker's account at the other service. That is a form of request forgery.

### Exact return addresses

The authorization server must compare `redirect_uri` with registered addresses **letter by letter**. If it accepts everything that begins with `https://print.example.com/`, and there is an open redirect on that site, the code can be sent on to a foreign page.

```python
REGISTERED = {"print-app": {"https://print.example.com/callback"}}


def valid_redirect(client, address):
    return address in REGISTERED.get(client, set())


for address in [
    "https://print.example.com/callback",
    "https://print.example.com/callback/../out?to=https://evil.example.net",
    "https://print.example.com.evil.example.net/callback",
]:
    print(valid_redirect("print-app", address))
```

Output:
```text
True
False
False
```

An **open redirect** is a function such as `/out?to=...` that sends the browser to any address. Alone it is a small problem, useful for phishing. In combination with OAuth it becomes a serious one. Allow only paths of your own site or a fixed list.

### Other flows

| Flow | Use |
|---|---|
| authorization code with PKCE | everything with a user |
| client credentials | a service calls another, without a user |
| device code | devices without a keyboard: a TV shows a code to enter on the phone |
| implicit | outdated, tokens in the address |
| password | outdated, the client sees the password |

Newer recommendations, collected under the name OAuth 2.1, drop the last two.

### Keep tokens safe

- Send tokens only over HTTPS, in the header, never in the address.
- Store them on the server, encrypted, not in the browser if you can avoid it.
- Ask for the smallest scope.
- Rotate refresh tokens, and notice when an old one is used again.
- Offer users a page to withdraw permissions.

### Exercise

A single-page application keeps its client secret in the JavaScript code, "because the token request needs it". What is wrong, and how does the flow work without it?

### Solution

Everybody can read the code of the page, so the value is no secret, and anyone can pretend to be this client. Applications that run at the user's side are **public clients** and have no secret. They use the code flow with PKCE, where the one-time verifier takes over the proof. Even better is a small server part that does the exchange, keeps the tokens, and gives the browser only a session cookie. Replace the published secret at once.

### Key points

- OAuth 2 gives an application limited access without the user's password.
- The code travels through the browser, and the tokens only in a direct call.
- PKCE makes a stolen code useless, and `state` binds the answer to the browser that began.
- Return addresses are compared exactly with registered ones.
- Public clients have no secret, and the implicit and password flows are outdated.

### Questions

Question: An attacker steals the authorization code from a redirect. How does PKCE stop them from using it?
Answer: The exchange also needs the original random verifier, and only its hash was sent at the start. The attacker has the code but not the verifier, so the server refuses to give tokens.

Question: What is the state parameter for?
Answer: It is a random value that the client stores in the user's session and expects back. It proves that the answer belongs to a login that this browser started. Without it, an attacker could make a victim complete a login with the attacker's code.

Question: Why does the authorization server return a code and not the token directly?
Answer: The redirect goes through the browser, where addresses are visible in the history, logs and other apps. A short-lived, one-time code is of little value there. The token is fetched in a direct call that also proves the client by a secret or the PKCE verifier.

Question: Which flow do you use between two backend services without a user?
Answer: Client credentials. The service authenticates itself with its secret or, better, with a signed assertion or certificate, and gets a token with the scopes it needs. There is no user and no redirect.

## Sign in with OpenID Connect
"Sign in with ..." buttons use the same redirects as OAuth, but the question is another one. OAuth answers "may this application do something for the user?". It does not say **who** the user is. **OpenID Connect**, OIDC, adds exactly this on top of OAuth.

### Why an access token is no proof of identity

Suppose your application takes an access token from the browser, asks the provider "whose token is this?", and logs that person in. An operator of another application, where the same person is also registered, has such a token too and can use it at your site. The token was never made for you. An access token is a key for an API, like a key card: it opens a door and says nothing about who holds it.

### The ID token

With OIDC, the client asks for the scope `openid` and gets an **ID token** in addition: a signed JWT made for **this** client, with statements about the login:

```json
{
  "iss": "https://login.example.com",
  "sub": "user-5521",
  "aud": "shop-app",
  "exp": 1767225600,
  "iat": 1767222000,
  "nonce": "EXAMPLE-RANDOM-VALUE",
  "email": "mina@example.com",
  "email_verified": true
}
```

The client must check:

1. the signature, with the public keys that the provider offers
2. `iss`, the expected provider
3. `aud`, its own client id
4. `exp`, not expired
5. `nonce`, the random value that it sent at the start. It prevents that an old ID token is used again.

```python
def check_claims(claims, issuer, client, nonce, now):
    problems = []
    if claims.get("iss") != issuer:
        problems.append("wrong issuer")
    audience = claims.get("aud")
    if client not in (audience if isinstance(audience, list) else [audience]):
        problems.append("not for this client")
    if claims.get("exp", 0) <= now:
        problems.append("expired")
    if claims.get("nonce") != nonce:
        problems.append("nonce does not match")
    return problems


claims = {"iss": "https://login.example.com", "sub": "24", "aud": "game",
          "exp": 2000, "nonce": "abc"}
print(check_claims(claims, "https://login.example.com", "shop", "xyz", 1000))
print(check_claims(claims, "https://login.example.com", "game", "abc", 1000))
```

Output:
```text
['not for this client', 'nonce does not match']
[]
```

Use a certified library for the whole process. The function only shows what the library must do, so that you can check its settings.

### Find the settings automatically

Each provider offers a document at `/.well-known/openid-configuration` below its address. It lists the addresses for login, token exchange and keys. Libraries need only the provider's address. Providers change their signing keys from time to time, so load the keys from there, keep them for some hours, and load again when an unknown `kid` appears.

### Whom do you log in?

The user's stable identity is the pair of `iss` and `sub`. **Not the email address.** Addresses change, and companies give them to new employees. Store `iss` and `sub` in your user table.

A dangerous shortcut is to connect accounts automatically when the email address is the same. If a provider does not check addresses, an attacker registers there with the victim's address and gets the existing account in your shop. Connect only if `email_verified` is true **and** you trust this provider to check, or ask the user to log in to the existing account first.

### After the login

The ID token has done its job when the login is finished. Create your **own** session with a cookie, as in the lesson about sessions. Do not send the ID token with each request to your API. For calls to an API there is the access token.

Logout has two levels: ending your own session, and ending the one at the provider. If a user logs out of your application on a shared computer and the provider's session goes on, the next click on "sign in" lets anybody in without a password. Decide what fits, and say it clearly in the page.

### OIDC, OAuth, SAML

| Standard | Purpose | Format |
|---|---|---|
| OAuth 2 | access to an API | any access token |
| OpenID Connect | login | ID token as JWT |
| SAML 2 | login, mostly in large companies | signed XML |

SAML does the same job as OIDC with older technology. If a customer demands it, use a mature library, because signatures in XML are hard to check correctly. **Single sign-on**, SSO, is the general idea: one login for many applications. **SCIM** is a related standard for creating and removing accounts automatically, so that a person who leaves the company loses access everywhere.

### Is this safer than your own login?

Usually yes. You store no passwords, and large providers have good protection, a second factor and passkeys. The price: you depend on the provider, and if someone takes over the provider account, they have access to yours too. Offer a second way in for administrators, well protected.

### Exercise

An application receives the ID token in the browser, decodes it with JavaScript, and sends only the email address to its own server, which then creates a session. Describe the attack and the right way.

### Solution

The server believes an address that the browser sends. Anybody can call this endpoint with any address and is logged in as that person. The check in the browser is worthless, because the attacker does not use it. Right: the server does the code exchange itself, checks the ID token with all five points, and takes `iss` and `sub` from it. If the front end must send something, it sends the code or the complete ID token, and the server checks it.

### Key points

- OAuth is about access, and OpenID Connect adds identity with an ID token.
- An access token does not prove to your application who the user is.
- Check signature, issuer, audience, expiry and nonce of the ID token.
- Identify users by `iss` and `sub`, not by email address.
- After the login, create your own session.

### Questions

Question: What is the difference between OAuth 2 and OpenID Connect?
Answer: OAuth 2 gives an application limited access to an API on behalf of a user. OpenID Connect is a layer on top that tells the application who the user is, with a signed ID token. For a login, use OpenID Connect and not a bare access token.

Question: Why should you not use the email address as the user's identity?
Answer: It can change, and it can be given to another person later. Some providers do not verify it, so an attacker could claim a foreign address. The combination of issuer and subject is stable and unique.

Question: What is the difference between an ID token and an access token?
Answer: The ID token is made for the client and describes the login: who, when, by whom. The access token is made for an API and grants rights. The client should not look into the access token, and the API should not accept ID tokens.

Question: What does the nonce in OpenID Connect protect against?
Answer: It ties the ID token to one login attempt. The client sends a random value at the start and expects it in the token. If somebody injects an old or stolen ID token, the value does not match, and the login is refused.

## Secure an API
Modern applications are mostly an API with several clients: a web page, a phone app, partners. The page may hide something, but the API shows it to everyone who looks. The OWASP foundation has a separate list for APIs, and its most important entries are about missing permission checks. You know the check for objects and functions. This lesson adds what is special about APIs.

### Give out only what is needed

```python
from dataclasses import asdict, dataclass


@dataclass
class User:
    id: int
    name: str
    email: str
    password_hash: str
    is_admin: bool


def public_view(user):
    return {"id": user.id, "name": user.name}


user = User(7, "Mina", "mina@example.com", "scrypt$...", False)
print(sorted(asdict(user)))
print(public_view(user))
```

Output:
```text
['email', 'id', 'is_admin', 'name', 'password_hash']
{'id': 7, 'name': 'Mina'}
```

Returning the whole database object is comfortable, and one day somebody adds a secret column. "The front end filters it" is no answer, since everybody can read the raw response. Define the fields of each response explicitly. In FastAPI, that is a `response_model`.

### Take in only what is allowed

The other direction is **mass assignment**: the program copies all fields of the request into the object.

```python
from pydantic import BaseModel, ConfigDict, ValidationError

record = {"name": "Mina", "city": "Pune", "is_admin": False}


def update_unsafe(record, sent):
    return {**record, **sent}


class ProfileChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = None
    city: str | None = None


def update(record, sent):
    change = ProfileChange.model_validate(sent)
    return {**record, **change.model_dump(exclude_unset=True)}


sent = {"city": "Goa", "is_admin": True}
print(update_unsafe(record, sent)["is_admin"])
print(update(record, {"city": "Goa"}))
try:
    update(record, sent)
except ValidationError as error:
    print(error.errors()[0]["loc"], error.errors()[0]["type"])
```

Output:
```text
True
{'name': 'Mina', 'city': 'Goa', 'is_admin': False}
('is_admin',) extra_forbidden
```

A model for input is a list of what this caller may change. Often you need different models for users and admins.

### Errors that say little

An error message for the client should help the client and nobody else. A stack trace shows paths, versions and SQL. Return a general text and a number, and write the details into the log under the same number:

```json
{ "error": "internal error", "id": "a1f3" }
```

Switch off debug mode in production. The debug pages of some frameworks even allow running code.

And handle errors **safely**: if the permission service does not answer, the answer is "no", not "let it pass this time". An `except: pass` around a security check is one of the worst lines that you can write.

### API keys

For access by programs, a long random key is common. Treat it like a password: store only a hash, show it once, give it a name, rights and an end date, and allow two active keys, so that a customer can change without a break. A recognizable beginning such as `shop_live_` helps scanners to find leaked keys in code. A key identifies a **program**, not a person.

### Webhooks: is this call genuine?

If a payment service calls your address to say "paid", anybody else can do the same. So such calls are signed: the sender calculates an HMAC over time and content with a shared secret.

```python
import hashlib
import hmac

SECRET = b"example only"


def signature(timestamp, body):
    message = str(timestamp).encode() + b"." + body
    return hmac.new(SECRET, message, hashlib.sha256).hexdigest()


def genuine(timestamp, body, sent, now):
    fresh = abs(now - timestamp) <= 300
    return fresh and hmac.compare_digest(signature(timestamp, body), sent)


body = b'{"order": 81, "status": "paid"}'
sent = signature(1000, body)
print(genuine(1000, body, sent, now=1010))
print(genuine(1000, body.replace(b"81", b"82"), sent, now=1010))
print(genuine(1000, body, sent, now=9000))
```

Output:
```text
True
False
False
```

Check the **raw bytes** of the request, before any parsing, since spaces and order matter. The time limits **replay**: sending a recorded genuine call again. Within the five minutes, a repetition is still possible, so remember the ids of handled events. Then ask the payment service for the state of the order, before you deliver something expensive.

### GraphQL

With GraphQL, the client decides what it wants. That brings its own questions:

- Permissions belong at each **field and object**, not only at the entrance.
- Queries can be nested deeply, `friends { friends { friends ...`. Limit depth and calculated cost.
- Many operations in one request can go around a limit for login attempts. Count operations, not requests.
- Switch off the schema's self-description for the public if it is not needed. It is no protection, only less help.

### Forgotten parts

`/api/v1/` is replaced by `/api/v2/`, but still runs, without the new checks. Test systems with real data have simple passwords. Keep a list of all APIs, versions and hosts, describe them in an OpenAPI file, and switch off old ones with a date.

### Exercise

`GET /api/users/7` returns name, email, phone and date of birth. The app shows only the name. Several people say: "nobody sees the rest". Write what you would change on the API, and for whom.

### Solution

Everybody who calls the address sees everything. Define two responses: a public one with `id` and `name`, and a private one with contact data, which only the user themselves and support staff get. Choose on the server by the caller's right. Date of birth should be returned only if a function needs it. If it is used only for an age check, return `is_adult` in its place. Check the lists, search results and exports as well, since they often contain the same large object.

### Key points

- Define the fields of every response and every request explicitly.
- Mass assignment lets clients set fields such as `is_admin`. Forbid unknown fields.
- Give clients short error messages, log the details, and deny when a check fails to run.
- Verify webhooks with an HMAC over the raw body and a timestamp, and ignore repeated events.
- Keep a list of all API versions, and switch off old ones.

### Questions

Question: What is mass assignment?
Answer: The server copies all fields of a request into an object, so a client can set fields that it should not, such as role or price. Prevent it with an explicit model of allowed fields per operation, and refuse unknown ones.

Question: How do you verify that a webhook really comes from the payment provider?
Answer: Calculate the HMAC over the timestamp and the raw body with the shared secret and compare it in constant time with the signature in the header. Refuse old timestamps, and remember event ids against repetition. Checking the IP address alone is weak.

Question: Why is it a problem when an API returns more fields than the page shows?
Answer: The response is visible to anyone who opens the developer tools or calls the API directly. Hidden fields such as emails or hashes leak. The server must select the fields for this caller. It also protects against columns that are added later.

Question: Which additional risks does GraphQL bring?
Answer: Clients shape the queries, so permissions must be checked per field and object. Deeply nested or repeated queries can overload the server, so depth and cost need limits. And several operations in one request can bypass limits that count only requests.

## Rate limits and abuse
Not every attack breaks something open. Some simply use a normal function too often: a thousand login attempts, a million search queries, ten thousand sent SMS at your cost. **Rate limiting** sets how often a caller may do something.

### Four common methods

| Method | Idea | Property |
|---|---|---|
| fixed window | count per minute, start again at zero | simple, allows a double peak at the border |
| sliding window | count over the last 60 seconds | exact, needs more memory |
| token bucket | tokens refill steadily, each call takes one | allows short bursts |
| leaky bucket | a queue that empties at a fixed speed | smooth output |

The sliding window with stored times:

```python
from collections import defaultdict, deque


class SlidingWindow:
    def __init__(self, limit, seconds):
        self.limit, self.seconds = limit, seconds
        self.calls = defaultdict(deque)

    def allow(self, key, now):
        calls = self.calls[key]
        while calls and calls[0] <= now - self.seconds:
            calls.popleft()
        if len(calls) >= self.limit:
            return False, calls[0] + self.seconds - now
        calls.append(now)
        return True, 0


window = SlidingWindow(limit=3, seconds=60)
for now in (0, 10, 50, 55, 61):
    print(now, *window.allow("mina", now))
```

Output:
```text
0 True 0
10 True 0
50 True 0
55 False 5
61 True 0
```

The refused call learns after how many seconds it can try again. Over HTTP, that is status **429** with the header `Retry-After: 5`.

With several servers, the counter must be in a shared store such as Redis, and "count and check" must be one atomic step. Otherwise parallel requests slip through between reading and writing.

### By what do you count?

- **IP address**: works before the login. But thousands of people behind one company or mobile network share an address, and an attacker rents thousands of addresses. With IPv6, count per network (/64), not per single address.
- **Account or API key**: fair and exact, after the login.
- **Target**: attempts per account that is being attacked, SMS per phone number, whoever asks.
- **Everything together**: an upper limit for the whole function protects your bill.

Combine them. If your server is behind a load balancer, the caller's address is in a header such as `X-Forwarded-For`. The client can write this header too. Accept it only from your own proxy, and take the entry that your proxy added.

### Different functions, different limits

A search costs more than reading one article. Set limits by cost and risk:

| Function | Risk | Typical protection |
|---|---|---|
| login | guessing | few per minute and account, growing pauses |
| password reset, SMS | cost, annoyance | few per hour and target |
| search, export, report | load | low number, limited size, queue |
| sign-up | false accounts | confirmation by mail, CAPTCHA if needed |
| reading an API | copying all data | quota per key, monitoring |

### Protect against overload

**Denial of service**, DoS, means that a service stops working for others. If many machines take part, it is distributed, DDoS.

- A flood of data that fills the line must be stopped **before** your server, by a content network or your provider. Your code cannot help.
- **Expensive requests** are the more interesting case for developers. One request that sorts a million rows or parses a huge file is enough. Set limits for body size, number of items, page size, depth and time. Demand pagination with a maximum.
- **Slow clients** keep connections open by sending one byte at a time. Set time limits in the web server.
- Under overload, refuse early and cheaply. A fast 503 is better than an answer after a minute.

```python
def page_size(text, default=20, highest=100):
    try:
        size = int(text)
    except (TypeError, ValueError):
        return default
    return min(max(size, 1), highest)


print(page_size("50"), page_size("1000000"), page_size("-3"), page_size(None))
```

Output:
```text
50 100 1 20
```

### Abuse of the business logic

Some attacks use only permitted functions: use the same voucher in twenty accounts, reserve all seats and never pay, order and cancel in the same second to collect points. No scanner finds this. Go through each function and ask: what if someone does it a thousand times, at the same time, in another order, with a negative number, or with a hundred accounts? Limits per person, short reservations, unique constraints and alerts on unusual patterns help.

### Bots

A CAPTCHA costs every honest user time, excludes some, and is solved by machines and paid people. Use it only when something is suspicious. Better signs are speed, patterns and the reputation of the address. For valuable functions, ask for a confirmed account.

### Exercise

A function sends a login code by SMS: `POST /send-code {"phone": "..."}`. The bill rises by a factor of 50 over the weekend. What has probably happened, and which limits do you set?

### Solution

This is SMS pumping: somebody orders thousands of messages to numbers for which they get a share of the fee, or simply wants to do harm. Limits: per phone number, for example 3 per hour with growing pauses. Per address and per device. Per country prefix, and only countries where you have customers. An upper limit for the whole function per hour with an alarm. Ask for a sign that a person is there before sending. And offer another way, such as an app code or passkey, which costs nothing per login.

### Key points

- A sliding window or token bucket limits how often a caller may do something, and 429 with `Retry-After` tells the caller.
- Count by address, account, target and in total, with atomic counters in a shared store.
- Trust `X-Forwarded-For` only from your own proxy.
- Limit body size, page size, depth and time, because one expensive request can stop a server.
- Think about abuse of permitted functions, which no scanner finds.

### Questions

Question: What is the weakness of a fixed window rate limiter?
Answer: The count starts again at the border of the window. A caller can use the full limit at the end of one minute and again at the start of the next, so twice the limit in a short moment. A sliding window or a token bucket avoids this.

Question: Why is limiting by IP address not enough?
Answer: Many honest users can share one address, for example behind a company network, and are blocked together. Attackers use thousands of addresses. So combine it with limits per account, per target and for the whole function.

Question: Your rate limiter reads X-Forwarded-For. What can go wrong?
Answer: The client can send this header with any value, so each request seems to come from a new address, and the limit has no effect. Only the entry added by your own trusted proxy is reliable. Configure the number of trusted proxies.

Question: How can a single request take down a server, and how do you prevent it?
Answer: By demanding expensive work, such as a page size of a million, a deeply nested query, a slow regular expression or a huge upload. Set maximum values for size, number, depth and time, run heavy jobs through a queue with a limit, and set timeouts for database queries.
