---
title: Project and interview preparation
level: advanced
---

## Project: a tested lending service
You build a service in which members lend books. It uses what you have learned: a schema with a union for results, thin resolvers, a rule layer that knows the user, loaders for each request, and tests at two levels.

### Step 1: the contract

Write the schema first, and discuss it with those who will use it.

```graphql
type Book { id: ID! title: String! isAvailable: Boolean! }
type Loan { id: ID! book: Book! dueOn: String! }

type NotAvailable { message: String! }
type LimitReached { message: String! limit: Int! }
union LendResult = Loan | NotAvailable | LimitReached

type Query {
  books(first: Int! = 20): [Book!]!
  myLoans: [Loan!]!
}
type Mutation {
  lendBook(bookId: ID!): LendResult!
}
```

`myLoans` needs no member id. The server takes the user from the context, so nobody can ask for the loans of others.

### Step 2: the rules, without GraphQL

```javascript
// library.js
export function createLibrary({ today, limit = 2 }) {
  const books = new Map([["7", "Rivers"], ["8", "Stones"], ["9", "Trees"]]);
  const loans = [];
  const isAvailable = (bookId) => !loans.some((loan) => loan.bookId === bookId);
  return {
    books: (first) =>
      [...books].slice(0, first).map(([id, title]) => ({ id, title })),
    isAvailable,
    loansOf: (user) => loans.filter((loan) => loan.memberId === user.id),
    titlesOf: (ids) => ids.map((id) => ({ id, title: books.get(id) })),
    lend(user, bookId) {
      if (!books.has(bookId) || !isAvailable(bookId)) {
        return { kind: "NotAvailable", message: "This book is not free" };
      }
      if (loans.filter((loan) => loan.memberId === user.id).length >= limit) {
        return { kind: "LimitReached", message: "Return a book first", limit };
      }
      const due = new Date(today().getTime() + 14 * 86_400_000);
      const id = String(loans.length + 1);
      const dueOn = due.toISOString().slice(0, 10);
      loans.push({ id, memberId: user.id, bookId, dueOn });
      return { kind: "Loan", ...loans.at(-1) };
    },
  };
}
```

`today` comes from outside, so a test can fix the date. Every result has a `kind`, which later names the GraphQL type. With a real database, the check and the insert must be in one transaction, with a unique rule for open loans of a book. Otherwise two people can lend the same book in the same moment.

### Step 3: thin resolvers

```javascript
// resolvers.js
import { GraphQLError } from "graphql";

function signedIn({ user }) {
  if (user) return user;
  throw new GraphQLError("Please sign in", {
    extensions: { code: "UNAUTHENTICATED" },
  });
}

export const resolvers = {
  Query: {
    books: (_parent, { first }, { library }) => {
      if (first < 1 || first > 100) throw new GraphQLError("first: 1 to 100");
      return library.books(first);
    },
    myLoans: (_parent, _args, context) =>
      context.library.loansOf(signedIn(context)),
  },
  Mutation: {
    lendBook: (_parent, { bookId }, context) =>
      context.library.lend(signedIn(context), bookId),
  },
  LendResult: { __resolveType: (result) => result.kind },
  Loan: { book: (loan, _args, { loaders }) => loaders.book.load(loan.bookId) },
  Book: { isAvailable: (book, _args, { library }) => library.isAvailable(book.id) },
};
```

### Step 4: test the rules

Most tests need no GraphQL. The program repeats the core of the rules, so that you can run it alone:

```javascript
function lend(loans, memberId, bookId, limit) {
  if (loans.some((loan) => loan.bookId === bookId)) return "NotAvailable";
  if (loans.filter((loan) => loan.memberId === memberId).length >= limit) {
    return "LimitReached";
  }
  loans.push({ memberId, bookId });
  return "Loan";
}

const loans = [];
const steps = [["mina", "7"], ["omar", "7"], ["mina", "8"], ["mina", "9"]];
for (const [member, book] of steps) {
  console.log(member, book, lend(loans, member, book, 2));
}
```

Output:
```text
mina 7 Loan
omar 7 NotAvailable
mina 8 Loan
mina 9 LimitReached
```

### Step 5: test through the schema

A few tests run real operations, but without a network. `executeOperation` takes the query and a context of your choice. Import `ApolloServer` and your own three files as well:

```javascript
import assert from "node:assert/strict";
import { test } from "node:test";
import DataLoader from "dataloader";

test("a member lends a free book", async () => {
  const library = createLibrary({ today: () => new Date("2026-05-01T10:00:00Z") });
  const server = new ApolloServer({ typeDefs, resolvers });
  const query = `mutation ($id: ID!) {
    lendBook(bookId: $id) { __typename ... on Loan { dueOn book { title } } }
  }`;
  const loaders = {
    book: new DataLoader(async (ids) => library.titlesOf(ids)),
  };
  const response = await server.executeOperation(
    { query, variables: { id: "7" } },
    { contextValue: { library, loaders, user: { id: "mina" } } },
  );
  const { data, errors } = response.body.singleResult;
  assert.equal(errors, undefined);
  assert.equal(data.lendBook.__typename, "Loan");
  assert.equal(data.lendBook.dueOn, "2026-05-15");
  assert.equal(data.lendBook.book.title, "Rivers");
});
```

This finds mistakes that the first level cannot see: a wrong type name, a field missing in the schema, a resolver with a typing error. Add one test without a user that expects the code `UNAUTHENTICATED`, and one that counts database calls for `myLoans`.

### Step 6: before release

- Set the limits: depth, cost, body size, time.
- Hide unexpected error messages and log them with the operation name.
- Compare the schema with the last release in the build.
- Validate the queries of all clients against the new schema.
- Measure duration and errors for each operation.
- On shutdown, stop accepting requests and finish the running ones.

### Why it is cut this way

Three layers, each with one duty. The **library** knows the rules and nothing about GraphQL. The **resolvers** know GraphQL and make no decisions. The **context** knows who is asking. If the shop later needs a nightly job that returns lost books, the job uses the library directly. If the team moves to another GraphQL server, only the resolvers change.

The union `LendResult` is a decision too. A client that forgets one of the cases can be found, because the schema lists them. With a general error text, nobody would know which failures exist. The price is a little more text in each query, since a client needs a fragment for each case.

Notice what is not in the schema: no `memberId`, no table names, no field that somebody might need one day. Each of these would be hard to remove later.

### Exercise

Add `returnBook(loanId: ID!): ReturnResult!`. Which results are possible, and which rule must not be forgotten?

### Solution

```graphql
type BookReturned { book: Book! }
type LoanNotFound { message: String! }
union ReturnResult = BookReturned | LoanNotFound
```

The loan must belong to the signed-in member, or the user must be a librarian. For a loan of somebody else, answer `LoanNotFound`, so that nobody can find out which ids exist. Return the book, since its field `isAvailable` has changed and clients should update it.

### Key points

- Begin with the schema, and write the rules as plain functions.
- Take the user from the context and never from an argument.
- Test rules without GraphQL, and add a few tests through the schema.
- Check limits, error messages and breaking changes before a release.

### Questions

Question: How do you test a GraphQL server?
Answer: Business rules get fast unit tests without GraphQL. Then some tests run operations against the schema in the same process, with a context that I choose, and check data, error codes and rights. A few end to end tests use HTTP, and the build checks the schema for breaking changes.

Question: Why does `myLoans` have no argument for the member?
Answer: The user is known from the sign-in. An argument would allow a client to send another id, and one forgotten check would show the loans of other people.

Question: Two members lend the last copy of a book at the same time. How do you prevent two loans?
Answer: The check and the insert must be one step in the database, for example with a unique index on open loans of a copy. The second insert fails, and the service turns this into the result NotAvailable. A check in the resolver alone has a gap.

## Interview preparation: GraphQL
Interviewers want to see three things: that you can read and write a schema, that you know the typical problems of a server, and that you can say when GraphQL is the wrong choice.

### Short answers you should have ready

| Topic | The core of the answer |
|---|---|
| GraphQL in one sentence | a typed query language for APIs in which clients choose the fields |
| resolver | function that produces the value of one field |
| N+1 | one query for the list and one for each item, solved by batching |
| fragment | named group of fields for one type |
| non-null | a promise, and a failure moves up to the next nullable parent |
| input type | object that a client sends |
| union and interface | without and with common fields |
| connection | edges, nodes, cursors and page information |
| persisted query | hash instead of the text |
| federation | one graph from several services |

### Tricky cases

**Status 200 with an error.** GraphQL answers can contain data and errors together. A client that checks only the HTTP status misses failures.

**Siblings do not see each other.** The resolver of `price` cannot use the result of the sibling `currency`. Both get the parent. Calculate common values in the parent or in a loader.

**Mutations in a nested field.** `mutation { member(id: 1) { rename(name: "A") { id } } }` looks elegant. But only top level fields run in order, so nested changes may run at the same time.

**An explicit null.** In an input, "field not sent" and "field is null" differ. For an update, the first usually means "leave it", and the second "delete the value". Look whether the key exists, not only whether the value is empty.

