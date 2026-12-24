---
title: Coding round: components from scratch
level: advanced
---

## Star rating and countdown timer
In a React coding round you get 30 to 60 minutes and a sentence such as "build a star rating". The interviewer watches how you think. Work in this order.

1. **Ask.** Can the value be cleared? Half stars? Is it controlled by the parent? Must it work with the keyboard?
2. **State.** Say aloud what is state and what is calculated.
3. **The simplest version that works**, then the edges: empty data, first and last item, fast clicks.
4. **Accessibility and cleanup.** They separate good answers from average ones.
5. **Say what you would do with more time**, such as tests.

### Star rating

The value belongs to the parent. The component itself remembers only which star the pointer is over, for the preview.

```jsx
import { useId, useState } from "react";

export function StarRating({ value, onChange, max = 5, label = "Rating" }) {
  const [hovered, setHovered] = useState(null);
  const name = useId();
  const shown = hovered ?? value;
  const stars = Array.from({ length: max }, (_, index) => index + 1);

  return (
    <fieldset onPointerLeave={() => setHovered(null)}>
      <legend>{label}</legend>
      {stars.map((star) => (
        <label key={star} onPointerEnter={() => setHovered(star)}>
          <input
            type="radio"
            name={name}
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            className="visually-hidden"
          />
          <span aria-hidden="true">{star <= shown ? "★" : "☆"}</span>
          <span className="visually-hidden">{star} stars</span>
        </label>
      ))}
    </fieldset>
  );
}
```

A rating is a choice of one from five, and HTML has an element for that: radio buttons. They are hidden with CSS but still there. So Tab, the arrow keys and screen readers work without a line of code. The usual answer with five `span` elements and `onClick` fails for the keyboard.

`shown` is calculated: the hovered star wins, otherwise the value. `??` matters, since `||` would treat 0 as missing. `useId` gives the group a name of its own, so that two ratings on a page do not disturb each other. The class `visually-hidden` is a common piece of CSS that takes an element out of sight and leaves it for assistive technology. `display: none` would remove it for all.

**Likely follow-ups:** make the value optional for uncontrolled use, half stars, a read-only mode, sending the value to a server with an optimistic update.

### Countdown timer

The task: count down from a number of seconds, with start, pause and reset. The first idea is to subtract 1 in an interval each second. This drifts. Browsers do not guarantee the interval, and in a background tab they slow it down a lot. Better: remember **when it ends**, and calculate the rest from the clock.

```jsx
import { useEffect, useState } from "react";

const format = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function Countdown({ seconds, onDone }) {
  const [left, setLeft] = useState(seconds * 1000); // milliseconds
  const [endsAt, setEndsAt] = useState(null); // null means paused
  const running = endsAt !== null;

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const rest = Math.max(0, endsAt - Date.now());
      setLeft(rest);
      if (rest === 0) {
        clearInterval(id);
        setEndsAt(null);
        onDone?.();
      }
    }, 200);
    return () => clearInterval(id);
  }, [endsAt, onDone]);

  function toggle() {
    if (running) {
      setLeft(Math.max(0, endsAt - Date.now()));
      setEndsAt(null);
    } else if (left > 0) {
      setEndsAt(Date.now() + left);
    }
  }
  function reset() {
    setEndsAt(null);
    setLeft(seconds * 1000);
  }

  return (
    <div>
      <p role="timer">{format(Math.ceil(left / 1000))}</p>
      <button onClick={toggle}>{running ? "Pause" : "Start"}</button>
      <button onClick={reset}>Reset</button>
    </div>
  );
}
```

`endsAt` carries two facts: whether the timer runs, and until when. A separate `isRunning` could contradict it. The effect starts one interval while `endsAt` is set, and the cleanup stops it on pause, reset and removal. The interval runs five times per second, so that the display never skips a number that the user could notice.

If the parent passes a new `onDone` function on each render, the effect restarts, which is harmless here because the end is a fixed moment. `useEffectEvent` would avoid even that.

**Typical mistakes** the interviewer looks for: no cleanup, an interval that sees the first value forever, two intervals after a double click on Start, and times such as `1:5` instead of `1:05`.

