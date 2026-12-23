---
title: GraphQL
group: tools
summary: Ask for exactly the data you need, and run a server that stays fast and safe.
aliases: GraphQL API, Graph QL, Apollo GraphQL
---

# Basic

## A typed schema behind one endpoint
GraphQL is a query language for APIs. Instead of many URLs with fixed responses, a server usually has one endpoint and a schema. The schema lists every type, its fields and how they connect, so clients and tools know what they may ask for before they send anything. An exclamation mark means a value is never null. `Query` holds the starting points for reading and `Mutation` those for writing. GraphQL is not a database and says nothing about how data is stored. The fields can come from a database, another API or plain code. Do not copy your tables into the schema. Describe what clients need instead.

```graphql
type Book {
  id: ID!
  title: String!
  pages: Int
  author: Author!
}

type Author {
  id: ID!
  name: String!
  books: [Book!]!
}

type Query {
  book(id: ID!): Book
}
```

Question: What does the schema give a client that a plain list of URLs does not?
Answer: It describes every type, field and link between them, including which values may be null. Clients and tools can check a query and offer completion before anything is sent.

## Queries return the shape you ask for
In a query you name the fields you want, and the response has the same shape. A phone screen can ask for a title only, while a detail page asks for the author too, both from the same server. This avoids two problems of fixed responses: getting more data than you need, and making a second or third request for related data. You must choose fields down to simple values, so you cannot ask for `author` without saying which of its fields you want. Asking for less data does not always mean less work, because a small query can still trigger a slow lookup on the server.

```graphql
query {
  book(id: "7") {
    title
    author {
      name
    }
  }
}
```

Question: How does GraphQL avoid both too much data and too many requests?
Answer: The client lists exactly the fields it needs, so nothing extra is sent. It can also follow links to related data in the same query, so it does not need a separate request for each resource.

## Variables and mutations
A mutation changes data and then returns fields you choose, so the client can update its screen without another request. Pass values as variables, not by building the query text from strings. Variables are typed, so a wrong value is refused early. They also prevent a user's text from changing the query, and they let the same query text be reused and recognized. Give each operation a name, since names appear in logs and tools. If a request holds several top level mutations, the server runs them one after the other, while the top level fields of a query may run at the same time.

```graphql
mutation AddReview($bookId: ID!, $stars: Int!) {
  addReview(bookId: $bookId, stars: $stars) {
    id
    stars
    book {
      averageStars
    }
  }
}
```

Question: Why should user input go into variables instead of being joined into the query text?
Answer: Variables are checked against their declared types, and their content can never change the structure of the query. The query text also stays the same for every call, which helps tools, logs and caches.

# Intermediate

## Resolvers fill in each field
A resolver is a function that gives the value of one field. The server walks through the query, calls the resolver for each field, and passes the result down as the parent of the fields below. If you do not write a resolver, most servers read the property with the same name from the parent object. A shared context object carries things such as the signed in user and database access, and it should be new for each request. Keep resolvers thin and put business rules in ordinary functions. If the permission check sits only in the resolver for `book`, then a path such as `author { books }` can go around it, so check access where the data is loaded.

```javascript
const db = { books: { 7: { title: "Rivers", authorId: 2 } }, authors: { 2: { name: "Asha" } } };

const resolvers = {
  Query: { book: (_parent, args, ctx) => ctx.db.books[args.id] },
  Book: { author: (book, _args, ctx) => ctx.db.authors[book.authorId] },
};

const ctx = { db };
const book = resolvers.Query.book(null, { id: 7 }, ctx);
console.log(book.title, "by", resolvers.Book.author(book, {}, ctx).name);
```

Output:
```text
Rivers by Asha
```

Question: Why is a permission check inside a single top level resolver not enough?
Answer: The same object can be reached by other paths through the graph, for example from an author to the books. The check belongs in the shared code that loads the data, so every path goes through it.

## Null values and partial errors
A GraphQL response can hold data and errors at the same time. If the resolver of a nullable field fails, that field becomes `null`, an entry is added to `errors`, and the rest of the answer is still useful. If the field is marked non-null, the server cannot return null there, so the error moves up and the nearest nullable parent becomes null instead. One failure in a small non-null field can therefore empty the whole response. Mark a field non-null only when you can always supply it, and leave data from other services nullable. Many servers send HTTP 200 even when `errors` is present, so a client must read `errors` and not only the status.

```json
{
  "data": {
    "book": { "title": "Rivers", "averageStars": null }
  },
  "errors": [
    { "message": "Rating service timed out", "path": ["book", "averageStars"] }
  ]
}
```

