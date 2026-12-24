---
title: Project: event sign-up
level: advanced
---

## Project step 1: data, rules and full events
In this chapter you build a site where people see events and sign up for a seat, and organizers create events. It is small enough to finish and still contains the real problems: limited seats, private data, caching and forms.

### What it must do

1. Everybody sees the list of events and a page for each one.
2. A visitor signs up with a name and an email address, once per event.
3. There are never more guests than seats, even if two people click at the same moment.
4. Organizers sign in, create events and see the guests of **their own** events.
5. The public pages are fast and show correct seat numbers soon after a change.

### Routes and rendering

| Address | Who | Rendering |
|---|---|---|
| `/` and `/events/[slug]` | all | from the cache, cleared by tags |
| `/events/[slug]/calendar` | all | route handler |
| `/organizer` | organizers | dynamic |
| `/organizer/events/new` | organizers | dynamic, form with action |

The decision about rendering comes before the code. Public pages are the same for all, so they can be stored. The organizer's area is personal, so it is not.

### The tables

```sql
CREATE TABLE event (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  seats INTEGER NOT NULL CHECK (seats > 0),
  taken INTEGER NOT NULL DEFAULT 0 CHECK (taken <= seats),
  owner_id INTEGER NOT NULL
);
CREATE TABLE guest (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES event(id),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  UNIQUE (event_id, email)
);
INSERT INTO event (id, slug, title, starts_at, seats, taken, owner_id)
VALUES (1, 'city-walk', 'City walk', '2026-05-02T10:00:00Z', 2, 1, 9);

UPDATE event SET taken = taken + 1 WHERE id = 1 AND taken < seats;
SELECT changes() AS changed, taken FROM event;
UPDATE event SET taken = taken + 1 WHERE id = 1 AND taken < seats;
SELECT changes() AS changed, taken FROM event;
```

Output:
```text
changed | taken
1 | 2
changed | taken
0 | 2
```

The database guards the rules, not only the code. `UNIQUE (event_id, email)` prevents double sign-ups, and `CHECK (taken <= seats)` makes overbooking impossible.

### The last seat

The natural code is wrong: read the event, check that a seat is left, then insert the guest. Two requests can both read "one seat left" before either writes. This **race condition** will not show up in your tests by hand.

The `UPDATE` above does the check and the change in **one** step. The database lets only one of them change a row at a time. The second request finds that the condition is no longer true and changes 0 rows. The number of changed rows is the answer.

### The data layer

`db.query` stands for your database library and returns the rows. `db.transaction` runs all its commands or none.

```typescript
// features/events/queries.ts
import "server-only";
import { db } from "@/lib/db";

export type Guest = { name: string; email: string };
export type SignupResult = "ok" | "full" | "known";

export async function addGuest(
  eventId: number,
  guest: Guest
): Promise<SignupResult> {
  return db.transaction(async (tx) => {
    const seat = await tx.query(
      `UPDATE event SET taken = taken + 1
       WHERE id = $1 AND taken < seats RETURNING id`,
      [eventId]
    );
    if (seat.length === 0) return "full";
    const added = await tx.query(
      `INSERT INTO guest (event_id, email, name) VALUES ($1, $2, $3)
       ON CONFLICT (event_id, email) DO NOTHING RETURNING id`,
      [eventId, guest.email, guest.name]
    );
    if (added.length === 0) {
      await tx.query("UPDATE event SET taken = taken - 1 WHERE id = $1", [
        eventId,
      ]);
      return "known";
    }
    return "ok";
  });
}
```

If the guest already exists, the seat is given back in the same transaction, so nobody else sees the short moment in between. The values are passed as parameters `$1`, `$2`. They are never put into the text of the query, which would open the door to SQL injection.

### Rules without a server

Checking input and small calculations are pure functions in `rules.ts`.

```typescript
type Checked =
  | { ok: true; guest: { name: string; email: string } }
  | { ok: false; errors: { name?: string; email?: string } };

function checkGuest(name: unknown, email: unknown): Checked {
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const errors: { name?: string; email?: string } = {};
  if (cleanName.length < 2 || cleanName.length > 80) {
    errors.name = "Enter your name";
  }
  if (cleanEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = "Enter a valid email";
  }
  if (errors.name || errors.email) return { ok: false, errors };
  return { ok: true, guest: { name: cleanName, email: cleanEmail } };
}

function seatText(seats: number, taken: number): string {
  const left = Math.max(0, seats - taken);
  if (left === 0) return "Sold out";
  return left === 1 ? "1 seat left" : `${left} seats left`;
}

console.log(JSON.stringify(checkGuest(" Mina ", "Mina@Example.com")));
console.log(JSON.stringify(checkGuest("M", null)));
console.log(seatText(10, 9), "/", seatText(10, 10), "/", seatText(10, 3));
```

