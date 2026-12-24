---
title: Running PostgreSQL in production
level: advanced
---

## WAL, checkpoints and memory settings
PostgreSQL starts with settings for a small machine. On a server with 64 GB of memory, it would use 128 MB for its own cache. A handful of settings make most of the difference. To choose them, you need to know the path of a change from the commit to the disk.

### The path of a write

1. The backend changes the page in the **shared buffers**, and writes a record of the change into the WAL buffers.
2. At `COMMIT`, the WAL is flushed to disk. Only then does the client get its answer.
3. Some time later, a **checkpoint** writes all changed pages to the data files. After it, older WAL is no longer needed for crash recovery.

After a crash, PostgreSQL starts at the last checkpoint and repeats the WAL from there. The more time between checkpoints, the longer the recovery takes, and the less is written in normal work.

The first change of a page after a checkpoint writes the **whole page** into the WAL. This protects against a page that was only half written when the power failed. So frequent checkpoints produce much more WAL. If the log says that checkpoints occur too frequently, raise `max_wal_size`.

### The settings that matter

| Setting | Default | Good start on a dedicated server |
|---|---|---|
| `shared_buffers` | 128 MB | about 25 percent of the memory |
| `effective_cache_size` | 4 GB | 50 to 75 percent of the memory |
| `work_mem` | 4 MB | 16 to 64 MB, higher for single jobs |
| `maintenance_work_mem` | 64 MB | 1 GB or so, for vacuum and index builds |
| `max_wal_size` | 1 GB | 8 GB or more on busy systems |
| `checkpoint_timeout` | 5 min | 15 min |
| `random_page_cost` | 4 | 1.1 on SSDs |
| `max_connections` | 100 | keep it low, and use a pooler |

`shared_buffers` is not set to 80 percent, because PostgreSQL also relies on the file cache of the operating system. `effective_cache_size` reserves nothing. It tells the planner how much is probably cached in total.

### Changing settings

```sql
SHOW shared_buffers;
SELECT name, setting, unit, context
FROM pg_settings
WHERE name IN ('work_mem', 'shared_buffers', 'max_wal_size')
ORDER BY name;
```

The column `context` says what a change needs.

| Context | Takes effect |
|---|---|
| `postmaster` | after a restart, for example `shared_buffers` |
| `sighup` | after a reload: `SELECT pg_reload_conf()` |
| `user`, `superuser` | at once in the session with `SET`, or per role and database |

`ALTER SYSTEM SET max_wal_size = '8GB'` writes the value to the file `postgresql.auto.conf`, which wins over `postgresql.conf`. Choose one way for your team. When a value surprises you, `pg_settings` shows in `sourcefile` where it comes from.

### Durability and speed

`synchronous_commit = off` lets a commit return before the WAL is on disk. A crash can then lose the last fraction of a second of commits, but the database stays consistent. You can set it for one transaction, for example for click counters, and keep it on for payments.

`fsync = off` is something else. It can destroy the whole database after a crash of the machine. Never use it with data that you want to keep.

For many small transactions, the wait at each commit is the limit. The best cure is to group the work: 1000 inserts in one transaction need one flush and not 1000.

### Is the memory enough?

The working set, which is the part of tables and indexes in daily use, should fit in memory. A rough sign:

```sql
SELECT datname,
       round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 1) AS hit_percent
FROM pg_stat_database
WHERE datname = current_database();
```

Values above 99 percent are normal for applications with many small queries. A lower value is not automatically bad for reports. The view does not know whether a read came from the disk or from the file cache of the system, so watch the disk as well.

### Exercise

A dedicated server has 32 GB of memory, SSDs and 8 cores. The log shows "checkpoints are occurring too frequently" during the nightly import, and sorts of reports go to disk. Suggest values, and name the one that needs a restart.

### Solution

- `shared_buffers = 8GB`, which needs a restart.
- `effective_cache_size = 22GB`, `random_page_cost = 1.1`.
- `max_wal_size = 16GB` and `checkpoint_timeout = 15min`, which stops the frequent checkpoints.
- `maintenance_work_mem = 1GB` for the index builds of the import.
- `work_mem = 32MB` in general, and `ALTER ROLE reporting SET work_mem = '256MB'` for the few report sessions.

Change them, measure under the real load, and write down why each value was chosen.

### Key points

- A commit waits for the WAL, and a checkpoint writes the pages later.
- Set shared_buffers to about a quarter of the memory and raise max_wal_size on busy systems.
- pg_settings shows the value, its source and whether a restart is needed.
- synchronous_commit = off risks the last moments. fsync = off risks everything.

### Questions

Question: What is the WAL, and what is it used for?
Answer: The write-ahead log records every change before it reaches the data files. It makes commits durable with one sequential write, lets the server recover after a crash, and is the basis of streaming replication and point in time recovery.

Question: What does a checkpoint do?
Answer: It writes all changed pages from the shared buffers to the data files and marks a position in the WAL from which recovery would start. Frequent checkpoints shorten recovery but cause more writes, because the first change to each page after a checkpoint logs the whole page.

