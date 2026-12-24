---
title: Nginx
group: devops
summary: Serve sites and route traffic with Nginx, from the first server block to caching and rate limits.
aliases: NGINX, nginx reverse proxy, NGINX Plus, OpenResty
---

# Basic

## Server blocks and static files
Nginx answers HTTP requests by rules in text files. A `server` block describes one site: the port it listens on and the names it answers to. Nginx compares the `Host` header of the request with `server_name` to pick the block. If no name matches, it uses the default server for that port, which is the first one it read unless you mark another with `default_server`. That is why a wrong name often shows the wrong site instead of an error. `root` sets the folder for files, and the request path is added to it. `try_files` tries several paths in order, which single-page apps need for their own routes.

```nginx
server {
    listen 80;
    server_name www.example.com;
    root /srv/www/site;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Question: You typed a server_name wrongly, and visitors see another site on the same server. Why is there no error?
Answer: When no server_name matches the Host header, Nginx uses the default server for that port, which is normally the first one it loaded. The request is answered by that block, so mark a safe default server yourself.

## Passing requests to an app as a reverse proxy
A reverse proxy stands in front of your app. It accepts connections from users, passes requests on and returns the answers. It can handle TLS, serve static files and protect the app from slow clients by buffering. The app now sees Nginx as the client, so pass on the original details in headers: `Host`, `X-Forwarded-For` for the address and `X-Forwarded-Proto` for http or https. Without the last one, an app often builds wrong links or redirects in a loop. The app must trust these headers only when they come from your proxy, because any client can send its own `X-Forwarded-For`.

```nginx
server {
    listen 80;
    server_name app.example.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Question: The app behind Nginx logs every visitor with the address 127.0.0.1. Why, and what do you change?
Answer: The connection to the app comes from Nginx, so that is the address the app sees. Pass the client address in a header such as X-Forwarded-For, and set up the app to trust that header only from the proxy.

## Testing and reloading the configuration
Nginx reads its files when it starts or reloads, so an edit has no effect until then. Run `nginx -t` first, because it checks the syntax and the files the configuration refers to. Then reload instead of restarting. On a reload, the main process checks the new files and starts new workers, while the old workers finish the requests they already have. No connection is refused. If the new configuration is broken, the old one stays active. A restart with a broken file is worse, since Nginx stops and cannot start again. `nginx -T` prints the full configuration from all included files, which helps when you do not know where a setting comes from.

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo nginx -T | grep -n "server_name"
sudo tail -n 20 /var/log/nginx/error.log
```

Question: Why is a reload safer than a restart on a busy server?
Answer: A reload starts new workers with the new settings while old workers finish their requests, so users notice nothing. If the new files have an error, the old configuration keeps running, but a restart would leave the server down.

# Intermediate

## How a location is chosen
Nginx does not simply use the first `location` that matches. An exact match with `=` wins at once. Otherwise Nginx finds the longest matching prefix and remembers it. If that prefix has `^~`, the search ends there. If not, Nginx tries the regular expressions in the order they appear in the file, and the first match wins. The remembered prefix is used only when no regular expression matches. So a rule such as `\.php$` can take requests that you expected a prefix to handle. Another trap is the slash at the end of `proxy_pass`. With a path or a slash there, the matched prefix is replaced. Without it, the full original path is sent.

```nginx
location = /health { return 200 "ok\n"; }

location ^~ /static/ { root /srv/www; }

location ~* \.(png|jpg|svg)$ { root /srv/images; }

# /api/users is sent to the app as /users, because of the final slash.
location /api/ { proxy_pass http://127.0.0.1:8000/; }
```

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

Question: The site opens in your browser, but a mobile app reports an untrusted certificate. What is the likely cause?
Answer: The server sends only its own certificate without the intermediate ones. Many browsers can fill that gap, but other clients cannot, so point ssl_certificate to the full chain file.

# Advanced

## Workers and the event loop
Nginx has one main process and a few worker processes, usually one per CPU core. Each worker handles thousands of connections in a single event loop: it does a little work for a connection that is ready, then moves to the next. An idle connection costs only a little memory, which is why slow clients hurt less than in a server that uses a thread for each one. The weak point is anything that blocks a worker, such as reading from a slow disk, because all its other connections wait too. `worker_connections` counts both sides, so one proxied request uses two. Raise the open file limit together with it, otherwise you see "too many open files" in the error log.

```nginx
worker_processes auto;
worker_rlimit_nofile 65536;

events {
    worker_connections 16384;
}

http {
    aio threads;
    sendfile on;
}
```

Question: How can a few worker processes serve thousands of connections, and what breaks this model?
Answer: Each worker uses an event loop that only works on connections that are ready, so waiting connections cost almost nothing. A blocking operation inside a worker, such as a slow disk read, stops every other connection of that worker.

## Caching responses from the app
With `proxy_cache`, Nginx stores answers from the app and returns them without asking the app again. Even a cache time of one second helps a very busy page. When a popular entry expires, many requests can reach the app at once. `proxy_cache_lock` lets one request fetch the new copy while others wait, and `proxy_cache_use_stale` serves the old copy during an update or an error. The serious risk is showing one user's page to another. Nginx respects `Cache-Control: private` and by default does not store answers that set a cookie, but an app that forgets these headers is not protected. Skip the cache for requests that carry a login, and send `X-Cache-Status` to see what happened.

```nginx
proxy_cache_path /var/cache/nginx keys_zone=pages:10m max_size=1g inactive=10m;

server {
    listen 80;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_cache pages;
        proxy_cache_valid 200 10s;
        proxy_cache_lock on;
        proxy_cache_use_stale updating error timeout;
        proxy_cache_bypass $cookie_session $http_authorization;
        proxy_no_cache $cookie_session $http_authorization;
        add_header X-Cache-Status $upstream_cache_status;
    }
}
```

Question: What can go wrong when you cache pages of a site with logins, and how do you prevent it?
Answer: The cache key normally does not include the user, so a page made for one user can be sent to another. Skip reading and storing the cache when a session cookie or an authorization header is present, and have the app mark personal pages as private.

## Limiting request rates fairly
`limit_req` protects an app from too many requests, such as password guessing. You choose a key, usually the client address, and a rate. `10r/s` means one request each 100 milliseconds, so a browser that loads several files at once goes over the limit immediately. `burst` allows a queue of extra requests. On its own it delays them to fit the rate, while `nodelay` serves them at once and still counts them. Rejected requests get 503 by default, so set 429 to tell clients the truth. Behind a load balancer, every client seems to have the same address and shares one limit. Use the real IP module, and trust the forwarded address only from your own proxy addresses.

```nginx
limit_req_zone $binary_remote_addr zone=login:10m rate=5r/s;

server {
    listen 80;
    set_real_ip_from 10.0.0.0/8;
    real_ip_header X-Forwarded-For;
    real_ip_recursive on;

    location /login {
        limit_req zone=login burst=10 nodelay;
        limit_req_status 429;
        proxy_pass http://127.0.0.1:8000;
    }
}
```

Question: You put Nginx behind a load balancer, and soon many normal users get 429 errors. Why, and what is the fix?
Answer: Nginx sees the load balancer's address for every request, so all users share one limit. Use the real IP module to take the client address from the forwarded header, and trust that header only from the load balancer's addresses.
