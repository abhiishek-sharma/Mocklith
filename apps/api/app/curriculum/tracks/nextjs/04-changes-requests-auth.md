---
title: Changes, requests and sign-in
level: intermediate
---

## Server actions and forms
To change data, the browser must reach your server. A **server action** is an async function that runs on the server and that a form or a Client Component can call. Next.js creates the request for you. You mark such functions with `"use server"`, best at the top of a file of their own.

```tsx
// app/events/new/actions.ts
"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { createEvent } from "@/lib/events";
import { requireUser } from "@/lib/session";

export type FormState = {
  errors: { title?: string; seats?: string };
  values: { title: string; seats: string };
};

export async function addEvent(
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  const seats = String(formData.get("seats") ?? "");
  const count = Number(seats);

  const errors: FormState["errors"] = {};
  if (title.length < 3 || title.length > 80) {
    errors.title = "Use 3 to 80 characters";
  }
  if (!Number.isInteger(count) || count < 1 || count > 500) {
    errors.seats = "Enter a number from 1 to 500";
  }
  if (Object.keys(errors).length > 0) {
    return { errors, values: { title, seats } };
  }

  const slug = await createEvent({ title, seats: count, ownerId: user.id });
  updateTag("events");
  redirect(`/events/${slug}`);
}
```

Read it from top to bottom, because every good action has these steps: **who is it, is the input valid, do it, clear the cache, tell the user**. `redirect` stands at the end and outside of any `try`, because it works by throwing.

In a real project, a schema library such as Zod replaces the checks by hand and gives you the types.

### The form

```tsx
// app/events/new/event-form.tsx
"use client";

import { useActionState } from "react";
import { addEvent, type FormState } from "./actions";

const start: FormState = { errors: {}, values: { title: "", seats: "" } };

export function EventForm() {
  const [state, action, isPending] = useActionState(addEvent, start);
  return (
    <form action={action}>
      <label>
        Title
        <input name="title" defaultValue={state.values.title} />
      </label>
      {state.errors.title && <p role="alert">{state.errors.title}</p>}
      <label>
        Seats
        <input name="seats" type="number" defaultValue={state.values.seats} />
      </label>
      {state.errors.seats && <p role="alert">{state.errors.seats}</p>}
      <button disabled={isPending}>{isPending ? "Saving" : "Save"}</button>
    </form>
  );
}
```

React resets the fields after an action, so the action returns the typed values together with the errors. The form also works before the JavaScript has loaded, because it is a real form with a real address.

A Server Component can use an action too: `<form action={deleteEvent}>`. For additional values, use `bind`: `action={deleteEvent.bind(null, event.id)}`.

### An action is a public endpoint

Anyone can send a request to your action, with any values, without your page. This is so important that every review should look for it.

- Read the user from the session, never from an argument.
- Check that this user may change **this** record.
- Check every value. TypeScript types are gone at run time.
- Return only what the page needs.

Next.js adds some protection. It accepts actions only as POST, compares the `Origin` with the host to stop calls from other sites, uses ids that are hard to guess, and removes unused actions from the build. None of this answers whether the user may do it.

An action may also be called from an old browser tab after you deployed a new version. Then its id may no longer exist, and the call fails. The lesson on deployment returns to this.

### Calling an action from a button

```tsx
"use client";

import { useTransition } from "react";
import { cancelTicket } from "./actions";

export function CancelButton({ ticketId }: { ticketId: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <button
      disabled={isPending}
      onClick={() => startTransition(() => cancelTicket(ticketId))}
    >
      Cancel ticket
    </button>
  );
}
```

### After the change

`updateTag`, `revalidatePath` or `refresh` make the server render the current page again, and the new output returns **in the same response** as the result of the action. If you change data and call none of them, the page keeps the old values.

### Limits

- Actions of one browser tab run one after the other. They are not made for loading data in parallel.
- The body is limited to 1 MB by default. For large files, let the browser upload directly to a storage service with a signed address, and send only the reference to your action.
- Work that may take longer than the answer, such as sending mail, can run in `after()` from `next/server`, which executes after the response is sent. For work that must not be lost, use a queue.

### Exercise

Write the action `deleteEvent(eventId)`. Only the owner may delete. It should not tell strangers whether an event exists.

### Solution

```tsx
"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function deleteEvent(eventId: string) {
  const user = await requireUser();
  const result = await db.event.deleteMany({
    where: { id: String(eventId), ownerId: user.id },
  });
  if (result.count === 0) return { error: "Event not found" };
  updateTag("events");
  return { error: null };
}
```

