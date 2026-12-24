---
title: Inside GraphQL and running it in production
level: advanced
---

## From query text to answer: parse, validate, execute
Between the arrival of a query and its answer, the server takes three steps. If you know them, you can place an error, a slow request or a protection at the right point.

### Step 1: parse

The query text is split into **tokens**, such as names, braces and numbers. From the tokens the parser builds a tree, the **abstract syntax tree** or AST. A missing brace is found here. The program below does this for a small part of the language: names, arguments with numbers, and selections.

```javascript
function parse(text) {
  const tokens = text.match(/[A-Za-z_]\w*|\d+|[{}():]/g);
  let position = 0;
  const next = () => tokens[position++];
  const expect = (wanted) => {
    const token = next();
    if (token !== wanted) throw new SyntaxError(`expected ${wanted}, got ${token}`);
  };
  function selection() {
    const fields = [];
    expect("{");
    while (tokens[position] !== "}") {
      const field = { name: next(), args: {} };
      if (tokens[position] === "(") {
        next();
        const argument = next();
        expect(":");
        field.args[argument] = Number(next());
        expect(")");
      }
      if (tokens[position] === "{") field.fields = selection();
      fields.push(field);
    }
    expect("}");
    return fields;
  }
  return selection();
}

console.log(JSON.stringify(parse("{ book(id: 7) { title author { name } } }")));
```

Output:
```text
[{"name":"book","args":{"id":7},"fields":[{"name":"title","args":{}},{"name":"author","args":{},"fields":[{"name":"name","args":{}}]}]}]
```

The function `selection` calls itself for inner braces. That is why the parser can handle any depth. It is also why a server should limit the size and depth of a text that strangers send.

### Step 2: validate

The parser knows nothing about your types. **Validation** compares the tree with the schema. It checks, among other things:

- Does each field exist on its type?
- Do objects have a selection, and do scalars have none?
- Are all required arguments there, and do their types fit?
- Do fragments fit the place where they are used, and is there no circle?
- Is each variable declared, used and of the right type?

If one rule fails, nothing runs. You can add own rules here, for example a maximum depth. This is the right place, because refusing costs almost nothing yet.

The result depends only on the text and the schema. So servers keep the parsed and validated tree of known texts in memory. Another reason to use variables: with values inside the text, each request is a new text and the memory is useless.

### Step 3: execute

First the variables are checked and converted. Then the executor starts with the root type and calls resolvers level by level, as you saw before. For each returned value it runs **completion**:

1. If the type is non-null and the value is null, raise an error.
2. For a list, complete each item.
3. For a scalar or enum, convert it for the answer.
4. For an interface or union, find the real type.
5. For an object, go on with the inner selection.

The keys of the answer come in the order of the query, no matter which resolver finished first.

### Introspection

The schema can be asked like any other data. This is **introspection**, and all editors and code generators use it:

```graphql
query {
  __schema { queryType { name } }
  __type(name: "Book") {
    fields { name type { name kind } }
  }
}
```

Names with two underscores at the start are reserved for this system. In production, many teams turn introspection off for APIs that only their own apps use. It makes life a little harder for an attacker, but it is no protection. Error messages such as `Did you mean "title"?` can reveal names as well. Access rules must work even if everybody knows the schema.

### Where time goes

Turn on tracing and look at one slow operation. Typical findings are:

- resolvers that wait for each other although they could run at the same time
- many small database calls, the N+1 problem
- one slow field that only one page needs
- large lists, where even the completion of 50000 small values takes noticeable time

Parsing and validation are rarely the problem for normal queries. Measure for each **operation name** and for each field. The average time of `/graphql` says nothing, because all operations share that address.

### Exercise

For each problem name the step that finds it: a) the query asks for `book { titel }`, b) a closing brace is missing, c) the database does not answer, d) the variable `$id` has the value null but its type is `ID!`.

### Solution

a) Validation: the field does not exist on `Book`. b) Parsing. c) Execution: the resolver fails, and other fields may still have data. d) The start of execution, when the variables are converted. No resolver runs in the cases a, b and d.

