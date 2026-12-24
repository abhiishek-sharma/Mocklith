---
title: Evidence from running systems
level: intermediate
---

## Log messages that help later
At night an order fails. In the morning you want to know why, but the program has long gone on. What it wrote down is all you have. A **log** is the memory of a program. Whether you find the cause in five minutes or not at all is decided on the day when you write the log lines.

### Levels

| Level | Use | Who reacts |
|---|---|---|
| DEBUG | details for developers | nobody, usually off |
| INFO | important normal events: started, order saved | nobody |
| WARNING | unusual, but handled: second try, old setting | look at it some day |
| ERROR | an operation failed | look at it today |
| CRITICAL | the whole program cannot go on | now |

The most common mistake is to log everything as an error. If a user types a wrong password, this is normal, so INFO at most. When every day has 5000 errors, nobody sees the 5001st.

### What belongs in a line

A good line answers: when, where, what, about which thing, with what result.

```python
import json
import logging
import sys


class JsonFormatter(logging.Formatter):
    def format(self, record):
        entry = {"level": record.levelname, "event": record.getMessage()}
        return json.dumps({**entry, **getattr(record, "data", {})})


handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonFormatter())
log = logging.getLogger("shop")
log.addHandler(handler)
log.setLevel(logging.INFO)


def charge(order_id, amount, limit):
    data = {"order": order_id, "amount": amount}
    if amount > limit:
        log.warning("refused", extra={"data": {**data, "limit": limit}})
        return False
    log.info("charged", extra={"data": data})
    return True


charge(981, 20, limit=100)
charge(982, 500, limit=100)
```

Output:
```text
{"level": "INFO", "event": "charged", "order": 981, "amount": 20}
{"level": "WARNING", "event": "refused", "order": 982, "amount": 500, "limit": 100}
```

This is **structured logging**: the event has a fixed text, and the values are fields. You can then search for all events `refused` with an amount over 300. In a sentence such as "Could not charge 500 for order 982" this is hard. (A real formatter also adds the time and the name of the program. They are left out here, so that the output is always the same.)

Notice that the refusal also logs the **limit**. Log the values on which the decision was based. "Refused" without a reason only leads to the next question.

### One ID for each request

A server handles many requests at the same time, and their lines are mixed. Give each request an ID when it arrives, put it into every line and pass it on to the services that you call, usually in a header. One search then shows the whole story of one request through all services. Return the ID to the user in error messages, so that a report contains it.

### Errors

Log an error **once**, at the place where it is handled, with its stack trace. In Python use `log.exception("import failed")` in the `except` block. If each layer logs the error and raises it again, one failure looks like five. If you only write `log.error(str(error))`, the trace is gone, and for a `KeyError` you see just `'price'`.

### What must never be logged

Passwords, tokens, session cookies, card numbers, keys, and personal data without a reason. Logs are copied to many places and read by many people. Take care with "log the complete request", since login requests contain passwords. Filter known fields such as `authorization` and `password` centrally.

### How much?

Too little and you are blind. Too much costs money and hides what matters. Useful places are the borders of the system: a request comes in, a call goes out and returns, a job begins and ends, with its duration and result. Inside a loop over 100,000 rows, log a summary and not each row. Make it possible to change the level while the program runs, so that you can turn on DEBUG for one module for ten minutes.

### Exercise

Improve these three lines of an import program: `log.info("here")`, `log.error("Error!")`, `log.info(f"User {user} logged in")`, where `user` is an object with all its fields.

### Solution

- `log.info("import started", extra={"data": {"file": name, "rows": len(rows)}})`. It says what begins and how large it is.
- `log.exception("import failed", extra={"data": {"file": name, "row": number}})`, once, where the error is handled. File and row lead directly to the bad data, and the trace is included.
- `log.info("login", extra={"data": {"user_id": user.id}})`. The whole object may print the email or the hash of the password. The ID is enough to find the user.

### Key points

- Use levels by the reaction that is needed, and keep ERROR for real failures.
- Log fixed event names with values as fields, and include the values behind a decision.
- An ID for each request connects all lines of one operation, across services too.
- Log an error once with its trace, and never log secrets.

### Questions

