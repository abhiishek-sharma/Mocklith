---
title: Interview preparation
level: advanced
---

## Core questions, features and traps
Interviewers for data roles ask about Snowflake in a certain order: architecture, loading, features that are special, performance, cost. For each you need one clear picture, one example and one limit.

### The first answer

"Snowflake separates storage and compute. Tables are stored as compressed columnar micro-partitions in cloud storage. Virtual warehouses are compute clusters that read them, and each team can have its own. A services layer handles metadata, planning, security and transactions. Because files never change, features such as Time Travel, clones and sharing are nearly free by-products." The last sentence shows that you see the connection. Most candidates only list features.

### One idea explains many features

| Feature | Follows from files that never change |
|---|---|
| Time Travel | old files are kept for a while |
| zero copy clone | a new list that points at the same files |
| pruning | value ranges for each file can be stored once |
| result cache | valid as long as the list of files is the same |
| slow single row updates | whole files must be written again |
| reads never wait for writes | a reader keeps its list of files |

### Pairs that are mixed up

| Pair | Difference |
|---|---|
| scale up, scale out | larger size for one query; more clusters for many |
| Time Travel, Fail-safe | you use it; only the support can |
| transient, temporary | stays until dropped; ends with the session |
| COPY, Snowpipe | you start it, own warehouse; new files start it, managed compute |
| stream, task | what changed; when something runs |
| view, materialized view, dynamic table | text only; stored, one table, always current; stored, joins allowed, with a lag |
| masking, row access policy | what a value shows; which rows exist |
| result cache, warehouse cache | full results without compute; files on running servers |

### Traps

- "Does a primary key prevent duplicates?" Not in standard tables.
- "Do I pay for a warehouse when no query runs?" Yes, until it suspends.
- "Does a larger warehouse make every query faster?" No. Small queries and queues do not profit.
- "Does a clone double the storage?" Not at first.
- "Does `CREATE TABLE` inside a transaction roll back?" No. It commits.
- "Is `NUMBER` fine for prices?" Only with a scale, such as `NUMBER(12,2)`.
- "Does reading a stream empty it?" Only when a committed write uses it.

### Comparing with others

You may be asked "Why Snowflake and not BigQuery, Redshift or a lakehouse on Spark?" Do not praise one. Name the points of comparison: who manages compute, how cost is counted, which cloud the company uses, how much Python and machine learning is done on the same data, open formats, and what the team already knows. With BigQuery there is no warehouse to size. With Snowflake you control compute for each team, and it runs on three clouds.

### Exercise

Explain to a manager in three sentences why reports got slower since the data team started to load each minute, and what you will do.

### Solution

"The loads and your reports share the same servers, and the loads now keep them busy all day. I will give the loads their own servers, which read and write the same tables, so nothing has to be copied. You will see the old speed again this week, and I will check whether a load every ten minutes is enough for you, which would also lower the cost." No feature names, one cause, one action, one question.

### Key points

- Files that never change explain Time Travel, clones, caches and slow single updates.
- For each feature know one use and one limit.
- Constraints are not enforced, and DDL commits.
- Compare products by needs and not by praise.

### Questions

Question: How can two warehouses read a table while a third one changes it?
Answer: A change writes new micro-partitions and then switches the table's list of files in one step. Readers keep working with the list that was valid when their statement began. So they see a consistent state and never wait.

Question: What is zero copy cloning used for in practice?
Answer: Test and development copies of whole databases in minutes, a safe state before a risky change, and repairing a table from a moment in the past together with Time Travel. It needs space only for changes. Personal data is cloned too, so rights and masking must be right in the copy.

Question: How would you explain micro-partitions?
Answer: Tables are cut automatically into files of 50 to 500 MB of uncompressed data, stored by column. Snowflake keeps the value range of each column for each file. A filter is compared with these ranges, and files that cannot match are not read.

Question: What is the difference between a role and a user in Snowflake?
Answer: A user is a person or program that logs in. Privileges are given only to roles, and roles are granted to users and other roles. In a session the active roles decide what is allowed, so a person can work with few rights and switch when needed.

## Scenarios from real projects
These tasks are typical for a second interview. Use the same order each time: ask, look at a named view or profile, explain the cause, act, prevent.

### Where to look

| Question | View or tool |
|---|---|
| why is this query slow? | query profile |
| which queries cost the most? | `account_usage.query_history` |
| which warehouse uses the credits? | `warehouse_metering_history` |
| do queries wait? | `warehouse_load_history` |
| why is the storage so large? | `table_storage_metrics` |
| did the files load? | `copy_history`, `pipe_status` |
| did the task run? | `task_history` |
| who read the data? | `access_history` |

