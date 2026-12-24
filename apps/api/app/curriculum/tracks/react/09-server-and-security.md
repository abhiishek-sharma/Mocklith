---
title: React on the server and security
level: advanced
---

## Server rendering and hydration
In a plain React app, the server sends an almost empty HTML page. The browser downloads the JavaScript, runs it, loads the data and only then shows something. On a slow phone this can take many seconds, and a search engine or a link preview that does not run scripts sees nothing. **Server rendering** creates the HTML before the browser gets it.

### Where the HTML is made

| Name | When the HTML is made | Fits |
|---|---|---|
| client rendering (CSR) | in the browser | tools behind a login |
| server rendering (SSR) | on the server, per request | personal or fast-changing pages |
| static generation (SSG) | once, at build time | docs, blogs, product pages |
| streaming | on the server, sent in pieces | pages with slow parts |

These can be mixed in one app. In practice you use a framework for them, such as Next.js or React Router in its framework mode. It is still good to know what it does for you.

### The two halves

On the server, a function from `react-dom/server` turns components into HTML:

```jsx
import { renderToPipeableStream } from "react-dom/server";

app.get("/", (request, response) => {
  const { pipe } = renderToPipeableStream(<App url={request.url} />, {
    bootstrapModules: ["/client.js"],
    onShellReady() {
      response.setHeader("Content-Type", "text/html");
      pipe(response);
    },
    onError(error) {
      console.error(error);
    },
  });
});
```

`App` returns the whole document, from `<html>` on. The user sees text at once, but no button works yet, because HTML has no event handlers. The browser then loads the same components as JavaScript and connects them to the existing HTML:

```jsx
import { hydrateRoot } from "react-dom/client";

hydrateRoot(document, <App url={window.location.pathname} />);
```

This step is **hydration**. React calls the components, walks through the elements that already exist, and attaches handlers and state. It does not create the elements again. The time between seeing a page and being able to use it depends on how much JavaScript must be hydrated.

On the server only one pass runs. State has its first value, and **effects do not run**, since there is no page to synchronize.

### Hydration mismatches

Hydration works only if the first render in the browser gives **exactly the same output** as the server. If not, React reports a mismatch, throws away the HTML up to the nearest Suspense boundary and renders that part again in the browser. It is slow, and the page may flicker. Typical causes:

- `new Date()`, `Math.random()` or a counter while rendering
- formatting of dates and numbers in another time zone or language
- `typeof window !== "undefined"` in the JSX, which gives two different results
- reading `localStorage` for the first state
- invalid HTML, such as a `div` inside a `p`, which the browser repairs
- a browser extension that changes the page

The cure is to render the same thing on both sides first and to add what only the browser knows afterwards.

```jsx
import { useEffect, useState } from "react";

function Welcome() {
  const [name, setName] = useState(null);
  useEffect(() => {
    setName(localStorage.getItem("nickname"));
  }, []);
  return <p>{name ? `Welcome back, ${name}` : "Welcome"}</p>;
}
```

The server and the first browser render both show "Welcome". Then the effect runs, only in the browser, and the name appears.

For ids use `useId`. For a single text that must differ, such as a clock, the attribute `suppressHydrationWarning` accepts the difference on that one element.

### Streaming

With the older `renderToString`, the server waits until everything is ready, and one slow query delays the whole page. A streaming server sends the outer part immediately, called the **shell**, with the fallbacks of the Suspense boundaries. When a slow part is ready, it follows in the same response, together with a tiny script that puts it into place.

Suspense also splits hydration. React hydrates the parts one after the other, and if the user clicks on a part that is still waiting, React does that one first. This is **selective hydration**.

### What it costs

Server rendering needs a running server, code that works in both worlds, and more care. The components are also still sent to the browser. Server Components, the topic of the next lesson, change this last point. For an internal tool behind a login, client rendering is often good enough.

### Exercise

This component causes a hydration mismatch. Say why, and repair it: `function Greeting() { const hour = new Date().getHours(); return <h1>{hour < 12 ? "Good morning" : "Hello"}</h1>; }`

### Solution

```jsx
import { useEffect, useState } from "react";

function Greeting() {
  const [text, setText] = useState("Hello");
  useEffect(() => {
    if (new Date().getHours() < 12) setText("Good morning");
  }, []);
  return <h1>{text}</h1>;
}
```

