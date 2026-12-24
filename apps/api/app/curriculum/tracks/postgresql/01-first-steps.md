---
title: First steps with PostgreSQL
level: basic
---

## What PostgreSQL is and how a server is organized
You have an application, and its data must be safe, shared by many users and easy to question. **PostgreSQL** is an open source relational database that does this job in projects of every size. It follows the SQL standard closely, has a large set of data types and indexes, and can be extended without changing its code. This course teaches what is special about PostgreSQL. It assumes that you know basic SQL: `SELECT`, `JOIN`, `GROUP BY`, `INSERT` and `UPDATE`.

### Server and clients

PostgreSQL is a **server**. It runs all the time, owns the data files and waits for connections on a port, 5432 by default. Your application, a desktop tool and the command line program `psql` are **clients**. They send SQL over the connection and receive rows.

A main process accepts connections and starts one **backend process** for each. So a hundred open connections mean a hundred processes on the server. Each uses some memory, and this is why large systems share connections through a pool, which a later chapter explains.

Beside the backends there are helpers that work all the time.

| Process | Job |
|---|---|
| Checkpointer | writes changed pages to the data files at regular times |
| Background writer | writes some changed pages early, to spread the work |
| WAL writer | writes the log of changes, called the WAL |
| Autovacuum | cleans up old row versions and refreshes statistics |

### From cluster to row

The words are a little unusual, so learn them now.

- A **cluster** is one running server with one data directory. It has nothing to do with several machines.
- A cluster holds several **databases**. A connection belongs to one database, and a query cannot join tables from two databases.
- A database holds **schemas**, which are named groups of tables. The first one is called `public`.
- A schema holds tables, views, indexes, functions and types.
- **Roles** are the user accounts. They belong to the whole cluster, not to one database.

```text
cluster (one server, port 5432)
  roles: postgres, shop_app, reporting
  database shop
    schema public
      tables customers, orders
    schema audit
      table changes
  database blog
    schema public
```

### Where the data lives

The **data directory** holds everything: the table files, the WAL and the settings. Each table is one or more files made of pages of 8 KB. Never edit or delete files in this directory yourself, not even the ones that look like logs. The directory `pg_wal` is needed for recovery after a crash, and people have destroyed databases by "cleaning it up".

Changed pages stay in a shared memory area first, the **shared buffers**, and reach the files later. A commit is safe all the same, because the change is written to the WAL before the client gets its answer. After a crash, the server reads the WAL and repeats what is missing in the files.

### What a query goes through

1. The **parser** checks the syntax and builds a tree.
2. The **rewriter** replaces views by their queries.
3. The **planner** compares possible ways and picks the cheapest.
4. The **executor** runs that plan and returns rows.

You will come back to the planner in the chapter on query plans. Most performance work consists of understanding what it chose and why.

### Versions

A new major version, such as 17 or 18, appears each year and is supported for about five years. Minor versions, such as 17.4, contain only fixes. Install them soon, because they need only a restart. Moving to a new major version needs a plan, which the chapter on production explains.

```sql
SELECT current_database() AS database,
       current_user AS role,
       current_schema() AS schema;
```

On a fresh server you may see:

```text
 database |   role   | schema
----------+----------+--------
 shop     | shop_app | public
```

### Key points

- PostgreSQL is a server with one process per connection.
- A cluster is one server, which holds databases, which hold schemas, which hold tables.
- A query cannot cross databases, but it can cross schemas.
- Changes go to the WAL before the commit returns, and to the table files later.

### Questions

Question: What does "cluster" mean in PostgreSQL?
Answer: One server instance with its data directory, holding several databases and shared roles. It does not mean a group of machines, as in other systems.

Question: What is the difference between a database and a schema in PostgreSQL?
Answer: A database is a separate container, and a connection belongs to exactly one. A schema is a named group of objects inside a database, and one query can use tables of several schemas. So use schemas to organize one application, and databases to separate applications.

Question: Why do many open connections hurt PostgreSQL?
Answer: Each connection has its own process on the server, which costs memory and work for the operating system, also when it is idle. Hundreds or thousands of connections waste resources, so applications share a smaller number through a connection pool.

