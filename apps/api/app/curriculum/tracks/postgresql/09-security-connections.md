---
title: Security and connections
level: advanced
---

## Roles, privileges and authentication
The application connects as `postgres`, the superuser, because that was the easiest way to begin. Two years later, one injection hole gives an attacker every table and even files on the server. Rights are quick to set up at the start and hard to add later. This lesson shows a structure that works for most projects.

### Who may connect: pg_hba.conf

Before any table right counts, the server must accept the connection. The file `pg_hba.conf` is read from top to bottom, and the **first** line that fits decides.

```text
# type   database  user        address         method
local    all       postgres                    peer
hostssl  shop      shop_app    10.0.0.0/16     scram-sha-256
hostssl  shop      reporting   10.0.5.20/32    scram-sha-256
host     all       all         0.0.0.0/0       reject
```

- `local` is a connection on the same machine without the network. `hostssl` demands encryption.
- `peer` trusts the name of the operating system user. `scram-sha-256` is the right method for passwords. `md5` is outdated. `trust` lets anybody in without a password, so never use it on a network.
- After a change, run `SELECT pg_reload_conf()`. The view `pg_hba_file_rules` shows mistakes in the file.

`listen_addresses` in `postgresql.conf` decides on which network addresses the server listens at all. Do not open port 5432 to the internet. For clients, `sslmode=verify-full` checks that the server is the right one. The weaker `require` only encrypts.

### Roles

A **role** is a user, a group or both. `LOGIN` lets it connect. Make group roles for the rights and login roles for programs and people.

```sql
CREATE ROLE shop_owner NOLOGIN;
CREATE ROLE shop_write NOLOGIN;
CREATE ROLE shop_read  NOLOGIN;
CREATE ROLE shop_app LOGIN;
CREATE ROLE reporting LOGIN;
GRANT shop_write TO shop_app;
GRANT shop_read TO reporting;
```

The passwords are set separately, for example with `\password shop_app` in psql, which does not send the plain text or leave it in a log.

### Privileges

```sql
CREATE SCHEMA shop AUTHORIZATION shop_owner;
SET ROLE shop_owner;
CREATE TABLE shop.orders (id int PRIMARY KEY, total int);
CREATE TABLE shop.customers (id int PRIMARY KEY, name text, email text);

GRANT USAGE ON SCHEMA shop TO shop_read, shop_write;
GRANT SELECT ON ALL TABLES IN SCHEMA shop TO shop_write;
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA shop TO shop_write;
GRANT SELECT ON shop.orders TO shop_read;
GRANT SELECT (id, name) ON shop.customers TO shop_read;

ALTER DEFAULT PRIVILEGES IN SCHEMA shop
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO shop_write;
RESET ROLE;

SET ROLE reporting;
SELECT id, name FROM shop.customers;
SELECT * FROM shop.customers;
```

The result is:

```text
 id | name
----+------

ERROR:  permission denied for table customers
```

Three points cause most of the trouble.

1. **USAGE on the schema** is needed besides the right on the table.
2. `ON ALL TABLES` covers only tables that exist **now**. For future ones, use `ALTER DEFAULT PRIVILEGES`. It applies to objects that are created by the role that ran it, so run it as the owner that your migrations use.
3. The **owner** of a table can always do everything with it. So the application must not be the owner. Let migrations run as `shop_owner` and the application as `shop_app`.

Serial columns also need `USAGE` on their sequence. Identity columns do not.

`\dp shop.*` in psql shows the rights. The letters mean: `r` read, `a` append (insert), `w` write (update), `d` delete.

### Attributes that matter

| Attribute | Meaning |
|---|---|
| `SUPERUSER` | skips all checks; only for administration |
| `CREATEDB`, `CREATEROLE` | may create databases or roles |
| `REPLICATION` | may stream the WAL, for replicas and backups |
| `BYPASSRLS` | ignores row level security |
| `CONNECTION LIMIT 20` | highest number of connections |

There are also ready-made roles, such as `pg_read_all_data` for a read-only user, and `pg_monitor` for monitoring tools. Use them in place of a superuser.

### Everybody is PUBLIC

`PUBLIC` stands for all roles. By default it may connect to every database and may run every new function. On a server with several applications, run `REVOKE CONNECT ON DATABASE shop FROM PUBLIC`, and give the right to the roles that need it.

### Exercise

A new role `support` may log in, read all orders, and change only the column `status` of an order. Write the statements, and show that a change of `total` is refused.

### Solution

