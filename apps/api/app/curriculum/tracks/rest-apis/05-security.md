---
title: Security
level: intermediate
---

## API keys, sessions and tokens
Every request must answer one question first: who is calling? Because REST is stateless, the proof comes with **each** request. This lesson compares the kinds of proof. All of them need HTTPS, since anyone who can read the request can copy the proof.

### Where the proof goes

The usual place is the header `Authorization`:

```http
GET /v1/me/orders HTTP/1.1
Host: api.example.com
Authorization: Bearer 3f9a0c...
```

**Bearer** means "whoever carries this". Like cash, it works for the finder too. Never put it into the address. Addresses are written into logs, browser histories and the `Referer` header.

### API keys

An **API key** is a long random text that belongs to a program or a customer, not to a person. It fits calls from server to server.

```python
import hashlib
import hmac
import secrets

stored = {}


def create_key(client):
    key = "shop_live_" + secrets.token_urlsafe(32)
    stored[key[:16]] = (client, hashlib.sha256(key.encode()).hexdigest())
    return key


def find_client(key):
    client, digest = stored.get(key[:16], (None, ""))
    given = hashlib.sha256(key.encode()).hexdigest()
    return client if hmac.compare_digest(given, digest) else None


key = create_key("partner-a")
print(find_client(key), find_client(key + "x"), find_client("guess"))
print(key in str(stored))
```

Output:
```text
partner-a None None
False
```

- Show the key **once**, and store only its hash. If the database leaks, the keys are still safe. A fast hash such as SHA-256 is fine here, unlike for passwords, because a key with 256 random bits cannot be guessed.
- The prefix makes the key recognizable. Tools that search code for leaked keys can find it, and people see whether it is for test or live use.
- Allow **two keys at a time** per client. Then they can change to a new one without a break.
- Give each key only the rights that it needs, and note when it was last used.

A key in a mobile app or a web page is public. Everybody can unpack the app. Such clients need a login of the user.

### Sessions

After a login, the server stores a session and gives the browser a random id in a cookie. The browser sends it back by itself. The server can end the session at any time by deleting it.

Because the browser sends the cookie **by itself**, also when another site starts the request, you need protection against **CSRF**, cross-site request forgery. Set `SameSite=Lax` or `Strict`, and check a token or the `Origin` header for changes. `HttpOnly` hides the cookie from scripts, and `Secure` sends it only over HTTPS.

For a web page and an API that belong together, this is the best choice, although people call it old-fashioned.

### Signed tokens

A **JWT**, JSON Web Token, carries its content with it: who the user is, for whom the token is meant and when it ends. The server that issued it has signed it. Any service that knows the key can check it **without asking** a database.

```json
{
  "iss": "https://login.example.com",
  "aud": "https://api.example.com",
  "sub": "user-5",
  "scope": "orders:read orders:write",
  "exp": 1900000000
}
```

A service must check all of these: the signature with a **fixed** algorithm, `exp` (the end), `iss` (the issuer) and `aud` (the audience). If you forget `aud`, a token that was made for another service of your company opens yours too.

The content is readable by everybody, since it is only encoded. And a signed token works until it ends. You cannot take it back without looking something up again, and then the main advantage is gone. So keep it short, about 5 to 15 minutes, and give the client a **refresh token** that is stored on the server and can be deleted.

There are two kinds of signature. With HS256, the same secret signs and checks, so every service that can check could also forge. With RS256 or ES256, the login service signs with a private key, and all others check with the public one. Use this kind when there is more than one service.

### Comparison

| Question | API key | Session cookie | JWT |
|---|---|---|---|
| Stands for | a program | a user in a browser | a user or a program |
| Lookup for each request | yes | yes | no |
| Can be ended at once | yes | yes | no, only when it ends |
| Needs CSRF protection | no | yes | no, if sent in a header |
| Good for | server to server | website with its own API | many services, one login |

### Stronger than bearer

For very sensitive calls, the proof is tied to the sender, so that a stolen token is useless. With **mutual TLS**, the client also has a certificate. With **signed requests**, the client signs the method, the address, the body and the time with a secret that is never sent. A copied request then works only for a short time, or not at all.

### When things leak

Assume that a key will end up in a public repository one day. Have a way to block it within a minute, a log that shows what it did, and a scanner that looks for keys in your code. Never write tokens into logs. Many logging tools can hide the header `Authorization`, but you have to tell them.

### Exercise

A mobile app contains one API key, the same for all users, and sends it together with `X-User-Id: 5`. Describe the attack and the better way.

