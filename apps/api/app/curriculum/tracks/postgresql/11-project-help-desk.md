---
title: Project with a help desk for many companies
level: advanced
---

## Help desk part 1: schema and rules
You will build the database of a help desk service. Many companies use it. Their customers write tickets, and agents answer. This one project uses most of what you have learned: types, constraints, functions, search, row level security, indexes and safe changes. Create an empty database `helpdesk`, and type every step.

### What the product needs

1. Companies are separate. Nobody may see the data of another company.
2. A ticket has a number that starts at 1 **for each company**, a subject, a state, a priority, tags and custom fields that differ by company.
3. Messages belong to tickets. The ticket shows when it was last changed.
4. Agents search in tickets by words.
5. Each ticket has a target time for the first answer, which depends on the priority.
6. The list "open tickets, most urgent first" is opened all day.

### Decisions before the code

- **One database, shared tables, a `company_id` in each.** Every key begins with the company. This makes row level security simple, and each index useful.
- **Combined foreign keys.** A message points at `(company_id, ticket_id)`. So a message can never belong to a ticket of another company, not even through a bug.
- **State as an enum, custom fields as jsonb.** The states are fixed by the program. The custom fields are not known in advance.
- **Numbers per company from a counter row.** A sequence would be shared by all and would have gaps.

### The tables

```sql
CREATE TYPE ticket_state AS ENUM ('new', 'open', 'waiting', 'solved');
CREATE TYPE ticket_priority AS ENUM ('low', 'normal', 'high', 'urgent');

CREATE TABLE companies (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  last_ticket int NOT NULL DEFAULT 0
);

CREATE TABLE users (
  id         bigint GENERATED ALWAYS AS IDENTITY,
  company_id bigint NOT NULL REFERENCES companies (id),
  email      text NOT NULL,
  is_agent   boolean NOT NULL DEFAULT false,
  PRIMARY KEY (company_id, id)
);
CREATE UNIQUE INDEX users_email_key ON users (company_id, lower(email));

CREATE TABLE tickets (
  company_id bigint NOT NULL REFERENCES companies (id),
  number     int NOT NULL,
  author_id  bigint NOT NULL,
  agent_id   bigint,
  subject    text NOT NULL CHECK (length(subject) BETWEEN 1 AND 200),
  state      ticket_state NOT NULL DEFAULT 'new',
  priority   ticket_priority NOT NULL DEFAULT 'normal',
  tags       text[] NOT NULL DEFAULT '{}',
  fields     jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(fields) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  PRIMARY KEY (company_id, number),
  FOREIGN KEY (company_id, author_id) REFERENCES users (company_id, id),
  FOREIGN KEY (company_id, agent_id) REFERENCES users (company_id, id),
  CHECK (state = 'new' OR agent_id IS NOT NULL)
);

CREATE TABLE messages (
  id         bigint GENERATED ALWAYS AS IDENTITY,
  company_id bigint NOT NULL,
  ticket_no  int NOT NULL,
  author_id  bigint NOT NULL,
  body       text NOT NULL CHECK (trim(body) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, ticket_no, id),
  FOREIGN KEY (company_id, ticket_no) REFERENCES tickets (company_id, number)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, author_id) REFERENCES users (company_id, id)
);
```

Look at the primary key of `messages`. It starts with the company and the ticket, so all messages of one ticket are found with one short range in the index. The `id` at the end makes it unique and keeps the order.

`CHECK (state = 'new' OR agent_id IS NOT NULL)` says that somebody must be responsible once a ticket is no longer new. A single rule in the database replaces a check in every screen.

### Test the rules

```sql
INSERT INTO companies (name) VALUES ('North Shoes'), ('Hill Bikes');
INSERT INTO users (company_id, email, is_agent) VALUES
  (1, 'agent@north.example', true), (1, 'asha@example.com', false),
  (2, 'agent@hill.example', true), (2, 'ben@example.com', false);

INSERT INTO tickets (company_id, number, author_id, subject)
VALUES (1, 1, 4, 'My shoes are late');
INSERT INTO tickets (company_id, number, author_id, subject, state)
VALUES (1, 1, 2, 'My shoes are late', 'open');
```

The result is:

```text
ERROR:  insert or update on table "tickets" violates foreign key constraint "tickets_company_id_author_id_fkey"
DETAIL:  Key (company_id, author_id)=(1, 4) is not present in table "users".
ERROR:  new row for relation "tickets" violates check constraint "tickets_check"
DETAIL:  Failing row contains (1, 1, 2, null, My shoes are late, open, ...).
```

The first insert is refused because user 4 belongs to company 2. The combined foreign key did its work. The second is refused because an open ticket needs an agent.

### Exercise

Companies want to mark some users as blocked, with a reason, and keep the history of who was blocked and when. A user has at most one active block. Add a table for it.

### Solution

```sql
CREATE TABLE blocks (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL,
  user_id    bigint NOT NULL,
  reason     text NOT NULL,
  blocked_at timestamptz NOT NULL DEFAULT now(),
  lifted_at  timestamptz CHECK (lifted_at > blocked_at),
  FOREIGN KEY (company_id, user_id) REFERENCES users (company_id, id)
);
CREATE UNIQUE INDEX one_active_block ON blocks (company_id, user_id)
WHERE lifted_at IS NULL;

INSERT INTO blocks (company_id, user_id, reason) VALUES (2, 4, 'spam');
INSERT INTO blocks (company_id, user_id, reason) VALUES (2, 4, 'again');
```

```text
ERROR:  duplicate key value violates unique constraint "one_active_block"
DETAIL:  Key (company_id, user_id)=(2, 4) already exists.
```

The partial unique index allows many old blocks and one active one. A column `is_blocked` in `users` would lose the history.

### Key points

- Put the tenant in every key, so that foreign keys and indexes keep companies apart.
- Use a combined foreign key to make references across companies impossible.
- Fixed lists fit an enum, and varying fields fit jsonb.
- Try each constraint with wrong data before you build on it.

### Questions

Question: Why does the foreign key of messages contain the company, although the ticket would be enough to find it?
Answer: Ticket numbers are unique only within a company, so the pair is the key. It also guarantees that a message and its ticket belong to the same company, even if the application has a bug. In addition, the company is then present for row level security and for indexes.

Question: Why not use a sequence for the ticket number of each company?
Answer: One sequence would be shared by all companies, so numbers would jump, and it leaves gaps after rollbacks. A sequence per company means thousands of objects. A counter row per company that is updated in the same transaction gives numbers without gaps, at the price that tickets of one company are created one after another.

## Help desk part 2: functions, search and separation
The tables hold correct data. Now add the behavior: creating a ticket with its own number, a reply that updates the ticket, search over words, and the wall between companies.

### Creating a ticket

```sql
CREATE FUNCTION create_ticket(
  p_company bigint, p_author bigint, p_subject text, p_body text,
  p_priority ticket_priority DEFAULT 'normal'
) RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  v_number int;
BEGIN
  UPDATE companies SET last_ticket = last_ticket + 1
  WHERE id = p_company
  RETURNING last_ticket INTO STRICT v_number;

  INSERT INTO tickets (company_id, number, author_id, subject, priority)
  VALUES (p_company, v_number, p_author, p_subject, p_priority);

  INSERT INTO messages (company_id, ticket_no, author_id, body)
  VALUES (p_company, v_number, p_author, p_body);
  RETURN v_number;
END;
$$;

SELECT create_ticket(1, 2, 'My shoes are late', 'I ordered two weeks ago.') AS a,
       create_ticket(
         1, 2, 'Wrong size', 'The running shoes are too small.', 'high') AS b,
       create_ticket(
         2, 4, 'Broken brake', 'The brake of my bike broke.', 'urgent') AS c;
```

The result is:

```text
 a | b | c
---+---+---
 1 | 2 | 1
```

The `UPDATE` locks the row of the company until the commit. A second ticket of the same company waits a few milliseconds, gets the next number, and no number is lost, because a rollback also takes the counter back. Tickets of other companies are not held up. `INTO STRICT` raises an error if the company does not exist.

### A reply changes the ticket

```sql
CREATE FUNCTION touch_ticket() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE tickets t
  SET updated_at = NEW.created_at,
      answered_at = CASE
        WHEN t.answered_at IS NULL AND u.is_agent THEN NEW.created_at
        ELSE t.answered_at END
  FROM users u
  WHERE t.company_id = NEW.company_id AND t.number = NEW.ticket_no
    AND u.company_id = NEW.company_id AND u.id = NEW.author_id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER messages_touch AFTER INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION touch_ticket();

INSERT INTO messages (company_id, ticket_no, author_id, body)
VALUES (1, 2, 1, 'We are sending the right size today.');
UPDATE tickets SET state = 'open', agent_id = 1 WHERE company_id = 1 AND number = 2;

SELECT number, state, answered_at IS NOT NULL AS answered
FROM tickets WHERE company_id = 1 ORDER BY number;
```

