---
title: Databases and sign-in
level: intermediate
---

## Databases: pools, parameters and transactions
Data in the memory of a process is gone after a restart. So almost every server has a database. The code for a query is short. The skill lies in three things around it: sharing connections, passing values safely, and keeping related changes together.

### One pool for the whole process

Opening a connection to a database takes several messages over the network and memory on the database server. A **connection pool** keeps some connections open and lends them out. A query takes one, uses it, and gives it back. With the package `pg` for PostgreSQL it looks like this:

```javascript
import pg from "pg";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 3000,
});

const { rows } = await pool.query(
  "SELECT id, item FROM orders WHERE user_id = $1", [userId],
);
```

Create the pool **once**, in a module of its own. A pool inside a request handler opens new connections for each request, until the database refuses more.

How large should `max` be? If all connections are in use, further queries wait. But the database has a limit too, often around 100 for all clients. Eight server processes with a pool of 20 want 160. Begin with a small number, such as 10, and multiply by the number of processes before you raise it.

### Values are parameters, never text

If you build SQL by joining strings, the user's text becomes part of the command. This is **SQL injection**. The following program uses `node:sqlite`, a small database that is built into current Node.js versions and that some versions still mark as experimental. It lets you try SQL without a server.

```javascript
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE users (name TEXT, secret TEXT);
  INSERT INTO users VALUES ('ana', 'a1'), ('ben', 'b2');`);

const input = "nobody' OR '1'='1";
const unsafe = db.prepare(`SELECT name FROM users WHERE name = '${input}'`);
console.log(unsafe.all().map((row) => row.name));

const safe = db.prepare("SELECT name FROM users WHERE name = ?");
console.log(safe.all(input).length, safe.all("ana").length);
```

Output:
```text
[ 'ana', 'ben' ]
0 1
```

In the first query, the quote in the input ended the text, and the rest became a condition that is always true. In the second, the `?` is a **placeholder**. The command and the value travel separately, so the value can never become a command. PostgreSQL writes `$1`, SQLite and MySQL write `?`.

A placeholder stands only for a value. The name of a table or column cannot be one. If a user picks the column to sort by, look it up in a fixed list: `const column = { date: "created_at", total: "total" }[req.query.sort]`, and refuse everything else.

### Transactions

Moving money from one account to another needs two updates. If the program stops between them, money disappears. A **transaction** makes several statements one unit: all of them happen or none.

```javascript
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE accounts (
    id INTEGER PRIMARY KEY, cents INTEGER NOT NULL CHECK (cents >= 0));
  INSERT INTO accounts VALUES (1, 100), (2, 0);`);

function transaction(work) {
  db.exec("BEGIN");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
const change = db.prepare("UPDATE accounts SET cents = cents + ? WHERE id = ?");
const move = (cents) => transaction(() => {
  change.run(cents, 2);
  change.run(-cents, 1);
});
const balances = () =>
  db.prepare("SELECT cents FROM accounts ORDER BY id").all().map((r) => r.cents);

move(30);
console.log(balances());
try {
  move(500);
} catch {
  console.log("refused", balances());
}
```

Output:
```text
[ 70, 30 ]
refused [ 70, 30 ]
```

In the second call, the first update had already added 500 to account 2. The second one broke the rule `CHECK (cents >= 0)`, and `ROLLBACK` undid both. Note also that amounts are whole cents, because decimal numbers in floating point are not exact.

With a pool, a transaction needs **one connection for all its statements**. `pool.query("BEGIN")` followed by `pool.query("UPDATE ...")` can use two different connections, and then there is no transaction at all. Borrow a client:

```javascript
export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
```

`release` stands in `finally`. A client that is not given back is lost to the pool, and after ten such errors every query waits forever. This **connection leak** is a classic reason for a server that stops answering while its processor is idle. If the connection itself is broken, the rollback fails as well, and a complete version then calls `client.release(error)`, so that the pool throws this connection away.

Keep transactions short, and never wait for another service inside one, because it holds locks and a connection for all that time.

