---
title: Storing data
level: intermediate
---

## Choosing a database from the questions you ask
Most systems live or die by their data. Code can be replaced in a day, but moving five years of data takes months. So interviewers ask: "Which database, and why?" A brand name is not an answer. The answer begins with how the data is used.

Write down four things before you choose:

1. The **access patterns**: the exact questions, such as "the last 50 messages of a conversation" or "all orders of a customer in May".
2. The amounts: size of the data, reads and writes per second.
3. The rules: what must change together or stay unique.
4. The changes you expect: will new kinds of questions come?

### The families

| Kind | How data is stored | Strong at | Weak at |
|---|---|---|---|
| Relational | tables with rows, joined by keys | rules, transactions, new questions | many machines for writes |
| Key-value | one value per key | very fast reads by key | any other question |
| Document | nested JSON-like objects | things read as a whole | joins, rules across documents |
| Wide column | rows sorted inside a partition | huge write loads, range reads | new questions, joins |
| Graph | nodes and edges | paths through many relations | simple bulk work |
| Time series | values by time | metrics, compression, time windows | general data |
| Search index | words to documents | text search, filters, ranking | being the only copy |
| Vector index | lists of numbers | finding similar items | exact answers |

A **relational database** is the right start for most products. It has transactions, constraints such as "this email is unique", and SQL lets you ask questions that you did not plan. One good machine with copies for reading serves very many companies.

### Normal forms and copies of data

In a relational design you store each fact once. The customer's name is in the customer table, and orders hold only the customer id. This is **normalization**. An update touches one place, so data cannot contradict itself. Reading may need several joins.

**Denormalization** stores a copy where it is read, such as the number of comments next to each post. Reads get faster. Each write must now update the copy too, and a bug or a crash can make them differ. Use it when you have measured a slow, frequent read, and plan a job that compares and repairs.

Some copies are not duplicates at all. An order line should store the price at the time of the sale. The product price may change tomorrow, but the order must not.

### Designing a wide-column table

Stores without joins are designed from the question backward: one table per question. The key has two parts. The **partition key** decides which machine holds the data. The **sort key** orders the rows inside the partition.

```text
table messages_by_conversation
  partition key: conversation_id
  sort key:      message_id (grows with time)
  columns:       sender_id, body

question: last 50 messages of conversation c9
  -> one machine, one continuous read, newest first
```

This is very fast, for exactly this question. "All messages that Ben sent" would have to look at every partition. If you need it, you write each message to a second table with the sender as the partition key. A partition must also not grow without end. For a very busy conversation, add the month to the partition key.

You can imitate the idea in a small program, to see why the sort order matters:

```python
from bisect import bisect_left, insort

partitions = {}


def save(conversation, message_id, body):
    insort(partitions.setdefault(conversation, []), (message_id, body))


def before(conversation, message_id, limit):
    rows = partitions.get(conversation, [])
    end = bisect_left(rows, (message_id,))
    return rows[max(0, end - limit):end][::-1]


for number in (5, 1, 4, 2, 3):
    save("c9", number, f"text {number}")
print(before("c9", 5, 2))
```

Output:
```text
[(4, 'text 4'), (3, 'text 3')]
```

The rows are sorted, so the program finds the end position with a few steps and reads neighbors.

### More than one store

Large systems often use several: orders in a relational database, sessions in a key-value store, product search in a search index, pictures in object storage. Each fact must still have one home, the **source of truth**. All others are copies that you can build again. Say in an interview which one is which.

> "NoSQL scales and SQL does not" is a weak sentence. Relational databases can be divided over machines too, and some distributed ones offer SQL with transactions. The real difference is which questions and rules the store supports for you and which ones you must build yourself.

### Exercise

Choose a kind of store for each: money accounts and transfers, a shopping session that ends after 30 minutes, temperature values from 200,000 sensors every 10 seconds, and product descriptions with different fields per category.

### Solution

