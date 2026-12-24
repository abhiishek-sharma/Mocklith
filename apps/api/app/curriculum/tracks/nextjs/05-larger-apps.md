---
title: Building larger apps
level: intermediate
---

## Project structure, settings and environment variables
A small project can keep everything in `app`. With thirty pages you need an order, and with three environments you need settings that differ. This lesson gives you both.

### A structure that lasts

```text
app/                    routes only: pages, layouts, route handlers
  (site)/               public pages
  (account)/            signed-in area with its own layout
features/
  events/
    event-card.tsx
    actions.ts          server actions of this feature
    queries.ts          reads, with access checks
    rules.ts            pure functions, easy to test
  tickets/
components/             shared parts: button, dialog
lib/
  db.ts                 database client
  session.ts
  env.ts                checked settings
proxy.ts
next.config.ts
```

Files in `app` stay thin. They read `params`, call a function and return components. Business rules live in `features`, where tests can reach them without a server. If you like, put `app` into a folder `src`. Next.js supports that.

Mark server files with `import "server-only"`. In a project with many people, this is worth more than a rule in a document.

### Environment variables

Values that differ between places, or that are secret, come from the environment. In development, Next.js reads them from files.

| File | Use | In Git? |
|---|---|---|
| `.env` | defaults for all | yes, without secrets |
| `.env.local` | your computer, secrets | no |
| `.env.development`, `.env.production` | defaults per mode | yes, without secrets |

A variable that is already set in the system wins over the files. So the hosting service can set the real values.

There are two classes of variables.

- `DATABASE_URL` exists only on the server. In browser code it is `undefined`.
- `NEXT_PUBLIC_SITE_NAME` is **written into the JavaScript** during the build, and everybody can read it.

The second kind has a trap. It is fixed at build time. If you build one image and run it in test and production, both have the value of the build. For values that differ per environment, read a normal variable on the server while a request is rendered, and pass it to the client as a prop.

Another trap: only the full name is replaced. `process.env[name]` with a variable does not work in the browser.

Check settings once at the start, so that a missing one is found during the deployment and not by a visitor:

```typescript
type Settings = { databaseUrl: string; mailFrom: string; port: number };

function readSettings(env: Record<string, string | undefined>): Settings {
  const missing = ["DATABASE_URL", "MAIL_FROM"].filter((key) => !env[key]);
  if (missing.length > 0) throw new Error(`Missing: ${missing.join(", ")}`);
  const port = Number(env.PORT ?? "3000");
  if (!Number.isInteger(port)) throw new Error("PORT must be a number");
  return { databaseUrl: env.DATABASE_URL!, mailFrom: env.MAIL_FROM!, port };
}

console.log(readSettings({ DATABASE_URL: "db://x", MAIL_FROM: "a@example.com" }));
try {
  readSettings({ DATABASE_URL: "db://x" });
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
{ databaseUrl: 'db://x', mailFrom: 'a@example.com', port: 3000 }
Missing: MAIL_FROM
```

### next.config.ts

The file configures the build and the server. A selection of useful settings:

| Setting | Purpose |
|---|---|
| `images.remotePatterns` | allowed image servers |
| `redirects`, `rewrites`, `headers` | fixed routing rules |
| `output: "standalone"` | small folder for containers |
| `output: "export"` | plain files without a server |
| `cacheComponents` | the newer cache model |
| `reactCompiler` | automatic memoization |
| `typedRoutes` | errors for links to routes that do not exist |
| `serverExternalPackages` | packages that must not be bundled |

A change to this file needs a restart of the development server.

### Bundler

Since version 16, **Turbopack** is the default for development and build. It is written in Rust and much faster than webpack. If your project has its own webpack settings, the build stops and asks for a decision. Move the rules to the `turbopack` setting, or keep webpack with `next build --webpack` for now.

### Monorepos

If several apps share code, put them into one repository with workspaces, for example `apps/web`, `apps/admin` and `packages/ui`. For packages that are not compiled in advance, list them in `transpilePackages`.

### Exercise

The address of an API is `https://test-api.example.com` in the test environment and `https://api.example.com` in production. The team builds one container image and uses `NEXT_PUBLIC_API_URL`. The production site calls the test API. Explain and repair.

### Solution

The image was built with the test value, and `NEXT_PUBLIC_` variables are copied into the browser files at that moment. Setting another value when the container starts changes nothing. Rename it to `API_URL` and read it on the server during a request. If the browser really needs it, a Server Component passes it as a prop to the Client Component. Make sure that this part is rendered per request, for example with `await connection()`, because a static page would freeze the build value again.

