---
title: Production
level: advanced
---

## How a request travels through Next.js
When something is slow, old or broken, you need to know what happens between the click and the pixels. This lesson follows one visit.

### The build

`npm run build` does more than bundling.

1. It compiles the code twice: a server version of everything, and a browser version of the Client Components.
2. It looks at each route and finds out whether it can be made in advance.
3. It renders the static routes and stores two files for each: the **HTML**, and the **RSC payload**.

The payload is a text format that describes the result of the Server Components: elements, texts, and places where a Client Component stands, with the name of its code file and its props. All of it lies in the folder `.next`. What the browser may load directly is in `.next/static`, with a hash in each name.

### The first visit

```text
browser                      server
GET /events/pottery  ----->  headers, redirects, proxy
                             find the route
                             stored? -> send it
                             else render Server Components -> payload
                             render payload -> HTML
              <-----  shell: layout and fallbacks
              <-----  slow parts, one after the other
              <-----  payload inside script tags
load JavaScript, hydrate Client Components
```

There are two renderings on the server. The first runs the Server Components and gives the payload. The second takes the payload and the Client Components and makes HTML.

The HTML is only for a quick first view. The browser also gets the payload, in small script tags at the end. React needs it to know the tree and to hydrate. This is why the text of a page appears twice in the source. It is normal, but it also means that passing 5 megabytes of data to a Client Component costs double.

### Hydration

The browser shows the HTML at once. The JavaScript arrives, and React connects the Client Components with the existing elements. Server Components are not hydrated. There is no code for them and nothing to do. A page with few and small Client Components is therefore usable sooner.

### Moving to another page

A click on a `Link` does not ask for HTML. Next.js requests the same address with a special header and gets only the payload for the parts that change. React merges it into the present tree. The shared layout stays, with all its state. If the page was prefetched, the payload is already in the memory of the browser, in the **router cache**.

You can watch this in the network panel: such requests have a parameter `_rsc` in the address. It keeps CDNs from mixing up the HTML and the payload of one address. If your own CDN removes unknown parameters and ignores the `Vary` header, visitors can suddenly see raw payload text instead of a page. This is a known problem of self-made setups.

### A server action

The form sends a POST request to the address of the present page, with the id of the action in a header. The server runs the function and, if it invalidated something, renders the page again. The answer contains both the return value and the new payload. One round trip changes the data **and** the screen.

### Two runtimes

Server code can run in the **Node.js runtime** or in the **Edge runtime**. Node.js has everything: files, all packages, database drivers. Edge offers only standard web interfaces, such as `fetch` and `crypto.subtle`, starts fast and can run near the visitor. But your database is usually in one place, and ten queries from the other side of the world are slower than one longer way for the visitor. Use Node.js unless you have a measured reason. Cache Components need the Node.js runtime.

### What this explains

| You see | Reason |
|---|---|
| the page is visible but does not react | JavaScript is still loading or hydrating |
| HTML is large | big props for Client Components, sent twice |
| a changed cookie has no effect on a layout | the layout was not requested again |
| an old tab fails after a deployment | it asks for files and actions of the old build |
| state survives a navigation | the layout was kept, only the payload changed |

### Exercise

A page lists 2,000 orders. The table is a Client Component, because it can be sorted. The HTML has 4 megabytes. Use what you learned to reduce it, without losing the sorting.

### Solution

The orders are in the document twice: as table rows in HTML and as props in the payload, probably with fields that the table does not show. First, pass only the shown fields. Second, show 50 rows per page. Third, sort on the server: put the column into the address, `?sort=date`, and let the Server Component query the sorted page. The table can then be a Server Component, and the headings are simple links. Only the payload of 50 rows travels with each change.

### Key points

- The build makes a server version, a browser version, and HTML plus payload for static routes.
- The first visit brings HTML for a quick view and the payload for React.
- Later navigations load only the payload of the changed parts.
- An action returns its result and the new page output in one response.
- Prefer the Node.js runtime unless you have a clear reason for Edge.

### Questions

Question: What is the RSC payload?
Answer: It is a compact description of the rendered Server Components: elements, texts, references to Client Components and their props. The server makes HTML from it for the first visit. The browser uses it to hydrate and to update the page during navigation without losing state.

Question: Why is the content of the page twice in the HTML source?
Answer: Once as real HTML for the first view and once as payload in script tags, which React needs to build its tree. Large props for Client Components therefore make the document grow twice. Pass only the needed fields.

