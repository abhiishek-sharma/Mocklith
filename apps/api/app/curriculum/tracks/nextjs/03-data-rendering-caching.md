---
title: Data, rendering and caching
level: intermediate
---

## Fetching data in Server Components
In a browser app, a component renders, starts a request in an effect, shows a spinner and renders again. In the App Router, a Server Component simply waits for the data and returns the finished output.

```tsx
// lib/events.ts would hold getEvent in a real project
import { db } from "@/lib/db";

export default async function EventList() {
  const events = await db.event.findMany({ orderBy: { startsAt: "asc" } });
  return (
    <ul>
      {events.map((event: { id: string; title: string }) => (
        <li key={event.id}>{event.title}</li>
      ))}
    </ul>
  );
}
```

There is no API route in between. A Server Component already runs on the server, so a request to your own API would only add a detour through the network, and at build time your API is not even running. Put the query into a function and call it from the component. If a phone app needs the same data, the route handler calls the same function.

With `fetch`, always check the answer:

```tsx
export async function getWeather(city: string) {
  const url = new URL("https://api.example.com/weather");
  url.searchParams.set("city", city);
  const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`Weather service: ${response.status}`);
  return (await response.json()) as { degrees: number };
}
```

The time limit matters. Without it, a hanging service would hold your page for a long time. Building the address with `URL` escapes the input of the user.

### Waterfalls

Two awaits in a row run one after the other. If the second request does not need the result of the first, you waste time.

```tsx
type Props = { params: Promise<{ slug: string }> };

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const [event, reviews] = await Promise.all([
    getEvent(slug),
    getReviews(slug),
  ]);
  return (
    <h1>
      {event.title}: {reviews.length} reviews
    </h1>
  );
}
```

Two requests of 300 milliseconds each now take 300 and not 600. `Promise.all` fails if one of them fails. If the reviews are not essential, use `Promise.allSettled`, or load them in their own component behind a `Suspense` boundary. The second way is often best: the event appears at once, and the reviews follow.

Waterfalls also hide in the tree. A parent that waits for its data returns its children only afterwards. Siblings run side by side.

### Asking for the same thing twice

The page, `generateMetadata` and a component deep in the tree may all need the event. You do not have to pass it through props. If they call `fetch` with the same address and options, React sends it once per request. For database calls, wrap the function in `cache`:

```tsx
import { cache } from "react";
import "server-only";
import { db } from "@/lib/db";

export const getEvent = cache(async (slug: string) => {
  return db.event.findUnique({ where: { slug } });
});
```

This memory lives for **one request** only. It prevents repeated work, and nothing is shared between visitors. The arguments are compared like props, so pass simple values. A new object as the argument is never the same.

### Handing a promise to the browser

If a Client Component needs slow data, you do not have to wait on the server. Start the request, pass the promise, and read it with `use`:

```tsx
import { Suspense } from "react";
import { Comments } from "./comments"; // "use client", calls use(promise)

export default function Page() {
  const comments = getComments(); // no await
  return (
    <Suspense fallback={<p>Loading comments</p>}>
      <Comments promise={comments} />
    </Suspense>
  );
}
```

### When the browser should fetch

Some data belongs to the client: suggestions while typing, a feed that loads more on scrolling, values that refresh every few seconds. Use a route handler and a query library for these. Server data for the first view and a library for later updates go well together.

### One client for the database

In development, each change of a file loads modules again. If the module creates a database client, you soon have hundreds of connections. Keep the client on `globalThis` in development:

```typescript
import { createClient } from "./driver";

const store = globalThis as unknown as { db?: ReturnType<typeof createClient> };
export const db = store.db ?? createClient(process.env.DATABASE_URL!);
if (process.env.NODE_ENV !== "production") store.db = db;
```

On serverless hosting each instance has its own connections. Use a pooler in front of the database there.

### Exercise

