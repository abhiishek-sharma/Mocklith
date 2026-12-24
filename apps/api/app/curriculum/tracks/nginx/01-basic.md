---
title: The basics
level: basic
---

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

### Key points

- When no server_name matches the Host header, Nginx uses the default server for that port, which is normally the first one it loaded.

### Questions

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

### Key points

- The connection to the app comes from Nginx, so that is the address the app sees.

### Questions

Question: The app behind Nginx logs every visitor with the address 127.0.0.1. Why, and what do you change?
Answer: The connection to the app comes from Nginx, so that is the address the app sees. Pass the client address in a header such as X-Forwarded-For, and set up the app to trust that header only from the proxy.

## Testing and reloading the configuration
Nginx reads its files when it starts or reloads, so an edit has no effect until then. Run `nginx -t` first, because it checks the syntax and the files the configuration refers to. Then reload instead of restarting. On a reload, the main process checks the new files and starts new workers, while the old workers finish the requests they already have. No connection is refused. If the new configuration is broken, the old one stays active. A restart with a broken file is worse, since Nginx stops and cannot start again. `nginx -T` prints the full configuration from all included files, which helps when you do not know where a setting comes from.

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo nginx -T | grep -n "server_name"
sudo tail -n 20 /var/log/nginx/error.log
```

### Key points

- A reload starts new workers with the new settings while old workers finish their requests, so users notice nothing.

### Questions

Question: Why is a reload safer than a restart on a busy server?
Answer: A reload starts new workers with the new settings while old workers finish their requests, so users notice nothing. If the new files have an error, the old configuration keeps running, but a restart would leave the server down.
