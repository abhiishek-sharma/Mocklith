---
title: Defenses in the browser and on the wire
level: intermediate
---

## Cross-site request forgery
You are logged in to your bank. In another tab, you open a page with cat pictures. It contains an invisible form that points to your bank and is submitted by a script. Your browser adds the bank's cookie to the request, as always. The bank sees a valid session and transfers the money.

This is **cross-site request forgery**, CSRF. The other page cannot read the answer, because of the same-origin policy. It does not need to. The action has happened.

```html
<form action="https://bank.example.com/transfer" method="post">
  <input type="hidden" name="to" value="attacker">
  <input type="hidden" name="amount" value="500">
</form>
<script>document.forms[0].submit()</script>
```

Three conditions must come together: an action that changes something, a login that the browser adds **by itself** (cookies, or basic authentication), and a request whose content the attacker can predict completely.

### Defense 1: SameSite cookies

With `SameSite=Lax`, the browser does not send the cookie with a form or script request that comes from another site. That stops the example above. `Strict` does not send it even when the user follows a link from elsewhere, so the person seems to be logged out at first. Set the attribute yourself. Some browsers treat cookies without it as `Lax`, and others do not.

`Lax` leaves gaps:

- The cookie **is** sent when the user follows a link, which is a GET request. So a GET must never change anything.
- Another subdomain of your own domain counts as the same site.
- Very old browsers ignore the attribute.

### Defense 2: a token

Put a random value into the session and into each form. The server accepts a request only if both match. Another site cannot read your page, so it cannot know the value.

```python
import hmac
import secrets

from flask import Flask, abort, request, session

app = Flask(__name__)
app.secret_key = "example only"


@app.before_request
def check_token():
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    sent = request.form.get("csrf", "") or request.headers.get("X-CSRF", "")
    if not hmac.compare_digest(sent, session.get("csrf", secrets.token_hex())):
        abort(403)


@app.get("/form")
def form():
    session.setdefault("csrf", secrets.token_urlsafe(32))
    return session["csrf"]     # stands for a hidden field in the page


@app.post("/transfer")
def transfer():
    return "done"


client = app.test_client()
token = client.get("/form").text
print(client.post("/transfer", data={"to": "x"}).status_code)
print(client.post("/transfer", data={"to": "x", "csrf": token}).text)
```

Output:
```text
403
done
```

The check runs before **every** changing request, not in each function. If the session has no token yet, the comparison is made with a random value and fails. Most frameworks have this built in, such as Django's `{% csrf_token %}`. Find out whether it is on, and do not switch it off because an error message is in the way.

### Defense 3: look at where the request comes from

Browsers send the header `Origin` with changing requests, and newer ones send `Sec-Fetch-Site` with the values `same-origin`, `same-site`, `cross-site` or `none`. A script cannot change these headers.

```python
def allowed(headers, own="https://app.example.com"):
    site = headers.get("Sec-Fetch-Site")
    if site is not None:
        return site == "same-origin"
    origin = headers.get("Origin")
    return origin == own


print(allowed({"Sec-Fetch-Site": "same-origin"}))
print(allowed({"Sec-Fetch-Site": "cross-site"}))
print(allowed({"Origin": "https://evil.example.net"}))
print(allowed({}))
```

Output:
```text
True
False
False
False
```

This is simple and works for all changing requests with cookies. Requests from other programs, such as a mobile app with a token in a header, do not have these headers and need a separate way.

### Who does not need it

An API that accepts **only** a token in the `Authorization` header has no CSRF problem. The browser does not add this header by itself, and a foreign page does not know the token. As soon as the same API also accepts a cookie, the problem is back.

A JSON body alone is not a protection. A foreign page can send text that looks like JSON with the content type `text/plain`, and a tolerant server reads it. Insist on `application/json`. For this type, the browser first asks for permission, as the next lesson explains.

### CSRF at the login

Login forms need protection too. An attacker can log the victim in to the **attacker's** account. The victim then saves a card or searches for private things there, and the attacker sees it.

### What does not help

