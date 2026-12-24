---
title: The App Router from zero
level: basic
---

## What Next.js adds and your first project
React draws interfaces from components. It does not decide how addresses map to pages, how data gets from a database into a component, or how HTML reaches the browser quickly. **Next.js** is a framework around React that answers these questions. You write components in certain folders, and Next.js gives you routing, server rendering, data loading, caching, image handling and a production server.

This course assumes that you know React basics: components, props, state and events. The examples use TypeScript.

### What happens without it

A plain React app sends an empty page and a large script. The browser runs the script, asks an API for data, and only then shows something. Next.js runs your components on the server first. The visitor gets finished HTML, and a search engine can read it. The browser then loads JavaScript only for the parts that need to react to the user.

### Creating a project

```bash
npx create-next-app@latest event-app
cd event-app
npm run dev
```

The tool asks a few questions, for example about TypeScript and Tailwind CSS. The recommended answers are fine. The development server listens on `http://localhost:3000`.

```text
app/
  layout.tsx        the frame of every page, with <html> and <body>
  page.tsx          the page at the address /
  globals.css       styles for the whole site
public/             files served as they are, such as /logo.svg
next.config.ts      settings
package.json        commands and packages
```

### The first page

```tsx
// app/page.tsx
export default function HomePage() {
  const today = ["Pottery course", "City walk"];
  return (
    <main>
      <h1>Events near you</h1>
      <ul>
        {today.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </main>
  );
}
```

A page is a component with a **default export** in a file named `page.tsx`. Save it, and the browser updates without a reload. This is called Fast Refresh. It keeps the state of components where it can.

Look at the page source in the browser: the names stand in the HTML. The component ran on the server. If you add `console.log("hello")` to it, the text appears in the terminal, and in development Next.js also repeats it in the browser console with a label. In a component of this kind there is no `window` and no click handler. The fourth lesson of this chapter explains the difference.

### The root layout

```tsx
// app/layout.tsx
import type { ReactNode } from "react";
import "./globals.css";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>Event app</header>
        {children}
      </body>
    </html>
  );
}
```

The root layout is required. It is the only place for `html` and `body`. `children` is the present page.

### The commands

| Command | What it does |
|---|---|
| `npm run dev` | development server with quick updates and detailed errors |
| `npm run build` | makes the optimized production version in `.next` |
| `npm run start` | runs that version |
| `npm run lint` | checks the code, if you chose a linter |

Development and production differ. In development, each page is prepared when you open it, and little is cached. Speed and caching can only be judged after `build` and `start`. The end of the build prints a list of all routes and tells which are made in advance. Read it. It is the quickest way to notice a page that is not rendered the way you think.

### Two routers

Next.js has an older system, the **Pages Router**, in a folder named `pages`, and the present one, the **App Router**, in `app`. New projects use `app`. Both can exist in one project. Many articles and code bases still show the old one: you recognize it by `getServerSideProps` and `getStaticProps`. This course teaches the App Router, and one lesson compares the two.

### When not to use it

For a tool behind a login that needs no fast first view, a plain React app with a build tool is simpler to host, because it is only files. For a small site of texts without interaction, a generator for static pages can be enough. Next.js pays off when a site needs both content that appears fast and rich interaction.

### Exercise

Create a second page at `/about` that shows a heading and today's number of events, taken from an array in the same file. Then build the project and find the route in the list.

### Solution

```tsx
// app/about/page.tsx
const events = ["Pottery course", "City walk"];

export default function AboutPage() {
  return (
    <main>
      <h1>About us</h1>
      <p>We list {events.length} events today.</p>
    </main>
  );
}
```

The folder name gives the address, and the file name `page.tsx` makes it public. In the build output, `/about` is marked as static, since nothing in it depends on the visitor.

### Key points

- Next.js adds routing, server rendering, data loading and caching to React.
- A file `page.tsx` in a folder of `app` is a page, and the root layout holds `html` and `body`.
- Components run on the server by default, so their output is in the first HTML.
- Judge speed and caching only with `build` and `start`.

### Questions