The owner is part of the condition of the query, so check and deletion are one step. A stranger and a wrong id get the same answer.

### Key points

- An action checks the user, checks the input, changes the data, clears the cache and answers.
- `useActionState` connects it to a form and gives errors and a pending flag.
- Every action is a public endpoint.
- Without `updateTag`, `revalidatePath` or `refresh`, the page keeps showing old data.

### Questions

Question: What does a safe server action do before it writes to the database?
Answer: It reads the session to know who calls, validates all arguments at run time, and checks that this user has the right to change this record, ideally as part of the query itself. Hidden buttons and TypeScript types do not protect anything.

Question: How do you show validation errors from a server action?
Answer: Return them as a value and connect the form with useActionState, which gives the last returned state and a pending flag. Return the typed values too and use them as defaultValue, because React resets the form after the action.

Question: You saved a change with a server action, but the list on the page is old. What is missing?
Answer: The action must tell Next.js that data changed, with updateTag for tagged data, revalidatePath for a route, or refresh for uncached data on the current page. The new output then comes back with the response of the action.

Question: When would you use a route handler instead of a server action?
Answer: When the caller is not your own React interface, such as a phone app, a webhook or a partner, when you need full control of status codes and headers, or when a GET response should be cached. Actions are for changes started by your own pages.

## Route handlers: building HTTP endpoints
A **route handler** is a function that answers an HTTP request with anything you like: JSON, a file, a stream. You put it into a file named `route.ts`, in any folder of `app`, and export functions with the names of HTTP methods.

```typescript
// app/api/events/route.ts
import { NextRequest } from "next/server";
import { searchEvents, createEvent } from "@/lib/events";
import { getUserFromToken } from "@/lib/api-auth";

export async function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get("q") ?? "";
  const events = await searchEvents(text.slice(0, 100));
  return Response.json(events);
}

export async function POST(request: NextRequest) {
  const user = await getUserFromToken(request.headers.get("authorization"));
  if (!user) return Response.json({ error: "Sign in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (typeof body?.title !== "string" || body.title.trim().length < 3) {
    return Response.json({ error: "Title is too short" }, { status: 400 });
  }
  const event = await createEvent({ title: body.title.trim(), ownerId: user.id });
  return Response.json(event, { status: 201 });
}
```

`Request` and `Response` are the standard objects of the web platform, the same as in the browser. `NextRequest` adds comfort, such as `nextUrl` and `cookies`. A method that you do not export is answered with 405. A folder cannot have both `page.tsx` and `route.ts`, because both would answer the same address.

The body can be broken or missing. `request.json()` then throws, and without the `catch` the client would get a status 500 for its own mistake.

### Parameters, cookies, headers

```typescript
// app/api/events/[id]/route.ts
import { cookies } from "next/headers";
import { getEventById } from "@/lib/events";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  const event = await getEventById(id);
  if (!event) return Response.json({ error: "Not found" }, { status: 404 });

  const store = await cookies();
  store.set("lastEvent", id, { httpOnly: true, sameSite: "lax", secure: true });
  return Response.json(event, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
```

### When do you need one?

| Case | Better tool |
|---|---|
| a page needs data | call the function in a Server Component |
| your form changes data | server action |
| a phone app or partner calls you | route handler |
| a payment service reports an event | route handler |
| a query library in the browser loads data | route handler |
| a feed, a calendar file, a download | route handler |

### Caching

`GET` handlers run for each request by default since version 15. In the classic model you can make one static with `export const dynamic = "force-static"` or a `revalidate` time, if it does not depend on the request. With Cache Components, put the slow part into a function with `"use cache"`. For answers that a CDN may keep, set the header: `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`.

### Webhooks

A **webhook** is a request that another service sends to you when something happens. Three things are special: anyone could send it, it may arrive twice, and the sender expects a quick answer.

```typescript
// app/api/payments/webhook/route.ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { markAsPaid } from "@/lib/payments";

export async function POST(request: Request) {
  const raw = await request.text(); // the exact text, not parsed
  const sent = Buffer.from(request.headers.get("x-signature") ?? "", "hex");
  const expected = createHmac("sha256", process.env.WEBHOOK_SECRET!)
    .update(raw)
    .digest();
  if (sent.length !== expected.length || !timingSafeEqual(sent, expected)) {
    return new Response("Bad signature", { status: 400 });
  }
  const event = JSON.parse(raw);
  await markAsPaid(event.id, event.orderId); // does nothing for a known id
  return new Response(null, { status: 204 });
}
```