Question: Why does a request ID make production logs much more useful?
Answer: Many requests write at the same time, so their lines are mixed. A shared ID lets me filter to one request and follow it in order, also across services, to the first thing that went wrong. If the user sees the ID in the error message, the report leads me directly to the lines.

Question: What is structured logging?
Answer: Each entry is a record with fields, often as JSON, instead of a sentence. The event has a fixed name, and values such as order_id or duration are separate fields. So I can filter, count and draw charts without taking texts apart.

Question: What should you not write into logs?
Answer: Passwords, tokens, cookies, card numbers, keys and personal data that is not needed. Logs are stored for a long time and read by many people and tools. I filter such fields centrally and log IDs instead of whole objects.

Question: Why is it a problem to log an exception in every layer?
Answer: One failure then appears several times, so counts and alarms are wrong and the log is hard to read. I add context when I pass the error on, and log it once with the full trace at the place where it is handled.

## Reading logs, metrics and traces
Now you sit in front of a failure in a running system. You cannot stop it and look inside. You have three kinds of evidence, and each answers another question. **Metrics** tell you that something is wrong and since when. **Traces** tell you where. **Logs** tell you why.

### Metrics: since when, and how much

A metric is a number over time: requests per second, share of errors, duration, memory. Begin here:

1. **When did it begin?** A sudden jump points to an event such as a release, a setting or an outage. A slow rise points to something that grows: data, memory, users.
2. **Who is affected?** All, or only one version, one server, one region, one customer?
3. **What changed at the same moment?** Lay the curves over each other.

For durations, do not look at the average. If 95 of 100 requests take 50 milliseconds and 5 take 4 seconds, the average looks harmless.

```python
times = sorted([50] * 95 + [4000] * 5)


def percentile(values, percent):
    return values[max(0, round(len(values) * percent / 100) - 1)]


print("average", sum(times) / len(times))
for percent in (50, 95, 99):
    print(f"p{percent}", percentile(times, percent))
```

Output:
```text
average 247.5
p50 50
p95 50
p99 4000
```

**p99** means that 99 percent of the requests were at most this slow. The average describes no real request at all. The p99 shows that some users wait four seconds.

### Traces: where

A **distributed trace** follows one request through all services. Each step is a **span** with a start and a duration:

```text
GET /checkout                      1850 ms
  cart-service  GET /cart            40 ms
  price-service POST /prices       1700 ms
    db  SELECT ... (x 85)          1640 ms
  tax-service   GET /tax             60 ms
```

You see at once where the time goes. 85 queries in one step are a well known pattern, the N+1 problem: one query for a list, and then one more for each entry. No log line would show this so clearly.

### Logs: why

With the time, the service and the request ID from the first two, search the logs. Some habits help:

- **Read forward from the first error**, not backward from the last one. If the database fails, hundreds of errors follow.
- **Look at the lines before the error.** What was the last normal event?
- **Compare with a good request** of the same kind.
- **Look for what is missing.** "Mail sent" should follow "order saved" and does not. A missing line is evidence too.

On a server with plain files, a few commands are enough:

```bash
grep "req=b2" app.log
grep -c "ERROR" app.log
grep "ERROR" app.log | sed 's/[0-9]\+/N/g' | sort | uniq -c | sort -rn | head
journalctl -u shop --since "10 minutes ago"
```

The third line counts kinds of errors. `sed` replaces all numbers with N, so that "order 981 failed" and "order 982 failed" become the same line. The most frequent kinds are at the top.

```python
import re
from collections import Counter

lines = [
    "ERROR order 981 failed: timeout after 3000 ms",
    "INFO order 982 saved",
    "ERROR order 983 failed: timeout after 3001 ms",
    "ERROR no such file: 77.pdf",
]
kinds = Counter(re.sub(r"\d+", "N", x) for x in lines if x.startswith("ERROR"))
for text, count in kinds.most_common():
    print(count, text)
```

Output:
```text
2 ERROR order N failed: timeout after N ms
1 ERROR no such file: N.pdf
```

### Traps

- **Clocks differ.** Two servers can be apart by some seconds, so the order of lines from different machines is not certain. Traces and IDs are more reliable than times.
- **Time zones.** Logs are in UTC, the user reports local time, the chart shows a third one.
- **Sampling.** Many systems keep only a part of the traces. Yours may not be there.
- **Two curves that rise together** are no proof that one causes the other. Both may follow the number of users.