### Exercise

Write the pure function `splitTime(ms)` for a stopwatch that shows minutes, seconds and hundredths, such as `01:05.30`.

### Solution

```javascript
function splitTime(ms) {
  const pad = (value) => String(value).padStart(2, "0");
  const hundredths = Math.floor(ms / 10);
  const seconds = Math.floor(hundredths / 100);
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}.${pad(
    hundredths % 100
  )}`;
}

console.log(splitTime(65304), splitTime(0), splitTime(599999));
```

Output:
```text
01:05.30 00:00.00 09:59.99
```

A pure function for the format keeps the component short and can be shown to work in seconds. Interviewers like to see this split.

### Key points

- Clarify, name the state, build the simple version, then handle edges and accessibility.
- A star rating is a radio group with a hover preview.
- A timer stores the moment of the end and calculates the rest, since intervals drift.
- One value that carries the mode is safer than several flags.

### Questions

Question: Why is a countdown that subtracts one second per interval tick wrong?
Answer: Intervals are not exact. They are delayed by other work, and background tabs run them rarely. The errors add up. Store the end time and calculate the remaining time from the clock on each tick, so that a late tick corrects itself.

Question: Which state does a star rating need?
Answer: The chosen value, usually owned by the parent, and the hovered star for the preview. The number of full stars follows from the two: the hovered one if there is one, otherwise the value.

Question: How do you make a star rating usable with the keyboard?
Answer: Use a group of radio inputs with a common name, hidden visually, with the stars as their labels. The browser then provides focus, arrow keys and announcements. A row of clickable spans would need all of that by hand.

Question: The user clicks Start twice quickly. How does your timer avoid two intervals?
Answer: The interval is started by an effect that depends on the end time. Each change runs the cleanup first, so there is at most one. In a version with handlers and a ref, Start must check whether a timer is already running.

## Tabs and modal dialog
Both of these components look simple. Their difficulty lies in keyboard use, focus and a good interface for the caller.

### Tabs

The task: a row of tabs, and one panel below. Ask whether the panels should keep their state when the user switches. It changes the design.

```jsx
import { useId, useRef, useState } from "react";

