---
title: Interview preparation
level: advanced
---

## Quick questions and tricky cases
REST comes up in nearly every backend and frontend interview, because it shows in a few minutes how somebody thinks. There are quick facts, "what is wrong here?" cases, and a design task. This lesson trains the first two. Read a question, answer aloud, then compare.

### Facts you must not mix up

| They ask | Short answer |
|---|---|
| safe or idempotent? | asks for no change, or can be repeated without further effect |
| PUT or PATCH? | the whole new state, or only the change |
| PUT or POST to create? | the client knows the address, or the server chooses it |
| 401 or 403? | unknown caller, or known and not allowed |
| 400, 409 or 422? | unreadable, clash with the state, readable but wrong |
| 301 or 308? | the second keeps the method |
| 502, 503 or 504? | nonsense from behind, not now, too slow behind |
| `no-cache` or `no-store`? | ask before use, or never store |
| `If-None-Match` or `If-Match`? | save a download, or protect a write |
| offset or cursor? | can jump but shifts, or stable but only onwards |
| ID token or access token? | for the app about the user, or for the API about access |
| authentication or authorization? | who you are, or what you may do |

### What is wrong here?

**Case 1**

```http
GET /api/deleteUser?id=5 HTTP/1.1

HTTP/1.1 200 OK

{"error": true, "msg": "not allowed"}
```

A GET that changes data can be triggered by a link preview or a crawler. The path holds a verb. The answer says 200 for a failure, with an error that only people can read. Right: `DELETE /users/5` with 403 and a body with a fixed code.

**Case 2**

```http
POST /orders HTTP/1.1

{"product_id": "7", "price": "0.01", "user_id": "12"}
```

The client sends the price and the user. Both must come from the server: the price from the catalog, the user from the token. If the client should see a changed price in time, it may send the price that it has shown, and the server refuses with 409 when it is different.

**Case 3**

```http
HTTP/1.1 200 OK
Cache-Control: public, max-age=300

{"name": "Mina Larsen", "balance": "120.00"}
```

This is the answer to `GET /me`. A shared cache may store it and show Mina's balance to the next caller. It must be `private, no-store`.

**Case 4.** "We made our API safe: every request needs a valid token." That proves who calls, not what they may see. Ask next: what stops user 5 from reading `/invoices/900` of user 6?

**Case 5.** "We return 500 when the product is sold out, so that clients try again." Clients and monitoring take it for a crash. Automatic retries add load and cannot succeed. Say 409 with `sold_out`.

### Does the order matter?

Some questions test whether you have really built something. For example: in which order does a server check a request?

1. Size and rate limit, because they are the cheapest.
2. The token (401).
3. The scope or role (403).
4. The form of the input (400, 422).
5. The object and its owner (404).
6. The state (409, 412).

Is step 4 before step 5 a must? No. But checking the token before the input matters. Otherwise a stranger learns the rules of your input from the error messages.

### A small calculation

"Our access tokens live for 15 minutes. How long can a stolen one be used, and how can we do better?" Up to 15 minutes, on average less. Options: a shorter life, which means more refreshes; a list of blocked token ids, which brings the lookup back; or tokens that are bound to the client's key, so that a copy is useless.

"Three services call each other in a row, each available 99.9 percent of the time. How often does the whole work?"

```python
one = 0.999
chain = one**3
print(f"{chain:.4%}")
minutes = 30 * 24 * 60
print(round((1 - one) * minutes), "and", round((1 - chain) * minutes), "minutes")
```

Output:
```text
99.7003%
43 and 129 minutes
```

Three in a row are down for about 130 minutes a month instead of 43. This is an argument for fewer steps in a row, for caches, and for work that need not happen at once.

### "Is this RESTful?"

Do not fight about words. Say: "By the strict definition it lacks hypermedia. By common use it is REST: resources, correct methods and codes, stateless. I would add links where a client otherwise has to build addresses, such as for the next page."

### Exercise

Find what is wrong, and correct it: `PUT /v1/accounts/5/balance` with `{"balance": "80.00"}`, sent by a client that has read a balance of 100 and wants to take 20.

