---
title: Automation, debugging and security
level: advanced
---

## curl in scripts that tell the truth
A release script calls the health address of the new version. The server answers 500, and the script goes on and sends all users to the broken version. This happens because curl, by default, is content with **any** complete answer.

### Exit codes

Every program ends with a number, the exit code. 0 means success, and scripts decide by it. For curl a 500 is a success, since the transfer worked. The option `--fail` changes that:

```bash
curl -sS http://localhost:3000/orders/9; echo "exit $?"
curl -sS --fail http://localhost:3000/orders/9; echo "exit $?"
```

```text
{"error":"not found"}
exit 0
curl: (22) The requested URL returned error: 404
exit 22
```

With `--fail`, statuses from 400 on give the exit code 22, and the body is not shown. `--fail-with-body` does the same but keeps the body, which often holds the reason.

| Code | Meaning |
|---|---|
| 6 | the name could not be resolved (DNS) |
| 7 | no connection, for example nothing listens on the port |
| 22 | status 400 or higher, only with `--fail` |
| 28 | time limit reached |
| 35 | TLS handshake failed |
| 52 | the server sent nothing |
| 56 | the connection broke while receiving |
| 60 | the certificate could not be verified |

### Time limits

Without a limit, a script can hang for a very long time. Use two:

```bash
curl -sS --fail --connect-timeout 3 --max-time 10 http://localhost:3000/slow
```

`--connect-timeout` is for opening the connection, `--max-time` for everything together.

### Repeating

```bash
curl -sS --fail --retry 5 --retry-connrefused --retry-max-time 60 \
  http://localhost:3000/orders
```

`--retry` repeats after time limits and after the statuses 408, 429, 500, 502, 503 and 504, with growing pauses. If the server sends `Retry-After`, curl respects it. A refused connection counts only with `--retry-connrefused`, which is right after starting a server. Be careful with `POST`: a repeat can create a second order, unless the API accepts an idempotency key.

### Status and body in one call

```bash
status=$(curl -sS -o answer.json -w '%{http_code}' http://localhost:3000/orders)
if [ "$status" != 200 ]; then
  echo "unexpected status $status" >&2
  cat answer.json >&2
  exit 1
fi
```

`-w` writes information after the transfer, here the status. The body goes into a file, so the two do not mix. If no answer came at all, the status is `000`.

### Reading JSON with jq

Never take JSON apart with `grep` or `cut`. The tool **jq** understands it:

```bash
curl -sS --fail http://localhost:3000/orders |
  jq -r '.[] | select(.quantity > 1) | .id'

jq -n --arg item "$ITEM" '{item: $item, quantity: 1}' |
  curl -sS --fail --json @- -H "Authorization: Bearer $TOKEN" \
    http://localhost:3000/orders
```

`-r` prints texts without quotes. In the second command, jq **builds** the JSON. If you put `$ITEM` directly into a text, a quote in the name breaks the body. `@-` means "read the data from the standard input".

### Pipes hide errors

In `curl ... | jq ...`, the shell looks only at the last program. If curl fails, jq gets nothing, and an empty input is fine for it. So begin scripts with three settings:

```bash
set -euo pipefail

check() {
  false | cat
}

if check; then echo "looks fine"; else echo "error noticed"; fi
set +o pipefail
if check; then echo "looks fine"; else echo "error noticed"; fi
```

Output:
```text
error noticed
looks fine
```

`-e` ends the script at the first error, `-u` complains about unknown variables, and `pipefail` gives the pipe the error of any part.

### Secrets

A token in the command line can be seen in the list of processes. A config file avoids it:

```bash
umask 077
printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" > auth.conf
curl -sS --fail --config auth.conf http://localhost:3000/orders
rm auth.conf
```

`umask 077` lets only you read the new file. In a build, switch off the output of commands (`set +x`) near secrets.

### Waiting for a server

```bash
for attempt in $(seq 1 30); do
  if curl -sS --fail --max-time 2 -o /dev/null "$URL/health" 2>/dev/null; then
    echo "ready after $attempt attempts"
    exit 0
  fi
  sleep 1
done
echo "not ready after 30 attempts" >&2
exit 1
```

Without the last two lines, the script would go on even if the server never became ready.

### Exercise

Find the mistakes: `curl -k https://test.example.com/health && ./release.sh`.

### Solution