export function Tabs({ tabs, defaultId = tabs[0].id }) {
  const [activeId, setActiveId] = useState(defaultId);
  const base = useId();
  const buttons = useRef(new Map());

  function handleKeyDown(event) {
    const index = tabs.findIndex((tab) => tab.id === activeId);
    const last = tabs.length - 1;
    const target = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setActiveId(tabs[target].id);
    buttons.current.get(tabs[target].id).focus();
  }

  return (
    <div>
      <div role="tablist" onKeyDown={handleKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            ref={(node) => {
              buttons.current.set(tab.id, node);
              return () => buttons.current.delete(tab.id);
            }}
            role="tab"
            id={`${base}-tab-${tab.id}`}
            aria-selected={tab.id === activeId}
            aria-controls={`${base}-panel-${tab.id}`}
            tabIndex={tab.id === activeId ? 0 : -1}
            onClick={() => setActiveId(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-panel-${tab.id}`}
          aria-labelledby={`${base}-tab-${tab.id}`}
          hidden={tab.id !== activeId}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
```

The object after `const target =` maps a key name to the index it should lead to. For any other key the lookup gives `undefined`, and the function leaves the event alone, so that Tab and normal shortcuts still work.

The points to mention while you write:

- State is the **id** of the active tab, not its index and not the tab object.
- Only the active tab can be reached with Tab. The arrow keys move between tabs. This is called a **roving tabindex**.
- All panels stay in the page and are hidden with `hidden`. Typed text survives a switch. If the panels are heavy, render only the active one, or use `Activity`.
- The callback ref returns a cleanup, which needs React 19.

**Follow-ups:** a compound interface with `<TabList>` and `<TabPanel>`, keeping the active tab in the address, panels that load their code late.

### Modal dialog

A modal must cover the page, take the focus, keep it, close with Escape, give the focus back, and stop the rest of the page from being used. The element `dialog` with `showModal()` does nearly all of this.

```jsx
import { useEffect, useId, useRef } from "react";

export function Modal({ title, onClose, children }) {
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-content">
        <h2 id={titleId}>{title}</h2>
        {children}
        <button onClick={onClose}>Close</button>
      </div>
    </dialog>
  );
}
```

The parent decides: `{open && <Modal title="Delete order" onClose={() => setOpen(false)}>...</Modal>}`. The dialog exists only while it is open, so its content starts fresh each time.

- `showModal()` is a command to the DOM, so it stands in an effect. Closing in the cleanup gives the focus back to the element that had it before.
- `cancel` fires when the user presses Escape. The browser would close the dialog by itself, and React's state would still say "open". So the default is prevented, and the parent is asked to close it.
- A click on the dark area outside, the **backdrop**, has the dialog itself as its target. This works if the inner `div` fills the dialog, so remove the padding of `dialog` with CSS.

### If you may not use dialog

Some interviewers want to see the pieces. Then list them: `createPortal` into `document.body`; `role="dialog"`, `aria-modal="true"` and a label; focus the first control in an effect and restore the old one in the cleanup; a key handler for Escape; and a **focus trap**, which keeps Tab inside:

```jsx
function trapFocus(event, box) {
  if (event.key !== "Tab") return;
  const all = box.querySelectorAll(
    'a[href], button:not(:disabled), input, select, textarea, [tabindex="0"]'
  );
  const first = all[0];
  const last = all[all.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
```

Also set the attribute `inert` on the rest of the page, so that nothing behind the dialog can be focused or clicked, and stop the background from scrolling.

### Exercise

Another favorite is a file tree. Write `Tree({ nodes })`, where a node has `id`, `name` and, for a folder, `children`. Folders open and close. The depth is unknown.

### Solution

```jsx
import { useState } from "react";

export function Tree({ nodes }) {
  return (
    <ul>
      {nodes.map((node) =>
        node.children ? (
          <Folder key={node.id} folder={node} />
        ) : (
          <li key={node.id}>{node.name}</li>
        )
      )}
    </ul>
  );
}

function Folder({ folder }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {folder.name}
      </button>
      {open && <Tree nodes={folder.children} />}
    </li>
  );
}
```

The two components call each other, so any depth works. Each folder has its own state. A closed folder loses the state of the folders inside it. If they should stay open, keep a `Set` of open ids in the top component and pass it down.

### Key points

- Tabs store the active id, link tabs and panels with ids, and move with the arrow keys.
- `dialog` with `showModal()` gives focus handling, Escape and a blocked background.
- Keep the DOM and React's state in step: prevent the default on `cancel` and let the parent close.
- Data of unknown depth calls for a component that uses itself.

### Questions

Question: What must a modal dialog do to be accessible?
Answer: It has the role dialog and a name, takes the focus when it opens, keeps Tab inside, closes with Escape and returns the focus to the element that opened it. The page behind must not be reachable. The native dialog element with showModal covers most of this.

Question: Why is the modal rendered in a portal in many libraries?
Answer: A parent with overflow hidden or its own stacking order can cut off or cover the dialog. A portal puts it at the end of the body, while context and React events still work as if it were in place. A native modal dialog is drawn in the top layer, so it does not need this.

Question: Should inactive tab panels be removed or hidden?
Answer: It depends. Hiding keeps state such as typed text and makes switching fast, but all panels render at the start. Removing saves work but loses state. Activity in React 19.2 keeps the state and lowers the cost of hidden parts.

Question: Pressing Escape closes your dialog, but it does not open again later. What happened?
Answer: The browser closed the element, but the state in React still says that it is open, so setting it to open again changes nothing. Handle the cancel or close event and update the state, so that both agree.

## Autocomplete search
This is the most common longer task: a text field that shows suggestions from a server. It covers nearly everything: effects, races, keyboard, accessibility. Plan the pieces first.

- The typed text changes at once.
- Requests start only after a short pause, called **debouncing**.
- An old answer must not replace a newer one.
- States: nothing typed, loading, no results, error, results.
- Arrow keys move, Enter picks, Escape closes.

### The data hook

Separate the loading from the look. Your interviewer can then follow, and you can test each part.

```jsx
import { useEffect, useState } from "react";

export function useSuggestions(text, search, delay = 250) {
  const query = text.trim();
  const [result, setResult] = useState({ query: "", items: [], error: null });

  useEffect(() => {
    if (query === "") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const items = await search(query, controller.signal);
        if (!controller.signal.aborted) setResult({ query, items, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ query, items: [], error });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, search, delay]);

  if (query === "") return { status: "idle", items: [] };
  if (result.query !== query) return { status: "loading", items: result.items };
  if (result.error) return { status: "error", items: [] };
  return { status: "done", items: result.items };
}
```

One cleanup does two jobs. If the user types within the pause, it stops the timer, and no request is sent. If the request is already on its way, it aborts it and marks the answer as unwanted.

There is no `isLoading` state. The hook stores **for which query** the result is. If that is not the present query, it must still be loading. This can never be out of step. While loading, the old items stay visible, so that the list does not flicker.

`search` must be the same function on each render, so define it outside the component.

### The component

```jsx
import { useId, useState } from "react";

export function Autocomplete({ label, search, onPick }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const { status, items } = useSuggestions(text, search);
  const id = useId();
  const showList = open && items.length > 0;

  function pick(item) {
    setText(item.name);
    setOpen(false);
    setActive(-1);
    onPick(item);
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") return setOpen(false);
    if (!showList) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); // keeps the cursor in place
      const step = event.key === "ArrowDown" ? 1 : -1;
      const from = active === -1 && step === -1 ? 0 : active;
      setActive((from + step + items.length) % items.length);
    } else if (event.key === "Enter" && items[active]) {
      event.preventDefault();
      pick(items[active]);
    }
  }

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        autoComplete="off"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && items[active] ? `${id}-${items[active].id}` : undefined
        }
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
      />
      <ul id={`${id}-list`} role="listbox" aria-label={label} hidden={!showList}>
        {items.map((item, index) => (
          <li
            key={item.id}
            id={`${id}-${item.id}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(item)}
          >
            {item.name}
          </li>
        ))}
      </ul>
      <p role="status">
        {status === "loading" && "Searching"}
        {status === "error" && "Search failed, please try again"}
        {status === "done" && items.length === 0 && "No results"}
      </p>
    </div>
  );
}
```

### How the keyboard part works

`active` is the index of the marked option, and -1 means none. `ArrowDown` adds one. The remainder operator brings the index back to 0 after the last option. For `ArrowUp`, one is subtracted, and `items.length` is added first, because the remainder of a negative number is negative in JavaScript. From "none", the step up should land on the last option, so the code starts from 0 in that case.

Enter picks only if an option is marked. Otherwise the event goes on, and a surrounding form is sent with the typed text. Each change of the text sets `active` back to -1, since the marked place belongs to the old list.

### Details worth saying aloud

- **The focus stays in the input** the whole time. `aria-activedescendant` tells the screen reader which option is active. So the user can type and move at once.
- **Blur against click.** Pressing the mouse on an option would first blur the input, which closes the list before the click arrives. Moving the focus is the browser's default action for `mousedown`, so `preventDefault` there keeps the focus where it is.
- **Wrap around** with the remainder: from the last item down to the first.
- After a pick, the text changes and starts one more search. You can skip it by remembering the picked name and comparing.

### Follow-ups

A cache is the first one: `Map` from query to items, asked before the timer starts. Others are highlighting the match, a minimum of two letters, showing recent searches when the field is empty, and virtualizing a long list. In a real project you would take a tested combobox from a headless library and say so.

### Exercise

Write `splitMatch(name, query)` that returns the parts before, in and after the first match, ignoring upper and lower case. Then show the match in bold without using HTML strings.

### Solution

```javascript
function splitMatch(name, query) {
  const start = name.toLowerCase().indexOf(query.toLowerCase());
  if (query === "" || start === -1) return [name, "", ""];
  const end = start + query.length;
  return [name.slice(0, start), name.slice(start, end), name.slice(end)];
}