Question: What happens when a resolver fails for a field that the schema marks as non-null?
Answer: Null is not allowed there, so the error passes up to the parent until it reaches a field that may be null, and that whole part becomes null. A small failure can remove much more data than the field itself.

## The N+1 problem and batching
Say a query asks for 50 posts and the author of each. The posts need one database query, and then the author resolver runs 50 times and sends 50 more. This is the N+1 problem, and it is easy to miss because each resolver looks fine alone. The usual answer is a batching loader, often called a DataLoader. Resolvers ask it for an id, it collects the ids that arrive close together, loads them in one query and gives each caller its result. It also remembers loaded items, so create a new loader for each request. A loader shared between users can show one person data that another was allowed to see.

```javascript
let queries = 0;
const names = { 1: "Asha", 2: "Ben" };
function findUsers(ids) {
  queries += 1;
  return ids.map((id) => names[id]);
}

const posts = [{ authorId: 1 }, { authorId: 2 }, { authorId: 1 }];
for (const post of posts) findUsers([post.authorId]);
console.log("one by one:", queries);

queries = 0;
const ids = [...new Set(posts.map((post) => post.authorId))];
findUsers(ids);
console.log("batched:", queries);
```

Output:
```text
one by one: 3
batched: 1
```

Question: Why should a batching loader be created for each request instead of once for the whole server?
Answer: It remembers what it loaded. If it lived longer or was shared, users could get old data or data that another user was allowed to see but they are not.

# Advanced

## Protecting the server from costly queries
Clients choose the query, so a short text can ask for an enormous amount of work: authors, their books, the authors of those, each with a list of a thousand. Counting requests is not enough, because one request can cost more than a thousand others. Use several limits together. Force a maximum on every list argument. Limit the depth. Give fields a cost, multiply it by list sizes, and refuse a query above a budget before you run it. Add a time limit, and limit repeated aliases and batched operations, which can hide many calls in one request.

If only your own apps use the API, allow only known operations. Queries are registered when the app is built, and the server refuses anything else. Hiding the schema by turning off introspection makes exploring harder, but it is not access control.

```javascript
function cost(node) {
  const children = (node.fields ?? []).reduce((sum, field) => sum + cost(field), 0);
  return (node.first ?? 1) * (1 + children);
}

const query = {
  name: "authors", first: 100,
  fields: [{ name: "books", first: 100, fields: [{ name: "title" }] }],
};
const budget = 5000;
console.log(cost(query), cost(query) <= budget ? "run" : "refuse");
```

Output:
```text
20100 refuse
```

Question: Why does a limit on requests per minute not protect a GraphQL server well enough?
Answer: The cost depends on the query, and a single deep query with large lists can need more work than thousands of small ones. You need limits on depth, list size and estimated cost, checked before the query runs.

## Caching without a URL for each resource
HTTP caches work on `GET` requests and URLs. GraphQL often sends every query as a `POST` to one URL, so browsers and proxies do not cache it by default. There are three common answers. First, client libraries keep a normalized cache: each object is stored once under its type and id, so a mutation that returns the changed object updates every screen that shows it. This works only if queries ask for the `id`. Second, a persisted query is sent as a `GET` with a short hash and the variables, which a shared cache can store. Third, the server caches at the data level, inside loaders or in front of the database.

New or deleted items are the hard part. The client cannot know which stored lists a new object belongs in, so you must update those lists or fetch them again. And never let a shared cache store an answer that depends on who is signed in.

Question: After a mutation creates a new comment, an edited comment updates on screen by itself but the new one does not appear in the list. Why?
Answer: The edited comment has a type and id that the client cache already knows, so it is updated everywhere. The cache cannot tell which stored lists should contain a new object, so the list must be updated by code or fetched again.

## Changing a schema that is in use
GraphQL APIs usually grow without version numbers. Adding a type, a field or an optional argument is safe, because old queries do not ask for it. Removing or renaming a field, or adding a required argument, breaks queries that exist. Changing an output field from non-null to nullable also breaks clients that do not expect null. Mark an old field with `@deprecated` and a reason, add the new one beside it, and measure use. Since each query names its fields, the server can tell which clients still read the old one, so you remove it on evidence.

In a large company several teams may own parts of one graph, joined by a gateway. This is called federation. It gives clients a single graph, but adds a component that must stay up, extra network steps and a need for shared rules, so start with one server until ownership is a real problem.

```graphql
type Product {
  id: ID!
  price: Int @deprecated(reason: "Use priceInfo, which has a currency.")
  priceInfo: Money!
}

type Money {
  amount: String!
  currency: String!
}
```

Question: How can a GraphQL team know when it is safe to remove a deprecated field?
Answer: Every query lists the fields it reads, so the server can record which clients still use the old one. When use has stopped, or the remaining clients have been moved, the field can go.
