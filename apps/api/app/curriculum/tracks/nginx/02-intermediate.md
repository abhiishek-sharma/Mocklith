---
title: Going further
level: intermediate
---

## How a location is chosen
Nginx does not simply use the first `location` that matches. An exact match with `=` wins at once. Otherwise Nginx finds the longest matching prefix and remembers it. If that prefix has `^~`, the search ends there. If not, Nginx tries the regular expressions in the order they appear in the file, and the first match wins. The remembered prefix is used only when no regular expression matches. So a rule such as `\.php$` can take requests that you expected a prefix to handle. Another trap is the slash at the end of `proxy_pass`. With a path or a slash there, the matched prefix is replaced. Without it, the full original path is sent.

```nginx
location = /health { return 200 "ok\n"; }

location ^~ /static/ { root /srv/www; }

location ~* \.(png|jpg|svg)$ { root /srv/images; }

# /api/users is sent to the app as /users, because of the final slash.
location /api/ { proxy_pass http://127.0.0.1:8000/; }
```

### Key points

- Normally the regular expression wins, because Nginx checks regular expressions after it finds the longest prefix.

### Questions

Question: A request for /static/logo.png could match the prefix /static/ and a regular expression for .png files. Which one wins, and what does ^~ change?
Answer: Normally the regular expression wins, because Nginx checks regular expressions after it finds the longest prefix. With ^~ on the prefix, Nginx skips the regular expressions and uses the prefix location.

## Load balancing and failed servers
An `upstream` block lists several app servers, and Nginx takes turns between them by default. `least_conn` picks the server with the fewest active connections, which suits requests of uneven length. `ip_hash` keeps a client on one server, but it is better to keep sessions in shared storage. Open source Nginx checks servers passively: it notices a failure only when a real request fails, then avoids that server for `fail_timeout`. The status codes help you. A 502 means that Nginx could not connect or got an invalid answer, for example because the app crashed. A 504 means that the app was too slow to answer. Raising the timeout for a 504 often only hides a slow query.

```nginx
upstream orders_app {
    least_conn;
    server 10.0.1.11:8000 max_fails=2 fail_timeout=10s;
    server 10.0.1.12:8000 max_fails=2 fail_timeout=10s;
    keepalive 32;
}

server {
    listen 80;
    location / {
        proxy_pass http://orders_app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_connect_timeout 2s;
        proxy_read_timeout 30s;
    }
}
```

### Key points

- A 502 means Nginx could not connect to the app or received an invalid answer, so check that the app runs and listens on the right address.

### Questions

Question: What is the difference between a 502 and a 504 from Nginx, and where do you look for each?
Answer: A 502 means Nginx could not connect to the app or received an invalid answer, so check that the app runs and listens on the right address. A 504 means the app did not answer in time, so look for slow queries or an overloaded app.

## Terminating TLS correctly
TLS termination means that Nginx handles the encryption and passes plain HTTP to the app over a private network. `ssl_certificate` must point to the full chain: your certificate first, then the intermediate ones. If you leave out the intermediates, many browsers still work because they find them on their own, while command line tools and mobile apps report an unknown issuer. Send all plain HTTP traffic to HTTPS with a redirect, and allow only TLS 1.2 and 1.3. The `Strict-Transport-Security` header tells browsers to use only HTTPS from now on. They remember it, so start with a short time. After a certificate is renewed, reload Nginx, or it keeps using the old one.

```nginx
server {
    listen 80;
    server_name www.example.com;
    return 301 https://www.example.com$request_uri;
}

server {
    listen 443 ssl;
    # Versions before 1.25.1 use: listen 443 ssl http2;
    http2 on;
    server_name www.example.com;
    ssl_certificate     /etc/ssl/site/fullchain.pem;
    ssl_certificate_key /etc/ssl/site/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    add_header Strict-Transport-Security "max-age=300" always;
}
```

### Key points

- The server sends only its own certificate without the intermediate ones.

### Questions

Question: The site opens in your browser, but a mobile app reports an untrusted certificate. What is the likely cause?
Answer: The server sends only its own certificate without the intermediate ones. Many browsers can fill that gap, but other clients cannot, so point ssl_certificate to the full chain file.
