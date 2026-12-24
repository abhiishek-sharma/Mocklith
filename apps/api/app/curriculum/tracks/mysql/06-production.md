---
title: Running MySQL in production
level: advanced
---

## Accounts, privileges and encryption
A stolen password of one small tool should not give away the whole company's data. Security in MySQL begins with accounts that can do only what they must, and with a server that strangers cannot reach.

### Who may connect

An account is a pair of a user name and a host: `'report'@'10.0.%'`. When a client connects, MySQL looks for the entry that matches its address best, with exact hosts before patterns. `localhost` means the socket on the same machine, while `127.0.0.1` is a network connection, so they can match different accounts. `SELECT USER(), CURRENT_USER();` shows who you said you are and which account MySQL has chosen. Look there first when rights seem to be missing.

The default way to check passwords is `caching_sha2_password`. It stores a salted hash and needs an encrypted connection, or an RSA key exchange, for the first login. The older `mysql_native_password` is weak, is switched off in 8.4 and is gone in 9.0. If an old driver fails with "Authentication plugin cannot be loaded", update the driver and do not weaken the server.

### Giving rights

```sql
CREATE ROLE 'shop_read', 'shop_write';
GRANT SELECT ON shop.* TO 'shop_read';
GRANT INSERT, UPDATE, DELETE ON shop.* TO 'shop_write';

CREATE USER 'web'@'10.0.%' IDENTIFIED BY 'long-random-value'
  REQUIRE SSL
  WITH MAX_USER_CONNECTIONS 200;
GRANT 'shop_read', 'shop_write' TO 'web'@'10.0.%';
SET DEFAULT ROLE ALL TO 'web'@'10.0.%';

SHOW GRANTS FOR 'web'@'10.0.%' USING 'shop_read', 'shop_write';
```

A **role** is a named set of rights. A role that was granted is not active by itself. Without `SET DEFAULT ROLE`, the user logs in and gets "access denied" for everything. That is a frequent surprise.

Rights exist on several levels.

| Level | Example |
|---|---|
| server | `GRANT PROCESS ON *.*` |
| database | `GRANT SELECT ON shop.*` |
| table | `GRANT SELECT ON shop.orders` |
| column | `GRANT SELECT (id, name) ON shop.customers` |
| routine | `GRANT EXECUTE ON PROCEDURE shop.delete_old_logs` |

`REVOKE` takes rights away. `GRANT` takes effect at once for tables and columns. A change of rights on a whole database becomes active for an open connection at its next `USE`, and server rights only for new connections. You do not need `FLUSH PRIVILEGES` after `GRANT`. That is only necessary when someone edited the system tables by hand, which you should not do.

Useful separations are: one account for the application without any right to change tables, one for migrations, one for backups, one for monitoring, and personal accounts for people. Watch out for `FILE`, `SUPER`, `SYSTEM_USER` and `GRANT OPTION`, which are close to full control.

### Changing a password without downtime

```sql
ALTER USER 'web'@'10.0.%' IDENTIFIED BY 'new-random-value'
  RETAIN CURRENT PASSWORD;
ALTER USER 'web'@'10.0.%' DISCARD OLD PASSWORD;
```

After the first statement, both passwords work. Update all application servers, and then run the second.

### Encryption

**On the way.** The server creates certificates at its first start and offers TLS. A client that insists on it also checks the certificate: `--ssl-mode=VERIFY_IDENTITY --ssl-ca=ca.pem`. The weaker default, `PREFERRED`, encrypts but does not check who answers. To refuse connections without TLS, set `require_secure_transport = ON`.

**On disk.** `ENCRYPTION = 'Y'` on a table encrypts its file with a key from a key store, the keyring. Redo log, undo log and binary log have settings of their own. This protects against stolen disks and files. It does not protect against someone who can log in. For very sensitive fields, encrypt in the application, so that the database never sees the plain value.

### Reduce what can be attacked

- Bind the server to the private network with `bind_address`, and let a firewall allow only the application servers.
- Do not run it as the system user root.
- Set `local_infile = OFF` and leave `secure_file_priv` on a special folder.
- Install security updates soon.
- Log administrative logins. An audit plugin records who read what, if the law asks for it.

And remember that most data is lost through the application. Parameters against SQL injection and an account without `DROP` protect more than any setting.

### Exercise

A reporting tool needs to read `orders` and the name and country of customers, but never their e-mail addresses. It must not run queries longer than 30 seconds. What do you set up?

