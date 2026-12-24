---
title: HTTPS, speed and protection
level: intermediate
---

## HTTPS with certificates, HTTP/2 and HTTP/3
Without HTTPS, everybody on the way can read passwords and change pages. Nginx usually ends the encryption for all applications behind it, so that certificates live in one place. This is called **TLS termination**.

### What you need

- A **private key**. It stays on the server and is readable only by root.
- A **certificate**. It holds the public key and your domain names, and an authority has signed it.
- The **chain**: the intermediate certificates that connect yours with an authority that browsers know.

Nginx expects the certificate and the chain in **one** file, yours first. If the chain is missing, desktop browsers often still work, because they find the missing part by themselves. curl, mobile apps and other servers fail with `unable to get local issuer certificate`.

### A complete HTTPS server

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name www.example.com;
    return 301 https://www.example.com$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name www.example.com;

    ssl_certificate     /etc/ssl/example/fullchain.pem;
    ssl_certificate_key /etc/ssl/example/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:TLS:10m;
    ssl_session_timeout 1d;

    add_header Strict-Transport-Security "max-age=31536000" always;

    root /srv/www;
}
```

- `ssl_protocols` allows only the two versions that are considered safe. It is also the default in current versions.
- `ssl_session_cache` lets a returning browser continue an old session. This saves the most expensive part of the handshake. `shared` means for all workers.
- `Strict-Transport-Security`, or **HSTS**, tells the browser to use only HTTPS for this name in the next year. Start with a small value such as 300. While it is valid, a user cannot reach the site over HTTP, not even in an emergency.
- `always` adds the header to error pages as well. Without it, `add_header` works only for some success and redirect codes.

In TLS 1.3, the cipher list is short and all of them are good, so you rarely need `ssl_ciphers` today.

### Getting certificates automatically

Free authorities issue certificates by the **ACME** protocol. A client proves that you control the name, for example by placing a file below `/.well-known/acme-challenge/`. With certbot:

```bash
sudo certbot --nginx -d example.com -d www.example.com
sudo certbot renew --dry-run
```

Certificates from such authorities live only for a short time, so the renewal must run by itself. Two things are often forgotten:

1. Nginx reads certificates at the start and at a reload. After a renewal it must be reloaded, or it goes on with the old one until it expires. certbot can do this with `--deploy-hook "systemctl reload nginx"`.
2. The redirect from port 80 must not break the proof. Authorities follow redirects, but a block that refuses unknown requests can stop them.

A certificate for `*.example.com` needs a proof by a DNS record instead of a file. Alert on the end date from outside, for example 14 days before.

### Testing from outside

```bash
openssl s_client -connect www.example.com:443 \
  -servername www.example.com </dev/null | openssl x509 -noout -dates -subject
curl -vI https://www.example.com 2>&1 | grep -iE "subject|expire|HTTP/"
```

`-servername` sends the wanted name (SNI). Without it, you may see the certificate of the default server and search for an error that does not exist.

### HTTP/2 and HTTP/3

**HTTP/2** sends many requests at the same time over one connection. Browsers use it only with TLS. You switch it on with `http2 on;` (older versions: `listen 443 ssl http2;`). It counts only between browser and Nginx. The connection to your application stays HTTP/1.1, and that is fine.

**HTTP/3** runs over QUIC, which uses UDP. A lost packet delays only one stream and not all. You need an extra line and must announce it:

```nginx
listen 443 quic reuseport;
listen 443 ssl;
add_header Alt-Svc 'h3=":443"; ma=86400' always;
```

A browser comes first over TCP, sees `Alt-Svc` and uses HTTP/3 the next time. The firewall must let UDP port 443 through. If it does not, nothing breaks, and the browser stays with HTTP/2.

### TLS to the application, and client certificates

Between Nginx and an application on another machine you can also encrypt: `proxy_pass https://10.0.1.11:8443;`. Attention: Nginx does **not** check the certificate of the application by default. For real protection, add `proxy_ssl_verify on;` and `proxy_ssl_trusted_certificate` with your authority.

