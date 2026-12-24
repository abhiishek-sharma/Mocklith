---
title: Project with a bike rental database
level: advanced
---

## Project part 1: design the bike rental schema
Reading about design is easy. Doing it is where you learn. In this chapter you build the database of a small bike rental service, answer the questions of its owner, and make it safe and fast. Type everything yourself, and change it as you go.

### What the owner tells you

"We have stations in the city, and each has a number of docks. We have bikes, normal and electric. A member takes a bike at one station and returns it at any station. We charge by the minute, and the price differs by the kind of bike. Prices change sometimes. A bike can be broken. I want to see which stations are busy, who rides a lot, and how much we earn."

### From sentences to tables

Underline the nouns: station, bike, member, ride, price. Each becomes a table if you need to store several facts about it. Then ask how they relate.

- A ride belongs to one bike and one member. It has a start station, and an end station that is empty while the ride goes on.
- A bike has one kind. A kind has many bikes and has a price that changes over time.
- Where is a bike now? You could store `station_id` in the bike. Or you could take the end station of its last ride. The second way stores the fact once, but the question is asked all day, and a new bike has no ride. So store it in the bike, and change it in the same transaction as the ride. This is a small denormalization on purpose.

Next, ask what must never happen. Each answer becomes a constraint.

| Rule | Constraint |
|---|---|
| Two members have the same email | `UNIQUE (email)` |
| A ride ends before it starts | `CHECK (ended_at IS NULL OR ended_at >= started_at)` |
| A bike is on two rides at once | unique index on `bike_id` for open rides |
| A member has two open rides | unique index on `member_id` for open rides |
| An ended ride has no end station | a `CHECK` that both are set, or none |

### The schema

Times are stored as whole minutes since an agreed start, to keep the example small. A real system uses timestamps in UTC.

```sql
CREATE TABLE stations (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL UNIQUE,
  docks INTEGER NOT NULL CHECK (docks > 0)
);
CREATE TABLE members (
  id        INTEGER PRIMARY KEY,
  email     TEXT NOT NULL UNIQUE,
  joined_on TEXT NOT NULL
);
CREATE TABLE prices (
  kind       TEXT NOT NULL CHECK (kind IN ('normal', 'electric')),
  valid_from INTEGER NOT NULL,
  cents      INTEGER NOT NULL CHECK (cents > 0),
  PRIMARY KEY (kind, valid_from)
);
CREATE TABLE bikes (
  id         INTEGER PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('normal', 'electric')),
  state      TEXT NOT NULL DEFAULT 'ok' CHECK (state IN ('ok', 'broken')),
  station_id INTEGER REFERENCES stations (id)
);
CREATE TABLE rides (
  id            INTEGER PRIMARY KEY,
  bike_id       INTEGER NOT NULL REFERENCES bikes (id),
  member_id     INTEGER NOT NULL REFERENCES members (id),
  start_station INTEGER NOT NULL REFERENCES stations (id),
  end_station   INTEGER REFERENCES stations (id),
  started_at    INTEGER NOT NULL,
  ended_at      INTEGER,
  charged_cents INTEGER,
  CHECK (ended_at IS NULL OR ended_at >= started_at),
  CHECK ((ended_at IS NULL) = (end_station IS NULL))
);
CREATE UNIQUE INDEX one_open_ride_per_bike ON rides (bike_id)
  WHERE ended_at IS NULL;
CREATE UNIQUE INDEX one_open_ride_per_member ON rides (member_id)
  WHERE ended_at IS NULL;
CREATE INDEX rides_by_member ON rides (member_id, started_at);
```

### Decisions worth explaining

**Why `charged_cents` in the ride?** The price of a finished ride must not change when prices change. It is a fact of its own, like the price in an order line.

**Why `valid_from` in `prices`?** You keep the history, and you can enter a future price today. The current price is the last row that is not in the future.

**Why a `CHECK` list for `kind`, and not a table?** There are two kinds, and adding one also means new code. If the owner could add kinds, a table `kinds` with a foreign key would be right.

**Why may `station_id` be NULL?** The bike is on the road. NULL has a clear meaning here, and you should write it down in a comment.

### Test the rules

A constraint that was never tested may contain a mistake. Try to break each one.