- Accounts: relational, because a transfer changes two rows together and rules must hold.
- Session: key-value store with an end time per key.
- Sensors: 20,000 writes per second, read by sensor and time range. A time series or wide-column store fits.
- Products: a relational table with a JSON column for the special fields, or a document store. Both read one product as a whole.

### Key points

- Begin with access patterns, amounts and rules, and only then choose the kind of store.
- A relational database is a good start, and you should need a reason to leave it.
- Stores without joins get one table per question, with a partition key and a sort key.
- Every fact has one source of truth, and other copies must be possible to rebuild.

### Questions

Question: How do you choose between a relational and a wide-column database?
Answer: I look at questions and amounts. If I need transactions over several rows, joins and changing questions, I choose relational. If I have very many writes, a few known questions by key and range, and data larger than one machine, a wide-column store fits, and I design one table for each question.

Question: What is denormalization, and what does it cost?
Answer: It stores a copy or a calculated value where it is read, such as a comment count in the post row. Reads need no join. The cost is that each write must update all copies, and they can differ after a bug or crash, so you need repair jobs.

Question: Why should a search index not be the source of truth?
Answer: It is built for finding, not for strict rules and transactions. It is usually updated a little later, and its structure may need a full rebuild when you change how text is processed. If the data lives in a primary store, you can always build the index again.

Question: Why does an order line store the price again?
Answer: It is a different fact. The product table holds the price today, and the order holds the price that the customer agreed to. If the order only pointed to the product, old invoices would change with each price update.

## Indexes, B-trees and LSM trees
A table has 50 million users, and you search one by email. Without help, the database must read every row, a **full scan**. An **index** is a second, sorted structure that says where the rows are. With it, the database needs only a few steps. This is the cheapest and most effective way to make a system faster, so check it before you add caches and servers.

### How a B-tree works

Most databases use a **B-tree** (in most cases the variant called B+ tree). It is a tree of blocks, and each block holds several hundred sorted keys with pointers to the next level. With 300 keys per block, three levels reach 300 * 300 * 300 = 27 million entries, and four levels reach 8 billion. The upper levels are in memory, so a search reads one or two blocks from disk. The leaves are sorted and connected, so ranges such as "from May 1 to May 7" are fast too.

Here is an index on two columns, a query that can use it, and the list of its columns:

```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, city TEXT, age INTEGER);
CREATE INDEX users_city_age ON users (city, age);
INSERT INTO users VALUES (1, 'a@example.com', 'Oslo', 31),
  (2, 'b@example.com', 'Lima', 25), (3, 'c@example.com', 'Oslo', 44);

SELECT id, age FROM users WHERE city = 'Oslo' AND age > 40;
SELECT name FROM pragma_index_info('users_city_age');
```

Output:
```text
id | age
3 | 44
name
city
age
```

Most databases also have a command such as `EXPLAIN`, which shows the plan for a query: an index search, or a scan of the whole table. Look at the plan before and after you create an index.

### Indexes with several columns

An index on `(city, age)` is sorted by city first, and by age inside each city, like a phone list sorted by last name and then first name. So it helps with these filters:

| Filter | Does `(city, age)` help? |
|---|---|
| `city = 'Oslo'` | yes |
| `city = 'Oslo' AND age > 40` | yes, fully |
| `age > 40` | no, or only a little |
| `city > 'M' AND age = 30` | only the city part narrows the range |

The rule: put columns with an equality test first, then the one with a range or the sort order. If the index holds all columns that the query needs, the database does not have to visit the table at all. This is a **covering index**.

### What an index costs

Every insert, and every update of an indexed column, must change the index too. Ten indexes on a table make writes clearly slower and need memory and disk. An index on a column with few different values, such as `is_active` with 95% true, often does not help, because reading most of the table directly is cheaper. Remove indexes that no query uses.

### LSM trees: built for writes

A B-tree changes blocks in place, at many different positions. When a system must take a huge number of writes, another structure fits better. A **log-structured merge tree** (LSM tree) works like this:

1. A write is added to a log on disk, for safety, and goes into a sorted table in memory.
2. When the table in memory is full, it is written to disk as one sorted file that never changes.
3. In the background, **compaction** merges files, and keeps only the newest value of each key.

Writing one large file in order is much faster than many small changes. A read is harder: it looks in memory first and then in several files, from new to old. A **Bloom filter** per file helps. It is a small set of bits that can answer "this key is surely not here" or "perhaps here", so most files are skipped. A delete writes a mark, a **tombstone**, and the data disappears at a later compaction.

```python
memory, files = {}, []


def put(key, value):
    memory[key] = value
    if len(memory) == 2:
        files.append(dict(sorted(memory.items())))
        memory.clear()


def get(key):
    for part in [memory, *reversed(files)]:
        if key in part:
            return part[key]


def compact():
    merged = {}
    for part in files:
        merged.update(part)
    files[:] = [dict(sorted(merged.items()))]


for key, value in [("b", 1), ("a", 1), ("b", 2), ("c", 1), ("a", 9)]:
    put(key, value)
print(files, memory)
print(get("a"), get("b"))
compact()
print(files)
```

Output:
```text
[{'a': 1, 'b': 1}, {'b': 2, 'c': 1}] {'a': 9}
9 2
[{'a': 1, 'b': 2, 'c': 1}]
```

| Point | B-tree | LSM tree |
|---|---|---|
| Writes | change blocks in place | append, merge later |
| Reads by key | steady and fast | may check several files |
| Disk use | half-empty blocks | old values until compaction |
| Risk | slow with random writes | compaction cannot keep up |
| Typical use | relational databases | wide-column stores, many key-value stores |

### Exercise

A shop often runs this query: all orders with `status = 'open'` for one `shop_id`, newest first, only 20 rows. Which index do you create, and why is a single index on `status` worse?

### Solution

Create `(shop_id, status, created_at)`. The two equality columns come first, and inside them the rows are sorted by time. The database jumps to the right place, reads 20 entries backward and stops, with no sorting. An index on `status` alone finds the open orders of all shops, which can be millions, and then must filter and sort them.

### Key points

- An index changes a full scan into a few steps, and it makes writes slower.
- In an index with several columns, put equality columns first and the range or sort column last.
- B-trees are balanced for reads and writes. LSM trees take many writes and pay with compaction and harder reads.
- A Bloom filter can say "surely not here", which saves reads.

### Questions

Question: Why not put an index on every column?
Answer: Each index must be updated on every write and takes disk and memory. Many would never be used, and some, such as a column with only two values, rarely help. Create indexes for real, frequent queries and check the plan.

Question: There is an index on (last_name, first_name). Does it help a search by first name?
Answer: Usually not, because the entries are sorted by last name first, so equal first names are spread over the whole index. You need a separate index that starts with first name.

Question: When would you prefer a storage engine with an LSM tree?
Answer: When writes dominate, such as events, messages or metrics. Writes go to memory and to one sequential file, so they are cheap. Reads by key may check several files, and compaction uses disk and processor time in the background.

Question: What can a Bloom filter tell you, and what can it not?
Answer: It can say for certain that a key is not in a set. If it says yes, the key may be there or not, because false positives happen. A storage engine uses it to skip files that surely do not hold the key.

## Transactions and isolation levels
Mina sends 50 from her account to Omar. The program lowers her balance, then crashes. The money is gone. A **transaction** prevents this. It groups several steps, and the database promises that all of them happen or none.

### ACID

| Letter | Promise |
|---|---|
| Atomicity | all steps or none |
| Consistency | the rules you declared hold after the transaction |
| Isolation | transactions running together do not disturb each other |
| Durability | after "committed", the change survives a crash |

Durability works through a **write-ahead log**. The database first writes the change to a log file on disk, and then tells you "done". The tables themselves are updated later. After a crash it reads the log and repeats what is missing.