### Solution

Anyone can unpack the app and read the key. With it, and with any number in `X-User-Id`, they can act as every user. The header is only a claim that nobody checks. Better: the user signs in, the app gets a short access token and a refresh token for **this** user, and the server takes the user only from the checked token. The refresh token is kept in the protected storage of the phone. A key for the app may stay for counting, but it must open nothing.

### Key points

- The proof travels with each request in the `Authorization` header or a cookie, and only over HTTPS.
- Store only the hash of an API key, allow two at a time, and limit the rights.
- Cookies need CSRF protection, `HttpOnly`, `Secure` and `SameSite`.
- A JWT is checked without a lookup but cannot be taken back. Keep it short, and check issuer, audience and end.

### Questions

Question: What is the advantage and the price of a JWT compared with a session?
Answer: Any service can check the signature without a shared store. The price is that a token cannot be ended before its time without a lookup, and its content may be out of date. Short lifetimes with a stored refresh token are the usual compromise.

Question: Why may an API key be hashed with SHA-256, but not a password?
Answer: The key is long and random, so nobody can guess it, however fast the hash is. People choose passwords that are short and known, so a slow function such as Argon2 must make each guess expensive.

Question: Why does a cookie need CSRF protection and a bearer header does not?
Answer: The browser adds cookies to requests on its own, also when a foreign page causes them. A header must be set by the page's own script, which a foreign page cannot do for your site without your permission through CORS.

Question: Can you put an API key into a single page application?
Answer: No, everything in the page can be read by its visitors. Let users sign in, or call the foreign API from your own server, which keeps the key.

## OAuth 2 and OpenID Connect
A printing service wants to print photos from your cloud storage. In the old days, you gave it your password. Then it could do everything, forever. **OAuth 2** solves this. You give a program limited access to your data without giving it your password.

### The parts

- The **resource owner**: you.
- The **client**: the program that wants access, the printing service.
- The **authorization server**: checks who you are, asks you, and issues tokens.
- The **resource server**: the API with the data.

The client ends up with an **access token** that carries **scopes**, for example `photos:read`. A scope limits what the program may do. It can never do more than you may do yourself.

### The authorization code flow

```text
1. App       -> browser:  go to the login server, with client_id, scope,
                          redirect_uri, state, code_challenge
2. User      -> login server: signs in and agrees
3. Login     -> browser:  back to the redirect_uri with ?code=...&state=...
4. App       -> login server: code + code_verifier (+ client secret)
5. Login     -> app:      access token, refresh token
6. App       -> API:      Authorization: Bearer <access token>
```

Why the detour with the **code**? The way through the browser is not safe enough for a token, because addresses end up in histories and logs. The code is worthless alone. It is exchanged directly between the app and the login server, only once, and within a minute or so.

- **state** is a random value that the app checks when the user comes back. It proves that this answer belongs to a login that the app itself started.
- **redirect_uri** must match exactly one address that was registered before. Otherwise an attacker could have the code sent to a place of their own.
- **PKCE** (say "pixy") protects the code. The app invents a secret, the **verifier**, and sends only its hash at the start. In step 4 it shows the verifier. A thief who caught the code does not have it.

```python
import base64
import hashlib


def challenge(verifier):
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


verifier = "a-long-random-text-that-stays-in-the-app-until-step-4"
sent_first = challenge(verifier)
print(len(sent_first))
print("app:  ", challenge(verifier) == sent_first)
print("thief:", challenge("something else") == sent_first)
```

Output:
```text
43
app:   True
thief: False
```

Phone apps and pages in the browser cannot keep a **client secret**, since anyone can read their code. They are **public clients** and rely on PKCE. Programs on a server, **confidential clients**, use a secret and PKCE together.

### Other flows

| Flow | For |
|---|---|
| authorization code with PKCE | all apps with a user |
| client credentials | server to server, without a user |
| device code | a television: the user types a code on the phone |
| refresh token | a new access token without a new login |

Two older ones should not be used any more. The **implicit** flow sent the token through the address. The **password** flow gave the user's password to the app, which is exactly what OAuth wanted to end.

### Refresh tokens

An access token lives for minutes. The refresh token lives for weeks and gets new ones. It is worth more, so it goes only to the login server, never to the API. For public clients, the server should give a **new** refresh token at each use and end the old one. If an old one is used again, somebody has copied it, and the server ends the whole family.

### OpenID Connect