Question: Your disk is full, and the largest directory is pg_wal. Can you delete the files?
Answer: No. They are needed for crash recovery, and deleting them can destroy the database. Find out why they are kept, for example a replication slot whose reader is gone or a failing archive command, fix that, and give the server more space in the meantime.

## Installing PostgreSQL and working with psql
You need a server to practice on, and a tool to talk to it. The tool that every PostgreSQL user should know is **psql**. It is on every server, it works over a slow connection, and its short commands show you the structure of a database faster than any window.

### Getting a server

The quickest way is a container. It leaves nothing behind when you remove it.

```bash
docker run --name pg -e POSTGRES_PASSWORD=change-me -p 5432:5432 -d postgres:17
psql "postgresql://postgres:change-me@localhost:5432/postgres"
```

On Debian or Ubuntu, `sudo apt install postgresql` installs a server and starts it as a service. It creates an operating system user `postgres`, and only that user may connect at first:

```bash
sudo -u postgres createuser --pwprompt shop_app
sudo -u postgres createdb --owner shop_app shop
psql "host=localhost dbname=shop user=shop_app"
```

`createuser` and `createdb` are small programs around the SQL commands `CREATE ROLE` and `CREATE DATABASE`.

### Connection settings

A client needs a host, a port, a database, a user and often a password. You can write them as a URL, as key and value pairs, or as variables: `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`. For the password, use a file `~/.pgpass` with the mode 600, and not the command line, where other users of the machine can see it.

| Error message | Usual cause |
|---|---|
| `connection refused` | the server is not running, or it listens on another address or port |
| `password authentication failed` | wrong user or password |
| `no pg_hba.conf entry for host` | the server does not allow this user, database or address |
| `database "x" does not exist` | psql uses the user name as the database if you give none |

The file `pg_hba.conf` on the server decides who may connect, from where and how they prove who they are. The security chapter returns to it.

### Commands of psql

Commands that start with a backslash belong to psql and have no semicolon. SQL needs one, and if the prompt changes from `=#` to `-#`, psql is still waiting for it.

| Command | Shows or does |
|---|---|
| `\l` | databases |
| `\c shop` | connects to another database |
| `\dn` | schemas |
| `\dt` | tables, and `\dt+` adds sizes |
| `\d orders` | columns, indexes, constraints and triggers of a table |
| `\df`, `\dv`, `\du` | functions, views, roles |
| `\x auto` | wide rows are shown as a list |
| `\timing on` | time of each query |
| `\e` | opens the query in your editor |
| `\i file.sql` | runs a file |
| `\watch 5` | repeats the last query every 5 seconds |
| `\?` and `\h UPDATE` | help for psql, and for the SQL syntax |
| `\q` | leaves |

`\d` is the one you will use most. It shows everything about a table on one screen.

```sql
CREATE TABLE tasks (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title text NOT NULL,
  done  boolean NOT NULL DEFAULT false
);
\d tasks
```

The result looks like this:

```text
                          Table "public.tasks"
 Column |  Type   | Collation | Nullable |           Default
--------+---------+-----------+----------+------------------------------
 id     | bigint  |           | not null | generated always as identity
 title  | text    |           | not null |
 done   | boolean |           | not null | false
Indexes:
    "tasks_pkey" PRIMARY KEY, btree (id)
```

### Settings worth having

Put these lines in the file `~/.psqlrc`, and psql reads them at each start.

```text
\set ON_ERROR_ROLLBACK interactive
\pset null '(null)'
\timing on
\x auto
```

The first line helps when you make a typing mistake in a transaction. Normally the whole transaction is then lost. With this setting, only the wrong statement is undone. The second makes NULL visible. Without it, a NULL looks the same as an empty text.

### Scripts

`psql -f setup.sql` runs a file, and `psql -c "SELECT 1"` runs one command. In scripts, always add `-v ON_ERROR_STOP=1`. Without it, psql continues after an error and still ends with success, so a deployment looks fine with half of its changes missing. `--single-transaction` wraps the file in one transaction.

```bash
psql -v ON_ERROR_STOP=1 --single-transaction -f migrations/004_add_status.sql shop
```

### Exercise