### Key points

- Parsing builds a tree, validation compares it with the schema, and execution calls resolvers.
- Validation is the cheap place to refuse a query.
- With variables, the parsed text can be used again.
- Introspection exposes the schema to tools, and hiding it is not access control.
- Measure by operation name, not by address.

### Questions

Question: What are the phases of handling a GraphQL request?
Answer: The text is parsed into a syntax tree, the tree is validated against the schema, and then the operation is executed: variables are converted, resolvers run, and each value is completed according to its type. An error in the first two phases means that no resolver runs.

Question: Why do servers cache parsed documents, and what makes this cache useless?
Answer: The same text always gives the same tree and the same validation result. If clients put values into the text and not into variables, every request has a new text, so nothing is found in the cache.

Question: Should introspection be turned off in production?
Answer: For a public API it is part of the documentation and should stay on. For a private one it can be turned off to reveal less. But it is only a small obstacle, so the authorization and the cost limits must be complete in any case.

Question: How do you find out why one GraphQL operation is slow?
Answer: I look at a trace with the time of each resolver and the database calls below it. Usually I find an N+1 pattern, a slow outside service, or steps that run one after the other without need. I compare by operation name, since all operations share an address.

## Signing in and permissions in the graph
**Authentication** finds out who is calling. **Authorization** decides what this person may see or do. GraphQL has no rules for either. That is your part, and the graph makes the second one harder than in a normal API.

### Authentication before the resolvers

Handle the token or the session in the HTTP layer or in the context function, before any resolver runs. The result goes into the context:

```javascript
async function createContext({ req }) {
  const token = req.headers.authorization?.replace(/^Bearer /, "");
  const user = token ? await verifyToken(token) : null;
  return { user, loaders: createLoaders(user) };
}
```

If the token is broken, you can refuse the whole request with status 401. If there is no token, let the request go on as a guest when some fields are public. Signing in itself can be a mutation, but a normal HTTP address is often simpler, especially with cookies.

### Many paths to the same object

In a normal API you protect `/loans/5`, and it is done. In a graph there are many ways to a loan:

```graphql
query {
  loan(id: "5") { dueOn }
  book(id: "7") { loans { dueOn member { name phone } } }
  member(id: "3") { loans { dueOn } }
}
```

If the check stands only in `Query.loan`, the two other paths are open. So the check does not belong in the entry points. It belongs in the function that loads or returns a loan. All paths go through it.

```javascript
const loanRows = {
  5: { id: 5, memberId: 3, dueOn: "2026-06-01" },
  6: { id: 6, memberId: 4, dueOn: "2026-06-09" },
};

function createLoanService(user) {
  const visible = (loan) =>
    user !== null && (user.role === "librarian" || loan.memberId === user.id);
  return {
    byId: (id) => [loanRows[id]].filter(Boolean).find(visible) ?? null,
    ofBook: () => Object.values(loanRows).filter(visible),
  };
}

const member = createLoanService({ id: 3, role: "member" });
const librarian = createLoanService({ id: 9, role: "librarian" });
console.log(member.byId(5)?.dueOn, member.byId(6), member.ofBook().length);
console.log(librarian.ofBook().length, createLoanService(null).byId(5));
```

Output:
```text
2026-06-01 null 1
2 null
```

The service knows the user from the start, so no resolver can forget to pass it.

### Rules for single fields

Sometimes an object is public, but one field is not. The name of a member may be visible, the phone number only to the member and the staff. Write a resolver for this field, or a directive that your server supports:

```graphql
directive @auth(role: Role!) on FIELD_DEFINITION

type Member {
  name: String!
  phone: String @auth(role: LIBRARIAN)
}
```

A directive is good for simple rules on roles, and it is visible in the schema. It does nothing by itself: you need code that reads it and wraps the resolver. Rules such as "only the member himself" depend on the data, so they fit better in the service.

### Null or an error?