### Two requests at once

Reading a value, changing it in JavaScript and writing it back is not safe, since another request can change it in between. Let the database do it in one statement, `SET stock = stock - 1 WHERE id = $1 AND stock > 0`, and check the number of changed rows. Or lock the row while you read it, with `SELECT ... FOR UPDATE` in a transaction.

### Exercise

A server works after the start and hangs after some hours. All queries wait. Its processor is idle, and the database is not busy. What do you suspect, and how do you find it?

### Solution

The pool is probably empty: borrowed clients were not returned. Search for `pool.connect()` calls without `release` in a `finally`. To see it, log `pool.totalCount`, `pool.idleCount` and `pool.waitingCount` every minute. If no client is idle and the number of waiting requests grows, there is a leak. Set `connectionTimeoutMillis`, so that the wait ends with an error instead of silence.

### Key points

- Create one pool per process, and multiply its size by the number of processes.
- Send values as parameters. Names of columns come from a fixed list.
- Run all statements of a transaction on one client, and release it in `finally`.
- Let the database change numbers in one statement, so that parallel requests do not lose updates.

### Questions

Question: Why do you use a connection pool?
Answer: Opening a connection is slow and costs memory in the database. A pool keeps some open and shares them between requests. It also limits how many queries a process runs at the same time.

Question: How do prepared parameters prevent SQL injection?
Answer: The SQL text and the values are sent separately. The database has fixed the structure of the command before it looks at the values, so a value can never become SQL, whatever characters it contains.

Question: Why is pool.query not usable for a transaction?
Answer: Each call may use another connection from the pool, but a transaction belongs to one connection. You must borrow a client with pool.connect, run all statements on it and release it at the end.

Question: How do you prevent selling the last item twice?
Answer: Not by reading the stock first and writing it later, because two requests can read the same value. I use one update with the condition stock > 0 and check whether a row changed, or lock the row in a transaction.

## ORMs, migrations and the N+1 problem
Writing SQL by hand gives you full control, but it means repeated work and results that are plain rows. Several kinds of tools help. You should know what they do for you and what they hide.

### Three levels of help

| Tool | You write | Good for |
|---|---|---|
| **driver**, such as `pg` | SQL text and parameters | full control, special queries |
| **query builder**, such as Knex, Kysely or Drizzle | method calls that become SQL | queries with changing parts, checked types |
| **ORM**, such as Prisma, TypeORM or Sequelize | operations on objects | much create, read, update and delete work |

An **ORM**, object-relational mapper, turns rows into objects and calls into SQL. It makes common work short. The price is that you do not see the SQL, and some calls produce slow queries. So turn on the logging of queries in development, and learn SQL even if you use an ORM. Every one of these tools lets you run your own SQL for the difficult cases.

For MongoDB, a database that stores documents instead of rows, the package `mongodb` is the driver, and Mongoose adds schemas on top.

### The N+1 problem

This is the most common performance mistake with ORMs, and it happens without them too. You load a list with one query. Then you load something for each entry, with one query per entry. For N entries that makes N+1 queries.

```javascript
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE orders (id INTEGER, customer TEXT);
  CREATE TABLE items (order_id INTEGER, name TEXT);
  INSERT INTO orders VALUES (1, 'ana'), (2, 'ben'), (3, 'cid');
  INSERT INTO items VALUES (1, 'lamp'), (1, 'desk'), (3, 'pen');`);

let queries = 0;
const query = (sql, ...values) => {
  queries += 1;
  return db.prepare(sql).all(...values);
};

for (const order of query("SELECT * FROM orders")) {
  order.items = query("SELECT name FROM items WHERE order_id = ?", order.id);
}
console.log("one query per order:", queries);