### Exercise

"A daily job took 10 minutes for a year. Since Monday it takes 3 hours. Nobody changed the code."

### Solution

Code is only one part, so I ask about data, size and settings. In the query history I compare Monday's run with an older one: partitions scanned, rows produced, spilled bytes, waiting time, warehouse size.

- Many more rows after a join: duplicates arrived in a dimension table. I check the uniqueness of the join key. This is the most likely cause for a sudden jump.
- Same rows, more partitions scanned: the order of the table was lost, for example by a full rebuild without sorting.
- Waiting time: another job was moved to the same warehouse.
- Spilling: the data passed the limit of memory.

For duplicates I repair the dimension, run the job again, and check whether the results since Monday are wrong as well, because an exploding join also gives wrong sums. Then I add a uniqueness check before the join and a timeout to the job.

### Exercise

"Design the ingestion for 500 shops that each send a CSV file every hour. Reports must be at most two hours old. Files sometimes come twice or with corrected data."

### Solution

Each shop writes to its own folder in the bucket. Snowpipe or a COPY task every 30 minutes loads all rows as text columns into one raw table, together with file name and load time. 500 small files an hour are no problem, though I would ask the shops not to send every minute.

The clean step uses a stream on the raw table and a `MERGE` by shop and receipt number. The newest load wins, so files that come twice change nothing and corrections replace old values. Values that cannot be read go to a table of errors with the file name, and the shop gets a list each day. Fact tables hold one row for each receipt line, and the reports read aggregated tables.

I monitor shops that sent nothing for three hours, the number of rows for each shop compared with the same weekday, and refused rows. For cost, one `XSMALL` warehouse is enough at first.

### Exercise

"Customers must be able to have their data deleted within 30 days. Is that a problem with Time Travel?"

### Solution

After a `DELETE`, the old files are still in Time Travel for the retention time, and for permanent tables seven more days in Fail-safe. With a retention of one day that is eight days, which fits into 30. With 90 days of retention it does not. So I set the retention of tables with personal data to a few days. I also look at all other places: the raw layer with JSON documents, clones for developers, files in stages, exports, shares and backups in other accounts. The raw layer needs a delete by customer id as well. A better design keeps personal data in one table with a key, and all other tables hold only the key. I write the process down and test it, and I ask the legal team which data must be kept.

### Exercise

"We move from a warehouse on our own servers to Snowflake. How do you plan it?"

### Solution

I list tables, jobs and reports with their users, and mark what nobody uses, often a third. Then I set the base: roles, warehouses for each purpose, naming, resource monitors, and code in a repository. I choose one report area with a clear owner as a first step, load its data with files, convert the SQL, and run old and new side by side for some weeks while a script compares counts and sums. After people trust the new one, I switch and turn the old one off, and go on area by area. Differences need care with dates and time zones, rounding, text comparison and duplicates that the old system refused by constraint. The goal is not to copy every old job, but to rebuild what is needed.

### Your own story

Use the project from this course. You had orders in several versions. You kept the raw documents, found that revenue contained shipping, and corrected two weeks of numbers in an hour, because the raw layer was there. Tell what you checked before the swap, and what you would do with a thousand times more data: streams with `MERGE`, sorted loads, and a clustering key only after looking at the scanned partitions.

### Key points

- Compare a slow run with a normal one in the query history before you form an opinion.
- A sudden jump in time is often a join with new duplicates, and then the numbers are wrong too.
- For loads, speak about repeats, corrections, refused rows and missing senders.
- Deleting personal data includes old versions, clones, stages and raw layers.

### Questions

Question: How do you make a load idempotent in Snowflake?
Answer: COPY remembers loaded files, which covers repeated runs. For repeated rows I load into a raw table and MERGE into the target by key, with one row for each key in the source and a rule that newer data wins. Running it twice gives the same result.

Question: A dashboard shows other numbers than a query of the finance team. How do you find out who is right?
Answer: I compare definitions first: which status counts, which time zone cuts the days, with tax or without, orders or lines. Then I take one day and one country and compare single orders. Row access policies can also hide rows for one of the users. In the end the definition goes into one table that both use.

Question: Where would you not use Snowflake?
Answer: As the database behind an application with many small reads and writes in milliseconds, for a small company whose reports run well on PostgreSQL, or where data must stay on own servers. I would also think twice if nobody can own cost control.

Question: How do you give developers realistic data without exposing customers?
Answer: I clone the production database for them and make sure that masking policies apply, so that their roles see masked values. For stronger protection, a job builds a copy with invented or removed personal fields and a sample of the rows. Access to the unmasked raw layer stays with the loading role.