The server has its own time zone and renders at another moment than the browser, so the two texts can differ. Now both sides start with "Hello", and the browser corrects the text after hydration.

### Key points

- Server rendering sends finished HTML, and hydration makes it interactive.
- The first browser render must match the HTML from the server.
- Effects do not run on the server. Put browser-only values there.
- Streaming sends the shell first and slow parts later, along Suspense boundaries.

### Questions

Question: What is hydration?
Answer: The browser runs the same components on HTML that the server has made. React reuses the existing elements and attaches event handlers and state to them. Before hydration the page is visible but not interactive.

Question: What causes a hydration error, and how do you repair it?
Answer: The first render in the browser differs from the server's HTML, for example because of dates, random values, localStorage or a check for window. Render the same start value on both sides and set the browser-only value in an effect. For ids, use useId.

Question: What are the differences between CSR, SSR and SSG?
Answer: With CSR the browser builds the page from JavaScript. With SSR the server builds the HTML for each request, which suits personal data. With SSG the HTML is made once at build time and served from a cache, which is fastest but only fits content that is the same for all.

Question: What does streaming with Suspense improve?
Answer: The server does not wait for the slowest data. It sends the page with fallbacks at once and adds the slow parts to the same response when they are ready. The parts are also hydrated separately, and the one the user clicks on gets priority.

## Server Components and the client boundary
With server rendering, a component runs on the server **and** its code goes to the browser. For a part that only shows data, this is a waste. A page with formatted text may load a large library for Markdown, only to produce HTML that the server has already sent. **Server Components** run only on the server, or at build time. Their code never reaches the browser.

You need a framework that supports them, such as Next.js with its App Router.

```jsx
import { db } from "./db.js";
import { AddToCart } from "./AddToCart.jsx"; // a Client Component

export async function ProductPage({ id }) {
  const product = await db.findProduct(id);
  return (
    <article>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      <AddToCart productId={product.id} price={product.price} />
    </article>
  );
}
```

A Server Component can be `async` and read the database directly. There is no effect, no loading flag and no API in between. It runs once per request and has no life in the browser. So it cannot use state, effects, event handlers or browser objects.

### The directive "use client"

Interactive parts are **Client Components**. You mark them at the top of the file:

```jsx
"use client";

import { useState } from "react";

export function AddToCart({ productId, price }) {
  const [count, setCount] = useState(1);
  return (
    <div>
      <button onClick={() => setCount(count + 1)}>{count}</button>
      <button onClick={() => putInCart(productId, count)}>
        Add for {price * count}
      </button>
    </div>
  );
}
```

`"use client"` does not mark one component. It marks a **border in the import graph**. This file and everything it imports belongs to the browser. You need it only at the entrance, not in every file behind it.

The name misleads many people. Client Components are also rendered on the server to produce the first HTML. They are the same React components as before.

| Question | Server Component | Client Component |
|---|---|---|
| Code is sent to the browser | no | yes |
| `async`, database, secrets | yes | no |
| `useState`, `useEffect`, `onClick` | no | yes |
| Renders again in the browser | no | yes |

A file without a directive is a **shared** one. It becomes whatever the importing side is.

### What may cross the border

Props from a Server Component to a Client Component travel over the network. They must be **serializable**: strings, numbers, booleans, plain objects, arrays, dates, `Map`, `Set`, promises and JSX. Not allowed are ordinary functions and instances of your classes. `onClick={() => ...}` from a Server Component gives an error. The one kind of function that may cross is a server function, which the next lesson explains.

Everything that you pass is **visible to the user**. If you write `<UserCard user={user} />` with the full database row, the password hash is in the page source. Pass only the fields that are needed.

### Mixing both kinds

A Client Component cannot import a Server Component, because the import would pull it into the browser code. But it can receive one as `children`.

```jsx
// ServerPage.jsx, no directive
import { Collapsible } from "./Collapsible.jsx"; // "use client"

export async function ServerPage() {
  const text = await loadTerms();
  return (
    <Collapsible title="Terms">
      <LongText text={text} />
    </Collapsible>
  );
}
```

`LongText` is rendered on the server. `Collapsible` gets the finished result and decides only whether to show it. Use this pattern for providers as well: a client provider at the top does not turn its children into Client Components.

