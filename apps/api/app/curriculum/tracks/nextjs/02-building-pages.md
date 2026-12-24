---
title: Building good pages
level: basic
---

## Styles and fonts
Next.js has no style system of its own. It understands the common ways and makes sure that the CSS arrives with the page, in small files, so that the visitor never sees unstyled content.

### Global styles

Import one global file in the root layout. Use it for variables, basic element styles and a reset, not for single components.

```css
/* app/globals.css */
:root {
  --accent: teal;
  --gap: 1rem;
}
body {
  margin: 0;
  color: #222;
}
```

### CSS Modules

A file that ends in `.module.css` belongs to the component that imports it. Next.js makes the class names unique, so `.title` in two files never collides.

```css
/* app/events/event-card.module.css */
.card {
  border: 1px solid #ddd;
  padding: var(--gap);
}
.soldOut {
  opacity: 0.6;
}
```

```tsx
// app/events/event-card.tsx
import styles from "./event-card.module.css";

type Props = { title: string; seatsLeft: number };

export function EventCard({ title, seatsLeft }: Props) {
  const soldOut = seatsLeft === 0;
  return (
    <article className={`${styles.card} ${soldOut ? styles.soldOut : ""}`}>
      <h2>{title}</h2>
      <p>{soldOut ? "Sold out" : `${seatsLeft} seats left`}</p>
    </article>
  );
}
```

This works in Server and Client Components, costs nothing in the browser at run time, and only the CSS that a route uses is loaded with it.

### Other ways

- **Tailwind CSS** is offered when you create the project. You write small utility classes in the markup. The output contains only the classes that you use.
- **Sass** works after you install the package `sass`, also with modules.
- **CSS in JavaScript** libraries that create styles while rendering need Client Components and an extra setup for streaming. For new App Router projects, prefer ways that finish at build time.

If the order of rules matters, keep the imports in one place. CSS is loaded in the order in which it is imported, and two components that style the same element from outside can then depend on that order.

### Why fonts need care

A web font is a file that the browser must load. Until then it shows nothing or another font, and when the real font arrives, the text gets another size and the page jumps. With the usual link to a font service, the browser must also contact a foreign server first, which costs time and passes on the address of your visitor.

`next/font` solves this. It loads the font files **at build time** and serves them from your own site. It also calculates a replacement font of nearly the same size, so that the text does not jump.

```tsx
// app/layout.tsx
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";

const inter = Inter({ subsets: ["latin"], variable: "--font-text" });
const title = localFont({
  src: "./fonts/title.woff2",
  variable: "--font-title",
  display: "swap",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${title.variable}`}>
      <body>{children}</body>
    </html>
  );
}
```

```css
body {
  font-family: var(--font-text), sans-serif;
}
h1 {
  font-family: var(--font-title), serif;
}
```

- `subsets` limits the characters and makes the file smaller.
- `variable` puts the name of the font into a CSS variable. Without it, use `className={inter.className}`.
- Call the font function once at the top level of a file, with fixed values, since it runs at build time. If several files need the font, put it into one file and import it from there.
- A **variable font** holds all weights in one file. For other fonts, list the weights that you need: `weight: ["400", "700"]`.

Two families with one or two weights each are enough for most sites. Each file delays the first view.

### Dark mode without a flash

If the theme is stored only in the browser, the server does not know it, and a dark page first appears bright. The simplest way is CSS: `@media (prefers-color-scheme: dark)` follows the system without JavaScript. If the user can choose, store the choice in a cookie, so that the server can render the right class. Reading a cookie makes that part of the page dynamic, so many sites use a tiny inline script instead, which sets the class before the browser draws. Then add `suppressHydrationWarning` to `html`, since the class differs from the server's output.

### Exercise

Two teams style buttons in `globals.css`, one with `.button { color: white }` and one with `.button { color: black }`. The color depends on the page. Explain why, and give a lasting solution.

### Solution

Both rules are global and have equal weight, so the one that is loaded last wins, and that depends on the order of imports and on the pages visited before. Create one `Button` component with its own `button.module.css` and a prop for the kind of button. The class name is then unique, and nobody else can change it by accident.

### Key points

- One global file for basics, CSS Modules or utility classes for components.
- `next/font` serves fonts from your own site and prevents jumping text.
- Load few families, weights and subsets.
- Prefer styles that are finished at build time. They work in Server Components.

### Questions

Question: What does next/font do for performance and privacy?
Answer: It downloads the font at build time and serves it from the same site, so the browser needs no connection to a font service. It creates a matching replacement font, which avoids layout shifts, and it preloads the files that a route uses.

Question: Why are CSS Modules a good default in the App Router?
Answer: They are created at build time, so they work in Server Components and add no JavaScript. Class names are unique per file, and only the CSS of the visited route is loaded.

Question: A CSS-in-JS library gives an error in a Server Component. Why?
Answer: Libraries that create styles while rendering use context or hooks, and Server Components have neither. The styled parts must be Client Components with a style registry for server rendering, or you switch to a solution that works at build time.

Question: How do you avoid a bright flash for users with dark mode?
Answer: Let CSS follow the system setting, or make the choice known before the first drawing: through a cookie that the server reads, or a small inline script that sets the class. Setting the theme in an effect is too late, because the page is already visible.

## Images with next/image
Images are often the heaviest part of a page. Three mistakes are typical: a photo with 4,000 pixels in a box of 300, an old format, and a page that jumps when the image arrives. The component `Image` of Next.js handles all three.

```tsx
import Image from "next/image";
import poster from "@/public/poster.jpg";