OAuth is about **access**, not about **who** the user is. "This program may read photos" does not say who has signed in. **OpenID Connect** (OIDC) adds a small layer for that. If the scope contains `openid`, the app also gets an **ID token**, a JWT with the user's id, name or email.

- The **ID token** is for the **app**: "Mina has signed in."
- The **access token** is for the **API**: "The bearer may read orders."

Do not send the ID token to an API. And an app should not look into the access token. It is not addressed to the app, and its form may change.

"Sign in with ..." buttons are OIDC. Use the pair of `iss` and `sub` as the key for the user in your database, not the email. Emails change and can be given to another person.

### What your API does

As a resource server, you check for each request: the signature with the public keys of the login server, the end, the issuer, the audience, and the scope for this endpoint. Then come your own rules: does this order belong to the user? A scope `orders:read` does not mean all orders in the world.

If the scope is missing, answer 403. If the token is wrong or old, 401 with `WWW-Authenticate: Bearer error="invalid_token"`.

Load the public keys from the address that the login server publishes, and cache them. The token names its key with `kid`. If you do not know it, load the list again, but not more often than every few minutes.

### Build or use?

Do not write your own login server. The details, such as redirects, key changes and stolen tokens, are hard to get right. Use a proven product or service, and a well-known library in the app.

### Exercise

For each case, choose a flow: 1. a phone app of your own company, 2. a nightly job that reads orders from another team's API, 3. an app on a smart television, 4. a website, rendered on your server, that offers "Sign in with your company account".

### Solution

1. Authorization code with PKCE, as a public client. It is your own app, but the password should still be typed only at the login server. 2. Client credentials, since there is no user. 3. The device code flow. 4. Authorization code with PKCE and a client secret, with the scope `openid`. Your server then starts its own session with a cookie, and the browser never sees a token.

### Key points

- OAuth gives a program limited access without the user's password.
- The code flow with PKCE is right for nearly every app with a user.
- OAuth answers "what may this program do", and OpenID Connect answers "who has signed in".
- The API checks signature, issuer, audience, end and scope, and then its own rules.

### Questions

Question: What is the difference between OAuth 2 and OpenID Connect?
Answer: OAuth 2 is about access: a program gets a token to use an API for the user. It does not say who the user is. OpenID Connect adds an ID token with the user's identity, which is what a login needs.

Question: What does PKCE protect against?
Answer: Against a stolen authorization code. The app sends a hash of a secret at the start and the secret itself when it exchanges the code. Someone who caught the code on the way does not know the secret and gets no token.

Question: Which flow do you use between two servers without a user?
Answer: Client credentials. The service signs in with its own id and secret or key and gets a token for itself, with only the scopes that it needs.

Question: The token has the scope orders:read. May the caller read order 17?
Answer: Not automatically. The scope says that the program may read orders for this user. The API must still check that order 17 belongs to the user or that the user has the right in another way.

## Authorization and the common holes of APIs
Most successful attacks on APIs need no clever trick. The attacker signs in as a normal user and changes a number in the address. This lesson goes through the holes that appear again and again, and the habits that close them.

### Check every object

```python
orders = {
    "17": {"owner": "mina", "total": "24.90", "margin": "7.10"},
    "18": {"owner": "omar", "total": "9.00", "margin": "2.00"},
}
PUBLIC = ("total",)


def get_order(user, order_id):
    if user is None:
        return 401, None
    order = orders.get(order_id)
    allowed = order and (order["owner"] == user["name"] or user["role"] == "clerk")
    if not allowed:
        return 404, None
    fields = order if user["role"] == "clerk" else {k: order[k] for k in PUBLIC}
    return 200, fields


mina = {"name": "mina", "role": "customer"}
clerk = {"name": "ada", "role": "clerk"}
print(get_order(None, "17"))
print(get_order(mina, "17"))
print(get_order(mina, "18"))
print(get_order(clerk, "18"))
```

Output:
```text
(401, None)
(200, {'total': '24.90'})
(404, None)
(200, {'owner': 'omar', 'total': '9.00', 'margin': '2.00'})
```

There are three levels, and each can be forgotten.

1. **The object.** May this user touch order 18? Missing this is called **broken object level authorization**, BOLA, and it leads the lists of API risks. The check belongs to every endpoint that takes an id, also in the body: `{"account_id": "99"}`.
2. **The field.** Mina may see the total but not the margin, and she may not set the status. Forgetting this in answers is excessive data exposure, and in requests it is mass assignment.
3. **The function.** May this role call this endpoint at all? `/admin/users` hidden in the documentation is not protected.