```sql
CREATE TABLE accounts (
  name TEXT PRIMARY KEY, balance INTEGER CHECK (balance >= 0)
);
INSERT INTO accounts VALUES ('mina', 80), ('omar', 10);

BEGIN;
UPDATE accounts SET balance = balance - 50 WHERE name = 'mina';
UPDATE accounts SET balance = balance + 50 WHERE name = 'omar';
COMMIT;

BEGIN;
UPDATE accounts SET balance = 0;
ROLLBACK;

SELECT name, balance FROM accounts ORDER BY name;
```

Output:
```text
name | balance
mina | 30
omar | 60
```

### What can go wrong when two run together

Perfect isolation costs speed, so databases offer levels. Each level allows some surprises:

- **Dirty read**: you see a change that is not committed and may be undone.
- **Non-repeatable read**: you read a row twice and get two values, because someone committed in between.
- **Phantom**: you repeat a search and new rows appear.
- **Lost update**: two transactions read 10, both add 1, both write 11. One change is lost.
- **Write skew**: two transactions read the same data, each changes a different row, and together they break a rule.

| Level | Dirty read | Non-repeatable read | Phantom |
|---|---|---|---|
| Read uncommitted | possible | possible | possible |
| Read committed | no | possible | possible |
| Repeatable read | no | no | possible by the standard |
| Serializable | no | no | no |

Real databases differ in the details, so read the page about isolation for the one that you use. Many run at read committed by default. Many also use **multi-version concurrency control** (MVCC): they keep old versions of rows, so readers see a stable picture and do not block writers.

### Write skew in an example

A hospital needs at least one doctor on call. Two are on call. Both ask to leave at the same moment. Each transaction counts two doctors, decides that leaving is fine, and removes one. Each changed its own row, so there is no direct conflict, and nobody is on call. Only serializable isolation, or a lock on something that both share, prevents this.

### Three ways to protect an update

1. **One atomic statement**, when possible: `UPDATE stock SET left = left - 1 WHERE id = 7 AND left > 0`. Then check that one row was changed.
2. **Pessimistic locking**: `SELECT ... FOR UPDATE` locks the row until the end of the transaction. Others wait. Good when conflicts are frequent and the work is short.
3. **Optimistic locking**: each row has a version. You write only if the version is still the one that you read. If not, read again and retry. Good when conflicts are rare or a person edits a form for minutes.

```python
row = {"text": "Hello", "version": 1}


def save(text, expected_version):
    if row["version"] != expected_version:
        return "conflict, read again"
    row.update(text=text, version=expected_version + 1)
    return "saved"


anna_sees = dict(row)
bilal_sees = dict(row)
print(save("Hello all", anna_sees["version"]))
print(save("Hi", bilal_sees["version"]))
print(row)
```

Output:
```text
saved
conflict, read again
{'text': 'Hello all', 'version': 2}
```

In a real database, the test and the write must be one statement: `UPDATE notes SET text = ?, version = version + 1 WHERE id = ? AND version = ?`.

### Deadlocks

Transaction A holds row 1 and wants row 2. B holds row 2 and wants row 1. Neither can go on. This is a **deadlock**. The database notices it and stops one of them with an error, and your code should run that one again. You make deadlocks rare by taking locks always in the same order, for example by smaller id first, and by keeping transactions short.

> Never call another service or wait for a user inside an open transaction. The locks stay for the whole time, and other requests pile up behind them.

### Exercise

Two people buy the last ticket at the same moment. The code reads `left`, checks that it is above zero, and writes `left - 1`. Show a statement that is safe at read committed, and say what the code does with the result.

### Solution

```sql
UPDATE events SET left = left - 1
WHERE id = 7 AND left > 0;
```

The database locks the row for the update. The second statement waits, then sees `left = 0` and changes no row. The code looks at the number of changed rows: 1 means sold, 0 means sold out. Reading first and deciding in the program would leave a gap between the check and the write.