### Key points

- Keep `app` thin, and put rules, queries and actions into features.
- Variables with `NEXT_PUBLIC_` are public and fixed at build time.
- Check all settings when the server starts.
- `next.config.ts` holds image sources, redirects, headers and output mode.

### Questions

Question: What is the difference between DATABASE_URL and NEXT_PUBLIC_API_URL in Next.js?
Answer: The first is available only in server code. The second is replaced by its value during the build and becomes part of the browser files, so everybody can read it, and it cannot change afterwards without a new build.

Question: How do you use one build for several environments?
Answer: Do not use NEXT_PUBLIC_ variables for values that differ. Read normal environment variables on the server while rendering a request, and pass what the browser needs as props. Then the same image takes its settings from the environment in which it runs.

Question: Where do you put business logic in a Next.js project?
Answer: Outside of app, in feature folders or a lib. Pages, server actions and route handlers call the same functions. Pure rules can then be tested without a server, and access checks are in one place.

Question: What does output: "standalone" do?
Answer: The build creates a folder with the server and only those packages that are really used. It makes container images much smaller. The folders public and .next/static must be copied next to it.

## Parallel and intercepting routes
Some screens do not fit the picture of "one address, one page". A dashboard shows two independent areas. A photo opens in a dialog over the list, but a link to the same photo shows a full page. The App Router has two features for this. You will not need them often, but interviewers like to ask.

### Parallel routes: several slots

A folder that starts with `@` is a **slot**. It is not part of the address. The layout beside it gets each slot as a prop, next to `children`.

```text
app/dashboard/
  layout.tsx
  page.tsx              children
  default.tsx
  @sales/
    page.tsx
    loading.tsx
    error.tsx
    default.tsx
  @team/
    page.tsx
    default.tsx
```

```tsx
// app/dashboard/layout.tsx
import type { ReactNode } from "react";

type Props = { children: ReactNode; sales: ReactNode; team: ReactNode };

export default function DashboardLayout({ children, sales, team }: Props) {
  return (
    <>
      {children}
      <div className="columns">
        {sales}
        {team}
      </div>
    </>
  );
}
```

What is the gain over two components? Each slot has its own loading and error file, and its own navigation. If the sales fail, the team is still visible. A slot can also have subpages, so that `/dashboard/history` changes only one area.

The layout can also decide which slot to show, for example `role === "admin" ? admin : member`.

### default.tsx

When the user moves with a link, Next.js keeps showing the last content of a slot that has no page for the new address. After a **full reload** it cannot know what was there. Then it uses `default.tsx`. If the file is missing, older versions show a 404 page, and since version 16 the build fails. Give each slot a `default.tsx`. It often just returns `null`.

### Intercepting routes: a dialog with an address

You know this from photo sites. A click on a picture opens it over the list, and the address changes. If you send this address to someone, they see the full page with the picture. An **intercepting route** catches the navigation inside the app and shows something else for the same address.

```text
app/
  layout.tsx            renders children and modal
  @modal/
    (.)photos/[id]/
      page.tsx          the photo in a dialog
    default.tsx         returns null
  photos/[id]/
    page.tsx            the full page
  page.tsx              the list
```

The marks say from where the route is caught. They count **route segments**, not folders, and slots do not count.

| Mark | Catches a route |
|---|---|
| `(.)` | on the same level |
| `(..)` | one level up |
| `(..)(..)` | two levels up |
| `(...)` | from the root `app` |

```tsx
// app/@modal/(.)photos/[id]/page.tsx
import { PhotoDialog } from "./photo-dialog";
import { getPhoto } from "@/features/photos/queries";

type Props = { params: Promise<{ id: string }> };

export default async function PhotoModal({ params }: Props) {
  const { id } = await params;
  const photo = await getPhoto(id);
  return <PhotoDialog src={photo.url} alt={photo.alt} />;
}
```

```tsx
// app/@modal/(.)photos/[id]/photo-dialog.tsx
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export function PhotoDialog({ src, alt }: { src: string; alt: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={alt}
      onCancel={(event) => {
        event.preventDefault();
        router.back();
      }}
    >
      <img src={src} alt={alt} />
      <button onClick={() => router.back()}>Close</button>
    </dialog>
  );
}
```

Closing means going back in the history. So the Back button of the browser closes the dialog too, as users expect. The content of the photo should be one component that both the dialog and the full page use.