Put the check where nobody can go around it. The best place is the data access itself: every query for orders gets the user as a parameter.

### Models of rights

- **RBAC**, role based: the user has the role clerk, and clerks may refund. Simple and clear. It fails when each customer wants another role.
- **ABAC**, attribute based: rules over properties, such as "clerks of the same region, below 500 euros". Strong, and harder to follow.
- **ReBAC**, relationship based: "editors of the folder may edit the documents in it". This fits sharing and groups.

Whichever you use, refuse by default. A new endpoint without a rule should be closed, not open.

### Input is hostile

- **Injection.** A value from outside must never become part of a command. Use bound parameters for SQL, and never build shell commands from input.
- **Size and depth.** Limit the body, the length of texts, the number of items and the nesting of JSON. Otherwise one request can use up the memory.
- **Slow patterns.** Some regular expressions need years for certain texts. Limit the length first.
- **Addresses.** If your server loads an address that a user gives, for a picture or a webhook, an attacker names an inner one, such as the metadata service of the cloud, which hands out keys. This is **SSRF**, server-side request forgery. Allow only `https` and outer addresses. Check the address after the name was resolved, and connect to exactly that one. Do not follow redirects without the same check.
- **File names.** `../../etc/passwd` is a classic. Make your own names.

### CORS in one minute

A browser lets a page read answers only from its own **origin** (scheme, host and port). With **CORS** headers, an API allows other origins:

```http
Access-Control-Allow-Origin: https://shop.example.com
Access-Control-Allow-Methods: GET, POST, PATCH, DELETE
Access-Control-Allow-Headers: Authorization, Content-Type
Access-Control-Max-Age: 600
```

For everything beyond simple requests, the browser first asks with OPTIONS, the **preflight**. The answer may be stored for the time in `Max-Age`.

CORS does not protect the API. curl and servers ignore it. It loosens a protection of the browser. So list the origins that you know. Do not send back whatever origin asks, above all not together with `Access-Control-Allow-Credentials: true`. Then every site could read your users' data with their cookies.

### Reveal little

- Error answers without tracebacks and versions.
- 404 instead of 403 for private things.
- The same answer and the same time for unknown users and wrong passwords.
- No list of all users through a search that anyone may call.

### Business holes

Some attacks use the API exactly as it was built, only a thousand times: buying all tickets, trying every voucher code, writing to all users. No scanner finds them. For each sensitive flow, ask what happens if someone runs it by a program, and add limits, delays or a check for people.

### Know what is running

Old versions and forgotten test systems are popular with attackers: `/v1` without the check that was added in `/v2`, or a test server with real data. Keep a list of all APIs, and switch off what is not needed.

### Exercise

`POST /v1/transfers` takes `{"from_account": "A1", "to_account": "B7", "amount": "50.00"}` with a valid token. List what the server must check, in a sensible order.

### Solution

1. The token: signature, end, audience, and the scope for transfers. 2. The form: known fields, amount above zero with at most two decimals, limits. 3. `from_account` belongs to the caller, or the caller has a written right for it. If not, 404. 4. `to_account` exists. Do not tell whose it is. 5. The limits per day, and a second factor for large sums. 6. The idempotency key. 7. The balance, checked and changed in one transaction with a lock. 8. An entry in the audit log. The dangerous one is 3. Without it, everything looks secure, and anyone can empty any account.

### Key points

- Check the object, the fields and the function, for every endpoint, also for ids in the body.
- Refuse by default, and build the check into the data access.
- Treat every value from outside as hostile: size, form, addresses, names.
- CORS controls browsers. It is no protection against other programs.

### Questions

Question: What is broken object level authorization? Give an example.
Answer: The API checks that the caller is signed in, but not that the requested object belongs to them. Example: /invoices/1001 returns any invoice, so a user changes the number and reads others. The query must include the owner.

Question: How do you prevent SSRF in an API that calls webhook addresses of customers?
Answer: Allow only https, resolve the name and refuse private and local addresses, connect to the checked address, and do not follow redirects without the same check. Best, send these calls from a separate network that cannot reach internal systems.

Question: Does CORS protect your API from attackers?
Answer: No. It only tells browsers which foreign pages may read answers. Other programs ignore it. It matters that you do not open it too far, since then foreign pages could read data with a visitor's cookies.

Question: What is the difference between RBAC and ABAC?
Answer: RBAC gives rights to roles, and users have roles. ABAC decides by properties of the user, the object and the situation, such as region, amount or time. RBAC is easier to understand, and ABAC can express finer rules.
