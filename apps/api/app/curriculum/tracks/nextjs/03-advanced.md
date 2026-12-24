---
title: In depth
level: advanced
---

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

### Key points

- Look for request data being read in the layout, such as cookies or headers.

### Questions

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

### Key points

- Each server may keep its own local cache, and only the one that handled the write cleared it.

### Questions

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

### Key points

- It runs before the route and usually knows only that someone is signed in, not who owns the record.

### Questions

Question: Why is a login check in middleware not enough to protect private records?
Answer: It runs before the route and usually knows only that someone is signed in, not who owns the record. A path can also be missed. Check the rights in the function that reads the data, so every caller is covered.