queries = 0;
const orders = query("SELECT * FROM orders");
const marks = orders.map(() => "?").join(", ");
const items = query(
  `SELECT order_id, name FROM items WHERE order_id IN (${marks})`,
  ...orders.map((order) => order.id),
);
const byOrder = Map.groupBy(items, (item) => item.order_id);
for (const order of orders) {
  const names = (byOrder.get(order.id) ?? []).map((item) => item.name);
  console.log(order.customer, names.join(", ") || "nothing");
}
console.log("two steps:", queries);
```

Output:
```text
one query per order: 4
ana lamp, desk
ben nothing
cid pen
two steps: 2
```

With 3 orders the difference is small. With 100 orders and 2 milliseconds per query, it is 200 milliseconds against 4. The second way loads all items for the whole list at once and joins them in memory with a `Map`. A `JOIN` in SQL is another solution. ORMs have an option for it, with names such as `include`, `with` or `populate`.

Only the number of placeholders is built from text here, never a value, so the query is safe.

The problem hides well: a function `getItems(orderId)` looks innocent, and the loop is in another file. Count the queries per request in your log, and the problem shows itself.

### Batching with a loader

In GraphQL servers, each field is loaded by its own function, so nobody sees the whole list. There you use a **loader**: it collects all ids that are asked for in the same turn of the event loop and makes one query.

```javascript
function createLoader(loadMany) {
  let waiting = null;
  return (id) => {
    if (!waiting) {
      const batch = { ids: new Set() };
      batch.result = Promise.resolve().then(() => {
        waiting = null;
        return loadMany([...batch.ids]);
      });
      waiting = batch;
    }
    waiting.ids.add(id);
    return waiting.result.then((rows) => rows.get(id) ?? null);
  };
}

const loadUser = createLoader(async (ids) => {
  console.log("query for", ids);
  return new Map(ids.map((id) => [id, `user ${id}`]));
});
console.log(await Promise.all([loadUser(1), loadUser(2), loadUser(1)]));
```

Output:
```text
query for [ 1, 2 ]
[ 'user 1', 'user 2', 'user 1' ]
```

The query starts in a microtask, so all calls of the current piece of code have added their ids by then. Create a new loader per request, or one user could see cached data of another.

### Migrations

The structure of the database changes with the code: a new column, a new table. A **migration** is a small numbered file with such a change. A tool runs the files in order and remembers in a table which ones it has done. So every copy of the database, on each computer and in production, gets the same structure, and the change is reviewed like code.

Some rules save you from trouble:

- Never edit a migration that others have already run. Write a new one.
- Run migrations as a separate step of the deployment and not at the start of each server process, because several processes start at once.
- During a deployment, old and new code run at the same time, so the database must fit both. To rename a column, first add the new one and write to both, then copy the old data, then switch the reading, and remove the old column in a later release. This is called **expand and contract**.
- On large tables, know which changes lock the table. In PostgreSQL, build an index with `CREATE INDEX CONCURRENTLY`.

### Exercise

An endpoint lists 50 products, each with its average rating. The log shows 51 queries. Write the SQL that needs only one, for the tables `products(id, name)` and `reviews(product_id, stars)`. Products without reviews must be in the list.

### Solution

```sql
CREATE TABLE products (id INTEGER, name TEXT);
CREATE TABLE reviews (product_id INTEGER, stars INTEGER);
INSERT INTO products VALUES (1, 'lamp'), (2, 'desk');
INSERT INTO reviews VALUES (1, 5), (1, 4);

