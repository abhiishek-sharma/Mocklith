---
title: Sending requests by hand
level: basic
---

## Your first HTTP requests with curl
A program talks to a server by sending an HTTP **request** and reading the **response**. When something goes wrong, you want to send the same request yourself, without the program. For this you need a tool that shows everything. This course teaches two: **curl** for the terminal and **Postman** with a window.

### A request and a response

A request has four parts: a **method** such as `GET` or `POST`, an address, **headers** with extra information, and sometimes a **body** with data. A response has a **status code**, headers and mostly a body.

### A server to practice on

All examples use a small server for orders. Save it as `shop.mjs` and start it with `node shop.mjs`. You need Node.js and no packages.

```javascript
import { createServer } from "node:http";

const orders = new Map([[1, { id: 1, item: "pen", quantity: 2, status: "open" }]]);
let nextId = 2;

async function readJson(request) {
  let text = "";
  for await (const part of request) text += part;
  return JSON.parse(text);
}

createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  const reply = (status, body, headers = {}) => {
    const type = { "content-type": "application/json" };
    response.writeHead(status, { ...type, ...headers });
    response.end(body === undefined ? undefined : JSON.stringify(body) + "\n");
  };
  const path = url.pathname;
  const id = Number(path.match(/^\/orders\/(\d+)$/)?.[1]);
  const signedIn = request.headers.authorization === "Bearer demo-token";
  if (path === "/slow") return setTimeout(reply, 3000, 200, { ok: true });
  if (path === "/old-orders") return reply(301, undefined, { location: "/orders" });
  if (request.method === "GET" && path === "/orders") {
    const status = url.searchParams.get("status");
    const all = [...orders.values()];
    return reply(200, all.filter((order) => !status || order.status === status));
  }
  if (request.method === "GET" && orders.has(id)) return reply(200, orders.get(id));
  if (request.method === "GET") return reply(404, { error: "not found" });
  if (!signedIn) return reply(401, { error: "please sign in" });
  if (request.method === "DELETE") return reply(orders.delete(id) ? 204 : 404);
  try {
    const { item, quantity } = await readJson(request);
    if (!item || !Number.isInteger(quantity) || quantity < 1) {
      return reply(422, { error: "item and a quantity from 1 are needed" });
    }
    const order = { id: nextId++, item, quantity, status: "open" };
    orders.set(order.id, order);
    reply(201, order, { location: `/orders/${order.id}` });
  } catch {
    reply(400, { error: "body is not JSON" });
  }
}).listen(3000);
```

You do not have to understand each line. It keeps orders in memory, lets everybody read, and wants a token for changes.

### The first call

```bash
curl http://localhost:3000/orders
```

curl sends a `GET` and prints the body:

```text
[{"id":1,"item":"pen","quantity":2,"status":"open"}]
```

The body alone does not tell whether the server was happy. The option `-i` adds the status line and the headers:

```bash
curl -i http://localhost:3000/orders/9
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
Date: Thu, 24 Dec 2026 10:35:14 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"error":"not found"}
```

The first line has the version and the status. Then come headers, an empty line, and the body. `content-type` tells the format of the body.

### Seeing both directions

`-v` shows the request too:

```text
> GET /orders/1 HTTP/1.1
> Host: localhost:3000
> User-Agent: curl/8.5.0
> Accept: */*
>
< HTTP/1.1 200 OK
< content-type: application/json
```

Lines with `>` went to the server, lines with `<` came back, and lines with `*` are notes from curl about the connection. This view answers many questions at once: "Did I really send this header?"

### Options for every day

| Option | Effect |
|---|---|
| `-i` | show status and headers with the body |
| `-v` | show the whole conversation |
| `-I` | send `HEAD`, show only headers |
| `-s` | silent, no progress and no error text |
| `-S` | with `-s`: show errors again |
| `-o file` | write the body to a file |
| `-O` | the same, with the file name from the address |
| `-L` | follow redirects |
| `--max-time 10` | give up after ten seconds |

Short options can be joined: `-sS` is `-s -S`.

### Always quote the address

```bash
curl "http://localhost:3000/orders?status=open&limit=5"
```

Without the quotes, the shell sees `&` as "run this in the background". It cuts the address there, starts curl with only the first part, and treats `limit=5` as another command. A `?` can also be read by the shell. So make it a habit to put every address in quotes.