You connect to an unknown database with psql. Which commands tell you which schemas and tables exist, how large the tables are, and which columns and indexes the largest table has?

### Solution

`\dn` lists the schemas. `\dt+ *.*` lists the tables of all schemas with their sizes, and `\dt+ sales.*` limits the list to one schema. `\d+ sales.orders` then shows columns, indexes, constraints and more for one table. To see the SQL behind such a command, start psql with `-E`, or run `\set ECHO_HIDDEN on`. This is a good way to learn the system catalogs, which are the tables where PostgreSQL describes itself.

### Key points

- psql commands start with a backslash, and `\d name` describes a table.
- Use `-v ON_ERROR_STOP=1` in every script.
- `pg_hba.conf` decides who may connect and how.
- Keep passwords in `~/.pgpass` or in a secret store, not on the command line.

### Questions

Question: Your deployment script with psql reported success, but a table is missing. What went wrong?
Answer: By default psql continues after an error and ends with exit code 0 when it reads a file. Run it with -v ON_ERROR_STOP=1 so that it stops with an error code, and with --single-transaction so that no half finished change stays behind.

Question: What does the error "no pg_hba.conf entry for host" mean?
Answer: The server was reached, but no line in pg_hba.conf allows this combination of user, database, client address and encryption. An administrator must add a matching line and reload the configuration. Changing the password would not help.

Question: How do you see the structure and indexes of a table in psql?
Answer: With \d and the table name. It lists the columns with types and defaults, the indexes, the check and foreign key constraints, the tables that refer to it, and the triggers. \d+ adds storage details and comments.

## Databases, schemas and the search path
A project grows. The shop has orders, the audit team has logs, and an import tool leaves temporary tables everywhere. Names begin to collide. Schemas bring order, and the search path decides which table you get when you write a short name. If you do not know the rule, you can write to the wrong table without any error.

### Creating databases

```sql
CREATE ROLE shop_owner;
CREATE DATABASE shop OWNER shop_owner;
```

A new database is a copy of a template, `template1`. An extension or table that you add there appears in every database you create later.

Use separate databases for applications that have nothing to do with each other. Use schemas inside one database for parts that you may want to join.

### Creating schemas

```sql
CREATE SCHEMA sales;
CREATE SCHEMA audit;
CREATE TABLE sales.orders (id bigint PRIMARY KEY, total numeric NOT NULL);
CREATE TABLE audit.orders (id bigint, changed_at timestamptz);

INSERT INTO sales.orders VALUES (1, 40), (2, 90);
SELECT count(*) FROM sales.orders;
SELECT count(*) FROM audit.orders;
```

The full name of a table is `schema.table`. Two schemas can hold tables with the same name.

### The search path

When you write only `orders`, PostgreSQL looks through the schemas in the setting `search_path`, in order, and takes the first match. New objects are created in the first schema of the path that exists.

```sql
SHOW search_path;
SET search_path TO audit, sales, public;
SELECT count(*) FROM orders;
```

The result is:

```text
   search_path
-----------------
 "$user", public

 count
-------
     0
```

The default is `"$user", public`: first a schema with the name of your role, if there is one, and then `public`. In the example, the path starts with `audit`, so `orders` means `audit.orders`, which is empty.

`SET` changes the path for the session. For good, set it on a role or a database: `ALTER ROLE shop_app SET search_path = sales, public`. It applies to new connections.

> Do not depend on the path in important code. In migrations and functions, write `sales.orders`. A path that was changed by another line, or by a pooled connection, then does no harm.

### Rights on schemas

To read a table, a role needs `USAGE` on the schema and `SELECT` on the table. Forgetting the first is the usual reason for `permission denied for schema sales`.

Since version 15, ordinary roles cannot create objects in `public` of a new database. Before that everybody could, which was a security problem: an attacker could create a function there with the same name as one that an administrator calls. On an older or upgraded database, run `REVOKE CREATE ON SCHEMA public FROM PUBLIC`.

### Names and capitals

PostgreSQL turns names without quotes into lower case. `SELECT * FROM Orders` looks for `orders`. If a tool created the table as `"Orders"`, you must write the quotes and the capital every time. Always use lower case names with underscores, and you will never need quotes.

### Looking inside: the catalogs