### Solution

```sql
CREATE USER 'reports'@'10.0.7.%' IDENTIFIED BY 'long-random-value' REQUIRE SSL;
GRANT SELECT ON shop.orders TO 'reports'@'10.0.7.%';
GRANT SELECT (id, name, country) ON shop.customers TO 'reports'@'10.0.7.%';
```

`SELECT *` on `customers` now fails for this account, and that is intended. There is no time limit per account, so set `SET SESSION max_execution_time = 30000` in the connection settings of the tool. If possible, point the tool to a replica.

### Key points

- An account is a user and a host together, and `CURRENT_USER()` shows which one matched.
- A granted role must also be active, normally through a default role.
- The application account needs no rights to create, alter or drop.
- TLS without checking the certificate protects only half.

### Questions

Question: A user has a role with SELECT rights but gets "access denied". What did you forget?
Answer: The role is probably not active. Use SET DEFAULT ROLE ALL TO the user, or set activate_all_roles_on_login. Also check with CURRENT_USER() that the client matched the account you expect.

Question: How do you change the application's password without an outage?
Answer: Use ALTER USER with RETAIN CURRENT PASSWORD, so that the old and the new one both work. Roll out the new password to all servers, check that nobody uses the old one, and then run DISCARD OLD PASSWORD.

Question: Does encryption of the table files protect against SQL injection?
Answer: No. The server decrypts the data for every logged-in session, and an injected query runs as the application's account. Encryption at rest protects against stolen disks or copied files. Against injection you need parameters and few rights.

Question: Which rights should a web application's account have?
Answer: SELECT, INSERT, UPDATE and DELETE on its own database, perhaps EXECUTE on certain procedures, and nothing else. Schema changes run with another account that is used only by the migration tool.

## Backups and point in time recovery
At 14:05 someone runs `DELETE FROM orders` without a `WHERE`. The replica has executed it too, a moment later. Only a backup helps now, together with a way to repeat everything that happened between last night and 14:04. This lesson shows both parts.

### Two kinds of backup

| Kind | How | Good | Bad |
|---|---|---|---|
| logical | a file of SQL or rows | readable, works between versions, single tables | slow to restore, since all indexes are built again |
| physical | a copy of the data files | fast for large servers | same version line, whole server |

### Logical backups

```bash
mysqldump --single-transaction --source-data=2 \
  --routines --events --triggers \
  --databases shop | gzip > shop-2026-03-08.sql.gz

gunzip < shop-2026-03-08.sql.gz | mysql
```

`--single-transaction` is the important option. It reads everything in one `REPEATABLE READ` transaction, so the copy shows one moment, and nobody is blocked. It works only for InnoDB tables, and no schema change should run at the same time. `--source-data=2` writes the position in the binary log into the file as a comment. You need it for the second part. Stored routines and events are only included when you ask.

`mysqldump` uses one thread. For more than some tens of gigabytes, MySQL Shell is much faster, because it dumps and loads with many threads in compressed pieces: `util.dumpInstance('/backup/monday')` and `util.loadDump('/backup/monday')`.

### Physical backups

Never copy the data folder of a running server with `cp`. The files change while you copy, and the copy is broken. There are three safe ways:

- **A hot backup tool**, such as Percona XtraBackup. It copies the files and also the redo log that is written during the copy, and then repairs the copy with that log, just as in a crash recovery.
- **The clone plugin**, which copies a complete running server to another one. It is mainly used to make a new replica.
- **A snapshot of the disk**, if data files and logs are on one volume. The server that starts from it does a crash recovery.

### Point in time recovery

A backup of last night brings you to last night. The **binary log** contains all changes since then. Keep it long enough (`binlog_expire_logs_seconds`, 30 days by default) and copy it to another machine all the time, because it is of no use on a dead disk.

1. Restore the backup on a **separate** server.
2. Find the bad statement in the binary log.
3. Replay everything up to the moment before it.
4. Copy the lost rows back to production.

```bash
mysqlbinlog --base64-output=DECODE-ROWS --verbose \
  --start-datetime="2026-03-08 14:00:00" binlog.000412 | less

mysqlbinlog --start-position=73112 --stop-position=9921044 \
  binlog.000412 | mysql --host=restore-server
```

The first command shows the changes in a readable form, so that you can find the position. The start position of the second is the one written in the dump. If several files are needed, give them all to **one** `mysqlbinlog` command in order. With GTIDs, which the next lesson explains, you can also leave out one single transaction with `--exclude-gtids`.