There is no `--fail`, so a 500 starts the release. There is no time limit, so it can hang. `-k` accepts every certificate, so the answer may come from any machine. Better: `curl -sS --fail --max-time 10 --retry 3 https://test.example.com/health && ./release.sh`. If the test system has a certificate of your own authority, name it with `--cacert company-ca.pem`.

### Key points

- Without `--fail`, a 404 or 500 is a success for curl.
- Always set `--max-time` in scripts.
- `-w '%{http_code}'` and `-o` separate status and body.
- Use jq to read and to build JSON.
- `set -euo pipefail` stops errors in pipes from disappearing.

### Questions

Question: A release script calls a health address with curl. The server answers 500, but the script continues. Why?
Answer: curl treats every complete HTTP answer as success and ends with 0. With --fail it returns the exit code 22 for statuses from 400 on, so the script can stop.

Question: What do the exit codes 6, 7 and 28 of curl mean?
Answer: 6 means that the host name could not be resolved. 7 means that no connection was possible, for example because nothing listens on the port. 28 means that a time limit was reached.

Question: Why is it risky to put a shell variable directly into a JSON text?
Answer: A quote, a backslash or a line break in the value breaks the JSON or even changes its structure. I let jq build the document with --arg, which escapes the value correctly.

Question: When is an automatic retry of a POST a problem?
Answer: If the first request was handled and only the answer was lost, the repeat does the work a second time. It is safe only if the server recognizes the repeat, for example by an idempotency key.

## Collections in the build with Newman
A collection that people start by hand is forgotten after two weeks. In the build it runs after each change. For this there are programs without a window: **Newman**, an open source tool for Node.js, and the **Postman CLI**, a program from the makers of Postman that also knows the workspaces in the cloud.

### A first run

Export the collection and the environment as files. Then:

```bash
npm install --save-dev newman

npx newman run orders.postman_collection.json \
  --environment test.postman_environment.json \
  --env-var "token=$API_TOKEN" \
  --iteration-data cases.json \
  --timeout-request 10000 \
  --reporters cli,junit \
  --reporter-junit-export results/api.xml
```

- `--env-var` sets a value from the build, so that the token is not in the file.
- `--iteration-data` is the file with cases.
- `--folder "Orders"` would run only one folder, and `--bail` stops at the first error.
- The report in JUnit format is understood by nearly all build systems, which then show each failed test.

The most important result is the exit code: 0 if all tests passed, and another number if not. So the build stops by itself.

With the Postman CLI you sign in with a key and can start a collection by its id: `postman collection run <id> -e <environment id>`. Then nobody has to export files, but the build depends on the cloud and on what somebody changed there a minute ago.

### File or cloud?

| Question | Files in the repository | Collection in the cloud |
|---|---|---|
| fits the version of the API | yes, same commit | not guaranteed |
| review of changes | with the code, but JSON is long | in the app |
| editing | export after each change | at once |
| works without the service | yes | no |

For tests that decide about a release, the state must belong to the version of the code. So files are usually the better choice.

### A job in the build

```yaml
api-checks:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with:
        node-version: 22
    - run: npm ci
    - run: node shop.mjs &
    - run: >-
        curl -sS --fail --retry 20 --retry-connrefused --retry-delay 1
        -o /dev/null http://localhost:3000/orders
    - run: >-
        npx newman run tests/orders.postman_collection.json
        --env-var baseUrl=http://localhost:3000
        --env-var token=demo-token
```

The third step from the end starts the server in the background, and the next one waits until it answers. Without waiting, the first requests fail now and then. The `>-` in YAML joins the lines into one.

### Which tests, and when?

- **For each change**: run the whole collection against a server that the build has started, with a fresh database.
- **After a release**: run a small folder "Smoke" against the real system. It only reads, or creates and deletes one marked object.
- **Every hour**: a monitor with the same small folder.

### Making failures easy to read

The person who sees the red build does not know your collection. Help them:

- Give tests full sentences as names: "refuses an order without a token".
- Put the received value into the message: `pm.expect(code, JSON.stringify(body))`.
- Store the report as a file of the build.
- Keep folders independent, so that one can be run alone.

### The limits of this approach

Know them, since interviewers ask. API checks in a collection run from outside. They are slower than tests in the code, and when one fails, you see the symptom and not the place. The exported JSON is hard to review: a change in one script appears as a long line with escaped characters. Large collections with much logic in scripts become programs without types, without a debugger and without good reuse.