Question: What travels over the network when you click a Link?
Answer: Not a full document. The browser requests the payload of the segments that change, unless it was prefetched, and the code of Client Components that it does not have yet. React updates the tree, and shared layouts keep their state.

Question: When would you use the Edge runtime?
Answer: For small, fast logic that needs only web standard interfaces and gains from being near the user, such as a simple redirect or test groups. For code with a database in one region or with Node.js packages, the Node.js runtime is faster and simpler.

## Making pages fast
Fast means different things: the first view, the reaction to a click, the calm layout. Browsers and search engines measure these as **Core Web Vitals**.

| Measure | Question | Good value |
|---|---|---|
| LCP | when is the main content visible? | up to 2.5 seconds |
| INP | how long until the page reacts to input? | up to 200 milliseconds |
| CLS | how much does the layout jump? | up to 0.1 |

A fourth one helps to find causes: **TTFB**, the time until the first byte arrives. If it is high, the server is the problem and not the browser.

Measure with real visitors, not only on your computer. `useReportWebVitals` from `next/web-vitals` gives you the numbers in a small Client Component, from which you can send them to your statistics.

### Slow first byte

The page waits for data before it sends anything.

- Can it be static or cached? Look at the list of routes after the build.
- Are requests in a chain that could run together?
- Can the shell go first, with slow parts behind `Suspense`?
- Is the query itself slow? An index in the database often brings more than any setting here.
- Is the server far from its database? Put both into the same region.

### Late main content

Often the LCP element is an image. It should be in the HTML, load early and have correct `sizes`. If it is text, it may wait for a font or for JavaScript, because a Client Component loads the content in an effect. Load it on the server.

### Too much JavaScript

Each kilobyte must be loaded, read and run, and phones need long for it.

1. Look at a bundle analyzer. Which package is large, and which Client Component brings it in?
2. Push `"use client"` down to the leaves.
3. Do heavy work, such as formatting Markdown or highlighting code, in Server Components.
4. Load what is not visible at first only when it is needed.

```tsx
"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

const MapView = dynamic(() => import("./map-view"), {
  ssr: false,
  loading: () => <p>Loading map</p>,
});

export function LocationBox() {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button onClick={() => setOpen(true)}>Show map</button>
      {open && <MapView />}
    </section>
  );
}
```

`dynamic` is `lazy` plus `Suspense` in one. `ssr: false` leaves out the rendering on the server, for libraries that need `window` immediately. This option is allowed only in Client Components. Do not use it for content that search engines should read.

Some packages export hundreds of parts from one file. Next.js optimizes many known ones, and `experimental.optimizePackageImports` adds others.

### Scripts of other companies

Statistics, chat and advertising often cost more than your own code. The component `Script` controls when they load.

```tsx
import Script from "next/script";

export function Statistics() {
  return (
    <Script src="https://stats.example.com/s.js" strategy="lazyOnload" />
  );
}
```

| Strategy | Loads |
|---|---|
| `beforeInteractive` | before Next.js code; rarely needed |
| `afterInteractive` | the default, soon after hydration begins |
| `lazyOnload` | when the browser has time |

Ask for each script who needs it. Removing one is the best optimization.

### Slow reaction

A click that does much work blocks the page. Everything from the React course applies: transitions, less state at the top, fewer rows. Also in Next.js, a navigation should answer at once. If a dynamic page has no `loading.tsx` and no boundary, the user clicks a link and nothing happens until the server has finished. A loading state makes the reaction visible. For a small sign on the link itself, use `useLinkStatus`.

### Jumping layout

Give images and advertising a fixed place, load fonts with `next/font`, make skeletons as large as the content, and do not insert banners above content that is already visible.

### An order of work

1. Real numbers: which pages, which measure, which devices?
2. TTFB high: rendering, cache, database.
3. LCP high with a good TTFB: images, fonts, blocking scripts, content that comes late.
4. INP high: JavaScript, hydration, long handlers.
5. Change one thing, and compare again after a few days.

### Exercise

An event page has a TTFB of 1.8 seconds, an LCP of 4.5 seconds and an INP of 90 milliseconds. The page is dynamic, since the header reads the session. It loads the event, then the organizer, then similar events. The photo is an `img` tag with 3 megabytes. Write a plan.

### Solution