### Key points

- A transaction is all or nothing, and the write-ahead log makes it survive a crash.
- Lower isolation levels are faster and allow surprises such as lost updates and write skew.
- Prefer one atomic statement. Otherwise lock the row or check a version.
- Take locks in a fixed order, keep transactions short, and retry after a deadlock.

### Questions

Question: What is the difference between optimistic and pessimistic locking?
Answer: Pessimistic locking takes a lock before the change, so others wait. Optimistic locking takes none, but checks a version at the moment of writing and fails if someone was faster. The first fits frequent conflicts, the second rare ones or long editing.

Question: What is a lost update, and how can you prevent it?
Answer: Two transactions read the same value, both calculate a new one, and the second write replaces the first. Use an atomic update in one statement, lock the row while reading, check a version, or use a stricter isolation level.

Question: Explain write skew with an example.
Answer: Two doctors are on call and the rule needs at least one. Both transactions see two doctors and each removes its own row. No row is written twice, so simple conflict checks see nothing, but the rule is broken. Serializable isolation or locking a shared row prevents it.

Question: How does a database keep a committed change when the power fails one second later?
Answer: It writes the change to the write-ahead log on disk before it confirms the commit. After the restart it reads the log and applies the changes that had not reached the tables.

## Blob storage and large files
A user uploads a video of 2 GB. Where does it go? Not into a database row: large values fill its memory, make backups slow and cost much more per gigabyte. Not onto the disk of an application server: the next request goes to another server, and the disk dies with the machine. Large files belong into **object storage**, also called blob storage. A **blob** is a piece of data that the store does not look into.

### What object storage is

It is a service that keeps objects under a key. An object has its bytes, some metadata such as the content type, and a key such as `videos/8f2/original.mp4`. The slash in the key is only a character. There are no real folders. You can write an object, read it or a part of it, list keys with a prefix, and delete it.

| Type | What you get | Example use |
|---|---|---|
| Block storage | a raw disk for one machine | the files of a database |
| File storage | shared folders for several machines | old programs that need a file system |
| Object storage | keys and objects over HTTP | photos, videos, backups, logs |

You usually cannot change a part of an object. You write a new one. In return the store grows without planning, and keeps several copies in different places. The services promise very high durability. Reading takes some tens of milliseconds to the first byte, so it is not a place for thousands of tiny reads per page.

### How it keeps data safe

One way is to store three full copies in three places. This needs 200% extra space. The other way is **erasure coding**. The object is cut into, for example, 10 data parts, and 4 extra parts are calculated from them. The 14 parts go to different machines. Any 10 of them are enough to build the object again. So 4 machines can fail, with only 40% extra space. The price is more calculation and more network traffic during repair.

The smallest version of the idea uses one extra part, made with XOR:

```python
parts = [b"alpha", b"bravo", b"delta"]


def xor(blocks):
    result = bytearray(len(blocks[0]))
    for block in blocks:
        for i, byte in enumerate(block):
            result[i] ^= byte
    return bytes(result)


extra = xor(parts)
lost = parts[1]
rebuilt = xor([parts[0], parts[2], extra])
print(rebuilt, rebuilt == lost)
```

Output:
```text
b'bravo' True
```

### Upload without passing through your servers

If the 2 GB go through your application server, a thread and network capacity are busy for minutes. Let the client talk to the storage directly:

```text
1. client -> app:     "I want to upload, 2 GB, video/mp4"
2. app:               checks rights and size, saves a row "pending"
3. app -> client:     a presigned URL, valid for 15 minutes
4. client -> storage: PUT the bytes to this URL
5. storage -> app:    event "object created", the row becomes "ready"
```

A **presigned URL** is an address with a signature made by your server. It allows one action on one key for a short time. The storage checks it, and the client never sees your storage password. Downloads of private files work in the same way.