Output:
```text
{"ok":true,"guest":{"name":"Mina","email":"mina@example.com"}}
{"ok":false,"errors":{"name":"Enter your name","email":"Enter a valid email"}}
1 seat left / Sold out / 7 seats left
```

The parameters are `unknown`, because `FormData` can contain a file or nothing. The address is changed to lower case, so that the unique rule in the table catches `Mina@` and `mina@` as one. Only a mail with a link proves that an address is real. The pattern just finds typing mistakes.

### Exercise

Write `makeSlug(title, taken)` that turns "Pottery & Clay: Part 2" into `pottery-clay-part-2`. If the slug is in the set `taken`, add `-2`, `-3` and so on.

### Solution

```typescript
function makeSlug(title: string, taken: Set<string>): string {
  const base =
    title
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "event";
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

console.log(makeSlug("Pottery & Clay: Part 2", new Set()));
console.log(makeSlug("Caf\u00e9 walk", new Set(["cafe-walk", "cafe-walk-2"])));
console.log(makeSlug("!!!", new Set()));
```

Output:
```text
pottery-clay-part-2
cafe-walk-3
event
```

`normalize` splits letters from their accents, and the next step removes the accents. The unique rule of the table remains necessary, because two organizers can create the same title at the same time.

### Key points

- Decide per route who sees it and how it is rendered, before you write it.
- Let the database enforce limits and uniqueness.
- Check and change in one statement to avoid races, and use the number of changed rows as the answer.
- Keep validation and small calculations in pure functions.

### Questions

Question: Two users book the last seat at the same moment. How do you prevent overbooking?
Answer: Do not read first and write later. Use one conditional update, such as raising the counter only where taken is below seats, and check whether a row was changed. The database runs the two updates one after the other, so the second one finds no free seat. A check constraint is a second safety net.

Question: Why is a unique constraint better than checking for an existing guest in code?
Answer: Between the check and the insert, another request can insert the same guest. The constraint is enforced by the database for all requests. The code handles the conflict and shows a friendly message.

Question: Why do the validation functions take unknown values?
Answer: The input comes from a request that anyone can make, and FormData can hold strings, files or nothing. The type unknown forces the code to check before it uses a value, so the types tell the truth after the check.

Question: How do you decide between static and dynamic for each route in a project?
Answer: Ask whether the content is the same for all visitors and how old it may be. Shared content is cached and cleared by tags when it changes. Personal content is rendered per request. If a page has both, split it and stream the personal part.

## Project step 2: pages, the form and the organizer area
The rules and the data layer exist. Now you build the pages on top. The project uses Cache Components. Where the classic model differs, the text says so.

### Reading events

```typescript
// features/events/reads.ts
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

export type EventView = {
  id: number;
  slug: string;
  title: string;
  startsAt: string;
  seats: number;
  taken: number;
};

const FIELDS = `id, slug, title, starts_at AS "startsAt", seats, taken`;

export async function getEvent(slug: string): Promise<EventView | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("events", `event-${slug}`);
  const rows = await db.query(`SELECT ${FIELDS} FROM event WHERE slug = $1`, [
    slug,
  ]);
  return rows[0] ?? null;
}

export async function getUpcoming(): Promise<EventView[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("events");
  return db.query(
    `SELECT ${FIELDS} FROM event WHERE starts_at > now()
     ORDER BY starts_at LIMIT 50`
  );
}
```

Both functions are ordinary server functions with a memory. The first call for a slug asks the database, and later calls take the stored result until the time is over or a tag is cleared. The slug is an argument, so each event has its own entry. The page and `generateMetadata` can both call `getEvent` without a second query.

The functions list their fields and leave `owner_id` out, because the public pages do not need it. The list has a short life, since events pass and disappear from it without any change by a user. In the classic model, you would use `unstable_cache` with the same tags.