Question: Why not give PostgreSQL 90 percent of the memory as shared_buffers?
Answer: It also uses the file cache of the operating system, and memory is needed for sorts, hashes, connections and maintenance. With a very large value, data is cached twice and checkpoints have more to write. About 25 percent is a proven start, and then you measure.

Question: What is the difference between synchronous_commit = off and fsync = off?
Answer: With synchronous_commit off, a crash can lose the last few transactions, but the database remains consistent. With fsync off, the order of writes to disk is not guaranteed at all, so a crash of the machine can corrupt the database. Only the first is acceptable, for data that may be lost.

## Logical backups with pg_dump
One day somebody deletes the wrong table. Replication does not help, because the replica deletes it too, a moment later. Only a backup does. PostgreSQL has two families: **logical** backups, which are SQL that rebuilds the data, and **physical** backups, which copy the files. This lesson covers the first.

### pg_dump

```bash
pg_dump --format=custom --file=shop.dump \
  "host=db.example.com dbname=shop user=backup"
pg_restore --list shop.dump | head
createdb shop_copy
pg_restore --dbname=shop_copy --jobs=4 --exit-on-error shop.dump
```

`pg_dump` reads one database in a single repeatable read transaction. So the dump is consistent, even if users write in the meantime, and it does not block them. It does hold a snapshot and light locks for its whole time, so it delays vacuum and blocks schema changes.

| Format | Option | Advantage |
|---|---|---|
| plain SQL | `-Fp` | readable, loaded with `psql` |
| custom | `-Fc` | compressed, restore single tables, parallel restore |
| directory | `-Fd` | like custom, and the dump itself can run with `--jobs` |

Use the custom or directory format for backups.

### Restoring a part

```bash
pg_restore --dbname=shop --table=customers --data-only shop.dump
pg_restore --schema-only --file=- shop.dump
```

The second command prints the structure without data. If somebody destroyed one table, restore the dump into a **new** database, check the rows, and copy what you need. Do not experiment in production.

`--clean --if-exists` drops the objects before it creates them. Think twice before you point it at a live database.

### What is not in it

`pg_dump` covers one database. Roles, their passwords and tablespaces belong to the cluster. Save them with `pg_dumpall --globals-only`. A restore that fails with `role "shop_owner" does not exist` is a sign that this was forgotten.

The server settings, `postgresql.conf` and `pg_hba.conf`, are files. Keep them in version control.

### After the restore

- Run `ANALYZE`, or better `vacuumdb --analyze-in-stages`. The dump of older versions contains no statistics, and without them the first queries are slow. From version 18, statistics can be part of the dump.
- Check that extensions exist on the new server.
- Compare the row counts of important tables.

### When logical backups are not enough

A dump of 2 TB takes many hours, and its restore takes longer, because every index is built again. And a nightly dump means that up to 24 hours of data are lost when the server dies at 11 in the evening. Two numbers describe what a business can accept.

- **RPO**, the recovery point objective: how much data may be lost, measured in time.
- **RTO**, the recovery time objective: how long the system may be down.

If the RPO is minutes, you need the method of the next lesson. Logical dumps stay useful for moving to a new major version, for copying one database, and as a second backup that is independent of the file format.

### Rules for every backup

1. Keep three copies, on two kinds of storage, one of them in another place, with other access rights. A backup that the same stolen password can delete is not a backup.
2. Encrypt it, because it contains all your data.
3. Watch it. A job that has failed for three months without anybody noticing is a classic story. Alert when the newest file is too old or much smaller than yesterday's.
4. **Test the restore** regularly, by a script that restores into an empty server and runs a few checks. Write down how long it takes. This is your real RTO.

### Exercise

Write a small shell script for a nightly dump that stops on errors, writes to a temporary name first, and keeps 14 days.

### Solution

```bash
#!/usr/bin/env bash
set -euo pipefail

dir=/var/backups/shop
name="$dir/shop-$(date +%F).dump"

pg_dump --format=custom --file="$name.part" "service=shop_backup"
pg_restore --list "$name.part" > /dev/null
mv "$name.part" "$name"
find "$dir" -name 'shop-*.dump' -mtime +14 -delete
```

`service=shop_backup` takes the connection settings from a file, so no password is in the script. The file gets its final name only when the dump is complete and can be read. Old files are deleted only after success, because `set -e` stops the script at the first error. A copy to another place must follow.

### Key points

- pg_dump makes a consistent copy of one database without blocking writes.
- Use the custom or directory format, and save roles with pg_dumpall --globals-only.
- A nightly dump can lose a day of data, so compare it with the RPO.
- A backup counts only when its restore was tested.

### Questions

Question: Does pg_dump block the application, and is its result consistent?
Answer: It runs in one repeatable read transaction, so it sees one state of the database while others keep reading and writing. It only conflicts with commands that need an exclusive lock, such as ALTER TABLE. The long snapshot delays the work of vacuum.