Question: What does Next.js offer that React alone does not?
Answer: Routing based on files, rendering on the server or at build time, data loading in components, caching, server functions, and optimization of images, fonts and scripts. React only provides the component model and leaves these choices to you.

Question: What is the difference between npm run dev and npm run start?
Answer: dev compiles pages when they are opened, shows detailed errors and refreshes on changes. start runs the optimized result of npm run build. Performance and caching behave differently, so test them with a production build.

Question: How can you tell whether a project uses the App Router or the Pages Router?
Answer: The App Router has a folder app with page and layout files. The Pages Router has a folder pages, where each file is a route, and functions such as getServerSideProps. A project can contain both during a migration.

Question: When would you not choose Next.js?
Answer: For an internal tool behind a login where the first view is not critical, a client-side React app is easier to host. For a purely static text site, a simple static generator is enough. A framework with a server adds cost that must bring a benefit.

## Folders, dynamic segments and search parameters
In many frameworks you write a table of routes. In the App Router, the **folder structure is the table**. Each folder is one **segment** of the address, and a folder becomes a page when it holds a `page.tsx`.

```text
app/
  page.tsx                     /
  events/
    page.tsx                   /events
    event-card.tsx             not a page
    [slug]/
      page.tsx                 /events/pottery-course
  docs/
    [...path]/
      page.tsx                 /docs/a, /docs/a/b/c
  (marketing)/
    prices/
      page.tsx                 /prices
  _lib/
    format.ts                  never a route
```

Other files can lie next to a page without being public. This is good for components, tests and styles that belong to one route.

### The special folder names

| Name | Meaning |
|---|---|
| `[slug]` | any one segment, given to the page as a parameter |
| `[...path]` | one or more segments, as an array |
| `[[...path]]` | the same, but it also matches with none |
| `(group)` | orders files and shares a layout; not part of the address |
| `_private` | this folder and everything below it is never routed |

### Reading a parameter

```tsx
// app/events/[slug]/page.tsx
import { notFound } from "next/navigation";
import { getEvent } from "@/lib/events";

type Props = { params: Promise<{ slug: string }> };

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) notFound();
  return <h1>{event.title}</h1>;
}
```

`params` is a **promise**, so you must `await` it. Before version 15 it was a plain object, and you will see that in older code. The reason for the change: Next.js can prepare the parts of a page that do not need the parameters before a request arrives.

The page component is `async`. It waits for the data and then returns the JSX. `notFound()` stops the rendering and shows the nearest not-found page with the status 404. It throws internally, so no `return` is needed.

`@/` is a short name for the root of the project, set in `tsconfig.json`. It saves chains such as `../../../lib`.

A parameter is always a **string** that a visitor can choose freely. If you expect a number, convert it and check the result.

### Search parameters

The part of the address after `?` arrives in `searchParams`, also a promise. It is only given to pages, not to layouts.

```tsx
// app/events/page.tsx, for /events?city=pune&page=2
type Props = {
  searchParams: Promise<{ city?: string | string[]; page?: string }>;
};

export default async function EventsPage({ searchParams }: Props) {
  const { city, page } = await searchParams;
  const pageNumber = Math.max(1, Number(page) || 1);
  const cityName = Array.isArray(city) ? city[0] : city;
  return (
    <p>
      Page {pageNumber} {cityName && `for ${cityName}`}
    </p>
  );
}
```

If a name appears twice, as in `?city=pune&city=delhi`, you get an array. `Number(page) || 1` covers a missing value and nonsense such as `page=abc`.

Reading `searchParams` has a price. The values are known only when a request arrives, so this part cannot be prepared at build time. The lesson on rendering returns to this.

### Which route wins

If several folders could match, the more exact one wins: `events/new` before `events/[slug]`, and `[slug]` before `[...path]`. Two pages that lead to the same address, for example in two route groups, are an error.

### Typed props

Writing the types of `params` by hand repeats what the folders say. Since version 15.5, Next.js generates global helper types. With `PageProps<"/events/[slug]">` as the type of the props, the names come from the folders, and a renamed folder shows up as an error.

