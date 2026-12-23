---
title: Tailwind CSS
group: frameworks
summary: Style pages with utility classes, a shared theme and a small generated stylesheet.
aliases: Tailwind, TailwindCSS
---

# Basic

## Utility classes instead of custom CSS
Tailwind gives you small classes that each do one thing: `p-4` adds padding, `flex` turns on flexbox, `text-lg` sets the text size. You combine them in the HTML and rarely write your own CSS. You do not have to invent class names, and changing one element cannot break another page. The values come from a shared scale, so spacing and colors stay consistent. This is different from inline styles, which have no scale and cannot express hover states or screen sizes. The cost is long class lists. Handle repetition with components or loops in your template language, not by copying the list.

```html
<article class="flex gap-4 rounded-lg border border-gray-200 p-4">
  <img class="size-16 rounded-full" src="/photo.jpg" alt="Portrait" />
  <div>
    <h2 class="text-lg font-semibold">Weekly report</h2>
    <p class="text-sm text-gray-600">Ready to read</p>
  </div>
</article>
```

Question: How are utility classes better than writing the same rules in a style attribute?
Answer: They use a fixed scale of sizes and colors, so the design stays consistent. They also support hover, focus, dark mode and screen sizes, which a style attribute cannot do.

## Variants for states and screen sizes
A prefix called a variant says when a class applies. `hover:bg-blue-700` works while the pointer is over the element, `focus-visible:` for keyboard focus, and `dark:` for dark mode. Screen sizes work the same way, and they are mobile first. A class without a prefix applies to every size. `md:flex-row` applies from the medium width upward, not only at that width. So write the small-screen layout first and add changes for larger screens. A common mistake is to use `sm:` for phones. It means the small breakpoint and everything wider, so it does not apply on most phones.

```html
<div class="flex flex-col gap-4 md:flex-row">
  <aside class="md:w-64">Menu</aside>
  <main class="flex-1">
    <button
      class="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700
             focus-visible:outline-2 disabled:opacity-50"
    >
      Save
    </button>
  </main>
</div>
```

Question: You write sm:text-center to center text on phones, but it stays left on a phone. Why?
Answer: The sm prefix applies from that width upward, and phones are usually narrower. Use text-center without a prefix for small screens, and change it for larger ones with a prefix.

# Intermediate

## Your theme lives in CSS variables
A project needs its own colors, fonts and spacing. In Tailwind version 4 you define them in your CSS file inside `@theme`. Each variable creates matching classes: `--color-brand` gives you `bg-brand`, `text-brand` and `border-brand`. Version 3 used a JavaScript config file for the same purpose, and you will still meet it in older projects. The variables are also normal CSS variables, so other styles and scripts can read them.

Name colors by their role, such as `surface` or `danger`, not only by their look. Then a dark theme can change the values in one place. Square brackets, as in `w-[437px]`, set a single free value. Many of them are a sign that the theme lacks something.

```css
@import "tailwindcss";

@theme {
  --color-brand: oklch(0.55 0.18 255);
  --color-surface: #ffffff;
  --font-heading: "Inter", sans-serif;
  --breakpoint-3xl: 120rem;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-surface: #111827;
  }
}
```

Question: Why is a color name such as surface more useful than white in a theme?
Answer: It names the role, so the value can change for a dark theme or a new design without touching the HTML. A class called white that shows a dark color would be confusing.

## Class names must appear in full
Tailwind reads your source files as plain text, looks for words that could be classes, and creates CSS only for those it finds. This keeps the stylesheet small. It does not run your code. If you build a name from parts, such as `"bg-" + color + "-600"`, the full name never appears in the file, so no CSS is made. It may still seem to work when the same class is used elsewhere, and then break after an unrelated change.

Write the complete names, for example in an object that maps a status to its classes. For a value that is known only at runtime, such as a color from a database, use a `style` attribute or a CSS variable. Files that are ignored by Git, such as installed packages, are not scanned by default in version 4. Add them with `@source`.

```jsx
const styles = {
  paid: 'bg-green-100 text-green-800',
  open: 'bg-yellow-100 text-yellow-800',
  late: 'bg-red-100 text-red-800',
};

export function StatusBadge({ status }) {
  return (
    <span className={`rounded px-2 py-1 text-sm ${styles[status]}`}>
      {status}
    </span>
  );
}
```

Question: A badge gets the class bg-red-600 at runtime, but it has no color. What went wrong?
Answer: The class name was probably built from parts in code. Tailwind scans the source text and never saw the full name, so it created no CSS for it. Map the values to complete class names.

# Advanced

## Order, layers and conflicting classes
If an element has `p-2 p-6`, the order in the `class` attribute does not decide. Both rules have the same strength, so the one that comes later in the generated CSS wins. This hurts reusable components: a caller passes `p-6` to override the inner `p-2`, and the result depends on Tailwind's own sorting. Fix it with explicit options such as `size="large"`, or use a merge helper that removes the earlier class of a conflicting pair. The helper has a cost at runtime and must know your custom classes.

Version 4 puts its output in native CSS cascade layers. Rules outside any layer always beat layered ones, whatever their selector. So an old global rule such as `a { color: blue }` overrides `text-white`. Put your own base rules in `@layer base` and small components in `@layer components`, so utilities can still win.

```css
@import "tailwindcss";

@layer base {
  a {
    color: var(--color-brand);
  }
}

@layer components {
  .prose-note {
    border-left: 4px solid var(--color-brand);
    padding: 1rem;
  }
}
```

Question: Your global CSS file sets the link color, and Tailwind text color classes no longer work on links. Why?
Answer: The global rule is outside any cascade layer, and rules without a layer beat all layered rules. Tailwind's utilities are in a layer. Move the global rule into the base layer.

## Keeping a large codebase consistent
In a large app the risk is not the size of the CSS, which grows slowly because classes are reused. The risk is a hundred slightly different buttons. Put the shared look into real components with a few named variants, and let teams use those. `@apply` can move utilities into a CSS class, but if you use it everywhere you are back to inventing names and lose the benefit. Keep it for places where you do not control the HTML, such as a third-party widget.

Components also need to adapt to the space they get, not only to the screen. Container queries do that: mark a parent with `@container` and use variants such as `@md:` inside. Define the allowed choices in the theme, sort classes with the official formatter plugin, and look for free bracket values in code review.

```jsx
const variants = {
  primary: 'bg-brand text-white hover:bg-brand/90',
  quiet: 'bg-transparent text-brand hover:bg-brand/10',
};
const sizes = { small: 'px-2 py-1 text-sm', large: 'px-5 py-3 text-base' };

export function Button({ variant = 'primary', size = 'small', ...props }) {
  return (
    <button
      className={`rounded font-medium ${variants[variant]} ${sizes[size]}`}
      {...props}
    />
  );
}
```

Question: When is @apply a reasonable choice, and why not use it for every button?
Answer: It is reasonable when you cannot change the HTML, such as in a third-party widget. For your own buttons, a component with named variants keeps markup, behavior and style in one place and avoids inventing many class names.