### The event page

```tsx
// app/events/[slug]/page.tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getEvent, getUpcoming } from "@/features/events/reads";
import { seatText } from "@/features/events/rules";
import { SignupForm } from "@/features/events/signup-form";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const events = await getUpcoming();
  return events.map((event: { slug: string }) => ({ slug: event.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getEvent((await params).slug);
  return { title: event?.title ?? "Event not found" };
}

export default async function EventPage({ params }: Props) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();
  const soldOut = event.taken >= event.seats;
  return (
    <article>
      <h1>{event.title}</h1>
      <time dateTime={event.startsAt}>
        {new Date(event.startsAt).toLocaleString("en-GB", {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: "Asia/Kolkata",
        })}
      </time>
      <p>{seatText(event.seats, event.taken)}</p>
      {!soldOut && <SignupForm slug={event.slug} />}
    </article>
  );
}
```

The time zone is written out. Without it, the server would use its own zone, which is usually UTC, and people would come at the wrong hour. With Cache Components, a page needs at least one value from `generateStaticParams` during the build. If the database can be empty, return a placeholder slug, which then ends in `notFound`.

### The action

```tsx
// features/events/actions.ts
"use server";

import { updateTag } from "next/cache";
import { addGuest } from "./queries";
import { getEvent } from "./reads";
import { checkGuest } from "./rules";

export type SignupState = {
  status: "start" | "error" | "done";
  message?: string;
  errors?: { name?: string; email?: string };
  values?: { name: string; email: string };
};

export async function signUp(
  slug: string,
  _previous: SignupState,
  formData: FormData
): Promise<SignupState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  const checked = checkGuest(values.name, values.email);
  if (!checked.ok) return { status: "error", errors: checked.errors, values };

  const event = await getEvent(String(slug));
  if (!event) return { status: "error", message: "Event not found", values };

  const result = await addGuest(event.id, checked.guest);
  updateTag(`event-${event.slug}`);
  if (result === "full") {
    return { status: "error", message: "The last seat is gone", values };
  }
  return { status: "done", message: "You are on the list" };
}
```

Look at the case `"known"`. The visitor gets the same answer as for a new sign-up. If the page said "this address is already on the list", anyone could find out who takes part, by trying addresses.

The tag is also cleared when the event is full. The visitor saw a free seat on a page that was a little old, and now gets the right number.

Reading the event from the cache is fine here, since only the id is used. The number of free seats is **not** taken from the cache. The database decides that.

### The form

```tsx
// features/events/signup-form.tsx
"use client";

import { useActionState } from "react";
import { signUp, type SignupState } from "./actions";

const start: SignupState = { status: "start" };

export function SignupForm({ slug }: { slug: string }) {
  const [state, action, isPending] = useActionState(
    signUp.bind(null, slug),
    start
  );
  if (state.status === "done") return <p role="status">{state.message}</p>;
  return (
    <form action={action}>
      <label>
        Name
        <input
          name="name"
          autoComplete="name"
          defaultValue={state.values?.name}
        />
      </label>
      {state.errors?.name && <p role="alert">{state.errors.name}</p>}
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
        />
      </label>
      {state.errors?.email && <p role="alert">{state.errors.email}</p>}
      {state.message && <p role="alert">{state.message}</p>}
      <button disabled={isPending}>{isPending ? "Sending" : "Sign up"}</button>
    </form>
  );
}
```

This is the only Client Component of the page. `bind` fixes the slug as the first argument, so the action receives it in front of the state and the form data. A visitor can change this value in the request, and that does no harm: the action looks the event up and answers "Event not found" for nonsense.

The rejected values come back in the state and stand in `defaultValue`, so nobody has to type an address twice. `autoComplete` lets the browser fill in name and address.

After a successful sign-up, the answer of the action also contains the new output of the page, since the tag was cleared. The line above the form changes from "5 seats left" to "4 seats left" without another request and without code in the form.

### The organizer area

```tsx
// app/organizer/page.tsx
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default function OrganizerPage() {
  return (
    <main>
      <h1>Your events</h1>
      <Suspense fallback={<p>Loading your events</p>}>
        <OwnEvents />
      </Suspense>
    </main>
  );
}

async function OwnEvents() {
  const user = await requireUser();
  const events: { id: number; title: string; taken: number }[] = await db.query(
    "SELECT id, title, taken FROM event WHERE owner_id = $1 ORDER BY starts_at",
    [user.id]
  );
  if (events.length === 0) return <p>You have no events yet</p>;
  return (
    <ul>
      {events.map((event) => (
        <li key={event.id}>
          {event.title}: {event.taken} guests
        </li>
      ))}
    </ul>
  );
}
```