A dashboard needs the user first, then the user's team and the user's messages. The messages are slow and less important. Write the order of the requests.

### Solution

```tsx
import { Suspense } from "react";

export default async function Dashboard() {
  const user = await getUser();
  const team = await getTeam(user.teamId);
  return (
    <>
      <h1>
        {user.name}, {team.name}
      </h1>
      <Suspense fallback={<p>Loading messages</p>}>
        <Messages userId={user.id} />
      </Suspense>
    </>
  );
}
```

The team needs the user, so this order is necessary. The messages load in their own component, and the heading does not wait for them. To save more time, start the messages before waiting for the team and pass the promise.

### Key points

- Read data directly in Server Components. Do not call your own API from them.
- Start independent requests together, and put slow parts behind `Suspense`.
- `cache` from React removes repeated calls within one request.
- Check `response.ok` and set a time limit.

### Questions

Question: Should a Server Component call your own route handler to get data?
Answer: No. It already runs on the server, so it can call the function behind the handler directly. A request to yourself costs time, loses types, does not carry the cookies by itself and fails at build time, when no server is running.

Question: What is the difference between React's cache function and the data cache of Next.js?
Answer: cache from React remembers results during a single request, so that several components can ask for the same thing. The caches of Next.js keep results between requests and users. They need rules for how long data stays valid.

Question: How do you find and remove a request waterfall on the server?
Answer: Look for awaits in a row that do not need each other and for parents that wait before they return children. Start such requests together with Promise.all, or move them into sibling components with their own Suspense boundaries. A trace of the request shows the steps.

Question: When do you still fetch in the browser with Next.js?
Answer: For data that changes through interaction without a navigation: search suggestions, infinite lists, polling, or live updates. The first view comes from the server, and a query library handles the later requests.

## Static, dynamic and streamed rendering
When does Next.js run your component? This question decides how fast a page is, how much your server works, and how fresh the data is.

- **Static rendering**: at build time, or in the background later. The result is stored and sent to everybody. It is fast and cheap.
- **Dynamic rendering**: for each request. It can use the cookie of the visitor.
- **Streaming**: dynamic rendering that sends finished parts first.

### What makes a route dynamic

In the classic model, which is the default without the setting `cacheComponents`, Next.js decides per route. A route is static unless something in it needs a request:

| In the route | Effect |
|---|---|
| `cookies()`, `headers()`, `draftMode()` | dynamic |
| `searchParams` in a page | dynamic |
| `fetch` with `cache: "no-store"` | dynamic |
| `await connection()` | dynamic, says it on purpose |
| `export const dynamic = "force-dynamic"` | dynamic |
| only params, database calls and plain `fetch` | static |

The last line surprises many people. A database query does **not** make a page dynamic. Next.js runs it once during the build, and the page then shows this old result to everybody. If you see data in production that never changes, this is the first thing to check. In development every request renders again, so the mistake stays hidden.

`cookies()` and `headers()` are asynchronous functions: `const store = await cookies();`.

A single call in the root layout, for example to show the name of the user, makes **every** page dynamic. Read the end of the build output. A circle marks static routes and an `f` sign marks dynamic ones.

### Dynamic paths, prepared in advance

For `/events/[slug]`, Next.js does not know the possible values. `generateStaticParams` lists them.

```tsx
// app/events/[slug]/page.tsx
import { notFound } from "next/navigation";
import { getEvent, getPopularSlugs } from "@/lib/events";

export const revalidate = 3600; // seconds

export async function generateStaticParams() {
  const slugs: string[] = await getPopularSlugs(100);
  return slugs.map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) notFound();
  return <h1>{event.title}</h1>;
}
```

The hundred popular pages are made during the build. Any other slug is rendered on its first visit and stored after that. With `export const dynamicParams = false`, unknown values give a 404 instead. You do not need to list a million products. List the popular ones, so that the build stays short.

### Fresh again after a while: ISR