The reaction is fine, so do not start with React. The first byte is late: load event and similar events together, put the similar events behind `Suspense`, and take the session out of the shared part, so that the event itself can come from the cache. For the LCP, use `Image` with `sizes` and mark it as important, so that a phone gets perhaps 80 kilobytes. Then measure again. The order follows the numbers: 1.8 seconds of the 4.5 are server time.

### Key points

- LCP, INP and CLS describe the experience, and TTFB separates server from browser problems.
- Static or cached shells and streaming give an early first byte.
- Push the client border down, load heavy parts late, and question foreign scripts.
- Measure real visits, change one thing, and measure again.

### Questions

Question: What are the Core Web Vitals?
Answer: LCP is the time until the largest content is visible, INP is how quickly the page responds to interactions, and CLS is how much the layout shifts. Good values are 2.5 seconds, 200 milliseconds and 0.1, for three quarters of the visits.

Question: How do you reduce the JavaScript of a Next.js page?
Answer: Analyze the bundle, keep components on the server, move "use client" down to small interactive parts, load hidden heavy parts with next/dynamic, and remove or delay scripts of third parties. Libraries that only produce output should run on the server.

Question: What does next/dynamic with ssr false do, and what is the drawback?
Answer: It loads the component only in the browser, in its own file. It helps with libraries that need window. The content is missing in the server's HTML, so it appears later and is not visible to some crawlers. It may only be used inside a Client Component.

Question: A user clicks a link and nothing happens for two seconds. How do you improve this?
Answer: The target is dynamic and has nothing that can be shown early. Add a loading file or Suspense boundaries, so that the layout and a skeleton appear at once and can be prefetched. Then reduce the time of the slow query or cache it.

## Deployment and self hosting
There are three ways to run a Next.js app.

| Way | Good for | Limits |
|---|---|---|
| hosting service with Next.js support | little work, preview for each branch | cost and ties to the service |
| your own Node.js server or container | full control, any cloud | you care for cache, updates, scaling |
| static export | sites without a server | no actions, no dynamic rendering, no image optimizer |

The second way supports all features and is the one that interviews ask about.

### A container

With `output: "standalone"`, the build makes a small folder with a server and only the used packages.

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

- The first stage builds, and the second contains only the result. Source code and build tools stay out.
- `static` and `public` must be copied by hand, because they are meant for a CDN. If you forget them, the page appears without styles. This is the most frequent mistake.
- `HOSTNAME=0.0.0.0` makes the server reachable from outside the container.
- `USER node` runs it without administrator rights.
- A `.dockerignore` with `node_modules`, `.next` and `.env*` keeps the image small and secrets out.

Secrets come from the environment when the container **starts**, not from the build. If the build needs the database to make static pages, it must be reachable then, or you render those pages at run time.

### In front of the server

Put a reverse proxy or load balancer in front. It handles HTTPS, limits the size of requests and compresses. Two settings matter for Next.js: it must not **buffer** responses, or streaming has no effect, and it must pass on the original `Host`, or the origin check of server actions fails. If the public name differs, list it in `experimental.serverActions.allowedOrigins`.

Files under `/_next/static` have a hash in their name. A CDN and browsers may keep them for a year.

### Several instances

One container works out of the box. With two or more, four things must be shared.