export function Poster() {
  return (
    <Image
      src={poster}
      alt="Two people at a pottery wheel"
      sizes="(max-width: 700px) 100vw, 350px"
      placeholder="blur"
    />
  );
}
```

`Image` renders a normal `img` with extra information:

- It offers the image in several widths, and the browser picks a fitting one.
- A route inside your app, `/_next/image`, creates each size when it is first asked for and stores the result.
- It serves a modern format such as WebP if the browser supports it.
- Images outside the view are loaded only when the user comes near. This is **lazy loading**.
- The width and height reserve the space, so nothing jumps.

### Width and height

For an imported file, Next.js knows the size. For an address from a database, you must give it:

```tsx
<Image src={event.imageUrl} alt={event.imageAlt} width={800} height={500} />
```

These numbers are the **proportions** and the natural size, not the size on the screen. CSS decides that, for example with `width: 100%; height: auto`.

If you do not know the proportions, let the image fill its box:

```tsx
<div style={{ position: "relative", height: 240 }}>
  <Image
    src={event.imageUrl}
    alt={event.imageAlt}
    fill
    sizes="(max-width: 700px) 100vw, 350px"
    style={{ objectFit: "cover" }}
  />
</div>
```

The parent needs a position such as `relative` and a height. A box without a height shows nothing. This is the most common question about `fill`.

### The attribute sizes

The browser chooses the image **before** the layout is known. `sizes` tells it how wide the image will be: "the full width on small screens, otherwise 350 pixels". Without it, for images that adapt to the screen, the browser assumes the full window width and loads far too much. Whenever an image is narrower than the screen, write `sizes`.

### The most important image

The large picture at the top is usually the **LCP element**, the largest thing in the first view. It must not be lazy. Up to version 15 you wrote `priority`. From version 16, the prop is called `preload`, or you use `loading="eager"` together with `fetchPriority="high"`. Mark one image per page, not all, or none has priority.

### Images from other sites

For safety, Next.js refuses to optimize images from unknown servers. Otherwise anyone could use your server to resize pictures from anywhere. List the sources in the configuration:

```typescript
// next.config.ts
import type { NextConfig } from "next";

const config: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "img.example.com", pathname: "/events/**" },
    ],
  },
};
export default config;
```

Be exact. A pattern that allows every host turns your server into a free image service for others. The error message "hostname is not configured under images" means that an entry is missing.

### What it costs

Creating sizes needs processor time and storage on your server, or is billed by a hosting service. If your images already come from an image service that can resize, give `Image` a **loader**, a function that builds the address, and let that service do the work. For icons and small SVG files, use a plain `img` or inline SVG. There is nothing to optimize.

If you export a site as plain files, there is no server for `/_next/image`. Then you need a loader or `unoptimized`.

### Alternative texts

`alt` is required. Describe what the image tells in this place. For decoration, use `alt=""`, so that screen readers skip it. Search engines read the text as well.

### Exercise

A grid shows 24 event photos, 3 per row on wide screens with a content width of 1,200 pixels, and 1 per row below 600 pixels. Write the `Image` in a card, for photos of unknown proportions, and decide which images load at once.

### Solution

```tsx
import Image from "next/image";

