---
title: Interview preparation
level: advanced
---

## Secure code review exercises
"Here is some code. What do you see?" This task is common in interviews for developers and for security jobs. The aim is not to shout the name of an attack. It is to follow the data, name the effect and propose a repair that fits.

### A method for reviews

1. **What does it do, and who may call it?** Look for the check of login and permission first. Missing code is the hardest to see.
2. **Where does foreign data enter?** Parameters, body, headers, cookies, file names, stored data.
3. **Where does it go?** SQL, HTML, shell, files, addresses, deserialization, logs, redirects.
4. **What happens in bad cases?** Errors, empty values, two requests at once, huge input.
5. **What gets out?** Fields of the answer, error texts, logs.

Now try it. Write down your findings for each piece before you read the answer.

### Review 1: password reset

```python
@app.post("/reset")
def reset():
    user = find_user(request.form["email"])
    if not user:
        return "no account with this address", 404
    token = hashlib.md5(user.email.encode()).hexdigest()
    link = f"https://{request.host}/new-password?token={token}"
    send_mail(user.email, link)
    log.info("reset link %s", link)
    return "mail sent"
```

- The token is calculated from the address, so **anyone** can calculate it and take over any account. Critical. Use `secrets.token_urlsafe(32)`, store its hash with an end time, and accept it once.
- `request.host` comes from the `Host` header, which the client writes. The victim gets a genuine mail with a link to the attacker's page, which receives the token. Use a configured host.
- The answers differ and show who has an account.
- The link with the token stands in the log.
- There is no limit for the number of mails.

### Review 2: a download

```javascript
app.get("/files", requireLogin, (req, res) => {
  const file = path.join("/data/files", req.query.name);
  if (!file.startsWith("/data/files")) return res.sendStatus(400);
  res.sendFile(file);
});
```

- `path.join` resolves `..`, so `../../etc/passwd` is caught by the check. But `../files-private/x` becomes `/data/files-private/x`, which also **starts** with `/data/files`. Compare with a separator at the end.
- The larger problem: a login is required, but nobody checks whether the file belongs to this user. Use ids and a query with the owner.
- `req.query.name` can be a list or missing, which leads to an error. Check the type.

### Review 3: Java and money

```java
@PostMapping("/transfer")
public String transfer(@RequestParam long from, @RequestParam long to,
                       @RequestParam int amount) {
    int balance = accounts.balance(from);
    if (balance >= amount) {
        accounts.setBalance(from, balance - amount);
        accounts.setBalance(to, accounts.balance(to) + amount);
    }
    return "ok";
}
```

- No check that `from` belongs to the caller.
- A **negative** amount passes the test and moves money in the other direction.
- Two requests at the same time read the same balance, so money can be spent twice. Use one transaction with a conditional update or a row lock.
- If the program stops between the two calls, money disappears. Again: a transaction.
- The answer is "ok" even if nothing happened.
- If the login works with cookies, a CSRF protection is needed. There is no entry in an audit log.

### Review 4: a webhook

```python
@app.post("/webhook")
def webhook():
    data = request.get_json()
    expected = hmac.new(KEY, json.dumps(data).encode(), "sha256").hexdigest()
    if request.headers["X-Signature"] == expected:
        mark_paid(data["order"])
    return "ok"
```

- The signature is calculated over newly created JSON and not over the raw bytes, so genuine calls may fail. A developer under pressure then removes the check. Use `request.get_data()`.
- `==` does not compare in constant time. Use `hmac.compare_digest`.
- No timestamp and no memory of handled events, so a recorded call can be repeated.
- The answer is "ok" for a wrong signature too, so nobody notices a wrong key. Answer 400 and log it.

### Review 5: a React component

```jsx
function Profile({ user }) {
  return (
    <div>
      <h1>{user.name}</h1>
      <a href={user.website}>Website</a>
      <div dangerouslySetInnerHTML={{ __html: marked(user.bio) }} />
    </div>
  );
}
```

- `user.name` is safe, since React inserts it as text.
- `user.website` can begin with `javascript:`. Check the scheme when saving and when showing.
- Markdown may contain raw HTML, and the converter does not clean it. Sanitize the result, for example with DOMPurify.

### How to say it

