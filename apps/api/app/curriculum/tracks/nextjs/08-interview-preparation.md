---
title: Interview preparation
level: advanced
---

## How Next.js is asked, and tricky cases
Next.js questions test whether you understand **where code runs**, **when it runs** and **what is stored**. Nearly every tricky case is one of these three. If you bring your answer back to them, you will rarely be lost.

### Topics by level

| Level | Typical topics |
|---|---|
| junior | file routing, layouts, `Link`, server and client components, images, metadata |
| middle | static and dynamic rendering, revalidation, server actions, streaming, route handlers, sign-in |
| senior | cache layers, partial prerendering, self hosting with several instances, security, migration, performance with numbers |

Name the version when an answer depends on it: "Since version 15, `fetch` is not cached by default. Before, it was." This shows real experience. The three changes that are asked most: caching defaults in 15, `params` and `cookies()` as promises in 15, and `middleware` becoming `proxy` together with Cache Components in 16.

### Case 1: when does this run?

```tsx
// app/time/page.tsx, classic model
export default function TimePage() {
  return <p>{new Date().toISOString()}</p>;
}
```

In development, the time changes with each reload. After `build` and `start`, it is always the moment of the build. Nothing in the page needs a request, so it is static. To show the present time per request, write `await connection()` first in an `async` page. To show it in the browser, use a Client Component with an effect. With Cache Components, the build reports this line and asks for a decision.

### Case 2: where does this log appear?

```tsx
"use client";

export function Panel() {
  console.log("panel");
  return <button onClick={() => console.log("click")}>Go</button>;
}
```

On the first visit, "panel" appears in the server log and in the browser console, because Client Components are rendered on the server for the HTML and again for the hydration. If the page is static, the server part happened during the build. "click" appears only in the browser. After a client-side navigation to this page, "panel" appears only in the browser.

### Case 3: what is wrong here?

```tsx
export default async function Page() {
  const response = await fetch("http://localhost:3000/api/events");
  const events = await response.json();
  return <EventList events={events} />;
}
```

A Server Component calls its own API. During the build no server is running, so the build fails. In production the address is wrong. The cookies of the visitor are not passed on. And it is a needless trip. Call the function that the handler uses.

### Case 4: who sees Ana?

```tsx
import { unstable_cache } from "next/cache";

export const getProfile = unstable_cache(
  async () => loadProfile(currentUserId()),
  ["profile"]
);
```

The key is the same for all users, so the first visitor's profile is stored and shown to everybody. The id must be an argument: `async (userId) => loadProfile(userId)`. The arguments become part of the key. Such a mistake is a data leak and not only a bug.

### Case 5: the redirect that does not work

```tsx
"use server";

import { redirect } from "next/navigation";

export async function save(formData: FormData) {
  try {
    await store(formData);
    redirect("/done");
  } catch {
    return { error: "Could not save" };
  }
}
```

The user always sees "Could not save", although the data was stored. `redirect` works by throwing, and the `catch` takes it. Move it below the `try` block. The same is true for `notFound()`.

### Case 6: is this protected?

```tsx
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  if (user?.role !== "admin") redirect("/");
  return <>{children}</>;
}
```

Only partly. The layout is not run again when the user moves between admin pages, so a removed role takes effect late. Pages and layouts are rendered independently, and the actions of the area can be called without any page. The check must stand in the data functions and in each action. In the layout it is a comfort.

### Quick answers

- **`Link` or `a`?** `Link` for own pages, as it prefetches and keeps the state. `a` for other sites.
- **Can a layout read `searchParams`?** No. It is not rendered again when they change. Use the page or `useSearchParams` in a Client Component.
- **Is SSR always better for search engines?** The content must be in the HTML. Static pages do that as well and are faster.
- **Can a Server Component use context?** No. Pass props, or use `cache` for data that is needed in many places.
- **What does `"use server"` at the top of a page do?** The wrong thing. It is for functions called from the browser, not for Server Components.
- **`redirect` status codes?** `redirect` gives 307, or 303 in an action. `permanentRedirect` gives 308.

