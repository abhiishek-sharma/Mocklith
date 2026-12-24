---
title: Going further
level: intermediate
---

## Pagination for long lists
Never return a whole table in one response. With offset pagination the client asks for a limit and a number of rows to skip. It is simple and lets users jump to a page, but the database still has to walk over the skipped rows, so far pages get slow. It also goes wrong when data changes: if a new row appears at the top, an item can show up twice or be missed. Cursor pagination instead asks for the items after a given position, usually the last sort value and id. That stays fast with an index and stable while rows are added. Its cost is that you cannot jump straight to page 50. The sort order must be unique, so add the id as a tie breaker.

```python
rows = [{"id": n} for n in range(9, 0, -1)]


def page(after=None, limit=3):
    left = [r for r in rows if after is None or r["id"] < after]
    items = left[:limit]
    more = len(left) > limit
    return [r["id"] for r in items], items[-1]["id"] if more else None


items, cursor = page()
print(items, cursor)
rows.insert(0, {"id": 10})
print(page(after=cursor))
```

Output:
```text
[9, 8, 7] 7
([6, 5, 4], 4)
```

### Key points

- With an offset every row moves down by one, so the user sees an item twice.

### Questions

Question: New items are added to the top of a list while a user pages through it. How do offset and cursor pagination behave?
Answer: With an offset every row moves down by one, so the user sees an item twice. A cursor continues after the last item seen, so new rows at the top do not affect the next page.

## Full and partial updates
`PUT` sends the complete new version of a resource, and what the client leaves out is meant to be gone. `PATCH` sends only the change. With the common JSON merge patch format, a field you leave out stays as it is, and a field set to `null` is removed. The server must therefore tell "not sent" apart from "sent as null", which some JSON libraries hide by turning both into the same empty value. Another trap is to save every field the client sends. If a user can add `"role": "admin"` to the body and the server stores it, you have a security hole. Accept only a list of fields that this user may change.

```python
def merge(current, patch, allowed):
    result = dict(current)
    for key, value in patch.items():
        if key not in allowed:
            continue
        if value is None:
            result.pop(key, None)
        else:
            result[key] = value
    return result


user = {"name": "Mina", "phone": "555-0100", "role": "member"}
patch = {"phone": None, "role": "admin"}
print(merge(user, patch, {"name", "phone"}))
```

Output:
```text
{'name': 'Mina', 'role': 'member'}
```

### Key points

- A missing field means leave it unchanged, while null means remove it.

### Questions

Question: In a merge patch, why must the server tell a missing field apart from a field set to null?
Answer: A missing field means leave it unchanged, while null means remove it. If the code treats both the same way, it either deletes data the client never mentioned or cannot clear a field at all.

## Who you are and what you may do
Authentication finds out who is calling. Authorization decides what that caller may do. REST requests are stateless, so each one carries its proof, often a token in the `Authorization` header, sent only over HTTPS. Answer 401 when the proof is missing or invalid, and 403 when the caller is known but not allowed. The most common serious mistake is to check only that someone is signed in. If `/orders/17` returns any order to any user, a person can change the number and read the orders of others. Check on the server, for each object, that it belongs to the caller. Do not put tokens in the URL, because URLs end up in logs and browser history.

```python
orders = {17: {"owner": "mina", "total": 25}}


def get_order(user, order_id):
    if user is None:
        return 401
    order = orders.get(order_id)
    if order is None or order["owner"] != user:
        return 404
    return 200


print(get_order(None, 17), get_order("omar", 17), get_order("mina", 17))
```

Output:
```text
401 404 200
```

### Key points

- A 403 confirms that the order exists, which gives Omar information he should not have.

### Questions

Question: The example returns 404 when Omar asks for Mina's order. Why might you prefer that to 403?
Answer: A 403 confirms that the order exists, which gives Omar information he should not have. A 404 hides it, and the important part, the check that the order belongs to the caller, is the same.