### How it travels

The server does not send HTML alone. It produces a description of the tree, usually called the **RSC payload**: the output of the Server Components, places for Client Components with the name of their code file, and their props. React in the browser merges it into the present tree. That is why a page can fetch new server output and still keep the text in an input and the open menu.

### Placing the border

Start with everything on the server, and move only the interactive leaves to the client. If a page needs one like button, make the button a Client Component and not the page. The more you push the border down, the less JavaScript the visitor downloads.

If a module must never reach the browser, import the package `server-only` in it. A wrong import then fails at build time.

### Exercise

A product page shows data from the database, a picture gallery that reacts to swipes, a long description in Markdown and a review form. Which parts are Client Components, and what do you pass to them?

### Solution

The gallery and the form need state and events, so they are Client Components. The gallery gets a list of image addresses and texts, and the form gets the product id. The page itself and the description stay on the server. The Markdown library then costs the visitor nothing, since only its result is sent.

### Key points

- Server Components run only on the server, can be async and add no code to the download.
- `"use client"` marks a border for a file and all its imports.
- Client Components are also rendered on the server for the first HTML.
- Props across the border must be serializable, and the user can read them.
- Pass Server Components as `children` through Client Components.

### Questions

Question: What is the difference between Server Components and server rendering?
Answer: Server rendering turns components into HTML for the first view, but their code is still sent and hydrated. Server Components run only on the server, and their code never reaches the browser. Frameworks use both together.

Question: Does "use client" mean that a component runs only in the browser?
Answer: No. It is also rendered on the server for the first HTML. The directive says that the module and its imports belong to the browser bundle, so they can use state, effects and event handlers.

Question: How can a Client Component contain a Server Component?
Answer: Not through an import. A Server Component renders the Client Component and passes the other Server Component as children or another prop. The client part receives the finished output and only decides where or whether to show it.

Question: You pass a function as a prop from a Server Component to a button and get an error. Why?
Answer: Props that cross the border are serialized, and ordinary functions cannot be. Define the handler in the Client Component, or pass a server function marked with "use server" if the code must run on the server.

## Server functions and safe actions
A page made of Server Components can read data directly. For changes, the browser must send something to the server. Traditionally you write an API route, a `fetch` call and code for both sides. A **server function** lets you write one function that runs on the server and that the browser can call. When it is used in a form or a transition, it is also called a **server action**.

```jsx
"use server";

import { db } from "./db.js";
import { requireUser } from "./session.js";

export async function addReview(productId, previous, formData) {
  const user = await requireUser();
  const text = String(formData.get("text") ?? "").trim();
  if (text.length < 10 || text.length > 2000) {
    return { ok: false, message: "Write 10 to 2000 characters" };
  }
  const allowed = await db.hasBought(user.id, productId);
  if (!allowed) return { ok: false, message: "Only buyers can review" };
  await db.insertReview({ productId, userId: user.id, text });
  return { ok: true, message: "Thank you" };
}
```

`"use server"` at the top of a file marks **all its exports** as functions that the browser may call. The browser does not get their code. It gets a reference with an id. A call becomes a POST request with that id and the arguments, and React gives you a promise with the result.

Do not put `"use server"` on a Server Component. Components need no directive for that. The two directives are not a pair: `"use client"` marks code that goes to the browser, and `"use server"` marks functions that can be called from there.

### Using it in a form

```jsx
"use client";

import { useActionState } from "react";
import { addReview } from "./actions.js";

export function ReviewForm({ productId }) {
  const [result, action, isPending] = useActionState(
    addReview.bind(null, productId),
    null
  );
  return (
    <form action={action}>
      <textarea name="text" aria-label="Review" required />
      <button disabled={isPending}>Send</button>
      {result && <p role="status">{result.message}</p>}
    </form>
  );
}
```

`bind` fixes the first argument, so that the function receives the product id in front of the state and the form data. In frameworks that support it, a form with a server function works even before the JavaScript has loaded, since the browser can send a normal form. This is called **progressive enhancement**.

### Every action is a public door

This is the most important point of the lesson. An exported server function is an **endpoint on the internet**. Anyone can call it with any arguments, without your form and in any order. TypeScript types do not help, because they do not exist at run time. So each action does the following itself:

1. **Who is it?** Read the session on the server. Never take a user id from the arguments.
2. **May they do this?** Check the rights for this exact record. `deleteOrder(orderId)` must check whose order it is.
3. **Is the input valid?** Check types, lengths and allowed values. `formData.get` can return `null` or a file.
4. **Do it**, and return only what the page needs, not the whole row.

A hidden button or a check in the page protects nothing. If a user is not an admin, the code of the action must say no.

Values that a function closes over are another trap. If you define a server function inside a Server Component, the variables it uses travel to the browser and back. Frameworks may encrypt them, but do not close over secrets. Values fixed with `bind` are readable and can be changed by the user. In the example, `productId` is therefore checked like any other input.

### Errors

Return expected problems as values, like the messages above. An unexpected error can be thrown. In production, frameworks hide its message from the browser, so that no internal details leak. Log it on the server.

### After the change

The page still shows old data. The framework offers a way to refresh it, for example `revalidatePath` or `updateTag` in Next.js. The server then sends the result of the action and the new output of the page in one response.

### When to use a normal API

Server functions are made for calls from your own interface. Use a normal HTTP endpoint when other programs or a phone app need the data, when a provider calls you with a webhook, or when the answer should be cached by address. Also, do not use them for reading. Frameworks usually run them one after the other, and as POST requests they are not cached. Read data in Server Components.

### Exercise

Find three security mistakes in this action.

```jsx
"use server";

export async function updateProfile(userId, data) {
  await db.users.update(userId, data);
  return db.users.find(userId);
}
```

### Solution

The user id comes from the caller, so anyone can change any profile. The object `data` goes into the database without a check, so a caller can add `{ role: "admin" }`. And the full row is returned, with fields such as the password hash. A safe version:

```jsx
"use server";

export async function updateProfile(formData) {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  if (name === "" || name.length > 80) return { error: "Enter a valid name" };
  await db.users.update(user.id, { name });
  return { error: null, name };
}
```

The id comes from the session, only one known field is written, and only that field is returned.

### Key points

- `"use server"` marks functions that the browser can call. The code stays on the server.
- Each server function is a public endpoint. Check user, rights and input inside it.
- Use them for changes, together with `useActionState` or a transition, and not for loading data.
- Return only the fields that the page needs.

### Questions

Question: What does "use server" do?
Answer: It marks async functions that code in the browser may call. The bundler replaces them in the browser with a reference, and a call becomes a POST request that runs the function on the server. It is not a marker for Server Components, which need no directive.

Question: Is a server action safe because only your form calls it?
Answer: No. It is a public endpoint, and anyone can send a request with any arguments. The function must read the session, check the rights for the record and validate the input, just like an API route.

Question: Would you load data for a page with a server function?
Answer: No. Server Components can read data directly, in parallel and with caching. Server functions are sent as POST requests, usually one after the other, and are not cached, so they fit changes and not reads.

Question: When do you still write a normal API endpoint?
Answer: When something other than your own React interface calls it, such as a phone app, a partner or a webhook, or when responses should be cached by URL or use special status codes and headers.

## Security in React apps
React closes one large hole by itself: text in JSX is escaped. Many developers conclude that React apps are safe. This lesson shows what is left for you.

### Cross-site scripting

In **cross-site scripting**, or XSS, an attacker gets their own script to run in your page. It can then do everything the user can do. The usual way is content that users write: names, comments, messages.

```jsx
const comment = '<img src="x" onerror="steal()">';
<p>{comment}</p>                                    // safe, shows the text
<p dangerouslySetInnerHTML={{ __html: comment }} /> // runs the attack
```

If you must show formatted text from users, clean it with a tested library such as DOMPurify, and do it right where you insert it. Writing your own filter with regular expressions does not work. There are too many ways to hide a script. A safer way is to store Markdown and turn it into React elements with a library that does not allow raw HTML.

Other doors to the same room:

- **Links.** `href={user.website}` may hold `javascript:steal()`. React 19 blocks such addresses. Older versions only warn. Check it yourself in any case: allow only `https:` and `http:`.
- **Spreading data on elements.** `<div {...settings} />` with data from outside can contain `dangerouslySetInnerHTML`. Pass known props only.
- **Direct DOM work** in effects, such as `ref.current.innerHTML = text`, goes around React's protection.
- **Data in a script tag** for the first page. `JSON.stringify` does not escape `</script>`, so replace `<` by `\u003c`.

