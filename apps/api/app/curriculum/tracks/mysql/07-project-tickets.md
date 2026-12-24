---
title: Project with tickets for concerts
level: advanced
---

## Ticket shop part 1: tables and a safe purchase
You will now build the database of a small ticket shop. A concert has several kinds of tickets, each with a limited number. Many people buy at the same second. A reservation lasts ten minutes. If it is not paid by then, the tickets go back on sale. No ticket may be sold twice, and no payment may be counted twice.

### Step 1: questions before tables

Write down the queries first, because they decide the keys and indexes.

1. Show the concert page: all ticket kinds with the free number.
2. Reserve several tickets in one order.
3. Mark an order as paid when the payment company calls. It may call twice.
4. Find reservations that have run out.
5. Show a customer their orders, newest first.

### Step 2: the tables

```sql
CREATE TABLE concerts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  starts_at DATETIME NOT NULL COMMENT 'UTC',
  KEY ix_concerts_start (starts_at)
);
CREATE TABLE ticket_kinds (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  concert_id INT UNSIGNED NOT NULL,
  name VARCHAR(50) NOT NULL,
  price DECIMAL(8, 2) NOT NULL,
  capacity INT UNSIGNED NOT NULL,
  taken INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_kind_name (concert_id, name),
  CONSTRAINT ck_kind_price CHECK (price >= 0),
  CONSTRAINT ck_kind_taken CHECK (taken <= capacity),
  CONSTRAINT fk_kind_concert FOREIGN KEY (concert_id) REFERENCES concerts (id)
);
```

`taken` counts reserved and sold tickets together. The number could be computed from the orders each time, but then two buyers could count at the same moment. A stored counter is one row that can be locked and checked. The constraint `ck_kind_taken` is the last line of defense: even a wrong program cannot sell too many.

```sql
CREATE TABLE orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  state ENUM('reserved', 'paid', 'expired') NOT NULL DEFAULT 'reserved',
  created_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_orders_request (request_key),
  KEY ix_orders_customer (customer_id, created_at),
  KEY ix_orders_expiry (state, expires_at)
);
CREATE TABLE order_lines (
  order_id BIGINT UNSIGNED NOT NULL,
  kind_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(8, 2) NOT NULL,
  PRIMARY KEY (order_id, kind_id),
  CONSTRAINT fk_line_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_line_kind FOREIGN KEY (kind_id) REFERENCES ticket_kinds (id)
);
CREATE TABLE payments (
  provider_ref VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  received_at DATETIME(3) NOT NULL,
  KEY ix_payments_order (order_id)
);
```

Look at each decision. The key of `order_lines` keeps the lines of one order together. `unit_price` is a copy, since the price may change tomorrow. `request_key` is a random value that the browser creates once per purchase. If the browser sends the request twice, the unique key stops the second.

### Step 3: reserve

```python
def reserve(connection, customer_id, request_key, wanted):
    """wanted is a dict: ticket kind id -> quantity"""
    cursor = connection.cursor()
    try:
        connection.start_transaction()
        cursor.execute(
            "INSERT INTO orders (request_key, customer_id, created_at, expires_at)"
            " VALUES (%s, %s, UTC_TIMESTAMP(3),"
            " UTC_TIMESTAMP(3) + INTERVAL 10 MINUTE)",
            (request_key, customer_id),
        )
        order_id = cursor.lastrowid
        for kind_id, quantity in sorted(wanted.items()):
            cursor.execute(
                "UPDATE ticket_kinds SET taken = taken + %s"
                " WHERE id = %s AND taken + %s <= capacity",
                (quantity, kind_id, quantity),
            )
            if cursor.rowcount != 1:
                raise SoldOut(kind_id)
            cursor.execute(
                "INSERT INTO order_lines (order_id, kind_id, quantity, unit_price)"
                " SELECT %s, id, %s, price FROM ticket_kinds WHERE id = %s",
                (order_id, quantity, kind_id),
            )
        connection.commit()
        return order_id
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()
```

`SoldOut` is a small exception class of your own. Three things make this safe. The check and the change of `taken` are one statement. `sorted` gives all buyers the same locking order, so two orders with the same kinds cannot form a circle. And everything is one transaction: if the second kind is sold out, the first goes back and the order disappears.

The caller handles two errors. For a duplicate `request_key` (error 1062), it reads the existing order and returns it. For a deadlock (1213), it runs `reserve` again.

### Step 4: pay