```javascript
function changes(input) {
  const result = [];
  for (const field of ["name", "phone"]) {
    if (!(field in input)) result.push(`${field}: keep`);
    else if (input[field] === null) result.push(`${field}: delete`);
    else result.push(`${field}: set`);
  }
  return result.join(", ");
}

console.log(changes({ name: "Mina" }));
console.log(changes({ phone: null }));
```

Output:
```text
name: set, phone: keep
name: keep, phone: delete
```

**File uploads.** GraphQL sends JSON, which has no good form for files. The usual answer: a mutation returns a signed address, the client uploads the file there by HTTP, and a second mutation confirms it.

### How to answer a design question

If you are asked to design an API for, say, a course platform, go in this order:

1. Ask who the clients are and which pages they show.
2. Name the types and their links, then the entry points.
3. Decide on null, paging and errors, and say why.
4. Describe two or three mutations with input and results.
5. Come to problems without being asked: N+1, permissions, cost limits, change over time.

Speak about trade-offs. "It depends on the clients" is a good start if you then say on what.

### Reading a schema aloud

A common warm-up is a short schema and the question "What can go wrong here?" Walk through it in a fixed order. Look for lists without a page size, for exclamation marks on fields from other services, for mutations that take ids of other users, for `String` where an enum or a scalar would fit, and for names that repeat database columns. Say for each finding who suffers: the client, the server or the next developer. This shows more experience than a list of definitions.

### Exercise

Scenario: a team moved from REST to GraphQL. The start page needs 4 seconds, and the database shows 800 queries for each view. The page lists 200 events, each with a place, an organizer, and the number of free seats. Describe your analysis and the repair.

### Solution

800 is 200 times 4, so this is an N+1 pattern. The list needs one query, and several fields of each event start their own: place, organizer, seats, and perhaps a permission check. I would first confirm this with a trace of one request. Then I add loaders for place and organizer, and one grouped query that counts the seats for all events of the page. If each event also asks for permissions, I load the rights of the user once. After that I question the number 200: a page of 20 events with a cursor is enough. The result is about five queries. At the end I add a test that counts the queries of this operation, so that the problem does not return.

### Exercise

Scenario: your phone app is used in many old versions. The product team wants to remove the field `Event.price` because prices now depend on the date. What do you do?

### Solution

I would not remove or change it at once. I add `Event.offers` with date, amount and currency, and mark `price` as deprecated with a reason. `price` continues to return a sensible value, for example the lowest one. The server counts the use of the field by app version, which the client sends in a header. New versions use `offers`. When the use of old versions is small enough for the product team, we ask those users to update and remove the field. The build check for breaking changes makes sure that nobody removes it by accident before.

### Exercise

Scenario: after a security test you get the message that a normal account could read the e-mail addresses of all users. The report shows the query `{ event(id: 1) { comments { author { email } } } }`. What is the cause, and how do you prevent such holes in general?

### Solution

The access check probably stands at `Query.user`, and this query reaches users through comments. First I make the field `email` return a value only for the user and for administrators, in the code that belongs to the type `User`. Then I search for other sensitive fields and give them rules too. In general, rules stand in the service layer that loads objects, new fields on `User` need a review, and a test runs through a list of sensitive fields with a normal account on different paths.

### Key points

- Explain N+1, null propagation and authorization with an example, not only as a definition.
- Say openly when a plain HTTP API is the better choice.
- In a design task, start with clients and pages, and end with limits and change.
- "Not sent" and "null" are different in an input.

### Questions

Question: What are the main disadvantages of GraphQL?
Answer: HTTP caching does not work without extra steps, costs are hard to predict because clients write the queries, and permissions must hold on every path. Errors need special monitoring, and files do not fit well. For simple APIs this effort is often not worth it.

Question: Can GraphQL and REST be used together?
Answer: Yes, and this is common. A GraphQL layer can call existing HTTP services in its resolvers. File transfer, webhooks and public simple resources often stay plain HTTP addresses.

Question: In what order do resolvers run?
Answer: Parents run before their children. Fields on the same level may run at the same time, so they must not depend on each other. Only the top level fields of a mutation are guaranteed to run one after the other.

Question: How would you handle a file upload in a GraphQL API?
Answer: A mutation creates the upload and returns a signed address with a short life. The client sends the file there by normal HTTP, and then confirms it with a second mutation. The GraphQL server never holds the large body.

Question: A client wants to know whether a field was left out or set to null in an update. Is there a difference?
Answer: Yes. A missing key means that the client said nothing about it, so the value stays. An explicit null says that the value should be removed. The resolver must check whether the key exists in the input object.