### Protection against people

- `mysql --safe-updates` refuses an `UPDATE` or `DELETE` that uses neither a key in the `WHERE` nor a `LIMIT`.
- A **delayed replica** runs, for example, one hour behind: `CHANGE REPLICATION SOURCE TO SOURCE_DELAY = 3600`. If you notice the error within the hour, stop it, and the data is still there.
- Start a transaction before a manual change, look at the number of rows, and then commit.

### Plan and test

Two numbers define what you need. The **recovery point objective** (RPO) is how much data you may lose, for example 5 minutes. The **recovery time objective** (RTO) is how long the restore may take. A logical dump of 2 TB may need more than a day to load, and that rules it out for an RTO of one hour, no matter how good it is.

A backup that was never restored is only a hope. Restore it regularly on another machine, by script. Compare row counts, run some queries, and write down how long it took. Keep copies in another place and under another account, so that an attacker who controls the server cannot delete them.

### Exercise

You have a dump from 02:00 with its position, and all binary logs. At 11:20 a wrong migration dropped the table `invoices`. The company must keep the orders that arrived after 11:20. Describe the steps.

### Solution

Do not restore over production, because then the newer orders would be lost. Load the dump on a separate server. Find the position of `DROP TABLE` in the binary log. Replay the logs from the dump's position to just before the drop. Now the restored server has `invoices` as of 11:20. Dump this one table and load it into production. Finally check foreign keys and any rows that the application tried to write to the table after 11:20.

### Key points

- `--single-transaction` gives a consistent dump of InnoDB tables without blocking.
- Never copy the files of a running server directly.
- Backup plus binary log gives any point in time.
- A replica repeats every mistake, so it is not a backup.
- Test the restore, and measure how long it takes.

### Questions

Question: Why is a replica not a backup?
Answer: It applies every change from the source, including a wrong DELETE or DROP, usually within a second. It protects against the failure of a machine, not against mistakes, bugs or attackers. You need copies of older states, and the binary log.

Question: What does --single-transaction do in mysqldump?
Answer: It opens a transaction with REPEATABLE READ and reads all tables in the same snapshot. So the dump is consistent, and writers are not blocked. It does not protect tables of engines without transactions.

Question: How do you restore the state of 14:04 when the last backup is from 02:00?
Answer: Restore the backup on another server and replay the binary logs from the position that the backup recorded, up to the moment before the bad statement. Then use that server or copy the lost data from it.

Question: What are RPO and RTO?
Answer: RPO is the largest amount of data, measured in time, that you may lose. It decides how often you back up or ship the binary log. RTO is the longest time the recovery may take. It decides the method, such as physical backups or a standby server.

## Replication, GTIDs and failover
One server can fail, and one server can only answer so many queries. Replication keeps copies of the data on other servers. It is easy to start and full of traps in daily life, because the copies are usually a little behind.

### How it works

One server, the **source**, takes the writes. Others, the **replicas**, copy them. (Older texts say master and slave.)

1. The source writes each committed transaction to its binary log.
2. On the replica, the **receiver thread** fetches it over the network and stores it in the **relay log**.
3. The **applier threads** read the relay log and make the changes.

With the format `ROW`, the log holds the changed rows, so the replica gets exactly the same values, even for `UUID()` or `NOW()`. Several applier threads can work in parallel on transactions that do not touch the same rows.

### GTIDs

A **GTID**, global transaction identifier, is a unique name for each transaction: the id of the server where it began and a number, such as `3e11...:5127`. Each server knows the set of all transactions that it has executed. So a replica can connect to any other server and ask for "everything that I do not have yet". Without GTIDs, you must work with file names and positions, which differ on each server.

```sql
-- my.cnf on every server: gtid_mode=ON, enforce_gtid_consistency=ON,
-- and a different server_id

CREATE USER 'repl'@'10.0.%' IDENTIFIED BY 'long-random-value' REQUIRE SSL;
GRANT REPLICATION SLAVE ON *.* TO 'repl'@'10.0.%';

CHANGE REPLICATION SOURCE TO
  SOURCE_HOST = '10.0.0.11', SOURCE_USER = 'repl',
  SOURCE_PASSWORD = 'long-random-value',
  SOURCE_SSL = 1, SOURCE_AUTO_POSITION = 1;
START REPLICA;
SHOW REPLICA STATUS\G
```