| Case | Good answer |
|---|---|
| object exists, but the user must not know it | `null`, the same as for a missing one |
| user may know it, but may not read one field | `null` in this field, plus an error with a code |
| mutation without the right | an error with the code `FORBIDDEN` |
| nobody is signed in | an error with the code `UNAUTHENTICATED` |

Protected fields must be nullable. If `phone` were `String!`, one missing right would remove the whole member.

### Mutations and input

A mutation needs its own check, since "may read" is not "may change". Also check each field of the input. If an input has an optional `role`, a user can send it even when your form does not show it. Give normal users an input type that does not have such a field.

### Attacks from other pages

If you sign users in with cookies, a foreign page may try to send a request in their name. This is **cross-site request forgery**. Accept only the content type `application/json` for `POST`, or demand a special header, because a simple HTML form can send neither. Allow no mutations with `GET`, and set `SameSite` on the cookie.

### Exercise

A test account can run `{ books { loans { member { phone } } } }` and sees the numbers of all members. `Query.member` has a correct check. Explain the hole and name two places for a repair.

### Solution

The check stands at one entrance, and this query uses another. First, `Book.loans` must return only loans that the user may see, so the loans function filters by user. Second, the field `phone` needs its own rule, because a member can be reached on still other paths, such as reviews. Then write a test that runs this query as a normal member.

### Key points

- Authenticate before the resolvers, and put the user into the context.
- The same object can be reached on many paths, so check where data is loaded, not at the entrance.
- Protected fields must be nullable.
- Mutations need own checks, also for each field of the input.
- With cookies, protect against requests from foreign pages.

### Questions

Question: Why is it not enough to check permissions in the resolvers of Query?
Answer: Objects are connected, so a client can reach the same data through other fields, for example a loan through a book. The check must stand in the code that loads the object, or on the field itself, so that each path passes it.

Question: Do you answer null or an error when a user may not see an object?
Answer: If the user should not even learn that it exists, I answer null as for a missing object. If the user knows it but lacks a right, I return an error with a code such as FORBIDDEN, so that the client can explain it.

Question: Can authorization be solved with schema directives alone?
Answer: Simple role rules can. Rules that depend on data, such as the owner of a loan, need the loaded object and belong in the service layer. A directive also has no effect until server code reads it.

Question: How can a GraphQL endpoint with cookie sign-in be attacked from another site?
Answer: The browser adds the cookie to requests that a foreign page starts. If the server accepts mutations by GET or in a form content type, that page can change data. I accept only JSON or demand a special header, forbid mutations by GET, and set SameSite on the cookie.

## Protecting a server from costly queries
In a normal API you know each request in advance and can make it fast. In GraphQL the client writes the query. Since `Book` leads to `Author` and back to `books`, a short text can ask for an enormous amount of work:

```graphql
query {
  authors(first: 100) {
    books(first: 100) {
      author { books(first: 100) { title } }
    }
  }
}
```

That can be a million titles. It does not take an attacker. A careless loop in a new app is enough. A limit such as "100 requests per minute" does not help, because this is one request.

### Several limits together

| Protection | Stops |
|---|---|
| maximum of `first` on every list | huge pages |
| maximum depth | circles such as book, author, book |
| cost limit | wide and deep combinations |
| maximum number of aliases and tokens | the same costly field a thousand times |
| limit for batched operations | many logins in one HTTP request |
| time limit with cancellation | all that slips through |
| size limit of the HTTP body | very long texts |

Aliases deserve attention. A query with `a1: login(...)`, `a2: login(...)` and so on tries hundreds of passwords in one request. So count attempts in the login function for each account, not only requests for each address.

### Calculating the cost

The cost is estimated from the query **before** it runs. Give each field a price, and multiply the inner part by the size of the list:

```javascript
const PRICE = { recommendations: 20 };

function cost(node) {
  const inner = (node.fields ?? []).reduce((sum, field) => sum + cost(field), 0);
  const own = PRICE[node.name] ?? 1;
  return own + (node.first ?? 1) * inner;
}

const small = { name: "book", fields: [{ name: "title" }, { name: "pages" }] };
const deep = {
  name: "authors",
  first: 100,
  fields: [{ name: "books", first: 100, fields: [{ name: "title" }] }],
};
const special = { name: "book", fields: [{ name: "recommendations" }] };

const BUDGET = 1000;
for (const query of [small, deep, special]) {
  const total = cost(query);
  console.log(total, total <= BUDGET ? "run" : "refuse");
}
```

Output:
```text
3 run
10101 refuse
21 run
```

`recommendations` starts an expensive calculation, so it has a high price. Find real prices by measuring. You can combine the cost with a rate limit: each client has a budget of, for example, 10000 points per minute, and each query takes its cost away. Send the cost of the query and the rest of the budget in the answer, so that honest clients can adapt.

Do not only introduce a limit. First log the cost of all operations for some weeks, then set the limit above the largest honest one.

### Allow only known operations

If only your own apps use the API, the strongest protection is a list of allowed queries, called **trusted documents** or a safelist. When an app is built, all its queries are collected and stored in the server under a hash. In production the app sends the hash. The server refuses everything that it does not know.

This is different from automatic persisted queries, which you saw with caching. There, any client may register a new text, so they save bandwidth but protect nothing.

A public API cannot use such a list. It needs the limits above.

### Cancel the work

When time is up or the client has closed the connection, stop the work. Answering with an error while the database goes on for a minute helps nobody. Pass a signal down to database and HTTP calls, and set a time limit in the database as well.

### Exercise

A search query costs 1 for the field, and it returns `first: 50` books with `title`, `status` and `author { name }`. Calculate the cost with the function above. Is it allowed twice as two aliases in one query with a budget of 300?

### Solution

The inner part of a book is `title` 1, `status` 1 and `author` 1 + 1 = 2, so 4. The whole is 1 + 50 * 4 = 201. Two aliases cost 402, which is above 300, so the query is refused. This shows that aliases must be counted like separate fields.

### Key points

- Counting requests does not limit work, because one query can be enormous.
- Combine limits for page size, depth, cost, aliases, batches and time.
- Estimate the cost before execution, and set the limit after measuring real use.
- For your own apps, allow only registered operations.
- Stop the work in the database too when the time is over.

### Questions

Question: Why does a normal rate limit not protect a GraphQL server?
Answer: It counts requests, but the work depends on the query. One deep query with large lists can cost more than thousands of small ones. I limit the estimated cost for each query and for each client over time.

Question: What is the difference between trusted documents and automatic persisted queries?
Answer: Trusted documents are registered when the app is built, and the server refuses all others, so it is a protection. With automatic persisted queries, any client can register a text at run time. That only makes requests smaller and allows GET caching.

Question: How can aliases be used in an attack?
Answer: The same field can be called hundreds of times in one request under different names, for example a login with different passwords. A limit on requests does not see this. I limit the number of aliases or the cost, and count failed logins for each account.

Question: How do you choose the limit for query cost?
Answer: I log the cost of real operations first and look at the largest legitimate ones. Then I set the limit somewhat above and watch the refused queries. A guessed limit either breaks a client or protects nothing.

## Subscriptions and live updates
A reader waits for a lent book and wants to know at once when it is back. With queries, the page must ask again and again. A **subscription** turns this around. The client registers once, and the server sends an answer each time something happens.

```graphql
type Subscription {
  bookReturned(bookId: ID!): Book!
}
```

```graphql
subscription Waiting($bookId: ID!) {
  bookReturned(bookId: $bookId) {
    title
    status
  }
}
```

A subscription has exactly one top level field. Each event brings a complete GraphQL answer with `data` or `errors`, in the shape of the selection.

### How it works in the server

A subscription field has two functions. `subscribe` returns a stream of events. `resolve` turns each event into the value of the field, and then the selected inner fields run as always.

