---
title: Functions, procedures and triggers
level: intermediate
---

## SQL functions and their promises
The rule for a customer's discount is written in seven queries, and one of them is out of date. A **function** gives the rule one home. PostgreSQL lets you write functions in SQL, in its own language PL/pgSQL, and in others such as Python. Start with SQL functions. They are the simplest and often the fastest.

### A first function

```sql
CREATE FUNCTION net_to_gross(net numeric, rate numeric DEFAULT 0.18)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
RETURN round(net * (1 + rate), 2);

SELECT net_to_gross(100) AS normal, net_to_gross(100, 0.05) AS reduced,
       net_to_gross(net => 200, rate => 0) AS named;
```

The result is:

```text
 normal | reduced | named
--------+---------+--------
 118.00 |  105.00 | 200.00
```

Parameters can have default values, and you can pass them by name with `=>`. The short form with `RETURN` exists since version 14. The older form, with the body in dollar quotes, is still everywhere:

```sql
CREATE OR REPLACE FUNCTION net_to_gross(net numeric, rate numeric DEFAULT 0.18)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT round(net * (1 + rate), 2);
$$;
```

`$$` marks the start and end of a text, so that quotes inside need no doubling. The new form is parsed when you create the function, so mistakes appear at once, and PostgreSQL knows which tables it uses.

### Returning rows

```sql
CREATE TABLE tasks (id int PRIMARY KEY, owner text, due date, done boolean);
INSERT INTO tasks VALUES
  (1, 'Asha', '2026-05-01', false), (2, 'Asha', '2026-06-01', true),
  (3, 'Ben', '2026-05-03', false);

CREATE FUNCTION open_tasks(who text)
RETURNS TABLE (id int, due date)
LANGUAGE sql
STABLE
AS $$
  SELECT t.id, t.due FROM tasks t
  WHERE t.owner = who AND NOT t.done
  ORDER BY t.due;
$$;

SELECT * FROM open_tasks('Asha');
```

The result is:

```text
 id |    due
----+------------
  1 | 2026-05-01
```

Such a function acts like a view with parameters. If it is simple enough, the planner puts its body into the calling query, which is called **inlining**, so it costs nothing extra.

### Volatility: a promise to the planner

| Label | Promise | Examples |
|---|---|---|
| `IMMUTABLE` | the same input always gives the same output, for all time | math, `lower` |
| `STABLE` | the same output within one statement; it may read tables | lookups, `now()` |
| `VOLATILE` (default) | anything can happen, call it for every row | `random()`, changes to data |

This label is more than a note. An immutable function may be used in an index, and is worked out once when its input is a constant. A stable function can be used in an index condition. A volatile function is called for each row, and this can make a query very slow.

PostgreSQL trusts your label. If you mark a function as immutable and it reads a table, an index on it will hold wrong values after the table changes, and queries miss rows.

Two more labels help. `STRICT` means that the result is NULL when any argument is NULL, without calling the function. `PARALLEL SAFE` allows its use in parallel workers. The default is unsafe, so one unmarked function can switch off parallel work for a whole report.

### Whose rights?

A function normally runs with the rights of the **caller** (`SECURITY INVOKER`). With `SECURITY DEFINER`, it runs with the rights of its **owner**. This lets a role do one exact thing without having rights on the table, for example "book a payment" without a general `UPDATE`.

Such a function must be written with care. The caller controls the search path, and could put an own table or function with the same name in front. So always fix the path:

```sql
CREATE FUNCTION finish_task(task_id int)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.tasks SET done = true WHERE id = task_id;
$$;
REVOKE EXECUTE ON FUNCTION finish_task(int) FROM PUBLIC;
```

The last line matters too. By default, everybody may call a new function.

### Changing and dropping

`CREATE OR REPLACE` keeps the rights and the objects that depend on the function, but it cannot change the types of the parameters or of the result. A function with the same name and other parameter types is a **second** function, called an overload. To drop one, give the types: `DROP FUNCTION net_to_gross(numeric, numeric)`.

### Exercise