```sql
CREATE SCHEMA app;
CREATE TABLE app.orders (id int PRIMARY KEY, total int, status text);
INSERT INTO app.orders VALUES (1, 40, 'open');
CREATE ROLE support LOGIN;
GRANT USAGE ON SCHEMA app TO support;
GRANT SELECT, UPDATE (status) ON app.orders TO support;

SET ROLE support;
UPDATE app.orders SET status = 'closed' WHERE id = 1 RETURNING *;
UPDATE app.orders SET total = 0 WHERE id = 1;
```

```text
 id | total | status
----+-------+--------
  1 |    40 | closed

ERROR:  permission denied for table orders
```

Rights on single columns exist for `SELECT`, `INSERT`, `UPDATE` and `REFERENCES`. For more complex rules, use a view or a function with `SECURITY DEFINER`.

### Key points

- pg_hba.conf decides who may connect, and the first matching line wins.
- Give rights to group roles, and make login roles members of them.
- The application must not own its tables and must never be a superuser.
- Default privileges cover future tables, for objects created by the role that set them.

### Questions

Question: A new table was added in a migration, and the application gets "permission denied". The old tables work. Why?
Answer: GRANT ... ON ALL TABLES covers only the tables that existed at that time. Set ALTER DEFAULT PRIVILEGES for the role that creates the tables, so that new ones get the rights by themselves, and grant the right on this table now.

Question: Why should the application not connect as the owner of the tables?
Answer: The owner can drop and alter the tables, give away rights, and is not bound by row level security unless it is forced. An injection or a bug could then destroy the schema. A separate role with only the data rights it needs limits the damage.

Question: What is the difference between a user and a role in PostgreSQL?
Answer: There are only roles. CREATE USER is the same as CREATE ROLE with the LOGIN attribute. A role without LOGIN is used as a group, and other roles can be members of it and use its rights.

Question: What does sslmode=verify-full add over sslmode=require?
Answer: Both encrypt the connection. verify-full also checks that the certificate of the server is signed by a trusted authority and that its name fits the host. Without that check, an attacker in the middle could pretend to be the server.

## Row level security
A software service stores the data of 500 companies in the same tables. Every query must have `WHERE company_id = ...`. One developer forgets it once, and customer A sees the invoices of customer B. **Row level security**, or RLS, moves this filter into the database, where nobody can forget it.

### Policies

You switch it on for a table, and then define **policies** that say which rows a role may see and write.

```sql
CREATE ROLE tenant_app;
CREATE TABLE invoices (
  id         int PRIMARY KEY,
  company_id int NOT NULL,
  total      int NOT NULL
);
INSERT INTO invoices VALUES (1, 10, 100), (2, 10, 50), (3, 20, 900);
GRANT SELECT, INSERT, UPDATE, DELETE ON invoices TO tenant_app;

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY company_rows ON invoices
  USING (company_id = current_setting('app.company_id', true)::int)
  WITH CHECK (company_id = current_setting('app.company_id', true)::int);

SET ROLE tenant_app;
SET app.company_id = '10';
SELECT * FROM invoices ORDER BY id;
UPDATE invoices SET total = 0 WHERE id = 3 RETURNING id;
INSERT INTO invoices VALUES (4, 20, 5);
```

The result is:

```text
 id | company_id | total
----+------------+-------
  1 |         10 |   100
  2 |         10 |    50

 id
----

ERROR:  new row violates row-level security policy for table "invoices"
```

- `USING` decides which existing rows are visible, for reading, updating and deleting. Other rows are not refused. They seem not to exist, so the update of invoice 3 changed nothing.
- `WITH CHECK` decides which new versions may be written. The insert for company 20 failed with an error. If you leave out `WITH CHECK`, the condition of `USING` is used for it as well.
- With RLS switched on and no policy at all, a normal role sees nothing.

A policy can be limited to one command, `FOR SELECT`, and to roles, `TO reporting`. Several policies for the same command are joined with OR. A policy marked `AS RESTRICTIVE` is joined with AND, which is right for an additional rule that must always hold.

### Telling the database who is asking

All requests share one database role, so the application passes the company in a setting. Do it per transaction:

```sql
BEGIN;
SELECT set_config('app.company_id', '10', true);
SELECT count(*) FROM invoices;
COMMIT;
```

`set_config` with `true`, or `SET LOCAL`, ends with the transaction. This is very important with a connection pool. A plain `SET` would stay on the connection, and the next request, from another company, would inherit it.

`current_setting(name, true)` returns NULL if it was never set, so no row is visible. This is the safe direction to fail in. After a `SET LOCAL` has ended, though, the setting can be an **empty text**, and casting that to `int` gives an error. `nullif(current_setting('app.company_id', true), '')::int` handles both.

### Who is not bound by it