Question: You have a replica. Do you still need backups?
Answer: Yes. A replica copies every change, including a mistaken DELETE or a bug, within moments. It protects against the loss of a machine, not against human error or an attack. Backups with a history let you go back to a time before the mistake.

Question: What are RPO and RTO?
Answer: RPO is how much data you can afford to lose, expressed as time since the last safe copy. RTO is how long the recovery may take. They decide the method: a nightly dump gives an RPO of a day, while continuous WAL archiving gives an RPO of minutes or less.

Question: Which parts does pg_dump leave out?
Answer: Everything that belongs to the cluster: roles, their passwords, tablespaces and server settings. Use pg_dumpall --globals-only for roles and tablespaces, and keep the configuration files elsewhere.

## Base backups and point in time recovery
At 14:32 a script overwrites all prices. You notice at 15:10. You want the database as it was at 14:31. With a physical backup and the stream of WAL, PostgreSQL can go to any second in the past. This is **point in time recovery**, or PITR.

### The idea

A **base backup** is a copy of all files of the cluster. The WAL contains every change after that. If you start with the copy and replay the WAL, you get every later state, and you can stop at any moment. So you need a base backup from time to time, for example each night, and **all** WAL files since then, without a gap.

### Archiving the WAL

WAL is written in files of 16 MB. The server calls your command for each full file:

```ini
wal_level = replica
archive_mode = on
archive_command = 'test ! -f /mnt/wal/%f && cp %p /mnt/wal/%f'
archive_timeout = 60s
```

`%p` is the path of the file and `%f` its name. The command must return success only when the file is safely stored, and it must never overwrite a file. `archive_timeout` closes a file at least each minute, so that a quiet system does not wait for hours. This limits the possible loss to about one minute.

If the command fails, PostgreSQL keeps the files and tries again. That is right, but the disk fills up. Watch the view `pg_stat_archiver`, where `failed_count` should not grow.

The simple `cp` is good for learning. In production, use a tool made for this job, such as pgBackRest, Barman or WAL-G. They copy in parallel, compress, encrypt, check, send files to object storage, and delete old backups together with the WAL that belongs to them.

### Taking a base backup

```bash
pg_basebackup --pgdata=/backup/base-2026-05-01 --format=tar --gzip \
  --checkpoint=fast --progress --username=replicator --host=db.example.com
```

It runs while the server works. The role needs the attribute `REPLICATION`. Copying the data directory with ordinary tools while the server runs gives a broken copy. The backup contains a list of its files with checksums, and `pg_verifybackup` compares them. Before version 18, it needs the plain format or an unpacked copy.

Since version 17, incremental base backups are possible. They save only the changed blocks, and `pg_combinebackup` joins them to a full one.

### Restoring to a point in time

1. Stop the old server and keep its files. Do not delete anything, since you may need it.
2. Unpack the base backup into an empty data directory, on another machine if possible.
3. Set the target in `postgresql.conf`:

```ini
restore_command = 'cp /mnt/wal/%f %p'
recovery_target_time = '2026-05-01 14:31:00+00'
recovery_target_action = 'pause'
```

4. Create an empty file `recovery.signal` in the data directory, and start the server.
5. The server replays the WAL and pauses at the target. Connect and check the data. Is it the right moment? If it is too early, stop, choose a later target and start again. You cannot go back to an earlier one without unpacking the backup again.
6. When it is right, run `SELECT pg_wal_replay_resume()`. The server ends the recovery and accepts writes.

With the action `promote`, step 6 happens by itself. The pause is safer.

In place of a time, the target can be a transaction number, a WAL position or a name. Before a risky migration, run `SELECT pg_create_restore_point('before_migration_42')`, and you have an exact target.

### Timelines

After the recovery, the server starts a new **timeline**, a new branch of history. Its WAL files have another first number in their names, so they do not overwrite the files of the old branch. By default, recovery follows the newest timeline.

### One table only

PITR restores the whole cluster, not one table. The usual way for a single table is: restore the backup to a separate server at the right time, dump the table there with `pg_dump --table`, and load it into production under another name. Then compare and repair with SQL. Users keep working in the meantime, and no later orders are lost.

### Exercise

Your last base backup is from Sunday 02:00. The WAL archive is complete, except that one file from Monday 09:15 is missing. On Tuesday at 16:00 the server is destroyed. To which moment can you recover, and what should have warned you?

### Solution

You can recover to the end of the last file before the gap, about Monday 09:15. The replay cannot skip a missing file, so everything after it is lost, although the later files exist. The view `pg_stat_archiver`, a check of the archive for gaps (backup tools have a command for it), and regular restore tests should have shown it. A second base backup each night would also have limited the damage: with one from Tuesday 02:00, the gap on Monday would not matter.

### Key points

- PITR needs a base backup and every WAL file since then.
- The archive command must report success only when the file is stored safely.
- Restore on another machine, pause at the target, check, and then resume.
- For one damaged table, restore elsewhere and copy the table over.

### Questions