SELECT p.name, AVG(r.stars) AS rating, COUNT(r.stars) AS reviews
FROM products p
LEFT JOIN reviews r ON r.product_id = p.id
GROUP BY p.id, p.name
ORDER BY p.id;
```

Output:
```text
name | rating | reviews
lamp | 4.5 | 2
desk | NULL | 0
```

The `LEFT JOIN` keeps products that have no reviews. `COUNT(r.stars)` counts only real values, so the desk gets 0 and not 1.

### Key points

- A driver takes SQL, a query builder makes SQL, and an ORM maps rows to objects.
- N+1 means one query for a list and one more for each entry. Load all related rows in one step.
- A loader collects ids and makes one query. Create it per request.
- Migrations are numbered files that run once and in order. Never edit an old one.
- Structure changes must fit the old and the new code at the same time.

### Questions

Question: What is the N+1 problem, and how do you find it?
Answer: The code runs one query for a list and then one for each entry. It is slow because of the many round trips. I find it by logging queries per request, where the same statement appears many times with different ids. A join, an IN query or the ORM's option for loading relations solves it.

Question: What are the advantages and disadvantages of an ORM?
Answer: It saves repeated code, gives typed objects and handles migrations. But it hides the SQL, so slow queries and N+1 problems are easy to create, and complex reports are awkward. I use it for standard work and write SQL for the special cases.

Question: How do you rename a column without downtime?
Answer: In several releases. Add the new column and write to both, copy the existing data, change the code to read the new one, and remove the old column at the end. At every moment the running versions of the code fit the structure.

## Passwords and sessions
To show users their own data, a server must know who is asking. **Authentication** answers "who are you?", and **authorization** answers "may you do this?". This lesson builds the first with the oldest and still very good method: a password and a session.

### Storing passwords

Assume that one day someone steals a copy of your database. The passwords must be useless to them. So you store only a **hash**, the result of a function that cannot be reversed. A fast hash such as SHA-256 is wrong here, because an attacker with a graphics card tries billions of guesses per second. Password hashes are slow on purpose, and some also need much memory. Good choices are Argon2id, scrypt and bcrypt. Node.js has scrypt built in.

```javascript
import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32, COST);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

async function checkPassword(password, stored) {
  const [, salt, key] = stored.split("$");
  const expected = Buffer.from(key, "base64");
  const actual = await scryptAsync(
    password, Buffer.from(salt, "base64"), expected.length, COST);
  return timingSafeEqual(actual, expected);
}

const first = await hashPassword("correct horse");
const second = await hashPassword("correct horse");
console.log(first === second);
console.log(await checkPassword("correct horse", first));
console.log(await checkPassword("wrong horse", first));
```

Output:
```text
false
true
false
```

- The **salt** is a random value for each user. So two users with the same password have different hashes, and an attacker must attack each one alone. It is no secret and is stored with the hash.
- `COST` sets how slow it is. Real systems also store these numbers with the hash, so that they can raise them later and hash again at the next sign-in.
- `timingSafeEqual` always takes the same time. A normal comparison stops at the first difference, and the time could give a hint.
- Use the asynchronous `scrypt`. `scryptSync` would block all users for the time of one hash.

### Sessions

HTTP forgets the client after each request. A **session** gives it a memory. After a successful sign-in, the server creates a long random id, stores under this id who the user is, and sends the id in a cookie. The browser returns the cookie with each request.

```javascript
import { randomBytes, createHash } from "node:crypto";

const hash = (id) => createHash("sha256").update(id).digest("hex");

class SessionStore {
  rows = new Map();
  constructor({ maxAgeMs, now = Date.now }) {
    Object.assign(this, { maxAgeMs, now });
  }
  create(userId) {
    const id = randomBytes(32).toString("base64url");
    const expiresAt = this.now() + this.maxAgeMs;
    this.rows.set(hash(id), { userId, expiresAt });
    return id;
  }
  find(id) {
    const session = this.rows.get(hash(id ?? ""));
    if (!session || session.expiresAt <= this.now()) return null;
    return session;
  }
  end(id) {
    this.rows.delete(hash(id));
  }
}