### Exercise

Explain in at most five sentences, as if to a colleague: why does the cart number in the header make the whole shop slow, and what do you do?

### Solution

The header is in the root layout and reads the cart from a cookie. In the classic model, reading a cookie makes every route dynamic, so all product pages are rendered for each visitor and no longer come from the store. I would take the number out of the layout. Either a small Client Component loads it from a route handler, or, with Cache Components, it stands behind `Suspense`, and the rest of the page is the static shell. The build output then shows the product pages as static again.

### Key points

- Bring each question back to where, when and stored.
- Name the version if the behavior depends on it.
- A database query does not make a page dynamic. A cookie does.
- `redirect` and `notFound` throw, so keep them out of `try`.
- Checks belong to the data, not to layouts.

### Questions

Question: Explain the difference between Server Components, Client Components and server rendering.
Answer: Server Components run only on the server and send no code. Client Components are interactive and their code goes to the browser, but they are also rendered on the server for the first HTML. Server rendering is this creation of HTML, and it covers both kinds.

Question: What changed between Next.js 14, 15 and 16 that affects your daily work?
Answer: In 15, fetch and GET handlers are no longer cached by default, and params, searchParams, cookies and headers are asynchronous. In 16, middleware is called proxy, Turbopack is the default bundler, revalidateTag takes a second argument, updateTag was added, and Cache Components make caching explicit.

Question: A page works in development, but the build fails with an error about useSearchParams. Why?
Answer: The page is prerendered, and the search parameters are not known at that time. The component that reads them must stand inside a Suspense boundary, so that the rest can be prerendered with a fallback. In development every request is rendered on demand, so the problem does not appear.

Question: Where would you put a check that only admins may delete a user?
Answer: In the server action or the data function that deletes, because each request passes through it. The button can be hidden for others, and the area can redirect early, but neither protects the operation.

## Scenario questions with full answers
In longer rounds you get a situation and have ten minutes. Ask one or two questions first, then lead the interviewer through your thinking. Cover the answers, speak your own, and compare.

### Choose the rendering for a news site

**Situation:** 200,000 articles, 50 new per day, a start page that changes every few minutes, comments, and a login for subscribers.

**Answer:** Articles are the same for all, so they are cached. I would prepare only the newest few hundred during the build, and let the others be made on their first visit, or the build would take hours. When an editor saves, the content system calls a webhook, which checks a secret and clears the tag of that article and of the lists that show it. The start page is cached with a life of a minute or two and also cleared by tag. Comments change often and are not important for the first view, so they stream in behind `Suspense` or load in the browser. For paid articles, the public part comes from the cache. The rest is loaded by a function that checks the subscription, behind its own boundary. It must not be hidden with CSS, because it would be in the source. A sitemap in several files helps the search engines.

### The number of database connections explodes

**Situation:** After moving to serverless hosting, the database refuses connections at busy times.

**Answer:** Each instance opens its own pool, and at a peak there are hundreds of instances. First I would put a pooler between the app and the database and set the pool of each instance to a small number. Then I would reduce the queries: which pages are dynamic without need, and which reads can be cached? I would check for waterfalls that hold a connection for a long time, and for a client that is created per request and not per process. If the traffic is steady, long-running containers with a fixed pool may be simpler and cheaper.

### A customer sees the order of another customer

**Answer:** This is an incident, so I act before I search. I would switch off the page or go back to the last version, and clear all caches, including the CDN. Then I look for the cause in this order: a shared cache with a key that lacks the user; a CDN rule that stores pages with cookies; a variable at the top of a module that holds the present user, since a module is shared by all requests of the process; and a query that takes the id from the address without checking the owner. When it is repaired, I add a test in which user B asks for the order of user A, find out from the logs who was affected, and inform the people responsible for data protection. For the future, reads go through a data access layer.

### Replace an old shop step by step