PostgreSQL describes itself in tables. `information_schema` follows the SQL standard and works in other products too. `pg_catalog` has more detail.

```sql
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY 1, 2;

SELECT pg_size_pretty(pg_total_relation_size('sales.orders')) AS size;
```

The result is:

```text
 table_schema | table_name
--------------+------------
 audit        | orders
 sales        | orders

 size
-------
 32 kB
```

`pg_total_relation_size` counts the table, its indexes and its storage for long values. `pg_relation_size` counts only the table.

### Temporary tables

`CREATE TEMP TABLE work (...)` makes a table that only your session sees and that disappears at the end. It lives in a schema of its own that comes first in the path, so a temporary table named `orders` hides the real one. Autovacuum does not work on it, so run `ANALYZE work` after you fill it, or the planner has no good statistics.

### Exercise

The role `report` gets "relation "orders" does not exist" for `SELECT * FROM orders`, although the table `sales.orders` exists. Give two ways to fix it, and name the rights that are needed.

### Solution

The table is not in a schema on the search path. Either write `SELECT * FROM sales.orders`, or run `ALTER ROLE report SET search_path = sales, public` and connect again. The role needs these rights:

```sql
CREATE ROLE report;
GRANT USAGE ON SCHEMA sales TO report;
GRANT SELECT ON sales.orders TO report;
```

If `USAGE` on the schema is missing, the short name still gives "does not exist", because schemas that you may not use are skipped in the path. The full name gives "permission denied for schema sales".

### Key points

- `search_path` decides which schema a short name refers to, and the first match wins.
- Write full names in migrations and functions.
- Reading a table needs USAGE on the schema and SELECT on the table.
- Names without quotes become lower case, so never create names with capitals.

### Questions

Question: What is the search_path, and how can it cause a bug?
Answer: It is the ordered list of schemas that PostgreSQL searches for a name without a schema. If another schema earlier in the list has a table with the same name, your query silently uses that one. Full names, or a fixed path per role and function, prevent this.

Question: When would you use several schemas, and when several databases?
Answer: Schemas fit parts of one system that share data, because one query can join across them, and rights can be given per schema. Separate databases fit independent applications, since a connection cannot see another database and backups can be separate.

Question: A query on "Users" works only with double quotes. Why?
Answer: The table was created with a quoted name that has a capital letter. PostgreSQL turns names without quotes into lower case, so users and "Users" are different. Rename the table to lower case and avoid quoted names.

## Making test data and loading files with COPY
An empty table teaches you nothing about speed. You need a million rows, and you need them now. PostgreSQL can invent them itself. And when the real data arrives as a file, one command loads it many times faster than single inserts.

### generate_series

`generate_series(1, 5)` is a function that returns rows. You can use it in `FROM` like a table. It also works with dates and a step.

```sql
SELECT n, n * n AS square FROM generate_series(1, 4) AS n;

SELECT day::date
FROM generate_series('2026-02-27'::date, '2026-03-02', '1 day') AS day;
```

The result is:

```text
 n | square
---+--------
 1 |      1
 2 |      4
 3 |      9
 4 |     16

    day
------------
 2026-02-27
 2026-02-28
 2026-03-01
 2026-03-02
```

The two colons are PostgreSQL's short form of a cast: `day::date` means `CAST(day AS date)`.

Now build a realistic table. This statement makes 200,000 orders in about a second.

```sql
CREATE TABLE orders (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int NOT NULL,
  status      text NOT NULL,
  total       numeric(10, 2) NOT NULL,
  created_at  timestamptz NOT NULL
);

INSERT INTO orders (customer_id, status, total, created_at)
SELECT (n * 7919) % 5000 + 1,
       CASE WHEN n % 50 = 0 THEN 'open' ELSE 'paid' END,
       (n % 400) + 0.5,
       timestamptz '2026-01-01 00:00+00' + n * interval '1 minute'
FROM generate_series(1, 200000) AS n;

ANALYZE orders;
SELECT count(*), count(DISTINCT customer_id) AS customers FROM orders;
```

The result is:

```text
 count  | customers
--------+-----------
 200000 |      5000
```