### Solution

The client calculates the new balance from an old value. If someone else took 50 in between, this request brings the money back. PUT is idempotent, but that does not help against a lost update. And no client should set a balance at all, since then nobody can see what happened. Better: `POST /v1/accounts/5/withdrawals` with `{"amount": "20.00"}` and an idempotency key. The server checks the owner and the balance and books the withdrawal in one transaction. The history of bookings is then the truth, and the balance follows from it.

### Key points

- Say the rule, then the reason, then what goes wrong without it.
- Values such as price, owner and balance never come from the client.
- A valid token is not a permission for every object.
- Every step in a chain of calls lowers the availability.

### Questions

Question: A client gets 401 again and again. What do you check?
Answer: Whether the header Authorization arrives at all, since proxies and redirects can drop it. Then the end of the token, the clocks, the audience and issuer, and the signature key. The header WWW-Authenticate and the log with the request id usually name the reason.

Question: Why is it dangerous to take the price from the request?
Answer: The client can send any number and buy for a cent. The server must look up the price. The price in the request can only be used to notice that the user has seen an old one.

Question: How do you explain idempotency to a new colleague?
Answer: An action is idempotent if doing it several times ends in the same state as doing it once. Setting a light to on is idempotent, and pressing a toggle is not. It matters because clients must repeat requests when an answer gets lost.

Question: Is a stateless API slower, because it sends the token each time?
Answer: The extra bytes hardly matter. Checking a signature takes well under a millisecond. In return, every server can answer every request, so the system grows by adding servers and survives the loss of one.

## Design tasks with full answers
"Design an API for ..." is the most common longer task. It has no single right answer. The interviewer looks at how you get there. Use the same path each time, and say aloud where you are.

### The path

1. **Ask.** Who are the clients? What are the three most important things that they do? How many users and requests? What must never happen?
2. **Name the resources** and write the 5 to 8 most important requests.
3. **Show one request in full**, with its body, its answer and its errors.
4. **Go to the hard spot**: two at the same time, repetition, large lists, rights.
5. **Name what you leave out**, and what you would do next.

Do not begin with technology. "I would use Kafka" as the first sentence is a bad sign.

### Task 1: a link shortener

*Questions.* Do links belong to users? Do they end? Should clicks be counted? Assume yes to all, and a hundred times more clicks than new links.

*Requests.*

```text
POST   /v1/links              {"target": "https://...", "ends_at": null}
GET    /v1/links              my links, with a cursor
DELETE /v1/links/{code}
GET    /v1/links/{code}/stats?by=day
GET    /{code}                the public redirect
```

*The hard spots.* The code must be unique and not guessable in a row: 7 random characters from 62 give about 3.5 million million. Insert with a unique constraint, and try again after a clash. The redirect answers **302** or 307 with `Cache-Control: no-store` or a short time. With 301, browsers keep it, clicks are not counted any more, and a deleted link lives on. The click is not written before the answer. It goes into a queue, so counting never slows the redirect. Check `target`: only `http` and `https`, and test against lists of harmful sites, because short links attract fraud. If the link has ended, answer 410.

### Task 2: booking seats in a cinema

*Questions.* How many people choose seats at the same time? How long may they think? Who takes the payment?

*Requests.*

```text
GET  /v1/shows/81/seats             all seats with free or taken
POST /v1/holds                      {"show_id": "81", "seats": ["F7", "F8"]}
POST /v1/bookings                   {"hold_id": "h_55"} + Idempotency-Key
GET  /v1/bookings/b_9
```

*The hard spots.* Two people want F7. The **hold** is the answer: it reserves the seats for ten minutes. A table has a unique constraint on show and seat, and both seats are inserted in one transaction, so nobody gets only one of two. The loser gets 409 with `seats_taken` and the list of these seats. A hold has `expires_at`, and an expired one does not count. The list of seats is always a little old, and the client must be ready for the 409. The payment is made between the hold and the booking, and its result comes by webhook. If the money arrives after the hold has ended and the seat is gone, there must be an automatic refund. Say this without being asked. It is the case that others forget.