### Exercise

Since 14:05 the share of errors is 8 percent. All errors come from one of twelve servers. The last release was yesterday. What is your first hypothesis, and what do you do?

### Solution

8 percent is about one twelfth, so this one server fails nearly always and the others are fine. So it is not the code of yesterday, which runs everywhere, but something about this machine: a full disk, a broken connection, an expired certificate, another configuration. First take it out of the traffic, and the users have no more errors. But do not restart it yet. Look at its logs from 14:04 on, its disk and memory, and compare its configuration with a healthy one. After that, replace it.

### Key points

- Metrics show that and since when, traces show where, logs show why.
- Look at percentiles, not at averages.
- Read from the first error forward, compare with a good request, and notice missing lines.
- Be careful with clocks, time zones and curves that only look related.

### Questions

Question: How do logs, metrics and traces differ, and how do you use them together?
Answer: Metrics are numbers over time and show that something is wrong, since when and for whom. A trace follows one request through all services and shows where the time or the error is. Logs give the details about the reason. I usually go through them in this order.

Question: Why is the average response time misleading?
Answer: A few very slow requests hardly change it, and it may describe no real request. Percentiles show what users experience. If p50 is 50 milliseconds and p99 is four seconds, one request in a hundred is terrible, although the average looks fine.

Question: The log contains hundreds of different errors within one minute. Where do you begin?
Answer: With the first one in time, because the others are often its results. I group the messages by kind, look for the first occurrence of each kind, and check the last normal lines before it. Metrics tell me the exact beginning.

Question: What can you conclude when only one of many servers produces errors?
Answer: The code is probably not the cause if all run the same version. I look for a local difference: disk, memory, network, certificate or configuration. I take the server out of the traffic first and examine it before I restart or replace it.

## Problems with the network and HTTP
"The service is not reachable" can mean ten different things: a wrong name, a closed port, a firewall, an expired certificate, a busy server. Each layer has its own error. If you go through the layers in order, you know after a few commands who is responsible.

### Layer by layer

| Step | Question | Command |
|---|---|---|
| 1. Name | does the name lead to an address? | `getent hosts api.example.com` or `dig +short api.example.com` |
| 2. Port | does something listen there? | `nc -vz api.example.com 443` |
| 3. TLS | is the certificate valid? | `openssl s_client -connect api.example.com:443 -servername api.example.com` |
| 4. HTTP | what does the server answer? | `curl -v https://api.example.com/health` |
| 5. Application | does it accept your request? | `curl` with the real headers and body |

`curl -v` does all of this in one call and shows each step. Lines with `*` are about the connection, `>` is what you send, and `<` is what comes back.

### Reading the errors

| Message | Meaning | Look at |
|---|---|---|
| `Could not resolve host` | the name is unknown | spelling, DNS, the network you are in |
| `Connection refused` | the machine answered, nothing listens on this port | is the service running, on which port and address? |
| `Connection timed out` | no answer at all | firewall, wrong address, network |
| `certificate has expired` | the certificate, or your clock | date of the certificate, time of your machine |
| `Connection reset by peer` | the other side broke off | crash, time limit or a proxy in between |
| 401, 403 | who are you, or you may not | token, permissions |
| 404 | reached the server, unknown path | address, and which server answered |
| 502, 503, 504 | the proxy did not get a good answer from the service behind it | the service, not the proxy |

Refused and timed out are often confused. **Refused** is a quick and clear answer: the machine is there. **Timed out** is silence, usually because a firewall drops the packets.

You can see the first one on your own machine:

```python
import socket

listener = socket.socket()
listener.bind(("127.0.0.1", 0))
port = listener.getsockname()[1]


def try_port(port):
    try:
        socket.create_connection(("127.0.0.1", port), timeout=1).close()
        return "open"
    except ConnectionRefusedError:
        return "refused"


print(try_port(port))
listener.listen()
print(try_port(port))
listener.close()
```

Output:
```text
refused
open
```

Before `listen`, the port belongs to the program, but nobody accepts connections. This is what you see while a service is still starting.

### Reached the wrong place

