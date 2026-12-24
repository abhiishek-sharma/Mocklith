---
title: First steps with MySQL
level: basic
---

## What MySQL is and how a server is organized
A shop has ten programs that need the same data: the website, the phone app, the stock system, the monthly report. If each one wrote its own files, two programs could overwrite each other, and a crash in the middle of a write could leave half an order. MySQL solves this. It is one server program that owns the files. All other programs send it requests in SQL over a connection, and it makes sure that the answers are right even when many requests come at once.

This course assumes that you know the basics of SQL, such as `SELECT`, `JOIN` and `GROUP BY`. It teaches what is special about MySQL: its types, its indexes, its locks, and how to run it.

### Client and server

The server is a program named `mysqld`. A **client** is anything that connects to it: the command line tool `mysql`, a graphical tool, or your application through a library called a **driver** or connector. Client and server may be on one machine or on two. The usual network port is 3306. On one Linux machine, they can also talk through a socket file, which is faster and never leaves the computer.

For each connection, the server uses one **thread**. A thread is lighter than a process, so MySQL handles a few hundred connections well, but each one still costs memory.

### Two layers

This is the most useful fact about the inside of MySQL. The server has two layers.

1. The **SQL layer** takes the text of a query, checks its grammar and your permissions, and lets the **optimizer** choose a plan: which index to use, and which table to read first.
2. A **storage engine** keeps the rows. It reads and writes them on disk, and it knows about locks and transactions.

The two layers talk through a small interface, with calls like "give me the next row from this index". So different tables can use different engines.

```text
application --> connection thread
                  |
                  v
        SQL layer: parser, optimizer, executor
                  |
                  v
        storage engine: InnoDB, MEMORY, MyISAM ...
                  |
                  v
                files
```

### InnoDB is the engine you want

| Engine | What it is |
|---|---|
| InnoDB | the default: transactions, row locks, foreign keys, recovery after a crash |
| MyISAM | an old engine: locks whole tables, has no transactions, can break in a crash |
| MEMORY | rows in memory only, gone after a restart |
| CSV, ARCHIVE | special uses, such as exchanging or storing old rows |

Use InnoDB unless you have a very special reason. You name it at the end of a `CREATE TABLE`, or leave it out because it is the default. In an old database, check it, since `ROLLBACK` does nothing for a MyISAM table. The change just stays.

```sql
SELECT table_name, engine, table_rows
FROM information_schema.tables
WHERE table_schema = 'shop';
```

`information_schema` is a set of views that describe your tables. Note that `table_rows` is only an estimate for InnoDB.

### Databases and schemas

In MySQL, a **database** and a **schema** are the same thing: a named group of tables. `CREATE DATABASE` and `CREATE SCHEMA` do the same. One server can hold many of them, and one query can join tables from two databases on the same server, as in `shop.orders` and `crm.people`. Some databases came with the server: `mysql` holds the accounts, `information_schema` describes tables, `performance_schema` and `sys` show what the server is doing.

### Versions and relatives

MySQL has two kinds of releases. **LTS** releases, such as 8.4, get fixes for years and do not change their behavior. **Innovation** releases bring new features more often and are supported only until the next one. For production, choose the LTS line. This course describes 8.4, and most of it also holds for 8.0.

MariaDB began as a copy of MySQL and then went its own way. The basics are the same, but many newer features differ, such as JSON, some system tables and replication settings. Treat it as another product and read its own manual. Cloud providers also offer servers that speak the language of MySQL, with their own storage below.

> If a query or a setting from the web does not work, first compare versions with `SELECT VERSION();`. Much old advice was written for 5.7 or earlier. The query cache, for example, was removed in 8.0.

### When something else fits better

MySQL is strong for applications with many short reads and writes. For reports that scan billions of rows, a database that stores data by column is much faster. For a program on a single device with one user, SQLite needs no server at all. For full search over large texts, a search engine gives better ranking.

### Key points

- One server process, `mysqld`, owns the data, and each connection gets a thread.
- The SQL layer plans the query, and a storage engine keeps the rows.
- InnoDB is the default engine and the right one for almost every table.
- A database and a schema are the same thing in MySQL.
- Choose the LTS release line for production.

### Questions

Question: What is a storage engine, and why does MySQL have several?
Answer: It is the part that stores rows, reads them, and handles locks and transactions. The SQL layer above it is the same for all tables and talks to it through a small interface. So one server can use different engines for different needs, although InnoDB is the right choice for almost all tables.

Question: What does InnoDB offer that MyISAM does not?
Answer: Transactions with commit and rollback, row locks, foreign keys, and automatic recovery after a crash. MyISAM locks the whole table for a write and can be damaged when the server stops suddenly.

Question: You run ROLLBACK, and the changes to one table are still there. What do you check first?
Answer: The storage engine of that table, in information_schema.tables or with SHOW CREATE TABLE. If it is MyISAM or another engine without transactions, rollback has no effect. The fix is to convert it with ALTER TABLE and ENGINE=InnoDB.

Question: What happens between sending a SELECT and getting the rows?
Answer: The connection's thread parses the text and checks permissions. The optimizer picks a plan from the available indexes and statistics. The executor then asks the storage engine for rows step by step, filters and joins them, and sends the result to the client.

## Installing MySQL and working with the mysql client
You learn a database by typing into it. This lesson gets a server running, shows the commands you will use every day in the `mysql` client, and makes a database with enough rows to test indexes later.

### Getting a server

The quickest way that leaves your computer clean is a container.

```bash
docker run --name shopdb -d -p 3306:3306 \
  -e MYSQL_ROOT_PASSWORD=dev-only-secret \
  -e MYSQL_DATABASE=shop \
  -v shopdata:/var/lib/mysql \
  mysql:8.4
docker exec -it shopdb mysql -uroot -p shop
```

