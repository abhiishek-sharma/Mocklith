---
title: Interview preparation
level: advanced
---

## Core SQLite questions and tricky cases
SQLite is asked about in interviews for mobile, desktop and embedded work, for data roles, and more and more for web work on one server. The questions are rarely about syntax. They ask whether you know its special rules and its borders.

### The seven facts that every interview touches

1. It is a library with one file. No server, no users, no network.
2. Values carry the type, not columns. `STRICT` changes that.
3. `INTEGER PRIMARY KEY` is the rowid.
4. Foreign keys are off until the connection turns them on.
5. One writer at a time. WAL lets readers go on.
6. Each commit waits for the disk, so group writes.
7. Never copy a file that is in use.

Practice to explain each one in two sentences with a reason and an example.

### Tricky cases with results

```sql
CREATE TABLE t (a INTEGER, b TEXT);
INSERT INTO t VALUES (10, '10'), (9, '9'), ('x', 'x');
SELECT max(a) AS max_a, max(b) AS max_b, sum(a) AS sum_a FROM t;
SELECT 1 = '1' AS plain, a = b AS columns FROM t WHERE a = 10;
SELECT NULL = NULL AS eq, NULL IS NULL AS same, count(NULL) AS c;
SELECT 5 / 2 AS i, 5 / 2.0 AS r, '5' + 1 AS s, 'abc' + 1 AS t;
```

Output:
```text
max_a | max_b | sum_a
x | x | 19.0
plain | columns
0 | 1
eq | same | c
NULL | 1 | 0
i | r | s | t
2 | 2.5 | 6 | 1
```

Each line has a reason:

- The text `x` is greater than all numbers, so it is the maximum of an integer column. `sum` treats it as 0 and gives a floating point result, because not all inputs were integers.
- `1 = '1'` compares two bare values of different types and is false. In `a = b`, the column `a` has integer affinity, so the text of `b` is converted first.
- NULL is not equal to anything. `IS` is made for this comparison.
- Text in a calculation is converted as far as it looks like a number, and `'abc'` counts as 0.

### Reading a design

An interviewer shows this and asks for your opinion:

```sql
CREATE TABLE user (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(100),
  balance FLOAT,
  created DATETIME DEFAULT CURRENT_TIMESTAMP,
  settings TEXT
);
```

What to say: the lengths have no effect. The key can be NULL, since it is not `INTEGER PRIMARY KEY` and the table is not strict. A random text key costs a second tree. `email` should be `NOT NULL` and unique, perhaps with `COLLATE NOCASE`. `FLOAT` for money is wrong, so use whole cents. `DATETIME` is only a name. The default gives UTC as ISO text, which is fine if everyone writes the same form. `settings` needs `json_valid` if it is JSON. And all of this becomes safer with `STRICT` and the types that it allows.

### SQLite compared

| Question | SQLite | Server database |
|---|---|---|
| Where it runs | inside the application | own process, often own machine |
| Writers | one at a time | many |
| Access rights | the file system | users and roles |
| Types | flexible or strict | strict |
| Setup | none | installation, tuning, updates |
| Time for a simple read | microseconds | network time added |
| Failure of the machine | your own solution | built-in replicas |

Do not say that one is better. Say for which case.

### Reading an error message

| Message | First idea |
|---|---|
| `database is locked` | another writer, missing timeout, or a read transaction that turned into a write |
| `database table is locked` | an unfinished query on the same connection |
| `database disk image is malformed` | unsafe copy, lost journal |
| `attempt to write a readonly database` | rights of the file or its folder |
| `disk I/O error`, `unable to open database file` | folder missing or no rights to create the journal |
| `FOREIGN KEY constraint failed` | parent row missing, or a child row still exists |
| `no such column: abc` | a text in double quotes, or a real typing error |

### Key points

- Explain a rule with its reason, for example why commits are slow or why old snapshots cannot write.
- Know the effect of affinity in comparisons, `sum` and `max`.
- In a design review, look at keys, types, NULL, money, dates and foreign keys.
- Compare databases by the case, not by taste.

### Questions

Question: Why is 1 = '1' false in SQLite while a column with 1 matches '1'?
Answer: Two bare values have no affinity, and an integer is never equal to a text. When one side is a column with numeric affinity, SQLite converts the text on the other side first. That is why comparisons on columns usually work as expected.

Question: Name three defaults of SQLite that surprise people who come from other databases.
Answer: Foreign keys are not checked until PRAGMA foreign_keys is on. Columns accept values of any type unless the table is STRICT. And many drivers start without a busy timeout, so a second writer gets an error at once. All three are fixed in the function that opens the database and in the table definitions.

Question: What is the difference between DELETE FROM t and DROP TABLE t for the file size?
Answer: In both cases, the pages become free inside the file, and the file stays as large as before. New data uses them again. Only VACUUM writes a smaller file.

Question: How does SQLite guarantee that a transaction is atomic?
Answer: With the rollback journal, the old pages are saved to a second file before the database is changed, and deleting that file is the commit. After a crash, the old pages are copied back. In WAL mode, new pages are added to a log with a commit mark, and readers ignore everything without such a mark.

Question: What does the planner do when there are two possible indexes?
Answer: It estimates how many rows each would leave and takes the cheaper plan. The estimates come from ANALYZE, or from fixed assumptions when there are no statistics. With wrong numbers it can choose badly, so I check EXPLAIN QUERY PLAN and run PRAGMA optimize or ANALYZE.

