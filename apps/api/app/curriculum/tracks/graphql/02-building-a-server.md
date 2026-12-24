---
title: Building a server and using it well
level: intermediate
---

## Resolvers and your first server
A schema says what can be asked. It does not say where the data comes from. For this, a GraphQL server needs a function for each field. Such a function is a **resolver**.

### Four parameters

In JavaScript servers a resolver gets four parameters:

| Parameter | Content |
|---|---|
| `parent` | the object that the resolver above returned |
| `args` | the arguments of this field |
| `context` | one object that all resolvers of this request share |
| `info` | details about the query, such as the path and the selected fields |

A resolver returns a value or a promise of one. Other languages use other names, but the idea is the same.

### A small server

This server uses the packages `@apollo/server` and `graphql`. Other servers differ in the start code only.

```javascript
import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";

const authors = [{ id: "2", name: "Asha" }];
const books = [{ id: "7", title: "Rivers", authorId: "2" }];

const typeDefs = `#graphql
  type Author { id: ID! name: String! books: [Book!]! }
  type Book { id: ID! title: String! author: Author! }
  type Query { book(id: ID!): Book }
`;

const resolvers = {
  Query: {
    book: (_parent, args) => books.find((book) => book.id === args.id),
  },
  Book: {
    author: (book) => authors.find((author) => author.id === book.authorId),
  },
  Author: {
    books: (author) => books.filter((book) => book.authorId === author.id),
  },
};

const server = new ApolloServer({ typeDefs, resolvers });
const { url } = await startStandaloneServer(server, { listen: { port: 4000 } });
console.log(`Ready at ${url}`);
```

`typeDefs` is the schema as text. The object `resolvers` has a key for each type, and inside a function for each field. When you open the address in a browser during development, you see an editor and can write queries.

### How a query walks through them

Look at `{ book(id: "7") { title author { name } } }`.

1. The server calls `Query.book` with `args = { id: "7" }`. It returns the book object.
2. For `title` there is no resolver. The **default resolver** reads the property with the same name from the parent, so `book.title`.
3. For `author` it calls `Book.author`. The parameter `parent` is the book from step 1.
4. For `name` the default resolver reads `author.name`.

Fields on the same level are independent and may run at the same time. A level below starts when its parent is ready. You can follow the walk with a tiny executor:

```javascript
const db = {
  books: { 7: { title: "Rivers", authorId: 2 } },
  authors: { 2: { name: "Asha" } },
};
const resolvers = {
  Query: { book: (_parent, args, context) => context.db.books[args.id] },
  Book: { author: (book, _args, context) => context.db.authors[book.authorId] },
};
const typeOf = { "Query.book": "Book", "Book.author": "Author" };

async function run(type, parent, fields, context) {
  const answer = {};
  for (const { name, args, inner } of fields) {
    const resolver = resolvers[type]?.[name] ?? ((object) => object[name]);
    console.log("resolve", `${type}.${name}`);
    const value = await resolver(parent, args, context);
    answer[name] = inner
      ? await run(typeOf[`${type}.${name}`], value, inner, context)
      : value;
  }
  return answer;
}

const author = { name: "author", inner: [{ name: "name" }] };
const inner = [{ name: "title" }, author];
const query = [{ name: "book", args: { id: 7 }, inner }];
console.log(JSON.stringify(await run("Query", null, query, { db })));
```

Output:
```text
resolve Query.book
resolve Book.title
resolve Book.author
resolve Author.name
{"book":{"title":"Rivers","author":{"name":"Asha"}}}
```

`Book.author` runs only if the query asks for it. So put expensive work into the resolver of its own field, not into `Query.book`.

### The context

The context is created **for each request**. It holds the signed-in user, access to the database and helpers with a memory. Resolvers read from it instead of using global variables.

```javascript
const { url } = await startStandaloneServer(server, {
  context: async ({ req }) => ({
    user: await userFromToken(req.headers.authorization),
    db,
  }),
});
```

Never store data of one user in an object that several requests share. That is how one user sees the data of another.

### Thin resolvers