```javascript
function safeLink(text) {
  try {
    const url = new URL(text);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
console.log(safeLink("https://example.com/me"));
console.log(safeLink("javascript:alert(1)"));
console.log(safeLink(" JaVaScRiPt:alert(1)"));
```

Output:
```text
https://example.com/me
null
null
```

The parser of the platform removes spaces and ignores upper case, which a check with `startsWith` would miss.

### A second line of defense

A **Content Security Policy** is a response header that tells the browser which scripts may run. With `script-src 'self'`, an injected inline script is refused even if your code has a hole. Avoid `'unsafe-inline'` for scripts. Server-rendered apps that need inline scripts use a **nonce**, a random value for each response that must stand on each allowed script.

### Where to keep the session

| Place | Can a script read it? | Main risk |
|---|---|---|
| `localStorage` | yes | one XSS hole steals the token |
| cookie with `HttpOnly` | no | requests from other sites (CSRF) |
| memory only | only while the page is open | lost on reload |

For most apps, a cookie with `HttpOnly`, `Secure` and `SameSite=Lax` set by the server is the best choice. `SameSite` keeps the browser from sending the cookie with most requests that other sites start. Together with a check of the `Origin` header on changes, this stops **cross-site request forgery**.

An XSS hole is still serious with cookies, since the script can send requests in the name of the user. But it cannot carry the session away.

### Nothing in the browser is secret

- Keys in environment variables of the build are in the JavaScript file.
- Hiding a button with `{isAdmin && ...}` is design, not protection. The server checks each request.
- Do not send fields that the page does not show. They are in the network panel.
- Source maps show your original code. This is not a hole by itself, but decide whether you want them public.

### Code from others

A React app contains hundreds of packages, and each runs with full rights. Keep the number small, commit the lock file, install with `npm ci`, and update regularly. Watch the security notices of React and your framework in particular. In December 2025 a critical flaw in the server part of Server Components was fixed, which let attackers run code on servers that had not been updated.

Scripts from chat widgets and trackers also run with full rights in your page. Load as few as possible.

### Exercise

A page shows a profile with `bio`, which may contain bold text and links, and `website`. Both come from the user. Write it safely. Assume a function `cleanHtml` that wraps a tested sanitizer.

### Solution

```jsx
function Profile({ name, bio, website }) {
  const link = safeLink(website);
  return (
    <section>
      <h2>{name}</h2>
      <div dangerouslySetInnerHTML={{ __html: cleanHtml(bio) }} />
      {link && (
        <a href={link} rel="nofollow noopener noreferrer">
          Website
        </a>
      )}
    </section>
  );
}
```

The cleaning stands directly at the dangerous line, so a reader sees at once that it is there. The name goes through JSX and needs nothing. `nofollow` makes the link less attractive for advertising.

### Key points

- JSX escapes text. `dangerouslySetInnerHTML`, links, spread props and direct DOM work are the open doors.
- Clean HTML with a tested library, and allow only known protocols in links.
- Keep sessions in `HttpOnly` cookies, and add a Content Security Policy.
- Checks in the browser are for comfort. The server decides.

### Questions

Question: Is React safe against XSS?
Answer: Text placed in JSX is escaped, which prevents the most common form. Holes remain with dangerouslySetInnerHTML, links with a javascript: address, props spread from user data and direct changes of innerHTML. A Content Security Policy adds a second barrier.

Question: Where would you store an authentication token in a React app?
Answer: Preferably in a cookie with HttpOnly, Secure and SameSite, set by the server, because scripts cannot read it. localStorage is readable by every script on the page, so one XSS hole gives the token away. With cookies you must think about CSRF.

Question: A product owner wants users to format their comments with HTML. What do you propose?
Answer: Prefer Markdown or an editor with a small set of formats, converted without raw HTML. If HTML must be accepted, clean it with a maintained sanitizer and an allow list right before showing it, and set a strict Content Security Policy.

Question: The admin menu is hidden for normal users. Why is that not enough?
Answer: The code and the addresses are in the browser, and anyone can send the requests directly. Hiding is only for a clear interface. The server must check the role for every request.