The result is:

```text
 number | state | answered
--------+-------+----------
      1 | new   | f
      2 | open  | t
```

A trigger is right here, because the rule must hold for messages from the website, from email and from imports.

### Search

Agents search in the subject and in the messages. The subject gets a generated column in `tickets`, and the text of the messages one in `messages`.

```sql
ALTER TABLE tickets ADD COLUMN search tsvector
  GENERATED ALWAYS AS (to_tsvector('english', subject)) STORED;
ALTER TABLE messages ADD COLUMN search tsvector
  GENERATED ALWAYS AS (to_tsvector('english', body)) STORED;
CREATE INDEX tickets_search_idx ON tickets USING gin (search);
CREATE INDEX messages_search_idx ON messages USING gin (search);

CREATE FUNCTION search_tickets(p_company bigint, p_text text)
RETURNS TABLE (ticket int, subject text)
LANGUAGE sql STABLE
AS $$
  WITH q AS (SELECT websearch_to_tsquery('english', p_text) AS query),
  hits AS (
    SELECT t.number, 2 * ts_rank(t.search, q.query) AS score
    FROM tickets t, q
    WHERE t.company_id = p_company AND t.search @@ q.query
    UNION ALL
    SELECT m.ticket_no, ts_rank(m.search, q.query)
    FROM messages m, q
    WHERE m.company_id = p_company AND m.search @@ q.query
  )
  SELECT t.number, t.subject
  FROM hits h
  JOIN tickets t ON t.company_id = p_company AND t.number = h.number
  GROUP BY t.number, t.subject
  ORDER BY sum(h.score) DESC, t.number
  LIMIT 20;
$$;
SELECT * FROM search_tickets(1, 'shoe');
```

The result is:

```text
 ticket |      subject
--------+-------------------
      1 | My shoes are late
      2 | Wrong size
```

Both tickets are found, the first by its subject and the second by its message with "shoes". A hit in the subject counts double. In both parts, the company is part of the condition.

On a table with many companies, the GIN index finds the word in all of them and then drops the others. With the extension `btree_gin`, an index `USING gin (company_id, search)` covers both conditions.

### The wall between companies

```sql
CREATE ROLE helpdesk_app;
GRANT SELECT, INSERT, UPDATE ON companies, users, tickets, messages TO helpdesk_app;

CREATE FUNCTION current_company() RETURNS bigint
LANGUAGE sql STABLE
RETURN nullif(current_setting('app.company_id', true), '')::bigint;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_company ON users
  USING (company_id = (SELECT current_company()));
CREATE POLICY own_company ON tickets
  USING (company_id = (SELECT current_company()));
CREATE POLICY own_company ON messages
  USING (company_id = (SELECT current_company()));
CREATE POLICY own_company ON companies
  USING (id = (SELECT current_company()));

BEGIN;
SET LOCAL ROLE helpdesk_app;
SELECT count(*) AS without_company FROM tickets;
SELECT set_config('app.company_id', '2', true) AS company;
SELECT company_id, number, subject FROM tickets;
SELECT count(*) AS stolen FROM search_tickets(1, 'shoe');
COMMIT;
```

The result is:

```text
 without_company
-----------------
               0

 company
---------
 2

 company_id | number |   subject
------------+--------+--------------
          2 |      1 | Broken brake

 stolen
--------
      0
```

Without a company, nothing is visible. With company 2, only its own ticket is. Even a call with the wrong company in the parameter returns nothing, because the function runs with the rights of the caller, and the policies apply inside it.

### Exercise

Write a statement that an agent's screen uses to take the most urgent new ticket of company 1. Two agents who press the button at the same time must get different tickets. The agent has the id 1.

### Solution

```sql
UPDATE tickets SET state = 'open', agent_id = 1
WHERE (company_id, number) = (
  SELECT company_id, number FROM tickets
  WHERE company_id = 1 AND state = 'new'
  ORDER BY priority DESC, created_at
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING number, subject;
```

