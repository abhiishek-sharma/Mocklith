---
title: Next.js
group: frameworks
summary: Build full-stack React apps with the App Router, server rendering and caching.
aliases: NextJS, Next JS, App Router, Next.js App Router
---

# Basic

## Folders become routes
In the App Router, each folder inside `app` is one part of the URL. A folder becomes a public page only when it contains a `page` file. This means you can keep components and tests next to a route without exposing them. Square brackets make a dynamic part: `app/orders/[id]/page.tsx` answers `/orders/42`. The page receives the value in `params`, which is a promise in current versions, so you must await it.

```tsx
// app/orders/[id]/page.tsx
export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <h1>Order {id}</h1>;
}
```

Question: You add a folder app/reports with a chart component in it. Is /reports now a page?
Answer: No. A folder becomes a public route only when it holds a page file, so other files can live there safely.

## Layouts wrap pages and keep their state
A `layout` file wraps every page in its folder and in the folders below it. Layouts nest, so a dashboard can add a side menu inside the main site layout. When you move between two pages that share a layout, Next.js keeps the layout on the screen and replaces only the page. Its state, such as an open menu, survives. The root layout is required and must contain the `html` and `body` tags. Use the `Link` component to move between pages, because a normal link reloads the whole document.

```tsx
// app/dashboard/layout.tsx
import Link from 'next/link';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <nav>
        <Link href="/dashboard/sales">Sales</Link>
        <Link href="/dashboard/users">Users</Link>
      </nav>
      <main>{children}</main>
    </div>
  );
}
```

Question: What happens to a shared layout when the user moves between two of its pages with Link?
Answer: The layout stays in place and keeps its state. Only the page inside it is replaced, so the document does not reload.

## Server Components are the default
Components in the App Router are Server Components unless you say otherwise. They run on the server, can await data directly, and send no component code to the browser. Add `'use client'` at the top of a file when you need state, effects, event handlers or browser APIs. That line covers the file and everything it imports, so place it low in the tree, on the small interactive part. Putting it on a whole page works, but it sends much more JavaScript.

```tsx
// app/products/like-button.tsx
'use client';

import { useState } from 'react';

export function LikeButton() {
  const [liked, setLiked] = useState(false);
  return (
    <button onClick={() => setLiked(!liked)}>
      {liked ? 'Liked' : 'Like'}
    </button>
  );
}
```

Question: Why should 'use client' go on a small button rather than on the whole page?
Answer: The line makes that file and all its imports part of the browser download. Keeping it on the small interactive part leaves the rest on the server, so less JavaScript is sent.

# Intermediate

## Loading and error files stream a page
A page that waits for slow data would normally show nothing until everything is ready. With streaming, the server sends the finished parts first and the slow parts later. A `loading` file in a route folder shows at once while the page gets its data. For finer control, wrap one slow component in `Suspense`. An `error` file catches errors in its part of the tree and must be a Client Component, because it lets the user retry.

An error file does not catch errors from the layout in the same folder, since it sits inside that layout. Put one in the parent folder for that.

```tsx
import { Suspense } from 'react';

export default function Page() {
  return (
    <>
      <h1>Account</h1>
      <Suspense fallback={<p>Loading invoices</p>}>
        <Invoices />
      </Suspense>
    </>
  );
}

async function Invoices() {
  const invoices = await getInvoices();
  return <p>{invoices.length} invoices</p>;
}
```

Question: One widget on a page takes three seconds to load. How do you stop it from delaying the rest?
Answer: Wrap that widget in Suspense with a fallback. The server sends the rest of the page right away and streams the widget in when its data is ready.

## Fetch on the server and avoid waterfalls
A Server Component can be async and read from a database or API directly. You do not need to call your own API route from it, because that adds a needless network trip. Watch the order of your awaits. If one request does not need the result of another, two awaits in a row make the second wait for no reason. This is called a waterfall. Start both, then wait for them together with `Promise.all`.

```tsx
export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [project, members] = await Promise.all([
    getProject(id),
    getMembers(id),
  ]);

  return (
    <h1>
      {project.name}, {members.length} members
    </h1>
  );
}
```