The user is created on the source, and the last three statements run on the replica, which must begin with a copy of the data. In the status, look at `Replica_IO_Running` and `Replica_SQL_Running`, which should both say `Yes`, at `Seconds_Behind_Source`, and at `Last_Error`. The right still has its old name, `REPLICATION SLAVE`.

Set `super_read_only = ON` on each replica. Otherwise someone writes there by mistake, and the copies differ.

### Lag

A replica is always a little behind. Normally it is milliseconds, but one update of ten million rows takes as long on the replica as on the source, and everything after it waits. Frequent causes are very large transactions, tables without a primary key, a weak machine, and long queries on the replica that hold metadata locks.

The user sees lag like this: they change their address, the page reloads from a replica, and the old address is there. Solutions, from simple to exact:

- Read from the source for a few seconds after a write by the same user.
- Read everything that must be fresh from the source, and only reports and lists from replicas.
- Remember the GTID of the write, and let the replica wait for it: `SELECT WAIT_FOR_EXECUTED_GTID_SET('3e11...:5127', 1);`. It returns 0 when the transaction is there, and 1 when one second was not enough.

### Asynchronous, semisynchronous, group

| Kind | When the client gets OK | Can lose confirmed commits |
|---|---|---|
| asynchronous (default) | after the source has it | yes, those not sent yet |
| semisynchronous | after at least one replica has received it | hardly, if it is set to wait before the commit is visible |
| Group Replication | after a majority of the group has agreed | no, while a majority lives |

Semisynchronous replication waits until the transaction is in the relay log of a replica, not until it is applied. If no replica answers in time, it falls back to asynchronous, 10 seconds by default. Each commit takes at least one network round trip longer.

**Group Replication** connects up to nine servers. They agree on the order of transactions by majority. If the primary dies, the group elects a new one by itself. **InnoDB Cluster** is the complete package: Group Replication, MySQL Shell to manage it, and MySQL Router, which sends the application to the right server. You need at least three servers, because with two there is no majority after a failure.

### Failover

A **switchover** is planned: stop writes, wait until the replica has everything, and change roles. A **failover** is forced. The steps are to be sure that the source is really gone, to choose the replica with the most transactions, to let it apply the rest of its relay log, to turn off `super_read_only`, to point the other replicas to it, and to redirect the application.

The great danger is **split brain**: the old source comes back and still accepts writes, so two servers have different truths. The old source must be fenced off, for example by starting always as read-only. It may hold transactions that nobody else has. Then it cannot simply join again and must be cloned anew.

### Exercise

`Seconds_Behind_Source` rises each night from 01:00 to 01:40 up to 2000 and then falls. The source shows only one unusual thing: `DELETE FROM events WHERE day < ...` removes 30 million rows. Explain and fix it.

### Solution

The delete is one transaction. It reaches the binary log only at its commit, and the replica needs about as long as the source to apply it. All later transactions wait. Delete in batches of a few thousand rows, each with its own commit and a short pause. Even better, partition the table by day, and drop the old partition, which is a very small change.

### Key points

- Replicas fetch the binary log and repeat the changes, usually asynchronously.
- GTIDs make changing the source simple.
- Plan for lag: fresh reads go to the source or wait for a GTID.
- Automatic failover needs a majority, so at least three servers.
- Prevent the old source from taking writes again.

### Questions

Question: How does replication work in MySQL?
Answer: The source writes committed changes to its binary log. A receiver thread on the replica copies them into the relay log, and applier threads execute them. By default the source does not wait for the replica, so the replica can be behind.

Question: A user saves their profile and sees the old data after a reload. What is the reason, and what can you do?
Answer: The write went to the source, and the read came from a replica that had not applied it yet. Read from the source for a short time after a write, or wait on the replica for the GTID of the write.

Question: What does semisynchronous replication guarantee?
Answer: The source confirms a commit only when at least one replica has received and stored the transaction. So a crash of the source normally loses no confirmed commit. It does not mean that the replica has applied it, and after a timeout MySQL falls back to asynchronous.

Question: Why does a cluster with automatic failover need at least three servers?
Answer: The remaining servers must form a majority to decide that a failed one is out. With two servers, neither can know whether the other one is dead or only the network is cut, so both might accept writes. With three, two can agree.

Question: Why does every table need a primary key in row based replication?
Answer: The replica gets the changed rows and must find each of them. Without a primary key or another useful unique key, it may scan the table for the changes, which can make it fall far behind.