### curl on different systems

curl is installed on macOS, on nearly every Linux system and on current Windows. In an old PowerShell version, `curl` is another command with other options, so write `curl.exe` there. In the Windows command line, single quotes do not work around JSON, which leads to strange errors. Git Bash or WSL avoid this.

### Status codes at a glance

The first digit tells the group: 2 means success, 3 means "look somewhere else", 4 means that the request was wrong, and 5 means that the server failed. With a 4 you change the request. With a 5, repeating the same request later may help.

### Exercise

Send a request for order 1 that shows only the status code and the content type, not the body. Look for an option in the table that comes near, and explain what it changes.

### Solution

```bash
curl -I http://localhost:3000/orders/1
```

`-I` sends the method `HEAD`, not `GET`. Many servers answer it like `GET` without a body. Our practice server knows no `HEAD` and answers 401. That is a good lesson: `-I` tests another request. To see the headers of the real `GET`, use `curl -s -o /dev/null -D - http://localhost:3000/orders/1`. `-D -` writes the headers to the screen, and `-o /dev/null` throws the body away.

### Key points

- A request has method, address, headers and body. A response has status, headers and body.
- `-i` shows status and headers, and `-v` shows both directions.
- Put every address in quotes, because of `&` and `?`.
- `-I` sends another method and can give another result.

### Questions

Question: What is the difference between curl -i and curl -v?
Answer: `-i` prints the status line and headers of the response before the body. `-v` also shows the request that was sent, the connection and the TLS handshake. For debugging `-v` tells more, and its extra output goes to the error stream.

Question: You call an address with two query parameters, and the server sees only one. What happened?
Answer: The address was probably not quoted. The shell takes the & as an order to run the command in the background and cuts the address there. With quotes, curl gets the whole text.

Question: Why is a request in curl form useful in a bug report?
Answer: It contains the exact method, address, headers and body, and anybody can run it on nearly every system. So the reader sees the same problem without the whole application. Tokens must be removed first.

## Sending data and headers with curl
Reading was easy. Now you create an order. For this the request needs a method, a header with the token, a header with the format, and a body.

### Sending JSON

```bash
curl -i -X POST http://localhost:3000/orders \
  -H "Authorization: Bearer demo-token" \
  -H "Content-Type: application/json" \
  -d '{"item": "pad", "quantity": 3}'
```

```text
HTTP/1.1 201 Created
content-type: application/json
location: /orders/2

{"id":2,"item":"pad","quantity":3,"status":"open"}
```

- The backslash at the end of a line continues the command on the next one. No space may follow it.
- `-H` adds a header, as often as you need.
- `-d` sends a body. With `-d`, curl changes the method to `POST` by itself, so `-X POST` is not needed here.
- The JSON stands in single quotes, so that the shell leaves the double quotes alone.

### The classic mistake

Leave out the `Content-Type` header, and curl says `application/x-www-form-urlencoded`, the format of a web form. Our server does not care, but many servers then do not read the JSON, and you get 400, 415 or an empty object. Newer versions of curl have a shorter way:

```bash
curl --json '{"item": "cup", "quantity": 1}' \
  -H "Authorization: Bearer demo-token" http://localhost:3000/orders
```

`--json` sets the body, the content type and an `Accept` header.

For long bodies use a file: `-d @order.json`. With `-d`, curl removes line breaks from the file. That does no harm to JSON. For data that must stay exact, use `--data-binary @file`.

### Forms and files

```bash
curl -d "name=Mina" -d "city=Pune" https://example.com/form

curl -F "title=Invoice" -F "file=@invoice.pdf;type=application/pdf" \
  https://example.com/upload
```

`-d` sends the fields as a simple form, joined with `&`. `-F` sends a **multipart** form, the format for uploads, in which each part has its own headers. Do not set the content type yourself with `-F`. curl must add a mark that separates the parts, and your header would not contain it.

### Special characters

A space or an `&` inside a value would break the query. curl can encode the values:

```bash
curl -G "http://localhost:3000/orders" \
  --data-urlencode "status=open" \
  --data-urlencode "note=pen & paper"
```

`-G` puts the data into the address and keeps the method `GET`. The request line is then `GET /orders?status=open&note=pen+%26+paper`. The same encoding in JavaScript looks like this:

```javascript
const query = new URLSearchParams({ status: "open", note: "pen & paper" });
console.log(query.toString());
console.log(encodeURIComponent("pen & paper"));
```

Output:
```text
status=open&note=pen+%26+paper
pen%20%26%20paper
```

In a query, both `+` and `%20` stand for a space. In a path only `%20` does.

### Changing and deleting

```bash
curl -i -X DELETE http://localhost:3000/orders/2 \
  -H "Authorization: Bearer demo-token"
```

The answer is `204 No Content` without a body. For `PUT` and `PATCH` you combine `-X` with `-d`. Do not write `-X GET` or `-X POST` when curl already chooses the method. It is noise, and together with `-L` it forces the same method on the next address too.

### Signing in

| Way | Option |
|---|---|
| bearer token | `-H "Authorization: Bearer $TOKEN"` |
| user and password (basic) | `-u mina`, curl then asks for the password |
| key in a header | `-H "X-Api-Key: $KEY"` |
| cookies | `-c jar.txt` stores, `-b jar.txt` sends |

A command stays in the history of the shell, and other users of the machine may see it in the list of processes. So do not type a token into the command. Keep it in a variable that you load from a file or a password tool.

### Cookies in a session

```bash
curl -c jar.txt -d "user=mina" -d "password=$PASSWORD" https://example.com/login
curl -b jar.txt https://example.com/account
```

curl keeps nothing between two calls. The **cookie jar**, a text file, does the remembering.

### Exercise

Create an order for 5 books, but send the quantity as the text `"5"`. Which status do you expect from the practice server? Then send a body that is no JSON at all.

### Solution

```bash
curl -i -H "Authorization: Bearer demo-token" \
  --json '{"item": "book", "quantity": "5"}' http://localhost:3000/orders

curl -i -H "Authorization: Bearer demo-token" \
  -d 'item=book' http://localhost:3000/orders
```

The first gives 422, because the JSON is right but the quantity is no whole number. The second gives 400, since the body cannot be read as JSON. Without the token both give 401, because the server checks the sign-in first.

### Key points

- `-d` sends a body, chooses `POST`, and says "web form" unless you set the content type.
- Use `--json` or the header `Content-Type: application/json` for JSON.
- `-F` is for files, `-G` with `--data-urlencode` for query values.
- curl forgets cookies unless you use a jar.
- Keep tokens out of the command text.

### Questions

Question: You send JSON with curl -d, and the server says that it cannot read the body. What is a likely reason?
Answer: With -d, curl labels the body as application/x-www-form-urlencoded. The server then uses its form reader. I add the header Content-Type: application/json or use --json.

Question: What is the difference between -d and -F?
Answer: `-d` sends one body, by default as a simple web form. `-F` sends a multipart form, in which each field or file is its own part with own headers. File uploads need `-F`.

Question: Why should you not add a Content-Type header yourself when you use -F?
Answer: The content type of a multipart body contains a boundary text that separates the parts. curl creates it. A header written by hand lacks it, and the server cannot split the body.

Question: Is it safe to write a password into a curl command?
Answer: Better not. It stays in the shell history and can be visible in the process list or in logs of a build. I use a variable from a protected source, a config file with narrow rights, or let curl ask for it.

## The same requests in Postman
curl is quick for a single request. When you work with an API for weeks, you want to keep requests, change one value and send again, and read large answers comfortably. **Postman** is an app for this. It runs on Windows, macOS and Linux and in the browser. There, a small helper program, the agent, sends the requests, so that your own computer can be reached.

### One request, part by part

Create a new HTTP request. You see one line with the method and the address, and several tabs below it:

| Tab | Content | The same in curl |
|---|---|---|
| Params | query and path values as a table | the part after `?` |
| Authorization | kind of sign-in and token | `-H "Authorization: ..."` |
| Headers | all headers, also hidden automatic ones | `-H` |
| Body | none, form, raw, binary, GraphQL | `-d`, `-F` |
| Scripts | code before and after the request | none |
| Settings | redirects, certificate check | `-L`, `-k` |

Enter `http://localhost:3000/orders` and press Send. The lower half shows the response: status, time and size, the body in colors, the headers and the cookies. For the body there is a view with formatting and one with the raw text.

### Creating an order