A resolver should translate, not decide. It takes the arguments, calls an ordinary function such as `loans.lend(bookId, user)`, and returns the result. The rules live in that function. So you can test them without GraphQL, and a job that runs at night uses the same rules.

### Schema first or code first

In the example the schema is text, and the code follows it. This is **schema first**. With **code first**, you define types in the programming language, and a library produces the SDL. Schema first gives a text that all teams can read and discuss. Code first avoids that text and code drift apart. In both cases, generate types for TypeScript or another typed language from the schema, so that a wrong resolver does not compile. Keep the SDL in version control, since it is the contract.

### Exercise

`Book` gets the field `isLong: Boolean!`, which is true above 400 pages. The stored book has `pages`, but not `isLong`. Which resolver do you write, and what is its parent if the query is `{ author(id: 2) { books { isLong } } }`?

### Solution

```javascript
const Book = {
  isLong: (book) => book.pages > 400,
};
```

The parent is each single book that `Author.books` returned. The way to the book does not matter. A resolver belongs to the type, so it works in every query that reaches a book.

### Key points

- A resolver produces the value of one field from parent, arguments, context and info.
- Without a resolver, the property with the same name is read from the parent.
- Create the context for each request, never once for the server.
- Keep business rules in ordinary functions, and let resolvers call them.

### Questions

Question: What does a server do when a field has no resolver?
Answer: It uses the default resolver, which reads the property with the same name from the parent object. So you write resolvers only for fields that need a calculation, another name or a lookup.

Question: What belongs in the context, and why must it be new for each request?
Answer: The signed-in user, database access and loaders that remember results. If it were shared, the user or the cached rows of one request could appear in the request of another person.

Question: Where do you put business rules in a GraphQL server?
Answer: In ordinary functions or services below the resolvers. The same object can be reached on many paths, and other entry points such as scheduled jobs need the same rules. Resolvers only translate between GraphQL and these functions.

Question: What are the trade-offs between schema first and code first?
Answer: Schema first gives a readable contract that clients can discuss before code exists, but text and code must be kept in step, usually with generated types. Code first has one source and good type checks, but the contract is a by-product, so you should still store and review the generated SDL.

## Interfaces, unions and scalars of your own
A search field returns books, authors and events in one list. Which type does the field have? A normal object type cannot say "one of these". GraphQL has two abstract types for this.

### Interfaces: types with common fields

```graphql
interface Item {
  id: ID!
  title: String!
}

type Book implements Item {
  id: ID!
  title: String!
  pages: Int
}

type Film implements Item {
  id: ID!
  title: String!
  minutes: Int!
}

type Query {
  items: [Item!]!
}
```

An **interface** lists fields that several types share. Each type names the interface after `implements` and must repeat all its fields. A client can ask for the common fields directly, and for the special ones with an **inline fragment**:

```graphql
query {
  items {
    __typename
    title
    ... on Book { pages }
    ... on Film { minutes }
  }
}
```

`... on Book` applies only if the item is a book. `__typename` is a field that every object has. It gives the name of the real type, so the client knows which kind it received.

### Unions: types with nothing in common

```graphql
union SearchResult = Book | Author | Event

type Query {
  search(text: String!): [SearchResult!]!
}
```

A **union** is a list of possible types without common fields. So a client can ask only for `__typename` outside of a fragment. Use an interface if the types share a meaning and clients want to treat them alike. Use a union if they only happen to appear in the same place.

Unions also suit results of a mutation: `union LendResult = Loan | BookNotAvailable | LimitReached`. Every outcome has its own fields, and the schema shows them all.

### How the server finds the real type

For an abstract type, the server must know what each object is. You tell it with a function:

```javascript
const resolvers = {
  SearchResult: {
    __resolveType(value) {
      if (value.pages !== undefined) return "Book";
      if (value.startsAt !== undefined) return "Event";
      return "Author";
    },
  },
};
```

Guessing from properties breaks easily. It is safer when each row carries its kind, for example a field `kind` that your database code sets.

### Custom scalars

The schema so far has used `String` for dates. Then `"tomorrow"` is a valid value. A **custom scalar** gives the value a name and a check:

```graphql
"A calendar day, written as 2026-05-31."
scalar Date

type Loan {
  dueOn: Date!
}
```

