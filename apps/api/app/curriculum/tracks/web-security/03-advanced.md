---
title: In depth
level: advanced
---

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

### Key points

- They can use a public name whose DNS record points to a private address, also one that changes after your check.

### Questions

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

### Key points

- Services trust the signed data in the token and do not look up the current rights, so the old rights last until the token expires.

### Questions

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

### Key points

- The exchange also needs the original random verifier, and only its hash was sent at the start.

### Questions

Question: An attacker steals the authorization code from a redirect. How does PKCE stop them from using it?
Answer: The exchange also needs the original random verifier, and only its hash was sent at the start. The attacker has the code but not the verifier, so the service refuses to give tokens.
