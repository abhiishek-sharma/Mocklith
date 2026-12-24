---
title: Going further
level: intermediate
---

## Forged requests from another site
A browser can send your cookies with a request to your site even when another site started it. In cross-site request forgery, or CSRF, a bad page contains a hidden form that posts to your bank. If you are logged in, the bank sees a valid cookie. The attacker cannot read the answer, but the action happens. Cookies with `SameSite=Lax` are not sent with such posts from other sites, which stops most cases, and `Strict` is tighter. Add a CSRF token as well: a random value in your form that a foreign page cannot know. Never let a GET request change data, because Lax cookies are still sent when a user follows a link. An API that uses only a token in a header, and no cookie, does not have this problem.

```http
HTTP/1.1 200 OK
Set-Cookie: __Host-session=EXAMPLE; Path=/; Secure; HttpOnly; SameSite=Lax
```

### Key points

- The browser adds cookies by itself, also to some requests that another site starts.

### Questions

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

### Key points

- It makes the hash of the same password different for each user, so attackers must attack each account separately and cannot use prepared tables.

### Questions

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

### Key points

- CORS only tells browsers which scripts may read the answers.

### Questions

Question: A developer says that the API is safe because CORS allows only our own site. What is wrong with that?
Answer: CORS only tells browsers which scripts may read the answers. Any other program can call the API directly, so the server still needs its own authentication and access checks.