The name alone changes nothing. The server needs functions that convert values. A scalar works in two directions: it turns an internal value into JSON for the answer, and it reads and checks what a client sent.

```javascript
const dateScalar = {
  serialize(value) {
    return value.toISOString().slice(0, 10);
  },
  parse(text) {
    const value = new Date(`${text}T00:00:00Z`);
    const looksRight = /^\d{4}-\d{2}-\d{2}$/.test(text);
    const exists = looksRight && !Number.isNaN(value.getTime());
    if (!exists || dateScalar.serialize(value) !== text) {
      throw new TypeError(`Date needs a real day like 2026-05-31, got ${text}`);
    }
    return value;
  },
};

console.log(dateScalar.serialize(dateScalar.parse("2026-05-31")));
for (const text of ["2026-02-30", "tomorrow"]) {
  try {
    console.log(dateScalar.parse(text).getTime());
  } catch (error) {
    console.log(error.message);
  }
}
```

Output:
```text
2026-05-31
Date needs a real day like 2026-05-31, got 2026-02-30
Date needs a real day like 2026-05-31, got tomorrow
```

The comparison at the end of `parse` catches the 30th of February, which JavaScript would move into March. In a real server you pass such functions to the scalar class of your library, which also has one for values written directly in the query text. After that, no resolver has to check dates.

Common custom scalars are `Date`, `DateTime`, `URL`, `EmailAddress` and `BigInt`. For all of them, write the format in the description. Avoid a scalar `JSON` that accepts anything. It hides a part of your data from the schema, and clients lose checks and completion exactly there.

### What each choice means later

Adding a new type that implements `Item` is easy for the server, and old clients still show its title, since they ask for the common fields. Adding a member to a union gives old clients an object from which they can show nothing. So if you expect new kinds, an interface with a few useful common fields is kinder to old apps. Adding a field to an interface means that every type which implements it must get the field too.

### Exercise

Members get notices of three kinds. All have `id` and `createdAt`. A reminder also has a loan, a fine has an amount, and a message has a text. Interface or union? Write the schema, and a query for a list that shows the date of all and the text of messages.

### Solution

```graphql
interface Notice {
  id: ID!
  createdAt: DateTime!
}

type Reminder implements Notice { id: ID! createdAt: DateTime! loan: Loan! }
type Fine implements Notice { id: ID! createdAt: DateTime! amount: Int! }
type Message implements Notice { id: ID! createdAt: DateTime! text: String! }

query Notices {
  notices {
    __typename
    id
    createdAt
    ... on Message { text }
  }
}
```

An interface fits, because clients sort and show all notices by the same fields. The query and the schema would stand in different files.

### Key points

- An interface has common fields, and a union is only a list of types.
- Inline fragments select fields of a concrete type, and `__typename` tells which type came back.
- The server needs a function that finds the real type of an object.
- A custom scalar checks input and formats output in one place.

### Questions

Question: When do you use an interface, and when a union?
Answer: An interface when the types share fields and clients want to treat them alike, such as all items that have an id and a title. A union when the types only appear in the same place, such as the results of a search or the outcomes of a mutation.

Question: What is `__typename` good for?
Answer: Every object can return the name of its type through it. Clients use it to choose the right component for a union or interface, and client caches combine it with the id to build a unique key for each object.

Question: What happens when an old client meets a new type in a union?
Answer: The query stays valid, but none of its inline fragments matches. The client receives an object with only `__typename`, if it asked for it. So clients need a default case for unknown types.

Question: Why is a scalar called JSON that accepts anything a poor choice?
Answer: The schema can no longer describe that part. There is no check, no completion and no way to see which inner fields are used, so changes become risky. I use it only for data that the server really does not know.

## Errors, null values and partial answers
A page asks for a book, its reviews and the average rating. The rating comes from another service, which is down. Should the whole page fail? GraphQL can give a **partial answer**: the data that worked, plus a list of errors.

```json
{
  "data": {
    "book": { "title": "Rivers", "averageStars": null }
  },
  "errors": [
    {
      "message": "Rating service timed out",
      "path": ["book", "averageStars"],
      "extensions": { "code": "UPSTREAM_TIMEOUT" }
    }
  ]
}
```

