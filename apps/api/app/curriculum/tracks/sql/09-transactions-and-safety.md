---
title: Transactions, stored logic and security
level: advanced
---

## Transactions and ACID
You send 30 from one account to another. That takes two updates. If the server crashes between them, 30 are gone. A **transaction** makes several statements one unit: all of them happen, or none.

### BEGIN, COMMIT and ROLLBACK

```sql
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0)
);
INSERT INTO accounts VALUES (1, 100), (2, 20);

BEGIN;
UPDATE accounts SET balance = balance - 30 WHERE id = 1;
UPDATE accounts SET balance = balance + 30 WHERE id = 2;
COMMIT;

BEGIN;
UPDATE accounts SET balance = 0;
ROLLBACK;

SELECT id, balance FROM accounts ORDER BY id;
```

Output:
```text
id | balance
1 | 70
2 | 50
```

`BEGIN` starts the transaction. `COMMIT` makes its changes final and visible to others. `ROLLBACK` cancels everything since `BEGIN`, so the second transaction leaves no trace.

Outside of `BEGIN`, each statement is a transaction of its own. This is called **autocommit**. So a single `UPDATE` that changes a thousand rows also changes all or none.

### The four promises

| Letter | Name | Promise |
|---|---|---|
| A | Atomicity | all changes happen, or none |
| C | Consistency | constraints hold after each transaction |
| I | Isolation | transactions running together do not see each other's unfinished work |
| D | Durability | after COMMIT the change survives a crash |

Consistency is partly your job. The database keeps the constraints you declared. It cannot know a rule that you never wrote down.

### How it works inside

To survive a crash, the database writes each change to a **log** first and only later to the tables. This is **write-ahead logging**. At `COMMIT` it makes sure that the log is on the disk. After a crash it reads the log, repeats committed changes that did not reach the tables, and removes the unfinished ones. Writing a log at its end is much faster than changing pages all over the disk, so the method is also quick.

### Errors inside a transaction

What happens when one statement fails? In PostgreSQL the transaction is then broken: every further statement fails until you roll back. In MySQL, SQL Server and SQLite, usually only the failed statement is undone, and the transaction continues. If your program ignores the error and commits, you get half of the work. So the rule for programs is the same everywhere: on any error, roll back.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute(
    "CREATE TABLE accounts (id INTEGER PRIMARY KEY, "
    "balance INTEGER CHECK (balance >= 0))"
)
db.execute("INSERT INTO accounts VALUES (1, 100), (2, 20)")
db.commit()


def move(source, target, amount):
    try:
        with db:
            db.execute(
                "UPDATE accounts SET balance = balance + ? WHERE id = ?",
                (amount, target),
            )
            db.execute(
                "UPDATE accounts SET balance = balance - ? WHERE id = ?",
                (amount, source),
            )
        return "done"
    except sqlite3.IntegrityError:
        return "refused"


print(move(1, 2, 30), move(1, 2, 500))
print(db.execute("SELECT id, balance FROM accounts").fetchall())
```

Output:
```text
done refused
[(1, 70), (2, 50)]
```

`with db:` commits at the end of the block, or rolls back if an exception leaves it. The second transfer first adds 500 to account 2. Then the `CHECK` refuses a negative balance, and the rollback removes the 500 again.

### Savepoints

`SAVEPOINT name` marks a place inside a transaction, and `ROLLBACK TO name` returns to it without losing the work before it. This is useful when one row of an import may fail and the others should stay.

### Keep them short

Rows that you changed stay locked until the transaction ends, so other writers wait. A long open transaction also stops the database from cleaning up old row versions. Do not call another service, send mail or wait for a user inside a transaction. Prepare first, then open, write and commit.

### Exercise

Two sold tickets must be recorded and the free seats lowered from 2 to 0 in `events`. Then a third sale must fail and change nothing. Write it with a condition in the `UPDATE`, and show the seats after both attempts.

### Solution

```sql
CREATE TABLE events (id INTEGER PRIMARY KEY, seats INTEGER NOT NULL);
CREATE TABLE tickets (event_id INTEGER, buyer TEXT);
INSERT INTO events VALUES (1, 2);

