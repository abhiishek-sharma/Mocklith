---
title: Interview preparation
level: advanced
---

## Quick review, tricky cases and scenarios
Nginx is rarely the only topic of an interview. It appears in talks about web back ends, operations and system design. Interviewers use it to see whether you understand what happens between a browser and an application. This lesson collects the facts that you must know without thinking, the cases that surprise people, and longer scenarios.

### Facts to know by heart

| Question | Short answer |
|---|---|
| Order of locations | `=`, longest prefix, `^~` stops, regular expressions in order, prefix |
| `root` or `alias` | add the full path, or replace the matched part |
| Slash after `proxy_pass` | the matched part is replaced |
| Reload or restart | new workers without a gap, or a stop and a start |
| 502, 504, 499 | broken answer, too late, client left |
| 413 | `client_max_body_size`, default 1 MB |
| Default balancing | weighted round robin |
| Sizes of the event model | one worker for each core, `worker_connections` for each worker |
| HTTPS file | certificate plus chain in one file |
| Rate limit method | leaky bucket |

### Cases that surprise people

- `add_header` in a location removes all `add_header` lines from outside.
- `add_header` without `always` is missing on error pages.
- A 404 page can be cached, too, if `proxy_cache_valid any` is used.
- `if` in a location is safe only with `return` and `rewrite ... last`.
- `limit_req` with an empty key counts nothing.
- A name in `proxy_pass` is looked up once at the start.
- `server_name _` means nothing. `default_server` does the work.
- Nginx does not check the certificate of a backend by default.
- The order of files in `conf.d` is alphabetical, and it decides which server is the default if none is marked.

### Nginx compared with others

| Alternative | Strong at | Compared with Nginx |
|---|---|---|
| Apache httpd | `.htaccess` files, many modules | rules for each folder without a reload, but more memory with old process models |
| HAProxy | balancing and health checks | active checks in the free version, but no file serving |
| Envoy | changes by API, meshes | made to be controlled by programs, and harder to write by hand |
| Caddy, Traefik | automatic HTTPS, discovery | less to configure, and less fine control |
| Cloud load balancer | no operation of your own | costs by use, and fewer rules |

A good answer to "why Nginx" names the need first: static files plus proxy plus cache in one small program that the team knows. It then names the limit, such as passive health checks in the free version.

In Kubernetes, an ingress controller turns Ingress objects into the configuration of a proxy. The community project **ingress-nginx** used Nginx for this and was retired in 2026. New clusters use the Gateway API or another controller. The knowledge from this course still helps, since many controllers are built on Nginx or have the same ideas.

### How to answer a scenario

Say aloud what you do in this order:

1. **Narrow it down.** All users or some? All paths or one? Since when, and what changed?
2. **Divide the path.** Browser, Nginx, application, database. Test in the middle, for example with `curl` on the server.
3. **Read, do not guess.** Error log, then the access log with both times.
4. **Stop the damage first.** Roll back, remove a broken server, serve stale answers.
5. **Prevent it.** A test, an alert or a limit.

### Exercise

Practice aloud: "After a release at 14:00, 5 percent of the requests get 502. The rest is fine. Four application servers stand behind Nginx. What do you do?" Write your answer before you read on.

### Solution

"Five percent and not all suggests one part of the group. I group the 502 lines of the access log by upstream address. If one server appears in all of them, I take it out with `down` and a reload, and the users are fine again. If all appear equally, it is not one machine. Then I look at the message in the error log. `Connection refused` means a process that is not running, `prematurely closed` means crashes or a keepalive problem. The release at 14:00 is the first suspect, so I roll it back if removing one server does not help. Afterwards I ask why Nginx did not hide the failure: probably these are POST requests, which are not repeated, or the server fails after it accepted the request. For the future, the release should go server by server with a health check, and we alert on 5xx for each upstream."

This answer is strong because each step gives information or stops the damage, and because it explains why only a part of the users was affected.

### Exercise

Design question: "A news site expects a hundred times its usual traffic tomorrow evening, and the application cannot be changed. What can you do with Nginx?"

### Solution

Nearly all visitors read the same few pages without a login, so a cache is the strongest tool. Store public pages for 5 to 10 seconds, with a lock and with stale answers while an update runs. The application then gets a few requests per page and minute, however many visitors come. Exclude logged-in users and the editors. Check for `Set-Cookie`, which would prevent storing. Send static files with long cache times and a checksum in the name, and compress text. Raise `worker_connections` and the limit for open files, and check the network line, since traffic may be the real limit. A content delivery network in front solves that. Limit expensive paths such as search by address. Test today with a load tool, and prepare a static copy of the start page for the worst case.

### Key points

- Start with the narrowing questions, and read the logs before you name a cause.
- Explain why something happens, not only which directive repairs it.
- Say the limits of the free version: passive checks and no command to delete cache entries.
- Caching with stale answers is the strongest tool against peaks of public traffic.

### Questions

Question: Describe what happens from the moment a user types https://www.example.com/api/users until the application answers.
Answer: The browser resolves the name, opens a connection to port 443 and does the TLS handshake, in which SNI selects the certificate. Nginx picks the server block and then the location, checks limits and access, and chooses a server from the upstream. It sends the request with forwarded headers over a kept connection, buffers the answer, compresses it if useful, sends it and writes the log line.

Question: When would you choose something other than Nginx?
Answer: If backends change every minute and are controlled by programs, Envoy with its API fits better. For pure balancing with active health checks in the free version, HAProxy is strong. In a cloud, a managed load balancer removes the operation. Nginx is the right choice for static files, proxy and cache together.

Question: A page takes 8 seconds, but only for users far away. What do you check?
Answer: I compare request_time and upstream_response_time in the log. If the application is fast, the time goes into the distance: many round trips and large files. HTTP/2 or HTTP/3, session reuse, compression, long cache times and a delivery network near the users help. More application servers do not.

Question: How do you change the configuration of ten Nginx servers safely?
Answer: The files are in Git. The pipeline runs nginx -t with the same version, then deploys to one server, reloads it and checks status codes and times. If it is good, the others follow in groups. A rollback is the previous commit. Nobody edits on a server by hand.

Question: Two locations match the same request. Which security problem can come from this?
Answer: A regular expression can take a request away from a protected prefix. If /admin/ has auth_basic, but a location for .php files exists without it, /admin/index.php is handled by the second one without a login. Use ^~ for the protected prefix, or set the protection at the server level.