Write a function `initials(full_name text)` that returns the first letters of the first and last word in capitals, for example 'AR' for 'asha devi rao'. Which volatility is right?

### Solution

```sql
CREATE FUNCTION initials(full_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE STRICT
RETURN upper(
  left(split_part(trim(full_name), ' ', 1), 1)
  || left(split_part(trim(full_name), ' ', -1), 1)
);
SELECT initials('asha devi rao') AS a, initials(NULL) AS b;
```

```text
 a  |  b
----+------
 AR | NULL
```

It depends only on its input, so it is immutable. A negative position in `split_part` counts from the end, since version 14. For a name with one word, both letters are the same, so decide whether you want that.

### Key points

- SQL functions give a rule one home, and simple ones are inlined.
- IMMUTABLE, STABLE and VOLATILE are promises that the planner uses and does not check.
- SECURITY DEFINER runs with the owner's rights, so fix the search_path and revoke EXECUTE from PUBLIC.
- Functions with the same name and other parameter types are different functions.

### Questions

Question: Explain IMMUTABLE, STABLE and VOLATILE.
Answer: An immutable function always returns the same for the same input, so it can be used in indexes and worked out in advance. A stable one gives the same result within a statement and may read tables. A volatile one can change at any call or change data, so it is run for every row. The default is volatile.

Question: What happens if you mark a function as IMMUTABLE although it reads a table?
Answer: PostgreSQL believes it. Results may be worked out once at planning time and kept in a cached plan, and an index on the function keeps old values after the table changes, so queries return wrong results. There is no error.

Question: What must you take care of with SECURITY DEFINER functions?
Answer: They run with the rights of the owner, so they must not do more than intended. Set a fixed search_path so that a caller cannot slip in own objects, avoid building SQL from the input, use an owner with few rights, and revoke EXECUTE from PUBLIC before granting it to the right roles.

## Programming in PL/pgSQL
Some tasks need steps: read a value, decide, change something, handle an error. For this, PostgreSQL has **PL/pgSQL**, a language that mixes SQL with variables, conditions and loops.

### The structure

```sql
CREATE TABLE accounts (
  id int PRIMARY KEY, balance numeric NOT NULL CHECK (balance >= 0)
);
INSERT INTO accounts VALUES (1, 100), (2, 20);

CREATE FUNCTION transfer(p_from int, p_to int, p_amount numeric)
RETURNS numeric
LANGUAGE plpgsql
AS $$
DECLARE
  v_left numeric;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'amount must be positive, got %', p_amount
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM accounts
  WHERE id IN (p_from, p_to) ORDER BY id FOR UPDATE;

  UPDATE accounts SET balance = balance - p_amount
  WHERE id = p_from AND balance >= p_amount
  RETURNING balance INTO v_left;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'account % has too little money or does not exist', p_from;
  END IF;

  UPDATE accounts SET balance = balance + p_amount WHERE id = p_to;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'account % does not exist', p_to;
  END IF;

  RETURN v_left;
END;
$$;

SELECT transfer(1, 2, 30);
SELECT transfer(1, 2, 500);
SELECT * FROM accounts ORDER BY id;
```

The result is:

```text
 transfer
----------
       70

ERROR:  account 1 has too little money or does not exist
CONTEXT:  PL/pgSQL function transfer(integer,integer,numeric) line 18 at RAISE
 id | balance
----+---------
  1 |      70
  2 |      50
```

Read it in order.

- `DECLARE` lists the variables. A prefix such as `p_` and `v_` keeps them apart from columns. If a variable and a column have the same name, PostgreSQL reports an ambiguous reference.
- `PERFORM` runs a query and throws the result away. Here it locks both rows in a fixed order, so that two transfers in opposite directions cannot block each other.
- `INTO` puts a result into a variable. `FOUND` tells you whether the last statement touched a row. `SELECT ... INTO STRICT` raises an error unless there is exactly one row.
- `RAISE EXCEPTION` stops the function and undoes the work of the statement that called it. `RAISE NOTICE` only prints a message, which is useful for finding mistakes.

The function runs inside the transaction of the caller. It is not a transaction of its own.

### Loops

