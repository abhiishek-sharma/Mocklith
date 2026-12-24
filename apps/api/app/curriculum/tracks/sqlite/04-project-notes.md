---
title: Project: an offline notes store
level: advanced
---

## Building a notes store with search and sync
You will build the data layer of a notes app. It must work without a network, find notes by their words, and later send changes to a server. All code goes into one Python file and uses only the standard library.

### Step 1: decide what must hold

- A note has a title, a body and a time of the last change.
- Each change, also a deletion, must reach the server exactly once, even after a crash.
- Search must follow each change.

The second point leads to the **outbox** pattern: each change writes a row into a table `outbox`, in the same transaction as the change. A background job sends the rows and removes them after the server has confirmed.

### Step 2: the schema

```python
SCHEMA = """
CREATE TABLE note (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    body TEXT NOT NULL DEFAULT '',
    changed_at INTEGER NOT NULL
) STRICT;
CREATE INDEX note_changed ON note (changed_at DESC);

CREATE TABLE outbox (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    note_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('save', 'delete')),
    data TEXT CHECK (data IS NULL OR json_valid(data))
) STRICT;

CREATE VIRTUAL TABLE note_fts USING fts5(id UNINDEXED, title, body);
CREATE TRIGGER note_fts_insert AFTER INSERT ON note BEGIN
    INSERT INTO note_fts VALUES (new.id, new.title, new.body);
END;
CREATE TRIGGER note_fts_update AFTER UPDATE ON note BEGIN
    DELETE FROM note_fts WHERE id = old.id;
    INSERT INTO note_fts VALUES (new.id, new.title, new.body);
END;
CREATE TRIGGER note_fts_delete AFTER DELETE ON note BEGIN
    DELETE FROM note_fts WHERE id = old.id;
END;
"""
```

The id is a UUID made by the app, because notes are created on several devices without asking a server. `seq` uses `AUTOINCREMENT`, so a number never comes back.

The search table has its own copy of the text here. That is simple, because `note` has a text key. The price is that `DELETE FROM note_fts WHERE id = ...` scans the search table. For more than some thousand notes, add an integer key next to the UUID, and use it as the rowid of the search table.

### Step 3: the store

```python
import json
import sqlite3
from contextlib import contextmanager


class NoteStore:
    def __init__(self, path):
        self.con = sqlite3.connect(path, timeout=5, isolation_level=None)
        self.con.execute("PRAGMA journal_mode = WAL")
        self.con.execute("PRAGMA foreign_keys = ON")
        if self.con.execute("PRAGMA user_version").fetchone()[0] == 0:
            self.con.executescript(
                "BEGIN IMMEDIATE;" + SCHEMA + "PRAGMA user_version = 1; COMMIT;"
            )

    @contextmanager
    def writing(self):
        self.con.execute("BEGIN IMMEDIATE")
        try:
            yield self.con
        except BaseException:
            self.con.execute("ROLLBACK")
            raise
        self.con.execute("COMMIT")

    def save(self, note_id, title, body, now):
        with self.writing() as con:
            con.execute(
                "INSERT INTO note VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE"
                " SET title = excluded.title, body = excluded.body,"
                " changed_at = excluded.changed_at",
                (note_id, title, body, now),
            )
            data = json.dumps({"title": title, "body": body, "changed_at": now})
            con.execute(
                "INSERT INTO outbox (note_id, action, data) VALUES (?, 'save', ?)",
                (note_id, data),
            )
```

Everything that writes goes through `writing`. The time is an argument, which makes tests simple. `delete` looks alike: one `DELETE FROM note` and one outbox row with the action `delete` and no data.

### Step 4: search

```python
    def search(self, text):
        words = text.replace('"', " ").split()
        if not words:
            return []
        query = " ".join(f'"{word}"*' for word in words)
        return self.con.execute(
            "SELECT id, title, snippet(note_fts, 2, '[', ']', '...', 8)"
            " FROM note_fts WHERE note_fts MATCH ?"
            " ORDER BY bm25(note_fts, 0, 10, 1) LIMIT 20",
            (query,),
        ).fetchall()
```