A surprising number of problems are of this kind: the request arrived, but somewhere else. `localhost` in a container is the container itself. A service that listens only on `127.0.0.1` is not reachable from outside, so it must listen on `0.0.0.0`. An old DNS entry leads to the old server. A proxy from an environment variable takes the request. `curl -v` shows the address that is really used. On the server, `ss -ltnp` lists which program listens on which address and port.

### Slow, but where?

```bash
curl -s -o /dev/null https://api.example.com/orders -w \
'name %{time_namelookup}s connect %{time_connect}s tls %{time_appconnect}s
first byte %{time_starttransfer}s total %{time_total}s
'
```

The times are added up from the start. A long name step points to DNS. A long way between `tls` and `first byte` means that the server is thinking. A long way between `first byte` and `total` means that the answer is large or the line is slow.

### It works in curl but not in the browser

Then the difference is in what the browser adds: cookies, cached files, or the rules for **CORS**. A script on one origin may read an answer from another origin only if the server allows it with the header `Access-Control-Allow-Origin`. The request may well have arrived and been carried out. Only the page may not read the answer. This is a rule of browsers, so it does not exist for `curl` or between servers. It is repaired on the server, not in the page.

If it works in the browser but not in your program, copy the request as cURL from the network tab and remove headers until it fails. The last one that you removed is the difference.

### Exercise

A service in one container calls `http://localhost:5432` and gets `Connection refused`. The database runs in another container and works. On the laptop of the developer, without containers, everything is fine. Explain it.

### Solution

`localhost` always means the machine itself, and in a container that is the container. Nothing listens on port 5432 there, so the answer is "refused" and comes at once. On the laptop, program and database share the same `localhost`. In a common network, the service must use the name of the database container, for example `db:5432`. The address belongs into the configuration, so that both environments work with the same code. The kind of error was the hint: a firewall would have led to a timeout.

### Key points

- Go through the layers: name, port, TLS, HTTP, application.
- Refused means that nobody listens there, and timed out means that no answer came.
- 502, 503 and 504 come from a proxy and point to the service behind it.
- `localhost` in a container is the container.
- CORS is enforced only by browsers and repaired on the server.

### Questions

Question: What is the difference between "connection refused" and "connection timed out"?
Answer: Refused is a quick answer from the machine: nothing accepts connections on this port, so the service is down or listens elsewhere. Timed out means that no answer came at all, usually because of a firewall, a wrong address or a broken route.

Question: A request works with curl but fails in the browser with a CORS error. Why?
Answer: Browsers do not let a page read answers from another origin unless the server allows it by header. curl has no such rule. The request may have reached the server. I add the right headers on the server for the origins that are allowed.

Question: Users see 502 errors. Where do you look?
Answer: 502 comes from a proxy or load balancer that got no valid answer from the application behind it. So I look at the application: is it running, does it crash, does it listen on the expected port? The log of the proxy names the server that it tried to reach.

Question: How do you find out why an HTTPS call is slow?
Answer: I measure the parts with curl and its timing variables: name lookup, connection, TLS, first byte and total. A large gap before the first byte means that the server needs the time, so I look at its trace. A large gap after it means a big answer or a slow connection.

## It works on my machine
The code is the same, and yet it runs on your laptop and fails on the server. Something that is **not** the code must be different. The art is to find this difference in a systematic way instead of trying around on the server.

### What can differ

| Area | Examples |
|---|---|
| Versions | language, libraries, database, browser |
| Configuration | environment variables, configuration files, feature switches |
| Files | upper and lower case in names, line endings, missing files, rights |
| System | operating system, processor type, time zone, language, limits |
| Data | empty tables here, ten years of history there |
| Network | proxy, firewall, names |
| State | caches, old build results, a database with older migrations |
| Load | one user here, a thousand there |

File names are a classic. On Windows and in the usual setting of macOS, `import "./Header"` finds a file `header.js`. Linux makes a difference and does not find it. So a build works on every laptop and fails only on the server.

### Let the program report its environment

Log the important facts once at the start. This saves guessing:

```python
import hashlib
import json


def describe(settings, secret_names=("token", "password")):
    safe = {}
    for name, value in sorted(settings.items()):
        hidden = any(word in name.lower() for word in secret_names)
        if hidden:
            value = "set" if value else "MISSING"
        safe[name] = value
    text = json.dumps(settings, sort_keys=True).encode()
    return safe, hashlib.sha256(text).hexdigest()[:8]


laptop = {"db_host": "localhost", "api_token": "abc", "page_size": 20}
server = {"db_host": "db", "api_token": "", "page_size": "20"}
for settings in (laptop, server):
    print(*describe(settings))
```