## Monitoring and tuning the server
MySQL has several hundred settings. Fewer than ten matter for most servers. The harder part is to see early that something is going wrong. This lesson gives you a short list of settings and a short list of signals.

### Settings that matter

| Setting | Meaning | Starting point |
|---|---|---|
| `innodb_buffer_pool_size` | memory for pages | 60 to 75 percent of the memory on a dedicated server |
| `innodb_redo_log_capacity` | size of the redo log | 2 to 8 GB with many writes |
| `innodb_flush_log_at_trx_commit`, `sync_binlog` | durability | 1 and 1 |
| `innodb_io_capacity` | how fast dirty pages are written in the background | fit to the disk; several thousand for SSDs |
| `max_connections` | limit for connections | the sum of all pools plus some reserve |
| `long_query_time` | limit for the slow log | 0.2 to 1 second |
| `innodb_lock_wait_timeout` | waiting time for row locks | 5 to 10 seconds for web applications |

With `innodb_dedicated_server = ON`, MySQL chooses the memory and log sizes from the size of the machine. Use it only when nothing else runs there.

```sql
SELECT @@GLOBAL.innodb_buffer_pool_size / 1024 / 1024 AS mb;
SET PERSIST max_connections = 400;
SELECT variable_name, variable_value FROM performance_schema.persisted_variables;
```

`SET GLOBAL` lasts until the restart. `SET PERSIST` also writes the value to a file, `mysqld-auto.cnf`, which wins over `my.cnf`. Decide on one place, or people will search for a long time.

Do not copy large values for `sort_buffer_size`, `join_buffer_size` or `read_buffer_size` from a web page. They count per connection, and a session may even use some of them several times.

### Memory per server

The buffer pool is not all. Add a few megabytes for each active connection, temporary tables, the performance schema, and room for the operating system. If the system begins to swap, or kills `mysqld` because memory is out, the buffer pool is too large. `sys.memory_global_by_current_bytes` shows who uses what.

### Signals to watch

```sql
SHOW GLOBAL STATUS WHERE Variable_name IN (
  'Threads_running', 'Threads_connected', 'Questions', 'Slow_queries',
  'Innodb_row_lock_time_avg', 'Innodb_buffer_pool_reads',
  'Innodb_buffer_pool_wait_free', 'Aborted_connects');
```

Most of these are counters since the start, so only the difference per second is interesting. `Threads_running` is a current value and the best single signal: how many queries are working at this moment. Normally it is about the number of cores or less. If it jumps to 200, something is stuck.

| Alarm | Possible reason |
|---|---|
| `Threads_running` far above the number of cores | a lock, or a query with a new bad plan |
| oldest transaction older than some minutes | forgotten commit |
| replica lag, or a stopped applier | large transaction, error |
| disk more than 80 percent full | binary logs, undo log, a large temporary file |
| `Threads_connected` near `max_connections` | leak in a pool |
| `AUTO_INCREMENT` near the limit of the type | `sys.schema_auto_increment_columns` shows it |

The last one has stopped many large systems: an `INT` id reaches 2,147,483,647, and every insert fails. Check it every month.

### When the server is stuck now

1. `SHOW FULL PROCESSLIST`, or better `SELECT * FROM sys.session`. What do most connections wait for?
2. Many `Waiting for table metadata lock`: find the old transaction or the `ALTER` and stop it.
3. Many updates that wait for row locks: ask `sys.innodb_lock_waits` who blocks.
4. Many equal `SELECT` statements that run for long: a plan changed, or a cache in front of MySQL is empty. Stop the worst with `KILL QUERY`, and refresh statistics.
5. Note what you saw before you restart. A restart empties the buffer pool, and the server is slow for a while.

InnoDB saves the list of the pages in the buffer pool at shutdown and loads them again at the start, which makes the slow time shorter.

### A tuning method

Change one setting at a time, and write down why. Measure with your real load, or with a recorded one. In most cases the gain of settings is small after the buffer pool is right. One missing index makes a query a thousand times slower, and no setting makes up for that.

### Exercise

A server has 64 GB of memory, 16 cores and runs only MySQL. It has `innodb_buffer_pool_size = 128M`, `sort_buffer_size = 256M`, `max_connections = 2000`. Users complain about slowness and sudden restarts. What do you change?

### Solution

The buffer pool still has its default, so nearly every read goes to the disk. Set it to about 44 GB. The sort buffer of 256 MB can be used by each of up to 2000 connections, so a peak can use up all memory, and the system kills the process. Put it back to its default. Lower `max_connections` to what the pools need, perhaps 400. Afterwards look at the statement statistics for missing indexes, because the settings will not solve everything.