- Accepting only POST. The form above is a POST.
- A confirmation page without a token, because the second step can be forged as well.
- Secret addresses.
- HTTPS. It protects the transport, and the request is genuine.

If your page has an XSS weakness, all CSRF defenses fall, because a script in your own page can read the token.

### Exercise

A site has `GET /logout` and `GET /newsletter/unsubscribe?id=5`. Cookies are `SameSite=Lax`. What can an attacker do, and what do you change?

### Solution

A link or a redirect on any page is enough to trigger both, since `Lax` cookies are sent when the user navigates by GET. Being logged out is only annoying. In general, an address that changes something can also be called by accident, for example by a program in the mail system that checks all links. Make both POST requests with a token. The mail for the newsletter links to a page with a button. If one click from the mail must work, use a random, signed value for this one purpose in place of the simple number.

### Key points

- CSRF uses the browser's habit of adding cookies to requests that another site starts.
- Set `SameSite=Lax` or `Strict`, and never change data with GET.
- Add a token per session, or check `Sec-Fetch-Site` and `Origin`, for every changing request.
- APIs that accept only an `Authorization` header are not affected.
- XSS defeats all CSRF protection.

### Questions

Question: Why does a login token in an Authorization header not have the CSRF problem, while a cookie does?
Answer: The browser adds cookies by itself, also to some requests that another site starts. A header must be set by the page's own script, and a foreign page neither knows the token nor may add the header without permission.

Question: Is SameSite=Lax enough against CSRF?
Answer: It stops most cases, since cookies are not sent with foreign POST requests. It does not help when GET requests change data, when an attack comes from another subdomain of the same site, or in very old browsers. So I would add tokens or a check of the origin headers.

Question: How does a CSRF token work?
Answer: The server creates a random value, keeps it with the session and puts it into its own pages. Each changing request must send it back. Another site can make the browser send the cookie, but it cannot read the page to learn the token, so its request is refused.

Question: Does XSS or CSRF do more damage?
Answer: XSS. With CSRF, an attacker can only trigger requests blindly. With XSS, their script runs inside the page, can read answers and tokens, and can do everything that the user can. That is why CSRF tokens do not help against XSS.

## What CORS really controls
A front end at `https://shop.example.com` calls an API at `https://api.example.com`. The console shows a red message about CORS, and many developers copy a line from somewhere that makes it go away. That line is often a security hole. So let us look at what happens.

### The browser asks for permission to read

The same-origin policy forbids scripts to read answers from another origin. **CORS**, cross-origin resource sharing, lets a server **relax** this. In its answer, it names the origins whose scripts may read:

```http
Access-Control-Allow-Origin: https://shop.example.com
Vary: Origin
```

The browser compares this with the page's origin. If it does not fit, the script gets an error. The request was sent and answered in any case.

### Simple requests and preflight

Some requests could always be sent by a plain HTML form: GET, HEAD, and POST with a form or `text/plain` body. They are sent directly. Everything else, for example `PUT`, `DELETE`, a JSON body or an `Authorization` header, was impossible for a foreign page before CORS existed. So for these, the browser first asks with an `OPTIONS` request, the **preflight**:

```http
OPTIONS /orders HTTP/1.1
Origin: https://shop.example.com
Access-Control-Request-Method: POST
Access-Control-Request-Headers: content-type

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: https://shop.example.com
Access-Control-Allow-Methods: POST
Access-Control-Allow-Headers: content-type
Access-Control-Max-Age: 600
Vary: Origin
```

Only if the answer allows it does the real request follow. `Max-Age` lets the browser remember the permission for some minutes.

### Cookies need more

By default, a script's request to another origin carries no cookies. The script must ask for it, with `credentials: "include"`, the cookie must have `SameSite=None` if the site differs, and the server must answer with `Access-Control-Allow-Credentials: true` **and** an exact origin. The star `*` is not allowed together with credentials.

### The dangerous answer

Because the star does not work with cookies, people send back whatever the request says in `Origin`:

```python
def headers_wrong(origin):
    return {"Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true"}


ALLOWED = {"https://shop.example.com", "https://admin.example.com"}


def headers_right(origin):
    result = {"Vary": "Origin"}
    if origin in ALLOWED:
        result["Access-Control-Allow-Origin"] = origin
        result["Access-Control-Allow-Credentials"] = "true"
    return result


evil = "https://evil.example.net"
print(headers_wrong(evil)["Access-Control-Allow-Origin"])
print(headers_right(evil))
print(len(headers_right("https://shop.example.com")))
```

Output:
```text
https://evil.example.net
{'Vary': 'Origin'}
3
```

With the first version, every page in the world may read your users' data with their cookies. The same-origin policy is practically switched off.

Other mistakes of this kind:

- `origin.endswith("example.com")` also fits `https://evilexample.com`.
- `origin.startswith("https://shop.example.com")` also fits `https://shop.example.com.evil.net`.
- Allowing the origin `null`. Sandboxed frames and local files send it, and an attacker can create such a frame.
- Allowing `http://` addresses. Whoever controls the network can then insert a script.
- Forgetting `Vary: Origin`. A cache may then deliver the answer for one origin to another.

Compare complete origins from a list.

### Two misunderstandings

**"CORS protects my API."** No. It only tells **browsers** which scripts may read answers. `curl`, a server or a mobile app ignore it. Simple requests reach your server even if the origin is not allowed. Authentication and access checks are needed in every case.

**"The error must be fixed in the front end."** No. The server that is called must send the headers. The mode `no-cors` in `fetch` does not help either: the request is sent, and the script cannot read the answer.

### Avoid the problem

If the front end and the API have the same origin, there is no CORS at all. Let the web server forward `/api/` to the API. During development, the development server's proxy does the same. That is simpler, saves the preflight, and allows strict cookies.

For a public API without login, `Access-Control-Allow-Origin: *` is fine, since everybody may read the data anyway.

### Exercise

The browser reports: "Response to preflight request doesn't pass access control check: It does not have HTTP ok status." The request is a POST with JSON and an `Authorization` header. The server log shows `OPTIONS /orders 401`. What is wrong?

### Solution

The server demands a login for the preflight. But the browser never sends the `Authorization` header with an `OPTIONS` preflight. It only asks whether it may send it later. So the CORS handling must answer the preflight **before** the authentication check. Most frameworks have a CORS middleware that must be placed first. The answer must also list `authorization` and `content-type` in `Access-Control-Allow-Headers`.

### Key points

- CORS relaxes the same-origin policy for named origins, and the server that is called decides.
- Requests that a plain form could not send are preceded by an `OPTIONS` preflight without credentials.
- Never reflect any origin together with `Allow-Credentials: true`. Compare with a list of full origins.
- CORS does not protect an API, because only browsers follow it.
- Serving front end and API from one origin avoids CORS.

### Questions

Question: A developer says that the API is safe because CORS allows only our own site. What is wrong with that?
Answer: CORS only tells browsers which scripts may read the answers. Any other program can call the API directly, and simple requests reach the server even from other sites. So the API still needs its own authentication and access checks.

Question: When does a browser send a preflight request?
Answer: When a script sends a request to another origin that a plain HTML form could not send: other methods such as PUT, a JSON content type, or additional headers such as Authorization. The browser asks with OPTIONS first and sends the real request only if the server allows it.

Question: Why is it dangerous to copy the Origin header into Access-Control-Allow-Origin?
Answer: Together with Allow-Credentials, every website may then read answers that are made with the user's cookies, such as private data and CSRF tokens. The server must compare the origin with a fixed list and answer with it only if it is known.

Question: Why do you need Vary: Origin?
Answer: The answer depends on the origin of the request. Without this header, a cache could store the answer that names one origin and give it to a page of another. Then permitted pages fail, or wrong permissions are delivered.

## Content Security Policy
Even in a careful team, an XSS weakness slips through one day. A **Content Security Policy**, CSP, is a second line of defense. With a header, the server tells the browser which scripts, styles and other resources may be used in this page. An injected script may then get into the page, but the browser refuses to run it.