```text
 number |      subject
--------+-------------------
      1 | My shoes are late
```

This is the queue pattern. The enum was declared from low to urgent, so `priority DESC` puts urgent ones first.

### Key points

- A counter row updated in the same transaction gives numbers without gaps.
- A trigger keeps derived columns right for every source of messages.
- Generated tsvector columns with GIN indexes give a search without another system.
- Policies protect each table, and SET LOCAL sets the company for one transaction.

### Questions

Question: Your function for creating tickets updates a counter row per company. What is the effect on speed?
Answer: Tickets of the same company are created one after another, because each transaction holds the lock on the counter until its commit. For a help desk this is no problem. The transaction must stay short, and nothing slow may happen after the update. Companies do not block each other.

Question: Why is it good that search_tickets is not a SECURITY DEFINER function?
Answer: It runs with the rights of the caller, so row level security still applies inside it. As SECURITY DEFINER, it would run as the owner, who is not bound by the policies, and a wrong company id in the parameter would return foreign data.

## Help desk part 3: load, measure and change
With three tickets, everything is fast. You will now load 200,000 of them, find what is slow, fix it, and make a change to the live table as you would in production.

### Realistic data

```sql
ALTER TABLE messages DISABLE TRIGGER messages_touch;
INSERT INTO companies (name) SELECT 'Company ' || n FROM generate_series(3, 100) n;
INSERT INTO users (company_id, email, is_agent)
SELECT c.id, 'user' || n || '@example.com', n <= 2
FROM companies c CROSS JOIN generate_series(1, 10) n
WHERE c.id > 2;

INSERT INTO tickets
  (company_id, number, author_id, agent_id, subject, state, priority, created_at)
SELECT u.company_id, g.n, u.author, u.agent, 'Question about order ' || g.n,
       CASE WHEN g.n % 40 = 0 THEN 'open' ELSE 'solved' END::ticket_state,
       (ARRAY['low', 'normal', 'high', 'urgent'])[g.n % 4 + 1]::ticket_priority,
       timestamptz '2026-01-01 00:00+00' + g.n * interval '1 hour'
FROM (
  SELECT company_id, max(id) AS author, min(id) AS agent
  FROM users WHERE company_id > 2 GROUP BY company_id
) u
CROSS JOIN generate_series(1, 2000) AS g(n);
UPDATE companies SET last_ticket = 2000 WHERE id > 2;
ALTER TABLE messages ENABLE TRIGGER messages_touch;
VACUUM ANALYZE;
SELECT count(*) FROM tickets;
```

The result is:

```text
 count
--------
 196003
```

The trigger was switched off for the load and switched on again. Never forget the second step. `VACUUM ANALYZE` creates statistics and the visibility map.

### The most used query

```sql
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT number, subject, priority, created_at
FROM tickets
WHERE company_id = 50 AND state IN ('new', 'open')
ORDER BY priority DESC, created_at
LIMIT 20;
```

The result is:

```text
Limit (actual rows=20 loops=1)
  ->  Sort (actual rows=20 loops=1)
        Sort Key: priority DESC, created_at
        Sort Method: top-N heapsort  Memory: 26kB
        ->  Bitmap Heap Scan on tickets (actual rows=50 loops=1)
              Recheck Cond: (company_id = 50)
              Filter: (state = ANY ('{new,open}'::ticket_state[]))
              Rows Removed by Filter: 1950
              Heap Blocks: exact=2000
              ->  Bitmap Index Scan on tickets_pkey (actual rows=2000 loops=1)
                    Index Cond: (company_id = 50)
```

The primary key finds the 2000 tickets of the company. 1950 are solved and thrown away, and the rest is sorted. That is acceptable now, but it grows with the age of the company. A partial index serves exactly this list:

```sql
CREATE INDEX CONCURRENTLY tickets_todo_idx
ON tickets (company_id, priority DESC, created_at)
WHERE state IN ('new', 'open');

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT number, subject, priority, created_at
FROM tickets
WHERE company_id = 50 AND state IN ('new', 'open')
ORDER BY priority DESC, created_at
LIMIT 20;
SELECT pg_size_pretty(pg_relation_size('tickets_todo_idx')) AS size;
```

The result is:

```text
Limit (actual rows=20 loops=1)
  ->  Index Scan using tickets_todo_idx on tickets (actual rows=20 loops=1)
        Index Cond: (company_id = 50)

 size
--------
216 kB
```