`WHERE owner_id = $1` is the authorization. There is no way to ask for the events of someone else, since the id comes from the session. The query has no `"use cache"`, so it is fresh, and it stands behind a boundary because it needs the cookie.

### Exercise

Write the function that returns the guests of one event for its organizer. A different organizer gets `null`.

### Solution

```typescript
import "server-only";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function getGuests(eventId: number) {
  const user = await requireUser();
  const own = await db.query(
    "SELECT id FROM event WHERE id = $1 AND owner_id = $2",
    [eventId, user.id]
  );
  if (own.length === 0) return null;
  return db.query("SELECT name, email FROM guest WHERE event_id = $1", [
    eventId,
  ]);
}
```

The page calls `notFound()` for `null`, so a stranger cannot tell a foreign event from a missing one.

### Key points

- Cached reads list their public fields and carry tags.
- The action validates, lets the database decide about seats, clears the tag and answers with a state.
- Do not reveal through messages who is already registered.
- Always write the time zone when you format a date on the server.
- The organizer's queries contain the user id from the session.

### Questions

Question: Why does the action not trust the number of seats from the cached event?
Answer: The cached value may be minutes old, and other sign-ups happen at the same time. The conditional update in the database checks the real number at the moment of writing. The cache is only for showing.

Question: Why does the page answer in the same way for a new and a known email address?
Answer: Different answers would let anyone test whether a person is registered. This leaks personal data. The visitor who is already on the list loses nothing by the same friendly message, and a mail can contain the details.

Question: Dates on the page are several hours off in production, but right on your computer. Why?
Answer: The server formats dates in its own time zone, often UTC, and your computer uses yours. Pass a timeZone when formatting on the server, or format in the browser after hydration if you want the zone of the visitor.

Question: Which components of the project are Client Components, and why so few?
Answer: Only the sign-up form, because it shows errors and a waiting state. Lists, event details and the organizer page just show data, so they stay on the server and add no code to the download.

## Project step 3: extras, tests and release
The main path works. A project is finished when it also behaves well in bad moments, when tests protect it and when it runs somewhere. This lesson goes through what is left.

### A calendar file

Guests want the event in their calendar. The format **iCalendar** is plain text with strict rules: lines end with a carriage return and a line feed, and commas, semicolons and backslashes in texts get a backslash in front.

```typescript
type CalendarEvent = { id: number; title: string; startsAt: string; hours: number };

const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const stamp = (date: Date) =>
  date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function toCalendarFile(event: CalendarEvent, now: Date): string {
  const start = new Date(event.startsAt);
  const end = new Date(start.getTime() + event.hours * 3_600_000);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Event app//EN",
    "BEGIN:VEVENT",
    `UID:event-${event.id}@events.example.com`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeText(event.title)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

const file = toCalendarFile(
  { id: 7, title: "Tea, cake; talk", startsAt: "2026-05-02T10:00:00Z", hours: 2 },
  new Date("2026-04-01T08:00:00Z")
);
console.log(file.split("\r\n").slice(4, 9).join("\n"));
```

Output:
```text
UID:event-7@events.example.com
DTSTAMP:20260401T080000Z
DTSTART:20260502T100000Z
DTEND:20260502T120000Z
SUMMARY:Tea\, cake\; talk
```

The present time comes in as a parameter. So the function is pure, and a test knows the result. The route handler `app/events/[slug]/calendar/route.ts` loads the event and returns this text with the type `text/calendar`, as in the lesson on route handlers.

### The confirmation mail

Sending mail takes a second and can fail. The visitor should not wait for it, and a failed mail must not undo the sign-up.

```tsx
import { after } from "next/server";

// in the action, only when the result is "ok"
after(async () => {
  try {
    await sendConfirmation(checked.guest, event);
  } catch (error) {
    console.error("mail failed", event.id, error);
  }
});
```

`after` runs when the response has been sent. If the process stops in that moment, the mail is lost. For an app where the mail is essential, write a row into a table `outbox` in the same transaction as the guest, and let a worker send all rows that are not marked as sent. Then a mail is sent at least once.