### Groups with their own layouts

`(marketing)` and `(app)` can each have a `layout.tsx`. The public pages then get a large header and the signed-in area a side bar, and neither name appears in the address.

### Exercise

You need these addresses: `/shop`, `/shop/tea`, `/shop/tea/green-1`, and a page for any deeper help path such as `/help/orders/return`. Draw the folders. Then write the page for a product that shows both parameters.

### Solution

```text
app/shop/page.tsx
app/shop/[category]/page.tsx
app/shop/[category]/[product]/page.tsx
app/help/[...path]/page.tsx
```

```tsx
// app/shop/[category]/[product]/page.tsx
type Props = { params: Promise<{ category: string; product: string }> };

export default async function ProductPage({ params }: Props) {
  const { category, product } = await params;
  return (
    <h1>
      {category}: {product}
    </h1>
  );
}
```

A page gets the parameters of all segments above it, so both values arrive in one object.

### Key points

- A folder is a segment, and `page.tsx` makes it a public page.
- `[name]` matches one segment, `[...name]` several, and `(name)` groups without changing the address.
- `params` and `searchParams` are promises and hold unchecked strings.
- `notFound()` shows the 404 page.

### Questions

Question: You put chart.tsx into app/reports. Is it reachable from the browser?
Answer: No. Only page and route files make a folder public. Other files can lie next to them, which is called colocation. A folder with an underscore in front is excluded from routing completely.

Question: What is the difference between [slug], [...slug] and [[...slug]]?
Answer: [slug] matches exactly one segment and gives a string. [...slug] matches one or more and gives an array. [[...slug]] also matches the address without any segment, where the value is undefined.

Question: What are route groups for?
Answer: A folder in parentheses organizes routes without adding a segment to the address. It lets different parts of a site have their own layouts, for example public pages and a signed-in area.

Question: Why must you await params?
Answer: In current versions params is a promise. Next.js can start rendering the parts that do not depend on it before the values are known. Older versions passed a plain object, so you may see code without await.

## Layouts, links and moving between pages
Pages of one area share a frame: a header, a side menu. If each page contained the frame itself, it would be built again on every change of page, and an open menu would close. A **layout** solves this.

```tsx
// app/dashboard/layout.tsx
import Link from "next/link";
import type { ReactNode } from "react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dashboard">
      <nav>
        <Link href="/dashboard/events">Events</Link>
        <Link href="/dashboard/guests">Guests</Link>
      </nav>
      <main>{children}</main>
    </div>
  );
}
```

A layout wraps all pages in its folder and below. Layouts nest: the root layout contains the dashboard layout, which contains the page. When the user goes from Events to Guests, only the page is replaced. The layout stays on the screen, keeps its state and **does not run again** on the server.

This last point has consequences. A layout does not get `searchParams`, and it must not be the only place that checks whether the user is signed in, since it is not run on each navigation.

If you need a fresh start on each navigation, for example for an entrance animation, name the file `template.tsx`. It looks like a layout, but gets a new instance each time.

### Link

`Link` renders an `a` element and changes the page without loading a new document. What travels is the **RSC payload**, a compact description of the new parts, and not a complete HTML page.

In production, `Link` also **prefetches**: when a link comes into view, Next.js loads the target in the background. Static pages are fetched whole. For dynamic pages, it loads the shared layouts and the loading state, if there is one. The click then feels immediate. For a page with hundreds of links you can switch it off with `prefetch={false}`.

Use a normal `a` for other sites and for downloads.

### Navigating in code

| Tool | Where | Use |
|---|---|---|
| `Link` | everywhere | something the user clicks |
| `redirect("/login")` | server components, actions, route handlers | send the user elsewhere |
| `useRouter().push("/x")` | client components | after something happened in code |
| `useRouter().refresh()` | client components | ask the server for new data of this page |

`redirect` throws internally to stop the work. If you call it inside `try`, your `catch` will swallow it. Call it after the `try` block.

In an App Router project, `useRouter` comes from `next/navigation`. The one from `next/router` belongs to the old router and fails here. This is a frequent import mistake.