```http
Content-Security-Policy:
  default-src 'self';
  img-src 'self' https://img.example.com;
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

The header is sent as one line. It is broken here only for reading. It says: everything only from the own origin, pictures also from one other host, no plugins, no `<base>` tag, and nobody may put this page into a frame.

### The most important directives

| Directive | Controls |
|---|---|
| `default-src` | the rule for all kinds of resources without their own |
| `script-src` | scripts |
| `style-src` | styles |
| `img-src`, `font-src`, `media-src` | pictures, fonts, sound and video |
| `connect-src` | where `fetch`, WebSocket and similar may connect |
| `form-action` | where forms may be sent |
| `frame-src` | what this page may embed |
| `frame-ancestors` | who may embed this page |
| `base-uri` | the `<base>` tag, which changes all relative addresses |
| `object-src` | old plugins |

`form-action`, `frame-ancestors` and `base-uri` do not fall back to `default-src`. State them yourself.

### Inline scripts are the core

As soon as a `script-src` or `default-src` exists, the browser refuses **inline** code: `<script>...</script>` in the page, `onclick="..."` and `javascript:` addresses. That is exactly what most injections need. Many pages, however, have their own inline scripts. People then add `'unsafe-inline'`, and the protection is gone.

The right way is a **nonce**: a random value, new for each answer, that stands in the header and at each of your own scripts.

```python
import secrets

from flask import Flask, g, render_template_string

app = Flask(__name__)

PAGE = """<script nonce="{{ g.nonce }}">start()</script>
<p>{{ comment|safe }}</p>"""


@app.before_request
def make_nonce():
    g.nonce = secrets.token_urlsafe(16)


@app.after_request
def add_policy(response):
    response.headers["Content-Security-Policy"] = (
        f"script-src 'nonce-{g.nonce}' 'strict-dynamic'; "
        "object-src 'none'; base-uri 'none'"
    )
    return response


@app.get("/")
def page():
    return render_template_string(PAGE, comment="<script>steal()</script>")


answer = app.test_client().get("/")
nonce = answer.text.split('nonce="')[1].split('"')[0]
print(f"'nonce-{nonce}'" in answer.headers["Content-Security-Policy"])
print(answer.text.count("<script"), answer.text.count(f'nonce="{nonce}"'))
```

Output:
```text
True
2 1
```

The page has a deliberate mistake: `|safe` switches the encoding off. So there are two scripts in the page, but only one has the nonce. The browser runs that one and refuses the other. The attacker cannot guess the value, because it is new each time.

`'strict-dynamic'` means that a trusted script may load further scripts. Then you need no list of hosts. Such lists are weak: if a permitted content network also hosts some old library with a hole, an attacker uses it.

For a static page that cannot have a new value each time, use the **hash** of the script: `script-src 'sha256-...'`.

A nonce helps only if pages with it are not stored in a shared cache. Otherwise everyone gets the same one.

### Introduce it without breaking the site

1. Send the policy as `Content-Security-Policy-Report-Only`. The browser reports what it would block, and blocks nothing.
2. Collect the reports. The directives `report-to` and `report-uri` name the address. Expect noise from browser extensions.
3. Move inline code into files or give it a nonce. Replace `onclick` by `addEventListener`.
4. Switch the policy on. Keep reporting, because a sudden increase can mean an attack or a broken page.

### What it does not do

- It is no replacement for encoding. An attacker can still insert HTML, such as a false form or link.
- It does not stop a harmful script that you allowed yourself, such as a hacked library.
- It cannot fully prevent that data leaves the page, for example by sending the user to another address.

### Exercise

A site has the policy `script-src 'self' 'unsafe-inline' https:`. Rate it, and write a better one for an application with one script file and no foreign sources.

### Solution

It protects against almost nothing. `'unsafe-inline'` allows injected script blocks and event attributes, and `https:` allows scripts from any host with a certificate. Better:

```http
Content-Security-Policy:
  default-src 'none'; script-src 'self'; style-src 'self';
  img-src 'self'; connect-src 'self'; form-action 'self';
  base-uri 'none'; frame-ancestors 'none'