```sql
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id, balance FROM accounts ORDER BY id LOOP
    RAISE NOTICE 'account % has %', r.id, r.balance;
  END LOOP;
END;
$$;
```

`DO` runs a block once without creating a function. Be careful with loops over rows. If one SQL statement can do the work, it is much faster than a loop that runs an `UPDATE` for each row.

### Catching errors

```sql
CREATE TABLE tags (name text PRIMARY KEY);

CREATE FUNCTION add_tag(p_name text) RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO tags VALUES (p_name);
  RETURN 'added';
EXCEPTION
  WHEN unique_violation THEN
    RETURN 'already there';
END;
$$;

SELECT add_tag('sql') AS first, add_tag('sql') AS second;
```

The result is:

```text
 first |    second
-------+---------------
 added | already there
```

A block with `EXCEPTION` uses a savepoint inside. When an error is caught, the changes made in the block are undone. This costs something, so do not wrap every step in a large loop. `WHEN others` catches everything and often hides real bugs. If you use it, raise the error again after logging it.

### Dynamic SQL

Names of tables and columns cannot be variables in normal SQL. `EXECUTE` runs a text as a query. Build it with `format`, where `%I` quotes a name and `%L` quotes a value. Pass values with `USING`.

```sql
CREATE FUNCTION count_rows(p_table text) RETURNS bigint
LANGUAGE plpgsql STABLE
AS $$
DECLARE
  n bigint;
BEGIN
  EXECUTE format('SELECT count(*) FROM %I', p_table) INTO n;
  RETURN n;
END;
$$;
SELECT count_rows('accounts') AS n;
SELECT count_rows('accounts; DROP TABLE accounts');
```

The result is:

```text
 n
---
 2

ERROR:  relation "accounts; DROP TABLE accounts" does not exist
LINE 1: SELECT count(*) FROM "accounts; DROP TABLE accounts"
                             ^
QUERY:  SELECT count(*) FROM "accounts; DROP TABLE accounts"
CONTEXT:  PL/pgSQL function count_rows(text) line 5 at EXECUTE
```

Joining the text with `||` instead would open the door to SQL injection.

### Procedures

A **procedure** is started with `CALL`. It has no return value but can have `INOUT` parameters. Its special ability is that it can `COMMIT` in the middle, if it was not called inside a transaction. That makes it right for work in batches.

```sql
CREATE TABLE logs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, old boolean);
INSERT INTO logs (old) SELECT n <= 2500 FROM generate_series(1, 3000) n;

CREATE PROCEDURE purge_logs(p_batch int)
LANGUAGE plpgsql
AS $$
DECLARE
  n int;
BEGIN
  LOOP
    DELETE FROM logs
    WHERE id IN (SELECT id FROM logs WHERE old LIMIT p_batch);
    GET DIAGNOSTICS n = ROW_COUNT;
    EXIT WHEN n = 0;
    COMMIT;
  END LOOP;
END;
$$;
CALL purge_logs(1000);
SELECT count(*) FROM logs;
```

The result is:

```text
 count
-------
   500
```

Each batch is its own transaction, so locks are short, and an error later does not undo the earlier work.

### Exercise

Write a function `safe_int(value text)` that returns the text as an integer, or NULL when it is not a valid integer.

### Solution

```sql
CREATE FUNCTION safe_int(value text) RETURNS int
LANGUAGE plpgsql IMMUTABLE STRICT
AS $$
BEGIN
  RETURN value::int;
EXCEPTION
  WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RETURN NULL;
END;
$$;
SELECT safe_int('42') AS a, safe_int('4x') AS b, safe_int('99999999999') AS c;
```

```text
 a  |  b   |  c
----+------+------
 42 | NULL | NULL
```

It catches exactly the two errors that a bad number can cause, and not all errors. Since version 16, `pg_input_is_valid('4x', 'integer')` can test a value without the cost of an exception.

### Key points

- PL/pgSQL adds variables, IF, loops and error handling around SQL.
- A function runs inside the caller's transaction. A procedure can commit between batches.
- An EXCEPTION block undoes its own changes and costs time. Catch only the errors that you expect.
- Build dynamic SQL with format, %I for names, and USING for values.

