---
title: Going further
level: intermediate
---

## Acceptance criteria and splitting stories
Acceptance criteria are the conditions that must be true before a story counts as done. They turn a vague wish into something you can test, and they show disagreements before anyone writes code. Include the error cases, not only the good path. If a story is too big, split it so that each part is useful to someone. For example, first allow returns for one item, then for several. Do not split by layer, such as one story for the database, one for the API and one for the page. None of them helps a user alone, and problems show up only when the last one is joined to the others. The team also keeps a shared definition of done, for example "reviewed, tested and released", which applies to every story.

```text
Story: As a buyer, I can ask for a return within 30 days

Given an order delivered 30 days ago
When I open the order
Then I see the return button

Given an order delivered 31 days ago
When I open the order
Then I see a note that the return period has ended
```

### Key points

- None of the parts is useful to a user or can be tried alone, so there is no early feedback.

### Questions

Question: Why is it a poor idea to split a feature into a database story, an API story and a page story?
Answer: None of the parts is useful to a user or can be tried alone, so there is no early feedback. Problems between the layers appear only at the end. Split by small user outcomes that go through all layers.

## Finding work with JQL
JQL is Jira's query language. A query has fields, operators and values, joined with `AND` and `OR`, and it can end with `ORDER BY`. Saved queries, called filters, feed boards, dashboards and notifications, so one good filter can serve a whole team. Useful functions are `currentUser()`, `openSprints()` and `startOfWeek()`. Relative dates such as `-7d` keep a filter correct over time. There is a trap with empty values. `labels != urgent` does not return issues that have no label at all, because an empty field does not match the comparison. Add `labels IS EMPTY` when you want those too, and use parentheses when you mix `AND` with `OR`.

```jql
assignee = currentUser() AND statusCategory != Done
  ORDER BY priority DESC, updated ASC

project = SHOP AND type = Bug AND created >= -7d

project = SHOP AND sprint IN openSprints()
  AND (labels != urgent OR labels IS EMPTY)
```

### Key points

- Issues with no label at all are left out, because an empty field does not match the not equal comparison.

### Questions

Question: Your filter for issues that are not labelled urgent returns too few results. What is missing?
Answer: Issues with no label at all are left out, because an empty field does not match the not equal comparison. Add a condition for empty labels with OR, inside parentheses.