console.log(splitMatch("Green Tea", "te"));
console.log(splitMatch("Coffee", "te"));
```

Output:
```text
[ 'Green ', 'Te', 'a' ]
[ 'Coffee', '', '' ]
```

In the component: `const [before, match, after] = splitMatch(item.name, text);` and then `<>{before}<mark>{match}</mark>{after}</>`. Building an HTML string and inserting it would open a hole for scripts, since names come from outside.

### Key points

- Debounce the request, not the text field.
- One cleanup clears the timer and aborts the request, which also removes the race.
- Store the query together with its result, and "loading" follows from it.
- Keep the focus in the input and mark the active option with `aria-activedescendant`.
- Handle empty, loading, failed and "no results" on purpose.

### Questions

Question: How do you prevent an old answer from replacing a newer one in an autocomplete?
Answer: Abort the running request in the cleanup of the effect when the text changes, and check the aborted signal before setting state. Storing the query with the result adds a second check, because a result is used only if it belongs to the present query.

Question: Why do you debounce, and what would you debounce?
Answer: Without it, each key press sends a request, which loads the server and wastes answers. Debounce the value that starts the request. The text in the input must update at once, or typing feels slow.

Question: The user clicks a suggestion, and the list closes without picking it. Why?
Answer: Pressing the button moves the focus away, so the blur handler closes the list before the click event arrives. Prevent the default on mousedown of the options, so that the input keeps its focus.

Question: How would you add caching?
Answer: Keep a Map from the normalized query to its items outside the component or in a ref. Before starting the timer, look into it and use the entry at once. Limit its size or the age of entries. In a project, a query library with the query as key does this.

## Infinite scroll and pagination
A list of thousands of entries cannot be loaded at once. There are two common ways to show it in pieces: **pages** with numbers, and **infinite scroll**, which loads more when the user reaches the end. Interviewers like the second, since it combines requests, a browser API and several traps.

### Ask first

How does the server divide the data? With an **offset**, you ask for "page 3 of 20 items". If a new entry is added at the top meanwhile, all pages shift, and an item appears twice. With a **cursor**, you ask for "20 items after this one", and the server returns the cursor for the next piece. Feeds use cursors.

### Loading more

```jsx
import { useState } from "react";