Question: Explain how point in time recovery works.
Answer: You restore a physical base backup and let the server replay the archived WAL, which holds every change since the backup. With a recovery target you stop the replay at a time, a transaction or a named point just before the mistake. Then the server is promoted and starts a new timeline.

Question: What happens if archive_command fails for a long time?
Answer: PostgreSQL keeps the WAL files that are not archived and tries again, so pg_wal grows and can fill the disk, which stops the server. Until it is fixed, new changes are also not in the archive. Monitor pg_stat_archiver and the free space.

Question: Somebody dropped a table at 10:00, and it is now 12:00. How do you get it back without losing the orders since then?
Answer: Do not recover the production server to 09:59, because that would lose two hours. Restore the base backup and WAL on another machine up to just before 10:00, dump that one table, and load it into production. Then check foreign keys and changes that depended on it.

Question: When do you use physical and when logical backups?
Answer: Physical backups with WAL archiving for large databases and for a small loss of data, since they allow recovery to any moment and restore quickly. Logical dumps for single databases or tables, for moving between major versions or platforms, and as an independent second copy.

## Replication and failover
The server's mainboard dies at noon. With backups alone, you need an hour or more. With a second server that already has all the data, you need a minute. **Replication** keeps such a copy, and it can also take over some of the reading.

### Streaming replication

The **primary** accepts writes. A **standby**, also called a replica, receives the WAL over a connection and replays it all the time. This is **physical replication**: the standby is an exact copy of the whole cluster, with the same major version. It accepts read-only queries, which is called **hot standby**.

```bash
pg_basebackup --pgdata=/var/lib/postgresql/17/main --write-recovery-conf \
  --slot=standby1 --create-slot \
  --host=primary.example.com --username=replicator
```

`--write-recovery-conf` creates the file `standby.signal` and the setting `primary_conninfo`. When you start this server, it connects and follows.

A **replication slot** on the primary remembers how far the standby has read, and keeps the WAL until then. This is safe for the standby and dangerous for the primary. If the standby is gone and its slot stays, the WAL grows until the disk is full. Drop unused slots, and set `max_slot_wal_keep_size` as a limit.

### Asynchronous and synchronous

| Mode | Commit returns when | On failure of the primary |
|---|---|---|
| asynchronous (default) | the WAL is on the primary's disk | the last moments may be lost |
| synchronous | a standby has it too | no committed data is lost |

Synchronous replication adds the travel time of the network to every commit. If the only synchronous standby is down, commits wait. So use at least two: `synchronous_standby_names = 'ANY 1 (s1, s2)'` waits for either one.

### Lag

```sql
SELECT application_name, state, sync_state,
       pg_wal_lsn_diff(sent_lsn, replay_lsn) AS bytes_behind,
       replay_lag
FROM pg_stat_replication;
```

A lag of milliseconds is normal. Users notice it all the same: somebody saves a form, the next page reads from the replica, and the change is not there. Send reads that must see the user's own writes to the primary, at least for some seconds after a write. Reports and search can live with a small delay.

A long query on the standby can conflict with a cleaning that comes from the primary. The standby then waits up to `max_standby_streaming_delay`, 30 seconds by default, and cancels the query: `canceling statement due to conflict with recovery`. You can raise the value on a standby for reports, or turn on `hot_standby_feedback`, which tells the primary to keep the rows, at the price of more bloat there.

### Failover

If the primary dies, one standby must be **promoted**: `pg_ctl promote` or `SELECT pg_promote()`. It then accepts writes on a new timeline. Three questions must be answered.

1. **Is the old primary really dead?** If it was only unreachable and comes back, two servers accept writes. This is called **split brain**, and it leaves two different truths. The old one must be shut off reliably before the promotion, which is called **fencing**.
2. **How do the applications find the new one?** By a virtual address, DNS, a proxy, or a connection string with several hosts: `host=db1,db2 target_session_attrs=read-write`.
3. **How does the old one come back?** Its history has split from the new one. `pg_rewind` brings it back to the common point, and it can then follow as a standby. Otherwise, build it again from a base backup.

Tools such as Patroni do all of this with a small group of servers that vote on who is the leader. Do not write your own scripts for automatic failover. The rare cases are where they break. Managed cloud services include it. In both cases, practice a failover on a quiet day, and measure how long the applications need to reconnect.

### Logical replication

Here the server sends changes of rows, not of files. You choose tables with a **publication** on one side and a **subscription** on the other.

```sql
CREATE TABLE orders (id bigint PRIMARY KEY, total numeric);
CREATE PUBLICATION shop_pub FOR TABLE orders;
```

```text
-- on the other server, where a table with the same name exists
CREATE SUBSCRIPTION shop_sub
  CONNECTION 'host=primary.example.com dbname=shop user=replicator'
  PUBLICATION shop_pub;
```

| Point | Physical | Logical |
|---|---|---|
| Copies | the whole cluster | chosen tables |
| Major versions | the same | may differ |
| Target writable | no | yes |
| Schema changes, sequences | copied | not copied |