let time = 0;
const sessions = new SessionStore({ maxAgeMs: 1000, now: () => time });
const id = sessions.create(7);
console.log(id.length, sessions.find(id).userId, sessions.find("guess"));
time = 1000;
console.log(sessions.find(id));
```

Output:
```text
43 7 null
null
```

The store holds only a hash of the id. Whoever reads the table cannot use the sessions. Here a fast hash is fine, because the id is 32 random bytes and cannot be guessed. Never use `Math.random()` for ids or tokens, because its values can be predicted.

A `Map` is only for this example. It is lost at a restart and not shared between processes. In production, the sessions are in a database or in Redis. The package `express-session` does all this with exchangeable stores. Its default store in memory is meant only for development.

### The cookie

```javascript
res.cookie("sid", id, {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});
```

| Option | Protects against |
|---|---|
| `httpOnly` | scripts in the page that try to read the cookie |
| `secure` | sending it over a connection without encryption |
| `sameSite` | other sites that send requests in the user's name |

The last attack is called **CSRF**, cross-site request forgery. A page of an attacker contains a form that posts to your server, and the browser would add your cookie. With `sameSite: "lax"`, the cookie is not sent with a `POST` from another site. Links from other sites still work, because `GET` navigation sends it. So a `GET` must never change data. For sensitive systems, add a CSRF token or check the `Origin` header too.

### The sign-in itself

- Create a **new session id** at sign-in. If you keep one from before, an attacker who planted it is signed in as well. This is session fixation.
- Give the same message for an unknown user and a wrong password. Also compute a hash when the user does not exist, or the short time reveals it.
- Limit attempts per account and per address.
- On sign-out, delete the session on the server, not only the cookie. After a change of the password, end all other sessions of the user.

### Exercise

Name the mistakes in this sign-in.

```javascript
app.post("/login", async (req, res) => {
  const user = await users.findByEmail(req.body.email);
  if (!user) return res.status(404).json({ error: "Unknown email" });
  const hash = createHash("md5").update(req.body.password).digest("hex");
  if (hash === user.password) {
    res.cookie("userId", user.id);
    res.json({ ok: true });
  }
});
```

### Solution

- "Unknown email" tells an attacker which addresses have an account.
- MD5 is fast and has no salt, so stolen hashes are guessed quickly.
- The cookie holds the user id. Anyone can change it to another number and is then that user. It must be a random session id.
- The cookie has no `httpOnly`, `secure` and `sameSite`.
- With a wrong password no response is sent, so the request hangs.
- There is no limit on attempts, and the input is not checked.

### Key points

- Store passwords with a slow, salted hash: Argon2id, scrypt or bcrypt.
- A session id is long and random, lives in a cookie, and points to data on the server.
- Set `httpOnly`, `secure` and `sameSite` on the cookie.
- Create a new session at sign-in and delete it on the server at sign-out.

### Questions

Question: Why is SHA-256 a bad choice for storing passwords?
Answer: It is made to be fast, so an attacker with stolen hashes can try billions of passwords per second. Password hashes such as Argon2id, scrypt and bcrypt are slow on purpose and use a salt for each user.

Question: What is a salt, and does it have to be secret?
Answer: It is a random value that is added to each password before hashing. It makes equal passwords look different and makes prepared tables useless. It is not secret and is stored with the hash.

Question: How does a session work?
Answer: After sign-in, the server creates a random id, stores the user under it and sends it in a cookie. On each request it looks the id up. To sign the user out, it deletes the entry, and the id is worthless at once.

Question: What do httpOnly, secure and sameSite do on a cookie?
Answer: httpOnly hides the cookie from JavaScript in the page. secure sends it only over HTTPS. sameSite controls whether it is sent with requests that come from other sites, which protects against forged requests.

## JSON Web Tokens and refresh tokens
With sessions, each request needs a lookup in a store. When many services must know the user, or the client is a mobile app, teams often use **tokens** that carry the information themselves. The common format is the **JSON Web Token**, short JWT.

### What is inside

A JWT has three parts, separated by dots: a header, a **payload** with statements about the user, called claims, and a **signature**. The first two are only base64url text. Anyone can read them. The signature proves that a server with the secret created the token, and that nobody changed it.

You learn the format best by building it. Use a tested package, such as `jose` or `jsonwebtoken`, in real projects.

```javascript
import { createHmac, timingSafeEqual } from "node:crypto";

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text, secret) =>
  createHmac("sha256", secret).update(text).digest();

function createToken(claims, secret) {
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  return `${body}.${sign(body, secret).toString("base64url")}`;
}

