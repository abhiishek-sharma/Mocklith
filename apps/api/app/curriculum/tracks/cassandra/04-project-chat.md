---
title: Project: messages for a chat app
level: advanced
---

## Designing and building chat storage
A chat app has 2 million users and rooms with 2 to 5,000 members. People open a room and see the newest messages, scroll back, and see a list of their rooms with the last message on top. Messages stay for two years. We design the tables, test the important logic, and check the load.

### Step 1: questions

| No. | Question | Known | Order |
|---|---|---|---|
| 1 | newest messages of a room, and older ones | room | newest first |
| 2 | rooms of a user with the last message | user | last active first |
| 3 | members of a room | room | none |

### Step 2: messages

The busiest room gets about 20,000 messages a day at 300 bytes. That is 6 MB a day and 180 MB a month. A bucket of one week gives about 42 MB and 140,000 rows in the worst case, which is acceptable.

```sql
CREATE TABLE messages_by_room (
  room_id    uuid,
  week       int,
  message_id timeuuid,
  author_id  uuid,
  body       text,
  PRIMARY KEY ((room_id, week), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC)
  AND default_time_to_live = 63072000
  AND compaction = {
    'class': 'TimeWindowCompactionStrategy',
    'compaction_window_unit': 'DAYS', 'compaction_window_size': 30
  };
```

Two years in windows of 30 days give about 24 files for each node, which is a good number. When somebody deletes a message, do not delete the row. Set `body` to an empty text and add a column `removed`. The app shows "message removed", and there is no tombstone in the middle of the partition.

### Step 3: the reader over buckets

This is the part with the most errors, so put it in one function and test it without a database.

```python
from datetime import date, timedelta


def week_number(day):
    return (day - date(2020, 1, 6)).days // 7


def newest(fetch, room, day, wanted, max_weeks=104):
    """Collect messages, newest first, going back week by week."""
    found, week = [], week_number(day)
    for step in range(max_weeks):
        found += fetch(room, week - step, wanted - len(found))
        if len(found) >= wanted:
            break
    return found, step + 1


store = {}
start = date(2026, 1, 5)
for n in range(6):
    day = start + timedelta(days=9 * n)
    store.setdefault(("r1", week_number(day)), []).insert(0, f"m{n}")


def fetch(room, week, limit):
    return store.get((room, week), [])[:limit]


print(newest(fetch, "r1", date(2026, 3, 1), 3))
print(newest(fetch, "empty", date(2026, 3, 1), 3)[1])
```

Output:
```text
(['m5', 'm4', 'm3'], 5)
104
```

The week number counts from a fixed Monday, so there are no problems with week 53 at the end of a year. The second line shows a weakness: an empty room costs 104 queries. So the table of rooms gets a column with the week of the first message, and the loop stops there.

### Step 4: the list of rooms

"Last active first" would need the time in the key, and then every message would delete and insert a row for each member. In a room with 5,000 members, one message would cause 10,000 writes and many tombstones. So the design is different:

```sql
CREATE TABLE rooms_by_user (
  user_id uuid,
  room_id uuid,
  name    text,
  joined_at timestamp,
  PRIMARY KEY (user_id, room_id)
);

CREATE TABLE room_state (
  room_id uuid PRIMARY KEY,
  first_week int,
  last_message_at timestamp,
  last_preview text
);
```

The app reads the rooms of the user, then `room_state` for each in parallel, and sorts in memory. A user has at most a few hundred rooms. A message now writes two rows and not 10,000. `room_state` is overwritten with every message, so choose leveled compaction for it.

This is the general choice between **fan out on write** and **fan out on read**. Copy to all receivers when there are few and they read often. Collect at reading time when one write has thousands of receivers.

### Step 5: writing a message

```python
def post_message(session, statements, room_id, author_id, message_id, body, now):
    if len(body) > 4000:
        raise ValueError("message too long")
    week = week_number(now.date())
    session.execute(
        statements["add"], (room_id, week, message_id, author_id, body)
    )
    session.execute_async(statements["state"], (room_id, now, body[:80]))
```

The client creates `message_id` before the first attempt. If the request times out and is repeated, the same row is written again and nobody sees the message twice. The first write waits with `LOCAL_QUORUM`. The preview uses `LOCAL_ONE`, since the next message replaces it anyway. Real code must also look at the result of the asynchronous call and log errors.

### Step 6: check with load

Write test data with the real sizes before you trust the design. The tool `cassandra-stress` comes with Cassandra and can use your table. Look at the 99th percentile and not at the average. Then stop one node in the middle of the test. Requests at `LOCAL_QUORUM` must go on. Start it again and see how the hints are delivered.

### Exercise

The product wants "number of unread messages in each room". A user reads a room, and new messages arrive. How would you store this?

### Solution

Do not count with a counter for each member, since a message in a large room would again cause thousands of writes. Store for each user and room only the id of the last message that was read: `PRIMARY KEY (user_id, room_id)` with a column `last_read timeuuid`. The app counts messages after this id in the current buckets, with a limit: `SELECT message_id ... WHERE message_id > ? LIMIT 100`, and shows "99+" above that. It writes the position at most every few seconds while the user reads.

### Key points

- Questions first, then the size of the largest partition, then the tables.
- Put bucket logic into one tested function, and limit how far back it goes.
- Avoid moving rows with every event; sort small lists in the application.
- Let the client create ids, so a repeated write does no harm.

### Questions

Question: Why does the chat design not keep the last activity time in the key of rooms_by_user?
Answer: Key columns cannot be updated. Each message would delete and insert a row for every member, so a large room causes thousands of writes and tombstones for one message. The app reads the state of the user's few hundred rooms and sorts them itself.

Question: How are double messages after a retry prevented?
Answer: The client creates the timeuuid of the message once and sends the same id with every attempt. The primary key is then the same, so the second write replaces the first with equal values. The operation is idempotent.

Question: What is the difference between fan out on write and fan out on read?
Answer: On write, one event is copied to the list of every receiver, so reading is one partition. On read, the event is stored once, and each reader collects from several places. The first suits few receivers and many reads, and the second suits senders with very many receivers. Large systems mix both.