### Task 3: comments under articles

*Questions.* Can people answer each other? How deep? Is there moderation?

*Requests.* `GET /articles/5/comments?cursor=...`, `POST /articles/5/comments`, `PATCH /comments/9`, `DELETE /comments/9`, `POST /comments/9/reports`.

*The hard spots.* Paging with a cursor, since new comments arrive while people read. Answers: give the first three below each comment, with `reply_count` and a link to `/comments/9/replies`, not a whole tree. A deleted comment with answers stays as `{"id": "9", "state": "deleted", "text": null}`, or the answers hang in the air. The text is stored as it came and is made safe when it is shown. Rate limits per user hold back spam. Changing needs the owner, and deleting the owner or a moderator.

### Task 4: improve an existing API

"Clients complain that our order list is slow and that data is missing."

Look before you change: which clients, which requests, which times? Then small, compatible steps: a default `limit` with a `next` link, a summary in the list with `?include=lines` for those who need more, a cursor for the nightly export, an index for the most used filter, ETags for single orders. Make the limit known in advance, because clients that never looked at `next` suddenly get only 50 orders. That is a breaking change, though no field was touched. Existing clients keep the old behavior for some months.

### Talking about your choices

Every choice has a price, and saying it makes you credible: "I take a cursor. We lose jumping to page 50, which nobody needs in a feed." If the interviewer doubts something, do not give in at once and do not defend it blindly. Ask what they see. Often they want to know whether you can weigh things.

### Exercise

"Design the API of a parking garage: cars enter and leave, people pay at a machine or in an app, and a display shows the free places." Take ten minutes. Write the requests, one full example and two hard spots.

### Solution

*Requests*

```text
POST /v1/stays                 {"gate": "north", "plate": "AB 12345"} at entry
GET  /v1/stays/{id}            time, amount due, state
POST /v1/stays/{id}/payments   {"amount": "6.00"} + Idempotency-Key
POST /v1/stays/{id}/exit       at the gate
GET  /v1/garages/3             name, places, free places
```

*Example.* `POST /v1/stays/st_9/exit` answers 200 and the gate opens, or 409 with the code `payment_due` and `"amount_due": "2.00"`.

*Hard spot one.* Someone pays, stays for another hour and then leaves. The payment gets a `valid_until`, for example 15 minutes. At the exit, the server calculates what is still due.

*Hard spot two.* The gate loses the network. It must still let people out, so it keeps a small list of paid stays and sends the exits later, each with its own time and key. The API must accept messages that arrive late and twice.

*Free places* are a number that many cars change at once, so the server changes it in one statement or counts the open stays. The display may be ten seconds old, so the answer can be cached for that time. A stay is found by an id on the ticket. The plate is personal data, so it is never in an address, and it is deleted some days after the exit.

### Key points

- Same path each time: ask, resources, one full request, hard spots, what is left out.
- Reservations with an end time solve "two want the same" when people need time.
- Know which redirect, which cache time and which limit has which effect.
- Say the price of each choice yourself.

### Questions

Question: Why use 302 and not 301 for a link shortener?
Answer: Browsers and proxies store a 301 for a long time. Later clicks then never reach the service, so they are not counted, and a changed or deleted link keeps working. A 302 with no-store asks each time, at the price of more requests.

Question: How do you design the booking of a seat that needs a payment?
Answer: First a hold that reserves the seat for some minutes with a unique constraint, then the payment, then the booking that uses the hold. Expired holds free the seat. If the payment arrives too late, it is refunded automatically.

Question: Adding a default page size is only a small change. Is it safe?
Answer: No. Clients that expect the whole list now get a part and may not notice. Announce it, keep the old behavior for existing clients for a time, or add it in a new version.

Question: What do you do when the interviewer says that your design is wrong?
Answer: Ask which case they have in mind, think it through aloud, and either change the design or explain why the price is acceptable here. The way you weigh the arguments matters more than the first draft.
