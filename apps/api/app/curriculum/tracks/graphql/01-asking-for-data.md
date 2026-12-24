---
title: Asking for data
level: basic
---

## What GraphQL is and which problem it solves
You build a page for a book in a library app. It shows the title, the name of the author, and the three newest reviews with the name of each reviewer. With a typical HTTP API, each kind of thing has its own address. You call `/books/7`, then `/authors/2`, then `/books/7/reviews`, then one address for each reviewer. This causes two problems.

- **Under-fetching**: one answer does not hold enough, so you need more requests. On a slow phone network each round costs time.
- **Over-fetching**: an answer holds fields that this page does not need, such as the full biography of the author.

The server team can build a special address for each page, but then every change of a page needs a change of the server.

### The idea

**GraphQL** is a query language for APIs and a set of rules for running these queries. The server publishes a **schema**, a typed description of all data that it offers. The client sends a **query** that lists the fields it wants. The server answers with exactly these fields, in the same shape.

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

The answer is JSON:

```json
{
  "data": {
    "book": {
      "title": "Rivers",
      "author": { "name": "Asha" }
    }
  }
}
```

Compare the two texts. The query is the answer without the values. That is why GraphQL is easy to read, even on the first day.

### What travels over the network

Most GraphQL services have a single HTTP address, usually `/graphql`. The client sends a `POST` with a JSON body. You can do this with any HTTP tool:

```bash
curl -s https://library.example.com/graphql \
  -H "Content-Type: application/json" \
  -d '{"query": "{ book(id: \"7\") { title } }"}'
```

The body can have three fields: `query` with the text, `variables` with values, and `operationName`. The answer has `data`, `errors` or both. You learn each of them in the next lessons.

You rarely write `curl` by hand. During development most servers offer an editor in the browser, for example **GraphiQL**. It reads the schema, completes field names while you type, and shows the documentation of each type.

### The core of it in a few lines

The following program is not a real GraphQL server, but it shows the main step. It walks through the list of wanted fields and copies only these from the data.

```javascript
const book = {
  id: "7",
  title: "Rivers",
  pages: 310,
  author: { id: "2", name: "Asha", biography: "A very long text" },
};

function select(value, wanted) {
  const answer = {};
  for (const [field, inner] of Object.entries(wanted)) {
    answer[field] = inner === true ? value[field] : select(value[field], inner);
  }
  return answer;
}

const query = { title: true, author: { name: true } };
console.log(JSON.stringify(select(book, query)));
```

Output:
```text
{"title":"Rivers","author":{"name":"Asha"}}
```

In a real server, each field is not read from a finished object. A function produces it. You will write such functions in the next chapter.

### What GraphQL is not

- It is **not a database** and does not replace SQL. It says nothing about where data is stored. A field can come from a table, a file or another service.
- It is **not tied to one language**. There are servers and clients for all common languages.
- It is **not automatically faster**. A small query can cause a lot of work on the server.

### GraphQL or REST

| Question | REST style API | GraphQL |
|---|---|---|
| Addresses | one for each resource | usually one for all |
| Who chooses the fields | the server | the client |
| HTTP caching | works well with `GET` and URLs | needs extra work |
| Description of types | optional, for example OpenAPI | always there, the schema |
| Errors | HTTP status codes | mostly an `errors` list in the body |
| File upload | simple | awkward, often done outside |

GraphQL pays off when several clients, such as a web page and two phone apps, need different views of connected data. For a small API with one client, for file transfer, or for a public API that relies on simple HTTP caches, plain HTTP addresses are often the better choice. Both can live side by side in one company.

### Exercise

A page shows the title of a book, its number of pages, and for each review the stars and the name of the member who wrote it. Write the query. The fields are called `book`, `title`, `pages`, `reviews`, `stars`, `member` and `name`. The book has the id 12.

### Solution

```graphql
query {
  book(id: "12") {
    title
    pages
    reviews {
      stars
      member {
        name
      }
    }
  }
}
```

One request brings data from three kinds of things. The query does not show that `reviews` is a list. You see that in the schema.