### Marking the present link

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link href={href} aria-current={isActive ? "page" : undefined}>
      {label}
    </Link>
  );
}
```

A layout on the server does not know the present address, because it does not run again. So this small part is a Client Component. Hooks of the same kind are `useParams`, `useSearchParams` and `useSelectedLayoutSegment`.

A component that calls `useSearchParams` should stand inside a `Suspense` boundary. On a static page the values are unknown at build time, and without the boundary the production build stops with an error.

### Changing the query

```tsx
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function CityFilter({ cities }: { cities: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function choose(city: string) {
    const next = new URLSearchParams(searchParams);
    if (city) next.set("city", city);
    else next.delete("city");
    next.delete("page"); // a new filter starts at page 1
    router.replace(`${pathname}?${next}`, { scroll: false });
  }
  return (
    <select
      aria-label="City"
      value={searchParams.get("city") ?? ""}
      onChange={(event) => choose(event.target.value)}
    >
      <option value="">All cities</option>
      {cities.map((city) => (
        <option key={city}>{city}</option>
      ))}
    </select>
  );
}
```

The page on the server reads the same value from `searchParams` and loads the right events. The address is the only place where the filter lives, so a reload and a shared link work.

`replace` changes the present entry in the history, and `push` adds a new one. `scroll: false` keeps the page from jumping to the top.

### Exercise

The dashboard layout shows the text "Signed in as Ana". After signing out and in as another user with a client-side navigation, the old name remains. Explain it, and name a repair.

### Solution

The layout stays on the screen during navigation and is not run again, so it shows the output from the first visit. After the change of session, the stored output must be dropped. If you sign in and out through a server action that changes the cookie, Next.js refreshes the current route by itself. In other cases call `router.refresh()`. A full page load, for example with a normal form post, works as well.

### Key points

- A layout wraps the pages below it, stays during navigation and keeps its state.
- `Link` loads only what changes and prefetches in production.
- Use `redirect` on the server and `useRouter` from `next/navigation` in the browser.
- Keep filters in the address. The server page reads them from `searchParams`.

### Questions

Question: What is the difference between a layout and a template?
Answer: Both wrap the pages below them. A layout keeps its instance and state when the user moves between these pages. A template creates a new instance on each navigation, so state is reset and effects run again.

Question: What does prefetching do in Next.js?
Answer: In production, links that come into view load their target in the background. Static routes are loaded completely, dynamic ones up to their loading state. The navigation then feels instant. It can be switched off for a link with prefetch false.

Question: redirect does not work inside your try block. Why?
Answer: redirect stops the code by throwing a special error. A surrounding catch catches it like any other error. Call redirect after the try block, or throw it on if you recognize it.

Question: Why is checking the login in a layout not enough?
Answer: A layout is not run again when the user moves between its pages, and pages, route handlers and actions can be requested directly. The check belongs next to the data access, so that each request is covered.

## Server and Client Components in practice
In the App Router, every component is a **Server Component** unless you say otherwise. It runs on the server, can be `async`, can read a database, and none of its code goes to the browser. A **Client Component** can have state, effects and event handlers. Its code is sent to the browser. You make one with `"use client"` as the first line of a file.

```tsx
// app/events/[slug]/save-button.tsx
"use client";

import { useState } from "react";

export function SaveButton({ eventId }: { eventId: string }) {
  const [saved, setSaved] = useState(false);
  return (
    <button aria-pressed={saved} onClick={() => setSaved(!saved)}>
      {saved ? "Saved" : "Save"} event {eventId}
    </button>
  );
}
```

```tsx
// app/events/[slug]/page.tsx, a Server Component
import { notFound } from "next/navigation";
import { getEvent } from "@/lib/events";
import { SaveButton } from "./save-button";

type Props = { params: Promise<{ slug: string }> };

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) notFound();
  return (
    <article>
      <h1>{event.title}</h1>
      <p>{event.description}</p>
      <SaveButton eventId={event.id} />
    </article>
  );
}
```

The visitor downloads the code of the button and nothing of the page.

### Which one do I need?

| The component needs | Kind |
|---|---|
| data from a database or a secret key | Server |
| a large library only to produce output | Server |
| `useState`, `useEffect`, other client hooks | Client |
| `onClick`, `onChange` | Client |
| `window`, `localStorage`, geolocation | Client |
| only props and JSX | leave it without a directive |

### The directive marks a border

`"use client"` covers the file **and everything it imports**. So you write it once at the entrance, and the components behind it need no line of their own. Put it at the leaves of the tree. If you put it at the top of a page because one button needs a click, the whole page with its libraries goes to the browser, and the page can no longer be `async`.

The name does not mean "only in the browser". On the first visit, Client Components run on the server too, to produce the HTML. So `window` at the top level of the file or during rendering fails with "window is not defined". Use it in effects and handlers.

### Passing data across

Props from server to client must be **serializable**: text, numbers, booleans, `null`, plain objects, arrays, dates, `Map` and `Set`, promises and JSX. Functions cannot pass, except server actions. An instance of a class, such as some results of database libraries, gives an error. Turn it into a plain object.

And everything that crosses can be read by the visitor. Pass `eventId`, not the whole event with the organizer's phone number.

### Server content inside client components

A Client Component must not import a Server Component, but it can receive one as `children`.

```tsx
// app/layout.tsx
import type { ReactNode } from "react";
import { ThemeProvider } from "./theme-provider"; // "use client"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
```

Context needs a Client Component, because Server Components have no context. The pages inside `ThemeProvider` remain Server Components. They are rendered on the server and handed in as finished output.

### Libraries without the directive

An older package may use `useState` without saying `"use client"`. If you import it in a Server Component, you get an error that tells you that this hook works only in a Client Component. Make a small file of your own:

```tsx
"use client";