```

`default-src 'none'` closes everything, and each needed kind is opened on its own. For this to be safe with `'self'`, the site must not serve files uploaded by users from the same origin, since such a file could be loaded as a script.

### Key points

- CSP tells the browser which sources a page may use, and it refuses inline scripts by default.
- Use a new nonce for each answer or a hash, and avoid `'unsafe-inline'`.
- State `base-uri`, `form-action`, `frame-ancestors` and `object-src` yourself.
- Start in report-only mode, repair the page, and then enforce.
- It is a second layer and does not replace output encoding.

### Questions

Question: How does a Content Security Policy reduce the danger of XSS?
Answer: The browser runs only scripts that the policy allows. Inline scripts, event attributes and foreign sources are refused unless they are permitted. So even if an attacker manages to insert a script tag, it normally does not run.

Question: Why is 'unsafe-inline' in script-src a problem, and what do you use instead?
Answer: It allows every script block in the page, also an injected one, so the main benefit is lost. Use a random nonce per response or the hash of the script. Then only your own scripts carry the right value.

Question: How do you add a CSP to a large existing site?
Answer: I start with the report-only header, collect the violations, and move inline code into files or add nonces. When the reports show only noise, I enforce the policy, first on some pages, and keep the reporting on.

Question: Why are lists of allowed hosts considered weaker than nonces?
Answer: A permitted host may serve many files, among them old libraries or endpoints that can be misused to run code. Then an attacker loads a script from an allowed host. A nonce permits exactly the script tags that the server wrote.

## Security headers and clickjacking
Some protections cost one line of configuration. They are switched on by response headers and handled by the browser. Every site should have them, and every audit asks for them.

### Clickjacking

An attacker's page shows a game with the button "Play". Above it lies your page in an invisible frame, placed so that your button "Delete account" is exactly at the same position. The visitor believes they are starting a game and clicks in your page, with their login. This is **clickjacking**.

The repair is that your page may not be shown in foreign frames:

```http
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
```

The first is the modern form. It can also list permitted origins, such as `frame-ancestors 'self' https://partner.example.com`. The second is for old browsers. With `SameSite` cookies, a foreign frame usually shows your page without a login, which is a helpful second layer.

### The headers at a glance

| Header | Value | Purpose |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | only HTTPS from now on |
| `Content-Security-Policy` | your policy | scripts and frames |
| `X-Content-Type-Options` | `nosniff` | the browser does not guess types |
| `Referrer-Policy` | `strict-origin-when-cross-origin` or stricter | does not give away addresses |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | switches off device functions |
| `Cross-Origin-Opener-Policy` | `same-origin` | separates your window from foreign ones |
| `Cross-Origin-Resource-Policy` | `same-origin` | others may not embed this resource |
| `Cache-Control` | `no-store` for private pages | nothing stays in caches |

**HSTS**, the first line, makes the browser use only HTTPS for this domain for the given time, even if a link says `http://`. Start with a short time, because it cannot be taken back quickly: if a subdomain has no certificate, it is unreachable for all who have seen the header.

**nosniff**: without it, some browsers look into a file and decide themselves what it is. A text file with HTML in it could then run as a page.

**Referrer-Policy**: when a user follows a link, the browser tells the new site where they came from. If your addresses contain names or secret links, the full address must not go out.

**Cross-Origin-Opener-Policy**: a page that opened yours, or that yours opened, normally keeps some connection to the window. This header cuts it.

### Remove what helps an attacker

`Server: nginx/1.18.0` or `X-Powered-By: ...` tell a scanner exactly which known weaknesses to try. Hiding the version is no protection by itself, but there is no reason to publish it.

The old header `X-XSS-Protection` switched on a filter in former browsers that caused problems of its own. Leave it out.

### Set them in one place

```python
from flask import Flask, session

app = Flask(__name__)
app.secret_key = "example only"

HEADERS = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'",
}


@app.after_request
def secure(response):
    for name, value in HEADERS.items():
        response.headers.setdefault(name, value)
    if "user" in session:
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def home():
    return "hello"


answer = app.test_client().get("/")
print(all(name in answer.headers for name in HEADERS))
print(app.test_client().get("/missing").headers["X-Content-Type-Options"])
```