Do not trust step 5 from the client alone, because it may close the page. Use the event from the storage, and a cleaning job that deletes rows and objects that stay "pending" for a day.

### Large files in parts

Over a phone network, a 2 GB upload will break. A **multipart upload** cuts the file into parts, for example 10 MB each. The client sends several at once and repeats only parts that failed. At the end it says "these parts are the file". Each part has a **checksum**, a short value calculated from the bytes, so damage on the way is noticed.

### Names and metadata

Keep the metadata in your database: owner, original name, size, type, state, and the storage key. Use your own random key, not the file name of the user. Two users will upload `photo.jpg`, and names can contain dangerous characters. A hash of the content as the key gives **deduplication**: the same file is stored once.

> Treat uploads as hostile. Check size and real type, serve them from another domain than your application, and scan them if others will download them.

### Saving money

Most files are read often in the first weeks and then almost never. Storage services have cheaper classes for old data, where reading costs more or takes longer. A **lifecycle rule** moves objects by age and deletes temporary ones. Unfinished multipart uploads also cost space, so add a rule for them.

### Exercise

Users upload profile pictures of up to 10 MB. The page shows them in 64 and 256 pixels. Describe the flow from the choice of the file to the small picture on the page.

### Solution

1. The app checks login and size, creates a row `pending` and returns a presigned URL for a random key in a private bucket.
2. The browser uploads directly.
3. The storage event puts a job into a queue. A worker checks that it is a real image, makes both sizes, and writes them under new keys that contain a hash.
4. The worker sets the row to `ready` with the new keys.
5. The page shows the pictures through a CDN. Until the row is ready, it shows a placeholder.

The original stays private. A failed job can run again, because it writes the same keys.

### Key points

- Files go to object storage, and the database keeps their metadata and key.
- Presigned URLs let clients upload and download directly, for a short time and one object.
- Multipart upload repeats only the failed parts, and checksums find damage.
- Erasure coding gives the safety of several copies with much less space.

### Questions

Question: Why not store images in the relational database?
Answer: They fill its memory and make backups and copies slow, and its storage is expensive. The database also gains nothing, because it cannot search inside the image. Object storage is made for this, and the database keeps the key and the metadata.

Question: What is a presigned URL, and why is it useful?
Answer: It is an address with a signature from your server that allows one operation on one object until a time limit. Clients can upload or download directly, so large files do not occupy your servers, and storage credentials stay secret.

Question: How does erasure coding compare with three copies?
Answer: Three copies need 200% extra space and survive the loss of two. With 10 data parts and 4 calculated parts, you need 40% extra space and survive the loss of any four. Repair needs more reading and calculation, so it fits large, rarely changed objects.

Question: A client uploaded a file but the app never learned about it. How do you handle this?
Answer: Do not depend on the client's last call. The storage sends an event when the object is created, and a regular job compares pending rows with the storage. It completes or deletes them after a time limit.

## Search with an inverted index
A shop has 5 million products, and a customer types "red running shoes". A database query with `LIKE '%shoes%'` must read every row, finds "horseshoes", and misses "shoe". It also cannot say which result is best. Full-text search needs another structure.

### The inverted index

A normal table goes from a document to its words. An **inverted index** goes the other way: from each word to the list of documents that contain it. That list is a **posting list**. To find documents with "red" and "shoes", take both lists and keep the ids that are in both. The lists are sorted by id, so this is one pass through them.

```python
import re
from collections import defaultdict

STOP = {"the", "a", "for", "and"}


def terms(text):
    for word in re.findall(r"[a-z0-9]+", text.lower()):
        if word not in STOP:
            yield word[:-1] if word.endswith("s") else word


index = defaultdict(set)
products = {
    1: "Red running shoes for the road",
    2: "Blue running shirt",
    3: "Shoe polish, red and brown",
}
for number, text in products.items():
    for term in terms(text):
        index[term].add(number)


def search(query):
    lists = [index.get(term, set()) for term in terms(query)]
    return sorted(set.intersection(*lists)) if lists else []


print(search("red shoes"), search("RUNNING shoe"), search("green"))
```