export { Carousel } from "some-carousel";
```

### Keeping server code on the server

A file that reads a secret could be imported by a Client Component by mistake. Environment variables without the prefix `NEXT_PUBLIC_` are then `undefined` in the browser, but the logic still leaks. Protect such files with the package `server-only`:

```tsx
import "server-only";

export async function getRevenue() {
  const response = await fetch("https://api.example.com/revenue", {
    headers: { Authorization: `Bearer ${process.env.API_KEY}` },
  });
  if (!response.ok) throw new Error("Could not load the revenue");
  return response.json();
}
```

An import from client code now stops the build.

### Exercise

This page works, but it sends 300 kilobytes of JavaScript. Say what to change: `"use client"` stands at the top of `page.tsx`. The page loads an article in an effect, turns Markdown into HTML with a large library, and has a button that copies the link.

### Solution

Remove the directive from the page and make it `async`. It loads the article directly and runs the Markdown library on the server, so neither the effect nor the library reaches the browser. Only the button moves into its own file `copy-link.tsx` with `"use client"`. The text is now also in the first HTML.

### Key points

- Components are Server Components by default. Add `"use client"` for state, effects and events.
- The directive covers a file with all its imports, so place it as low as possible.
- Client Components also run on the server for the first HTML.
- Props across the border are serialized and visible to the visitor.
- Pass server content through client components as `children`.

### Questions

Question: Why should "use client" not stand at the top of a page?
Answer: The page and everything it imports would go to the browser, which makes the download larger. The page also loses direct data access and async. Move the interactive part into a small component and mark only that file.

Question: You get "window is not defined" in a Client Component. How is this possible?
Answer: Client Components are also rendered on the server for the first HTML, and there is no window there. Read it in an effect or an event handler, or load the component only in the browser with next/dynamic and ssr set to false inside a Client Component.

Question: How do you use a context provider in the App Router?
Answer: Write the provider as a Client Component that takes children, and render it in a layout. The children stay Server Components, since they are passed in and not imported. Place the provider as deep as possible, so that more of the page stays static.

Question: What does the package server-only do?
Answer: A module that imports it cannot be used by client code. If a Client Component imports the module, the build fails. This protects secrets and server logic from reaching the browser by mistake.