Output:
```text
{'api_token': 'set', 'db_host': 'localhost', 'page_size': 20} 5e1f1c67
{'api_token': 'MISSING', 'db_host': 'db', 'page_size': '20'} 1a738184
```

You see two things that would take long to find otherwise: the token is missing on the server, and the page size is a text there, because environment variables are always texts. The secret itself is not printed. The short sum at the end shows quickly whether two servers have the same settings.

### Ask the machine

Do not ask "should be installed", ask the machine that fails:

```bash
which python && python --version
python -c "import requests; print(requests.__version__, requests.__file__)"
env | sort | cut -d= -f1
ls -la config/
date; locale; id; df -h; ulimit -n
```

`which` and `__file__` often bring the surprise: another installation runs than the one that you updated. `cut` shows only the **names** of the variables, so that no secrets land on the screen or in a ticket.

### See what a program really opens

If a program says only "configuration not found", ask the system which files it tries. On Linux:

```bash
strace -f -e trace=openat,connect ./shop 2>&1 | grep -v "/usr/lib"
```

```text
openat(AT_FDCWD, "/root/.config/shop/config.toml", O_RDONLY) = -1 ENOENT
openat(AT_FDCWD, "/etc/shop/config.toml", O_RDONLY) = -1 EACCES
```

`strace` shows every call to the operating system. `ENOENT` means that the file does not exist, `EACCES` that the rights are missing. Now you know both paths and both reasons, without the source code. It slows a program down considerably, so use it with care in production. On macOS and Windows there are similar tools, such as `fs_usage` and Process Monitor.

### Prevent it

- **Fixed versions**: a lock file for libraries, a fixed version of the language and of the database.
- **The same image** from the laptop to production, so that only the configuration differs.
- **Check the configuration at the start**, and stop with a clear message if something is missing. A crash at the start is better than a strange failure at night.
- **Build from nothing** on a server, so that a forgotten file is noticed.

### Exercise

A program reads `PRICE_FACTOR` and `PRICE_FILE` from the environment and works. On one server the log says `ValueError: could not convert string to float: '0,9'`. On another one it says `No such file or directory: '/data/prices.csv\r'`, although the file is there. Explain both.

### Solution

In the first case, somebody wrote the number with a decimal comma. The program is right to refuse it. In the second, look at the end of the name: `\r`. The file with the settings was saved on Windows, where lines end with the two characters `\r\n`. The Linux tool that reads it removes only `\n`, so `\r` stays as part of the value, and a file with such a name does not exist. On the screen this character is invisible. Only the exact form in the message shows it. `cat -A .env` shows Windows line ends as `^M$`. Save the file with Unix line ends, and check all settings at the start of the program.

### Key points

- If the code is equal, look for differences in versions, configuration, files, data, state and system.
- Let the program print its environment at the start, without secrets.
- Ask the failing machine itself, and use `strace` to see which files it opens.
- Lock files, one image for all environments and a check at the start prevent most cases.

### Questions

Question: A program works on your laptop and fails on the server. How do you find the reason?
Answer: I compare the two environments systematically: versions, configuration, files and rights, data, time zone and network. I ask the server itself, for example with which, version commands and the start log. Then I make the differences equal step by step until the behavior changes.

Question: A build works on macOS but fails on Linux with "file not found", although the file is there. What is a likely cause?
Answer: The name differs in upper and lower case, for example Header.js and header.js. The usual file system of macOS does not distinguish them, and Linux does. I correct the import and let the build server run on Linux, so that it is noticed early.

Question: What does strace show, and when do you use it?
Answer: It shows the calls of a process to the operating system, such as opening files and connections, with their results. I use it when a program gives only a vague error, for example to see which configuration file it really looks for and whether the rights are missing. It slows the program down.

Question: How do you prevent "it works on my machine" problems?
Answer: With fixed versions in a lock file, the same container image in all environments, configuration from outside that is checked at the start, and a build from a clean state on a server. Then only data and load differ.