`revalidate = 3600` turns on **incremental static regeneration**. The stored page is used for an hour. The first visitor after that still gets the old page at once, and Next.js makes a new one in the background. The visitor after that sees the new one. If the new render fails, the old page stays.

The number says how old a page may be before it is **renewed on demand**, not that it is renewed every hour. If nobody comes for a day, the next visitor sees a page from yesterday.

### Streaming in dynamic pages

A dynamic page has to wait for its data, but not all of it. Parts in `Suspense` are sent later in the same response. The browser gets the first bytes quickly and can already load styles and scripts.

### Mixing static and dynamic in one page

Look at a product page: title, text and pictures are the same for all, and only the small cart count depends on the visitor. In the classic model, the cookie for the count makes the whole page dynamic. You have two ways out.

1. Load the personal part in the browser, with a Client Component and a route handler. The page stays static.
2. Use **Cache Components**. Then a page consists of a static shell and dynamic holes. The shell is sent at once from the store, and the holes stream in. This way of rendering is called **partial prerendering**, and a later lesson of this chapter covers it.

### Choosing

| Page | Good choice |
|---|---|
| terms, about, blog | static |
| product, event | static with revalidation or tags |
| search results | dynamic, or loaded in the browser |
| account, dashboard | dynamic with streaming |

### Exercise

After a deployment, the page `/prices` shows the prices from the moment of the build, although the database has new ones. The page calls `db.price.findMany()`. Explain, and give two repairs with their consequences.

### Solution

Nothing in the page depends on a request, so it was rendered once at build time. With `export const revalidate = 60`, the page stays static and at most about a minute old, plus one visit. With `await connection()` before the query, each request reads the database: always fresh, but slower and with more load. For prices that change a few times a day, a third way is best: keep it static, and call `revalidatePath("/prices")` in the action that changes a price.

### Key points

- Static pages are made once and shared. Dynamic ones are rendered per request.
- Cookies, headers and `searchParams` make a route dynamic. A database query does not.
- `generateStaticParams` prepares dynamic paths, and others are made on their first visit.
- Revalidation serves the old page once more and renews it in the background.
- Check the route list at the end of the build.

### Questions

Question: What is the difference between SSG, ISR and SSR in the App Router?
Answer: SSG makes the page at build time. ISR does the same but renews the stored page in the background after a time or on demand. SSR, called dynamic rendering, makes it for each request and can use cookies and headers.

Question: A page shows old database values in production but not in development. Why?
Answer: The page is static, because a database query does not count as dynamic. It ran during the build. In development, pages are rendered on each request. Set a revalidation time, revalidate after changes, or make the page dynamic with connection().

Question: How can a call in the root layout slow down the whole site?
Answer: Reading cookies or headers in the root layout makes all routes below it dynamic in the classic model. Pages that were served from a store are then rendered on each request. Move the read into a small component that loads in the browser or stands behind Suspense with Cache Components.

Question: With revalidate set to 60, does the page renew itself each minute?
Answer: No. After 60 seconds, the next request triggers the renewal and still receives the old page. Only later requests see the new one. Without visitors nothing happens.

## The four caches of the classic model
"I changed the data, but the page shows the old value" is the most common Next.js problem. To solve it, you must know which stores exist. The classic model, which applies without `cacheComponents`, has four.

| Cache | Where | What | How long |
|---|---|---|---|
| request memoization | server | results of equal `fetch` and `cache` calls | one request |
| data cache | server | results of `fetch` with caching, `unstable_cache` | until revalidated, also across deployments |
| full route cache | server | HTML and payload of static routes | until revalidated or a new deployment |
| router cache | browser | visited and prefetched routes | the session, for a limited time |

A request goes through them from the bottom to the top: first the browser looks into its router cache, then the server takes a stored route, and if it must render, `fetch` looks into the data cache.

### Caching a fetch

You decide for each request.