### Key points

- Set the buffer pool first. Few other settings matter as much.
- Buffers that count per connection should stay small.
- `Threads_running` is the best single signal for trouble.
- Watch the age of transactions, replica lag, disk space and the ids that run out.

### Questions

Question: Which setting do you check first on a new MySQL server?
Answer: innodb_buffer_pool_size, because its default of 128 MB is far too small for a dedicated machine. Then the size of the redo log, the two durability settings, and max_connections compared with the application's pools.

Question: Threads_running jumps from 10 to 300. How do you proceed?
Answer: Look at the process list or sys.session and group the states. If most wait for a metadata lock or a row lock, find the blocker and end it. If they all run the same query, check its plan, which may have changed, and stop the worst ones. Save the evidence before any restart.

Question: Why is a large sort_buffer_size dangerous?
Answer: Each session can use up to that much for a sort, so it multiplies with the number of connections. A value that looks harmless for one query can use up the memory of the server at a busy moment. Raise it only in the session that needs it.

Question: What is the difference between SET GLOBAL and SET PERSIST?
Answer: SET GLOBAL changes the running server until the next restart. SET PERSIST does the same and also stores the value in mysqld-auto.cnf, so it survives the restart and takes priority over my.cnf.

## Changing tables without downtime
A table with 300 million rows needs a new column, and the shop never closes. Ten years ago, this meant a night of work. Today MySQL can do many changes at once, but only if you know which ones, and what still blocks.

### Three algorithms

| Algorithm | What happens | Writes during the change |
|---|---|---|
| INSTANT | only the description of the table changes | possible, done in a moment |
| INPLACE | InnoDB rebuilds or adds an index in the background | usually possible |
| COPY | a new table is filled row by row | blocked |

MySQL takes the best one it can, silently. So tell it what you accept, and get an error in place of a surprise.

```sql
SET SESSION lock_wait_timeout = 5;

ALTER TABLE orders
  ADD COLUMN note VARCHAR(200) NULL,
  ALGORITHM = INSTANT;

ALTER TABLE orders
  ADD INDEX ix_orders_created (created_at),
  ALGORITHM = INPLACE, LOCK = NONE;
```

| Change | Usual algorithm |
|---|---|
| add or drop a column | INSTANT |
| rename a column, change a default | INSTANT |
| add values at the end of an ENUM | INSTANT, if the storage size stays the same |
| create an index | INPLACE, no rebuild of the table |
| make a VARCHAR longer | INPLACE at once, if the length still needs the same number of bytes |
| change the primary key | INPLACE with a rebuild |
| change the type, such as INT to BIGINT | COPY |
| convert the character set | COPY in most cases |

The detail with `VARCHAR` surprises people. Up to 255 bytes, the length takes one byte, above that two. In `utf8mb4`, going from `VARCHAR(50)` to `VARCHAR(63)` is quick, while going from 50 to 100 crosses the limit and copies the table.

A table can take only a limited number of instant column changes before it needs a rebuild. MySQL then reports an error if you insist on `INSTANT`.

### The short lock at both ends

Even an online change needs an exclusive metadata lock for a moment at the start and at the end. If a long transaction holds the table, the `ALTER` waits, and all new queries queue up behind it. So before a change, look for old transactions, set `lock_wait_timeout` to a few seconds, and try again when it fails.

Replicas are the second trap. An index build that takes 40 minutes on the source runs on the replica only after it has finished there. The replica is then up to 40 minutes behind.

### Copy tools

For changes that need `COPY`, or to avoid the lag, use a tool such as `gh-ost` or `pt-online-schema-change`. They make an empty table with the new structure, copy the rows in small pieces, follow the changes that arrive in the meantime (from the binary log or with triggers), and at the end exchange the two names. They slow down when replicas lag, and you can stop them at any time. Foreign keys and triggers make them difficult, so read the limits first.

### Expand and contract

The application and the table never change in the same second. During a release, old and new code run together. So split a change into steps that fit both. To replace `name` by `first_name` and `last_name`:

1. **Expand**: add the new columns, which may be `NULL`.
2. Release code that writes both the old and the new columns.
3. Fill the old rows in small batches.
4. Release code that reads the new columns.
5. Release code that no longer writes the old one.
6. **Contract**: drop the old column.

After each step you can go back. Never rename a column in one step while the code is running.