1. Choose `POST` and the address `http://localhost:3000/orders`.
2. Under Authorization choose "Bearer Token" and enter `demo-token`.
3. Under Body choose "raw" and, in the list beside it, "JSON".
4. Write `{"item": "pad", "quantity": 3}` and press Send.

By choosing JSON, Postman adds the header `Content-Type: application/json`. If the server says that it cannot read the body, look first whether "Text" is still selected there.

### Path values

For addresses such as `/orders/1` you can write a placeholder with a colon:

```text
http://localhost:3000/orders/:orderId
```

A table for `orderId` appears under Params. So the shape of the address stays visible, and you change only the value.

### The console shows the truth

Postman adds headers such as `User-Agent`, `Host` and `Content-Length` by itself, and it replaces variables. What was really sent? Open the **console** (in the footer or in the View menu). It lists each request with all headers, the real address, the body, redirects, and texts from your scripts. If a request behaves in a strange way, this is the first place to look, like `-v` in curl.

### Between curl and Postman

Both tools speak HTTP, so you can move a request from one to the other.

- **Into Postman:** press Import and paste a curl command. All parts land in the right tabs.
- **Out of Postman:** the code view, marked with `</>`, shows the request as curl or as code for many languages.
- **From the browser:** in the network tab of the developer tools, click a request with the right button and copy it as curl. Paste it into Postman, and you have the request of the web page with all headers.

The last one is a great help in debugging. But this text contains your session cookie. Whoever has it is signed in as you, so do not paste it into a chat or a ticket.

### When curl works and Postman does not

The requests differ somewhere, even if they look the same. Compare the console with `curl -v`:

- a proxy that is set in one tool only
- an automatic header, for example another `Accept`
- a space or a line break at the end of a token or address
- a cookie that Postman kept from an earlier request
- a variable that is empty, so that the address has a gap

### Which tool when?

Use curl on servers, in scripts, in documentation and for a quick look. Use Postman when you explore an API, keep many requests, share them, or explain an API to people who do not use a terminal. There are other apps of this kind, and some store requests as plain files in the project. What you learn here about collections, variables and checks exists in all of them under similar names.

### Exercise

Import the following command into Postman. Which tabs are filled, and with what?

```bash
curl -X PATCH "http://localhost:3000/orders/1?notify=true" \
  -H "Authorization: Bearer demo-token" --json '{"quantity": 4}'
```

### Solution

The method is `PATCH`. Params has one row `notify` with `true`. The header `Authorization` is taken over, in the tab Authorization or in Headers. Body is "raw" with the JSON text. If your version does not know the option `--json`, the header `Content-Type` is missing, and you set the type of the body to JSON by hand. After an import, always compare the result with the original.

### Key points

- Postman shows the parts of a request as tabs, and curl as options.
- Choosing "raw" and "JSON" sets the right content type.
- The console shows what was really sent.
- Requests can be imported from curl and exported as curl.
- A request copied from the browser contains your session.

### Questions

Question: When do you use Postman and when curl?
Answer: curl for scripts, servers and quick checks, and because a command can be shared as text. Postman when I explore an API, keep and share many requests, use variables and write checks. Both send the same HTTP.

Question: Where do you see which headers Postman really sent?
Answer: In the console. It shows every request after the variables were replaced, with the automatic headers, the body and any redirects. The tab with headers alone does not show the final state.

Question: How do you repeat a request of a web page in Postman?
Answer: I copy it as curl in the network tab of the browser and import this text. The copy includes cookies and tokens, so I treat it like a password and remove them before I share it.

## Collections, folders and examples
After a day of work you have twenty tabs with requests. Which one was for the sign-in? A **collection** brings order: a saved, named group of requests with folders, settings, descriptions and examples.

```text
Orders API (collection)
  Orders (folder)
    List orders          GET    {{baseUrl}}/orders
    Get one order        GET    {{baseUrl}}/orders/:orderId
    Create an order      POST   {{baseUrl}}/orders
    Delete an order      DELETE {{baseUrl}}/orders/:orderId
  Errors (folder)
    Create without token POST   {{baseUrl}}/orders
    Create with text     POST   {{baseUrl}}/orders
```

`{{baseUrl}}` is a variable, which the next chapter explains.

### Good habits