BEGIN;
UPDATE events SET seats = seats - 2 WHERE id = 1 AND seats >= 2 RETURNING seats;
INSERT INTO tickets VALUES (1, 'Asha'), (1, 'Asha');
COMMIT;

BEGIN;
UPDATE events SET seats = seats - 1 WHERE id = 1 AND seats >= 1 RETURNING seats;
ROLLBACK;

SELECT seats, (SELECT COUNT(*) FROM tickets) AS tickets FROM events;
```

Output:
```text
seats
0
seats
seats | tickets
0 | 2
```

The second `UPDATE` changes no row, because no seat is left. The empty `RETURNING` result, shown as a header alone, tells the program to roll back and not to insert a ticket.

### Key points

- A transaction makes several statements succeed or fail together.
- ACID stands for atomicity, consistency, isolation and durability.
- Durability comes from a log that is on disk before COMMIT returns.
- Roll back on any error, and keep transactions short.

### Questions

Question: Explain ACID with a bank transfer.
Answer: Atomicity: both the withdrawal and the deposit happen, or neither. Consistency: rules such as a balance that is not negative hold afterwards. Isolation: another transaction does not see the money missing from one account and not yet in the other. Durability: after the commit, a crash cannot lose the transfer.

Question: How does a database make sure that a committed change survives a power failure?
Answer: It writes the change to a write-ahead log and flushes that log to disk before it confirms the commit. The table files can be updated later. After a restart it replays the log for committed changes and undoes unfinished ones.

Question: Why should you not call an external service inside a transaction?
Answer: The rows you changed stay locked while you wait, so other sessions queue up. The service may be slow or fail, and its effect cannot be rolled back with your transaction. Do the call before or after, and keep the transaction short.

Question: What is a savepoint?
Answer: A named mark inside a transaction. You can roll back to it and keep the earlier work, for example to skip one bad row of an import. The transaction as a whole still commits or rolls back as one.

## Isolation levels, locks and deadlocks
Two people buy the last item at the same moment. Both programs read a stock of 1, both write 0, and you have sold one item twice. Each transaction alone was right. The mistake appears only when they run together. This is what isolation is about.

### What can go wrong

| Problem | What happens |
|---|---|
| Dirty read | you read a change that another transaction has not committed, and that may be rolled back |
| Non-repeatable read | you read the same row twice and get different values |
| Phantom | you run the same query twice and new rows appear |
| Lost update | two transactions read a value, both change it, and one change is lost |
| Write skew | two transactions read the same data and change different rows, and together they break a rule |

Write skew is the subtle one. A workspace must always have an admin, and it has two. At the same moment each of them opens the settings, sees two admins, and gives up the role. They change different rows, so neither blocks the other. Now the workspace has no admin.

### The four levels

The standard defines levels by what they allow. A stricter level is safer, and more transactions wait or must be repeated.

| Level | Dirty read | Non-repeatable read | Phantom |
|---|---|---|---|
| Read uncommitted | possible | possible | possible |
| Read committed | no | possible | possible |
| Repeatable read | no | no | possible |
| Serializable | no | no | no |

Serializable promises a result as if the transactions had run one after another, so it also excludes lost updates and write skew. The products differ in the details. PostgreSQL never shows dirty reads, and its repeatable read shows no phantoms either. PostgreSQL, Oracle and SQL Server use read committed by default. MySQL with InnoDB uses repeatable read. SQLite allows one writer at a time, and its transactions are serializable.

### How databases do it

One way is **locks**. A reader takes a shared lock, and a writer takes an exclusive one. In a pure lock system, readers wait for writers. The other way is **multiversion concurrency control**, or MVCC. The database keeps several versions of a row. Readers see a snapshot, the state at a certain moment, and do not wait for writers. Two writers of the same row still wait for each other. PostgreSQL, Oracle and InnoDB work like this, and SQL Server can.

### Fixing the lost update

There are four good ways.

1. **One statement.** Let the database read and write together: `UPDATE products SET stock = stock - 1 WHERE id = 7 AND stock > 0`. Then check that one row was changed. This is simple and fast.
2. **Lock the row first.** `SELECT stock FROM products WHERE id = 7 FOR UPDATE` makes others wait until you commit. Use it when your program must think between reading and writing. This is **pessimistic locking**.
3. **Check a version.** Each row has a version number. The update asks for the version that was read. This is **optimistic locking**, and it fits forms that a user keeps open for minutes.
4. **Serializable level.** The database cancels one of the transactions, and your program runs it again.

```sql
CREATE TABLE articles (id INTEGER PRIMARY KEY, body TEXT, version INTEGER NOT NULL);
INSERT INTO articles VALUES (1, 'first text', 5);