The signature is calculated over the raw text. If you parsed the JSON and turned it back into text, one different space would break the check. `timingSafeEqual` compares in constant time, so that an attacker cannot guess the signature byte by byte. Remember the id of each processed event, so that a repeated delivery does nothing.

### Streams and files

A response can be a stream. This is useful for large exports and for text that is created step by step.

```typescript
export async function GET() {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode("name,seats\n"));
      for await (const row of readGuests()) {
        controller.enqueue(encoder.encode(`${row.name},${row.seats}\n`));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="guests.csv"',
    },
  });
}
```

The server never holds the whole file in memory. A real export must also put quotes around names that contain a comma.

### Calls from other sites

Browsers block scripts of other sites from reading your answers unless you allow it. For a public API, set `Access-Control-Allow-Origin` and export an `OPTIONS` handler for the check request that browsers send first. Allow only the sites you know if cookies are involved.

### Exercise

Write a handler for `/events/[slug]/calendar` that returns a calendar file for an event, so that a click downloads it. Use a function `toCalendarFile(event)` that returns text.

### Solution

```typescript
// app/events/[slug]/calendar/route.ts
import { getEvent, toCalendarFile } from "@/lib/events";

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) return new Response("Not found", { status: 404 });
  return new Response(toCalendarFile(event), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.id}.ics"`,
    },
  });
}
```

Handlers do not have to be in a folder `api`. The file name uses the id and not the title, because a title could contain quotes or line breaks.

### Key points

- `route.ts` exports functions named after HTTP methods and works with standard `Request` and `Response`.
- Validate the body and answer with correct status codes.
- Check webhooks with the signature over the raw body, and handle repeated deliveries.
- Do not build handlers only to feed your own Server Components.

### Questions

Question: What is a route handler, and how does it differ from a page?
Answer: It is a file route.ts that exports functions such as GET and POST and returns a Response of any kind. A page returns components that become HTML. One folder can have only one of the two.

Question: How do you secure a webhook endpoint?
Answer: Read the raw body, calculate the signature with the shared secret and compare it in constant time. Store the ids of processed events, so that repeated deliveries have no second effect. Answer quickly and move long work to a queue.

Question: Your POST handler returns 500 when a client sends broken JSON. How do you fix it?
Answer: request.json() throws for invalid input. Catch that error and return 400 with a clear message. Then validate the shape of the data, since valid JSON can still have wrong fields.

Question: Are GET route handlers cached?
Answer: Since version 15 they run for each request by default. You can opt into static output or set a revalidation time if they do not depend on the request, use cached functions inside, or send Cache-Control headers for a CDN.

## Proxy, redirects and headers
Some decisions should be made **before** a page is rendered: send visitors without a session to the login, choose a language, move old addresses to new ones. Next.js has a file for this that runs before the routing. Up to version 15 it is called `middleware.ts`, and since version 16 it is `proxy.ts`. The name changed because people took it for the place for all logic, and it is only a thin layer at the entrance.

```typescript
// proxy.ts, next to the folder app
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("session");
  if (!hasSession) {
    const login = new URL("/login", request.url);
    login.searchParams.set("from", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/account/:path*"],
};
```

In version 15 the function is named `middleware`, and the rest is the same. There, it ran in the limited **Edge runtime** by default. `proxy.ts` runs in Node.js.

### What it can answer

| Call | Effect |
|---|---|
| `NextResponse.next()` | go on as usual, perhaps with changed headers |
| `NextResponse.redirect(url)` | the browser goes to another address |
| `NextResponse.rewrite(url)` | show another route, the address stays |
| `Response.json(...)` | answer directly |

### The matcher

Without a `matcher`, the function runs for **every** request, also for images, styles and prefetches. That costs time everywhere. List the paths, or exclude the internal ones:

```typescript
export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
```

The value must be fixed text, since it is read at build time.

### What does not belong here

- **The only access check.** A wrong pattern can miss a path, and the function knows nothing about the record. In March 2025 a flaw became public that let attackers skip the middleware completely with a special header. Apps that checked the rights again at the data were safe.
- **Slow work.** A database query here delays every page. Read the cookie and leave the rest to the page.
- **Shared state** in variables. It may run in another process or place than your pages.

So use it for a quick, optimistic look: no session cookie, off to the login. The real check follows at the data.

### Passing something on

To give a page a value, set a **request** header and read it with `headers()`.

```typescript
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-request-id", crypto.randomUUID());
  return NextResponse.next({ request: { headers } });
}
```

The new value overwrites one that a visitor may have sent, so the page can trust it.

### Fixed rules belong in the configuration

If a redirect does not depend on the visitor, you need no code.

```typescript
// next.config.ts
import type { NextConfig } from "next";