type Photo = { url: string; alt: string };

export function CardPhoto({ photo }: { photo: Photo }) {
  return (
    <div style={{ position: "relative", aspectRatio: "3 / 2" }}>
      <Image
        src={photo.url}
        alt={photo.alt}
        fill
        sizes="(max-width: 600px) 100vw, 400px"
        style={{ objectFit: "cover" }}
      />
    </div>
  );
}
```

`aspectRatio` gives the box its height. `sizes` says 400 pixels, a third of 1,200. The images stay lazy, which is the default. The browser loads the visible ones at once anyway. Only a large image at the top of the page would get special treatment.

### Key points

- `Image` creates fitting sizes and formats, loads late and reserves space.
- Give `width` and `height`, or `fill` with a sized parent.
- Write `sizes` whenever the image is narrower than the screen.
- Load the one main image early, and all others lazily.
- Allow foreign image servers with narrow patterns.

### Questions

Question: What problems does next/image solve?
Answer: It serves images in a suitable size and a modern format, loads them only when they come near the view, and reserves their space so that the layout does not jump. The sizes are created on request and cached.

Question: An Image with fill is not visible. What do you check?
Answer: The parent element needs a position other than static and a height, because the image is positioned absolutely and takes its size from the parent. A height, a min-height or an aspect-ratio on the parent solves it.

Question: Why must you list remote image hosts in the configuration?
Answer: The optimizer runs on your server and loads the source image. Without a list, anyone could make it load and convert images from any address, which costs you computing time and can be abused. Narrow patterns limit this.

Question: The largest image at the top appears late. What would you change?
Answer: It should not be lazy. Mark it as the important one, with priority up to version 15 or preload from version 16, set sizes correctly so that no oversized file is loaded, and check that it is part of the server's HTML and not added by an effect.

## Loading, error and not-found files
Pages wait for data, data can be missing, and things break. In the App Router, each case has a special file. Next.js builds the matching React boundaries from them.

```text
app/dashboard/
  layout.tsx       stays visible in all cases
  loading.tsx      shown while the page waits
  error.tsx        shown when something below throws
  not-found.tsx    shown after notFound()
  page.tsx
```

From the outside in, Next.js nests them like this: layout, error boundary, `Suspense` with the loading file, not-found boundary, page. If you remember this order, you can answer most questions about them.

### loading.tsx

```tsx
// app/dashboard/loading.tsx
export default function Loading() {
  return <p role="status">Loading your events</p>;
}
```

It appears at once, while the page is still getting its data. The server sends the layout and this fallback immediately and adds the page to the same response when it is ready. This is **streaming**. A better fallback has the shape of the content, a **skeleton**, so that nothing jumps.

One `loading.tsx` treats the page as one block. If only one part is slow, use `Suspense` yourself:

```tsx
import { Suspense } from "react";

export default function DashboardPage() {
  return (
    <>
      <h1>Today</h1>
      <Suspense fallback={<p>Loading sales</p>}>
        <Sales />
      </Suspense>
    </>
  );
}

async function Sales() {
  const total = await getSalesTotal();
  return <p>Sold: {total}</p>;
}
```

The `await` stands in `Sales`, **below** the boundary. If the page itself waited for the data, it could not return the boundary before the data was there, and the fallback would never show.

### error.tsx

```tsx
// app/dashboard/error.tsx
"use client";

import { useEffect } from "react";

type Props = { error: Error & { digest?: string }; reset: () => void };