Begin with the worst finding. Say the effect, then the repair, and only then the small things. Ask about what you cannot see: "Is there a central permission check before this handler?" That shows experience, because in real reviews the context is often elsewhere. Praise what is good.

### Exercise

Review this function: `def is_admin(request): token = request.cookies.get("t"); try: data = jwt.decode(token, options={"verify_signature": False}); return data.get("role") == "admin" except Exception: return True`.

### Solution

Two critical mistakes. The signature is not checked, so everybody can write a token with the role admin. And in case of an error, the function returns `True`: without a cookie, or with nonsense in it, everybody is an admin. That is failing open. Repair: check the signature with a fixed algorithm, key, audience and expiry, return `False` on every error, and catch only the expected exceptions. For admin actions, look up the current role in the database, so that a withdrawn right has an effect at once. Tests: no cookie, a broken token, a forged token, an expired one, a genuine one without and with the role.

### Key points

- Look first for missing permission checks, then follow foreign data to where it is used.
- Name place, effect and repair, the worst first.
- Watch for `startswith` on paths, tokens that can be calculated, the `Host` header, negative numbers and functions that fail open.
- Ask about context that you cannot see.

### Questions

Question: What do you look at first in a security code review?
Answer: Who may call this code, and whether login and permission for this object are checked. Missing checks do more damage than most other mistakes and are easy to overlook. Then I follow external input to SQL, HTML, files, commands and outgoing requests.

Question: What does "fail open" mean? Give an example.
Answer: When a security check has an error, the program continues as if it had passed. An example is a permission check with a catch block that returns true, or a service that lets requests through when the permission system is not reachable. Security checks should fail closed, which means refuse.

Question: Why is the Host header dangerous in a password reset?
Answer: The client writes this header. If the reset link is built from it, an attacker can request a reset for a victim with their own host name. The victim gets a real mail whose link leads to the attacker and hands over the token. Use a configured address.

Question: How do you explain a serious finding to the author without a fight?
Answer: I describe the behavior and the effect with a small example that can be repeated, not the person. I propose a concrete repair, offer help, and ask whether I have missed some context. The aim we share is that the feature works safely.

## Core questions and scenarios
This lesson prepares you for the talk. For each topic, a good answer has three parts: how the attack works in one or two sentences, what stops it, and which second layer you add.

### The one-minute table

| Topic | Cause | Main repair | Second layer |
|---|---|---|---|
| SQL injection | data mixed into the query | parameters | few database rights |
| XSS | data mixed into HTML | encode at output | CSP, `HttpOnly` |
| CSRF | browser adds cookies | token, `SameSite` | origin check |
| IDOR | no check of the owner | owner in the query | alerts on refused access |
| SSRF | server loads a foreign address | check the resolved IP | separate network |
| path traversal | names lead out of the folder | ids, resolve and compare | few file rights |
| unsafe upload | content is trusted | check, rename, other domain | scanner, sandbox |
| deserialization | the format can run code | JSON with a schema | signature |
| stuffing | reused passwords | second factor, passkeys | rate limits, alerts |
| clickjacking | page in a foreign frame | `frame-ancestors` | `SameSite` |
| leaked secret | key in the code | replace it, secret manager | scanner |

### What happens when you type an address?

This classic can be answered with a security view: the browser checks its HSTS list and goes to HTTPS. DNS gives an address. In the TLS handshake, the certificate proves the server's identity. The browser sends the request with the cookies whose attributes allow it. The server checks the session and then the permission for the object. The query uses parameters, the template encodes. The answer has headers such as CSP. The browser enforces the same-origin policy and the CSP while it shows the page. Be able to go deeper at each station.

### Scenario 1: "Design the login for our new product"

Ask first: who are the users, how sensitive is the data, are there company customers? Then: use a proven identity provider or library. Offer passkeys, and passwords with Argon2id and a check against stolen lists. Second factor for everyone or at least for sensitive actions. Sessions with random ids on the server, in a cookie with all attributes, renewed at login. Limits per account and address, and equal answers for unknown users. A reset with a short-lived one-time link. For companies, single sign-on with OpenID Connect or SAML. Log logins and changes, and notify the user. Mention support: how does somebody who lost everything get in again?

### Scenario 2: "A customer sees another customer's data"