In the other direction, Nginx can demand a certificate from the client: `ssl_client_certificate ca.pem;` and `ssl_verify_client on;`. This is called mutual TLS, and it is common between companies and machines.

### Exercise

A site works in the browser. A partner writes that their program fails with `unable to get local issuer certificate`. Name the cause, a command that proves it, and the repair.

### Solution

The server sends only its own certificate without the intermediate one. `openssl s_client -connect www.example.com:443 -servername www.example.com -showcerts` lists the certificates that the server sends, and here it shows only one. Use the file with the full chain in `ssl_certificate`, your certificate first, and reload Nginx.

### Key points

- `ssl_certificate` needs the full chain. Browsers hide this mistake, other clients do not.
- Reload Nginx after each renewal of a certificate.
- HSTS cannot be taken back quickly, so begin with a short time.
- Nginx does not verify the certificate of a backend unless you switch it on.

### Questions

Question: What is TLS termination, and what is its disadvantage?
Answer: The proxy ends the encrypted connection and passes on plain HTTP. Certificates and settings are in one place. The disadvantage is that traffic behind the proxy is readable in the internal network, so you may need to encrypt that part again.

Question: The certificate was renewed yesterday, but browsers still see the old one. Why?
Answer: Nginx keeps the certificate in memory from its last start or reload. The renewal changed only the file. Reload Nginx, and add the reload as a hook to the renewal.

Question: How can Nginx offer certificates for many names on one address?
Answer: The client sends the name in the TLS handshake, which is called SNI. Nginx selects the server block by this name and uses its certificate. Clients without SNI get the certificate of the default server.

Question: What do you need for HTTP/3, and what happens if UDP is blocked?
Answer: A listen line with quic, TLS 1.3, an Alt-Svc header that announces it, and an open UDP port 443. If UDP is blocked, clients simply continue with HTTP/2 over TCP.

## Caching answers of the application
The start page of a shop is the same for all visitors who are not logged in. The application builds it from twenty database queries, a thousand times a minute. If Nginx keeps the answer for only ten seconds, the application does this work six times a minute instead.

### Switching it on

```nginx
proxy_cache_path /var/cache/nginx/shop levels=1:2
                 keys_zone=shop:20m max_size=5g inactive=1h
                 use_temp_path=off;

server {
    listen 80;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_cache shop;
        proxy_cache_key "$scheme$host$request_uri";
        proxy_cache_valid 200 301 10s;
        proxy_cache_valid 404 1m;
        proxy_cache_use_stale error timeout updating http_502 http_503;
        proxy_cache_background_update on;
        proxy_cache_lock on;
        proxy_cache_bypass $cookie_session $http_authorization;
        proxy_no_cache $cookie_session $http_authorization;
        add_header X-Cache $upstream_cache_status always;
    }
}
```

- `proxy_cache_path` names the folder. `keys_zone=shop:20m` is memory for the keys, and one megabyte holds about 8000 of them. The answers themselves are on the disk, at most 5 gigabytes. What nobody asks for during one hour (`inactive`) is removed.
- `proxy_cache_key` says which requests count as equal.
- `proxy_cache_valid` gives a time for each status code. It is used when the application says nothing itself.
- `X-Cache` shows what happened. This is the most useful line when you test.

### What the application says comes first

If the answer has `Cache-Control: max-age=60` or `Expires`, Nginx uses this time and not `proxy_cache_valid`. With `private`, `no-store` or `no-cache`, it does not store the answer. It also does not store answers with a `Set-Cookie` header, because a cookie belongs to one user. If your cache never works, look for this header first. Many frameworks send a session cookie with every page.

Only `GET` and `HEAD` are cached by default.

### The dangerous mistake