## Longer SQLite scenarios
These are the questions where you talk for five minutes. Listen, ask one or two questions back, give your answer in steps, and name what you give up. A good answer starts with facts about the use: how many writes, how many machines, how much may be lost, who else reads the data.

### How to build your answer

1. Repeat the problem in one sentence with numbers.
2. Name the most likely cause or the main decision.
3. Say how you would check it.
4. Give the smallest solution that works, and then the next step if the load grows.
5. Name one risk.

### A worked example: locked errors in production

"Our web application with SQLite gives 1 percent errors since we got more users. What now?"

A strong answer goes like this. "The errors are probably busy errors. I check the log for the exact text and for which requests fail. If only writes fail, I look at four things. Is WAL on? If not, each long read blocks commits. Is a busy timeout set in every connection, also in the background jobs? Do write transactions begin with `BEGIN IMMEDIATE`? If the error comes at once, this is the usual cause. And how long is the longest write transaction? I would log its time. Something inside may call another service."

"I would fix these in that order, one at a time, and compare the error rate. If all is right and writes still queue up, I would send all writes through one worker with a queue. Only when this worker is busy most of the time is it time for a server database, and I would show that number to the team."

This answer has an order, a check for each idea, and a border at which the solution changes.

### A worked example: choosing the store

"We build an app for technicians who fill in reports in basements without a network. Which database?"

"On the device, SQLite. It works offline, a crash cannot damage a report, and each platform has it. On the server, a server database, because many technicians send at the same time. Between them, an outbox table on the device, unique ids made on the device, and a server that accepts repeats. Photos go into files, with only the path and a checksum in the database. The risk is two people who edit one report. I would ask whether that can happen at all, and otherwise lock a report to one technician."

### What interviewers listen for

They notice when you say "it depends" and then nothing. Say **on what** it depends and decide for the likely case. They also notice when you know the limits of your own answer: "This would lose the last second of data in a power failure. Is that acceptable for you?"

### Exercise

Prepare an answer to: "A desktop program saves its project as one large JSON file. Users complain about slow saving and sometimes lose work after a crash. Would you use SQLite as the file format?" Write down your points before you read on.

### Solution

Yes, for three reasons. A save writes only the changed rows, not the whole project. A transaction makes each save complete or absent, so a crash cannot leave half a file. And the program can load only the part that it shows. The program can also save after each action, so there is nothing to lose. Things to plan: `application_id` and `user_version` mark the file type and its version, and migrations update old files. The journal files next to the project confuse users who copy it, so close with a checkpoint or use the rollback mode. The format is not readable in a text editor, so an export to JSON remains useful. Files in synchronized cloud folders are a risk while the program is open. A small demonstration with a real large project would show the gain before the team decides.

### Key points

- Start with numbers: writes in a second, machines, size, and how much may be lost.
- Give a check for each cause that you name.
- Offer the smallest working solution, and say when it stops being enough.
- Name the risk of your answer before the interviewer does.

### Questions

Question: A web shop on one server has 200 reads and 5 writes in a second. The team argues about PostgreSQL or SQLite. What do you say?
Answer: The load is easy for both. SQLite saves the work of running a server and is very fast for the reads. I would ask about growth to several machines, about who else needs access, and about the allowed downtime if the server fails. If a second machine is planned within a year, I start with the server database. Otherwise SQLite with WAL, tested backups and clean SQL is a sound choice.

Question: The mobile app takes 8 seconds to start since version 4. The database has 300 MB. How do you find the reason?
Answer: I look at what runs at the start: migrations, an integrity check, VACUUM, or a query without an index. I trace the statements with their times on a copy of a slow database. A migration that rebuilds a table runs once, but a scan runs at each start. The fix is an index, work that is moved behind the first screen, or loading only the visible rows.

Question: Your backup job reported success for a year. Today you need it, and the file is damaged. What went wrong in the process, and what do you change?
Answer: The job copied a file in use and nobody tested a restore. I recover what I can with .recover and from older copies. Then I change the job to VACUUM INTO or the backup API, run integrity_check on the copy, compare the number of rows, keep several generations on another machine, and restore one automatically each week. An alert comes when any step fails.

Question: Analysts want to run heavy reports on the live SQLite database of an application. What do you offer?
Answer: Not the live file. A long read holds an old snapshot, so checkpoints wait and the log grows. I give them a copy that is made each night or each hour with VACUUM INTO, opened read-only. If the reports get heavier, I load the data into a store made for analysis. Private columns are left out of the copy.

Question: How would you store 50 GB of images for an application that uses SQLite?
Answer: Usually as files, with the path, size and checksum in the database. Backups, streaming and deletion are easier, and the database stays small. Small pictures of some ten kilobytes can live in a separate table, because one file is easier to handle and reads are fast. I must take care that a file and its row do not get out of step, for example by writing the file first and the row last, with a job that removes files without a row.

Question: Two processes on one machine process jobs from a table. How do you make sure that a job is not done twice?
Answer: Each process claims a job in one statement: UPDATE job SET state = 'running', owner = ? WHERE id = (SELECT id FROM job WHERE state = 'new' ORDER BY id LIMIT 1) RETURNING id. Only one writer runs at a time, so two processes cannot claim the same row. A time stamp allows jobs of a crashed process to be claimed again, and the work itself should be safe to repeat.