function readToken(token, secret, now) {
  const [head, payload, signature] = token.split(".");
  const given = Buffer.from(signature ?? "", "base64url");
  const expected = sign(`${head}.${payload}`, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new Error("bad signature");
  }
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (claims.exp <= now) throw new Error("expired");
  return claims;
}

const secret = "example-only-secret";
const token = createToken({ sub: "7", role: "user", exp: 1000 }, secret);
console.log(readToken(token, secret, 999));

const [head, , signature] = token.split(".");
const forged = [head, encode({ sub: "7", role: "admin", exp: 1000 }), signature];
for (const [text, now] of [[forged.join("."), 999], [token, 1000]]) {
  try {
    readToken(text, secret, now);
  } catch (error) {
    console.log(error.message);
  }
}
```

Output:
```text
{ sub: '7', role: 'user', exp: 1000 }
bad signature
expired
```

The forged token had a changed payload with the old signature, so the check failed. Usual claims are `sub` for the user, `exp` for the end of validity in seconds, `iat` for the time of creation, `iss` for the issuer and `aud` for the service that should accept it.

### Rules for checking

- **Fix the algorithm** in your code. Do not take it from the header, because the attacker writes the header. Old libraries accepted `"alg": "none"`, which means no signature.
- Check `exp`, `iss` and `aud`, not only the signature. Yours must not accept a valid token that was made for another service.
- Use a secret of at least 32 random bytes. A short one can be guessed from a single token without asking your server.
- Put no private data in the payload. It is signed, not encrypted.

HS256 uses the same secret for creating and checking. If five services must check tokens, all five could also create them. With an algorithm that has a key pair, such as RS256 or ES256, only the sign-in service has the private key, and the others check with the public one.

### The hard part: taking a token back

A session ends when you delete it. A JWT is valid until `exp`, whatever happens in between: the user signs out, loses the phone, or is dismissed. The server that checks it asks nobody. The usual answer is a pair:

- a short **access token**, a JWT that is valid for some 5 to 15 minutes and is sent with each request,
- a long **refresh token**, a random value that is stored on the server like a session. With it the client gets a new access token.

Taking access away means deleting the refresh token. The access token then lives for a few minutes at most.

Refresh tokens should be used only once. Each use returns a new one, which is called **rotation**. If an old one appears again, someone has copied it, and you end the whole family.

```javascript
import { randomUUID } from "node:crypto";

class RefreshTokens {
  rows = new Map();
  issue(userId, family = randomUUID()) {
    const token = randomUUID();
    this.rows.set(token, { userId, family, used: false });
    return token;
  }
  rotate(token) {
    const row = this.rows.get(token);
    if (!row) throw new Error("unknown token");
    if (row.used) {
      for (const [key, other] of this.rows) {
        if (other.family === row.family) this.rows.delete(key);
      }
      throw new Error("reuse detected, all sessions ended");
    }
    row.used = true;
    return this.issue(row.userId, row.family);
  }
}