If the dialog stays open after a link to another page, the slot has no match there and keeps its last content. Add a catch-all page in the slot, `@modal/[...rest]/page.tsx`, that returns `null`. It does not match the start page `/`, so add `@modal/page.tsx` with `null` as well.

### Do you need them?

For a dialog that does not need an address, such as "Really delete?", use state in a Client Component. For two areas of a page that only load separately, two components with `Suspense` are enough. Take slots when areas need their own navigation or error handling, and interception when a dialog should be shareable as a link.

### Exercise

A shop has a login page at `/login`. When a user clicks "Sign in" anywhere, it should appear as a dialog, but a direct visit shows the page. Draw the files.

### Solution

```text
app/
  layout.tsx                  shows {children} and {auth}
  @auth/
    default.tsx               returns null
    page.tsx                  returns null, for the start page
    [...rest]/page.tsx        returns null, closes on other pages
    (.)login/page.tsx         dialog with <LoginForm />
  login/page.tsx              page with <LoginForm />
```

`(.)` is right, because the slot `@auth` is not a segment, so `login` is on the same level. Both use the same form, so there is only one place for its logic.

### Key points

- `@name` is a slot. The layout receives it as a prop, and it has its own loading, error and navigation.
- Each slot needs a `default.tsx` for full page loads.
- `(.)`, `(..)` and `(...)` catch a navigation inside the app and show another view for the same address.
- Most dialogs need neither. Use them when the state must be in the address.

### Questions

Question: What are parallel routes, and when are they useful?
Answer: They let a layout show several pages at once in named slots, folders that start with @. Each slot loads, fails and navigates independently. This fits dashboards with separate areas, or a dialog slot beside the normal page.

Question: How do you build a modal that has its own address?
Answer: With an intercepting route in a slot. A click inside the app is caught and shows the content in a dialog in the slot, while the page below stays. Opening the same address directly renders the normal page. Closing calls router.back().

Question: After a reload of a page with slots, users see a 404. What is missing?
Answer: A default.tsx for a slot that has no page for this address. During client navigation Next.js keeps the old content, but after a reload it needs the default file. Since version 16 the build reports the missing file.

Question: Does (..) count folders or segments?
Answer: Segments of the address. Slots such as @modal and route groups in parentheses are not segments, so they are not counted when you choose the mark.

## Testing a Next.js app
A Next.js app runs in two worlds, and some parts exist only in a running server. So you need several kinds of tests. The question is always: what is the cheapest test that would find this mistake?

| Part | Test with |
|---|---|
| rules, formatting, validation | unit tests, no Next.js at all |
| Client Components | Vitest or Jest with React Testing Library |
| route handlers, server actions | call the function in a unit test |
| async Server Components, routing, caching, cookies | a real browser with Playwright |

### Rules first

Everything that is a plain function can be tested in milliseconds. This is the reward for thin pages: if the rule "a user may cancel up to 24 hours before the start" is a function that takes two dates, ten tests cost nothing.

### Setup

```typescript
// vitest.config.ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": new URL(".", import.meta.url).pathname } },
  test: { environment: "jsdom", setupFiles: ["./vitest.setup.ts"] },
});
```

Jest works too. `next/jest` prepares its configuration.

### Client Components

They are tested like in any React project. Hooks of `next/navigation` need a replacement, since there is no router in the test.

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { CityFilter } from "./city-filter";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  usePathname: () => "/events",
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams("page=3"),
}));

