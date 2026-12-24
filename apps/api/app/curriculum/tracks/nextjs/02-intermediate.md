---
title: Going further
level: intermediate
---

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

### Key points

- Wrap that widget in Suspense with a fallback.

### Questions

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

### Key points

- The requests run one after the other even though neither needs the other.

### Questions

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

### Key points

- The action can be called as an HTTP endpoint without using the button.

### Questions

Question: The delete button shows only to admins. Why must the Server Action still check for the admin role?
Answer: The action can be called as an HTTP endpoint without using the button. Hiding the button protects nothing, so the action must check the user and the input itself.