If the key does not contain everything that changes the answer, a user receives the page of another one. A page with "Hello Anna" would be shown to everybody. So requests with a login must not use the cache. In the example, two directives do this:

- `proxy_cache_bypass` with a value that is not empty and not `0`: do not **read** from the cache.
- `proxy_no_cache` with such a value: do not **write** into the cache.

You need both. With only the first, the personal answer is still stored, and the next anonymous visitor gets it.

### Reading X-Cache

| Value | Meaning |
|---|---|
| `MISS` | not in the cache, taken from the application |
| `HIT` | taken from the cache |
| `EXPIRED` | was too old, fetched again |
| `STALE` | old answer, because the application has a problem |
| `UPDATING` | old answer, while another request fetches a new one |
| `BYPASS` | the cache was skipped by your rule |
| `REVALIDATED` | the application confirmed that the old one is still valid |

### Many requests at the same moment

When a popular entry ends, a hundred requests may arrive in the same second, and all go to the application. `proxy_cache_lock on` lets only one pass, and the others wait for its answer. `proxy_cache_use_stale updating` together with `proxy_cache_background_update on` is even better: visitors get the old answer at once, and one request in the background fetches a new one.

`error timeout http_502 http_503` in the same directive has another strong effect. If the application is down, visitors still see the last good page.

### Removing entries

The open source version has no command to delete one entry. In practice you have three ways: use short times, put a version into the address (`/app.3f9c.js`), or empty the folder of the cache. Changing the key, for example with a prefix `v2`, also makes all old entries unreachable.

> A time of one second is already useful. With 500 requests per second for one page, 499 of them no longer reach the application. This is called micro caching.

### Exercise

`curl -I` shows `X-Cache: MISS` for each of ten requests to the same page. The answer contains `Set-Cookie: visit=...` and `Cache-Control: max-age=30`. Explain it and give two ways out. Say which one is safer.

### Solution

`Set-Cookie` prevents storing, although `max-age` would allow it. The first way: change the application so that it sends no cookie on public pages. The second: `proxy_ignore_headers Set-Cookie;` together with `proxy_hide_header Set-Cookie;`. The first is safer. The second is acceptable only for paths where you are sure that no answer is personal. If you forget `proxy_hide_header`, all visitors get the same stored cookie.

### Key points

- The cache key must contain everything that changes the answer.
- Exclude logged-in users with both `proxy_cache_bypass` and `proxy_no_cache`.
- Headers of the application win over `proxy_cache_valid`, and `Set-Cookie` prevents storing.
- Stale answers and the lock protect the application from peaks and hide short failures.

### Questions

Question: What is the difference between proxy_cache_bypass and proxy_no_cache?
Answer: Bypass skips reading: the request goes to the application even if an entry exists. No_cache skips writing: the answer is not stored. For personal pages you need both, or a private answer can end in the cache.

Question: A user saw the account page of another user after caching was introduced. What went wrong?
Answer: The page was stored under a key that does not depend on the user, so the next visitor received it. Switch the cache off for requests with a session, let the application send Cache-Control: private, and empty the cache at once.

Question: How does Nginx protect the application when a popular entry expires?
Answer: With proxy_cache_lock, only one request fetches the new answer and the others wait. With use_stale updating and background update, all visitors get the old answer while one request refreshes it.

Question: The cache is configured, but the status is always MISS. What do you check?
Answer: Whether the answer has Set-Cookie, or Cache-Control with private, no-store or no-cache. Then whether the method is GET, whether the key contains something that always changes, and whether the time is so short that entries end before the next request.

## Compression, browser caching and fast file delivery
The fastest request is the one that is never sent. The second fastest is small. This lesson is about both, and about the settings with which Nginx sends files with little work.

### Compression

Text such as HTML, CSS, JavaScript and JSON becomes three to ten times smaller with gzip.

```nginx
gzip on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_vary on;
gzip_proxied any;
gzip_types text/css text/javascript application/javascript
           application/json image/svg+xml text/plain;
```