Output:
```text
True
nosniff
```

The second call shows that error pages have the headers too. That is easily forgotten when they are set in single functions. Often the web server or the content network in front is a better place, if it covers all answers. Make sure that they are not set twice with different values. And write a test, so that they do not disappear in the next change.

### Caches and private data

A shared cache, for example a content network, can store an answer and give it to the next visitor. If a page with the name and address of one customer is stored, others see it. Send `Cache-Control: no-store` for everything that depends on the login, and `private` when only the browser may keep it.

**Cache poisoning** is the attack for this: the attacker finds an input that changes the answer but is not part of the cache key, for example a header such as `X-Forwarded-Host` that is used to build links. The answer to their request is stored and delivered to all. Do not build pages from headers that the client controls.

### Exercise

Your site offers a small widget that partners put into their pages with a frame. The rest of the site must not be framed. How do you set the headers, and what must the widget itself not contain?

### Solution

Everywhere: `Content-Security-Policy: frame-ancestors 'none'`. Only for the path of the widget: `frame-ancestors https://partner-one.example.com https://partner-two.example.com`, and there without `X-Frame-Options`, because that header cannot name several origins. The widget must contain no action with effect for a logged-in user, such as buying or deleting with one click, since the page around it can cover and move it. If such an action is needed, let it open a normal window of your site, where the user sees the address and confirms.

### Key points

- Clickjacking hides your page in a foreign frame, and `frame-ancestors` prevents it.
- HSTS makes browsers use only HTTPS, so introduce it with a short time first.
- `nosniff`, a referrer policy and a permissions policy cost nothing and belong on every site.
- Set headers centrally, also for error pages, and test them.
- Private pages need `Cache-Control: no-store`.

### Questions

Question: What is clickjacking, and which header prevents it?
Answer: An attacker loads your page in an invisible frame over their own, so that a click on their button hits a button in your page. The CSP directive frame-ancestors, and X-Frame-Options for old browsers, forbid that other sites frame your page.

Question: What does Strict-Transport-Security do, and what is the risk of using it?
Answer: The browser remembers to use only HTTPS for this domain, so an attacker cannot force an unprotected first request later. The risk is that it lasts for the whole time given: if a subdomain does not support HTTPS, users cannot reach it. So begin with a short max-age.

Question: Why should a page with personal data not be cached by a CDN?
Answer: The CDN could give the stored answer to another visitor, who then sees foreign data. Send Cache-Control: no-store or private for all answers that depend on the user, and check the rules of the CDN, since some settings override headers.

## HTTPS and TLS
Between a browser and a server lie many machines that belong to others: the café's network, the provider, routers in several countries. Without protection, each of them can read and change everything. **HTTPS** is HTTP inside an encrypted connection. The protocol for it is **TLS**. The old name SSL is still used in speech.

### Three guarantees

1. **Confidentiality**: nobody on the way can read the content.
2. **Integrity**: nobody on the way can change it unnoticed.
3. **Authenticity**: you speak with the real owner of the domain.

The third is the one that people forget. An encrypted connection to the wrong server is worthless.

What others still see: the IP address, usually the host name, the time, and the amount of data. Not visible are path, parameters, headers and content.

### How the connection starts

In a simplified form, this is the **handshake** of TLS 1.3:

1. The browser says which versions and methods it knows and sends a one-time public value for the key exchange.
2. The server answers with its own value. Both can now calculate the **same secret**, and a listener cannot.
3. The server sends its **certificate** and signs the conversation so far with its private key. So it proves that the certificate belongs to it.
4. The browser checks both. From now on, everything is encrypted with the shared secret, with a fast method.

Because the values for the key exchange are new each time, a recorded conversation cannot be read later, even if the server's private key is stolen. This is called **forward secrecy**.

The slow methods with a public and a private key are used only at the beginning. The data itself is encrypted with a symmetric method such as AES-GCM or ChaCha20-Poly1305.

### Certificates