```python
def confirm_payment(connection, provider_ref, order_id, amount):
    cursor = connection.cursor()
    connection.start_transaction()
    cursor.execute(
        "INSERT INTO payments VALUES (%s, %s, %s, UTC_TIMESTAMP(3))"
        " ON DUPLICATE KEY UPDATE provider_ref = payments.provider_ref",
        (provider_ref, order_id, amount),
    )
    is_new = cursor.rowcount == 1
    if is_new:
        cursor.execute(
            "UPDATE orders SET state = 'paid'"
            " WHERE id = %s AND state = 'reserved'",
            (order_id,),
        )
    in_time = is_new and cursor.rowcount == 1
    connection.commit()
    return is_new, in_time
```

The second call for the same payment changes nothing, so its count is 0. This needs a driver that counts changed rows, which is the default here. If yours counts found rows, use a plain `INSERT` and catch error 1062. The update names the old state, so an expired order does not become paid silently. If `is_new` is true and `in_time` is false, the money came too late, and somebody must refund it or give new tickets.

### Exercise

Write the statement for query 1, the concert page. It shows name, price and free tickets of each kind for the concert 9. Which index does it use?

### Solution

```sql
SELECT name, price, capacity - taken AS free
FROM ticket_kinds
WHERE concert_id = 9
ORDER BY price DESC;
```

It uses `uq_kind_name`, since `concert_id` is its first column. The subtraction of two unsigned numbers is safe here, because the constraint guarantees that `taken` is never larger than `capacity`. The sort of a handful of rows needs no index.

### Key points

- Begin with the list of queries, then design tables and keys.
- Put the check and the change into one `UPDATE`, and look at the number of changed rows.
- A request key with a unique index makes a repeated request harmless.
- Name the old state in the `WHERE` when an order changes its state.

### Questions

Question: Why store the number of taken tickets when it could be counted from the orders?
Answer: Counting and then inserting are two steps, and two buyers can count at the same time. A counter row can be checked and changed in one atomic update, and the row lock puts the buyers in a line. A CHECK constraint makes sure it never passes the capacity.

Question: The payment company calls your server twice for the same payment. How do you prevent a double booking?
Answer: Store the company's reference with a unique key. The first insert succeeds and triggers the change of the order. The second finds the key already there and changes nothing, so the handler can simply answer with success.

Question: Why does reserve sort the ticket kinds?
Answer: Every transaction then locks the rows of ticket_kinds in the same order. Without that, one order could lock A and wait for B while another holds B and waits for A, which is a deadlock.

Question: Why is unit_price copied into order_lines?
Answer: It records what the customer agreed to pay at that moment. If the price of the ticket kind changes later, old orders and their sums must stay as they were. This is a fact of the order, not a duplicate by mistake.

## Ticket shop part 2: expiry, load test and growth
The purchase works for one user. Now finish the shop: give back tickets that were not paid, prove that nothing breaks under load, make the reports fast, and prepare for the day when a famous band goes on sale.

### Step 5: give tickets back

A worker runs every few seconds. Several workers may run at once.

```python
def expire_one_batch(connection):
    cursor = connection.cursor()
    connection.start_transaction()
    cursor.execute(
        "SELECT id FROM orders"
        " WHERE state = 'reserved' AND expires_at < UTC_TIMESTAMP(3)"
        " ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED"
    )
    ids = [row[0] for row in cursor.fetchall()]
    if ids:
        marks = ", ".join(["%s"] * len(ids))
        cursor.execute(
            "SELECT kind_id, SUM(quantity) FROM order_lines"
            f" WHERE order_id IN ({marks}) GROUP BY kind_id ORDER BY kind_id",
            ids,
        )
        for kind_id, quantity in cursor.fetchall():
            cursor.execute(
                "UPDATE ticket_kinds SET taken = taken - %s WHERE id = %s",
                (quantity, kind_id),
            )
        cursor.execute(
            f"UPDATE orders SET state = 'expired' WHERE id IN ({marks})", ids
        )
    connection.commit()
    return len(ids)
```

`SKIP LOCKED` leaves out orders that another worker has, or that are being paid right now. The index `(state, expires_at)` delivers the oldest first without a sort. The kinds are changed in the order of their ids, just as in `reserve`. The text in `marks` holds only placeholders and never user input, so building it is safe.

If a payment and the expiry meet, the row lock on the order decides. Whoever comes first changes the state. The other one finds that the state is no longer `reserved`.

### Step 6: test it with many buyers

A test with one user proves nothing about locks. Start many threads that want more tickets than exist, and check the rules afterwards.

```python
import uuid
from concurrent.futures import ThreadPoolExecutor


def buyer(number):
    connection = pool.get_connection()
    try:
        reserve(connection, number, str(uuid.uuid4()), {1: 2, 2: 1})
        return "ok"
    except SoldOut:
        return "sold out"
    finally:
        connection.close()


with ThreadPoolExecutor(20) as workers:
    results = list(workers.map(buyer, range(500)))
print(results.count("ok"), results.count("sold out"))
```