It needs `wal_level = logical`, and each table needs a primary key or another way to identify rows for updates and deletes. Uses are an upgrade to a new major version with a short interruption, feeding a data warehouse, and joining the data of several databases.

### Exercise

A shop reads its product pages from a replica and writes orders to the primary. After placing an order, customers sometimes see "no orders yet" in their account. Explain it, and give two fixes.

### Solution

The account page reads from the replica, which has not replayed the new order yet. Fixes:

1. Read the user's own data from the primary for a short time after a write, for example with a mark in the session for 10 seconds.
2. After the write, remember the WAL position with `pg_current_wal_lsn()`. Before reading from the replica, check that `pg_last_wal_replay_lsn()` has reached it, or else use the primary.

Making the replication synchronous with `remote_apply` also works, but it slows down every commit.

### Key points

- A standby replays the WAL of the primary and can serve read-only queries.
- Asynchronous replication can lose the last moments, and synchronous costs time per commit.
- An unused replication slot fills the disk of the primary.
- A failover needs fencing, a way to find the new primary, and practice.

### Questions

Question: What is the difference between physical and logical replication?
Answer: Physical replication ships the WAL and creates an exact read-only copy of the whole cluster with the same major version. Logical replication sends row changes of chosen tables, works between versions, and the target can have other tables and accept writes. It does not copy schema changes.

Question: What is split brain, and how is it avoided?
Answer: Two servers both believe that they are the primary and accept writes, so the data goes in different directions and cannot be merged simply. It is avoided by fencing the old primary before promotion and by letting a group with a majority decide who leads, as tools like Patroni do.

Question: Users do not see their own changes right after saving. The system has a read replica. What do you do?
Answer: It is replication lag. Route reads that must be fresh to the primary for a few seconds after a write, or compare the WAL position of the write with the position the replica has replayed. Also monitor the lag, since a growing value has another cause, such as a long query on the replica.

Question: The disk of the primary fills with WAL files, although archiving works. What is a likely cause?
Answer: A replication slot whose consumer is gone or far behind, because the slot keeps all WAL that was not read. Look at pg_replication_slots, drop the unused slot, and set max_slot_wal_keep_size so that it cannot fill the disk again.

## Monitoring and daily checks
A database rarely fails without a sign. The disk was filling for two weeks. The oldest transaction was open for three days. Somebody only had to look. This lesson lists what to watch, where to find it, and what each signal means.

### Where PostgreSQL keeps its numbers

| View | Tells you |
|---|---|
| `pg_stat_activity` | what each session does right now and what it waits for |
| `pg_stat_database` | commits, rollbacks, cache hits, temporary files, deadlocks |
| `pg_stat_user_tables` | scans, changes, dead rows, last vacuum |
| `pg_stat_user_indexes` | use of each index |
| `pg_stat_statements` | cost of each query (extension) |
| `pg_stat_replication`, `pg_replication_slots` | replicas and their lag |
| `pg_stat_archiver` | WAL archiving |
| `pg_stat_progress_vacuum`, `..._create_index` | progress of long work |
| `pg_locks` | locks held and waited for |

Most counters only grow. A single value says little. Read them every minute and look at the difference. A monitoring tool with an exporter for PostgreSQL does this for you.

### The alerts that matter

1. **Free disk space**, with a forecast: "full in 3 days at this speed". A full disk stops the server.
2. **Age of the oldest transaction**, more than some minutes on a system with short requests.
3. **Connections** near the limit.
4. **Replication lag** and slots that keep a lot of WAL.
5. **Failed archiving** and the age of the last good backup.
6. **Age of `datfrozenxid`** above 500 million.
7. **Errors and response times** as the user sees them. This is the most important one, because everything else is a cause and this is the effect.

An alert should ask for an action. If nobody would do anything at night, it belongs on a dashboard and not on a phone.

### Useful queries

Sessions that hold a transaction open:

```sql
SELECT pid, usename, state, now() - xact_start AS open_for,
       left(query, 60) AS last_query
FROM pg_stat_activity
WHERE xact_start IS NOT NULL AND pid <> pg_backend_pid()
ORDER BY xact_start;
```

For a session that is `idle in transaction`, `query` shows the **last** statement, not one that is running.

The largest tables, with their indexes:

```sql
CREATE TABLE demo AS SELECT n AS id, 'x' AS t FROM generate_series(1, 10000) n;
SELECT relname,
       pg_size_pretty(pg_table_size(oid)) AS data,
       pg_size_pretty(pg_indexes_size(oid)) AS indexes
FROM pg_class
WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
ORDER BY pg_total_relation_size(oid) DESC
LIMIT 10;
```

What sessions are waiting for, sampled over time, shows where the database spends its days:

```sql
SELECT coalesce(wait_event_type, 'running') AS waits_for, count(*)
FROM pg_stat_activity
WHERE state = 'active' AND pid <> pg_backend_pid()
GROUP BY 1
ORDER BY 2 DESC;
```

### The log

Set these, and the log becomes a good helper:

```ini
log_min_duration_statement = 500ms
log_lock_waits = on
log_temp_files = 10MB
log_autovacuum_min_duration = 10s
log_checkpoints = on
log_line_prefix = '%m [%p] %u@%d %a '
```

The prefix holds the time, the process, the user, the database and the application. Note that slow statements are logged with their values, so the log can contain personal data. Protect it like the database.

### When it is on fire

A short order of steps for "the database is slow", so that you do not have to think at three in the morning:

1. Is the machine all right? Disk space, processor, memory, disk waits.
2. `pg_stat_activity`: how many active sessions, and what do they wait for?
3. Locks? Find the session at the start of the chain with `pg_blocking_pids`, look at it, and end it if it is safe.
4. One query many times? What was deployed in the last hour?
5. A changed plan? Compare with `pg_stat_statements` of yesterday, and try `ANALYZE` on the table.
6. Stop the bleeding first: turn off a feature, cancel a report. Look for the deeper cause afterwards, and write down what happened.

### Exercise

At 10:00 the response times go up tenfold. `pg_stat_activity` shows 180 active sessions, and 170 of them have `wait_event_type = 'Lock'`. What do you do next?

### Solution

The queries are not slow, they are waiting. Find the root of the chain: list the sessions with `pg_blocking_pids(pid)`, and look for a process that others wait for and that waits for nobody. Look at its state, user, application and age. Often it is `idle in transaction`, or an `ALTER TABLE` that itself waits for a long report. Cancel it with `pg_cancel_backend(pid)`, or close it with `pg_terminate_backend(pid)`. The queue clears in seconds. Then prevent it, with `lock_timeout` for migrations and `idle_in_transaction_session_timeout` for the application.

### Key points

- pg_stat_activity shows the present, and pg_stat_statements shows the cost over time.
- Counters only grow, so watch differences.
- Alert on disk space, old transactions, replication, archiving, wraparound and user response times.
- In an incident, check waits first and stop the damage before you look for the deep cause.

### Questions

Question: Which things would you monitor on a PostgreSQL server first?
Answer: Response time and errors of the application, free disk space, number of connections, age of the oldest transaction, replication lag and slots, success of archiving and backups, and the age of the transaction IDs. For tuning, add pg_stat_statements and dead rows per table.

Question: How do you find what makes the database slow at this moment?
Answer: Look at pg_stat_activity: the number of active sessions and their wait events. Lock waits point to a blocking session, IO waits to missing cache or large scans, and no wait event means that they use the processor. Then look at the queries that appear most often there.

Question: What is the difference between pg_cancel_backend and pg_terminate_backend?
Answer: pg_cancel_backend stops the current query and keeps the connection. pg_terminate_backend closes the whole session, which also rolls back its open transaction. A session that is idle in transaction has no running query, so only terminating it helps.

## Schema changes without downtime
Your migration adds a column to a table with 200 million rows. On your laptop it took no time. In production, the site is down for six minutes. Most schema changes can be done without anybody noticing, if you know which locks they take and split them into steps.

### Two dangers

1. **The work under the lock.** Some commands rewrite or scan the whole table while they hold an `ACCESS EXCLUSIVE` lock.
2. **The queue in front of the lock.** Even a change that takes a millisecond waits for running queries, and everybody else waits behind it.

Against the second, always set a timeout and try again:

```sql
CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer_id bigint, total int
);
INSERT INTO orders (customer_id, total)
SELECT n % 10, n FROM generate_series(1, 1000) n;

SET lock_timeout = '2s';
ALTER TABLE orders ADD COLUMN status text NOT NULL DEFAULT 'new';
```

If the lock is not free within two seconds, the command fails, nobody was held up for long, and your migration tool tries again after a pause.

### What is quick and what is not

| Change | Cost |
|---|---|
| add a column, without default or with a constant default | quick |
| add a column with a volatile default such as `random()` | rewrites the table |
| drop a column | quick, the space is freed slowly |
| rename a column or table | quick, but breaks running code |
| `varchar(50)` to `varchar(100)`, or to `text` | quick |
| `int` to `bigint` | rewrites the table |
| `SET NOT NULL` | scans the table, unless a valid CHECK proves it |
| add a foreign key or CHECK | scans the table, unless `NOT VALID` |
| `CREATE INDEX` | blocks writes, so use `CONCURRENTLY` |

### Constraints in two steps

`NOT VALID` adds the rule for new rows and skips the old ones. `VALIDATE` checks the old rows later, with a light lock that lets reads and writes go on.

```sql
CREATE TABLE customers (id bigint PRIMARY KEY);
INSERT INTO customers SELECT n FROM generate_series(0, 9) n;

ALTER TABLE orders ADD CONSTRAINT orders_customer_fk
  FOREIGN KEY (customer_id) REFERENCES customers (id) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT orders_customer_fk;

ALTER TABLE orders ADD CONSTRAINT customer_known
  CHECK (customer_id IS NOT NULL) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT customer_known;
ALTER TABLE orders ALTER COLUMN customer_id SET NOT NULL;
ALTER TABLE orders DROP CONSTRAINT customer_known;
```