This is an incident. First stop it: switch off the function or go back to the last version. Save logs. Then find the cause. Frequent ones: a missing owner check, a cache that stored a private answer, a shared variable between requests in the program, a wrong company id in a query. Find out who saw what, using the request logs. Involve data protection staff, because a legal limit may be running. Afterwards: tests with two users, `no-store` for private answers, and a guard for the pattern.

### Scenario 3: "We want to store credit cards"

The best answer is not to do it. Use a payment provider whose field runs in its own frame, so that card numbers never touch your servers. You store only a token. This reduces the duties under the card industry's standard, PCI DSS, very much. If somebody insists, explain the cost: separate network, encryption with a key service, strict access, audits every year. The security code must never be stored after the payment, not even encrypted.

### Scenario 4: "The scanner reports 40 critical findings, and the release is tomorrow"

Do not say "stop everything" and do not say "ignore it". Sort: which are real, reachable and in code that changes tomorrow? Old findings in the running version do not get worse through the release. Repair the reachable ones or switch the function off. For the rest: tickets with an owner and a date, and a written decision by the person responsible for the risk. Then propose a scan with every change.

### Scenario 5: "Should we use JWTs or sessions?"

For a website with one server side: sessions, because they can be ended at once and are simple. For many services or login across systems: short-lived access tokens from an identity provider, with refresh tokens that rotate. Name the price of each. A frequent good middle way is a session in the browser and tokens only between the servers.

### Terms that are easily mixed up

- **Authentication and authorization**: who you are, and what you may do.
- **Encoding, encryption, hashing, signing**: form, secrecy, fingerprint, origin.
- **Vulnerability, threat, risk**: weakness, danger, likelihood times damage.
- **CORS and CSRF**: a permission to read answers, and an attack with forged requests. CORS does not protect against CSRF.
- **Input validation and output encoding**: is it expected, and is it safe for this place.
- **XSS and CSRF**: foreign script in your page, and a foreign page using the login.

### Behavior questions

"Tell me about a security problem that you found." Prepare one true story: how you noticed it, how you judged it, whom you told, what the repair was and what you changed so that it does not happen again.

"How do you convince a team that has no time?" Use the effect on the business, offer the small measure with a large effect first, make the safe way the easy one, for example a ready library or a template, and measure progress.

Never say that you tried an attack on a foreign system without permission.

### Exercise

An interviewer asks: "Our API uses JWTs in localStorage. Is that a problem?" Give an answer in about five sentences.

### Solution

Every script on the page can read localStorage, so a single XSS weakness or a hacked third-party script is enough to take the token away and use it from another machine until it expires. An `HttpOnly` cookie cannot be read by scripts, although an attacker's script could still send requests while the page is open. With a cookie, you need protection against forged requests, for example `SameSite` and a check of the origin. My preferred design is a small server part that keeps the tokens and gives the browser only a session cookie. If a change is not possible now, I would shorten the lifetime, use rotating refresh tokens, and introduce a strict Content Security Policy first.

### Key points

- Answer with cause, main repair and second layer.
- In scenarios, ask about users and value first, stop the damage first, and judge risks in place of refusing.
- Prefer proven providers and libraries for login, payment and cryptography.
- Keep pairs of terms apart, such as CORS and CSRF or encoding and encryption.

### Questions

Question: What is the difference between XSS and CSRF?
Answer: In XSS, the attacker's script runs inside your page and can read and do everything the user can. In CSRF, another site makes the browser send a request with the user's cookie but cannot read the answer. XSS is prevented by output encoding and CSP, CSRF by tokens and SameSite cookies.

Question: How would you store payment card data?
Answer: I would avoid it. A payment provider collects the card in its own form and gives us a token, so card numbers never reach our systems. That reduces risk and audit duties a lot. Security codes must never be stored after the authorization.

Question: A customer reports that they saw another person's order. What do you do first?
Answer: I treat it as a security incident: stop the leak by disabling the function or rolling back, save the logs, and inform the responsible people. Then I look for the cause, such as a missing owner check or a cached private page, find out who was affected, and add tests with two users.

Question: What are the first five security measures for a small team with little time?
Answer: Owner checks with tests for two users, a proven login with a second factor for administrators, automatic updates and dependency scans, secrets out of the code, and backups with a tested restore. After that come security headers, central logs with a few alerts, and rate limits for the login.