```tsx
// never stored
await fetch(url, { cache: "no-store" });

// stored until somebody revalidates it
await fetch(url, { cache: "force-cache" });

// stored, renewed at most every 5 minutes, with a label
await fetch(url, { next: { revalidate: 300, tags: ["events"] } });
```

The defaults have changed, and this confuses people who read old articles. **Up to version 14, `fetch` was stored by default. Since version 15, it is not.** Also since 15, `GET` route handlers are not stored by default, and the browser does not reuse the page part of dynamic routes on navigation. Always write down what you want. Then the code does not depend on the version.

Note one trap: a plain `fetch` without options is not stored, but the page around it can still be static. Then it runs once at build time, and the **route** is stored.

Functions that do not use `fetch`, such as database queries, can be stored with `unstable_cache(fn, keyParts, { tags, revalidate })`. The name shows that it may change. Cache Components replace it.

### Removing old data

There are two ways to say "this is no longer right".

- **By path**: `revalidatePath("/events")` drops the stored output of a route. `revalidatePath("/events/[slug]", "page")` covers all events, and `revalidatePath("/", "layout")` covers everything.
- **By tag**: all stored data with a tag becomes stale, wherever it is used. The routes that contain it are renewed too.

Tags are better in larger apps, since you do not have to remember which pages show an event.

```tsx
"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireOrganizer } from "@/lib/session";

export async function renameEvent(id: string, title: string) {
  const user = await requireOrganizer(id);
  await db.event.update({ where: { id, ownerId: user.id }, data: { title } });
  updateTag("events");
}
```

Three functions of version 16 need to be told apart.

| Function | Where | The next visitor sees |
|---|---|---|
| `updateTag(tag)` | only server actions | fresh data, and waits for it |
| `revalidateTag(tag, "max")` | actions and route handlers | old data once, renewed behind the scenes |
| `refresh()` | only server actions | this page is rendered again; caches stay |

`updateTag` fits when the user must see their own change. `revalidateTag` fits for a webhook from a content system, where nobody waits. In version 15, `revalidateTag(tag)` had one argument and dropped the data immediately.

### Several servers

By default, stored data lives on the disk and in the memory of one server. With three servers behind a load balancer, an action clears the store of one, and visitors on the others still see old data. You then need a shared **cache handler**, for example with Redis. The lesson on self hosting shows it.

### Private data

The stored entry of a `fetch` depends on the address and the options. Never store the answer to a personal request in a shared cache. A page that shows "Hello Ana" must be dynamic, or Ana's page would be sent to all. Next.js protects you in the usual case, since reading a cookie makes the route dynamic. But with `unstable_cache` and the user missing in the key, you can build this mistake yourself.

### Finding the guilty cache

1. Reload the page fully. If it is now right, it was the router cache in the browser. Call `router.refresh()` or change data through a server action.
2. If not, look into the build output. Is the route static? Then it is the route cache.
3. If the route is dynamic, look at the `fetch` options and tags. With `logging: { fetches: { fullUrl: true } }` in the configuration, development shows for each request whether it was a hit.
4. If it is still wrong, look outside: a CDN, a proxy, or the API itself.

### Exercise

An article page uses `fetch(url, { next: { tags: ["article-7"] , revalidate: 3600 } })`. The content system can call a webhook after each change. Write the handler.

### Solution

```tsx
// app/api/content-changed/route.ts
import { revalidateTag } from "next/cache";

export async function POST(request: Request) {
  const secret = request.headers.get("x-webhook-secret");
  if (secret !== process.env.CONTENT_WEBHOOK_SECRET) {
    return new Response("Not allowed", { status: 401 });
  }
  const { articleId } = await request.json();
  if (!Number.isInteger(articleId)) {
    return new Response("Bad id", { status: 400 });
  }
  revalidateTag(`article-${articleId}`, "max");
  return Response.json({ ok: true });
}
```