```sql
CREATE TABLE rides (
  id INTEGER PRIMARY KEY, bike_id INTEGER NOT NULL, member_id INTEGER NOT NULL,
  started_at INTEGER NOT NULL, ended_at INTEGER, end_station INTEGER,
  CHECK (ended_at IS NULL OR ended_at >= started_at),
  CHECK ((ended_at IS NULL) = (end_station IS NULL))
);
CREATE UNIQUE INDEX one_open_ride_per_bike ON rides (bike_id)
  WHERE ended_at IS NULL;

INSERT INTO rides VALUES (1, 7, 1, 100, 130, 2);
INSERT INTO rides VALUES (2, 7, 2, 200, NULL, NULL);
INSERT OR IGNORE INTO rides VALUES (3, 7, 3, 210, NULL, NULL);
INSERT OR IGNORE INTO rides VALUES (4, 8, 4, 300, 290, 1);
INSERT OR IGNORE INTO rides VALUES (5, 9, 5, 300, 320, NULL);

SELECT id, bike_id, started_at, ended_at FROM rides;
```

Output:
```text
id | bike_id | started_at | ended_at
1 | 7 | 100 | 130
2 | 7 | 200 | NULL
```

Three bad rows were refused: a bike that is already on the road, an end before the start, and an end without a station. `OR IGNORE` hides the errors only to keep the example running.

### Exercise

The owner adds: "Members can have a monthly plan. It starts on a day and ends on a day, or it is still running. I want to know the history." Add a table for it, with a rule that a member has at most one running plan.

### Solution

```sql
CREATE TABLE plans (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL,
  started_on TEXT NOT NULL,
  ended_on   TEXT CHECK (ended_on IS NULL OR ended_on > started_on)
);
CREATE UNIQUE INDEX one_running_plan ON plans (member_id) WHERE ended_on IS NULL;

INSERT INTO plans VALUES (1, 1, '2026-01-01', '2026-02-01');
INSERT INTO plans VALUES (2, 1, '2026-03-01', NULL);
INSERT OR IGNORE INTO plans VALUES (3, 1, '2026-04-01', NULL);

SELECT id, started_on, ended_on FROM plans;
```

Output:
```text
id | started_on | ended_on
1 | 2026-01-01 | 2026-02-01
2 | 2026-03-01 | NULL
```

A column `has_plan` in the members table would be simpler, but it loses the history that the owner asked for.

### Key points

- Turn nouns into tables, relationships into foreign keys, and "must never happen" into constraints.
- Store a value with the event when it must not change later, such as the charged amount.
- A partial unique index says "at most one open" per bike, member or plan.
- Try to break every constraint once.

### Questions

Question: You are asked to design a database in an interview. How do you start?
Answer: Ask what the system must do and which questions it must answer, and list the things and events in it. Turn them into tables, name the keys and relationships, and then ask what must never happen and add constraints. Finally check the design against the main queries and add indexes for them.

Question: How do you ensure in the database that a bike cannot be on two rides at once?
Answer: With a unique index on bike_id that covers only rides without an end time. A second open ride for the same bike then fails, even when two requests arrive at the same moment. Without partial indexes, a table of open rides with bike_id as the primary key does the same.

Question: Where would you store the current station of a bike?
Answer: It can be derived from the last ride, but it is needed all the time, so a column in the bikes table is reasonable. It must change in the same transaction as the ride, so that the two never disagree. This is a deliberate denormalization with a clear owner.

## Project part 2: start and finish rides safely
The schema is ready. Now the two actions that matter most: taking a bike and bringing it back. Each touches several tables, and many people do it at the same time. They must be correct every time.

### Taking a bike

Three things must happen together. The bike must be free and working. It leaves the station. A ride is created. If you check with a `SELECT` first, another member can take the same bike in between. So put the check into the `UPDATE`.

```sql
CREATE TABLE bikes (
  id INTEGER PRIMARY KEY, kind TEXT, state TEXT, station_id INTEGER
);
CREATE TABLE rides (
  id INTEGER PRIMARY KEY, bike_id INTEGER, member_id INTEGER, start_station INTEGER,
  end_station INTEGER, started_at INTEGER, ended_at INTEGER, charged_cents INTEGER
);
INSERT INTO bikes VALUES (1, 'normal', 'ok', 5), (2, 'electric', 'broken', 5);

BEGIN;
INSERT INTO rides (bike_id, member_id, start_station, started_at)
SELECT id, 77, station_id, 600
FROM bikes
WHERE id = 1 AND state = 'ok' AND station_id IS NOT NULL
RETURNING id AS ride_id, start_station;

UPDATE bikes SET station_id = NULL WHERE id = 1 AND station_id IS NOT NULL;
COMMIT;

SELECT id, station_id FROM bikes ORDER BY id;
```

Output:
```text
ride_id | start_station
1 | 5
id | station_id
1 | NULL
2 | 5
```

