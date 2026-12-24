---
title: Going further
level: intermediate
---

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

### Key points

- The same object can be reached by other paths through the graph, for example from an author to the books.

### Questions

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

### Key points

- Null is not allowed there, so the error passes up to the parent until it reaches a field that may be null, and that whole part becomes null.

### Questions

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

### Key points

- It remembers what it loaded.

### Questions

Question: Why should a batching loader be created for each request instead of once for the whole server?
Answer: It remembers what it loaded. If it lived longer or was shared, users could get old data or data that another user was allowed to see but they are not.