- **Superusers** and roles with `BYPASSRLS`.
- The **owner of the table**, unless you add `ALTER TABLE invoices FORCE ROW LEVEL SECURITY`.
- Views run with the rights of their owner by default, so a view can open a hole. Since version 15, create it `WITH (security_invoker = true)`.
- `SECURITY DEFINER` functions run as their owner.

This is the most frequent mistake: the application connects as the owner, all tests pass, and RLS does nothing. Test with the real role. Write a test for each table that sets company A and expects zero rows of company B.

### Speed

The condition of the policy is added to every query. So `company_id` must be the first column of your most important indexes: `(company_id, created_at)`. Keep policies simple. A policy with a subquery on a table of members runs that query again and again. If you need a function in a policy, mark it as `STABLE`, and wrap it as `(SELECT my_function())`, so that it is worked out once per query and not for each row.

### Is it the right tool?

RLS is a strong second line of defense. The application should still filter by company, which also helps the planner. Other designs are one schema or one database per customer. They separate more strictly, but migrations must run hundreds of times. Up to a few very large customers, shared tables with RLS are the common choice.

### Exercise

`notes(id, owner, body, shared)` belongs to users. Everybody may read their own notes and those with `shared = true`. They may write only their own. The user name is in the setting `app.login`. Write the policies and test as 'asha'.

### Solution

```sql
CREATE ROLE note_app;
CREATE TABLE notes (id int PRIMARY KEY, owner text, body text, shared boolean);
INSERT INTO notes VALUES
  (1, 'asha', 'mine', false), (2, 'ben', 'private', false),
  (3, 'ben', 'for all', true);
GRANT SELECT, UPDATE ON notes TO note_app;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY read_notes ON notes FOR SELECT
  USING (owner = current_setting('app.login', true) OR shared);
CREATE POLICY write_notes ON notes FOR UPDATE
  USING (owner = current_setting('app.login', true));

SET ROLE note_app;
SET app.login = 'asha';
SELECT id, body FROM notes ORDER BY id;
UPDATE notes SET body = 'changed' RETURNING id, body;
```

```text
 id |  body
----+---------
  1 | mine
  3 | for all

 id |  body
----+---------
  1 | changed
```

The update has no `WHERE`, and still only the own note was changed. Note 3 can be read but not written. The name of such a setting needs a prefix with a dot. `app.user` would be a syntax error, because `user` is a reserved word.

### Key points

- RLS adds a condition to every query on a table, so a forgotten filter does not leak data.
- USING controls which rows are visible, and WITH CHECK controls which rows may be written.
- Set the tenant with SET LOCAL or set_config(..., true) inside each transaction.
- Superusers, BYPASSRLS roles and table owners are not bound unless you force it.

### Questions

Question: You enabled row level security, but the application still sees all rows. What is the reason?
Answer: Most likely it connects as the owner of the table or as a superuser, and policies do not apply to them. Use a separate role without BYPASSRLS, or add FORCE ROW LEVEL SECURITY for the owner. Then test with exactly that role.

Question: What is the difference between USING and WITH CHECK in a policy?
Answer: USING filters existing rows, which decides what can be read, updated or deleted. WITH CHECK tests the new version of a row on insert and update and raises an error if it fails. Without WITH CHECK, the USING condition is applied to new rows too.

Question: Why must the tenant id be set with SET LOCAL when you use a connection pool?
Answer: A pooled connection is reused for requests of other users. A plain SET stays on the connection, so the next request could run with the wrong tenant. SET LOCAL ends with the transaction, so nothing is left behind.

Question: Does row level security slow down queries?
Answer: The policy condition is added to each query, so it costs about as much as writing the filter yourself. With the tenant column first in the indexes, it is cheap. Policies with subqueries or volatile functions can be slow, because they may be evaluated for each row.

## Connections and pooling
The site gets popular, and you add more application servers. Suddenly the database reports `sorry, too many clients already`. You raise the limit to 2000, and now everything is slow. The problem is not the limit. It is the number of connections.

### What a connection costs

Each connection is a process with its own memory and caches, several megabytes in most cases. Opening one takes a new process, encryption and a login, which is a few milliseconds and more. That is longer than most queries. Many active processes also compete for the processors and for shared structures.

A server with 16 cores can really work on perhaps 30 to 60 queries at once. If 500 arrive together, it is faster to let them wait in line than to run them all at the same time. This sounds wrong but can be measured easily: with too many connections, the total number of finished queries per second goes **down**.

A common starting point for the number of active connections is two to four times the number of cores. Then measure.

### A pool

A **connection pool** keeps a few connections open and lends them to whoever needs one. There are two places for it.