export function useFeed(loadPage) {
  const [state, setState] = useState({
    items: [],
    cursor: null,
    status: "idle", // idle, loading, error, end
  });

  async function loadMore() {
    if (state.status === "loading" || state.status === "end") return;
    setState((current) => ({ ...current, status: "loading" }));
    try {
      const page = await loadPage(state.cursor);
      setState((current) => {
        const known = new Set(current.items.map((item) => item.id));
        const fresh = page.items.filter((item) => !known.has(item.id));
        return {
          items: [...current.items, ...fresh],
          cursor: page.nextCursor,
          status: page.nextCursor === null ? "end" : "idle",
        };
      });
    } catch {
      setState((current) => ({ ...current, status: "error" }));
    }
  }
  return { ...state, loadMore };
}
```

`status` tells four things that three booleans would tell badly. Items that are already known are dropped, so that keys stay unique.

### Noticing the end

A scroll handler runs very often and must measure positions. An **IntersectionObserver** is better: the browser tells you when an element comes into view. Put an empty element after the list, a **sentinel**, and observe it.

```jsx
import { useEffect, useEffectEvent, useRef } from "react";

export function Feed({ loadPage, renderItem }) {
  const { items, status, cursor, loadMore } = useFeed(loadPage);
  const sentinel = useRef(null);
  const onVisible = useEffectEvent(loadMore);

  useEffect(() => {
    if (status !== "idle") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) onVisible();
      },
      { rootMargin: "300px" }
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [status, cursor]);

  return (
    <div>
      <ul>
        {items.map((item) => (
          <li key={item.id}>{renderItem(item)}</li>
        ))}
      </ul>
      <div ref={sentinel} />
      <p role="status">
        {status === "loading" && "Loading more"}
        {status === "end" && "You have seen everything"}
      </p>
      {status === "error" && <button onClick={loadMore}>Try again</button>}
    </div>
  );
}
```

Go through the subtle points.

- `rootMargin: "300px"` starts loading before the user arrives at the end.
- The effect depends on `status` and `cursor`. When a page has loaded, `status` is `"idle"` again, the cursor is different, and a **new observer** is made. The status alone is not enough: if a page comes from a cache at once, React may batch "loading" and "idle" into one render, and the effect would see no change. An observer reports the present situation when it starts, so if the first page is too short to fill the screen, the next one loads at once. With a single observer for the whole life, nothing would happen, because the sentinel never left the view.
- `useEffectEvent` gives the observer the latest `loadMore` without a restart on each render. Before React 19.2 you would use a ref for this.
- After an error the observer stays off, and the user decides with a button. Otherwise a broken server would get endless requests.

In development, Strict Mode runs the effect twice. The first observer is disconnected before it reports, so there is one request.

### Drawbacks of infinite scroll

- The footer can never be reached.
- After a visit to an item, Back should return to the same place. You must keep the items and the scroll position.
- The page grows, so very long lists need virtualization.
- Keyboard and screen reader users can get lost.

A button "Load more" avoids several of these. For search results and admin tables, numbered pages are better, because users want to return to page 3 and send a link to it.

### Numbered pages

The part that people get wrong is the row of numbers: first, last, some around the present one, and gaps.

```javascript
function pageNumbers(current, total, around = 1) {
  const wanted = new Set([1, total]);
  for (let page = current - around; page <= current + around; page++) {
    if (page > 1 && page < total) wanted.add(page);
  }
  const sorted = [...wanted].sort((a, b) => a - b);
  return sorted.flatMap((page, index) => {
    const gap = index > 0 ? page - sorted[index - 1] : 1;
    if (gap === 2) return [page - 1, page];
    return gap > 2 ? ["gap", page] : [page];
  });
}

