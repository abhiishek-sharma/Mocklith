---
title: Project: a reading list app
level: advanced
---

## Plan the app and build its server side
You now build a small but complete app with SvelteKit: a reading list. A user can add a book, mark it as read, remove it and filter the list. The data lives in a database. The app works without JavaScript and gets faster with it.

### Decide what lives where

Before you write code, sort each piece of data by its owner.

| Data | Place | Reason |
|---|---|---|
| the books | database | must survive a restart, belongs to a user |
| the filter "all, open, read" | URL, `?show=open` | can be shared, works with the back button |
| the text in the "add" field | the form itself | nobody else needs it |
| the signed-in user | session cookie and `locals` | one per request |

Nothing in this table asks for a shared client store. This is common in SvelteKit apps, because load functions and the URL do most of that work.

```text
src/
  hooks.server.js                 finds the user of a request
  lib/
    books.js                      rules, no database, no Svelte
    server/db.js                  opens the database
    server/books.js               the queries
  routes/
    +layout.svelte                frame
    books/+page.server.js         load and actions
    books/+page.svelte            the page
    books/BookRow.svelte          one row
```

### The rules first

Rules that need no database go into a plain module. You can run and test them in a moment.

```javascript
export function readBookForm(form) {
  const title = String(form.get("title") ?? "").trim();
  const pages = Number(form.get("pages"));
  const errors = {};
  if (title.length < 2) errors.title = "Enter at least 2 characters.";
  if (title.length > 200) errors.title = "This title is too long.";
  if (!Number.isInteger(pages) || pages < 1) {
    errors.pages = "Enter the number of pages.";
  }
  return { values: { title, pages }, errors };
}

export function readFilter(url) {
  const show = url.searchParams.get("show");
  return ["open", "read"].includes(show) ? show : "all";
}

const form = new FormData();
form.set("title", " Tea ");
form.set("pages", "abc");
const first = readBookForm(form);
console.log(JSON.stringify(first.values));
console.log(JSON.stringify(first.errors));
form.set("pages", "180");
console.log(Object.keys(readBookForm(form).errors).length);
console.log(readFilter(new URL("https://example.com/books?show=read")));
console.log(readFilter(new URL("https://example.com/books?show=xyz")));
```

Output:
```text
{"title":"Tea","pages":null}
{"pages":"Enter the number of pages."}
0
read
all
```

`Number("abc")` gives `NaN`, which JSON writes as `null`. The filter accepts only known words. Anything else means "all", so a broken link still shows a page. In the project, the last lines move into a test file.

### The database

This example uses SQLite through the package `better-sqlite3`, because it needs no separate server.

```javascript
// src/lib/server/db.js
import Database from 'better-sqlite3';
import { env } from '$env/dynamic/private';

export const db = new Database(env.DATABASE_FILE ?? 'data.db');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    pages INTEGER NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS books_user ON books (user_id);
`);
```

```javascript
// src/lib/server/books.js
import { db } from './db.js';

const filters = {
  all: '',
  open: 'AND is_read = 0',
  read: 'AND is_read = 1',
};

export function listBooks(userId, show) {
  const sql = `SELECT id, title, pages, is_read AS isRead FROM books
               WHERE user_id = ? ${filters[show]} ORDER BY id DESC`;
  return db.prepare(sql).all(userId);
}

export function addBook(userId, { title, pages }) {
  db.prepare('INSERT INTO books (user_id, title, pages) VALUES (?, ?, ?)')
    .run(userId, title, pages);
}

export function toggleBook(userId, id) {
  const sql = `UPDATE books SET is_read = 1 - is_read
               WHERE id = ? AND user_id = ?`;
  return db.prepare(sql).run(id, userId).changes === 1;
}

export function removeBook(userId, id) {
  return db.prepare('DELETE FROM books WHERE id = ? AND user_id = ?')
    .run(id, userId).changes === 1;
}
```

Three decisions deserve a look.

- Values from the user are always passed as parameters with `?`. They are never joined into the SQL text, which prevents **SQL injection**. The filter is joined, but it comes from a fixed list of our own strings.
- Each function takes `userId` first, and each query contains it. So it is hard to forget the owner.
- The file is in `lib/server`. If a component imports it by mistake, the build fails instead of sending database code to the browser.

SQLite holds the data in one local file. It fits one server with a disk. On a serverless host, use a database that runs elsewhere. Only these two files would change.

### Load and actions

```javascript
// src/routes/books/+page.server.js
import { error, fail } from '@sveltejs/kit';
import { readBookForm, readFilter } from '$lib/books.js';
import * as books from '$lib/server/books.js';

export function load({ locals, url }) {
  if (!locals.user) error(401, 'Please sign in.');
  const show = readFilter(url);
  return { show, books: books.listBooks(locals.user.id, show) };
}