`INSERT ... SELECT` creates the ride only if the bike passes the test, and takes the station from the bike itself, not from the request. If `RETURNING` gives no row, the program rolls back and tells the member that the bike is not available.

What if two members do this at the same moment? SQLite allows one writer at a time, so the second one sees the bike gone. On a server database, both could read the bike before either commits. There the unique index on open rides stops the second insert, and the program treats that error as "not available". On PostgreSQL or MySQL you can also lock the bike first with `SELECT ... FOR UPDATE`. Two protections are good here, because the index also covers code that somebody writes next year.

### Bringing it back

At the end of a ride the price is calculated. The rule: full minutes, at least one, times the price that was valid at the **start** of the ride.

```sql
CREATE TABLE bikes (id INTEGER PRIMARY KEY, kind TEXT, station_id INTEGER);
CREATE TABLE prices (kind TEXT, valid_from INTEGER, cents INTEGER);
CREATE TABLE rides (
  id INTEGER PRIMARY KEY, bike_id INTEGER, started_at INTEGER, ended_at INTEGER,
  end_station INTEGER, charged_cents INTEGER
);
INSERT INTO bikes VALUES (1, 'normal', NULL);
INSERT INTO prices VALUES
  ('normal', 0, 10), ('normal', 500, 12), ('normal', 900, 15);
INSERT INTO rides VALUES (31, 1, 600, NULL, NULL, NULL);

BEGIN;
UPDATE rides
SET ended_at = 625,
    end_station = 8,
    charged_cents = MAX(1, 625 - started_at) * (
      SELECT p.cents
      FROM prices p
      JOIN bikes b ON b.kind = p.kind
      WHERE b.id = rides.bike_id AND p.valid_from <= rides.started_at
      ORDER BY p.valid_from DESC
      LIMIT 1
    )
WHERE id = 31 AND ended_at IS NULL
RETURNING id, charged_cents;

UPDATE bikes SET station_id = 8 WHERE id = 1;
COMMIT;
```

Output:
```text
id | charged_cents
31 | 300
```

The ride started at minute 600. The price from minute 500 applies: 12 cents. 25 minutes cost 300. The subquery sorts the possible prices from new to old and takes the first.

`WHERE ... AND ended_at IS NULL` makes the action safe to repeat. If the dock sends the message twice, the second `UPDATE` changes nothing, `RETURNING` is empty, and the member is not charged twice.

`MAX` with two arguments is a function of SQLite. Other products call it `GREATEST`.

### Loading real data

The first members come from a spreadsheet with mistakes in it. Do not import it directly into your tables. Load it into a **staging table** where every column is text and has no rules. Then clean it and move the good rows, and list the bad ones.

```sql
CREATE TABLE staging (email TEXT, joined TEXT);
CREATE TABLE members (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, joined_on TEXT NOT NULL
);
INSERT INTO staging VALUES
  (' Asha@Example.com ', '2026-01-05'), ('asha@example.com', '2026-01-02'),
  ('no-at-sign', '2026-01-09'), ('ben@example.com', '2026-13-40');

INSERT INTO members (email, joined_on)
SELECT lower(trim(email)), MIN(joined)
FROM staging
WHERE email LIKE '%_@_%' AND date(joined) IS NOT NULL
GROUP BY lower(trim(email));

SELECT email, joined_on FROM members;
SELECT email AS rejected, joined FROM staging
WHERE email NOT LIKE '%_@_%' OR date(joined) IS NULL;
```

Output:
```text
email | joined_on
asha@example.com | 2026-01-02
rejected | joined
no-at-sign | 2026-01-09
ben@example.com | 2026-13-40
```

In SQLite, `date()` returns NULL for a text that is not a date, so it can serve as a test. The two spellings of Asha become one member with the earlier date. Send the rejected rows back to the person who knows the answer.

### Exercise

A member returns a bike and reports it as broken. Extend the return so that the bike gets the state 'broken' and can no longer be taken. Show the bike afterwards, and the result of a new attempt to take it.

### Solution

```sql
CREATE TABLE bikes (id INTEGER PRIMARY KEY, state TEXT, station_id INTEGER);
CREATE TABLE rides (id INTEGER PRIMARY KEY, bike_id INTEGER, start_station INTEGER);
INSERT INTO bikes VALUES (1, 'ok', NULL);

UPDATE bikes SET station_id = 8, state = 'broken' WHERE id = 1 RETURNING *;

INSERT INTO rides (bike_id, start_station)
SELECT id, station_id FROM bikes
WHERE id = 1 AND state = 'ok' AND station_id IS NOT NULL
RETURNING id;

SELECT COUNT(*) AS rides FROM rides;
```