console.log(pageNumbers(1, 1).join(" "));
console.log(pageNumbers(3, 9).join(" "));
console.log(pageNumbers(5, 9).join(" "));
```

Output:
```text
1
1 2 3 4 gap 9
1 gap 4 5 6 gap 9
```

A gap that would hide a single number is replaced by that number. The buttons stand in a `nav` with a label, and the present one has `aria-current="page"`. Keep the page in the address.

### Exercise

The feed can change its filter. When the user picks another one, the old items must go, and a late page of the old filter must not appear. Change as little as possible.

### Solution

```jsx
function FilteredFeed({ filter }) {
  const loadPage = (cursor) => loadPosts({ filter, cursor });
  return (
    <Feed
      key={filter}
      loadPage={loadPage}
      renderItem={(post) => post.title}
    />
  );
}
```

The `key` makes a new `Feed` for each filter, with empty state. A late answer calls the setter of the old, removed component, and React ignores that. To save the server work, you could also pass an `AbortSignal`.

### Key points

- Cursors are safer than offsets when data changes while the user scrolls.
- An IntersectionObserver on a sentinel replaces scroll handlers.
- Guard against double loading, and handle error and end as their own states.
- Create a new observer after each page, so that short pages continue to load.
- Numbered pages suit data that people search and share.

### Questions

Question: How do you detect that the user has reached the end of a list?
Answer: Observe an empty element after the list with an IntersectionObserver and load the next page when it comes into view, with a margin so that it starts early. It is cheaper than a scroll handler, which runs often and must measure layout.

Question: The first page is short, the end stays visible and no more pages load. Why?
Answer: The observer reports changes of visibility. If the sentinel was visible before and after loading, there is no change. Create a new observer after each page, since it reports the present state at the start, or check again after loading.

Question: What is the difference between offset and cursor pagination?
Answer: Offset asks for a position, such as items 40 to 60. New or deleted entries shift the positions, so items repeat or are missed, and high offsets are slow in many databases. A cursor asks for the items after a given one, which stays correct, but you cannot jump to page 7.

Question: When would you advise against infinite scroll?
Answer: When users look for something specific, compare entries, need the footer or want to share a position, for example in search results or admin tables. Numbered pages in the URL or a load more button serve them better.