`path` tells which field failed. `extensions` is a free place for your own information, and most servers put a stable `code` there. Clients decide by the code and never by the message.

### Two kinds of errors

- **Request errors** happen before execution: a syntax mistake, an unknown field, a wrong variable. Nothing runs, and the answer has no `data`.
- **Field errors** happen in a resolver. The other fields go on.

### Null moves upward

When a resolver throws, its field becomes null. But what if its type has an exclamation mark, so null is forbidden? Then the error moves to the parent object, which becomes null in its place. If the parent is non-null too, it goes on upward. In the worst case `data` itself is null. This is called **null bubbling** or null propagation. The program shows the rule:

```javascript
const FAILED = Symbol("failed");

function complete(field, value) {
  let result = value;
  if (value !== FAILED && field.fields) {
    result = {};
    for (const [name, inner] of Object.entries(field.fields)) {
      const done = complete(inner, value[name]);
      if (done === FAILED) {
        result = FAILED;
        break;
      }
      result[name] = done;
    }
  }
  return result === FAILED && field.nullable ? null : result;
}

const answer = { book: { title: "Rivers", averageStars: FAILED } };
const schema = (nullable) => ({
  fields: {
    book: { nullable: true, fields: { title: {}, averageStars: { nullable } } },
  },
});
console.log(JSON.stringify(complete(schema(true), answer)));
console.log(JSON.stringify(complete(schema(false), answer)));
```

Output:
```text
{"book":{"title":"Rivers","averageStars":null}}
{"book":null}
```

The second line is the result with `averageStars: Float!`. One small service took the title away as well.

So the exclamation mark is a decision about failure. Use it for values that come from the same row as the object, such as `id` and `title`. Leave fields nullable if they come from another service or a slow calculation. In a list `[Review!]!`, one bad review removes the whole list and perhaps its parent.

### HTTP status

Many servers answer with status 200 even if `errors` is filled, because the transport worked. So a client must always look at `errors`, and a monitor that counts only status codes sees nothing. The newer rules for GraphQL over HTTP define the media type `application/graphql-response+json`. With it, a request that could not run at all gets a 4xx or 5xx status, while a partial answer still has a 2xx status.

### Errors that users can fix

"This book is already lent" is not a failure of the server. It is a normal result, and the client needs details to show it. The `errors` list has no types in the schema, so clients cannot see what may happen there. Put expected results into the schema:

```graphql
type BookNotAvailable {
  message: String!
  nextFreeOn: Date
}

type Loan {
  id: ID!
  dueOn: Date!
}

union LendBookResult = Loan | BookNotAvailable

type Mutation {
  lendBook(bookId: ID!): LendBookResult!
}
```

A simple rule: what a user can cause and solve goes into the schema. What only a developer can solve, such as a lost database connection, goes into `errors`.

### Do not leak details

The message of an unexpected exception may contain SQL, file names or an internal address. Log it on the server with an id, and send only a general message to the client. Most servers have a function for this:

```javascript
const server = new ApolloServer({
  typeDefs,
  resolvers,
  formatError(formatted, error) {
    if (formatted.extensions?.code !== "INTERNAL_SERVER_ERROR") return formatted;
    const reference = log.unexpected(error);
    return { message: "Something went wrong", extensions: { reference } };
  },
});
```

`log.unexpected` stands for a function of yours that writes the full error and returns its id.

### Exercise

The schema has `book: Book`, `reviews: [Review!]!` in `Book`, and `member: Member!` in `Review`. A member was deleted, so `Review.member` fails for one of 20 reviews. What does the client receive? Change the schema so that the page survives.

### Solution

`member` may not be null, so that review becomes null. The list has `Review!`, so the whole list becomes null. `reviews` has an exclamation mark, so the book becomes null. The client receives `{"book": null}` and one error. With `member: Member`, only this one field is null, and the page can show "former member".

### Key points

- An answer can hold data and errors at the same time.
- An error in a non-null field moves up to the nearest nullable parent.
- Leave fields nullable if they depend on other systems.
- Expected results belong in the schema, and unexpected failures in `errors`.
- Status 200 does not mean that all went well.