### Key points

- The client lists the fields, and the answer has the same shape.
- A schema describes all types, so tools can check a query before it is sent.
- Under-fetching means too many requests, and over-fetching means too much data.
- GraphQL usually uses one HTTP address and a `POST` with JSON.
- It is an API layer, not a database.

### Questions

Question: What are over-fetching and under-fetching?
Answer: Over-fetching means that an answer contains fields the client does not need. Under-fetching means that one answer is not enough, so the client must send more requests. GraphQL reduces both, because the client names its fields and can follow links between objects in one query.

Question: Is GraphQL a replacement for a database query language such as SQL?
Answer: No. It is a language between a client and an API. The server decides how each field is loaded, and that can be SQL, a document database, another service or a file.

Question: When would you not choose GraphQL?
Answer: When there is one simple client with fixed needs, when the work is mostly file transfer, or when a public API should be cached by normal HTTP caches. In these cases the schema, the resolvers and the extra protection add work without much benefit.

Question: Does asking for fewer fields always make the server faster?
Answer: No. It makes the answer smaller. The cost depends on what the server does for each field, so a tiny query can still start a slow calculation or many database calls.

## Schemas, types and the exclamation mark
Everything a client may ask for stands in the schema. It is written in a small language, the **schema definition language**, or SDL. If you can read it, you can use any GraphQL API.

```graphql
"A book that the library owns."
type Book {
  id: ID!
  title: String!
  pages: Int
  status: BookStatus!
  author: Author!
  reviews: [Review!]!
}

type Author {
  id: ID!
  name: String!
  books: [Book!]!
}

type Review {
  stars: Int!
  text: String
}

enum BookStatus {
  AVAILABLE
  LENT
  LOST
}

type Query {
  book(id: ID!): Book
  books(status: BookStatus): [Book!]!
}
```

### Object types and fields

`type Book` defines an **object type**. Inside stand its fields, each with a name and a type. The text in quotes above it is a **description**. Editors show it, so write one wherever the name does not say enough. A line that starts with `#` is a comment, which clients never see.

The type of a field can be another object type. `author: Author!` connects the two, and `books` leads back. So the data forms a **graph** of connected objects. The name GraphQL comes from this.

### Scalars and enums

A **scalar** is a single value without inner fields. Five of them are built in.

| Scalar | Meaning |
|---|---|
| `Int` | whole number, signed, 32 bits |
| `Float` | decimal number with double precision |
| `String` | text in Unicode |
| `Boolean` | `true` or `false` |
| `ID` | a unique key, always sent as text |

`Int` stops at 2147483647. For larger numbers, such as the size of a big file in bytes, use a string or a scalar of your own. An `ID` may look like a number, but clients should not calculate with it.

An **enum** is a type with a fixed set of names. With `BookStatus`, a typing mistake such as `AVAILABEL` is refused before any of your code runs.

### Null and lists

A field may be null unless you write an exclamation mark. `String!` is **non-null**: the server promises that a value is always there. With lists there are two places for the mark.

| Type | May the list be null? | May an item be null? |
|---|---|---|
| `[Book]` | yes | yes |
| `[Book!]` | yes | no |
| `[Book]!` | no | yes |
| `[Book!]!` | no | no |

An empty list is allowed in all four cases. `[Book!]!` is the common choice, since a client then needs no null checks. "No books" is an empty list, not null.

Be careful with the mark on fields that come from other systems. If the value is missing one day, the server cannot answer with null and must give up a larger part of the answer. A later lesson explains this in detail.

### The entry points

Three types have a special role. `Query` holds the starting points for reading, `Mutation` those for changes, and `Subscription` those for live updates. A schema needs `Query`. A query always begins at one of its fields. You cannot start at `Review` if no field of `Query` leads there.

Fields can take **arguments**. `book(id: ID!)` needs an id, because its type has the mark. `books(status: BookStatus)` works with or without one. An argument can have a default, as in `books(limit: Int = 20)`.

### Designing for clients

