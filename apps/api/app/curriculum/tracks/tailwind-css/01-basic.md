---
title: The basics
level: basic
---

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

### Key points

- They use a fixed scale of sizes and colors, so the design stays consistent.

### Questions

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

### Key points

- The sm prefix applies from that width upward, and phones are usually narrower.

### Questions

Question: You write sm:text-center to center text on phones, but it stays left on a phone. Why?
Answer: The sm prefix applies from that width upward, and phones are usually narrower. Use text-center without a prefix for small screens, and change it for larger ones with a prefix.