UPDATE articles SET body = 'by Asha', version = version + 1
WHERE id = 1 AND version = 5 RETURNING version;

UPDATE articles SET body = 'by Ben', version = version + 1
WHERE id = 1 AND version = 5 RETURNING version;

SELECT * FROM articles;
```

Output:
```text
version
6
version
id | body | version
1 | by Asha | 6
```

Asha and Ben both opened version 5. Asha saves first. Ben's update finds no row with version 5, so nothing is overwritten, and the program can tell him that the article has changed.

### Deadlocks

Transaction 1 locks row A and wants row B. Transaction 2 has locked B and wants A. Both wait forever. This is a **deadlock**. Databases detect the circle and cancel one transaction with an error. You cannot rule deadlocks out completely, but you can make them rare.

- Lock rows in the same order everywhere, for example by rising id.
- Keep transactions short and change few rows.
- Have indexes for your updates. Without one, some databases lock many more rows than needed.
- Catch the error and run the whole transaction again.

### Exercise

A transfer between accounts updates the source first and the target second. At the same time, people transfer in both directions between accounts 1 and 2, and deadlocks appear in the log. How do you change the program?

### Solution

Lock both rows in a fixed order before you change them, whatever the direction of the transfer:

```sql
BEGIN;
SELECT id, balance FROM accounts WHERE id IN (1, 2) ORDER BY id FOR UPDATE;
UPDATE accounts SET balance = balance - 30 WHERE id = 2;
UPDATE accounts SET balance = balance + 30 WHERE id = 1;
COMMIT;
```

Now every transfer waits for account 1 first, so no circle can form. In addition, the program should repeat a transaction that was canceled by a deadlock, a small number of times.

### Key points

- The isolation level decides which effects of other transactions you can see.
- Read committed, the default in several products, still allows lost updates.
- Prevent lost updates with one UPDATE, FOR UPDATE, a version column or the serializable level.
- Lock rows in one fixed order, and repeat transactions that fail with a deadlock.

### Questions

Question: Two requests both read a stock of 5 and both write 4. What is this called, and how do you prevent it?
Answer: A lost update. The simplest fix is a single statement that subtracts from the current value and checks that stock remains. Other ways are to lock the row with SELECT ... FOR UPDATE, to compare a version column in the update, or to use serializable transactions with retries.

Question: What is the difference between optimistic and pessimistic locking?
Answer: Pessimistic locking takes a lock when reading, so others wait. Optimistic locking takes no lock and checks at the time of writing, usually with a version column, whether somebody changed the row. Optimistic suits rare conflicts and long user edits, and pessimistic suits short transactions with many conflicts.

Question: What is a deadlock, and what does the database do about it?
Answer: Two or more transactions each hold a lock that another one needs, so none can continue. The database detects the circle and cancels one of them. The program should roll back and retry it. Locking rows in a fixed order prevents most deadlocks.

Question: Explain write skew with an example.
Answer: Two transactions read the same condition and then change different rows, so they do not block each other, but together they break the rule. For example, a workspace has two admins, each checks that there is another one, and both give up the role at the same time. Serializable isolation prevents it, or you lock the rows that you checked.

## Views, procedures and triggers
The same join of five tables is copied into twelve reports, and one copy forgets a filter. SQL lets you store queries and logic inside the database, so that there is one correct version. Used with care this helps a lot. Used everywhere, it hides what a system does.

### Views

A **view** is a saved query with a name. You read it like a table. It stores no rows: each time, the query behind it runs.

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer TEXT, total INTEGER, state TEXT
);
INSERT INTO orders VALUES
  (1, 'Asha', 40, 'paid'), (2, 'Asha', 60, 'cancelled'), (3, 'Ben', 90, 'paid');

CREATE VIEW customer_revenue AS
SELECT customer, COUNT(*) AS orders, SUM(total) AS revenue
FROM orders
WHERE state = 'paid'
GROUP BY customer;

SELECT * FROM customer_revenue ORDER BY revenue DESC;

UPDATE orders SET state = 'paid' WHERE id = 2;
SELECT * FROM customer_revenue WHERE customer = 'Asha';
```

