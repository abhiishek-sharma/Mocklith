---
title: In depth
level: advanced
---

## Running API checks in the build
A collection that people run by hand is soon forgotten. Newman, or Postman's own command line tool, runs an exported collection without the app and ends with an exit code that is not zero when a test fails, so a build can stop on it. Pass addresses and tokens in from the build's secret store. Run against a system whose data you control. Each run should create what it needs and remove it, or two builds at the same time will disturb each other.

Know the limits. These checks are slower than tests inside the code and tell you less about the cause of a failure. The exported file is long JSON that is hard to review, so some teams prefer API tests written as normal code. Use a small collection as a smoke test after each release, and keep the detailed cases closer to the code. With curl in scripts, add `--fail`, because curl ends with success even for a 404 or 500 answer by default.

```bash
newman run shop.postman_collection.json \
  --environment test.postman_environment.json \
  --env-var "token=$API_TOKEN" --bail

curl --fail --silent --show-error --max-time 10 \
  "https://api.example.com/health"
```

### Key points

- By default curl counts any complete HTTP answer as success, whatever the status.

### Questions

Question: A deploy script calls a health URL with curl. The server answers 500, but the script goes on. Why?
Answer: By default curl counts any complete HTTP answer as success, whatever the status. With the fail option it returns an error exit code for statuses of 400 and above, so the script can stop.

## Finding where a slow or failing request breaks
When a request fails, find out which step failed: the name lookup, the TCP connection, the TLS handshake, or the server's work. `curl -v` shows each step, the certificate and the headers in both directions. "Could not resolve host" is DNS. "Connection refused" means you reached the machine but nothing listens on that port. A timeout while connecting often means that a firewall drops the packets. `-w` prints times. They count from the start, so the server's own work is roughly the time to the first byte minus the time when TLS was ready.

`--resolve` sends a host name to an address you choose, which lets you test one server behind a load balancer or a new server before DNS changes. If curl works and the browser does not, think of cookies, cached answers or cross origin rules, which curl does not apply. Remember that verbose output can show tokens, so clean it before you share it. Do not use `-k` to silence a certificate error, because that turns off the check that protects you.

```bash
curl -o /dev/null -s -w \
  'dns %{time_namelookup}\nconnect %{time_connect}\ntls %{time_appconnect}\nfirst byte %{time_starttransfer}\ntotal %{time_total}\n' \
  "https://api.example.com/orders"

curl -v --resolve api.example.com:443:192.0.2.10 \
  "https://api.example.com/health"
```

### Key points

- The browser enforces cross origin rules to protect users and blocks a page from reading the answer unless the server allows that origin.

### Questions

Question: A request works in curl but fails in the browser with a cross origin error. Why can both be right?
Answer: The browser enforces cross origin rules to protect users and blocks a page from reading the answer unless the server allows that origin. Curl does not apply these rules, so the same server answer is shown.