1. **Cache.** Each instance has its own store on its disk. A revalidation on one is not seen by the others. Set a `cacheHandler` that uses a shared store such as Redis, and `cacheMaxMemorySize: 0` to switch off the memory of each instance. For `"use cache"`, the setting is `cacheHandlers`.
2. **Key for actions.** Values that an action closes over are encrypted with a key that is new for each build. If instances are built separately, set the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` for all.
3. **Build.** All instances must run the same build. Build once and start the same image many times.
4. **Uploads.** Files written to the local disk exist only on one instance and vanish with it. Use object storage.

### Old tabs after a deployment

A user opened the page yesterday. Today you deployed. A click asks for a JavaScript file or an action id of the old build, which is gone. This is **version skew**. Set `deploymentId` in the configuration to a value per release. Next.js then notices the difference and loads the full page instead of failing. In addition, keep the static files of the last releases on the CDN for some days.

Change the database in small steps that work with the old **and** the new code: first add a column, then use it, and remove the old one a release later. During a rolling update both versions run together.

### Health, shutdown, background work

Give the platform a light route such as `/api/health` that answers without the database, and one that checks dependencies for "ready". On a stop signal, the server should finish open requests, so allow it some seconds.

Work after the response, started with `after()`, is part of the process and is lost if the process is killed. Use a queue with its own worker for mails and payments. Regular jobs are started by a scheduler that calls a protected route or a script.

### Static export

`output: "export"` writes plain files into the folder `out`. Any web server can deliver them. Everything that needs a server is not available: actions, cookies, `proxy`, revalidation. Dynamic paths must all be listed by `generateStaticParams`.

### Exercise

After the move from one to three containers, users report: "I change my profile, and after a reload the old name comes back, sometimes." Explain the word "sometimes" and list the repairs.

### Solution

The load balancer sends each request to one of three containers. The action cleared the cache of one. A reload that hits another shows its old entry. The lasting repair is a shared cache handler with the memory cache of the instances switched off. Fixed assignment of a user to a container hides the problem for that user, but others still see old data. You should also ask whether a profile page belongs in a shared cache at all.

### Key points

- `standalone` plus a two-stage Dockerfile gives a small image. Copy `static` and `public` yourself.
- The proxy in front must not buffer and must pass on the host.
- Several instances need a shared cache, the same build and the same action key.
- Plan for old tabs and for two versions running at the same time.

### Questions

Question: Can you host Next.js without a special hosting service?
Answer: Yes. A Node.js server or container supports all features. You are then responsible for HTTPS, a CDN, a shared cache for several instances, updates and monitoring. A static export works on any web server but has no server features.

Question: The page in your Docker container has no styles and no images. What was forgotten?
Answer: The standalone output does not include the folders .next/static and public. They must be copied into the image next to the server, or be served by a CDN.

Question: What problems appear when you run several instances of a Next.js app?
Answer: Each instance has its own cache, so revalidation reaches only one. A shared cache handler solves this. All must run the same build with the same encryption key for actions, and uploads must go to shared storage.

Question: Streaming works on your computer but not in production. Where do you look?
Answer: At the parts in front of the server. A reverse proxy or CDN may collect the whole response before sending it. Switch off buffering for these responses, for example with the header X-Accel-Buffering: no for nginx, and check compression settings.

## Hardening a Next.js app
Next.js mixes server and browser code in one project, sometimes in neighboring lines. That is comfortable, and it creates its own kinds of mistakes. This lesson is a list of doors to check, with the reason for each.

### Data that leaves by accident

Each prop of a Client Component is in the payload, readable in the page source.

```tsx
// Not good: the full row travels to the browser
<ProfileCard user={user} />

// Good: only what is shown
<ProfileCard name={user.name} city={user.city} />
```

Return chosen fields from the data access layer, and the first form cannot happen. In addition, `import "server-only"` in all modules with secrets or queries stops wrong imports at build time.

Look into the page source of a signed-in page once per release and search for words such as `hash`, `token` and `email`. This simple test finds real leaks.

### Actions and handlers

Each exported function in a file with `"use server"` can be called from outside, also a helper that you exported without thinking. So keep helpers in other files, and export only real actions. Each one checks the user, the right for the record and the input.

Next.js compares `Origin` and `Host` for actions, which stops calls from other sites. **Route handlers have no such check.** If a handler changes data and trusts a cookie, check the `Origin` header yourself, or rely on `SameSite` cookies and never change anything with `GET`.

Limit how often costly endpoints can be called: sign-in, mail, search, anything that calls a paid service. A counter in the memory of one instance is not enough with several. Use a shared store or the service in front.

### Requests that your server makes

If a visitor can influence an address that your server loads, they can reach your internal network: `/api/preview?url=http://10.0.0.5/admin`. This is **server-side request forgery**. Accept only known hosts, and compare the parsed host, not the text.

```typescript
const ALLOWED = new Set(["img.example.com", "cdn.example.com"]);

function checkTarget(input: string): URL | null {
  if (!URL.canParse(input)) return null;
  const url = new URL(input);
  const safe =
    url.protocol === "https:" && ALLOWED.has(url.hostname) && url.port === "";
  return safe ? url : null;
}

for (const input of [
  "https://img.example.com/a.jpg",
  "https://img.example.com.evil.example/a.jpg",
  "https://img.example.com@10.0.0.5/",
  "http://img.example.com/a.jpg",
]) {
  console.log(checkTarget(input)?.pathname ?? "refused");
}
```

Output:
```text
/a.jpg
refused
refused
refused
```

The second would pass a check with `startsWith`, and the third too, since everything before `@` is a user name and not the host. Redirects can lead away from an allowed host, so use `redirect: "error"` in the `fetch`. The same thinking applies to `images.remotePatterns`: no pattern for all hosts.