A **certificate** says "this public key belongs to `app.example.com`", signed by a **certificate authority**, CA. The browser or operating system has a list of trusted CAs. The check has several parts:

- Does the chain lead to a trusted root?
- Is the requested name in the certificate?
- Is it within its period of validity?
- Has it been revoked?

A CA gives you a certificate when you prove control of the domain, for example by placing a file or a DNS record. This is automated by the ACME protocol, and there are free CAs. Automate the renewal and watch the end date. Lifetimes get shorter over time, and an expired certificate is one of the most common causes of outages.

> A certificate proves who owns the domain, not that the owner is honest. False pages have valid certificates too.

### Do not switch the check off

When a connection fails with a certificate error, the internet suggests this:

```python
requests.get(url, verify=False)     # never outside a throwaway test
```

Then the connection is encrypted, but with anybody. An attacker in between can read everything. The right repair: correct the name, send the complete chain, or add the internal CA to the trust store of this program.

```python
import ssl

context = ssl.create_default_context()
print(context.check_hostname, context.verify_mode == ssl.CERT_REQUIRED)
print(context.minimum_version >= ssl.TLSVersion.TLSv1_2)
```

Output:
```text
True True
True
```

The defaults of modern libraries are good. Most weaknesses come from switching something off.

### Server settings

- Allow TLS 1.2 and 1.3 only. Versions before 1.2 and all SSL versions are out of date.
- Follow a current recommended configuration for the cipher suites, and do not put your own together.
- Redirect port 80 to HTTPS, and set HSTS, so that the redirect is needed only once.
- Encrypt also behind the load balancer, if the network there is shared or the data is sensitive.
- Test with a scanner after every change.

**Mixed content**: an HTTPS page that loads a script over HTTP would be open to manipulation. Browsers block such scripts. Use HTTPS addresses everywhere.

### When TLS is not enough

TLS protects the way, not the ends. The server still sees everything in plain text, and so do a proxy in between that ends the connection, the logs, and the database. It does not protect against XSS, SQL injection or a stolen password.

Between services, both sides can present a certificate. This is **mutual TLS**, mTLS. The server then knows for sure which service is calling. Service meshes do it automatically.

### Exercise

A company says: "Our login page is only for staff in the office network, so HTTP is enough." Give three reasons against it.

### Solution

First, everybody in the same network can record or change the traffic: a visitor in the guest network by a wrong configuration, an infected computer, a manipulated router. The passwords pass in plain text and probably fit other systems too. Second, there is no proof of the server's identity, so a machine in the network can pretend to be the login page. Third, modern browser functions and cookie attributes such as `Secure` need HTTPS, and browsers warn about HTTP forms. A certificate costs little work: use an internal CA, or a public one with DNS validation, which works without opening the server to the internet.

### Key points

- TLS gives confidentiality, integrity and proof of the server's identity.
- The certificate binds a public key to a domain and is checked against trusted authorities.
- Fresh keys for each connection mean that recorded traffic stays secret even if the private key leaks later.
- Never switch off certificate checks. Repair the name, the chain or the trust store.
- TLS protects data on the way, not on the server or in the browser.

### Questions

Question: What does HTTPS protect, and what not?
Answer: It protects the content on its way from being read or changed, and it proves that the server owns the domain. It does not hide the address of the server, and it does not protect against weaknesses in the application, malware on the computer, or a dishonest site with a valid certificate.

Question: How does the browser know that it speaks with the right server?
Answer: The server sends a certificate for its name, signed by a certificate authority that the browser trusts, and proves with a signature that it has the matching private key. The browser checks the chain, the name and the dates, and otherwise shows a warning.

Question: What is forward secrecy?
Answer: Each connection uses fresh, temporary keys for the key exchange, which are thrown away afterwards. If somebody records traffic today and steals the server's private key next year, they still cannot decrypt the recording.

Question: What is wrong with verify=False in an HTTP client?
Answer: The connection is still encrypted, but the identity of the other side is not checked. An attacker in the network can present any certificate, read everything and pass it on. The correct way is to install the right CA or repair the server's certificate.