- `gzip on` alone compresses only `text/html`. The other types must be in `gzip_types`. This is the most common reason why large scripts are sent uncompressed.
- Levels go from 1 to 9. Above 5 or 6 you pay much CPU time for very little.
- `gzip_min_length` leaves small answers alone, because the result could even be larger.
- `gzip_vary` adds `Vary: Accept-Encoding`, so that caches in between keep both forms apart.
- `gzip_proxied any` also compresses when the request came through another proxy.

Do not compress JPEG, PNG, WebP, video or zip files. They are already compressed.

For files that never change, compress once during the build and place `app.js.gz` beside `app.js`. With `gzip_static on;` Nginx sends the ready file and uses no CPU time. **Brotli** makes text a bit smaller than gzip. It is not part of the normal package and needs an extra module.

### Let the browser keep files

A browser stores files if the server allows it. There are two mechanisms.

**Freshness.** For the time in `Cache-Control: max-age`, the browser does not ask at all. In Nginx, `expires 30d;` sets this header.

**Validation.** After that time, the browser asks "is it still the same?" with `If-None-Match` or `If-Modified-Since`. Nginx compares `ETag` and the date of the file. If nothing changed, it answers `304` without a body.

| Kind of file | Header | Why |
|---|---|---|
| `app.3f9c1b.js`, name has a checksum | `public, max-age=31536000, immutable` | new content gets a new name |
| `index.html` | `no-cache` | stored, but checked each time |
| personal data | `private, no-store` | must not stay anywhere |
| `logo.png`, fixed name | `max-age=3600` | a change is visible after one hour |

`no-cache` is a confusing name. It means "ask before you use it". `no-store` means "do not keep it".

A `map` keeps these rules in one place:

```nginx
map $sent_http_content_type $cache_time {
    default                  off;
    text/html                epoch;
    text/css                 30d;
    ~/javascript             30d;
    ~image/                  30d;
}

server {
    listen 80;
    root /srv/www;
    expires $cache_time;
}
```

`epoch` creates a date in the past and `no-cache`. `off` adds no header.

### How files leave the server

Normally a program reads a file into its memory and writes it to the network. The data is copied two times too often. With `sendfile on;` the kernel sends directly from its file cache to the network. `tcp_nopush on;` fills packets completely before they leave, which works together with `sendfile`. `tcp_nodelay on;` is the default and sends the last small piece without waiting.

```nginx
sendfile on;
tcp_nopush on;
open_file_cache max=10000 inactive=60s;
open_file_cache_valid 30s;
keepalive_timeout 30s;
keepalive_requests 1000;
```

`open_file_cache` remembers open files, sizes and also missing files. It helps with many thousands of small files. The price: a replaced file can be served in its old form for up to 30 seconds.

`keepalive_timeout` keeps the connection of a browser open, so that the next request needs no new handshake. Each open connection costs only a little memory. If you have many short visits, a lower value frees connections earlier.

> When you edit files in a shared folder of a virtual machine and the browser shows the old content, `sendfile` is often the reason, because some shared file systems do not support it correctly. Switch it off on such a development machine.

### Measure

```bash
curl -s -o /dev/null -H "Accept-Encoding: gzip" \
  -w "%{size_download} bytes in %{time_total}s\n" http://localhost/app.js
curl -sI http://localhost/app.js | grep -iE "cache|etag|encoding"
```

Compare the size with and without the `Accept-Encoding` header. Change one setting at a time. For a fair load test, use a second machine, or the test tool and Nginx fight for the same CPU.

### Exercise

A team sets `expires 1y;` for all files, also `index.html` and `style.css`. After a release, some users see the old site for weeks. Explain why a new release cannot help these users, and give rules that prevent it.

### Solution

The browser does not ask the server for a year, so nothing on the server can reach these users until they empty their cache. Rules: files with a checksum in the name get one year and `immutable`. Pages that name them, such as `index.html`, get `no-cache`. Files with fixed names, such as `style.css`, get a short time or a checksum in the build. For the current problem, give the style sheet a new name. Users with the old `index.html` still need a forced refresh.