- Name requests after what they do, not after their address. "Create an order" says more than "POST orders".
- Order folders by topic, such as orders, customers, payments.
- Give error cases a place too. They are the part that people forget to try.
- Set the sign-in once at the collection. Requests with "Inherit auth from parent" use it. For a request that must be refused, choose "No Auth" there.
- Save on purpose. A request with changes that are not saved shows a dot. If you do not want to change the original, save as a new one.

### Examples

An **example** is a saved pair of request and response. After a good answer, press "Save response" and choose "Save as example". Save the error answers as well. Examples have three uses:

1. **Documentation.** Readers see a real answer without sending anything.
2. **Mock servers.** A mock answers with your examples before the real server exists.
3. **Comparison.** You see later how the answer looked in spring.

A saved answer can contain names, e-mail addresses or tokens of real people. Replace them before you save.

### Descriptions

Collection, folder and request each have a description, written in Markdown. Write what the names do not say: which rights are needed, what happens if you call it twice, which limits exist. Together with the examples, Postman builds documentation pages from it. You can share these with a team or publish them. Look at published pages with the eyes of a stranger, since tokens in saved headers would be public.

### Import and export

A collection can be exported as one JSON file. With this file you can hand it on, keep it in version control or run it in a build. A shortened look inside:

```json
{
  "info": { "name": "Orders API" },
  "item": [
    {
      "name": "List orders",
      "request": { "method": "GET", "url": "{{baseUrl}}/orders" },
      "event": [{ "listen": "test", "script": { "exec": ["pm.test(...)"] } }],
      "response": []
    }
  ]
}
```

`item` holds requests and folders, a folder has its own `item`, `event` holds scripts, and `response` holds the examples. It is only data, so you can search it with a program. This one looks for tokens that somebody forgot:

```javascript
const auth = (value) => ({ key: "Authorization", value });
const collection = {
  item: [
    { name: "List orders", request: { header: [] } },
    {
      name: "Admin",
      item: [
        {
          name: "Delete all",
          request: { header: [auth("Bearer abc123")] },
        },
        {
          name: "Block user",
          request: { header: [auth("Bearer {{token}}")] },
        },
      ],
    },
  ],
};

function* requests(items, path = "") {
  for (const entry of items) {
    if (entry.item) yield* requests(entry.item, `${path}${entry.name}/`);
    else yield { path: path + entry.name, headers: entry.request.header };
  }
}

for (const { path, headers } of requests(collection.item)) {
  const fixed = headers.find(
    ({ key, value }) => key === "Authorization" && !value.includes("{{"),
  );
  if (fixed) console.log("secret in", path);
}
```

Output:
```text
secret in Admin/Delete all
```

### From an OpenAPI file

Many APIs have a description in the OpenAPI format. Postman can import it and create a request for each operation, with fields already filled in. This saves an hour of typing. But decide which file is the master. If the API changes, the description changes, and a collection that was made once and edited by hand falls behind. Either create it again and keep your checks apart, or accept that it is a separate set of requests with its own care.

### Working together

In a **workspace**, a team shares collections, and everybody sees changes. For larger changes you can make a copy (a fork), change it, and ask for a merge, as with code. If your team prefers files in the repository of the project, export the collection there, so that API, requests and checks change in the same commit.

### Exercise

Your collection has 40 requests, each with its own bearer token in the tab Authorization. The token changes every day. What do you change?

### Solution

Set the authorization once at the collection, with the type Bearer Token and the value `{{token}}`. In the requests choose "Inherit auth from parent". Now one variable changes and not 40 fields. The exported file no longer contains tokens. Requests that test a missing sign-in get "No Auth".

### Key points

- A collection stores requests, folders, sign-in, descriptions, scripts and examples.
- Set the sign-in at the collection and let requests inherit it.
- Examples serve as documentation and as answers of a mock server.
- An exported collection is JSON and may contain secrets and personal data.

### Questions

Question: What is a Postman collection good for besides storing requests?
Answer: It documents the API with descriptions and examples, holds shared settings such as the sign-in and variables, carries checks that run on every response, and can be run as a whole by hand or in a build.

Question: What do you check before you share an exported collection?
Answer: Headers, bodies, variables, scripts and saved examples for tokens, passwords and data of real people. I also check that addresses of internal systems may be known to the receiver.

Question: You import an OpenAPI file into Postman. What problem appears after some months?
Answer: The API and its description have changed, and the collection has not. I need a rule: create it again from the description regularly, or check in the build that both still fit.