The weights are for `id`, `title` and `body`. `snippet` shows about 8 words of column 2, the body, around the match.

### Step 5: sending changes

```python
    def send_changes(self, send):
        rows = self.con.execute(
            "SELECT seq, note_id, action, data FROM outbox ORDER BY seq LIMIT 50"
        ).fetchall()
        for seq, note_id, action, data in rows:
            send({"seq": seq, "id": note_id, "action": action, "data": data})
            with self.writing() as con:
                con.execute("DELETE FROM outbox WHERE seq = ?", (seq,))
        return len(rows)
```

`send` is a function that calls the server and raises an exception on failure. It runs **outside** of any transaction, so a slow network never blocks the app. If the program stops after `send` and before the `DELETE`, the change is sent again at the next start. So the server must accept the same change twice without harm. It can keep the pair of device id and `seq` with a unique constraint. Exactly once is reached by "at least once" plus a receiver that ignores repeats.

### Step 6: try it

With the class complete, this session

```python
store = NoteStore(":memory:")
store.save("n1", "Garden", "Buy a hose and seeds", 100)
store.save("n2", "Trip", "Pack the garden chairs", 200)
store.save("n1", "Garden", "Buy a hose", 300)
print(store.search("gard"))
sent = []
print(store.send_changes(sent.append), [item["seq"] for item in sent])
print(store.send_changes(sent.append))
```

prints:

```text
[('n1', 'Garden', 'Buy a hose'), ('n2', 'Trip', 'Pack the [garden] chairs')]
3 [1, 2, 3]
0
```

The match in the title is first. To test a crash, pass a `send` that raises an error at the second call. Two rows must stay in the outbox.

### Step 7: changes from other devices

When the server sends a note that another device has changed, the app must not write it to the outbox, or it would go round in circles. So add a method `apply_remote` without the outbox row. For a conflict, "the later change wins" is simple: update only `WHERE excluded.changed_at > note.changed_at`. It loses the older text and trusts the clocks of the devices. If that is not acceptable, keep the losing text as a second note.

### Exercise

A user edits one note 200 times while offline. All 200 versions wait in the outbox. Change `save` so that only the newest waiting version is sent.

### Solution

Before the new outbox row is written, delete older ones for the same note in the same transaction:

```python
con.execute(
    "DELETE FROM outbox WHERE note_id = ? AND action = 'save'", (note_id,)
)
```

The new row gets a higher `seq`, so the order against other notes stays right. An index on `outbox (note_id)` keeps it fast. One danger remains: `send_changes` may be sending an old row at this moment. Its later `DELETE` by `seq` finds nothing, which is harmless, and the newer row is sent after it.

### Key points

- An outbox row in the same transaction as the change guarantees that no change is lost.
- Never call the network inside a transaction.
- Sending again must be harmless for the receiver.
- One method for all writes keeps the transaction rules in one place.

### Questions

Question: What is the outbox pattern, and which problem does it solve?
Answer: A change and a note "this must be sent" are written in one database transaction. A separate job sends the waiting rows and removes them after success. Without it, a crash between saving and sending would lose the message, or a message would be sent for a change that was rolled back.

Question: Why are the ids of the notes UUIDs and not INTEGER PRIMARY KEY numbers?
Answer: Several devices create notes while offline. Counting numbers would clash when they meet on the server. A UUID can be made on each device without asking. The cost is a larger key and random places in the index, which is fine for some thousand notes.

Question: The server confirms a change, and the app crashes before it deletes the outbox row. What happens?
Answer: At the next start, the change is sent again. The server recognizes it by device and sequence number, or saving the same content twice changes nothing. So the final state is right, although the message was delivered twice.

Question: Why does send_changes not hold a transaction during the network call?
Answer: A write transaction would block all other writes for as long as the network needs, maybe 30 seconds. Users could not save notes meanwhile. Reading the rows, sending without a lock and deleting in a short transaction avoids this.