### Key points

- `gzip on` covers only HTML until you add `gzip_types`.
- Long cache times belong only to files whose name changes with the content.
- `no-cache` means check first, and `no-store` means do not keep.
- `sendfile` sends files directly from the kernel.

### Questions

Question: You switched on gzip, but JavaScript files are still sent uncompressed. Why?
Answer: By default only text/html is compressed. Add the types for JavaScript, CSS, JSON and SVG to gzip_types. Also check that the client sends Accept-Encoding and that the file is larger than gzip_min_length.

Question: What is the difference between Cache-Control no-cache and no-store?
Answer: With no-cache, the browser may keep the answer but must check with the server before each use, which often gives a cheap 304. With no-store, it must not keep it at all.

Question: How do you give files a cache time of one year and still release changes at any time?
Answer: Put a checksum of the content into the file name during the build. New content gets a new name, so the old entry is never wrong. Only the HTML that names the files must be checked on each visit.

Question: What does sendfile do?
Answer: The kernel copies data from its file cache directly to the network connection. Nginx does not need to read it into its own memory first, which saves copies and changes between kernel and program.

## Rate limits, access rules and security headers
A script tries a thousand passwords a minute. A crawler loads every page of the shop at full speed. A test environment should be visible only for your office. Nginx can stop all three before the application does any work.

### Limiting the rate

```nginx
limit_req_zone $binary_remote_addr zone=login:10m rate=30r/m;
limit_req_zone $binary_remote_addr zone=site:10m rate=20r/s;
limit_req_status 429;

server {
    listen 80;

    location / {
        limit_req zone=site burst=40 nodelay;
        proxy_pass http://127.0.0.1:8000;
    }

    location = /login {
        limit_req zone=login burst=5;
        proxy_pass http://127.0.0.1:8000;
    }
}
```

A **zone** is shared memory with one counter for each key. The key here is the client address in short form. Ten megabytes hold about 80,000 addresses on a 64-bit system. `429` means "too many requests". The default would be 503, which looks like a failure of your server.

The method is a **leaky bucket**. A rate of `20r/s` means one request each 50 milliseconds. It does not mean "20 at once, and then wait for the next second". Since a browser loads many files at the same moment, you need `burst`.

- `burst=40` alone: up to 40 early requests wait in a line and are passed on at the given rate.
- `burst=40 nodelay`: these requests are passed on at once, but they occupy places in the bucket, which become free at the given rate.

This program follows the calculation. Ten requests arrive at the same moment, and three more after one second:

```python
def run(times, rate, burst):
    level, last, result = 0.0, None, []
    for now in times:
        new = 0.0
        if last is not None:
            new = max(0.0, level - (now - last) * rate + 1)
        if new > burst:
            result.append("429")
            continue
        level, last = new, now
        result.append("ok")
    return result


times = [0.0] * 10 + [1.0] * 3
print("burst 0:", " ".join(run(times, rate=2, burst=0)))
print("burst 5:", " ".join(run(times, rate=2, burst=5)))
```

Output:
```text
burst 0: ok 429 429 429 429 429 429 429 429 429 ok 429 429
burst 5: ok ok ok ok ok ok 429 429 429 429 ok ok 429
```

With burst 5, six requests pass at first. After one second at 2 per second, two places are free again.

For downloads, `limit_conn_zone` and `limit_conn` limit the number of connections at the same time, and `limit_rate 500k;` limits the speed of each one.

> Behind another proxy, all users have the same address. Then the limit hits everybody together. Set up the realip module first. Many people behind one company address also share one counter, so do not choose the numbers too small.

Try new limits first with `limit_req_dry_run on;`. Nginx then only writes to the log what it would have refused.

### Who may enter