The secret keeps strangers from emptying your cache all the time. `updateTag` is not allowed in a route handler. The hour of `revalidate` is a safety net if a webhook gets lost.

### Key points

- Four caches: per request, data, whole routes, and the browser.
- Since version 15, `fetch` is not stored by default. State your choice in the code.
- Invalidate by tag or path after each change. `updateTag` shows users their own change at once.
- Several servers need a shared cache.
- Never store personal data under a key without the user.

### Questions

Question: Which caches exist in the classic App Router model?
Answer: Request memoization joins equal calls within one request. The data cache keeps results of fetch between requests. The full route cache keeps the output of static routes. The router cache in the browser keeps visited and prefetched routes for a while.

Question: What is the difference between revalidatePath and revalidateTag?
Answer: revalidatePath invalidates the stored output of one route or a pattern. revalidateTag invalidates all data that carries a label, wherever it appears, together with the routes that use it. Tags are easier when the same data is shown on many pages.

Question: What is the difference between updateTag and revalidateTag in version 16?
Answer: updateTag works only in server actions and makes the data expire at once, so the user sees their own change. revalidateTag with a profile such as max marks it as stale: the next visitor still gets the old version while a new one is made. It also works in route handlers.

Question: After an upgrade from version 14 to 15, the load on your API grew a lot. Why?
Answer: In version 14, fetch in Server Components was stored by default, and since 15 it is not. Dynamic pages now send the requests each time. Add a revalidate time or tags to the requests that may be stored.

## Cache Components and the use cache directive
The classic model has a weakness: caching is decided per route and partly by hidden rules. One cookie makes a whole page dynamic, and one forgotten option makes a page static. **Cache Components**, a setting of version 16, turn this around. Nothing is cached unless you say so, and you say it at the function or component that should be cached.

```typescript
// next.config.ts
import type { NextConfig } from "next";

const config: NextConfig = { cacheComponents: true };
export default config;
```

### Three kinds of content in one page

```tsx
import { Suspense } from "react";
import { cookies } from "next/headers";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

export default function EventsPage() {
  return (
    <main>
      <h1>Events</h1>
      <EventList city="Pune" />
      <Suspense fallback={<p>Loading your tickets</p>}>
        <MyTickets />
      </Suspense>
    </main>
  );
}

async function EventList({ city }: { city: string }) {
  "use cache";
  cacheLife("hours");
  cacheTag("events");
  const events = await db.event.findMany({ where: { city } });
  return <p>{events.length} events in {city}</p>;
}

async function MyTickets() {
  const session = (await cookies()).get("session")?.value;
  const tickets = await db.ticket.findMany({ where: { session } });
  return <p>You have {tickets.length} tickets</p>;
}
```

- The heading is **static**. It never changes.
- `EventList` is **cached**. It is made in advance, stored, and renewed after some time.
- `MyTickets` is **dynamic**. It needs the visitor's cookie, so it stands behind `Suspense`.

Next.js prepares the heading, the list and the fallback as one HTML file, the **static shell**. A visitor gets it at once. The tickets stream into the hole in the same response. This is **partial prerendering**.

### The rule that you will meet as an error

If a component waits for something uncached and there is neither `"use cache"` nor a `Suspense` boundary above it, the build stops with a message that uncached data was accessed outside of `Suspense`. Do not see it as a nuisance. It forces a decision that used to be hidden: may this be old, or should it stream in?

The places that give uncached data are `cookies()`, `headers()`, `searchParams`, `params` without known values, `fetch`, database calls and `connection()`. `Math.random()` and the present time also need a decision, because the shell would freeze their value.

### What use cache does

`"use cache"` can stand at the top of a file, a component or an async function. The result is stored under a **key** made from the function, its arguments and the outer variables it uses. So `EventList` with "Pune" and with "Delhi" are two entries. You do not write keys.

Three rules follow.

