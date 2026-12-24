---
title: In depth
level: advanced
---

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

### Key points

- Ask about the missing states: empty, loading, error and very long content.

### Questions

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

### Key points

- The review shows exactly which values or names change and which parts of the app they touch, and checks such as screenshot tests can run.

### Questions

Question: Why send design token changes through a pull request when the design file already has the new value?
Answer: The review shows exactly which values or names change and which parts of the app they touch, and checks such as screenshot tests can run. It also leaves a history, so a wrong change can be found and reverted.