`-v shopdata:/var/lib/mysql` keeps the data files in a named volume, so they survive when the container is removed. `-p` for `mysql` without a value makes it ask for the password. Do not write the password in the command, because other users can see it in the list of processes and in your history.

On Linux you can also install the package `mysql-server` and start the service `mysql` (or `mysqld`). Then run `mysql_secure_installation` once. It removes the test database and anonymous accounts and asks for a password rule. On Debian and Ubuntu, `sudo mysql` opens a session as root, because the server trusts the system user on the local socket.

### Commands in the client

End each SQL statement with `;`. End it with `\G` to print one column per line, which is easier to read when rows are wide.

| Command | Does |
|---|---|
| `SHOW DATABASES;` | lists the databases you may see |
| `USE shop;` | makes `shop` the current database |
| `SHOW TABLES;` | lists its tables |
| `DESCRIBE orders;` | shows the columns |
| `SHOW CREATE TABLE orders\G` | shows the full definition with indexes |
| `SHOW WARNINGS;` | shows what the last statement complained about |
| `SOURCE setup.sql` | runs a file |
| `status` | shows version, user, character set |
| `\c` | throws away the statement you are typing |
| `exit` | leaves |

`SHOW WARNINGS` is worth a habit. MySQL often finishes a statement and only counts a warning, for example when an index already exists.

To run one command from a script, use `mysql shop -e "SELECT COUNT(*) FROM orders"`. To avoid typing the password in scripts, store it in an option file that only you can read, `~/.my.cnf`, with a `[client]` part, or use `mysql_config_editor`, which stores it in a scrambled form.

### An account for your application

Never let an application connect as `root`. Make a user with only the rights it needs.

```sql
CREATE USER 'shop_app'@'%' IDENTIFIED BY 'change-this-in-real-life';
GRANT SELECT, INSERT, UPDATE, DELETE ON shop.* TO 'shop_app'@'%';
```

An account in MySQL has two parts: a name and the host it may connect from. `%` means any host. A later lesson covers this in full.

### Tables for this course

```sql
USE shop;
CREATE TABLE customers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  country CHAR(2) NOT NULL
);
CREATE TABLE orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  status VARCHAR(10) NOT NULL,
  total DECIMAL(10, 2) NOT NULL,
  created_at DATETIME NOT NULL
);
```

`AUTO_INCREMENT` gives each new row the next number.

### Making many rows

A plan for ten rows tells you nothing. Create realistic amounts with a recursive query that counts.

```sql
SET SESSION cte_max_recursion_depth = 200000;

INSERT INTO customers (name, country)
WITH RECURSIVE seq (n) AS (
  SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 5000
)
SELECT CONCAT('Customer ', n), IF(n % 7 = 0, 'IN', 'DE') FROM seq;

INSERT INTO orders (customer_id, status, total, created_at)
WITH RECURSIVE seq (n) AS (
  SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 200000
)
SELECT 1 + (n * 7919) % 5000,
       IF(n % 50 = 0, 'open', 'paid'),
       5 + (n * 37) % 20000 / 100,
       '2026-01-01' + INTERVAL n MINUTE
FROM seq;

ANALYZE TABLE customers, orders;
```

MySQL stops a recursive query after 1000 rounds by default, as protection against an endless loop. So the first line raises that limit for this session. `ANALYZE TABLE` refreshes the statistics that the optimizer uses.

### Loading a file

For a file of rows, `LOAD DATA` is many times faster than single inserts.

```sql
LOAD DATA LOCAL INFILE 'customers.csv'
INTO TABLE customers
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(name, country);
```

With `LOCAL`, the client reads the file and sends it. Both sides must allow this: the server with `local_infile=ON`, the client with `--local-infile=1`. It is off by default because a dishonest server could ask a client for other files. Without `LOCAL`, the server reads a file from its own disk, and only from the folder named in `secure_file_priv`.

> With `LOCAL`, bad values become warnings and not errors. Run `SHOW WARNINGS` and compare the row count with the file after each load.

### Exercise

Write a query that shows, for each status, the number of orders and the first and last `created_at`, and run it so that each column is on its own line. Which status has 4,000 rows?

### Solution

```sql
SELECT status, COUNT(*) AS n, MIN(created_at), MAX(created_at)
FROM orders
GROUP BY status\G
```

`open` has 4,000 rows, because every fiftieth of the 200,000 rows got it. `\G` replaces the semicolon.

### Key points

- End a statement with `;` for a table and with `\G` for one column per line.
- `SHOW CREATE TABLE` shows the true definition, and `SHOW WARNINGS` shows silent problems.
- Give each application its own user with few rights, never `root`.
- `LOAD DATA` is the fast way to load a file, and its `LOCAL` form must be allowed on both sides.

### Questions

Question: Why should a password not be part of the mysql command line?
Answer: It ends up in the shell history, and other users of the machine may see it in the process list. Let the client ask for it, or keep it in an option file that only your user can read.

Question: What is the fastest simple way to load a CSV file with a million rows?
Answer: LOAD DATA INFILE, or its LOCAL form when the file is on the client. It parses the file in one statement and avoids a network round trip per row. If that is not allowed, use INSERT statements with many rows each, inside transactions of moderate size.

Question: What does an account name such as 'app'@'10.0.0.%' mean?
Answer: MySQL identifies an account by name and by the host that the client connects from. This one is the user app when it connects from an address that starts with 10.0.0. The same name from another host would be another account, possibly with other rights.

Question: A LOAD DATA LOCAL statement finished, but some numbers are 0. What happened?
Answer: With LOCAL, values that do not fit are changed and reported as warnings, and the statement goes on. Check SHOW WARNINGS after each load, or load into a staging table with text columns and validate there.