const tokens = new RefreshTokens();
const first = tokens.issue(7);
const second = tokens.rotate(first);
console.log(first !== second);
for (const token of [first, second]) {
  try {
    tokens.rotate(token);
  } catch (error) {
    console.log(error.message);
  }
}
```

Output:
```text
true
reuse detected, all sessions ended
unknown token
```

### Where the client keeps tokens

A token in `localStorage` can be read by every script on the page. One injected script steals it. An `httpOnly` cookie cannot be read by scripts, but then you need the protection against CSRF. For a normal website, an `httpOnly` cookie is the better place. Mobile apps use the safe storage of the system and send the token in the header `Authorization: Bearer ...`.

### Session or token?

| Point | Session id | JWT |
|---|---|---|
| Lookup per request | yes, in a fast store | no |
| End it at once | yes | only with extra work |
| Size | small | grows with the claims |
| Several services | need the shared store | each can check alone |

For one website with one backend, sessions are simpler and safer. Tokens pay off with several services, with other companies as clients, or when a separate sign-in service exists.

### Exercise

A colleague says: "We use JWTs with 30 days of validity, and on sign-out we delete the token in the browser. That is secure." Answer in three sentences.

### Solution

Deleting the copy in the browser does not end the token, so a stolen copy works for up to 30 days. If a user is blocked or changes the password, the token stays valid as well. Use access tokens of a few minutes and refresh tokens on the server, or sessions, which you can delete at any time.

### Key points

- A JWT is a readable payload with a signature. It is signed and not encrypted.
- Check the signature with a fixed algorithm, and check `exp`, `iss` and `aud`.
- A JWT cannot easily be taken back, so keep it short and combine it with a stored refresh token that changes with each use.
- For one website, a session in an `httpOnly` cookie is often the better choice.

### Questions

Question: Is the content of a JWT secret?
Answer: No. The header and payload are only base64url encoded, so anyone who has the token can read them. The signature proves that nobody changed them. Do not put private data into it.

Question: How do you log a user out when you use JWTs?
Answer: A JWT stays valid until it expires. So use short access tokens and delete the refresh token on the server at sign-out. If access must end at once, keep a list of blocked token ids, but then you have a lookup per request again.

Question: What is refresh token rotation?
Answer: Each use of a refresh token returns a new one and makes the old one invalid. If the old one is used again, it was probably stolen, so the server ends all tokens of that family and the user must sign in again.

Question: When would you use RS256 instead of HS256?
Answer: When several services check tokens. With HS256 all of them need the shared secret and could create tokens. With RS256 only the issuer has the private key, and the others need just the public key.

## Signing in through another service, and permissions
Many sites offer "Sign in with ..." and an account that the user already has. The user needs no new password, and you store none. The protocol behind it is **OAuth 2.0** with **OpenID Connect** on top. OAuth gives an app limited access to something of the user. OpenID Connect adds a signed statement about who the user is.

### The authorization code flow

The parties are the user's browser, your server, and the **provider**, which is the service that has the account.

```text
Browser            Your server            Provider
   | click sign-in     |                     |
   |------------------>|                     |
   | redirect with state and code_challenge  |
   |<------------------|                     |
   | user signs in and agrees                |
   |---------------------------------------->|
   | redirect back with code and state       |
   |<----------------------------------------|
   |------------------>|                     |
   |                   | code + code_verifier|
   |                   |-------------------->|
   |                   | tokens              |
   |                   |<--------------------|
   | your own session  |                     |
   |<------------------|                     |
```

The browser only ever carries a short **code**, which can be used once. Your server exchanges it for the tokens in a direct call to the provider. So the tokens never appear in an address, a history or a log.

Two values protect the way:

- **state** is a random value that you store in the user's session and send along. When the browser comes back, it must match. Otherwise an attacker could make a victim finish a sign-in that the attacker has started.
- **PKCE** ties the code to the one who asked for it. You invent a secret `code_verifier` and send only its hash, the `code_challenge`. At the exchange you show the verifier. A stolen code alone is then useless.

```javascript
import { randomBytes, createHash } from "node:crypto";

const challengeOf = (verifier) =>
  createHash("sha256").update(verifier).digest("base64url");

function startSignIn(session) {
  session.state = randomBytes(16).toString("base64url");
  session.verifier = randomBytes(32).toString("base64url");
  const url = new URL("https://login.example.com/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: "shop-web",
    redirect_uri: "https://shop.example.com/auth/callback",
    scope: "openid email",
    state: session.state,
    code_challenge: challengeOf(session.verifier),
    code_challenge_method: "S256",
  }).toString();
  return url;
}