Output:
```text
[1, 3] [1] []
```

### Preparing text

The step from text to terms is called **analysis**. It splits the text, makes it lower case, may remove very common words, and reduces words to a base form, so that "shoes" finds "shoe". It can add synonyms. The query must go through the same steps as the documents, or they will not meet. Each language needs its own analysis. If you change it, you must build the index again.

### Ranking

Users look at the first results only, so the order matters. Classic ranking uses two ideas. A word that appears often in a document says more about it (term frequency). A word that appears in few documents says more than a common one (inverse document frequency). A widely used formula, **BM25**, combines both, limits the effect of many repeats, and corrects for the length of the document. Products then add business signals: popularity, stock, how new it is.

Judge ranking with a list of test queries and known good answers, and with what users click. Do not judge it by one search that you tried yourself.

### Searching on many machines

The index is divided into **shards**, usually by document id. A query goes to all shards at once, each returns its best 10, and one node merges them. This is called **scatter and gather**. The answer is as slow as the slowest shard. Each shard has copies, which carry the read load and survive failures.

Deep pages are expensive: for results 10,001 to 10,010, every shard must return its best 10,010. So limit how far one can page, or continue after the last seen result.

### Keeping the index up to date

The database is the source of truth, and the index is a copy. There are three ways to feed it:

- The application writes to both. If the second write fails, they differ. Avoid this.
- A stream of database changes, called **change data capture**, sends each committed change to an indexer. This is the usual choice.
- A nightly full build, which is simple and old by up to a day. Useful as a repair next to the stream.

New documents become visible after a short delay, often around a second. For a product search nobody notices. For "my own new document is missing", show it from the database.

To change the structure, build a second index beside the first, feed both, and then switch a name from old to new.

### Meaning, not only words

A user who types "warm jacket" also wants "winter parka". An inverted index finds only shared words or synonyms that you listed. **Vector search** turns text into a long list of numbers, so that texts with close meaning get close numbers, and finds the nearest ones. It is strong with meaning and weak with exact values such as part numbers. Many systems run both and combine the two lists.

> Filter by rights inside the search, not after it. If you take the best 10 and then remove 8 that the user may not see, the page is almost empty, and the count of hits can still reveal secrets.

### Exercise

Your shop adds "in stock only" as a filter. The stock changes 500 times per second. Would you keep the exact stock number in the search index? Explain your design.

### Solution

No. Store only a flag `in_stock` in the index, and update it when it changes between true and false. That happens much less often than each change of the number. The flag may be some seconds old, which is fine for a list. The product page and the checkout read the exact number from the database. If an item was just sold out, the checkout refuses it.

### Key points

- An inverted index maps each term to the documents that contain it.
- Documents and queries must pass through the same analysis.
- A query goes to all shards, and the best results are merged.
- The index is a copy fed by a stream of changes, and it is a little behind.

### Questions

Question: What is an inverted index?
Answer: It maps each term to a sorted list of the documents that contain it. A search for two words intersects two lists instead of reading all documents. It usually stores positions and counts as well, for phrases and ranking.

Question: How would you keep a search index in step with the database?
Answer: Write only to the database and send each committed change to an indexer through change data capture or an outbox. The indexer must handle repeats and order by version. A regular comparison or full rebuild repairs what was missed.

Question: Why is page 1,000 of a search result expensive?
Answer: Each shard must find and return all of its best results up to that page, because nobody knows which shard holds them. The merging node sorts all and throws nearly everything away. So systems limit the depth or continue from the last result.

Question: A user saves a document and does not find it by search one second later. Is this a bug?
Answer: Usually it is the normal delay of the index, which receives changes after the database. If it matters, show the user's own new documents from the database, or tell the user that it will appear shortly. If the delay grows, watch the indexer.