```sql
UPDATE customers
SET last_name = SUBSTRING_INDEX(name, ' ', -1)
WHERE last_name IS NULL AND id BETWEEN 1 AND 5000;
```

Go through the ids in ranges, and commit after each. Watch the lag of the replicas between the batches.

### Migrations as files

Keep each change as a numbered file in the repository, and let a tool run it once per database. MySQL commits after every DDL statement. So a file with three changes that fails at the second leaves the first in place. Put one change in each file.

### Upgrading the server

MySQL goes from one LTS line to the next, for example from 8.0 to 8.4. MySQL Shell has a check: `util.checkForServerUpgrade()` lists what will break, such as removed settings, new reserved words and old password plugins. Then upgrade a replica first. A newer replica can follow an older source, but not the other way round. Let the application read from it for some days, compare plans and errors, and switch over. Once the new version has opened the data files, there is no way back except restoring a backup, so make one directly before.

### Exercise

`orders.id` is `INT` and has reached 1.9 billion. The table has 1.9 billion rows and is referenced by `order_items.order_id`. Plan the change to `BIGINT`.

### Solution

A direct `ALTER` uses `COPY` and would block writes for many hours, so use a copy tool. Change `order_items.order_id` first, because the child must be able to hold every value of the parent, and change `orders.id` second. The foreign key needs equal types, so it must be dropped before the change and added again at the end, or left out for good. Do one table after the other, watch the lag, and check first that the disk has room for a second copy of each table. Check also that the application reads the ids as 64-bit numbers. `INT UNSIGNED` would double the range but needs the same copy, so go to `BIGINT` directly.

### Key points

- Name the algorithm that you expect, so that MySQL refuses instead of blocking.
- Online changes still need a short exclusive lock, so set a short `lock_wait_timeout`.
- Expand and contract lets old and new code run at the same time.
- Upgrade replicas before the source, and make a backup first.

### Questions

Question: How do you add a column to a very large table without downtime?
Answer: Use ALTER TABLE ... ADD COLUMN with ALGORITHM=INSTANT, which changes only the metadata. Set a short lock_wait_timeout, because even this needs a metadata lock for a moment. If INSTANT is not possible, use an online copy tool.

Question: An ALTER TABLE that should be instant brings the whole site to a stop. What happened?
Answer: A long transaction held a metadata lock on the table, so the ALTER had to wait, and every later query on the table queued behind the ALTER. End the old transaction or cancel the ALTER, and next time use a short lock_wait_timeout and retry.

Question: What is the expand and contract pattern?
Answer: You add the new structure first, let the code write both forms, fill the old data in batches, change the reads, and drop the old structure only when nobody uses it. Each step works with the code before and after it, so there is no downtime, and you can stop or go back.

Question: Why do you upgrade replicas before the source?
Answer: A newer server can read the binary log of an older one, but the reverse is not guaranteed. The upgraded replica also shows errors and changed plans under real reads before you depend on it. After the switchover, the old source is upgraded as a replica.

## Large tables: partitions, archives and shards
A table with a billion rows is not a problem by itself. A lookup by key still reads four or five pages. The problems are old data that must go, indexes that no longer fit into memory, and one day more writes than one server can take. This lesson shows the steps in the order in which you should try them.

### First, remove what you do not need

Most rows in large tables are old and never read. Move them to an archive table or to files, in small batches, with a key range or `LIMIT` per transaction. One index less on a big table also helps more than most other tricks.

### Partitioning

**Partitioning** splits one table into several files by the value of a column. It is still one table for your queries.

```sql
CREATE TABLE events (
  id BIGINT UNSIGNED AUTO_INCREMENT,
  day DATE NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(30) NOT NULL,
  PRIMARY KEY (id, day),
  KEY ix_events_user (user_id, day)
)
PARTITION BY RANGE COLUMNS (day) (
  PARTITION p2026_01 VALUES LESS THAN ('2026-02-01'),
  PARTITION p2026_02 VALUES LESS THAN ('2026-03-01'),
  PARTITION p2026_03 VALUES LESS THAN ('2026-04-01'),
  PARTITION pmax VALUES LESS THAN (MAXVALUE)
);

SELECT COUNT(*) FROM events WHERE day >= '2026-03-01' AND day < '2026-03-08';
ALTER TABLE events DROP PARTITION p2026_01;
```