### Questions

Question: What is the difference between a function and a procedure in PostgreSQL?
Answer: A function returns a value or rows, is used in a query, and runs within the transaction of the caller. A procedure is started with CALL and can commit or roll back inside, if it is not called in an open transaction. So procedures fit maintenance work in batches.

Question: How do you write dynamic SQL safely in PL/pgSQL?
Answer: Use EXECUTE with format, where %I quotes identifiers and %L quotes literals, and pass values with USING. Never join user input into the text with the || operator, since that allows SQL injection.

Question: Why is a loop with one UPDATE per row slow, and what is better?
Answer: Each step runs a separate statement with its own overhead. One UPDATE with a join or a CASE expression does the same work as a set, and the planner can choose an efficient way. Use loops only when the steps really depend on each other or need separate commits.

Question: What happens to the changes in a block when its EXCEPTION clause catches an error?
Answer: All changes that the block made are rolled back to the start of the block, as with a savepoint, and the handler then runs. The changes made before the block stay. The transaction can continue.

## Triggers and audit logs
Every price change must be recorded, no matter which program makes it. If you leave this to the programs, one will forget. A **trigger** is a function that the database calls by itself when rows change.

### Two parts

In PostgreSQL, you first write a function that returns the type `trigger`, and then attach it to a table.

```sql
CREATE TABLE products (
  id int PRIMARY KEY, price numeric NOT NULL, updated_at timestamptz
);
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := '2026-05-01 12:00+00';
  RETURN NEW;
END;
$$;

CREATE TRIGGER products_set_updated_at
BEFORE UPDATE ON products
FOR EACH ROW
WHEN (OLD.* IS DISTINCT FROM NEW.*)
EXECUTE FUNCTION set_updated_at();

INSERT INTO products VALUES (1, 10), (2, 20);
UPDATE products SET price = 12 WHERE id = 1;
UPDATE products SET price = 20 WHERE id = 2;
SELECT * FROM products ORDER BY id;
```

The result is:

```text
 id | price |       updated_at
----+-------+------------------------
  1 |    12 | 2026-05-01 12:00:00+00
  2 |    20 | NULL
```

In real code the value is `now()`. A fixed time is used here so that you see the same result. `NEW` is the row as it will be stored, and `OLD` is the row before. The condition in `WHEN` stops the trigger from running when nothing changed.

### When and how often

| Choice | Meaning |
|---|---|
| `BEFORE ... FOR EACH ROW` | runs before the row is written, can change `NEW`, and can skip the row by returning NULL |
| `AFTER ... FOR EACH ROW` | runs when the row is written; good for writing to other tables |
| `FOR EACH STATEMENT` | runs once for the statement, even if no row matched |
| `INSTEAD OF` | on a view, replaces the change by your code |

A frequent bug: a `BEFORE` trigger that forgets `RETURN NEW`. If it returns NULL, the change is skipped without an error. For `DELETE`, return `OLD`. In an `AFTER` trigger, the return value is ignored.

If a table has several triggers for the same moment, they run in the alphabetical order of their names.

### An audit log for any table

The variable `TG_OP` holds the operation, and `TG_TABLE_NAME` the table. With `to_jsonb`, one function works for every table.

```sql
CREATE TABLE audit_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text NOT NULL,
  operation  text NOT NULL,
  old_row    jsonb,
  new_row    jsonb,
  changed_by text NOT NULL DEFAULT current_user,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION write_audit() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO audit_log (table_name, operation, old_row, new_row)
  VALUES (
    TG_TABLE_NAME, TG_OP,
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
  );
  RETURN NULL;
END;
$$;
CREATE TRIGGER products_audit
AFTER INSERT OR UPDATE OR DELETE ON products
FOR EACH ROW EXECUTE FUNCTION write_audit();

UPDATE products SET price = 15 WHERE id = 1;
DELETE FROM products WHERE id = 2;
SELECT operation, old_row ->> 'price' AS old, new_row ->> 'price' AS new
FROM audit_log ORDER BY id;
```