const config: NextConfig = {
  async redirects() {
    return [
      { source: "/course/:slug", destination: "/events/:slug", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/help/:path*", destination: "https://help.example.com/:path*" },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default config;
```

`permanent: true` sends status 308, and browsers remember it for a long time. Use `false`, which is 307, until you are sure. Both keep the HTTP method, in contrast to the older 301 and 302, which browsers may turn into GET.

A **redirect** tells the browser to go elsewhere, and the address changes. A **rewrite** fetches the other content on the server, and the visitor does not notice. Rewrites help to move an old site page by page: Next.js answers what it knows and passes the rest to the old server.

The order is: headers and redirects of the configuration, then the proxy, then files and routes, with rewrites at defined places between them.

### Languages

A site in several languages usually puts the language into the address: `/en/events`, `/hi/events`. The folder `app/[lang]` gives you the value in `params`. The proxy sends visitors of `/` to a language, by a cookie or by the header `Accept-Language`. Texts are loaded in Server Components from a file per language, so they add nothing to the download. Add `alternates.languages` to the metadata, so that search engines know the versions, and always offer a visible switch.

### Exercise

Write the function that picks the language. It gets the value of the `Accept-Language` header and the list of supported languages. It respects the weights `q` and falls back to the first supported language.

### Solution

```typescript
function pickLanguage(header: string | null, supported: string[]): string {
  const wanted = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, weight] = part.trim().split(";q=");
      return { lang: tag.split("-")[0].toLowerCase(), q: Number(weight ?? 1) };
    })
    .filter((entry) => entry.q > 0)
    .sort((a, b) => b.q - a.q);
  const match = wanted.find((entry) => supported.includes(entry.lang));
  return match?.lang ?? supported[0];
}

console.log(pickLanguage("fr-CH, hi;q=0.7, en;q=0.9", ["en", "hi"]));
console.log(pickLanguage("hi-IN,hi;q=0.9", ["en", "hi"]));
console.log(pickLanguage(null, ["en", "hi"]));
```

Output:
```text
en
hi
en
```

French is not supported, so English wins with 0.9 before Hindi with 0.7. As a pure function it can be tested without a server.

### Key points

- `proxy.ts`, formerly `middleware.ts`, runs before the routing. Keep it short and give it a matcher.
- It may redirect, rewrite, change headers or answer.
- It is not enough as an access check.
- Fixed redirects, rewrites and headers belong in `next.config.ts`.

### Questions

Question: What is middleware used for in Next.js, and what is it called now?
Answer: It runs before a request reaches the routes and can redirect, rewrite or change headers, for example to send visitors without a session to the login or to choose a language. Since version 16 the file is proxy.ts with a function proxy.

Question: Why should middleware not be your only authorization check?
Answer: A pattern can miss a route, it does not know the record that is asked for, and flaws have allowed attackers to skip it. Check the rights again where the data is read or changed. The early check is only for a quick redirect.

Question: What is the difference between a redirect and a rewrite?
Answer: A redirect answers with a new address, the browser makes a second request and shows the new address. A rewrite serves content from another place under the same address, invisible to the visitor.

Question: All pages became slower after you added middleware. What do you check?
Answer: Whether it has a matcher, because without one it runs for images, scripts and prefetches as well. Then whether it waits for something slow, such as a database or another service. It should only read cookies and headers.

## Authentication, sessions and access rights
Three words are often mixed up. **Authentication** answers: who are you? A **session** remembers the answer between requests. **Authorization** answers: may you do this? This lesson shows where each part belongs in a Next.js app.

For real projects, take a maintained library or service for sign-in. Password reset, sign-in with other accounts, passkeys and protection against guessing are much work and easy to get wrong. But you must understand the parts, because the authorization is always your job.

### The session

After the sign-in, the server gives the browser a cookie. There are two kinds.

| Question | Session in the database | Signed token (JWT) in the cookie |
|---|---|---|
| Cookie holds | a random id | the data itself, signed |
| Each request | needs a query | needs only a calculation |
| End it at once | delete the row | hard, valid until it expires |

For most apps the first is the better default, because you can sign a user out everywhere.

```typescript
// lib/session.ts
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";

const WEEK = 60 * 60 * 24 * 7;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + WEEK * 1000);
  await db.session.create({ data: { id: hash(token), userId, expiresAt } });
  (await cookies()).set("session", token, {
    httpOnly: true, // scripts cannot read it
    secure: true, // only over HTTPS
    sameSite: "lax", // not sent with most requests from other sites
    path: "/",
    maxAge: WEEK,
  });
}