```javascript
const listeners = new Set();
const publish = (event) => listeners.forEach((listener) => listener(event));

async function* events(isWanted) {
  const queue = [];
  let wake = () => {};
  const listener = (event) => {
    if (isWanted(event)) queue.push(event);
    wake();
  };
  listeners.add(listener);
  try {
    while (true) {
      while (queue.length) yield queue.shift();
      await new Promise((resolve) => (wake = resolve));
    }
  } finally {
    listeners.delete(listener);
  }
}

const stream = events((event) => event.bookId === 7);
const first = stream.next();
publish({ bookId: 3, title: "Stones" });
publish({ bookId: 7, title: "Rivers" });
console.log(JSON.stringify((await first).value), listeners.size);
await stream.return();
console.log(listeners.size);
```

Output:
```text
{"bookId":7,"title":"Rivers"} 1
0
```

The generator passes on only events for book 7. The `finally` part removes the listener when the client leaves. If you forget this, the server collects dead listeners and its memory grows.

### The transport

GraphQL does not say how events travel. Two ways are common:

- **WebSocket**, with a small protocol on top. It opens the connection, sends a first message with the token, and then starts and stops subscriptions with ids. Client and server must speak the same protocol. An older and a newer one exist, and they do not understand each other.
- **Server-sent events**, a long HTTP answer. It goes through most proxies without special settings, and normal HTTP headers carry the sign-in.

### More than one server

`listeners` above lives in the memory of one process. In production you run several. A member returns the book through server A, but the waiting reader is connected to server B. So events go through a shared channel, such as Redis publish and subscribe or a message broker. Each server listens there and passes events on to its own clients.

Publish after the database transaction has been committed. Otherwise a client gets the event, asks for the data, and still sees the old state.

### What goes wrong

- **Lost events.** While a phone is offline, events pass by. Most systems do not repeat them. After a new connection the client must run a normal query to get the current state.
- **Permissions change.** The check at the start is not enough for a connection that lives for hours. Check each event again, and close the connection when the session ends.
- **Work multiplies.** One event with 10000 listeners runs 10000 selections. Keep the selection small, or send only an id and a kind of change.

### Do you need it?

| Need | Good choice |
|---|---|
| chat, shared editing, live scores | subscription |
| a number that may be 30 seconds old | query again with an interval |
| result of a long job | query again, or a subscription until it is done |
| large first result, then small changes | query first, then subscription |

Asking again every 30 seconds sounds simple, and it is. It needs no open connections, survives restarts and works with every proxy. Start with it unless people really need the change within a second or two.

### Exercise

A chat page first loads the last 50 messages with a query and then starts a subscription. Sometimes a message is missing. How can that happen, and how do you repair it?

### Solution

A message that arrives after the query was answered and before the subscription is active is in neither of them. Start the subscription first and keep its events, then run the query, and join both by message id, so that nothing appears twice. After each new connection, do the same with a query for messages after the last known one.

### Key points

- A subscription sends one GraphQL answer for each event.
- The usual transports are WebSocket and server-sent events.
- Several servers need a shared channel for events.
- Events can be lost, so load the state again after a new connection.
- For slow data, asking again at an interval is simpler and good enough.

### Questions

Question: How is a subscription different from a query?
Answer: A query gives one answer and ends. A subscription stays open and gives an answer for each event. The server needs a stream of events and must keep state for each client, so it is more work to run.

Question: Subscriptions work with one server, but with three some users miss updates. Why?
Answer: The events are probably published only in the memory of the process that handled the mutation. Users connected to other servers never hear them. I send events through a shared broker that all servers listen to.

Question: What must a client do after a lost connection?
Answer: Connect again with growing pauses, start the subscription, and then run a normal query for the current state. Events during the break are usually not sent again.

Question: When do you prefer polling to a subscription?
Answer: When a delay of some seconds is fine or changes are rare. Polling needs no open connections, no broker and no special proxy settings. I use subscriptions when people notice even a short delay, such as in a chat.

## Changing a schema and sharing one graph
A web page can be replaced in an hour. A phone app from last year still sends its old queries. So a schema that is in use can only change in ways that keep old queries working.

### Safe and unsafe changes