export default function DashboardError({ error, reset }: Props) {
  useEffect(() => {
    console.error(error); // send it to your logging service
  }, [error]);
  return (
    <div role="alert">
      <h2>We could not load your events</h2>
      <button onClick={reset}>Try again</button>
      {error.digest && <small>Code {error.digest}</small>}
    </div>
  );
}
```

It must be a Client Component, because it is a React error boundary. Know these details:

- It catches errors of pages and child layouts **below** it. Errors of the layout in the **same** folder are not caught, since the layout is outside. Put an `error.tsx` one level higher for them.
- For the root layout there is `global-error.tsx`. It replaces everything, so it has its own `html` and `body`.
- In production, the message of a server error is replaced by a general text, so that no internals reach the visitor. The `digest` is a code that you also find in the server log.
- `reset` renders the part again. It does not always fetch fresh data from the server. If the error came from the server, combine it with `router.refresh()` inside `startTransition`.
- Errors in event handlers are not caught. Use `try` and `catch` there.

### not-found.tsx

`notFound()` stops the rendering and shows the nearest `not-found.tsx`. The file `app/not-found.tsx` also handles all addresses that match no route.

```tsx
import { notFound } from "next/navigation";
import { getEvent } from "@/lib/events";

export async function EventDetails({ slug }: { slug: string }) {
  const event = await getEvent(slug);
  if (!event) notFound();
  return <h1>{event.title}</h1>;
}
```

About the status code: the server sends the status before the first bytes of the page. If streaming has begun, because a loading file or a `Suspense` boundary was already sent, the status is 200 and cannot be changed to 404 any more. Next.js then adds a tag that tells search engines not to index the page. If the correct status matters, check for the entry before anything is streamed.

### Expected problems are not exceptions

A form with a wrong date or a search without results is normal. Return a value and show a message. Throw for things that should not happen, such as a database that does not answer. If everything is thrown, users see "Something went wrong" where they could have been told what to correct.

### Exercise

The root layout loads the name of the site from a database. The database fails, and `app/error.tsx` is not shown. Why, and which two repairs are possible?

### Solution

`app/error.tsx` lies inside the root layout, so it cannot catch what the layout throws. The first repair is `app/global-error.tsx`, which replaces the root layout. The better one is not to let the layout fail: catch the problem in the function that loads the name and return a default, because a missing name is no reason to hide the whole site.

### Key points

- `loading.tsx` is a Suspense fallback for the page, and your own `Suspense` is finer.
- The slow `await` must be in a component below the boundary.
- `error.tsx` is a Client Component and does not catch errors of the layout beside it.
- `notFound()` shows the not-found file. After streaming has started, the status stays 200.
- Return expected problems, and throw unexpected ones.

### Questions

Question: Your Suspense fallback never appears, although the page is slow. What is wrong?
Answer: Probably the page itself awaits the data before it returns the JSX with the boundary. Move the await into a child component inside the boundary, so that the page can return at once.

Question: Why must error.tsx be a Client Component?
Answer: It is built on React error boundaries, which work in the browser as well, keep state and offer a reset function with a click handler. These things need client code.

Question: An error in dashboard/layout.tsx is not caught by dashboard/error.tsx. Why?
Answer: The error boundary is placed inside the layout of the same segment. It covers the page and nested layouts, but not the layout around it. An error file in the parent folder, or global-error for the root layout, catches it.

Question: What is the digest in an error?
Answer: It is a code that Next.js creates for errors on the server. The visitor sees only the code and a general message, and you find the full error in the server log under the same code. So details stay private, but support can trace the problem.

## Metadata, search engines and link previews
The title in a browser tab, the text under a search result, the picture when someone shares a link: all of this comes from tags in the head of the page. Next.js creates them from an exported object or function in a layout or page. It works only in Server Components.

### Fixed and calculated metadata

```tsx
// app/layout.tsx
import type { Metadata } from "next";

