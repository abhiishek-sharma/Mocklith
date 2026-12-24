---
title: In depth
level: advanced
---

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

### Key points

- The global rule is outside any cascade layer, and rules without a layer beat all layered rules.

### Questions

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

### Key points

- It is reasonable when you cannot change the HTML, such as in a third-party widget.

### Questions

Question: When is @apply a reasonable choice, and why not use it for every button?
Answer: It is reasonable when you cannot change the HTML, such as in a third-party widget. For your own buttons, a component with named variants keeps markup, behavior and style in one place and avoids inventing many class names.