```nginx
location /admin/ {
    satisfy any;
    allow 203.0.113.0/24;
    deny all;
    auth_basic "Staff only";
    auth_basic_user_file /etc/nginx/htpasswd;
    proxy_pass http://127.0.0.1:8000;
}
```

`allow` and `deny` are checked from top to bottom, and the first match decides. `auth_basic` asks for a name and a password. The file contains hashes, made with `htpasswd -B`. Use it only with HTTPS, because the password is sent almost readable with each request. `satisfy any` lets a visitor in who meets one of the two conditions. The default `all` demands both.

If your company has a login service, `auth_request` asks it for each request. The status 2xx lets the user pass, and 401 or 403 refuses:

```nginx
location / {
    auth_request /check;
    auth_request_set $user $upstream_http_x_user;
    proxy_set_header X-User $user;
    proxy_pass http://127.0.0.1:8000;
}

location = /check {
    internal;
    proxy_pass http://127.0.0.1:9000/verify;
    proxy_pass_request_body off;
    proxy_set_header Content-Length "";
}
```

The line `proxy_set_header X-User` also overwrites a value that a client invented. Without it, anybody could send `X-User: admin`.

### Security headers and small protections

| Setting | Protects against |
|---|---|
| `X-Content-Type-Options "nosniff"` | the browser guessing a wrong file type |
| `Content-Security-Policy "default-src 'self'"` | foreign scripts in your pages |
| `frame-ancestors 'none'` in this policy | other sites that put yours into a frame |
| `Referrer-Policy "strict-origin-when-cross-origin"` | paths leaking to other sites |
| `location ~ /\.(?!well-known) { deny all; }` | reading `.git` and `.env` |
| `server_tokens off;` | showing the exact version |

A content security policy that is too strict breaks pages. Start with the header `Content-Security-Policy-Report-Only`, which only reports.

A rate limit in Nginx does not stop a large attack from thousands of addresses, because your network line is full before Nginx can decide. This needs protection at the provider.

### Exercise

An API must allow each customer 10 requests per second and short peaks of 20. Customers are identified by the header `X-Api-Key`. Requests without a key should be limited by address. Write the zone and the limit.

### Solution

```nginx
map $http_x_api_key $limit_key {
    default $http_x_api_key;
    ""      $binary_remote_addr;
}
limit_req_zone $limit_key zone=api:20m rate=10r/s;

server {
    listen 80;
    location /api/ {
        limit_req zone=api burst=20 nodelay;
        limit_req_status 429;
        proxy_pass http://127.0.0.1:8000;
    }
}
```

The `map` is needed because requests with an empty key are not counted at all. A client could also send a new invented key each time, so the application must check keys, and a second limit by address is useful.

### Key points

- `rate` is spread evenly over time, so real pages need `burst`, usually with `nodelay`.
- Set `limit_req_status 429`, because the default is 503.
- Behind another proxy, repair the client address before you limit by it.
- Overwrite identity headers, so that clients cannot send their own.

### Questions

Question: What do burst and nodelay change in limit_req?
Answer: burst allows a number of requests above the rate. Without nodelay, they wait and go on at the given rate. With nodelay, they pass at once, but their places become free only at that rate, so the average stays the same.

Question: After you add rate=10r/s, normal users get errors when a page loads. Why?
Answer: The rate means one request every 100 milliseconds, and a page loads many files at once. Without burst, all but the first are refused. Add a burst that fits a page load, use nodelay, or leave static files out of the limit.

Question: All customers are suddenly limited together after a load balancer was placed in front. What is the reason?
Answer: The key is the client address, and every connection now comes from the load balancer. Configure set_real_ip_from for this balancer and real_ip_header, so that the real address is used again.

Question: How does auth_request work?
Answer: Before Nginx handles a request, it sends an internal subrequest to a check address. A 2xx status lets the request go on, 401 or 403 refuses it. Values from the answer, such as the user name, can be passed to the application in a header.
