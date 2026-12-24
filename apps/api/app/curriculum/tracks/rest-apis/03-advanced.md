---
title: In depth
level: advanced
---

## Safe retries with idempotency keys
A client sends a payment, the connection drops, and it does not know whether the payment happened. To make `POST` safe to repeat, the client creates a unique key for the action and sends the same key with each retry, often in an `Idempotency-Key` header. The server stores the key together with the result. If it sees the key again, it returns the stored result and does no work. Two details matter. Save the key and the effect in one transaction, or enforce uniqueness in the database, so two retries at the same moment cannot both win. And refuse a key that returns with a different body.

Clients should wait longer after each failure and add some random delay, so that thousands of them do not retry together. They should respect the `Retry-After` header on 429 and 503 answers.

```python
results = {}
charges = []


def pay(key, amount):
    if key in results:
        saved_amount, response = results[key]
        return response if saved_amount == amount else "key reused"
    charges.append(amount)
    results[key] = (amount, f"payment {len(charges)}")
    return results[key][1]


print(pay("k-1", 30), pay("k-1", 30), pay("k-1", 99), pay("k-2", 30))
print("charges:", len(charges))
```

Output:
```text
payment 1 payment 1 key reused payment 2
charges: 2
```

### Key points

- If they are saved separately, a crash between the two leaves a payment without its key, and the retry charges again.

### Questions

Question: Why must the server save the idempotency key and the payment in the same transaction?
Answer: If they are saved separately, a crash between the two leaves a payment without its key, and the retry charges again. Two retries at the same time could also both pass the check. One transaction with a unique key prevents both.

## Caching and conflicts with ETags
An `ETag` is a short label for one version of a resource. The client stores it and later asks with `If-None-Match`. If nothing changed, the server answers 304 with no body, which saves bandwidth. The same label prevents lost updates. Suppose two people load version 7 and both save. Without a check, the second save silently removes the first. If the client sends `If-Match` with the label it read, the server updates only when the version is still the same, and otherwise answers 412. The comparison and the write must be one atomic step on the server.

`Cache-Control` says who may store a response and for how long. Mark personal data `private` or `no-store`. Note that `no-cache` does not mean "do not store". It means "check with the server before each use".

```python
doc = {"version": 7, "text": "draft"}


def save(text, if_match):
    if if_match != doc["version"]:
        return 412
    doc.update(version=doc["version"] + 1, text=text)
    return 200


print(save("Mina's edit", 7))
print(save("Omar's edit", 7))
print(doc)
```

Output:
```text
200
412
{'version': 8, 'text': "Mina's edit"}
```

### Key points

- Each client sends the version it read in an If-Match header.

### Questions

Question: Two people edit the same record and the later save wipes out the earlier one. How do ETags prevent this?
Answer: Each client sends the version it read in an If-Match header. The server writes only if that is still the current version, so the second save gets 412 and must load the new version before trying again.

## Changing an API without breaking clients
Once others use your API, each field is a promise. Adding an optional request field or a new response field is normally safe, as long as clients ignore fields they do not know. Removing or renaming a field, changing its type or meaning, or requiring a new one breaks people. A new value in a list of statuses can break clients too, if their code handles only the old ones. When you must break something, run the new version next to the old one, for example under `/v2` or behind a version header, and announce an end date. Measure who still calls the old version before you turn it off.

For a rename you often need no new version. Send both the old and the new field for a while, move the clients over, then remove the old one. Contract tests in your build can compare the API description with the last release and stop an accidental break.

### Key points

- Adding a new optional field is usually safe, because clients should ignore unknown fields.

### Questions

Question: Which changes to a JSON response are usually safe for existing clients, and which are not?
Answer: Adding a new optional field is usually safe, because clients should ignore unknown fields. Removing or renaming a field, or changing its type or meaning, breaks them, and even a new status value can surprise code that expects only the old ones.