- Arguments and results must be serializable. `children` may be passed through a cached component without becoming part of it.
- Inside, you may not call `cookies()` or `headers()`. The result would be shared by everybody. Read them outside and pass a value: `getTickets(userId)`. The user is then part of the key.
- It must behave like a pure function. It should read data and not change anything.

### How long

`cacheLife` takes a profile such as `"minutes"`, `"hours"`, `"days"` or `"max"`, or an object of your own.

| Field | Meaning |
|---|---|
| `stale` | the browser may use it so long without asking |
| `revalidate` | after this time, the next request renews it in the background |
| `expire` | after this time without a renewal, the visitor waits for new data |

`cacheTag("events")` sets a label for `updateTag` and `revalidateTag`, as in the lesson before. The tag can contain an id that you know only after loading: `cacheTag(`event-${event.id}`)`.

By default the entries that are made while the server runs live in its **memory**. They are lost on a restart, and on serverless hosting an instance may live only briefly. The variant `"use cache: remote"` stores them in a shared store that the hosting service or your own handler provides. It costs a network request for each read, so use it where the work it saves is larger.

### What changes when you switch it on

- `export const dynamic`, `revalidate` and similar settings of a route are no longer used. Replace them with `"use cache"` and `cacheLife`.
- `unstable_cache` and the `next` options of `fetch` are replaced by cached functions.
- `cookies()` in a layout no longer slows the whole page, as long as it stands behind a boundary.
- `generateStaticParams` must return at least one value, so that the build can check the route.

Change an existing app step by step: turn the setting on, and work through the errors route by route.

### Where to cache

Cache as close to the data as possible, but as much as useful. A cached function `getEvents(city)` can serve several pages. A cached component also saves the rendering. A whole page is right when nothing in it is personal. Do not cache a query that takes one millisecond.

### Exercise

A product page has a description that changes weekly, a price that changes hourly, and "3 people are looking at this now". Which part gets what?

### Solution

```tsx
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

export async function getDescription(id: string): Promise<string> {
  "use cache";
  cacheLife("weeks");
  cacheTag(`product-${id}`);
  return (await db.product.find(id)).description;
}

export async function getPrice(id: string): Promise<number> {
  "use cache";
  cacheLife("hours");
  cacheTag(`product-${id}`, "prices");
  return (await db.price.find(id)).cents;
}
```

The number of viewers is live. It goes into a component without a cache behind `Suspense`, or is loaded in the browser. Two separate functions let the price expire without a new query for the description, and the tag `prices` clears all prices after a change of tariffs.

### Key points

- With `cacheComponents`, everything is dynamic unless you write `"use cache"`.
- Each page has a static shell with cached parts, and dynamic parts stream through `Suspense`.
- The key consists of the function, its arguments and the captured variables.
- Cookies and headers may not be read inside a cached function. Pass the value in.
- `cacheLife` sets the time, and `cacheTag` the label for clearing.

### Questions

Question: What is partial prerendering?
Answer: One page consists of a static shell that is made in advance and dynamic holes. The shell with fallbacks is sent at once from a store, and the dynamic parts stream in during the same request. Suspense boundaries mark the holes. In version 16 this comes with Cache Components.

Question: Why can you not read cookies in a function with "use cache"?
Answer: The result is shared between requests, so it must not depend on hidden personal input. Read the cookie outside and pass the needed value as an argument. It then becomes part of the cache key, and each user has a separate entry.

Question: The build says that uncached data was accessed outside of Suspense. What are your options?
Answer: Decide what the data is. If it may be shared and a little old, move it into a function with "use cache" and set its lifetime. If it must be fresh or personal, put the component behind a Suspense boundary, so that the rest of the page can be sent first.

Question: How does the cache key of a cached function come about?
Answer: Next.js builds it from the identity of the function, the serialized arguments and the values it uses from the surrounding scope. You do not write it by hand, which avoids the classic mistake of a missing key part.