export const metadata: Metadata = {
  metadataBase: new URL("https://events.example.com"),
  title: { default: "Event app", template: "%s | Event app" },
  description: "Courses and walks in your city",
};
```

```tsx
// app/events/[slug]/page.tsx
import type { Metadata } from "next";
import { getEvent } from "@/lib/events";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) return { title: "Event not found" };
  return {
    title: event.title,
    description: event.summary,
    alternates: { canonical: `/events/${slug}` },
    openGraph: { title: event.title, images: [event.imageUrl] },
  };
}
```

Values from layouts and the page are merged, and the deeper one wins. The merge covers the top level only: if the page sets `openGraph`, the whole `openGraph` of the layout is replaced.

`template` adds the name of the site to the title of child pages. `metadataBase` turns relative addresses into full ones, which previews need. Forgetting it is the usual reason why a preview picture points to `localhost`.

`generateMetadata` and the page both call `getEvent`. To load the event only once, wrap the function in `cache` from React. The lesson on fetching shows this.

### Files with a meaning

| File in `app` | Result |
|---|---|
| `favicon.ico`, `icon.png`, `apple-icon.png` | icons |
| `opengraph-image.png` or `.tsx` | picture for shared links |
| `sitemap.ts` | `/sitemap.xml` |
| `robots.ts` | `/robots.txt` |
| `manifest.ts` | description for installable web apps |

```typescript
// app/sitemap.ts
import type { MetadataRoute } from "next";
import { getAllEvents } from "@/lib/events";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = await getAllEvents();
  const base = "https://events.example.com";
  return [
    { url: base },
    ...events.map((event) => ({
      url: `${base}/events/${event.slug}`,
      lastModified: event.updatedAt,
    })),
  ];
}
```

An `opengraph-image.tsx` can draw the picture from JSX with `ImageResponse` of `next/og`. Each event then gets its own preview with title and date. It supports only a part of CSS, mainly flexbox.

### Structured data

Search engines can show dates and prices if they understand them. You describe them as **JSON-LD** in a script tag:

```tsx
type EventInfo = { title: string; startsAt: string; city: string };

export function EventJsonLd({ event }: { event: EventInfo }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    startDate: event.startsAt,
    location: { "@type": "Place", name: event.city },
  };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
```

The `replace` is necessary. A title that contains `</script>` would otherwise end the tag and could start a script of its own.

### What helps a page to be found

Tags alone do little. These things matter more.

- The content is in the HTML. Text that a Client Component loads in an effect may be read late or not at all.
- Each content has one address. `canonical` names the main one if filters and tracking parameters create copies.
- Status codes are right: 404 for missing pages, and a permanent redirect with `permanentRedirect()` or in the configuration for moved ones.
- The page loads fast and does not jump.
- Headings and links are real `h1`, `h2` and `a` elements with meaningful text.

Keep private and test pages out with `robots: { index: false }` in the metadata. The file `robots.txt` only asks crawlers not to visit. It does not hide anything, and it is readable by everybody.

### Streaming and metadata

`generateMetadata` may be slow. For browsers, newer versions send the page first and add the tags when they are ready. For known crawlers that read only the first HTML, Next.js waits and puts the tags into the head. You can test this with a request that carries the name of such a crawler as its user agent.

### Exercise

All pages of a shop have the title "Shop" in search results, and shared links show no picture. The root layout has `title: "Shop"`, and the product page is a Client Component. Name the steps to repair it.

### Solution

1. Make the product page a Server Component, since only these can export metadata, and move the interactive parts into small Client Components.
2. Change the title in the layout to `{ default: "Shop", template: "%s | Shop" }`.
3. Add `generateMetadata` to the product page with title, description and `openGraph.images`.
4. Set `metadataBase` in the root layout, so that picture addresses become complete.
5. Check the result in the page source, not in the element inspector, because crawlers read the source.

### Key points

- Export `metadata` for fixed values and `generateMetadata` for values that depend on data.
- `metadataBase` and `title.template` belong in the root layout.
- `sitemap.ts`, `robots.ts` and image files with fixed names create the rest.
- Escape `<` in JSON-LD. `robots.txt` is not protection.

### Questions

Question: How do you set the title of a page from a database entry?
Answer: Export an async function generateMetadata from the page. It receives params, loads the entry and returns an object with title, description and other tags. Wrap the loading function in React's cache, so that the page and the metadata share one query.

Question: Why can a page with "use client" not export metadata?
Answer: Metadata is created on the server before the page is sent. Exports of a client module are only references there and cannot be evaluated. Keep the page a Server Component and move the interactive part into a child.

Question: What do you do to make a Next.js site easy to find for search engines?
Answer: Put the content into the server's HTML, give each page its own title and description, set canonical addresses, return correct status codes and redirects, provide a sitemap, add structured data where it fits, and keep pages fast and stable.

Question: Is robots.txt a way to protect an admin area?
Answer: No. It is a public request to crawlers, and it even tells people where the area is. Protect the area with authentication on the server, and add noindex to pages that should not appear in search results.