### Limits

The sign-up form is open to everybody, and each success sends a mail. A script could send thousands of mails to strangers through your site. Limit attempts per address of the network and per email address in a shared store, and add an invisible extra field to the form that only simple bots fill in. Reject a sign-up when it is filled.

### Error and empty states

Go through every page and ask four questions: what is shown while it loads, when there is no data, when it fails, and when the visitor may not see it? For this project:

- `app/error.tsx` with a retry button and the digest.
- `app/events/[slug]/not-found.tsx` with a link to the list.
- "No events at the moment" on the start page, which will be the first thing a new user sees.
- Past events: the page stays, but the form is replaced by a sentence. Check the date in the action as well.

### Tests

| Test | Protects |
|---|---|
| `checkGuest`, `seatText`, `makeSlug`, `toCalendarFile` | rules, in milliseconds |
| `addGuest` with two calls at once on one seat | overbooking |
| `getGuests` as another organizer gives `null` | private data |
| browser: sign up, see the message and the lower number | the whole path with the cache |

The second is the most important one:

```typescript
test("the last seat goes to one person only", async () => {
  const eventId = await createTestEvent({ seats: 1 });
  const results = await Promise.all([
    addGuest(eventId, { name: "Ana", email: "ana@example.com" }),
    addGuest(eventId, { name: "Ben", email: "ben@example.com" }),
  ]);
  expect(results.toSorted()).toEqual(["full", "ok"]);
});
```

It needs a real database. A pretend one would say yes to both.

### The release

1. The pipeline runs lint, type check, unit tests, the build and the browser tests.
2. It builds one image from the commit.
3. Migrations run once, before the new version starts, and they fit the old version too.
4. Two containers start with the same image, a shared cache handler and settings from the environment.
5. The health route answers, and the load balancer sends traffic to the new version.
6. Someone looks at the error rate and the sign-ups per hour for fifteen minutes.

### What you could add

Waiting lists for full events, cancelling through a link in the mail, a picture per event with `next/og`, pages in two languages, payment. Each one repeats the same pattern: a rule as a pure function, a query with an access check, an action, a page, a test. When you add the link for cancelling, use a long random token and store its hash. The id of the guest alone could be guessed.

### Exercise

An organizer changes the number of seats from 20 to 10, while 15 people have signed up. What should happen, and where do you enforce it? Write the statement.

### Solution

The number must not fall below the guests who already have a seat. The table refuses it through `CHECK (taken <= seats)`, but a clear message is better than a database error. So put the condition into the update:

```typescript
const changed = await db.query(
  `UPDATE event SET seats = $1
   WHERE id = $2 AND owner_id = $3 AND taken <= $1 RETURNING id`,
  [seats, eventId, user.id]
);
if (changed.length === 0) {
  return { error: "There are already more guests than that" };
}
```

The statement also contains the owner, so it is check, permission and change at once. If the event does not belong to the user, no row is changed either. A careful version looks up the event first, so that it can show the right message in each case.

### Key points

- Pass the present time into functions, so that they stay testable.
- Slow side work runs after the response, and essential work goes into an outbox table with a worker.
- Limit public forms that cost money or send mail.
- Test races with a real database and calls at the same time.
- A release has an order: tests, one image, migration, start, watch.

### Questions

Question: What does after() do, and when is it not enough?
Answer: It runs work after the response has been sent, so the user does not wait, for example for a mail or a log entry. The work is lost if the process ends. If it must happen, store the job in the database or a queue in the same transaction and let a worker process it.

Question: What is the outbox pattern?
Answer: A change and the message about it are written in one database transaction, the message as a row in an outbox table. A separate worker reads the rows, sends them and marks them as done. So a message is never lost, though it may be sent twice, and the receiver must handle repeats.

Question: How do you protect a public form from misuse?
Answer: Limit attempts per network address and per target email in a shared store, add a hidden field for simple bots, validate on the server, and confirm addresses by mail. For stronger attacks, use a check that asks for proof of a human only in suspicious cases.

Question: Why should a migration work with the old version of the code?
Answer: During a rolling release, old and new instances run together for some time, and you may have to go back. If the migration removed a column, the old code would fail. Add first, switch the code, and remove in a later release.