With 300 tickets of kind 1 and 200 of kind 2, exactly 150 orders succeed. Then compare the counters with the orders. This query must return no row:

```sql
SELECT k.id, k.taken, COALESCE(SUM(l.quantity), 0) AS in_orders
FROM ticket_kinds AS k
LEFT JOIN (
  order_lines AS l
  JOIN orders AS o ON o.id = l.order_id AND o.state IN ('reserved', 'paid')
) ON l.kind_id = k.id
GROUP BY k.id, k.taken
HAVING k.taken <> in_orders;
```

Run it in production too, once a night. A stored counter is a copy of the truth, and copies need checks.

### Step 7: reports

The owner wants the income per concert and day.

```sql
SELECT k.concert_id, DATE(o.created_at) AS day, SUM(l.quantity * l.unit_price)
FROM orders AS o
JOIN order_lines AS l ON l.order_id = o.id
JOIN ticket_kinds AS k ON k.id = l.kind_id
WHERE o.state = 'paid' AND o.created_at >= '2026-03-01'
GROUP BY k.concert_id, day;
```

With 20 million orders this reads far too much each time. An index `(state, created_at)` limits it to the period, but most orders are paid, so a month is still large. Build a summary table with the key `(concert_id, day)`, and let a job compute the last two days again every ten minutes with `INSERT ... ON DUPLICATE KEY UPDATE`. The report then reads a few hundred rows. Run the job on the source and the heavy ad hoc questions on a replica.

### Step 8: the hot row

A famous band goes on sale, and 5,000 people per second want the same ticket kind. All of them update **one row**. Each waits until the transaction before it has committed. If a transaction holds the lock for 5 milliseconds, only about 200 per second are possible, no matter how many cores there are.

What helps, in this order:

1. **Hold the lock for a shorter time.** Do the inserts first and the update of the hot row last, directly before the commit. A sorted order must still hold among the hot rows.
2. **Split the counter.** Divide 10,000 tickets into 20 rows of 500, and let each buyer try a random one first, then others. This multiplies the possible rate. The last tickets need a search through all rows.
3. **Let fewer people in.** A waiting room in front of the shop admits only as many as the database can serve. Tickets that are gone after 10 seconds do not need 5,000 tries per second.

### Step 9: before you open

- The application's account may read and write rows, not change tables.
- `innodb_lock_wait_timeout` is 5 seconds, and the code repeats after errors 1205 and 1213.
- Backups run each night, the binary logs are copied, and one restore was tested.
- A replica is ready to take over.
- Alarms exist for `Threads_running`, replica lag, the oldest transaction, and reservations that ran out more than two minutes ago. The last one tells you that the worker is dead.

### Exercise

Customers should be able to return a paid ticket until the day before the concert. Describe the changes to the tables and the transaction.

### Solution

Add the state `refunded` at the end of the `ENUM`, which is an instant change, and a table `refunds` with a unique `order_id`. The transaction updates the order with `WHERE id = ? AND state = 'paid'` and stops if no row changed. It lowers `taken` for each kind in the order of the ids, inserts the refund, and commits. A separate worker sends the refund to the payment company afterwards, with the refund's id as its request key, so a repeat does not pay twice. The call to the company must not happen inside the transaction, because all locks would wait for a foreign server.

### Key points

- Workers take rows with `FOR UPDATE SKIP LOCKED` in small batches.
- Test with many threads, and check the invariants with a query afterwards.
- Reports on large tables read summary tables, not the raw rows.
- One hot row limits the rate of the whole shop, so shorten the lock or split the row.

### Questions

Question: A payment arrives in the same moment as the reservation expires. What happens in this design?
Answer: Both transactions want to change the same order row, so one waits for the other. Each update requires the state reserved. The first one wins, and the second changes no row. If the expiry won, the payment is recorded but reported as late, and it must be refunded.

Question: Why must the call to the payment company not be inside the database transaction?
Answer: The transaction would hold its row locks during a network call that can take seconds or hang. Others would queue behind it. And if the transaction rolls back after the call, the money has moved but the database does not know it. Commit the intention first and let a worker make the call.

Question: One product is so popular that all orders update the same stock row. How do you raise the throughput?
Answer: Make the lock time shorter by updating the row last and committing at once. If that is not enough, split the stock into several rows and pick one at random. In front of the database, a queue or waiting room limits the number of attempts.

Question: How do you check that a stored counter is still right?
Answer: Compute it again from the detail rows with a grouped join and list the differences. Run this regularly and raise an alarm for any row. A difference points to code that changes one side without the other in the same transaction.