Many teams therefore do this: detailed cases in the test code of the service, and a small collection for exploring, for documentation and as a smoke test. If testers without access to the code do most of the API tests, a large collection can be the right way.

### Unstable runs

If the build is red now and then, look for these reasons first: fixed test data that two runs share, no waiting for the server, limits for the response time, an order of requests that must not change, and a test system that others are using at the same time. Repeating the run until it is green hides the problem.

### Exercise

The build is green, but the report shows 0 tests. The command was `npx newman run orders.postman_collection.json --folder orders`. The folder in the collection is called "Orders". What do you change, also for the future?

### Solution

Give the exact name of the folder. Depending on the version and the options, a wrong name can end with an error or simply run nothing, so do not rely on it. Add a step that reads the JUnit file and fails if the number of tests is smaller than expected. A check that checks nothing is worse than none, because everybody trusts it.

### Key points

- Newman runs an exported collection and returns an exit code for the build.
- Pass addresses and tokens from the build, never in the file.
- Keep the collection in the repository, so that it fits the version of the API.
- Wait for the server before the first request.
- Detailed cases belong closer to the code, and a small collection is a good smoke test.

### Questions

Question: How do you run Postman tests in a build?
Answer: I keep the exported collection in the repository and run it with Newman or the Postman CLI against a server that the build has started. Address and token come from the secret store of the build. A failed test gives an exit code other than 0, and the JUnit report shows the details.

Question: What are the disadvantages of API tests in a collection compared with tests in code?
Answer: They are slower, show only the outside symptom, and the exported JSON is hard to review. Logic in scripts lacks types, a debugger and good reuse. They are strong for exploring, documentation and smoke tests.

Question: Which requests belong into a smoke test after a release?
Answer: A few that prove the main parts are connected: the health address, signing in, one read from the database, perhaps creating and deleting one marked object. It must take seconds and must not disturb real data.

## How curl, Postman and browsers differ
"It works in Postman, but not in our page." This sentence appears in every web project. Both sides are right, because the tools follow different rules.

### CORS exists only in browsers

A page from `https://shop.example.com` calls an API at `https://api.example.com`. That is another **origin**: scheme, host and port together. The browser allows the page to read the answer only if the server permits it with a header:

```text
Access-Control-Allow-Origin: https://shop.example.com
```

For requests that are not simple, for example with JSON or an `Authorization` header, the browser first asks with the method `OPTIONS`. This is the **preflight**. You can repeat it with curl:

```bash
curl -i -X OPTIONS https://api.example.com/orders \
  -H "Origin: https://shop.example.com" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type,authorization"
```

The answer must name the origin, the method and the headers. If one is missing, the browser stops the call. curl and Postman ignore all of this, because the rule protects users of a browser from foreign pages. A tool on your computer needs no such protection. So a good answer in Postman proves nothing about CORS.

A small model of the decision:

```javascript
function browserAllows(request, answer) {
  if (answer.origin !== request.origin && answer.origin !== "*") return "origin";
  if (!answer.methods.includes(request.method)) return "method";
  const missing = request.headers.find((name) => !answer.headers.includes(name));
  return missing ? `header ${missing}` : "allowed";
}

const request = {
  origin: "https://shop.example.com",
  method: "POST",
  headers: ["content-type", "authorization"],
};
const answer = {
  origin: "https://shop.example.com",
  methods: ["GET", "POST"],
  headers: ["content-type"],
};
console.log(browserAllows(request, answer));
answer.headers.push("authorization");
console.log(browserAllows(request, answer));
```

Output:
```text
header authorization
allowed
```

### Cookies

- **Browser**: stores cookies and sends them by strict rules (`SameSite`, `Secure`, path).
- **Postman**: has a cookie jar for each host and sends stored cookies again. A sign-in from an hour ago can still work without your notice.
- **curl**: sends nothing unless you use `-b`.

If a request without a token works in Postman, look at the cookies before you report a hole in the API. Clear the jar and try again.

### Redirects

Postman and browsers follow redirects by themselves, and curl only with `-L`. Two effects surprise people:

- After 301, 302 and 303, a `POST` usually becomes a `GET`. So "creating" leads to a list, with status 200 and nothing created. The statuses 307 and 308 keep the method and the body.
- The `Authorization` header is not sent on to **another host**, for good reasons. The second server then answers 401.

If you call `http://` and the server sends you to `https://`, both effects can happen. Write the right address at once.

```bash
curl -sIL http://localhost:3000/old-orders | grep -i -E '^(HTTP|location)'
```