export const getUser = cache(async () => {
  const token = (await cookies()).get("session")?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: hash(token) },
    include: { user: { select: { id: true, name: true, role: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
```

- The token is random, so it cannot be guessed. The database stores only its hash. Someone who steals the table cannot use the entries.
- `cache` makes sure that ten components asking for the user cause one query per request.
- `select` takes only three fields, so a password hash never gets near the pages.
- Cookies can be **set** only in server actions and route handlers. During the rendering of a page the headers are already on their way, and Next.js gives an error.

### Signing in

```typescript
"use server";

import { redirect } from "next/navigation";
import { checkPassword } from "@/lib/passwords";
import { startSession } from "@/lib/session";

export async function signIn(_previous: string | null, formData: FormData) {
  const email = String(formData.get("email") ?? "").toLowerCase().trim();
  const password = String(formData.get("password") ?? "");
  const user = await checkPassword(email, password);
  if (!user) return "Email or password is wrong";
  await startSession(user.id);
  redirect("/dashboard");
}
```

The message does not say which of the two is wrong, or an attacker could find out who has an account. `checkPassword` compares with a slow hash such as argon2 or bcrypt and limits the number of attempts.

If the login page has a parameter `from` for the way back, accept only paths of your own site. Otherwise a link could send your user to a copy of your page after the sign-in. This is called an **open redirect**.

### Authorization at the data

A check in the proxy, the layout or the page can be missed. Put it where nobody can go around it: into the functions that read and write. Collect them in a **data access layer**.

```typescript
// lib/data/tickets.ts
import "server-only";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function getTicket(ticketId: string) {
  const user = await requireUser();
  const ticket = await db.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) return null;
  const mayRead = ticket.userId === user.id || user.role === "admin";
  if (!mayRead) return null;
  return { id: ticket.id, seat: ticket.seat, eventTitle: ticket.eventTitle };
}
```

Three habits are in this function. It checks the rights for the **record**, not only the login. A stranger gets the same answer as for a missing ticket. And it returns a small object with chosen fields, often called a **data transfer object**, so that nothing private reaches a Client Component by accident.

Pages, actions and route handlers call this function, and none of them can forget the check. The mistake of leaving it out, where anyone can read other records by changing the id in the address, is among the most common security holes on the web.

### Showing the right interface

`{user.role === "admin" && <DeleteButton />}` is still useful, so that people do not see buttons that fail. It is design, not protection.

### Pages stay fast

A page that reads the session is dynamic in the classic model. Do not read it in the root layout only to show a name. Put the name into its own component, behind `Suspense` with Cache Components, or load it in the browser.

### Exercise

A page `/invoices/[id]` checks in its layout that a user is signed in. The page calls `db.invoice.findUnique({ where: { id } })` and passes the result to `<InvoiceView invoice={invoice} />`, a Client Component. Name the three weaknesses.

### Solution

1. The layout is not run again on client-side navigation, and the page can be requested without it. The check must be at the data.
2. Any signed-in user can open any invoice by changing the id. The query must also check the owner or company.
3. The whole row travels to the browser, including fields that the view does not show, such as internal notes. Return only the needed fields.

One function `getInvoice(id)` in the data access layer solves all three.

### Key points

- Authentication says who, authorization says what, and the session connects requests.
- Session cookies are `httpOnly`, `secure` and `sameSite`, and the database stores a hash.
- Check the rights in a data access layer for each record.
- Return only the fields that are needed.
- Hidden buttons and the proxy are comfort, not protection.

### Questions

Question: Where do you check authorization in an App Router project?
Answer: In the functions that read or change data, collected in a data access layer that only runs on the server. Pages, server actions and route handlers all go through it. A check in the proxy or in a layout is only an early redirect for convenience.

Question: What are the pros and cons of JWT sessions compared with database sessions?
Answer: A signed token needs no query, so it scales easily and works across services. But it is valid until it expires, so signing out everywhere or removing a role takes effect late. A database session costs a lookup and can be ended at once.

Question: Why do you get an error when you set a cookie in a Server Component?
Answer: Cookies are set with a response header. While a page is rendering, the response may already have started, so Next.js forbids it. Set cookies in a server action or a route handler.

Question: What is an insecure direct object reference, and how do you prevent it?
Answer: A user changes an id in the address or the request and gets a record of someone else, because the server only checks that a user is signed in. Prevent it by including the owner in each query or checking the rights for the loaded record before returning it.