It is tempting to copy the database tables into the schema. Then clients see columns such as `author_fk`, and each change of a table breaks them. Describe what clients need instead.

- Use `author: Author!`, not `authorId: ID!`, so that clients can go on to the author.
- Give names in the language of the business, in `camelCase` for fields and `PascalCase` for types.
- Put values that belong together into a type, for example `Money` with an amount and a currency.
- Add only what somebody needs. Adding a field later is easy, and removing one is hard.

### Exercise

Extend the schema. A member has an id, a name, an optional phone number and a list of loans. A loan has an id, the book, the day on which it is due (as text), and the information whether it was returned. Clients can ask for one member by id.

### Solution

```graphql
type Member {
  id: ID!
  name: String!
  phone: String
  loans: [Loan!]!
}

type Loan {
  id: ID!
  book: Book!
  dueOn: String!
  returned: Boolean!
}

extend type Query {
  member(id: ID!): Member
}
```

`phone` has no mark because it is optional. `member` has none either, since no member may exist with that id. `extend type` adds fields to a type that is defined in another place, which helps to split a schema into files.

### Key points

- Object types have fields, and scalars and enums are the end points.
- A field may be null unless its type ends with `!`.
- `[Book!]!` means that neither the list nor an item is null, but the list may be empty.
- `Query`, `Mutation` and `Subscription` are the only entry points.
- Model what clients need, not the tables.

### Questions

Question: What is the difference between `[Book]!` and `[Book!]`?
Answer: With `[Book]!` the list itself is never null, but it may contain null items. With `[Book!]` the list may be null, but if it exists, none of its items is null. Neither form says that the list has items.

Question: Why use an enum instead of a String for a status?
Answer: The allowed values are visible in the schema, editors complete them, and the server refuses unknown values before any code of mine runs. With a String, each client must guess the values and I must check them myself.

Question: Why should a schema not be a copy of the database tables?
Answer: The schema is a contract with clients that lives for years, while tables change for technical reasons. A copy exposes details such as key columns and makes each change of storage a breaking change. I describe the objects and connections that clients think in.

Question: What does the type ID mean, and is it a number?
Answer: It is a scalar for unique keys. It is always sent as text, even if the server accepts a whole number as input. It tells readers that the value identifies something and is not meant for people or for calculations.

## Queries with arguments, aliases and fragments
You know the shape of a query. Now you learn the other pieces that appear in real ones: arguments, names for results, and shared groups of fields.

### Selections end at simple values

The part in braces is called a **selection set**. Every field with an object type needs one, and a scalar or enum must not have one. So this query is refused:

```graphql
query {
  book(id: "7") {
    title
    author
  }
}
```

The server cannot know which fields of the author you want, and there is no "all fields" sign as in SQL. That is on purpose. If a field is added to the schema later, your old query still returns the same data. In addition, the server sees exactly which fields are in use.

### Arguments at every level

Any field can have arguments, not only the first ones:

```graphql
query {
  book(id: "7") {
    title
    reviews(minStars: 4, first: 3) {
      stars
      text
    }
  }
}
```

Arguments have names, so their order does not matter. Text stands in double quotes, numbers and booleans stand alone, and enum values have no quotes: `books(status: LENT)`.

### Aliases

The name of a field becomes the key in the answer. What if you need two books at once? The key `book` can exist only once, so the server refuses the same field with different arguments. An **alias** gives a result another name:

```graphql
query {
  first: book(id: "7") { title }
  second: book(id: "9") { title }
}
```

The answer has the keys `first` and `second`. Aliases also help when the names of a server do not fit your program, as in `heading: title`.

### Fragments

When the same fields appear several times, write them once as a **fragment**:

```graphql
query Compare {
  first: book(id: "7") { ...BookLine }
  second: book(id: "9") { ...BookLine }
}

fragment BookLine on Book {
  id
  title
  author {
    name
  }
}
```

`on Book` says for which type the fragment is written. `...BookLine` inserts its fields. A fragment may use other fragments, but not itself, since that would never end.

