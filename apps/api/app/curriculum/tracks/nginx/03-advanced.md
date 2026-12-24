---
title: In depth
level: advanced
---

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

### Key points

- Each worker uses an event loop that only works on connections that are ready, so waiting connections cost almost nothing.

### Questions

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

### Key points

- The cache key normally does not include the user, so a page made for one user can be sent to another.

### Questions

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

### Key points

- Nginx sees the load balancer's address for every request, so all users share one limit.

### Questions

Question: You put Nginx behind a load balancer, and soon many normal users get 429 errors. Why, and what is the fix?
Answer: Nginx sees the load balancer's address for every request, so all users share one limit. Use the real IP module to take the client address from the forwarded header, and trust that header only from the load balancer's addresses.
