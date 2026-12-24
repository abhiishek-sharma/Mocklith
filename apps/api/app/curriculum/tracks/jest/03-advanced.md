---
title: In depth
level: advanced
---

## Snapshots and their cost
A snapshot test stores the output of a value in a file on the first run and compares later runs with it. It is quick to write and good for output that is hard to describe by hand, such as an error message or the result of a code generator. The weakness is review. When a large snapshot changes, people press update without reading, and then the snapshot records the bug as correct. Keep snapshots small, or use inline snapshots, which are stored in the test itself where reviewers see them. Remove dates, random ids and other values that change.

Commit snapshot files, and let the build server fail when one is missing instead of writing it. If you can name the property that matters, a direct check is better, because it tells the next reader what must be true. A snapshot only says that something is different from before.

```javascript
import { expect, test } from "vitest";

function formatError(field, rule) {
  return `${field}: ${rule}`;
}

test("formats a field error", () => {
  expect(formatError("email", "is required")).toMatchInlineSnapshot(
    `"email: is required"`,
  );
});
```

### Key points

- They change with nearly every edit and are too long to review, so people update them without looking.

### Questions

Question: Why do large snapshots tend to lose their value over time?
Answer: They change with nearly every edit and are too long to review, so people update them without looking. A bug is then stored as the expected result, and nothing in the snapshot says which part really matters.

## Environments, isolation and choosing a runner
Tests run in Node, where there is no page. For components, a simulated environment such as jsdom provides `document`. It does no layout and draws nothing, so sizes are zero, and a test about scrolling or visibility proves little there. Use a real browser for that. Each test file gets its own set of modules, so state in one file does not reach another. Loading those modules again for each file is a large part of the run time. Imports through an index file that loads the whole app make every test slow, so import only what you need. If a suite is stable only with one worker, the files share something outside, such as a port or a database.

Vitest uses the Vite configuration and treats ES modules and TypeScript as normal, so it suits projects that already use Vite. Jest has a long history and many plugins, but its support for native ES modules has long needed an experimental Node option, and otherwise a transform turns them into CommonJS. Neither runner checks types when it runs TypeScript with the usual transforms, so run the type checker as a separate step.

### Key points

- Jsdom has no layout engine and draws nothing, so it does not know sizes, positions or what covers what.

### Questions

Question: A test with jsdom says that an element is visible, but users cannot see it because another box covers it. Why did the test not notice?
Answer: Jsdom has no layout engine and draws nothing, so it does not know sizes, positions or what covers what. Checks that depend on layout need a real browser.