The `SELECT` reads only the partition of March. This is **partition pruning**, and `EXPLAIN` lists the partitions that are used. `DROP PARTITION` removes a month in a moment, while a `DELETE` of the same rows takes hours. This is the best reason to partition: data with an expiry date.

The rules:

- Every unique key, including the primary key, must contain the partition column. That is why the key above is `(id, day)`. MySQL then no longer guarantees that `id` alone is unique.
- A partitioned InnoDB table cannot have foreign keys, and others cannot refer to it.
- A query without the partition column must look into the index of every partition. With 200 partitions, one lookup becomes 200.
- New partitions must be made in time, before their first row. Automate it with `REORGANIZE PARTITION pmax INTO (...)`, and raise an alarm if `pmax` contains rows.

There are other kinds. `LIST` is for fixed values. `HASH` and `KEY` spread rows evenly, which seldom makes anything faster. Partitioning is not a cure for slow queries. If the query has a good index, a partition gains little.

### More reads: replicas and caches

When the reads are too many, add replicas, with the limits that you know from the lesson about lag. A cache in front of the database takes the most frequent reads. None of this helps with writes, because every replica must execute every write.

### Splitting by function

Before you cut one table into pieces, move whole areas to servers of their own: events here, orders there. Joins and transactions between the areas are no longer possible, so cut where few of them cross.

### Sharding

**Sharding** spreads the rows of the same table over several servers. MySQL itself does not do this for you. Either the application chooses the server, or a layer in between does it, such as Vitess or a proxy.

The most important choice is the **shard key**. For a system with many companies as customers, `company_id` is natural. All data of one company is on one shard, so its queries, joins and transactions stay there.

```python
import zlib


def shard_for(company_id, slots=1024, shards=4):
    slot = zlib.crc32(str(company_id).encode()) % slots
    return slot * shards // slots


counts = [0, 0, 0, 0]
for company_id in range(1, 100_001):
    counts[shard_for(company_id)] += 1
print(max(counts) - min(counts) < 1500, shard_for(42) == shard_for(42))
```

Output:
```text
True True
```

The program does not compute the server directly with `id % 4`. It uses 1024 fixed slots and assigns ranges of slots to servers. When you add a server, you move some slots. With `id % 4` and then `id % 5`, almost all rows would have to move.

What you lose:

| Lost or harder | Usual answer |
|---|---|
| joins across shards | keep related rows on one shard, copy small tables to all |
| transactions across shards | a series of steps with corrections, or two-phase commit |
| `AUTO_INCREMENT` as a unique id | ids that contain the shard or the time |
| queries without the shard key | ask all shards and merge, or keep a lookup table |
| a unique e-mail address in the whole system | a separate table that is sharded by e-mail |
| one customer larger than the others | give it a shard of its own |

Shard only when a single large machine, good indexes, archives and replicas are not enough. It makes every later change harder.

### Exercise

An online game stores 400 million score rows, 5 million new ones per day. Players only see the last 30 days, and the finance team wants monthly sums for years. The daily delete job takes four hours and slows the server down. What do you propose?

### Solution

Partition the scores by day, keep about 35 partitions, and drop the oldest each night. The primary key must include the day. Before dropping, add the day's sums to a small summary table that is kept for years. An index on `(player_id, day)` serves the players, and their queries always contain a date range, so only a few partitions are read. No sharding is needed: 5 million inserts a day are about 60 per second on average.

### Key points

- Archive and clean up before you split anything.
- Partitions are best for dropping old data quickly.
- Each unique key of a partitioned table must contain the partition column.
- Replicas help with reads, and only sharding helps with too many writes.
- The shard key should keep data together that is used together.

### Questions

Question: Does partitioning make queries faster?
Answer: Only when the query filters on the partition column, so that MySQL can skip partitions, and even then a good index often does as well. A query without that column gets slower, because each partition must be searched. The main benefit is removing old data by dropping a partition.

Question: Why must the primary key include the partition column?
Answer: Each partition has its own index, and MySQL has no index over all partitions. It can guarantee that a key is unique only if equal keys always fall into the same partition. That is only true when the partition column is a part of the key.

Question: What makes a good shard key?
Answer: It appears in almost all queries, it spreads data and load evenly, and rows that are used together share the same value. For business software, the customer's company is often right. A date is bad, because all new writes go to one shard.

Question: Why use a fixed number of slots and not id modulo the number of servers?
Answer: When the number of servers changes, modulo gives a new result for almost every id, so nearly all data must move. With slots, only the map from slots to servers changes, and just the moved slots are copied.