`random()` gives a number from 0 up to 1. Use `floor(random() * 5000)` for random customers. Here a fixed formula is used, so that you get the same rows as in the text. `ANALYZE` collects statistics for the planner. Run it after each large load. The table `orders` of this lesson is used again in the chapters on indexes and plans.

### COPY

`COPY` moves rows between a table and a file or a stream. It avoids the work of parsing one SQL statement per row.

```sql
COPY orders (customer_id, status, total, created_at)
FROM '/var/lib/import/orders.csv'
WITH (FORMAT csv, HEADER true);
```

Here the **server** reads the file, so it must be on the server's disk, and your role needs a special right. In most cases the file is on your own machine. Then use the psql command `\copy`, which reads the file on the client and sends it over the connection:

```bash
psql shop -c "\copy orders (customer_id, status, total, created_at) \
  FROM 'orders.csv' WITH (FORMAT csv, HEADER true)"
```

Exporting works in the other direction, also with a query:

```bash
psql shop -c "\copy (SELECT id, total FROM orders WHERE status = 'open') \
  TO 'open.csv' WITH (FORMAT csv, HEADER true)"
```

| Option | Meaning |
|---|---|
| `FORMAT csv` | the usual format for files from spreadsheets |
| `HEADER true` | the first line has the column names |
| `DELIMITER ';'` | another separator |
| `NULL ''` | which text means NULL; in csv it is an empty field without quotes |
| `ENCODING 'LATIN1'` | the file is not in UTF-8 |

### One bad line stops everything

`COPY` is one statement, so an error in line 90,000 cancels the whole load. Version 17 added `ON_ERROR ignore`, which skips rows with values that cannot be converted. The more flexible way, and the one for older versions, is a staging table with only `text` columns. Load the file there, and then clean and move the rows with SQL.

### Loading a lot of data

1. Load into the table before you create the indexes, if it is a new table. Building an index once is cheaper than changing it for each row.
2. Use `COPY`, or at least `INSERT` with many rows per statement, in one transaction.
3. Run `ANALYZE` at the end.
4. For a first load, more `maintenance_work_mem` makes the index builds faster.

An `UNLOGGED` table skips the WAL and loads faster, but it is emptied after a crash and is not copied to replicas. It is good for staging data that you can load again.

### Exercise

Create a table `temps` with one row per hour for the first two days of 2026 and an invented temperature from 0 to 23, equal to the hour. Then show the average per day.

### Solution

```sql
CREATE TABLE temps AS
SELECT ts AS measured_at, extract(hour FROM ts)::int AS celsius
FROM generate_series(
  timestamp '2026-01-01 00:00', timestamp '2026-01-02 23:00', interval '1 hour'
) AS ts;

SELECT measured_at::date AS day, count(*), round(avg(celsius), 2) AS mean
FROM temps
GROUP BY 1
ORDER BY 1;
```

```text
    day     | count | mean
------------+-------+-------
 2026-01-01 |    24 | 11.50
 2026-01-02 |    24 | 11.50
```

`CREATE TABLE AS` makes a table from a query. It copies the data and the types, but no constraints, defaults or indexes.

### Key points

- `generate_series` returns rows and is the quickest way to make test data and lists of days.
- `COPY` loads files fast. `COPY` reads on the server, and `\copy` reads on the client.
- Load doubtful files into a staging table with text columns.
- Create indexes after a first load, and run ANALYZE at the end.

### Questions

Question: What is the difference between COPY and \copy?
Answer: COPY is an SQL command, and the server process opens the file, so it must be on the server and the role needs a special right. \copy is a psql command that reads or writes the file on the client machine and sends the data through the connection.

Question: How do you load fifty million rows into a new table as fast as possible?
Answer: Create the table without indexes and foreign keys, load it with COPY, then create the indexes with enough maintenance_work_mem, add the constraints, and run ANALYZE. Several COPY streams in parallel can help when the disk is fast enough.

Question: An import with COPY fails at line 90,000. What is in the table, and how do you continue?
Answer: Nothing from this load, because COPY is one statement and is undone as a whole. Load the file into a staging table with text columns, find the bad rows with queries, and insert the clean ones. From version 17, ON_ERROR ignore can skip rows with values that do not convert.
