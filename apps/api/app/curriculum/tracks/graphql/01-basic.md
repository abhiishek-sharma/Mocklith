---
title: The basics
level: basic
---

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

### Key points

- It describes every type, field and link between them, including which values may be null.

### Questions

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

### Key points

- The client lists exactly the fields it needs, so nothing extra is sent.

### Questions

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

### Key points

- Variables are checked against their declared types, and their content can never change the structure of the query.

### Questions

Question: Why should user input go into variables instead of being joined into the query text?
Answer: Variables are checked against their declared types, and their content can never change the structure of the query. The query text also stays the same for every call, which helps tools, logs and caches.