This shows each step of a chain of redirects. With the practice server you see that `HEAD` is refused there after the redirect, so use the form with `-D -` from the first lesson if a server treats `HEAD` in another way.

### Compression and caching

Browsers and Postman ask for compressed answers with `Accept-Encoding: gzip, br` and unpack them. curl does this only with `--compressed`. If you add the header by hand, you see binary data on the screen.

Browsers also have a cache. A request with status "304 Not Modified" or "from disk cache" does not show the present state. In the developer tools you can switch the cache off.

### Certificates

A browser trusts the authorities of the system or its own list. curl uses a list of the system or of its build. Postman has its own and a setting for more. In companies with an own authority, a request can work in one tool and fail in another. The right answer is to add the authority: `--cacert` for curl, and the field for CA certificates in the settings of Postman. Switching the check off (`-k`, or the switch for certificate verification) means that anybody on the way can read and change everything. Use it at most for a short test on your own machine.

If the server wants a certificate **from you** (mutual TLS), use `--cert client.pem --key client.key`, and in Postman the client certificates in the settings.

### Exercise

A page sends `POST` to `http://api.example.com/orders`. The network tab shows `301`, then `GET https://api.example.com/orders` with status 200, and no order appears. In Postman the colleague uses the `https` address, and it works. Explain it.

### Solution

The server sends all `http` calls to `https` with 301. After a 301, the browser repeats a `POST` as a `GET` without a body. The list comes back with status 200, and nothing is created. Correct the address in the page. The server could answer with 308 to keep the method, but the first request still went over the network without encryption, including its data.

### Key points

- Only browsers enforce CORS, so test the preflight on its own.
- Postman keeps cookies, and curl does not.
- A `POST` can become a `GET` after 301, 302 and 303.
- Add missing authorities instead of switching off the certificate check.

### Questions

Question: A request works in curl but fails in the browser with a cross-origin error. Why can both be right?
Answer: The browser protects its user and lets a page read an answer from another origin only if the server permits it by headers. curl has no pages and does not apply this rule. The server must send the right CORS headers, also for the OPTIONS request.

Question: A request without a token succeeds in Postman. Is the API open?
Answer: Not necessarily. Postman may send a session cookie from an earlier sign-in, or the collection adds a token by inheritance. I look at the console, clear the cookies, choose "No Auth" and repeat it, or check with curl.

Question: What is the difference between a 301 and a 308 for a POST request?
Answer: After a 301, clients usually repeat the request as a GET without the body. A 308 demands the same method and body at the new address. For the temporary case, 302 and 307 differ in the same way.

Question: Why is curl -k dangerous in a script?
Answer: It accepts any certificate, so a machine between client and server can pretend to be the server and read tokens and data. The right way is to trust the correct authority with --cacert.

## Finding where a request breaks
"The API is slow" or "it does not work" are no diagnoses. A request passes through steps, and each one fails in its own way. Find the step first, and then the cause.

### The steps

1. **DNS**: the name becomes an address.
2. **TCP**: a connection is opened.
3. **TLS**: both sides agree on encryption, and the certificate is checked.
4. **Request**: method, headers and body are sent.
5. **Waiting**: the server works until the first byte arrives.
6. **Transfer**: the body arrives.

### Errors by step

| Message of curl | Step | Look at |
|---|---|---|
| `Could not resolve host` | DNS | spelling, VPN, an empty variable |
| `Connection refused` | TCP | server is not running, wrong port |
| `Connection timed out` | TCP | firewall drops packets, wrong address |
| `SSL certificate problem` | TLS | expired, wrong name, unknown authority |
| `Empty reply from server` | request | the server crashed or speaks another protocol |
| `Operation timed out ... 0 bytes received` | waiting | slow server or database |
| `transfer closed with ... bytes remaining` | transfer | proxy or server broke off |

"Refused" and "timed out" are very different. Refused is a quick, clear no: the machine is there, but nobody listens on this port. Timed out is silence.

### Measuring times

```bash
cat > times.txt <<'END'
dns        %{time_namelookup}
connect    %{time_connect}
tls        %{time_appconnect}
first byte %{time_starttransfer}
total      %{time_total}
END
curl -sS -o /dev/null -w "@times.txt" https://api.example.com/orders
```

The times count from the **start**, not from the step before. So you must subtract. This program does it for an example:

```javascript
const measured = {
  dns: 0.012,
  connect: 0.034,
  tls: 0.081,
  "first byte": 1.291,
  total: 1.302,
};

let before = 0;
for (const [step, time] of Object.entries(measured)) {
  const duration = Math.round((time - before) * 1000);
  console.log(step.padEnd(10), String(duration).padStart(5), "ms");
  before = time;
}
```

Output:
```text
dns           12 ms
connect       22 ms
tls           47 ms
first byte  1210 ms
total         11 ms
```

1210 milliseconds lie between the end of TLS and the first byte. One round trip on the network takes about 22, as the line `connect` shows. So the server needs nearly all of the time, and a faster network would not help. If `total` had the large part, the body would be large or the line slow. Send the request several times, because the first one after a pause may fill caches.

In Postman you find the same steps if you hold the mouse over the response time.

### Asking one certain server

Behind a load balancer are four servers, and one in four answers is wrong. Which one is it?

```bash
curl -sS -v --resolve api.example.com:443:192.0.2.11 \
  https://api.example.com/health
```

`--resolve` tells curl to use this address for the name, without DNS. Name, `Host` header and certificate stay right, unlike when you put the number into the address. In this way you also test a new server before DNS points to it.

### Looking at TLS

`curl -v` shows the certificate: for which name, from whom, until when. More details come from:

```bash
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null
```

A frequent case: it works in the browser, but not in curl or in a program. Then the server probably sends only its own certificate and not the one in between. Browsers often know or fetch the missing piece, programs do not. The server must send the whole chain.

### A method

1. **Repeat** the problem with one command. Write it down.
2. **Reduce**: remove headers and fields until it no longer fails. The last removed one is a clue.
3. **Compare** a good and a bad request, both with `-v`. The difference is often one header.
4. **Go around**: through the load balancer, directly to a server, on the server itself with `localhost`. The step at which it begins to fail is the culprit.
5. **Correlate**: send a header such as `X-Request-Id: test-mina-1` and search for it in the logs of all systems.

### Before you share the output

`-v` prints tokens and cookies. Replace them. curl hides nothing by itself in the lines with `>`.

### Exercise

`curl https://api.example.com/health` gives `Connection timed out` from your office, and it works from a server in the cloud. `http://api.example.com` on port 80 answers from both. Where do you look?

### Solution

DNS works, since port 80 answers. The machine is alive. Only port 443 from the office is silent, and silence points to a firewall that drops packets, in the office or in front of the server. If nothing listened on 443, you would see "refused", and it would fail from the cloud too. Compare the rules for port 443 and the addresses that are allowed. A VPN of the office may also matter.

### Key points

- Find the step first: DNS, TCP, TLS, waiting or transfer.
- "Refused" means nobody listens, and "timed out" means silence, often a firewall.
- The times of `-w` count from the start, so subtract them.
- `--resolve` sends a request to one certain server with the right name.
- Clean verbose output before you share it.

### Questions

Question: What is the difference between "connection refused" and "connection timed out"?
Answer: Refused means that the machine answered and nothing listens on the port, for example because the service is down. Timed out means that no answer came at all, typically because a firewall drops the packets or the address is wrong.

Question: How do you find out whether the network or the server makes a request slow?
Answer: I measure the steps with the -w option of curl. The time between the end of TLS and the first byte, minus one round trip, is the work of the server. A long time between first byte and total points to a large body or a slow line.

Question: One of four servers behind a balancer returns errors. How do you find it?
Answer: I send the same request to each address with --resolve, so that name and certificate stay correct. The one that fails is the culprit. A header with the server name in the response or a request id in the logs helps too.

Question: HTTPS works in the browser but a program reports an unknown issuer. What is the likely cause?
Answer: The server does not send the intermediate certificate. Browsers can often complete the chain, other clients cannot. The server must be configured with the full chain. It can also be a company authority that only the browser trusts.

## Secrets, shared workspaces and other protocols
Collections are convenient, and that makes them dangerous. They collect addresses, tokens and customer data of a whole company in one place, and one click shares them.

### Where secrets leak

- a token typed directly into a header instead of a variable
- a shared value of an environment
- a saved example with real customer data
- the exported file in a public repository
- a public workspace that was meant to be internal
- a script with `console.log(token)` and a screenshot of the console
- the history of the shell

A deleted token in a file stays in the history of version control. So the rule after a leak is always the same: **make the token invalid first**, then clean up. Cleaning alone does not help, since copies may exist.

