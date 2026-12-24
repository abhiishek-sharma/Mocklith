---
title: From design to code
level: intermediate
---

## Dev Mode, exact values and exports
Figma has a view for developers called **Dev Mode**. A switch in the toolbar, or Shift+D, turns it on. It hides the drawing tools and puts the things you need in front: sizes, spacing, tokens, code and exports. What you can use depends on the plan and on the kind of seat you have. Without it, you can still select layers and read their properties.

### What it shows

- A **box model** of the selected layer with its size, padding and border.
- Distances to other elements, when you move over them.
- The **names of tokens** next to raw values.
- Code for CSS, iOS or Android, for each property.
- The properties of a component, with a link to its main component and its notes.
- **Annotations**, which are notes that a designer attaches to a layer, such as "opens the date picker".
- The mark **Ready for dev** on frames and sections, and a list of everything that has it.
- **Compare changes**: the frame today next to an older version, with the differences.

The last point is valuable. If a design changes after you have started, you do not have to search for the difference by eye.

### Generated code is a hint

The code panel describes how a layer looks. It may give you something like this:

```css
display: flex;
width: 342px;
padding: 12px 16px;
align-items: center;
gap: 8px;
border-radius: var(--radius-md, 8px);
background: var(--color-surface, #FFF);
```

Read it critically. `width: 342px` is not a rule. It is what remains of a 390 pixel frame after 24 pixels of padding on both sides, and in your page it should be `width: 100%`. The generator does not know your components, your class names, the states, or that this box should be a `button`. Take the gap, padding, radius and token names. Decide the rest yourself.

Some organizations connect design components with their real code. Then the panel shows how to use **your** component, with the right import and props, and no generated CSS. This is worth asking for.

### Which numbers to trust

| Value | Trust it? |
|---|---|
| gap, padding, radius | yes, above all if it is a token |
| font size, line height | yes, convert the units |
| width, height | only if the element is set to fixed |
| x, y | hardly ever |
| color with a token name | yes, use the token |
| color without a name | ask |

### Exporting assets

Select a layer, and choose a format in the export section.

| Format | Use for |
|---|---|
| SVG | icons, logos, simple drawings |
| PNG | pictures with transparency, screenshots |
| JPG, WebP, AVIF | photos, usually made from a large original |
| PDF | print |

An **SVG** is text that describes shapes. It is sharp at every size and can be colored with CSS. Export the frame around the icon and not only the shape. If the frame is 24 by 24, all icons keep the same size and the same empty space, and they line up.

After the export, clean it up: remove a fixed width and height if the CSS sets them, and replace the color with `currentColor`, so the icon takes the color of the text around it.

```html
<button type="button" class="icon-button" aria-label="Close">
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none"
       stroke="currentColor" stroke-width="2" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
</button>
```

The icon has no text, so the button gets its name from `aria-label`, and the picture itself is hidden from screen readers.

### Photos and sharp screens

A photo that is shown 400 CSS pixels wide needs about 800 real pixels on a screen with double density. So export it at 2x, and let the browser choose:

```html
<img src="shop-400.jpg" width="400" height="300" alt="Shelves with tea"
     srcset="shop-400.jpg 1x, shop-800.jpg 2x">
```

`width` and `height` reserve the room before the picture arrives, so the page does not jump. Do not export text as an image. It cannot be translated, selected or read aloud.

### Exercise

You select a text field in Dev Mode and see: `width: 326px; height: 44px; padding: 10px 12px; border: 1px solid #D0D7DE; border-radius: 6px; font-size: 16px; line-height: 24px;`. The panel shows the token `color/border` for the border. Write the CSS that you would really use.

### Solution

```css
.field {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  font-size: 1rem;
  line-height: 1.5;
}
```

The width comes from the frame and becomes 100 percent. The height is a minimum, so the field can grow with a larger font. The color uses the token. For the radius, ask if there is a token too.

### Key points

- Dev Mode shows sizes, tokens, annotations, exports and differences between versions.
- Generated code describes a picture, so take single values from it and build with your own components.
- Widths and positions are usually results of the frame and not rules.
- Export icons as SVG with their frame, use `currentColor`, and give icon buttons a name.

### Questions

Question: Why should you not paste the code from the design tool straight into your app?
Answer: It knows how the element looks, but not your components, naming, states, responsive behavior or accessibility needs. It often contains fixed widths that are only a result of the frame. I use it to read exact values and tokens and build with our own components.

Question: Why do you export the frame of an icon and not only its shape?
Answer: The frame has the same size for all icons, for example 24 by 24, and contains the empty space that centers the shape. If I export only the shape, each icon has a different size, and they no longer line up.

Question: What does currentColor do in an SVG icon?
Answer: It takes the text color of the element around it. So the icon changes with hover, disabled states and dark mode without a second file and without extra CSS.

Question: The design has changed since you started. How do you find out what is different?
Answer: I use the compare view or the version history to see the old and new frame side by side, and read the comments. Then I update the ticket with the differences and tell the team if they change the effort.