test("choosing a city starts again at page 1", async () => {
  render(<CityFilter cities={["Pune", "Delhi"]} />);
  await userEvent.selectOptions(screen.getByLabelText("City"), "Pune");
  expect(replace).toHaveBeenCalledWith("/events?city=Pune", { scroll: false });
});
```

`vi.mock` is moved to the top of the file before the imports run. `vi.hoisted` creates the function early enough for that.

### Route handlers and actions

Both are functions with standard inputs, so call them.

```typescript
import { expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
import { revalidateTag } from "next/cache";
import { POST } from "./route";

function call(body: unknown, secret: string) {
  return POST(
    new Request("http://localhost/api/content-changed", {
      method: "POST",
      headers: { "x-webhook-secret": secret },
      body: JSON.stringify(body),
    })
  );
}

test("refuses a wrong secret and clears nothing", async () => {
  vi.stubEnv("CONTENT_WEBHOOK_SECRET", "right");
  const response = await call({ articleId: 7 }, "wrong");
  expect(response.status).toBe(401);
  expect(revalidateTag).not.toHaveBeenCalled();
});
```

Replace `server-only`, because it throws outside of a server build. For an action, replace `@/lib/session` so that `requireUser` returns the user you want. The most valuable test of an action is: **a stranger gets nothing**.

Do not replace the database with a pretend object that always answers what you expect. Use a real test database, for example in a container, and roll back or clean after each test. Then the queries are tested as well.

### The whole app

Async Server Components are not supported by the usual component test tools. Test them, together with routing, cookies and caching, in a browser against a **production build**. The development server caches differently.

```typescript
// e2e/signup.spec.ts
import { expect, test } from "@playwright/test";

test("a visitor signs up for an event", async ({ page }) => {
  await page.goto("/events/pottery-course");
  await expect(page.getByText("5 seats left")).toBeVisible();

  await page.getByLabel("Name").fill("Mina");
  await page.getByLabel("Email").fill("mina@example.com");
  await page.getByRole("button", { name: "Sign up" }).click();

  await expect(page.getByRole("status")).toHaveText("You are on the list");
  await expect(page.getByText("4 seats left")).toBeVisible();
});
```

The last line tests something that no unit test sees: the cache was cleared after the action. In the configuration, `webServer: { command: "npm run build && npm run start", url: "http://localhost:3000" }` starts the app for the tests.

Prepare data through the database and not through the interface, and sign in once and store the state, so that tests stay fast. Playwright waits by itself until an expectation is met. Never add fixed waiting times.

### In the pipeline

Type check, lint and unit tests run on each push, and take a minute. The build must succeed, because it finds mistakes that development does not show: missing `Suspense` around `useSearchParams`, wrong exports, pages that fail while prerendering. A few browser tests follow. Many teams run them against a preview deployment.

### Exercise

List one test each that would find these mistakes: seats can become negative; the sign-up form loses the typed text after an error; the event page shows an old number of seats after a sign-up.

### Solution

1. A test of the data function against a real database: fill the last seat, sign up once more, expect a refusal and an unchanged count. Do it also with two calls at the same time.
2. A component test: the replaced action returns an error with the values, and the field still contains the text.
3. A browser test on a production build that signs up and reads the number on the page, since only the running server has the cache.

### Key points

- Put rules into plain functions and test them there.
- Route handlers and actions are functions. Call them with real `Request` and `FormData` objects.
- Test async Server Components, routing and caching with a browser on a production build.
- Always test that strangers are refused.

### Questions

Question: How do you test an async Server Component?
Answer: Common component test tools do not support them well. Move the logic into plain functions with unit tests, and check the component itself in an end-to-end test with a browser. For a simple one, you can await the function and render its result, but nested async children will not work.

Question: Why should end-to-end tests run against a production build?
Answer: Development renders pages on each request, compiles on demand and caches little. Mistakes with static rendering, caching and prerendering appear only in the built version, and those are typical for Next.js.

Question: How do you unit test a server action?
Answer: Import it and call it with a FormData object. Replace the session function to act as different users, and next/cache or next/navigation to watch calls. Check refused users, wrong input and the success path, best with a real test database.

Question: Your component test fails with an error about a missing app router. What do you do?
Answer: The component uses hooks from next/navigation, and there is no router in the test. Mock the module and return a pathname, search params and a router with spies, or pass the needed values as props and test the inner component.

## The Pages Router and moving to the App Router
Next.js existed for years before the App Router. Many companies still run the older **Pages Router**, and job interviews ask about it. You should be able to read it and know how to move a project step by step.

### How it works

Each file in the folder `pages` is a route: `pages/index.tsx`, `pages/events/[slug].tsx`. All components are Client Components in today's words: they are rendered on the server for the first HTML, and their code is sent to the browser and hydrated. Data can only be loaded at the top, in special functions that the page file exports.

```tsx
// pages/events/[slug].tsx
import type { GetServerSideProps } from "next";

type Props = { title: string };

export const getServerSideProps: GetServerSideProps<Props> = async (context) => {
  const event = await getEvent(String(context.params?.slug));
  if (!event) return { notFound: true };
  return { props: { title: event.title } };
};

export default function EventPage({ title }: Props) {
  return <h1>{title}</h1>;
}
```

| Function | Runs | Same idea in the App Router |
|---|---|---|
| `getServerSideProps` | for each request | dynamic Server Component |
| `getStaticProps` | at build time | static Server Component |
| `getStaticProps` with `revalidate` | build, then renewed | `revalidate` or `cacheLife` |
| `getStaticPaths` | build, lists the paths | `generateStaticParams` |
| `getInitialProps` | server and browser | none, avoid it |

These functions run only on the server, and their code is removed from the browser files. But everything in `props` is sent to the browser as JSON, also what the page does not show.

`getStaticPaths` has the option `fallback`. `false` gives a 404 for unknown paths, `true` shows a loading state while the page is made, and `"blocking"` waits for it.

### Other files

| Pages Router | App Router |
|---|---|
| `_app.tsx` wraps all pages | `layout.tsx` |
| `_document.tsx` has `html` and `body` | root `layout.tsx` |
| `_error.tsx`, `404.tsx` | `error.tsx`, `not-found.tsx` |
| `pages/api/events.ts` | `app/api/events/route.ts` |
| `next/head` | `metadata` |
| `next/router` | `next/navigation` |

An API route there has another form: a function with `req` and `res` as in Node.js, `res.status(200).json(data)`, instead of the standard `Request` and `Response`.

### What the App Router improves

- Any component can load data, not only the page.
- Server Components send no code for parts that only show something.
- Layouts nest and stay during navigation.
- Parts of a page stream in, where `getServerSideProps` had to finish completely before anything was sent.
- Server actions replace many small API routes.

The price is a second kind of component, a more complex cache and more rules to learn. The Pages Router is still supported, and a stable app does not have to move at once.

### Moving step by step

Both folders work together in one project. A route may exist in only one of them. So you can move one route at a time.

1. Update Next.js and React while still using `pages`, and repair what breaks. The tool `npx @next/codemod` changes much of the code automatically.
2. Create `app/layout.tsx` with what `_app` and `_document` do. Providers go into a Client Component.
3. Choose a simple page first. Move its component into a file with `"use client"` without changes. Then write a small `page.tsx` that loads the data and passes it as props.
4. Replace `useRouter` from `next/router` with the hooks of `next/navigation`.
5. Now take the Client Component apart, and move back to the server what needs no interaction. This is the step with the real gain.
6. Turn API routes that only served your own forms into actions. Keep those that others use.

A navigation between a page of the old and one of the new router is a full page load, and state in memory is lost. So move areas that belong together at the same time, and keep shared state, such as a cart, in a cookie or on the server.

```tsx
// app/events/[slug]/page.tsx, after step 3
import { notFound } from "next/navigation";
import { EventView } from "./event-view"; // the old component

type Props = { params: Promise<{ slug: string }> };

export default async function Page({ params }: Props) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();
  return <EventView title={event.title} />;
}
```

### Watch the caching

`getServerSideProps` always ran per request. The new page above is static in the classic model if it uses only a database and `params`. Without a decision, it would show old data. Add `await connection()`, a revalidation time or tags. This is the most common mistake in such moves.

### Exercise

A page has `getStaticProps` with `revalidate: 600` and `getStaticPaths` with 50 paths and `fallback: "blocking"`. Write the matching exports for the App Router in the classic model.

### Solution

```tsx
export const revalidate = 600;

