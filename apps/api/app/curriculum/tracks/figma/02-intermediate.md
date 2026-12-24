---
title: Going further
level: intermediate
---

## Components and variants become props
A component in Figma is one main copy, and the instances of it follow its changes. Variants show the kinds of one component, such as size, style and state. This fits well with components in code: a variant property like `size` becomes a prop, and text that changes becomes another one. Agree with designers on the same names on both sides, so everyone means the same thing. Not every variant is a prop, however. Hover, focus and pressed are states that the browser handles, so they belong in CSS. If an instance in a design differs from the main component, ask whether that is on purpose. It may be a mistake, or a new variant that the design system needs.

```typescript
type ButtonProps = {
  size: "small" | "medium";              // variant property "Size"
  tone: "primary" | "quiet" | "danger";  // variant property "Tone"
  label: string;                         // text property
  disabled?: boolean;
};
// Hover and focus are variants in the design file, but CSS states in code.
```

### Key points

- Size becomes a prop, and so does disabled, because the app decides it.

### Questions

Question: A button in Figma has the variants Size and State, where State is default, hover or disabled. Which of these become props?
Answer: Size becomes a prop, and so does disabled, because the app decides it. Hover comes from the browser and belongs in CSS, so it is not a prop.

## Variables and design tokens
A design token is a named value, such as `color-text-muted` in place of a hex code. In Figma, variables hold such values and can have modes, for example light and dark. In code, the same names become CSS variables. It helps to have two layers. Base tokens list what exists, such as `blue-600`. Meaning tokens say what a value is for, such as `color-action`, and point to a base token. Components use only the meaning layer. Then dark mode changes where the meaning tokens point, and no component needs an edit. The trap is a token that is named after its look, like `light-gray-text`. In dark mode the name is simply wrong.

```css
:root {
  --blue-600: #1f6feb;
  --blue-300: #79b8ff;
  --color-action: var(--blue-600);
}

[data-theme="dark"] {
  --color-action: var(--blue-300);
}

.button { background: var(--color-action); }
```

### Key points

- The meaning stays the same when the theme or the brand changes, and only the value it points to is replaced.

### Questions

Question: Why should components use a token such as color-action and not blue-600 directly?
Answer: The meaning stays the same when the theme or the brand changes, and only the value it points to is replaced. If components use the base color, dark mode or a new brand means editing each of them.
