---
title: Figma for developers
group: tools
summary: Read a design correctly and turn it into solid components and styles.
aliases: Figma, Figma Dev Mode, design handoff
---

# Basic

## Reading a design file
Figma is a design tool that runs in the browser, so designers and developers look at the same file. Click an element to see its size, spacing, color and text style. Dev Mode is a view made for developers. It shows these values together with code suggestions, though access to it depends on your seat in the plan. Use the code it shows as a hint and not as a finished component. It knows the picture but not your class names, your layout or your accessibility needs. Pages in a file often hold old ideas too. Before you build, ask which frame is final, or look for the mark that a section is ready for development.

```css
/* Values shown for a selected button */
padding: 12px 16px;
border-radius: 8px;
background: #1f6feb;
font: 600 14px/20px Inter, sans-serif;
```

Question: Why should you not paste the code from the design tool straight into your app?
Answer: The tool knows how the element looks, but not your existing components, naming, responsive behavior or accessibility needs. Use it to read exact values and then build with your own components and styles.

## Auto layout maps to flexbox
Designers can place items freely or use auto layout. A frame with auto layout has a direction, a gap, padding and an alignment, which match `flex-direction`, `gap`, `padding` and `align-items` in CSS. Each child also says how it takes up space. "Hug" means as big as its content, "fill" means it takes the space that is left, and "fixed" means a set size. If you read these settings, you know how the layout should react when the text gets longer. If a frame has no auto layout, the positions are only numbers. Do not copy them as absolute positions. Work out the intended structure, or ask, because a fixed layout breaks with the first long name or larger font.

```css
/* Auto layout: horizontal, gap 8, padding 16, centered */
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
}

.row .title { flex: 1 0 0; min-width: 0; } /* "fill" */
.row .badge { flex: none; }                /* "hug"  */
```

Question: What do the settings hug and fill tell you about how to write the CSS?
Answer: Hug means the element is as large as its content, so it should not stretch. Fill means it takes the free space, so it should grow in the flex row. They show how the layout behaves when the content changes.

# Intermediate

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

Question: Why should components use a token such as color-action and not blue-600 directly?
Answer: The meaning stays the same when the theme or the brand changes, and only the value it points to is replaced. If components use the base color, dark mode or a new brand means editing each of them.

# Advanced

## What a design leaves out
A design usually shows a perfect moment: a short name, three items, a fast network. Real screens also have empty lists, loading, errors, very long text, missing pictures and people without permission. Go through these states before you start, and ask for the ones that matter. This is much cheaper than finding them in review. The same is true for sizes between the phone frame and the desktop frame. Agree on what wraps, what shrinks and what disappears.

Accessibility is often not drawn either. Check the contrast of text, the order in which the keyboard moves, a visible focus mark, labels for icon buttons and what a screen reader should say. Text must grow when the user raises the font size, so fixed heights are risky. If a design cannot meet such a need, bring the problem together with one or two solutions. Do not change the design in silence, and do not build something you know is broken.

```text
Questions for a list screen
- Nothing in the list yet? Nothing found by the search?
- Loading for the first time? Loading more?
- The request failed: what can the user do?
- A name with 60 characters? 10,000 rows?
- Keyboard order, focus mark, labels for icon buttons?
- Width between 400 and 1200 pixels?
```

Question: You receive a design with a phone frame and a desktop frame, each with ideal data. What do you ask for before you build?
Answer: Ask about the missing states: empty, loading, error and very long content. Also ask how the layout behaves between the two widths, and about keyboard use, focus and labels, since these are seldom drawn.

## Keeping design and code in step
Design files and code drift apart as soon as each is changed by hand. First decide which side is the source for each thing. Many teams let the design file lead for token values and the code lead for behavior. Then make the path automatic. Export tokens as data, turn them into CSS and other formats with a script, and send each change through a pull request. A renamed token is then a visible change with a review and not a surprise. Linking design components to the real code components lets people who open the design see the right import and props.

A design system also needs rules for change. Give it versions, keep a list of changes, and mark old parts as deprecated before you remove them. Add screenshot tests for components to catch changes by accident. Watch how often teams copy a component and edit it. Many copies usually mean that the system lacks something they need. A strict rule against copies does not solve that, but a clear way to add a variant does.

```json
{
  "color": {
    "action": {
      "$type": "color",
      "$value": "{color.blue.600}",
      "$description": "Buttons and links"
    }
  }
}
```

Question: Why send design token changes through a pull request when the design file already has the new value?
Answer: The review shows exactly which values or names change and which parts of the app they touch, and checks such as screenshot tests can run. It also leaves a history, so a wrong change can be found and reverted.