export async function generateStaticParams() {
  const slugs: string[] = await getTopSlugs(50);
  return slugs.map((slug) => ({ slug }));
}
```

Unknown paths are rendered on their first visit and then stored, which is the default and equals `"blocking"`. For `fallback: false`, you would add `export const dynamicParams = false`.

### Key points

- In the Pages Router, files are routes, and only pages load data, through special functions.
- `getServerSideProps` is dynamic rendering, and `getStaticProps` with `getStaticPaths` is static rendering.
- Both routers can live in one project, so move route by route.
- After a move, decide about caching on purpose.

### Questions

Question: What is the difference between getServerSideProps and getStaticProps?
Answer: getServerSideProps runs for each request and can use cookies and headers, so the page is always fresh but slower. getStaticProps runs at build time, and with revalidate again in the background, so the page is served from a store and the same for all.

Question: How would you migrate a large project from the Pages Router to the App Router?
Answer: Gradually, with both folders side by side. First update the versions, then create the root layout, then move one route after the other: keep the old component as a Client Component, load its data in a small server page, and take it apart later. Tests of the main paths accompany each step.

Question: What are the advantages of the App Router?
Answer: Server Components reduce the JavaScript in the browser, data can be loaded in any component, layouts nest and persist, slow parts can be streamed, and server actions simplify changes. The cost is a more complex model for caching and for the border between server and client.

Question: After moving a page from getServerSideProps, it shows old data. Why?
Answer: The new page uses no request data, so Next.js renders it once at build time. getServerSideProps always ran per request. Mark the page as dynamic with connection(), or choose a revalidation time or tags.