### Questions

Question: What happens when a resolver fails for a non-null field?
Answer: Null is not allowed there, so the error moves to the parent, and it goes up until a nullable field is found. That whole part becomes null. The client also gets one entry in `errors` with the path of the original field.

Question: Your monitoring shows no failed requests, but users see broken pages. What do you suspect?
Answer: The server probably answers with status 200 and fills the `errors` list. The monitor must count GraphQL errors by operation name and code, not only HTTP status codes.

Question: How do you return "not enough places left" from a mutation?
Answer: As data: a union member or a payload field with its own fields, for example the number of places that are left. The user can react to it, and the schema shows clients that this can happen. The `errors` list is for unexpected failures.

Question: Is it good to mark every field as non-null, because clients like it?
Answer: No. It is a promise that must hold even when a service is down. A broken promise removes the parent object or the whole answer. Changing a field from non-null to nullable later also breaks clients.

## The N+1 problem and batching
A query asks for 50 loans and the title of each book. The resolver `Query.loans` runs one SQL query. Then `Loan.book` runs once for each loan and sends one more SQL query each time. In total there are 51 queries: 1 for the list and N for the items. This is the **N+1 problem**.

Each resolver looks fine alone, so it is easy to miss. It hides in tests with two rows and shows itself in production with a thousand.

### Batching

The answer is to wait a moment, collect all ids that are needed, and load them with one call. The usual tool is a **DataLoader**. A resolver asks it for one key:

```javascript
const resolvers = {
  Loan: {
    book: (loan, _args, context) => context.loaders.book.load(loan.bookId),
  },
};
```

`load` returns a promise. The loader does not go to the database at once. It waits until the current round of code has finished. All resolvers of the same level call `load` in that round, so all keys are known by then. The loader calls your **batch function** once with the list of keys.

A small version of the idea is short:

```javascript
class Loader {
  constructor(batch) {
    this.batch = batch;
    this.promises = new Map();
    this.waiting = [];
  }
  load(key) {
    if (this.promises.has(key)) return this.promises.get(key);
    const promise = new Promise((resolve) => this.waiting.push({ key, resolve }));
    this.promises.set(key, promise);
    if (this.waiting.length === 1) setImmediate(() => this.flush());
    return promise;
  }
  async flush() {
    const group = this.waiting;
    this.waiting = [];
    const values = await this.batch(group.map((item) => item.key));
    group.forEach((item, index) => item.resolve(values[index]));
  }
}

const titles = { 1: "Rivers", 2: "Stones" };
const loader = new Loader(async (ids) => {
  console.log("SELECT ... WHERE id IN", ids);
  return ids.map((id) => titles[id] ?? null);
});
const loans = [{ bookId: 1 }, { bookId: 2 }, { bookId: 1 }];
console.log(await Promise.all(loans.map((loan) => loader.load(loan.bookId))));
```

Output:
```text
SELECT ... WHERE id IN [ 1, 2 ]
[ 'Rivers', 'Stones', 'Rivers' ]
```

Three calls became one query with two ids. `promises` remembers each key, so book 1 is asked for only once. The real package `dataloader` does the same and also handles errors and a maximum batch size.

### The contract of the batch function

The batch function gets a list of keys and must return a list of the **same length in the same order**. A database gives you rows in any order and leaves out ids that do not exist. So always sort the rows into place:

```javascript
async function booksById(ids) {
  const rows = await db.query("SELECT * FROM book WHERE id = ANY($1)", [ids]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => byId.get(id) ?? null);
}
```

If you return `rows` directly, loans show the wrong books, and no error appears. This is the most common mistake with loaders.

For lists, such as the reviews of each book, the batch function groups the rows and returns one array for each key. A key without rows gets an empty array.

### A new loader for each request

A loader remembers what it has loaded. If it lived as long as the server, users would see old data, and one user could receive a row that only another may see. Create the loaders in the context function:

```javascript
const context = async ({ req }) => ({
  user: await userFromToken(req),
  loaders: { book: new DataLoader(booksById) },
});
```

After a mutation has changed a row, clear its key with `loaders.book.clear(id)`, so that the answer of the same request shows the new state.