Never pass a parameter of the visitor to `redirect()` unchecked. Accept only paths that begin with one slash and not with two.

### Content Security Policy

A policy that forbids unknown scripts makes injected code harmless. Next.js needs its own inline scripts, so a strict policy uses a **nonce**, a random value per request that you create in the proxy.

```typescript
// proxy.ts
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}
```

Next.js reads the nonce from the request header and puts it on its scripts. The price is high: a static page is made once and cannot contain a new value for each request, so all pages must be rendered dynamically. For many sites a simpler policy without nonce, set in `next.config.ts`, plus careful code is the better compromise. Test a policy first with `Content-Security-Policy-Report-Only`. In development you need `'unsafe-eval'` for scripts as well.

### Keep the framework current

Next.js is part of your attack surface. In 2025 there were two serious cases: middleware that could be skipped, in March, and in December a flaw in the protocol of React Server Components that let attackers run code on the server without signing in. Both hit apps whose own code was correct. Follow the security notices, be able to deploy an update within a day, and do not rely on one barrier.

### A short review list

1. Does each action and handler check user, right and input?
2. Do server modules import `server-only`?
3. Which props go to Client Components?
4. Are there secrets in variables with `NEXT_PUBLIC_`?
5. Do redirects, image hosts and outgoing requests accept only known targets?
6. Are session cookies `HttpOnly`, `Secure` and `SameSite`?
7. Are personal pages really uncached? Check the header `Cache-Control`.
8. Do error messages hide internals?

### Exercise

After the sign-in, the app calls `redirect(from)`, where `from` comes from the address. Write `safePath(from)`, which returns `/dashboard` for everything that does not stay on the site.

### Solution

```typescript
function safePath(from: string | null): string {
  const fallback = "/dashboard";
  if (!from || !from.startsWith("/")) return fallback;
  const base = "https://app.example.com";
  if (!URL.canParse(from, base)) return fallback;
  const url = new URL(from, base);
  return url.origin === base ? url.pathname + url.search : fallback;
}

console.log(safePath("/events?page=2"));
console.log(safePath("//evil.example/login"), safePath("/\\evil.example"));
console.log(safePath("https://evil.example"), safePath(null));
```

Output:
```text
/events?page=2
/dashboard /dashboard
/dashboard /dashboard
```

`//evil.example` is a full address without a protocol, and browsers treat a backslash like a slash. The URL parser knows both rules, so comparing the origin after parsing is safer than looking at characters.

### Key points

- Props of Client Components are public. Return only chosen fields from the server.
- Every exported action is an endpoint. Route handlers have no automatic origin check.
- Check targets of redirects and outgoing requests by their parsed host.
- A strict policy with nonces makes all pages dynamic.
- Update quickly. Correct code does not protect against flaws of the framework.

### Questions

Question: How can a Server Component leak private data?
Answer: By passing an object with more fields than needed to a Client Component. All props are serialized into the payload, which anyone can read in the page source. A data access layer that returns only chosen fields prevents this.

Question: Which CSRF protection do server actions and route handlers have?
Answer: Actions accept only POST and compare the Origin header with the host, and SameSite cookies help as well. Route handlers have no built-in check, so changing handlers that rely on cookies need an origin check or a token, and GET must never change data.

Question: Why does a Content Security Policy with nonces affect rendering?
Answer: The nonce must be new for each response, and it stands in the HTML. A static page is made once and shared, so it cannot contain a fresh value. All pages with such a policy must be rendered for each request.

Question: What is SSRF, and where can it occur in a Next.js app?
Answer: Server-side request forgery means that an attacker makes your server send requests, for example into the internal network. It can occur in handlers or actions that load an address from user input, in rewrites and with wide image patterns. Allow only known hosts after parsing the URL.

## Finding errors and watching production
An error on the server never shows up in the browser console of the visitor, and an error in the browser never shows up in your server log. This lesson shows where to look and how to be told before the users write to you.

### Where does the code run?

This is the first question for any bug.

| Kind of code | Output of `console.log` |
|---|---|
| Server Component, action, route handler, proxy | terminal or server log |
| Client Component on the first visit | server log **and** browser |
| Client Component after hydration, effects, handlers | browser |

If you see no output at all, the page may be static and was rendered during the build, or it came from a cache.

To stop at a line, start the development server with `npm run dev -- --inspect`, or in older versions with `NODE_OPTIONS=--inspect`, and connect the debugger of your editor or `chrome://inspect`. For browser code, use the developer tools as usual.