Question: Two requests of one second each make a page take two seconds. What is wrong and how do you fix it?
Answer: The requests run one after the other even though neither needs the other. Start both at the same time and await them together, so the total is about one second.

## Server Actions change data
A Server Action is an async function marked with `'use server'` that the browser can call, usually from a form. Next.js creates the request for you, so many forms need no API route. After the change, call `revalidatePath` or a similar function so that pages show the new data. A form with an action can also work before the JavaScript has loaded.

The trap is trust. An action is a public endpoint, even if only one hidden button uses it. Anyone can send it any input. Check the user's rights and validate the values inside the action itself.

```tsx
'use server';

import { revalidatePath } from 'next/cache';

export async function renameProject(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get('id'));
  const name = String(formData.get('name') ?? '').trim();

  if (!name || name.length > 80) throw new Error('Invalid name');
  await db.project.updateOwned({ id, ownerId: user.id, name });
  revalidatePath('/projects');
}
```

Question: The delete button shows only to admins. Why must the Server Action still check for the admin role?
Answer: The action can be called as an HTTP endpoint without using the button. Hiding the button protects nothing, so the action must check the user and the input itself.

# Advanced

## Static and dynamic rendering
Next.js can render a route ahead of time and reuse the result, or render it for each request. Static output is fast and can be served from a cache near the user. Reading request data, such as `cookies()`, `headers()` or `searchParams`, needs a real request, so that part becomes dynamic. In the classic model, one such call makes the whole route dynamic. One cookie read in the root layout can therefore slow every page in the site.

Newer versions can mix both in one page: a static shell is sent first, and parts inside `Suspense` stream in per request. For dynamic paths, `generateStaticParams` lists the values to build ahead of time. Check the build output to see how each route is rendered.

```tsx
// app/blog/[slug]/page.tsx
export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  return posts.map((post) => ({ slug: post.slug }));
}
```

Question: After a small change to the root layout, every page became slower on the server. What would you look for?
Answer: Look for request data being read in the layout, such as cookies or headers. That can turn pages that were static into dynamic ones that render on every request. Move that read into the small part that needs it.

## Caching layers and stale data
Several caches can sit between your database and the user. Within one render, identical `fetch` calls are merged. A data cache can keep results between requests. The rendered route can be stored too, and the browser keeps visited routes in memory for a while. So when a page shows old data, first ask which layer is stale.

Defaults have changed between major versions. Older ones cached `fetch` by default, and current ones do not. State your choice clearly in code: set a lifetime for data that may be slightly old, give it a tag, and invalidate that tag after a write. Never put data of one user in a shared cache without the user in its key. With several servers, the cache must be shared too, or each server serves its own version.

```tsx
export async function getCatalog() {
  const res = await fetch('https://api.example.com/catalog', {
    next: { revalidate: 300, tags: ['catalog'] },
  });
  if (!res.ok) throw new Error('Catalog request failed');
  return res.json();
}
```

Question: You run three servers. After a write you clear the cache, but some users still see old data. What is a likely cause?
Answer: Each server may keep its own local cache, and only the one that handled the write cleared it. Use a cache that all servers share. The browser may also hold an older copy of the route.

## Authorization belongs next to the data
It is tempting to check the session once, in code that runs before every request. Next.js calls this file `proxy` in newer versions and `middleware` in older ones. It is good for quick redirects, but it should not be your only check. A wrong path pattern can miss a route, and Server Actions and route handlers are reached by requests of their own. A layout is a weak place as well, because it does not render again on every navigation.

Put the real check in a small data access layer. Each function there reads the session, checks the rights for that exact record, and returns only the fields the page needs. Then no new page can forget the check. Mark the module with `server-only` so that a browser import fails the build.

```tsx
import 'server-only';

export async function getInvoice(id: string) {
  const session = await requireSession();
  const invoice = await db.invoice.findById(id);
  if (!invoice || invoice.companyId !== session.companyId) return null;
  return { id: invoice.id, total: invoice.total, status: invoice.status };
}
```

Question: Why is a login check in middleware not enough to protect private records?
Answer: It runs before the route and usually knows only that someone is signed in, not who owns the record. A path can also be missed. Check the rights in the function that reads the data, so every caller is covered.
