---
title: In depth
level: advanced
---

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

### Key points

- The cost depends on the query, and a single deep query with large lists can need more work than thousands of small ones.

### Questions

Question: Why does a limit on requests per minute not protect a GraphQL server well enough?
Answer: The cost depends on the query, and a single deep query with large lists can need more work than thousands of small ones. You need limits on depth, list size and estimated cost, checked before the query runs.

## Caching without a URL for each resource
HTTP caches work on `GET` requests and URLs. GraphQL often sends every query as a `POST` to one URL, so browsers and proxies do not cache it by default. There are three common answers. First, client libraries keep a normalized cache: each object is stored once under its type and id, so a mutation that returns the changed object updates every screen that shows it. This works only if queries ask for the `id`. Second, a persisted query is sent as a `GET` with a short hash and the variables, which a shared cache can store. Third, the server caches at the data level, inside loaders or in front of the database.

New or deleted items are the hard part. The client cannot know which stored lists a new object belongs in, so you must update those lists or fetch them again. And never let a shared cache store an answer that depends on who is signed in.

### Key points

- The edited comment has a type and id that the client cache already knows, so it is updated everywhere.

### Questions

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

### Key points

- Every query lists the fields it reads, so the server can record which clients still use the old one.

### Questions

Question: How can a GraphQL team know when it is safe to remove a deprecated field?
Answer: Every query lists the fields it reads, so the server can record which clients still use the old one. When use has stopped, or the remaining clients have been moved, the field can go.