## Handoff and working with designers
**Handoff** is the moment when a design goes from the designer to the developer. In weak teams it is a wall: a file is thrown over it, and four weeks later the designer sees something that was not meant. In good teams it is a talk that starts early and goes on until the release.

### Start before the design is finished

Ask to see early sketches. A question that costs five minutes at that point can cost a week later: "This table sorts by a value that the server does not have", "We already have a component for this", "This animation is hard on old phones". You also learn the reason behind the design, and with the reason you can make small decisions alone.

### What a design leaves out

A design usually shows a perfect moment: a short name, three items, a fast network. Go through this list before you start:

```text
Content     empty, one item, 10,000 items, a name with 60 letters,
            no picture, another language with longer words
Loading     first time, more items, saving
Errors      no network, refused, not found, invalid input
Rights      what does a user see who may only read?
Input       keyboard order, focus mark, touch, paste
Sizes       400 to 1200 pixels wide, text at 200 percent
Time        changed by someone else meanwhile, signed out
```

You do not need a drawing for each. Often one sentence is enough: "For errors, we use the standard message above the form."

### Asking well

Bring a proposal together with the question. Compare:

- "What happens with long names?"
- "Names can have 60 letters. I would cut them after one line with three dots and show the full name in the details. Is that fine?"

The second can be answered with one word. Collect small questions and discuss them in one short call, and write the answer as a comment in the file or in the ticket. An answer in a private chat is lost for the next person.

### When you cannot build it as drawn

Do not change a design in silence, and do not build something that you know is broken. Say what the problem is, what it costs, and what you would do:

> "The filter needs a new search index, which takes about a week. If we filter only by status and date, it is one day. Which one do you prefer for the first version?"

Now it is a decision about value, and the designer and the product owner can make it. "That is not possible" is almost never true, and it ends the talk.

### Showing the result early

Show a first version as soon as it runs, even with rough edges, for example on a preview address for the pull request. Let the designer click. Words such as "it feels heavy" become clear when both look at the same screen. This check is often called **design review** or design QA. Agree on what is worth fixing: a wrong token yes, a half pixel in the text no.

A simple rule for differences: the design leads in how it looks, the code leads in how the platform behaves. A select box on a phone, for example, should open the way that phone users know.

### Who changes the file?

If you find a mistake in the design, such as a missing token, tell the designer or fix it if your team allows it. The file must not stay behind the product. A design that shows an old version misleads the next developer. If something was decided during coding, somebody must write it into the file.

### Estimating from a design

Look for these before you give a number: components that do not exist yet, data that no API gives, states that are not drawn, new patterns such as drag and drop, and animation. A screen of known components can take a day. The same picture with one new date picker can take two weeks.

### Exercise

You get a design for a "Team members" page: a table with photo, name, role and a menu with the entry "Remove". It shows five people. Write six questions, each with a proposal.

### Solution

1. No members yet: a short text and the button "Invite someone"?
2. 500 members: a search field and pages of 50?
3. Remove: a dialog that names the person, and a message with "Undo" afterwards?
4. Can I remove myself or the last administrator? I would disable the entry and explain why.
5. On a phone: each row becomes a card with name and role, and the menu stays on the right?
6. Users without the right to manage: the same table without the menu?

The fourth question is the most important, because the wrong answer locks people out.

### Key points

- Take part before the design is finished, and learn the reason behind it.
- Go through content, loading, errors, rights, input and sizes for each screen.
- Ask questions together with a proposal, and write the answer where others find it.
- If something is too expensive or broken, offer options with their costs.
- Show a working version early and update the file when a decision changes.

### Questions

Question: You receive a design with a phone frame and a desktop frame, each with ideal data. What do you ask for before you build?
Answer: I ask about the missing states: empty, loading, error, very long content and missing rights. I also ask how the layout behaves between the two widths, and about keyboard use and focus. For each point I bring a proposal, so it can be decided quickly.

Question: A designer insists on something that would take three weeks. How do you handle it?
Answer: I ask what the user should gain from it. Then I explain where the effort comes from and offer one or two cheaper ways to reach the same goal, with their costs. The designer and product owner can then decide. If the expensive way is chosen for a good reason, I build it.

Question: What do you do if the result differs from the design in small details?
Answer: I check whether it is a real mistake, such as a wrong token or gap, and fix it. Differences that come from how browsers draw text are normal. For the rest I look at it together with the designer, and we agree which details matter.

Question: Where do you record a decision that was made in a call?
Answer: In the ticket or as a comment on the exact frame, and the design file gets updated. A decision in a chat or in memory is lost for the next developer, who will then build the old version.

## Build a screen from a design, step by step
In this lesson you turn a small design into working code. It is a screen "My orders". Here is what the file shows:

```text
Frame "My orders / phone"   390 wide, vertical, gap 24, padding 24 16
  Title "My orders"         text style title/large
  List                      vertical, gap 12, fill
    Order card              vertical, gap 8, padding 16, radius 12
      Row                   horizontal, gap 8, center
        Number "No. 1042"   text style body/strong, fill
        Badge "Delivered"   hug, padding 2 8, radius 999
      Date and price        horizontal, gap auto, text color muted
```