Output:
```text
id | state | station_id
1 | broken | 8
id
rides
0
```

The rule "only working bikes" stands in the statement that takes the bike, so it cannot be skipped by a screen that forgets to check.

### Key points

- Put the check and the change into one statement, and wrap related changes in a transaction.
- Conditions such as `ended_at IS NULL` make an action safe to repeat.
- Take values from the database, not from the request, when the database knows them.
- Import into a staging table first, clean there, and keep a list of rejected rows.

### Questions

Question: How do you prevent two customers from booking the same item at the same time?
Answer: Do the check and the change in one step: an UPDATE with the condition that the item is free, and then look at the number of changed rows. Or lock the row with SELECT ... FOR UPDATE before deciding. A unique constraint on open bookings is a second protection that covers every program.

Question: What is a staging table, and why use one?
Answer: It is a table with loose types and no constraints that takes raw data as it arrives. From there you check, clean and remove duplicates with SQL, and move only good rows into the real tables. Bad rows can be listed and fixed, and a failed import does not leave half of the data in production tables.

Question: A device may send the "ride finished" message twice. How do you handle it?
Answer: Make the operation idempotent. The update has the condition that the ride is still open, so the second message changes no row, and the program sees zero rows and does nothing more. Storing a unique message id is another way.

## Project part 3: reports, indexes and checks
The service has run for a while, and the owner wants answers. You will write three reports, choose indexes from real queries, and add checks that tell you when the data is wrong.

### Report 1: busy stations

A station is busy when many rides start or end there. A ride has two station columns, so a join on one of them counts only half. Turn the two columns into rows first.

```sql
CREATE TABLE stations (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE rides (
  id INTEGER PRIMARY KEY, start_station INTEGER, end_station INTEGER
);
INSERT INTO stations VALUES (1, 'Park'), (2, 'Museum'), (3, 'Harbor'), (4, 'Hill');
INSERT INTO rides VALUES (1, 1, 2), (2, 1, 3), (3, 3, 1), (4, 1, 1), (5, 2, NULL);

WITH moves AS (
  SELECT start_station AS station_id, 1 AS taken, 0 AS returned FROM rides
  UNION ALL
  SELECT end_station, 0, 1 FROM rides WHERE end_station IS NOT NULL
)
SELECT s.name,
       COALESCE(SUM(m.taken), 0) AS taken,
       COALESCE(SUM(m.returned), 0) AS returned,
       COALESCE(SUM(m.returned) - SUM(m.taken), 0) AS balance
FROM stations s
LEFT JOIN moves m ON m.station_id = s.id
GROUP BY s.id, s.name
ORDER BY taken DESC, s.name;
```

Output:
```text
name | taken | returned | balance
Park | 3 | 2 | -1
Harbor | 1 | 1 | 0
Museum | 1 | 1 | 0
Hill | 0 | 0 | 0
```

`UNION ALL` is needed. `UNION` would merge equal rows and lose rides. The left join keeps the Hill station, where nothing happens, and that is useful news for the owner. The balance shows where bikes must be moved by truck: the Park loses bikes.

### Report 2: revenue per month with growth

```sql
CREATE TABLE rides (
  id INTEGER PRIMARY KEY, month TEXT, kind TEXT, charged_cents INTEGER
);
INSERT INTO rides VALUES
  (1, '2026-01', 'normal', 300), (2, '2026-01', 'electric', 900),
  (3, '2026-02', 'normal', 500), (4, '2026-02', 'electric', 1000),
  (5, '2026-03', 'electric', 1200), (6, '2026-03', 'normal', NULL);

WITH monthly AS (
  SELECT month,
         SUM(charged_cents) / 100.0 AS revenue,
         SUM(CASE WHEN kind = 'electric' THEN charged_cents ELSE 0 END) / 100.0
           AS electric
  FROM rides
  WHERE charged_cents IS NOT NULL
  GROUP BY month
)
SELECT month, revenue,
       ROUND(100.0 * electric / revenue, 1) AS electric_percent,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / LAG(revenue) OVER (ORDER BY month), 1) AS growth_percent
FROM monthly
ORDER BY month;
```

Output:
```text
month | revenue | electric_percent | growth_percent
2026-01 | 12.0 | 75.0 | NULL
2026-02 | 15.0 | 66.7 | 25.0
2026-03 | 12.0 | 100.0 | -20.0
```