In user interfaces, fragments have a second use. Each component of a page describes its own needs in a fragment, and the page joins them in one query. If a component needs one more field, only its own fragment changes. This is called **colocation**.

### The operation name

The text after the word `query`, here `Compare`, is the **operation name**. It is optional for a single query. Always write it in an application, because servers use it in logs and measurements. "Query Compare became slow" is a useful message, and "an unnamed query became slow" is not.

A document can hold several operations. Then each needs a name, and the request must say in `operationName` which one to run. The short form `{ book(id: "7") { title } }` without the word `query` works only for a single query without variables.

### How equal fields are merged

If a field appears twice with the same arguments, the server merges the two selections and runs the field once:

```javascript
function merge(selections) {
  const result = {};
  for (const selection of selections) {
    for (const [field, inner] of Object.entries(selection)) {
      const known = result[field];
      result[field] = known && inner !== true ? merge([known, inner]) : inner;
    }
  }
  return result;
}

const header = { id: true, author: { name: true } };
const details = { id: true, author: { country: true } };
console.log(JSON.stringify(merge([header, details])));
```

Output:
```text
{"id":true,"author":{"name":true,"country":true}}
```

This is why fragments can overlap without harm. Each component may ask for `id`, and it is still loaded once.

### Paging and filters are arguments

GraphQL has no built-in words for filtering, sorting or paging. If you see `first`, `filter` or `orderBy`, the designer of that API chose these names. Look them up in the schema and do not guess from another API.

### Exercise

Write one named query for a start page. It shows up to five books that are available and up to five that are lent. For each book it needs the id, the title and the name of the author. The field is `books(status: BookStatus, first: Int)`.

### Solution

```graphql
query StartPage {
  available: books(status: AVAILABLE, first: 5) { ...BookCard }
  lent: books(status: LENT, first: 5) { ...BookCard }
}

fragment BookCard on Book {
  id
  title
  author { name }
}
```

Without the aliases, both results would need the key `books`. The fragment keeps both lists equal when the card changes.

### Key points

- Choose fields down to scalars and enums. There is no sign for "all fields".
- Aliases rename results and allow the same field with different arguments.
- Fragments share groups of fields and let components describe their own needs.
- Name every operation, because logs and tools use the name.

### Questions

Question: Why does GraphQL have no way to select all fields?
Answer: A query should return the same data tomorrow as today, even if fields are added. The list also lets the server measure which fields are used and prevents clients from loading data that nobody needs.

Question: You need the same field twice with different arguments in one query. What do you do?
Answer: I give each one an alias, for example `cheap: books(max: 10)` and `expensive: books(min: 50)`. Without aliases both results would have the same key in the answer, so the server refuses the query.

Question: What is a fragment, and why is it useful in a component based interface?
Answer: It is a named group of fields for one type that queries can include. Each component can keep a fragment with its own needs, and the page builds one query from them. A change in a component then touches one place.

Question: Two fragments in one query both ask for `author { name }`. Is the author loaded twice?
Answer: No. Fields with the same name and arguments at the same place are merged before they run. Two aliases for the same field are different, since each alias is run on its own.

## Variables, directives and mutations
A real application does not ask for book 7 every time. The id comes from the address of the page or from what a user typed. You could build the query text by joining strings, but this is dangerous. A user could type text that changes the query. GraphQL has **variables** for this.

### Variables

```graphql
query BookPage($id: ID!, $first: Int = 3) {
  book(id: $id) {
    title
    reviews(first: $first) {
      stars
    }
  }
}
```

The operation declares its variables with a dollar sign and a type. `ID!` means that the caller must send it. `$first` has a default. The values travel beside the text:

```json
{
  "query": "query BookPage($id: ID!, $first: Int = 3) { ... }",
  "operationName": "BookPage",
  "variables": { "id": "7" }
}
```

The server checks the values against the types before it runs anything. Their content can never become part of the query. There is a third gain: the text is the same for every book, so servers and tools can recognize it.

A variable can stand only where a value stands. You cannot use one for the name of a field.