- **In the application.** Every serious framework has one. It saves the cost of connecting. But each process has its own pool. With 20 servers, 4 processes each and a pool of 10, you have 800 connections.
- **Between the application and the database**, as a separate program such as PgBouncer. A thousand clients connect to it, and it uses fifty connections to the server.

### Modes of PgBouncer

| Mode | A server connection belongs to a client | Limits |
|---|---|---|
| session | until the client disconnects | few gains, but everything works |
| transaction | during one transaction | nothing that lives longer than a transaction |
| statement | during one statement | no transactions with several statements |

**Transaction mode** is the usual choice, and it has rules, because your next transaction may run on another connection.

- `SET` without `LOCAL` stays on a connection that somebody else gets next. Use `SET LOCAL`.
- Session advisory locks and `LISTEN` do not work.
- Temporary tables must be created and used within one transaction, with `ON COMMIT DROP`.
- Prepared statements at the protocol level work since PgBouncer 1.21, if they are configured. Before that, they had to be turned off in the driver.

A small configuration:

```ini
[databases]
shop = host=10.0.0.5 port=5432 dbname=shop

[pgbouncer]
listen_port = 6432
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 2000
default_pool_size = 40
```

Run migrations and backups over a direct connection, not through the pool.

### Timeouts protect the pool

One stuck request must not hold a connection forever.

| Setting | Ends |
|---|---|
| `statement_timeout` | a statement that runs too long |
| `idle_in_transaction_session_timeout` | a session that opened a transaction and does nothing |
| `lock_timeout` | waiting for a lock |
| `transaction_timeout` (version 17) | a transaction that lasts too long in total |

Set them for the role of the application, and not for the whole server, so that backups and maintenance are not cut off:

```sql
CREATE ROLE web_app LOGIN CONNECTION LIMIT 100;
ALTER ROLE web_app SET statement_timeout = '15s';
ALTER ROLE web_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE web_app SET lock_timeout = '5s';
```

### Seeing what your connections do

```sql
SELECT usename, application_name, state, count(*)
FROM pg_stat_activity
WHERE backend_type = 'client backend'
GROUP BY 1, 2, 3
ORDER BY 4 DESC;
```

- Many `idle` connections: the pools are larger than needed.
- `idle in transaction`: the program opened a transaction and does something else, such as calling a service. This is the worst state, because it holds locks and an old snapshot.
- Many `active` ones, more than you have cores: queries are too slow or too many run at once.

Set `application_name` in the connection string of each service. Then you see who is who.

### Exercise

You have 12 application servers, each with 8 processes and a pool of up to 10 connections. `max_connections` is 300, and at peak time you get "too many clients". The database has 16 cores. What do you change?

### Solution

The application can open 12 * 8 * 10 = 960 connections, which is far above 300. Raising the limit to 1000 would remove the message and make the database slower. Do this:

1. Reduce the pool to 2 or 3 per process. A process that handles one request at a time needs one connection.
2. Put PgBouncer in transaction mode in between, with a pool of 40 to 60 server connections.
3. Check the code for `SET` without `LOCAL`, session advisory locks and temporary tables.
4. Set timeouts, and look for `idle in transaction`, because one such session blocks a server connection for everybody.

### Key points

- Each connection is a process, and too many active ones make the whole server slower.
- A pool in the application saves connects. A pooler such as PgBouncer limits the total.
- In transaction mode, nothing may outlive a transaction, so use SET LOCAL.
- Timeouts per role stop stuck requests, and "idle in transaction" is the state to hunt.

### Questions

Question: The database reports "too many clients already". Why is raising max_connections usually the wrong answer?
Answer: Each connection is a process with memory, and more active processes than the machine can serve compete for processors and locks, so the throughput falls. Find out why so many are open, shrink the application pools, and put a pooler such as PgBouncer in front that shares few connections.

Question: What are the restrictions of PgBouncer in transaction mode?
Answer: The server connection changes between transactions, so session state is not reliable: plain SET, session advisory locks, LISTEN and temporary tables that live longer than a transaction. Use SET LOCAL and transaction-level locks. Prepared statements need a recent version with that support configured.

Question: What does the state "idle in transaction" mean, and why is it harmful?
Answer: The session has started a transaction and is waiting for the client. It keeps its locks, so others wait, and its snapshot can stop vacuum from removing dead rows. Typical causes are calls to other services within a transaction and errors without a rollback. Limit it with idle_in_transaction_session_timeout.

Question: How large should a connection pool be?
Answer: Small. Start with about two to four times the number of processor cores for all active connections together, and measure throughput and waiting time under a realistic load. A pool that is too large only moves the waiting from the pool into the database, where it is more expensive.