### Other ways

- **Join early.** If nearly every query needs the author, load it together with the book. `info` tells a resolver which fields were asked, so it can decide. This makes resolvers more complex.
- **Libraries that compile a query to SQL** read the whole GraphQL query and build one statement.
- **Several levels.** Loaders turn one query for each row into one for each level. That is usually enough.

How do you notice the problem? Count database queries for each request in development, and write a test that fails if a certain operation needs more than, say, five.

### Exercise

A batch function for keys `["a", "b", "c"]` receives from the database the rows `[{id: "c"}, {id: "a"}]` and returns them unchanged. What does each caller get? Which result would be right?

### Solution

The caller of `a` gets row `c`, and the caller of `b` gets row `a`. The length does not fit either: the real package notices this and rejects all three calls. The right result is `[{id: "a"}, null, {id: "c"}]`. Build a map from the rows, and then walk through the keys.

### Key points

- One query for a list and one more for each item is the N+1 problem.
- A loader collects keys for one round of the program and loads them with one call.
- The batch function returns values in the same order and number as the keys.
- Create loaders for each request, because they remember data.

### Questions

Question: What is the N+1 problem in GraphQL?
Answer: A list resolver runs one database query, and then a resolver on each of the N items runs one more. It appears because each field is resolved on its own, without knowledge of its neighbors. Batching with a loader reduces it to one query for each level.

Question: Why must a DataLoader be created for each request?
Answer: It caches every key that it has loaded. A shared one would return old rows and could give one user data that was loaded with the rights of another. For caching between requests I use a separate cache with an expiry time.

Question: Users report that some loans show the wrong book, but no error is logged. Where do you look?
Answer: In the batch function. It probably returns the database rows as they came, not in the order of the keys, or it leaves out missing ids. The loader connects values to keys only by position.

Question: Is a loader the same as a cache such as Redis?
Answer: No. Its main work is batching, and its memory lives for one request only. A shared cache lives longer, needs a rule for expiry and must respect who may see the data. A batch function can read from such a cache.

## Pagination with cursors and connections
A field `reviews: [Review!]!` works while there are ten reviews. With a hundred thousand, one query brings the server down. Every list that can grow needs **pagination**: the client gets one part at a time.

### Offset and limit

The simple way is `books(limit: 10, offset: 20)`: skip 20 and give 10. It is easy, and users can jump to page 7. It has two weaknesses.

- The database must still read the rows that it skips, so late pages get slow.
- If a new row appears at the top while a user reads, everything moves by one. The next page shows an item again. If a row is deleted, one item is never shown.

### Cursors

A **cursor** is a mark for a place in the list. The client says "give me ten after this mark". The server translates the mark into a condition such as `WHERE (created_at, id) < (...)`, which an index answers quickly, on page 1 as on page 1000. New rows at the top do not disturb it. The price: there is no jump to page 7.

```javascript
const reviews = [9, 8, 7, 5, 4, 2].map((id) => ({ id, stars: (id % 5) + 1 }));
const encode = (id) => Buffer.from(`review:${id}`).toString("base64url");
const decode = (cursor) =>
  Number(Buffer.from(cursor, "base64url").toString().split(":")[1]);

function connection(rows, { first, after }) {
  const start = after ? decode(after) : Infinity;
  const found = rows.filter((row) => row.id < start).slice(0, first + 1);
  const page = found.slice(0, first);
  return {
    edges: page.map((node) => ({ cursor: encode(node.id), node })),
    pageInfo: {
      endCursor: page.length ? encode(page.at(-1).id) : null,
      hasNextPage: found.length > first,
    },
  };
}

let after = null;
do {
  const { edges, pageInfo } = connection(reviews, { first: 4, after });
  console.log(edges.map((edge) => edge.node.id), pageInfo.hasNextPage);
  after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
} while (after);
```

Output:
```text
[ 9, 8, 7, 5 ] true
[ 4, 2 ] false
```

Two details are worth copying. The function asks for **one row more** than needed. If it arrives, there is a next page, and no counting is necessary. And the cursor is encoded, so clients do not start to build their own. They should treat it as a text without meaning. Encoding is not a protection: anybody can read it, so put no secret in.