const session = {};
const url = startSignIn(session);
console.log(url.searchParams.get("scope"));
console.log(url.searchParams.get("state") === session.state);
console.log(challengeOf("abc").slice(0, 8), session.verifier.length);
```

Output:
```text
openid email
true
ungWv48B 43
```

### The callback

```javascript
app.get("/auth/callback", async (req, res) => {
  const { state, verifier } = req.session;
  if (!state || req.query.state !== state) return res.sendStatus(400);
  const tokens = await provider.exchange(req.query.code, verifier);
  const claims = await provider.verifyIdToken(tokens.id_token);
  const user = await users.findOrCreate({
    provider: "example", providerId: claims.sub, email: claims.email,
  });
  await startNewSession(req, res, user.id);
  res.redirect("/");
});
```

The **ID token** is a JWT that says who signed in. Check its signature with the public key of the provider, and check `iss`, `aud` and `exp`. Recognize the user by `sub`, the fixed id at this provider. An email address can change or be given to someone else. If you connect accounts by email, do it only when the provider says that the address is verified. In practice, use a certified package or a sign-in service, because the details are many.

At the end you create your own session, as in the lesson about passwords. The provider's tokens are needed later only if you call its API for the user.

### Authorization: may you do this?

Knowing the user is half the work. Two questions follow, and beginners often forget the second:

1. **By role.** May this kind of user do this kind of thing? Customers cannot delete products. This is role-based access control.
2. **By object.** May this user touch **this** order? If `GET /orders/43` returns the order of another customer because only the sign-in was checked, you have the most common hole in APIs. It is called **broken object level authorization**, or IDOR.

```javascript
const RULES = {
  "order:read": (user, order) =>
    user.role === "support" || order.userId === user.id,
  "order:cancel": (user, order) =>
    order.userId === user.id && order.status === "open",
  "product:delete": (user) => user.role === "admin",
};

function can(user, action, object) {
  const rule = RULES[action];
  if (!rule) throw new Error(`No rule for ${action}`);
  return rule(user, object);
}

const ana = { id: 1, role: "customer" };
const eva = { id: 9, role: "support" };
const order = { id: 43, userId: 2, status: "open" };
console.log(can(ana, "order:read", order), can(eva, "order:read", order));
console.log(can(eva, "order:cancel", order));
console.log(can(ana, "order:cancel", { ...order, userId: 1 }));
```

Output:
```text
false true
false
true
```

All rules stand in one place, so they can be read, reviewed and tested. An unknown action throws, which is safer than allowing it. A rule that is missing should always mean no.

The safest form of the second check is in the query itself: `SELECT ... FROM orders WHERE id = $1 AND user_id = $2`. Then the code cannot forget it. When nothing is found, answer 404, which does not even reveal that the order exists.

Hiding a button in the web page is comfort for the user and no protection. Every request can be sent with other tools, so the server must check each one.

### Exercise

`PATCH /comments/:id` runs `requireUser` and then `comments.update(req.params.id, { text })`. What can a signed-in user do, and what is the smallest correction?

### Solution

Any signed-in user can change the comment of anyone, by trying other ids. The route checks who the user is but not whose comment it is. Give the user id to the repository, `comments.updateOwn(req.params.id, req.user.id, { text })`, with the condition `WHERE id = $1 AND user_id = $2`, and answer 404 if no row was changed.

### Key points

- In the authorization code flow, the browser carries only a one-time code, and the server exchanges it for tokens.
- `state` protects the return to your site, and PKCE makes a stolen code useless.
- Identify the user by the provider and `sub`, not by the email address.
- Check the role and also the ownership of the object, on the server, for each request.

### Questions

Question: What is the difference between OAuth and OpenID Connect?
Answer: OAuth 2.0 is about access: an app gets limited permission to use an API for the user. OpenID Connect is a layer on top that is about identity: it adds the ID token, a signed statement about who the user is.

Question: What is the state parameter for?
Answer: It is a random value that the server stores in the session before the redirect and compares afterwards. It proves that the callback belongs to a sign-in that this browser started, and so prevents forged callbacks.

Question: An API checks the token on every route, and still users can read other people's invoices. How?
Answer: The token proves only who the user is. The route does not check that the invoice belongs to this user, so changing the id in the address shows foreign data. The query must include the user id, or a rule must compare the owner.

Question: Should you return 403 or 404 for an object that belongs to someone else?
Answer: 403 is correct but reveals that the object exists. For private data many APIs answer 404, so that ids cannot be tested. The choice should be the same everywhere.
