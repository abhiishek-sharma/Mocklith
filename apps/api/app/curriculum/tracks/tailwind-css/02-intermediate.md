---
title: Going further
level: intermediate
---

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

### Key points

- It names the role, so the value can change for a dark theme or a new design without touching the HTML.

### Questions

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

### Key points

- The class name was probably built from parts in code.

### Questions

Question: A badge gets the class bg-red-600 at runtime, but it has no color. What went wrong?
Answer: The class name was probably built from parts in code. Tailwind scans the source text and never saw the full name, so it created no CSS for it. Map the values to complete class names.