### Directives: include and skip

A **directive** begins with `@` and changes how a part is handled. Two are for queries in every server:

```graphql
query BookPage($id: ID!, $withReviews: Boolean!) {
  book(id: $id) {
    title
    reviews @include(if: $withReviews) { stars }
    pages @skip(if: $withReviews)
  }
}
```

If the condition is false, `reviews` is not loaded, and its key is missing in the answer. So one text serves two views.

### Mutations change data

By agreement, a query only reads. Changes go through fields of `Mutation`. In the schema:

```graphql
input AddReviewInput {
  bookId: ID!
  stars: Int!
  text: String
}

type AddReviewPayload {
  review: Review
  problems: [String!]!
}

type Mutation {
  addReview(input: AddReviewInput!): AddReviewPayload!
}
```

An `input` type is an object that clients send. It is separate from `type`, since a sent object cannot have arguments, and it may lead only to scalars, enums and other inputs. Input fields can have defaults. A client calls it like this:

```graphql
mutation AddReview($input: AddReviewInput!) {
  addReview(input: $input) {
    review {
      stars
      book { averageStars }
    }
    problems
  }
}
```

A mutation returns data too, and you select the fields as in a query. Ask for everything that has changed. Here the average of the book is new, so the page can show it without another request.

### Good habits for mutations

- Name them after the action: `lendBook`, `returnBook`, `addReview`. This is clearer than one general `updateBook` with ten optional fields.
- Take one argument `input`. You can add optional fields to it later without a long list of arguments.
- Return an own **payload** type, not only the changed object. You can then add information, for example a list of problems that the user can fix.
- Return the object with its `id`, so that client caches can update it.

### Order of execution

Most servers run the fields of a query at the same time where they can. The top level fields of a mutation are different. The standard says that they run one after the other, in the order in which they are written.

```graphql
mutation Return {
  a: returnBook(loanId: "1") { ok }
  b: returnBook(loanId: "2") { ok }
}
```

`b` starts when `a` is done. But this is **not a transaction**. If `b` fails, `a` stays done. If two changes must succeed or fail together, offer one mutation that does both inside a database transaction.

### Null and missing variables

An optional variable that you do not send is different from one that you send as null. If the variable is missing, the default is used, or the argument counts as not given. An explicit null means "no value" and does not use the default.

### Exercise

A client sends the text `query Find($status: BookStatus!) { books(status: $status) { title } }` and the variables `{"status": "BORROWED"}`. The enum has `AVAILABLE`, `LENT` and `LOST`. What happens, and does any code that loads books run?

### Solution

The server compares the variables with their types before it runs the query. `BORROWED` is not a value of `BookStatus`, so the whole request fails with an error that names the variable. No code that loads books runs, and the answer has no `data`. In JSON the value is written as text, `"LENT"`, although the same value has no quotes inside a query text.

### Key points

- Variables are typed, checked first, and can never change the query itself.
- `@include` and `@skip` turn parts of a query on or off.
- Clients send `input` types, and `type` is for answers.
- Top level mutation fields run in order, but they are not a transaction.
- Let a mutation return everything that the page must update.

### Questions

Question: Why should values go into variables and not into the query text?
Answer: The server checks variables against their types, and their content cannot change the structure of the query, so injection is not possible at this level. The text also stays equal for all calls, which helps caching, logging and lists of allowed queries.

Question: What is the difference between a query and a mutation in how they run?
Answer: Fields of a query may run in parallel, because they should have no side effects. The top level fields of a mutation run one after the other. The nested fields in the answer of a mutation behave as in a query.

Question: Two mutations stand in one request, and the second fails. Is the first undone?
Answer: No. The order is fixed, but there is no transaction around them. If both must succeed together, I write one mutation that does the whole step in a database transaction.

Question: Why does GraphQL have separate input types?
Answer: Output types can have fields with arguments, interfaces and circular links that make no sense in data a client sends. Input types are plain data with optional defaults. The separation also lets the two change independently, for example a computed field that nobody may send.