No sort and no rows for nothing. It reads 20 entries and stops. The index is small, because it holds only 2.5 percent of the tickets, and a solved ticket leaves it.

### A change on the live table

The product wants a due time for each ticket: 4 hours for urgent, 24 for high, 72 for the others. First add the column, with a timeout, and let new tickets fill it:

```sql
SET lock_timeout = '2s';
ALTER TABLE tickets ADD COLUMN due_at timestamptz;

CREATE FUNCTION set_due() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.due_at := NEW.created_at + CASE NEW.priority
    WHEN 'urgent' THEN interval '4 hours'
    WHEN 'high' THEN interval '24 hours'
    ELSE interval '72 hours' END;
  RETURN NEW;
END;
$$;
CREATE TRIGGER tickets_due BEFORE INSERT OR UPDATE OF priority ON tickets
FOR EACH ROW EXECUTE FUNCTION set_due();
```

Then fill the old rows, company by company. The procedure commits after each one:

```sql
CREATE PROCEDURE backfill_due()
LANGUAGE plpgsql
AS $$
DECLARE
  c bigint;
BEGIN
  FOR c IN SELECT id FROM companies ORDER BY id LOOP
    UPDATE tickets SET priority = priority
    WHERE company_id = c AND due_at IS NULL;
    COMMIT;
  END LOOP;
END;
$$;
CALL backfill_due();

ALTER TABLE tickets ADD CONSTRAINT due_set CHECK (due_at IS NOT NULL) NOT VALID;
ALTER TABLE tickets VALIDATE CONSTRAINT due_set;
SELECT priority, min(due_at - created_at) AS allowed, count(*)
FROM tickets GROUP BY priority ORDER BY priority DESC;
```

The result is:

```text
 priority | allowed  | count
----------+----------+-------
 urgent   | 04:00:00 | 49001
 high     | 1 day    | 49001
 normal   | 3 days   | 49001
 low      | 3 days   | 49000
```

`SET priority = priority` looks strange. It starts the trigger, so the rule stands in one place only. If the procedure is stopped, you can start it again, and it goes on with the rows that are still empty.

### Before you go live

1. Roles: the application connects as a login role that is a member of `helpdesk_app` and owns nothing.
2. A test per table that sets one company and expects zero rows of another.
3. Backups with WAL archiving, and a restore that was tried.
4. `pg_stat_statements`, an alert for old transactions, and timeouts for the role.
5. A pooler in transaction mode, which fits, because the company is set with `SET LOCAL`.

### Exercise

The dashboard needs, for one company, the number of open tickets per priority, and the share of all tickets that were answered within their due time. Write both queries. Which one will become slow, and what would you do?

### Solution

```sql
SELECT priority, count(*) FROM tickets
WHERE company_id = 50 AND state IN ('new', 'open')
GROUP BY priority ORDER BY priority DESC;

SELECT count(*) FILTER (WHERE answered_at <= due_at) AS in_time,
       count(*) AS total
FROM tickets WHERE company_id = 50;
```

```text
 priority | count
----------+-------
 low      |    50

 in_time | total
---------+-------
       0 |  2000
```

The first uses the partial index and stays fast. All open test tickets are low, because every 40th number is also divisible by 4. The second reads all tickets of the company, so it grows with the years. Keep a table with one row per company and day, filled each night for the days that are over, and add only today's tickets live.

### Key points

- Load realistic data before you judge a query or an index.
- A partial index in the right order removes both the filter and the sort.
- Add a column, fill it in small committed steps, and then validate the rule.
- Security, backups, monitoring and pooling belong to the first release.

### Questions

Question: You add a column that must be filled for 200 million old rows. Describe the steps.
Answer: Add the column without a constraint, using a lock_timeout. Make new and changed rows fill it, by code or a trigger. Fill the old rows in small batches with a commit after each, in a way that can be started again. Then add a CHECK as NOT VALID, validate it, and set NOT NULL.

Question: Why did the partial index make the list of open tickets fast, and when would the planner not use it?
Answer: It contains only unsolved tickets, sorted by company, priority and time, so the query reads the first 20 entries of one company. The planner uses it only if the condition of the query implies the condition of the index. A query for all states, or one where the state is an unknown parameter in a generic plan, does not qualify.