async function change(event, work) {
  if (!event.locals.user) error(401, 'Please sign in.');
  const id = Number((await event.request.formData()).get('id'));
  if (!work(event.locals.user.id, id)) return fail(404, { gone: true });
}

export const actions = {
  add: async ({ request, locals }) => {
    if (!locals.user) error(401, 'Please sign in.');
    const { values, errors } = readBookForm(await request.formData());
    if (Object.keys(errors).length > 0) return fail(400, { values, errors });
    books.addBook(locals.user.id, values);
  },
  toggle: (event) => change(event, books.toggleBook),
  remove: (event) => change(event, books.removeBook),
};
```

Load reads the filter from `url`, so SvelteKit runs it again when the filter changes. After a successful action it runs again too, and the list is fresh.

### Who is the user?

The code relies on `locals.user`. The `handle` hook from the lesson on hooks sets it from the session cookie. To begin, you can write a fixed user there, for example `event.locals.user = { id: 1 }`, and add the real sign-in later. No other file has to change, because all of them ask only `locals`. Do not forget to remove the fixed user. A test that opens `/books` without a cookie and expects the status 401 will remind you.

### Changing the tables later

`CREATE TABLE IF NOT EXISTS` works for the first version only. When you add a column later, existing databases do not get it. Give the database a version number and a list of steps. At the start, run every step that is newer than the stored number, inside a transaction. This is called **migration**. SQLite has a place for the number, `PRAGMA user_version`. Never edit a step that has already run for users. Add a new one.

### Exercise

Add a yearly goal: the page should show how many pages the user has read in total. Decide where to calculate it, and say why.

### Solution

```javascript
export function countReadPages(userId) {
  const sql = `SELECT COALESCE(SUM(pages), 0) AS total
               FROM books WHERE user_id = ? AND is_read = 1`;
  return db.prepare(sql).get(userId).total;
}
```

Return `readPages: books.countReadPages(locals.user.id)` from load. The page cannot calculate it from `data.books`, because with the filter "open" that list holds no read books. `COALESCE` turns the empty sum, which is NULL, into 0.

### Key points

- Decide the owner of each piece of data first: database, URL, form or session.
- Keep rules in plain modules, queries in `lib/server` and only the wiring in the route files.
- Every query contains the user id, and every value is a parameter.

### Questions

Question: Why does the filter belong in the URL and not in component state?
Answer: Then a reload keeps it, the back button works and the view can be shared. The load function can also read it and ask the database only for the matching rows, and it works without JavaScript.

Question: Why does every query take the user id, even though the page already requires a login?
Answer: The id of the book comes from the browser and can be changed. A login proves who the user is, but not that the book belongs to them. With the user id in the WHERE clause, a foreign id simply matches no row.

Question: What would you change to move this app from SQLite to a database server?
Answer: Only the two files in lib/server that open the database and hold the queries. Most drivers for database servers are asynchronous, so the functions would return promises, and load and the actions would await them.

## Build the pages, test and ship
The server side is ready. Now the page shows the data and sends the forms.

### The page

```svelte
<!-- src/routes/books/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  import BookRow from './BookRow.svelte';
  let { data, form } = $props();
  const filters = [
    { id: 'all', label: 'All' },
    { id: 'open', label: 'Open' },
    { id: 'read', label: 'Read' },
  ];
</script>

<svelte:head><title>My books</title></svelte:head>
<h1>My books</h1>