Output:
```text
customer | orders | revenue
Ben | 1 | 90
Asha | 1 | 40
customer | orders | revenue
Asha | 2 | 100
```

The second query shows the new state at once. Views are useful for three things: one place for a definition such as "revenue", a simple surface over a complex schema, and security. You can allow a role to read a view that leaves out the salary column, and not the table.

Some simple views, over one table and without grouping, accept `INSERT` and `UPDATE`. Do not build a plan on that without testing it in your product.

A **materialized view** stores the result. Reading is fast, but the data is as old as the last refresh. PostgreSQL refreshes it with a command, Oracle has several automatic ways, and SQL Server keeps its indexed views up to date on each write.

> Views on views on views become hard to read and slow, because each layer brings joins that the outer query does not need. Keep the depth to one or two.

### Functions and procedures

A **stored procedure** is a program in the database that you start with `CALL`, or `EXEC` in SQL Server. A **function** returns a value and can be used inside a query. The language differs: PL/pgSQL in PostgreSQL, T-SQL in SQL Server and PL/SQL in Oracle. SQLite has neither.

```sql
CREATE FUNCTION price_with_tax(price NUMERIC, percent NUMERIC)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
RETURN round(price * (1 + percent / 100), 2);

SELECT price_with_tax(100, 18);
```

This is PostgreSQL 14 or later, and it returns 118.00.

| For logic in the database | Against |
|---|---|
| few round trips over the network | harder to test, review and debug |
| one rule for all programs | the language differs per product |
| rights can be given on the procedure only | the database server is the part that is hardest to scale |

A sensible middle way: constraints and data checks belong in the database, work over many rows may be a procedure, and business rules that change often belong in the application.

### Triggers

A **trigger** runs by itself when rows change. A good use is an audit log that no program can forget.

```sql
CREATE TABLE products (id INTEGER PRIMARY KEY, price INTEGER);
CREATE TABLE price_log (product_id INTEGER, old_price INTEGER, new_price INTEGER);
INSERT INTO products VALUES (1, 10), (2, 20);

CREATE TRIGGER log_price
AFTER UPDATE OF price ON products
WHEN OLD.price <> NEW.price
BEGIN
  INSERT INTO price_log VALUES (OLD.id, OLD.price, NEW.price);
END;

UPDATE products SET price = price + 5 WHERE id = 1;
UPDATE products SET price = 20 WHERE id = 2;
SELECT * FROM price_log;
```

Output:
```text
product_id | old_price | new_price
1 | 10 | 15
```

`OLD` is the row before the change and `NEW` the row after it. The second update writes the same price, so the `WHEN` condition stops the trigger. SQLite and PostgreSQL can run a trigger for each row. SQL Server runs one per statement and gives you the tables `inserted` and `deleted`. A trigger there that expects a single row is a classic bug.