**Situation:** A shop on an old system, 3,000 addresses that search engines know, no pause possible.

**Answer:** I would put Next.js in front and use rewrites, so that everything it does not know yet still comes from the old system. Then I move one kind of page after the other, beginning with something of value and low risk, such as product pages. The sign-in must work on both sides, so both read the same session cookie, or Next.js asks the old system. The addresses stay the same. Where they must change, I set permanent redirects and test them with a list of all old addresses. After each step I compare errors, speed and sales, and I can take a step back by changing one rewrite. The checkout comes last. A complete rewrite with a single big switch is the riskiest way.

### Server actions or an API?

**Situation:** The team has a web app now and plans a phone app next year.

**Answer:** The question is where the logic lives and not which of the two. I put the rules, the queries and the access checks into plain functions. The web app calls them from Server Components and server actions, which is the least code. When the phone app comes, thin route handlers call the same functions, with sign-in by token and with versions in the address. If I built the API first, I would pay for something that nobody uses yet, and lose types and speed.

### The build takes 25 minutes

**Answer:** I would look at where the time goes. If it is the prerendering of many pages, I list only the popular ones in `generateStaticParams` and let the rest be made on demand. If pages wait for a slow API, I cache its answers during the build, or fetch everything once instead of one request per page. If it is the compiling, I check that the cache folder `.next/cache` is kept between runs of the pipeline, update to a version with Turbopack, and look for huge packages.

### Questions that show experience

- How old may this data be, and who decides that?
- Is any part of this page personal?
- How many instances run, and what do they share?
- What happens to a user with an open tab when we deploy?
- What does the page show when this service does not answer?

### Exercise

Answer aloud in three minutes: "Our event site gets a mention on television. In one minute, 100,000 people open the page of one event with 40 seats. What must be true for the site to survive?" Then write your points down.

### Solution

1. The page must come from a cache in front of the app, best a CDN. No cookie may be read in the shell, or each visit would reach the server.
2. The seat number may be some seconds old. When the tag is cleared at each sign-up, many visitors must not cause many renewals at once. Serving the old version while one new one is made (`revalidateTag` with a profile) is better here than clearing at once.
3. The sign-up itself reaches the database. The conditional update keeps the number right, but thousands wait for the same row. A limit of attempts and a queue in front protect the database. When the event is full, a short check answers before any transaction starts.
4. Mails go through an outbox, not in the request.
5. The page has a clear state for "sold out" and a message for "too many visitors, please try again", so that people do not keep reloading.
6. I would try it before with a load test and watch connections and response times.

The strongest answers name what may be wrong for a few seconds, the number, and what may never be wrong, the count of guests.

### Key points

- Separate shared from personal content first. Rendering and caching follow from it.
- In an incident, stop the damage first, and then search.
- Move old systems route by route with rewrites and a way back.
- Put logic into plain functions, so that actions and APIs are thin.
- Say what may be stale and what must always be exact.

### Questions

Question: How would you use Next.js for a page with 100,000 products?
Answer: Prepare the most visited products during the build and let the others be rendered on their first visit and stored. Tag each product, and clear its tag when it changes, for example through a webhook. Search and filters are dynamic, and the sitemap is split into several files.

Question: What are the drawbacks of Next.js that you would mention to a team?
Answer: It needs a server for its best features, the caching model takes time to learn, and defaults have changed between major versions. The border between server and client needs discipline, also for security. For internal tools, a plain React app can be the simpler choice.

Question: A variable at the top of a module stores the current user. What goes wrong?
Answer: The module is loaded once per server process and is shared by all requests that run at the same time. User B can overwrite the value while the request of user A is waiting. Read the session per request, and use cache from React to share it within that request.

Question: How do you convince a team that a page really became faster?
Answer: Compare the vitals of real visitors before and after the change, by page and device type, at the 75th percentile and over several days. A single test on a developer computer proves little. Also check a business number, such as finished sign-ups, because speed is only a means.