| Change | Effect on existing clients |
|---|---|
| add a type, a field or a mutation | safe |
| add an optional argument or input field | safe |
| add a required argument or input field | breaks |
| remove or rename a field or an enum value | breaks |
| output field from `String!` to `String` | breaks, clients expect no null |
| output field from `String` to `String!` | safe |
| input field from `String!` to `String` | safe |
| input field from `String` to `String!` | breaks |
| add a value to an enum or a type to a union | dangerous, old code may not know it |

Output and input are mirror images. For output, a stronger promise is fine. For input, a weaker demand is fine.

### Growing without versions

GraphQL APIs normally have no `/v2`. Since clients name their fields, new ones disturb nobody. An old field goes in four steps:

1. Add the new field beside the old one.
2. Mark the old one:

```graphql
type Book {
  price: Int @deprecated(reason: "Use replacementCost, which has a currency.")
  replacementCost: Money
}
```

3. Measure who still uses it. Each query names its fields, so the server can count them for each client and version. Ask clients to send their name and version in a header.
4. Remove it when the use has ended, or when the remaining clients are so old that you accept the break.

Compare the schema with the last release in the build. Tools list each breaking change and can check it against the queries of the last weeks. Then nobody has to remember the table above.

### One graph from several teams

In a large company, one team owns books, another members, another payments. Clients want one graph. There are three ways:

- **One server** with modules in one code base. It is simple, and it goes far.
- **A gateway that you write**, which calls the other services in its resolvers.
- **Federation**: each team runs its own GraphQL service, a **subgraph**. A tool composes their schemas into one, and a **router** in front splits each query and joins the parts.

In federation a type can have fields from several services. The key says how to find the same object:

```graphql
# books service
type Book @key(fields: "id") {
  id: ID!
  title: String!
}

# reviews service
type Book @key(fields: "id") {
  id: ID!
  reviews: [Review!]!
}
```

For `{ book(id: "7") { title reviews { stars } } }` the router makes a **query plan**. It asks the books service for `title` and `id`, and then sends this id to the reviews service. The step is similar to a join, and the router can send many ids at once.

Federation has a price: one more component that must never fail, more network steps, and rules for all teams about names, errors and paging. Composition must be checked in each build, since two subgraphs can fit badly together. Start with one server, and split when teams really block each other.

### Rules that keep a large graph clear

- Have a short guide: names, paging, errors, dates, money. Check it with a schema linter.
- Review schema changes with people from the client side.
- Never expose a field "for later". Each one must be kept for years.
- Give every type an owner.

### Exercise

You want to change `Member.phone: String!`. Some members have no number, and a member may now have several. Describe steps that break no client.

### Solution

Do not touch the type of `phone`. Add `phones: [String!]!`, and mark `phone` as deprecated with a hint to the new field. For members without a number, `phone` must still return a text, for example an empty one, since clients rely on the mark. Measure the use of `phone` by client, move the clients, and remove the field at the end.

### Key points

- Adding is safe, and removing, renaming and making input stricter breaks clients.
- A field that becomes nullable breaks output, and a field that becomes required breaks input.
- Deprecate, measure and then remove. No version number is needed.
- Federation joins the services of several teams into one graph, and it adds a router that must be run.

### Questions

Question: How do you version a GraphQL API?
Answer: Usually not at all. I add new fields, mark old ones as deprecated and measure which clients still use them. Because each query lists its fields, I can remove a field on evidence.

Question: Is it a breaking change to make an output field nullable?
Answer: Yes. Clients may rely on the promise that a value is always there, and typed clients have generated code for it. The other direction, from nullable to non-null, is safe for output.

Question: Why is a new enum value dangerous although it only adds something?
Answer: Old clients may have a switch over the known values without a default case. When the new value arrives, they fail or show nothing. Clients should always handle unknown values, and the team should announce new ones.

Question: What does federation solve, and what does it cost?
Answer: Several teams can own parts of one graph and release them on their own, while clients see a single schema. It costs a router that is needed for every request, extra network steps, and checks that the parts still compose. For one team a single server is simpler.