Triggers have a price. They are invisible to somebody who reads the application code. They make each write slower. They can start each other in a chain. They run inside the transaction, so an error in the trigger cancels your change, which is sometimes exactly what you want.

### Exercise

Create a view `open_tasks` over `tasks(id, title, done, owner)` that shows only unfinished tasks and hides the column `done`. Add three tasks, one of them done, and read the view.

### Solution

```sql
CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT, done INTEGER, owner TEXT);
INSERT INTO tasks VALUES
  (1, 'Write tests', 0, 'Asha'), (2, 'Fix login', 1, 'Ben'), (3, 'Ship', 0, 'Ben');

CREATE VIEW open_tasks AS
SELECT id, title, owner FROM tasks WHERE done = 0;

SELECT * FROM open_tasks ORDER BY id;
```

Output:
```text
id | title | owner
1 | Write tests | Asha
3 | Ship | Ben
```

Programs that use the view do not need to know how "finished" is stored. If you later replace `done` with a date, you change only the view.

### Key points

- A view is a saved query without its own data. A materialized view stores its result and must be refreshed.
- Views give one definition to many users and can hide columns.
- Procedures save round trips but are harder to test and to move between products.
- Triggers suit audit logs, and they are easy to forget and slow down writes.

### Questions

Question: What is the difference between a view and a materialized view?
Answer: A view stores only the query, so each read runs it on the current data. A materialized view stores the result, so reads are fast but show the state of the last refresh. Use the second for expensive reports that may be a little old.

Question: Does a view make a query faster?
Answer: Not by itself. The planner replaces the view with its query, so the work is the same. It makes queries simpler and definitions consistent. For speed you need an index, a better query or a materialized view.

Question: When would you use a trigger, and what are the risks?
Answer: For rules that must hold for every program, such as an audit log or keeping a derived value right. The risks are hidden behavior that surprises developers, slower writes, chains of triggers, and code that assumes one row when a statement changes many.

Question: What is the difference between a stored procedure and a function?
Answer: A function returns a value or rows and is used inside a query. A procedure is started with its own command and is meant for actions, and in several products it can control transactions. The exact limits depend on the product.

## SQL injection and permissions
A login form builds its query by joining text. Somebody types a strange user name and is logged in as another person. This is **SQL injection**. It has been known for decades and still causes data leaks, because one careless line is enough.

### How the attack works

The program puts user input into the text of the query. The database cannot tell which part you wrote and which part the user wrote.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (name TEXT, is_admin INTEGER)")
db.execute("INSERT INTO users VALUES ('asha', 0), ('root', 1)")


def find_unsafe(name):
    query = f"SELECT name FROM users WHERE name = '{name}'"
    return db.execute(query).fetchall()


def find_safe(name):
    query = "SELECT name FROM users WHERE name = ?"
    return db.execute(query, (name,)).fetchall()


attack = "x' OR '1'='1"
print(find_unsafe("asha"))
print(find_unsafe(attack))
print(find_safe(attack))
```

Output:
```text
[('asha',)]
[('asha',), ('root',)]
[]
```

With the attack text, the query becomes `WHERE name = 'x' OR '1'='1'`, which is true for every row. Other inputs can read other tables with `UNION`, or delete data.

### The fix: parameters

In `find_safe`, the query has a **placeholder**, and the value travels separately. The database first reads the structure of the query and then puts the value in as a value. Whatever the user types, it can never become SQL. This is called a **parameterized query** or prepared statement. The placeholder is `?`, `%s`, `$1` or `:name`, depending on the driver.

Escaping quotes yourself is not a replacement. It is easy to forget one place, and numbers have no quotes at all.

### What parameters cannot do

A placeholder stands for a value, never for a name of a table or column, or for `ASC` and `DESC`. If users choose the sort column, compare their choice with a fixed list and use your own text.

```python
SORTS = {"name": "name", "newest": "created_at DESC"}