`SET NOT NULL` sees the valid check and skips the scan. Run the add and the validate in different transactions, or the strong lock of the first is held during the second.

A unique constraint works similarly: build a unique index with `CONCURRENTLY`, and then turn it into a constraint with `ALTER TABLE ... ADD CONSTRAINT ... UNIQUE USING INDEX ...`.

### Expand and contract

During a deployment, old and new code run at the same time. So each change must work with both. Renaming a column in one step cannot. Split it:

1. **Expand.** Add the new column. Nothing uses it yet.
2. **Write both.** New code, or a trigger, fills the old and the new column.
3. **Backfill** the old rows, in batches.
4. **Read the new one.** Deploy code that reads only the new column.
5. **Contract.** When no code uses the old column any more, drop it, some days later.

It takes several deployments, and every step can be undone. The same plan works for splitting a table, for changing `int` to `bigint`, or for moving a column into another table.

### Backfilling

Never fill 200 million rows in one `UPDATE`. Go in ranges of the primary key:

```sql
UPDATE orders SET status = 'old'
WHERE id BETWEEN 1 AND 500 AND status = 'new';
```

A script repeats this with the next range, commits after each, waits a little, and stops when the replication lag grows. It must be possible to start it again at any time. The condition on `status` makes sure that nothing is done twice.

### Rules for migrations

- Number them, keep them in version control, and run them by a tool, the same in every environment.
- One change per file. Changes with `CONCURRENTLY` run outside of a transaction.
- Test on a copy with production size, and write down the time.
- Do not mix schema changes and long backfills in one step.
- Think about the way back. A dropped column cannot be undone, but a column that is no longer used does no harm for a week.

### Exercise

The column `orders.id` is `integer` and has reached 1.8 billion. How do you move to `bigint` without a long interruption?

### Solution

A direct `ALTER COLUMN id TYPE bigint` would rewrite the table and its indexes under an exclusive lock. Instead:

1. Add `id_new bigint`, and a trigger that copies `id` into it on each insert and update.
2. Backfill `id_new` in batches.
3. Create a unique index on `id_new` with `CONCURRENTLY`. Add a check `id_new IS NOT NULL` as `NOT VALID` and validate it.
4. In one short transaction with a `lock_timeout`: drop the trigger, drop the old primary key, rename the columns, make the new one the primary key with `USING INDEX`, and move the identity or sequence to it.
5. Do the same for the columns in other tables that refer to it, before the numbers pass the limit of `integer`. This part takes the most planning, and it is the reason to start early.

### Key points

- A quick ALTER TABLE can stop everything while it waits for its lock, so use lock_timeout and retries.
- Add constraints as NOT VALID and validate them in a second transaction.
- Build indexes CONCURRENTLY.
- Use expand and contract, so that old and new code both work during the change.

### Questions

Question: How do you add a NOT NULL constraint to a column of a huge table?
Answer: Fill the missing values in batches. Add a CHECK (col IS NOT NULL) as NOT VALID, validate it in a separate transaction, which does not block writes, and then run SET NOT NULL, which uses the valid check and skips the scan. Finally drop the check.

Question: Why can you not simply rename a column during a rolling deployment?
Answer: Old and new versions of the application run side by side. After the rename, the old code fails because the column is gone, and before it, the new code fails. Use expand and contract: add the new column, write to both, copy the old data, switch the reads, and drop the old column later.

Question: Is adding a column with a default value dangerous on a large table?
Answer: Not with a constant default since version 11. PostgreSQL stores the value once in the catalog and does not rewrite the rows. A volatile default, such as random() or gen_random_uuid(), still rewrites the table. In all cases, the short exclusive lock needs a lock_timeout.

Question: What do you do when a migration on a live system takes much longer than expected?
Answer: Look at pg_stat_activity to see whether it waits for a lock or works. If it waits, cancel it, because it holds up everybody behind it. If it works under a strong lock, cancel it too, since PostgreSQL rolls the change back cleanly. Then split it into smaller steps and test with realistic data.

## Extensions and version upgrades
PostgreSQL is small at its core and large in its extensions. They add data types, functions, index types and tools without a new server. The other topic of this lesson is the one that many teams delay for too long: moving to a new major version.

### Using extensions

```sql
SELECT name, default_version
FROM pg_available_extensions
WHERE name IN ('pg_trgm', 'pgcrypto', 'btree_gist', 'postgres_fdw')
ORDER BY name;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
SELECT extname, extversion FROM pg_extension ORDER BY extname;
```

The result is:

```text
     name     | default_version
--------------+-----------------
 btree_gist   | 1.7
 pg_trgm      | 1.6
 pgcrypto     | 1.3
 postgres_fdw | 1.1

 extname  | extversion
----------+------------
 pgcrypto | 1.3
 plpgsql  | 1.0
```

The files must be installed on the server first, often by a package such as `postgresql-contrib`. `CREATE EXTENSION` then adds the objects to **one** database. Some extensions must also be loaded at the start of the server with `shared_preload_libraries`, and that needs a restart. Managed services offer a fixed list, so check it before you depend on one.

