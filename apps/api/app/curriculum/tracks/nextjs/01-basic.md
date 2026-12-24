---
title: The basics
level: basic
---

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

### Key points

- No.

### Questions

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

### Key points

- The layout stays in place and keeps its state.

### Questions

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

### Key points

- The line makes that file and all its imports part of the browser download.

### Questions

Question: Why should 'use client' go on a small button rather than on the whole page?
Answer: The line makes that file and all its imports part of the browser download. Keeping it on the small interactive part leaves the rest on the server, so less JavaScript is sent.