def order_clause(choice):
    return "ORDER BY " + SORTS.get(choice, "name")


print(order_clause("newest"))
print(order_clause("name; DROP TABLE users"))
```

Output:
```text
ORDER BY created_at DESC
ORDER BY name
```

For a list with `IN`, create as many placeholders as there are values. For `LIKE`, pass the whole pattern as the parameter, and escape `%` and `_` in the input if they should count as normal characters.

Object mappers use parameters for you, except where you write raw SQL text. Stored procedures are safe unless they build a query from text inside.

### Least privilege

Assume that an injection or a stolen password happens one day. What can the attacker do then? That depends on the **permissions** of the account.

```sql
CREATE ROLE shop_app LOGIN;
GRANT SELECT, INSERT, UPDATE ON orders, order_items TO shop_app;
GRANT SELECT ON products TO shop_app;

CREATE ROLE reporting LOGIN;
GRANT SELECT ON customer_revenue TO reporting;

REVOKE UPDATE ON orders FROM shop_app;
```

`GRANT` gives a right on an object to a role or user, and `REVOKE` takes it back. Follow the idea of **least privilege**: each account gets only what it needs.

- The application does not connect as the owner of the tables or as an administrator.
- Migrations use another account than the running application.
- Reports read through a view that leaves out private columns.
- Each person has an own account, so the log shows who did what.

### Other basics

- Never store passwords as text. Store a slow, salted hash made by a library for passwords, such as Argon2 or bcrypt. Fast hashes like SHA-256 are not made for this.
- Keep database passwords out of the code and out of version control.
- Encrypt the connection with TLS, and do not open the database port to the internet.
- Do not show database errors to users. They reveal table and column names. Write them to a log.
- Encrypt backups, and test that they can be restored. A backup is a full copy of your data and a favorite target.

### Exercise

This Python line searches products by a text that the user typed. Name the problem and write a safe version: `db.execute(f"SELECT name FROM products WHERE name LIKE '%{text}%'")`.

### Solution

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE products (name TEXT)")
db.execute("INSERT INTO products VALUES ('50% wool'), ('Cotton')")


def search(text):
    for char in ("!", "%", "_"):
        text = text.replace(char, "!" + char)
    query = "SELECT name FROM products WHERE name LIKE ? ESCAPE '!'"
    return db.execute(query, (f"%{text}%",)).fetchall()


print(search("0%"), search("' OR 1=1 --"))
```

Output:
```text
[('50% wool',)] []
```

The old line joins user input into the query, so it is open to injection. The new one passes the pattern as a parameter. It also escapes the wildcards, so that a search for `%` does not match everything.

### Key points

- SQL injection happens when user input becomes part of the text of a query.
- Use placeholders for every value. Check names and sort directions against a fixed list.
- Give each account only the rights it needs, so that a break-in does less harm.
- Store password hashes made by a password library, never the passwords.

### Questions

Question: What is SQL injection, and how do you prevent it?
Answer: An attacker sends input that changes the meaning of a query, because the program joined the input into the SQL text. The prevention is a parameterized query: the structure and the values are sent separately, so a value can never act as SQL. Least privilege limits the damage if something slips through.

Question: Can you use a placeholder for a column name in ORDER BY?
Answer: No. A placeholder stands for a value, so the database would sort by a constant text. Map the user's choice to a fixed list of allowed columns in the program and put your own text into the query.

Question: Does an ORM protect you from SQL injection?
Answer: Mostly, because it sends values as parameters. The protection ends where you write raw SQL or pass user input as a name of a column or as a piece of a condition. Those places need the same care as plain SQL.

Question: Why should the application not connect as the database owner?
Answer: If the application is attacked, the attacker has all its rights. With a limited account they cannot drop tables, read other schemas or change permissions. It also prevents accidents, such as a test script that removes a table.