<nav aria-label="Filter">
  {#each filters as { id, label } (id)}
    <a href="?show={id}" aria-current={data.show === id ? 'true' : undefined}>
      {label}
    </a>
  {/each}
</nav>

<form method="POST" action="?/add" use:enhance>
  <label>Title <input name="title" value={form?.values?.title ?? ''} /></label>
  {#if form?.errors?.title}<p role="alert">{form.errors.title}</p>{/if}
  <label>Pages <input name="pages" type="number" min="1" /></label>
  {#if form?.errors?.pages}<p role="alert">{form.errors.pages}</p>{/if}
  <button>Add book</button>
</form>

<ul>
  {#each data.books as book (book.id)}
    <BookRow {book} />
  {:else}
    <li>No books here yet.</li>
  {/each}
</ul>
```

The filter is a set of plain links. There is no click handler and no state, but the page still updates without a full reload, because SvelteKit handles links.

> `action="?/add"` replaces the query of the address. Without JavaScript, the filter is lost after adding a book. If that matters, add the filter to the action: `action="?/add&show={data.show}"`.

### One row, with a quick answer

When the user marks a book as read, the change takes as long as the request. On a slow connection it feels broken. An **optimistic update** shows the expected result at once and corrects it if the server refuses.

```svelte
<!-- src/routes/books/BookRow.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { book } = $props();
  let isRead = $derived(Boolean(book.isRead));
  let busy = $state(false);

  function toggle() {
    const before = isRead;
    isRead = !before;
    busy = true;
    return async ({ result, update }) => {
      if (result.type !== 'success') isRead = before;
      await update();
      busy = false;
    };
  }
</script>

<li class={{ done: isRead }}>
  <span>{book.title}, {book.pages} pages</span>
  <form method="POST" action="?/toggle" use:enhance={toggle}>
    <input type="hidden" name="id" value={book.id} />
    <button disabled={busy}>{isRead ? 'Mark as open' : 'Mark as read'}</button>
  </form>
  <form method="POST" action="?/remove" use:enhance>
    <input type="hidden" name="id" value={book.id} />
    <button aria-label="Remove {book.title}">Remove</button>
  </form>
</li>
```

Read `toggle` step by step.

1. `enhance` calls the function when the form is sent. The code changes `isRead` at once. A derived value may be given another value for a while. As soon as its source, the prop `book`, changes, it follows the formula again.
2. The function returns a second function, which runs with the answer. If the action failed, the old value comes back.
3. `update()` does what `enhance` would do by default. It runs the load functions again, so the real data arrives.

`busy` prevents a double click from sending the change twice.

### Small things that make it feel finished

- **Focus.** After a book was added, `enhance` empties the form. Put the focus back into the title field, so the user can type the next book without the mouse.
- **Removing.** A removed book is gone. Either ask before it happens or, better, offer "Undo" for some seconds. For that, mark the row as deleted in the database and clean up later.
- **An error page.** Create `src/routes/+error.svelte` with a friendly text, `page.status` and a link back. Without it, users see a bare default page.
- **Waiting.** If an answer takes longer than about half a second, show that something is happening. A disabled button with the text "Saving" is enough.
- **Announcing.** A person with a screen reader does not see that the list has grown. Add a line with `role="status"` that says "Garden plans was added".

### Tests

Test the rules with Vitest, and the main path with Playwright against the built app.

```javascript
// src/lib/books.test.js
import { expect, test } from 'vitest';
import { readBookForm } from './books.js';

test('a book needs a title and a number of pages', () => {
  const form = new FormData();
  form.set('title', 'x');
  const { errors } = readBookForm(form);
  expect(Object.keys(errors)).toEqual(['title', 'pages']);
});
```

```javascript
// e2e/books.test.js
import { expect, test } from '@playwright/test';

test('add a book and mark it as read', async ({ page }) => {
  await page.goto('/books');
  await page.getByLabel('Title').fill('Garden plans');
  await page.getByLabel('Pages').fill('120');
  await page.getByRole('button', { name: 'Add book' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Garden plans' });
  await row.getByRole('button', { name: 'Mark as read' }).click();
  await page.getByRole('link', { name: 'Read', exact: true }).click();
  await expect(row).toBeVisible();
});
```

The test needs a signed-in user and an empty database. Give the test server its own `DATABASE_FILE` and create a session in a setup step.

Also write one test for the most dangerous failure: user B sends the id of a book of user A to the action, and nothing changes.

### Shipping it

```dockerfile
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
USER node
EXPOSE 3000
CMD ["node", "build"]
```

This needs `adapter-node`. When the container starts, set `ORIGIN` to the public address and `DATABASE_FILE` to a file on a volume that survives a new container. The user `node` must be allowed to write to that volume. Back up the file regularly, and try once to restore it.

### Exercise

The list becomes long. Add pages of 20 books, with a link to the next page that keeps the filter. Describe the changes in load, in the query and in the page.

### Solution

Load reads `const page = Math.max(1, Number(url.searchParams.get('page')) || 1)`. The query gets `LIMIT 21 OFFSET ?` with `(page - 1) * 20`. Asking for one row more than needed tells you if there is a next page. Load returns the first 20 rows and `hasMore: rows.length > 20`. The page shows:

```svelte
{#if data.hasMore}
  <a href="?show={data.show}&page={data.page + 1}">Next page</a>
{/if}
```

Because the page number is in the URL, the back button works, and load runs again by itself.

### Key points

- Links with a query string make a filter without any client state.
- With `enhance` you can show the expected result at once and go back if the action fails.
- Test rules as functions, one main path in a browser, and the access to foreign data.
- In production, the app needs its public address, its secrets and a place for data that survives a restart.

### Questions

Question: What is an optimistic update and what must it handle?
Answer: The interface shows the expected result before the server has answered. It must handle a refusal by restoring the old value and telling the user, and it must take over the real data afterwards. It fits small changes that almost always succeed.

Question: How does the list get fresh data after an action?
Answer: After a successful action, enhance runs the load functions of the page again, and the new result arrives in the data prop. Without JavaScript, the browser loads the whole page after the post, which has the same effect.

Question: Why ask the database for 21 rows when a page shows 20?
Answer: If 21 rows come back, there is another page, so you can show the link without a second query that counts all rows. You simply do not display the extra row.