| Extension | Use |
|---|---|
| `pg_stat_statements` | cost of each query; install it everywhere |
| `pg_trgm` | similar text and `LIKE '%x%'` |
| `btree_gist` | exclusion constraints with plain columns |
| `pgcrypto` | hashes and encryption functions |
| `postgres_fdw` | tables of another PostgreSQL server |
| PostGIS | maps and geometry |
| pgvector | storing and searching embeddings |
| `pg_cron` | scheduled jobs in the database |
| `pg_partman` | creates and removes partitions |
| `pg_repack` | rebuilds bloated tables with short locks |
| TimescaleDB | time series, with compression |

Each extension is code that runs inside your server with full rights. Prefer well known ones that are maintained, and remember that they must exist for your next major version too.

### Foreign data wrappers

`postgres_fdw` makes tables of another server look like local ones.

```text
CREATE EXTENSION postgres_fdw;
CREATE SERVER archive FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host 'archive.example.com', dbname 'shop');
CREATE USER MAPPING FOR reporting SERVER archive
  OPTIONS (user 'reader', password_required 'true');
IMPORT FOREIGN SCHEMA public LIMIT TO (old_orders)
  FROM SERVER archive INTO archive_tables;
```

Simple filters and joins are sent to the other server. A complex query may fetch many rows over the network, so look at the plan. It is good for occasional access and for moving data, and a poor base for a busy application.

### Minor and major upgrades

From 17.4 to 17.5 is a **minor** upgrade: new programs, same data format. Install the package and restart. Do it soon, because these versions fix bugs and security holes. Read the release notes, since now and then an index must be rebuilt.

From 16 to 17 is a **major** upgrade: the internal format can change. There are three ways.

| Way | Interruption | Notes |
|---|---|---|
| `pg_dump` and restore | hours for large data | simple, clean, no old bloat |
| `pg_upgrade --link` | minutes | keeps the data files; with links there is no way back after the start |
| logical replication | seconds | most preparation; the old server stays as a way back |

### pg_upgrade in short

1. Read the release notes of every version in between. Look for changes that break your queries.
2. Test on a copy: `pg_upgrade --check` finds incompatible objects without changing anything.
3. Install the new version and all extensions for it.
4. Stop the old server, take a backup, and run `pg_upgrade`.
5. Start the new server and run `vacuumdb --all --analyze-in-stages`. Before version 18, the statistics are **not** carried over, and without them many plans are bad. This is the most common reason for "it is slow since the upgrade".
6. Update the extensions with `ALTER EXTENSION ... UPDATE`, and rebuild the standbys.

### Testing the application

Run your test suite against the new version early. Compare the plans of the twenty most expensive queries. Check drivers and tools. Practice the whole upgrade on a copy at least once, with a clock and a written list. On the day itself, you only follow the list.

### Exercise

A colleague suggests staying on version 13, because "it works". What do you answer, and how would you plan the move of a 1 TB database where 5 minutes of interruption are allowed?

### Solution

Each major version is supported for about five years. Version 13 reached the end of its support in late 2025, so it no longer gets security fixes, and each skipped version makes the later move harder. Newer versions also bring faster vacuum, better plans and simpler operation.

With 5 minutes, dump and restore is out. `pg_upgrade --link` can fit, because the time depends on the number of tables and not on their size, but the analyze run follows while users are already back. If you need a way back, use logical replication: build the new server, copy the tables, let it follow, compare the data, then stop writes for a moment, set the sequences, and switch the applications. Practice either way on a copy first.

### Key points

- CREATE EXTENSION works per database, and some extensions need a restart of the server.
- Install minor versions quickly. Major versions need a tested plan.
- pg_upgrade is fast, but run ANALYZE right after it on versions before 18.
- Logical replication gives the shortest interruption and a way back.

### Questions

Question: What is the difference between a minor and a major version upgrade in PostgreSQL?
Answer: A minor upgrade, such as 17.4 to 17.5, only replaces the programs and needs a restart, because the data format is the same. A major upgrade changes internal formats, so the data must be converted with pg_upgrade, moved with dump and restore, or copied with logical replication.

Question: After a major upgrade with pg_upgrade, all queries are slow. What was forgotten?
Answer: Probably the statistics. Before version 18, pg_upgrade does not carry them over, so the planner guesses. Run vacuumdb --all --analyze-in-stages, which first creates rough statistics quickly and then better ones.

Question: How would you upgrade a large database with almost no downtime?
Answer: With logical replication. Create the new server with the schema, copy the tables with a subscription, and let it catch up while the old one serves users. Then stop writes for a moment, wait until both are equal, set the sequences, and point the applications to the new server. The old one stays as a fallback.

Question: What do you check before you depend on an extension?
Answer: Whether it is maintained and available for the current and the next major version, whether your hosting service allows it, whether it needs shared_preload_libraries, and how it behaves with backups, replication and upgrades. An extension runs inside the server, so its bugs are bugs of your database.