The result is:

```text
 operation | old | new
-----------+-----+------
 UPDATE    | 12  | 15
 DELETE    | 20  | NULL
```

In a web application, all changes come from one database role, so `current_user` does not tell you which person it was. Set the user at the start of each transaction with `SET LOCAL app.user_id = '77'`, and read it in the trigger with `current_setting('app.user_id', true)`.

### Many rows at once

A row trigger on an update of 100,000 rows runs 100,000 times. A statement trigger with **transition tables** gets all rows at once:

```sql
CREATE TABLE price_changes (product_id int, old_price numeric, new_price numeric);
CREATE FUNCTION log_prices() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO price_changes
  SELECT n.id, o.price, n.price
  FROM old_rows o JOIN new_rows n USING (id)
  WHERE n.price <> o.price;
  RETURN NULL;
END;
$$;
CREATE TRIGGER products_log_prices
AFTER UPDATE ON products
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
FOR EACH STATEMENT EXECUTE FUNCTION log_prices();
```

One insert for all rows is much faster than one per row.

### When not to use a trigger

- To calculate a value from the same row. A generated column is simpler.
- To check a rule that a constraint can express. Two transactions do not see each other's rows, so a trigger that counts rows can miss a conflict, while a unique or exclusion constraint does not.
- To call another service. The transaction may still roll back, and the call cannot be undone. Write a row into an **outbox** table instead, and let a separate program send it after the commit. `NOTIFY` can wake that program up.
- For business processes that developers must be able to follow. A trigger is invisible in the application code.

### Exercise

`comments(id, post_id)` and `posts(id, comment_count)`. Keep `comment_count` right with a trigger, for inserts and deletes. What happens with many comments on one post at the same time?

### Solution

```sql
CREATE TABLE posts (id int PRIMARY KEY, comment_count int NOT NULL DEFAULT 0);
CREATE TABLE comments (id int PRIMARY KEY, post_id int NOT NULL REFERENCES posts);

CREATE FUNCTION count_comments() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE posts SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
  ELSE
    UPDATE posts SET comment_count = comment_count - 1 WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER comments_count AFTER INSERT OR DELETE ON comments
FOR EACH ROW EXECUTE FUNCTION count_comments();

INSERT INTO posts VALUES (1);
INSERT INTO comments VALUES (1, 1), (2, 1), (3, 1);
DELETE FROM comments WHERE id = 2;
SELECT * FROM posts;
```

```text
 id | comment_count
----+---------------
  1 |             2
```

The count is right, because the row lock on the post lets one change after the other. That is also the price: all comments on a popular post wait for each other until each transaction ends. For very busy counters, insert small rows into a table of changes, and add them up from time to time.

### Key points

- A trigger is a function that returns `trigger`, plus a CREATE TRIGGER that attaches it.
- BEFORE row triggers can change NEW and must return it. AFTER triggers suit logs.
- Transition tables handle all changed rows of a statement at once.
- Prefer constraints and generated columns, and never call outside services from a trigger.

### Questions

Question: What is the difference between BEFORE and AFTER triggers?
Answer: A BEFORE row trigger runs before the row is stored, so it can change the values or cancel the row by returning NULL. An AFTER trigger sees the final row and is right for writing to other tables, such as an audit log. Both run in the same transaction, so an error in either cancels the change.

Question: Rows silently fail to update after you add a trigger. What is the likely mistake?
Answer: A BEFORE row trigger whose function returns NULL, or does not return NEW on some path. PostgreSQL then skips the operation for that row without an error, and the command reports fewer rows.

Question: Why should a trigger not send an email or call an API?
Answer: It runs inside the transaction, which may still be rolled back, and then the email has gone out for something that never happened. A slow service would also keep locks for a long time. Write the event to an outbox table in the same transaction, and let a worker send it after the commit.

Question: How do you record which application user made a change when all users share one database role?
Answer: Set a custom setting at the start of the transaction, such as SET LOCAL app.user_id, and read it in the trigger with current_setting. SET LOCAL ends with the transaction, so it is also safe with a connection pool.