An open ride has no charge yet and is left out. Tell the reader of the report that the current month is not finished, or the last number will always look like a decline.

### Report 3: loyal members

The owner wants members who rode in at least three different months, with their favorite start station. You know all the parts: `COUNT(DISTINCT month)` in `HAVING`, and `ROW_NUMBER` over the counts per station. Write it as three CTEs: active members, rides per member and station, and numbered stations. This is a good exercise to do without help.

### Choosing indexes

Do not guess. List the queries that run often, and what each needs.

| Query | Index |
|---|---|
| Open ride of a member (each unlock) | the partial unique index on `member_id` exists already |
| Free bikes at a station (each app start) | `bikes (station_id)` for bikes with state ok |
| Last rides of a member | `rides (member_id, started_at)` |
| Current price of a kind | the primary key `(kind, valid_from)` |
| Monthly revenue | none at first: it reads most rows and runs once a day |

After the change, look at the plan of each query to see that the index is really used.

### Checks for bad data

Constraints cannot express every rule. A set of queries that must return **no rows** is a cheap and strong test. Run them every night, and send an alert when one returns something.

```sql
CREATE TABLE bikes (id INTEGER PRIMARY KEY, station_id INTEGER);
CREATE TABLE rides (
  id INTEGER PRIMARY KEY, bike_id INTEGER, started_at INT, ended_at INT
);
INSERT INTO bikes VALUES (1, 5), (2, NULL), (3, NULL);
INSERT INTO rides VALUES (10, 1, 100, 120), (11, 1, 110, 140), (12, 2, 500, NULL);

SELECT 'lost bike' AS problem, b.id AS row_id
FROM bikes b
WHERE b.station_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM rides r WHERE r.bike_id = b.id AND r.ended_at IS NULL)
UNION ALL
SELECT 'overlapping ride', b.id
FROM rides a
JOIN rides b ON b.bike_id = a.bike_id AND a.id < b.id
 AND a.started_at < COALESCE(b.ended_at, 999999)
 AND b.started_at < COALESCE(a.ended_at, 999999);
```

Output:
```text
problem | row_id
lost bike | 3
overlapping ride | 11
```

Bike 3 is at no station and on no ride, so somebody should look for it. Ride 11 began before ride 10 of the same bike had ended.

### Exercise

Write the query that the app runs when a member opens it: each station with the number of free, working bikes and the number of empty docks.

### Solution

```sql
CREATE TABLE stations (id INTEGER PRIMARY KEY, name TEXT, docks INTEGER);
CREATE TABLE bikes (id INTEGER PRIMARY KEY, state TEXT, station_id INTEGER);
INSERT INTO stations VALUES (1, 'Park', 4), (2, 'Hill', 3);
INSERT INTO bikes VALUES
  (1, 'ok', 1), (2, 'ok', 1), (3, 'broken', 1), (4, 'ok', NULL);

SELECT s.name,
       COUNT(CASE WHEN b.state = 'ok' THEN 1 END) AS free_bikes,
       s.docks - COUNT(b.id) AS empty_docks
FROM stations s
LEFT JOIN bikes b ON b.station_id = s.id
GROUP BY s.id, s.name, s.docks
ORDER BY s.name;
```

Output:
```text
name | free_bikes | empty_docks
Hill | 0 | 3
Park | 2 | 1
```

A broken bike cannot be taken, but it still uses a dock, so the two columns count different things. `COUNT(b.id)` gives 0 for the empty station, while `COUNT(*)` would give 1 for the row that the left join made.

### Key points

- When a row has two references to the same table, turn them into rows with UNION ALL before counting.
- Keep empty groups with a left join from the full list.
- Choose indexes from the list of frequent queries, and confirm them in the plan.
- Queries that must return no rows are cheap tests for data quality.

### Questions

Question: How do you decide which indexes a new application needs?
Answer: Start from the queries, not from the tables. List the frequent ones with their filters, joins and sort order, and design few composite indexes that serve them, including the foreign keys. Check the plans with realistic data, and later use the statistics of the database to find missing and unused indexes.

Question: How do you test the quality of data in a database?
Answer: Constraints come first, because they stop bad data. For rules over several rows or tables, write queries that return the violations and must be empty, such as overlapping bookings, totals that do not match their lines, or orphan rows. Run them on a schedule and alert on any result.

Question: In a left join from stations to bikes, why does COUNT(*) return 1 for a station without bikes?
Answer: The left join creates one row for the station with NULL in all bike columns, and COUNT(*) counts rows. COUNT(b.id) counts only rows where a bike exists, so it returns 0.