The list needs a fixed order with a unique last column. If you sort by date only, two reviews from the same second may change places, and one gets lost between pages. Sort by date and id.

### The connection shape

Many APIs use the same names for this, called the **connection** pattern:

```graphql
type Book {
  reviews(first: Int!, after: String): ReviewConnection!
}

type ReviewConnection {
  edges: [ReviewEdge!]!
  pageInfo: PageInfo!
  totalCount: Int!
}

type ReviewEdge {
  cursor: String!
  node: Review!
}

type PageInfo {
  endCursor: String
  hasNextPage: Boolean!
  startCursor: String
  hasPreviousPage: Boolean!
}
```

A **node** is the object itself. An **edge** is the link to it. Why the extra step? The link can have own data. In a list of members of a reading group, the date of joining belongs to the link and not to the member. And each edge has a cursor, so a client can continue from any item.

It looks heavy for small lists. A shorter form with `items` and `nextCursor` is fine for an internal API. But decide once for the whole schema, since client libraries understand the common shape and can join pages by themselves.

`totalCount` can be expensive, because the database must count all rows. Give it an own resolver, so that it costs only when it is asked for. For big lists an estimate, or "more than 1000", is often enough.

### Limits

Refuse `first` above a maximum, such as 100, with a clear error. Do not cut it silently, or clients think that they have everything. Without `first`, use a small default or make the argument required, as above.

### Exercise

A feed shows the newest posts first, with `limit` and `offset` and pages of 10. While a user reads page 1, three new posts appear. What does page 2 show? Why does a cursor help?

### Solution

With `offset: 10`, page 2 begins with the three posts that stood at the end of page 1, so the user sees them twice. A cursor says "after the post with this date and id". The three new posts stand before that mark, so the next page begins exactly where the last one ended.

### Key points

- Every list that can grow needs a page size with a maximum.
- Offsets are simple, but slow for late pages and unstable when rows change.
- Cursors mark a place, need a unique order, and are opaque to clients.
- Connections have edges, nodes and `pageInfo`.
- Ask for one row more to learn whether a next page exists.

### Questions

Question: Why do many GraphQL APIs prefer cursors to offsets?
Answer: The database can go directly to the place with an index, so late pages are as fast as the first. New or deleted rows do not cause repeated or missing items. The cost is that a user cannot jump to a page number.

Question: Why does a connection have edges and not simply a list of nodes?
Answer: An edge carries the cursor of the item and data that belongs to the link, such as the role of a member in a group. The object itself should not hold these, since it can appear in many lists.

Question: You page through items sorted by date, and some never appear. Why?
Answer: The order is probably not unique. Items with the same date can change places between two requests, or the condition skips all with an equal date. I add the id as the last sort column and use both in the cursor.

Question: How do you find out whether there is a next page without counting all rows?
Answer: I load one row more than the client asked for. If it exists, `hasNextPage` is true, and I remove it from the answer. Counting would cost much more on large tables.

## Caching in clients and over HTTP
With an HTTP API, a browser can keep the answer of `GET /books/7` and use it again. GraphQL usually sends `POST` to one address, so this does not work by itself. Caching happens in other places.

### The normalized cache in the client

Client libraries such as Apollo Client, urql or Relay can store **objects** and not only answers. They take each answer apart. Each object gets a key from its type and its id, for example `Book:7`. Where the object stood, only a reference stays. This is a **normalized cache**.

```javascript
const store = {};

function write(value) {
  if (Array.isArray(value)) return value.map(write);
  if (value === null || typeof value !== "object") return value;
  const flat = {};
  for (const [key, inner] of Object.entries(value)) flat[key] = write(inner);
  if (!flat.id) return flat;
  const key = `${flat.__typename}:${flat.id}`;
  store[key] = { ...store[key], ...flat };
  return { ref: key };
}

const author = { __typename: "Author", id: "2", name: "Asha" };
write({ __typename: "Book", id: "7", title: "Rivers", author });
write({ __typename: "Author", id: "2", name: "Asha Rao" });
console.log(Object.keys(store));
console.log(store["Book:7"].author, store["Author:2"].name);
```