### Rules that work

1. Secrets stand only in variables, and their values are local, in the vault or in the build system.
2. Each person and each system has its own token with few rights and an expiry date. Then you can block one without stopping everyone.
3. For production there is a token that can only read, if one is needed at all.
4. Test data is invented.
5. Before an export, a small check looks for secrets, as in the lesson on collections, or a general secret scanner runs in the build.
6. Publishing a workspace or documentation needs a second person.

### Hiding tokens before sharing

A simple filter for texts from `curl -v`:

```javascript
function clean(text) {
  return text
    .replace(/^(> (?:authorization|cookie|x-api-key): ).+$/gim, "$1[removed]")
    .replace(/([?&](?:token|key|secret)=)[^&\s]+/gi, "$1[removed]");
}

const output = `> GET /orders?token=abc123&status=open HTTP/1.1
> Host: api.example.com
> Authorization: Bearer eyJhbGciOi
> Accept: */*`;
console.log(clean(output));
```

Output:
```text
> GET /orders?token=[removed]&status=open HTTP/1.1
> Host: api.example.com
> Authorization: [removed]
> Accept: */*
```

Such a filter knows only the names that you gave it. Read the result before you send it. Response headers such as `set-cookie` and the body can hold secrets as well.

### Testing with permission only

With these tools you can send any request to any system. Tests of security or heavy load are allowed only on systems for which you have clear permission. The sentence "I only wanted to look" does not help afterwards.

### More than REST

The same tools speak other protocols too.

**GraphQL.** It is a `POST` with JSON. In curl you write the query into the field `query`:

```bash
curl -sS --json '{"query": "{ orders { id item } }"}' \
  https://api.example.com/graphql
```

Postman has its own kind of request that loads the schema and completes names. Remember that errors come with status 200, so the test must look at the field `errors`:

```javascript
pm.test("no GraphQL errors", () => {
  pm.expect(pm.response.json()).to.not.have.property("errors");
});
```

**WebSocket.** Postman can open a connection, send messages and list what arrives. This is good for looking around. For automatic tests of live connections, use code.

**gRPC.** Postman can call services if it has the `.proto` file or if the server offers reflection. On the terminal there is `grpcurl`.

**Webhooks.** Here the roles are turned around: another system calls you. To test your receiver, send the request yourself with a right signature, and then with a wrong one, an old time, and the same event twice.

**Other transfers.** curl also speaks FTP, SFTP, SMTP and more, so you find it in many old scripts.

### Changing the tool

Teams sometimes move from one API app to another, because of price, rules on data in the cloud, or the wish for files in the repository. What makes a change easy: checks that use standard JavaScript and few special functions, descriptions in OpenAPI, and variables with the same names everywhere. What makes it hard is a lot of logic in scripts. One more reason to keep them short.

### Exercise

A new colleague committed `prod.postman_environment.json` with a working token to a public repository, noticed it after five minutes, and deleted the file with a second commit. What has to happen now, and in what order?

### Solution

First make the token invalid and create a new one, because the old commit still shows it, and programs search public repositories within minutes. Second, look in the logs of the API for uses of the token since the commit. Third, tell the person responsible for security. Fourth, remove the file from the history, if the team wants that. At last, prevent a repeat: a scanner before each commit, environment files with secrets in the ignore list, and tokens for production only where they are needed.

### Key points

- Collections, environments, examples and scripts can all contain secrets.
- After a leak, make the token invalid first, and clean up afterwards.
- Give each person and system an own token with few rights.
- GraphQL errors come with status 200, so check the body.

### Questions

Question: You find a production token in an exported collection in the repository. What do you do first?
Answer: I make the token invalid and replace it. Deleting the file does not help, because the history and copies still contain it. Then I check the logs for misuse, inform the team and add a scanner.

Question: How do you manage tokens for a team that shares a collection?
Answer: The collection contains only variable names. Each person enters an own token as a local value or in the vault, and the build takes it from its secret store. So one token can be blocked without disturbing others.

Question: How do you test a GraphQL API with Postman?
Answer: I use its GraphQL request type or send a POST with the fields query and variables. Since errors often come with status 200, my test checks that there is no errors field and that the expected data is there.

Question: How do you test a receiver of webhooks?
Answer: I send the event myself with a correct signature and expect success. Then I repeat it with a wrong signature, an old timestamp and the same event id a second time. The first two must be refused, and the last must have no second effect.