The desktop frame is 1200 wide and shows the cards in three columns. The badge has the variants Open, Delivered and Returned.

### Step 1: Read and ask

What is missing? The empty list, loading, an error, a long status in another language, and what a click on a card does. The answers: a card is a link to the order, the empty list shows a text with a link to the shop, and errors use the standard message.

### Step 2: Choose the elements

First write HTML without any style. The list is a list, so screen readers can say "list with 3 items". Each card has one link.

```html
<main class="orders">
  <h1>My orders</h1>
  <ul class="order-list">
    <li class="order-card">
      <div class="order-row">
        <h2 class="order-number"><a href="/orders/1042">No. 1042</a></h2>
        <span class="badge" data-tone="success">Delivered</span>
      </div>
      <p class="order-meta">
        <time datetime="2026-03-14">14 March 2026</time>
        <span>48.00 EUR</span>
      </p>
    </li>
  </ul>
</main>
```

The status is a text and not only a color, so everyone can read it. `time` gives the date in a form for machines.

### Step 3: Tokens and layout

Now translate the boxes from the outside to the inside. The values are the ones from the file, through tokens:

```css
.orders {
  display: grid;
  gap: var(--space-6);
  max-width: 1200px;
  margin-inline: auto;
  padding: var(--space-6) var(--space-4);
}

.order-list {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}
```

With 1168 pixels of room, three columns of 320 and two gaps of 12 fit, so the desktop frame comes out without a media query.

### Step 4: The card and its states

```css
.order-card {
  position: relative;
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}

.order-card:hover { border-color: var(--color-border-strong); }

.order-card:focus-within {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.order-number a::after { content: ""; position: absolute; inset: 0; }

.order-row, .order-meta { display: flex; align-items: center; gap: 8px; }
.order-number { flex: 1 1 0; min-width: 0; margin: 0; font-size: 1rem; }
.order-meta { justify-content: space-between; margin: 0; }
```

The line with `::after` is a useful trick. An invisible layer of the link covers the whole card, so a click anywhere opens the order, and there is still only one link for keyboards and screen readers. The card needs `position: relative` for it.

### Step 5: Variants of the badge

The variant in the design becomes a small map in the component. Words for people and names for styles stay separate:

```tsx
const STATUS = {
  open: { label: "Open", tone: "info" },
  delivered: { label: "Delivered", tone: "success" },
  returned: { label: "Returned", tone: "neutral" },
} as const;

export function StatusBadge({ status }: { status: keyof typeof STATUS }) {
  const { label, tone } = STATUS[status];
  return <span className="badge" data-tone={tone}>{label}</span>;
}
```

If the server sends a new status, the type check shows where the map must grow.

### Step 6: Check

1. Put the page next to the design at 390 and at 1200 pixels. Look at space first, then text, then color.
2. Drag the window through all widths.
3. Use a number with 30 digits and the status "Partly returned".
4. Set the browser text to 200 percent.
5. Use only the Tab key. Is it always clear where you are?
6. Switch to dark mode. A white box means a raw color somewhere.
7. Show it to the designer.

### Exercise

Write the empty state in HTML. It has a short title, a sentence, and a link to the shop. Say where it goes in the page.

### Solution

```html
<main class="orders">
  <h1>My orders</h1>
  <section class="empty">
    <h2>No orders yet</h2>
    <p>Your orders will appear here after you buy something.</p>
    <a class="button" href="/shop">Go to the shop</a>
  </section>
</main>
```

It replaces the whole list, and the page title stays, so users know where they are. An empty `ul` would tell a screen reader about a list with nothing in it. The link goes to another page, so it is an `a` and not a `button`, even if it looks like one.

### Key points

- Read the boxes from outside to inside, ask about the missing states, and then write HTML before CSS.
- Use elements with a meaning, such as `ul`, `time`, `h2` and `a`.
- A single link that covers the card gives a large click area without a second link.
- Test with long texts, all widths, large text, the keyboard and dark mode.

### Questions

Question: How do you go from a design to code? Describe your steps.
Answer: I read the structure and the tokens and ask about missing states. Then I write semantic HTML, add layout from the outside to the inside with gap and padding, and then colors, text and states. In the end I check all widths, long content, keyboard use and dark mode, and show it to the designer.

Question: How do you make a whole card clickable without hurting accessibility?
Answer: I keep one real link inside, usually the title, and stretch its `::after` layer over the card, which is positioned relative. The whole card reacts to a click, while keyboard and screen reader users meet one link with a clear name. Buttons inside need a higher position so that they stay clickable.

Question: The desktop design shows three columns. Do you need a media query?
Answer: Often not. A grid with `auto-fill` and a minimum card width gives one column on a phone and three on the wide frame, and sensible steps in between. I use a media query if the design wants a change that does not follow from the available room.