Output:
```text
[ 'Author:2', 'Book:7' ]
{ ref: 'Author:2' } Asha Rao
```

The second answer changed the name of the author. Every page that shows a book by this author now shows the new name, since all of them point to the same entry. This has two conditions: queries must ask for `id`, and the type name must be known. Most libraries add `__typename` by themselves.

### Using it in a component

```jsx
const BOOK = gql`
  query BookPage($id: ID!) {
    book(id: $id) { id title averageStars }
  }
`;

function BookPage({ id }) {
  const { data, loading, error } = useQuery(BOOK, { variables: { id } });
  if (loading) return <p>Loading</p>;
  if (error) return <p role="alert">The book could not be loaded.</p>;
  return <h1>{data.book.title}</h1>;
}
```

The library decides whether to use the cache or the network. In Apollo Client you set this with a **fetch policy**:

| Policy | Behavior |
|---|---|
| `cache-first` | cache if complete, else network (default) |
| `cache-and-network` | show the cache at once and also ask the server |
| `network-only` | always ask, then store the answer |
| `no-cache` | always ask and store nothing |
| `cache-only` | never ask |

### After a mutation

If a mutation returns a changed object with its id, the cache updates it, and all pages follow. New and deleted objects are harder. The cache does not know that a new review belongs into the list of `Book:7`. You have two ways:

- **Fetch the list again.** Simple and right, and it costs one request.
- **Change the stored list in code** in the `update` function of the mutation. This is faster, but you must repeat the logic of the server, such as its sort order and filters.

For actions that nearly always succeed, a client can show the expected result before the answer arrives. This is an **optimistic update**. If the server refuses, the library takes it back.

### HTTP caches and persisted queries

If data is public, a cache near the user, a CDN, can help. For this the request must be a `GET`. The whole query text in the address would be long, so clients send a hash instead. This is a **persisted query**:

1. The client sends `GET /graphql?operationName=...&variables=...` with the SHA-256 hash of the query.
2. If the server knows the hash, it runs the query. The CDN can store the answer under this address.
3. If not, it says so. The client sends the full text once, and the server remembers it.

Send only queries as `GET`, never mutations. Otherwise a link on a strange page could change data. And never let a shared cache store an answer that depends on the signed-in user. Mark it with `Cache-Control: private` or `no-store`. One field that differs by user, such as `isMyFavorite`, makes the whole answer private.

### Caching in the server

Behind the resolvers you can cache like in any service: rows or results of slow calls, with an expiry time. The key must contain everything that changes the result, such as the language and the rights of the user.

### Exercise

After the mutation `renameAuthor`, the author page shows the new name but the page of the book still shows the old one. The mutation returns `{ name }`. What is missing?

### Solution

The mutation must return `{ id name }`. Without the id, the cache cannot connect the answer with `Author:2`. The author page looks right only because it uses the result directly. The query of the book page must ask for the id of the author too.

### Key points

- A normalized cache stores each object once under its type and id.
- Always ask for `id`, and let mutations return the changed object with it.
- Lists need a refetch or an update in code after adding or deleting.
- `GET` with a hash of the query makes HTTP caching possible for public data.
- Answers for one user must never go into a shared cache.

### Questions

Question: Why does plain HTTP caching not work well with GraphQL?
Answer: Most clients send `POST` requests to one address, and HTTP caches work with `GET` and the address. Persisted queries sent as `GET` solve this for public data. For other data, the cache lives in the client library and in the data layer of the server.

Question: What is a normalized cache?
Answer: It splits answers into objects and stores each one once, with a key made of type and id. Results hold references to these entries. If one answer brings a newer version of an object, every view that uses it updates.

Question: You add a comment with a mutation, and the list does not change. An edited comment does change. Why?
Answer: The edited comment has a known key, so its entry is updated. For a new one, the cache cannot know which stored lists contain it. I fetch the list again or add the reference to it in the update function.

Question: What is an optimistic update, and when is it a bad idea?
Answer: The client shows the expected result at once and corrects it if the server refuses. It suits small actions such as a like. It is a bad idea if failure is common or serious, such as a payment, since the user would see a success that did not happen.