### Errors that everybody meets

| Message | Usual cause |
|---|---|
| hooks only work in a Client Component | `"use client"` is missing |
| Functions cannot be passed directly to Client Components | a function as a prop across the border |
| Hydration failed | server and browser rendered different output |
| `useSearchParams()` should be wrapped in a suspense boundary | missing `Suspense`, found by the build |
| Only plain objects can be passed to Client Components | class instance or database object as a prop |
| Dynamic server usage | a request value on a page that is forced to be static |
| Failed to find Server Action | an old tab after a deployment, or different builds |
| Module not found: `fs` | server code imported into client code |

For a hydration error, development shows the difference between the two outputs. Look for dates, random values and `window`, as in the React course.

### Logs that help

In production, write logs as JSON with one line per event, so that a tool can search them: time, level, route, id of the request, id of the user, message. Never log passwords, tokens or full forms. Give each request an id in the proxy, and write it into every line. Then you can find everything about one failed visit.

An error in a Server Component reaches the browser only with a **digest**, a short code. Show it on the error page. The visitor can tell you the code, and you find the full error in the log.

### instrumentation.ts

A file `instrumentation.ts` next to `app` runs once when a server starts, and can hear about every server error.

```typescript
// instrumentation.ts
import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./lib/tracing"); // starts OpenTelemetry, for example
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context
) => {
  const digest = (error as { digest?: string }).digest;
  console.error(
    JSON.stringify({
      level: "error",
      message: error instanceof Error ? error.message : String(error),
      digest,
      path: request.path,
      route: context.routePath,
      kind: context.routeType, // render, route, action or proxy
    })
  );
};
```

Next.js creates **spans** for OpenTelemetry, a common standard for traces: one for the request, one for rendering, one for each `fetch`. A trace shows as a picture which step took the time and which steps ran one after the other. It is the quickest way to see a waterfall.

For errors in the browser, `instrumentation-client.ts` runs before the app starts. You can register `window` listeners for `error` and `unhandledrejection` there, or start the client of an error service.

### Source maps

Code in production is shortened, and an error at `a.js:1:48213` helps nobody. Upload **source maps** to your error service during the build, so that it shows the original lines. By default Next.js does not publish browser source maps.

### What to watch

- the rate of errors by route, with an alarm for a sudden rise
- the time to answer: the median, and the slowest 5 percent
- Core Web Vitals of real visitors
- memory of the process; a steady climb means a leak, often a growing `Map` in a module
- one or two business numbers, such as sign-ups per hour. They notice problems that no technical measure sees.

Watch these most closely in the minutes after a deployment, and be able to go back to the last version quickly.

### Exercise

Users report "Something went wrong, code 1839201" on the account page. It works for you. Write down your steps.

### Solution

1. Search the server log for the digest `1839201`. It leads to the full error, the route and the time.
2. Use the request id in that line to collect all lines of this visit: user, version, outgoing requests.
3. Compare: does it hit certain users, one instance, or everyone since the last release?
4. Repeat it with the same data in a test environment. Accounts of users often have something that yours has not, such as an empty address.
5. Repair it, add a test with this data, and check that the number of these errors falls to zero.

If it is widespread and began with a release, go back to the last version first and search afterwards.

### Key points

- Ask first where the code runs, and look at the right output.
- The digest connects the page of the visitor with your server log.
- `instrumentation.ts` hears about server errors and starts tracing.
- Watch error rates, times, vitals and one business number, above all after a release.

### Questions

Question: A console.log in your page component does not appear in the browser. Why?
Answer: The page is a Server Component, so the output is in the terminal or server log. In production a static page may not run at all for a visit, because its stored output is sent.

Question: What is the digest of an error, and why does Next.js hide the message?
Answer: Messages of server errors could contain internals such as queries or paths, so production shows the visitor a general text. The digest is a code that appears on both sides, so you can find the full error in the log.

Question: What can you do with instrumentation.ts?
Answer: Its function register runs once at the start of a server, which is the place to set up tracing or check settings. The function onRequestError is called for errors in rendering, actions, route handlers and the proxy, so that you can report them centrally.

Question: How do you investigate a page that is slow only sometimes?
Answer: Look at traces of slow requests and compare them with fast ones. Common reasons are a missed cache, a cold start, a slow outside service without a time limit, or waiting for a free database connection. The median hides this, so watch the slowest 5 percent.
