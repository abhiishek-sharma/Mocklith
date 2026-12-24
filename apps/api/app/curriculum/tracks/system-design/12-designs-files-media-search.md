---
title: Worked designs: files, media, search and caches
level: advanced
---

## Design a file storage and sync service
A user puts a file into a folder on the laptop, and it appears on the phone. Two people share a folder. Someone edits a 1 GB file, and only the changed part is sent. That is the product.

### Requirements

- Upload, download, and automatic sync over several devices.
- Shared folders with read or write rights.
- Old versions for 30 days.
- Qualities: no file is ever lost or silently overwritten, sync within some seconds, little traffic.
- Out: editing one document together at the same time.

### Numbers

50 million users, 10 million active per day. Each has 5 GB on average, so 250 PB of file data. Each active user changes 10 files per day: 100 million changes, about 1,200 per second. If a change sends 1 MB on average, that is 100 TB of upload a day. Metadata: 50 million users with 1,000 files each are 50 billion rows, so this table must be sharded.

### The main idea: blocks

Cut each file into **blocks** of about 4 MB and name each block by the hash of its content. A file version is then just a list of hashes.

- Change one part of a file: only the changed blocks are uploaded.
- The same block in two files is stored once.
- A broken upload continues with the missing blocks.
- The hash shows whether a block was damaged.

```python
import hashlib

store = {}


def split(data, size=4):
    return [data[i:i + size] for i in range(0, len(data), size)]


def upload(data):
    names, sent = [], 0
    for block in split(data):
        name = hashlib.sha256(block).hexdigest()[:6]
        if name not in store:
            store[name] = block
            sent += len(block)
        names.append(name)
    return names, sent


first, sent = upload(b"AAAABBBBCCCC")
print(len(first), "blocks,", sent, "bytes sent")
second, sent = upload(b"AAAAXXXXCCCC")
print(len(second), "blocks,", sent, "bytes sent")
print(b"".join(store[name] for name in first))
```

Output:
```text
3 blocks, 12 bytes sent
3 blocks, 4 bytes sent
b'AAAABBBBCCCC'
```

With fixed borders, one inserted byte at the start moves all later blocks, and all hashes change. A better method sets the borders by the content itself (**content-defined chunking**): a border is where a rolling hash of the last bytes has a certain pattern. Then an insertion changes only the blocks near it.

### API and data

| Call | Purpose |
|---|---|
| `POST /blocks/check` with hashes | which ones are missing? |
| `PUT` to a presigned URL | upload one block |
| `POST /files/{id}/versions` with `base`, hashes | save a new version |
| `GET /changes?after=5120` | what is new in my folders? |

```text
files:    file_id (key), folder_id, name, current_version, deleted
versions: file_id + version (key), block_hashes, size, device, created_at
changes:  folder_id (partition), change_no (sort), file_id, version
members:  folder_id + user_id (key), role
```

### Drawing

```text
device client -> API -> metadata service -> metadata database
     |                        |
     |                        +-> change event -> notifier -> other devices
     |
     +--- blocks, presigned URLs ---> object storage
```

The client on the device is a real part of the system. It watches the folder, cuts files, keeps a small local database of hashes and versions, and works offline.

### Deep dive: one sync

1. The client sees a changed file, cuts it, and asks which hashes are missing.
2. It uploads these blocks directly to object storage.
3. It asks to save a new version with the list of hashes and the version on which its change is based.
4. The server checks in one transaction that the current version is still the base, writes the version and an entry in `changes`, and raises the number.
5. Other devices hear "something is new" over a long poll or an open connection, ask for the changes after their last number, and load the missing blocks.

The order is important: blocks first, metadata last. So a version never points to missing data.

### Deep dive: conflicts

Ana and Ben both change version 5 while Ben is offline. Ana saves version 6. When Ben comes back, his base is 5, but the current version is 6. The server refuses. The client then saves his file as a separate copy, for example "report (conflict Ben)", and both users see it. This may be ugly, but no work is lost. The system cannot merge unknown file types.

### Deep dive: deleting blocks

A block may be used by many versions. When old versions end, some blocks have no users. Counting users per block is risky under crashes. A safer way is a regular job that collects all hashes in use, compares them with the storage, and deletes blocks that have not been used and are older than some days. The age limit protects blocks that were just uploaded and are not yet in a version.

### Trade-offs

Sharing blocks between all users saves space, but it can reveal that a certain file already exists on the server, because the upload is skipped. Many services share blocks only within one account. Smaller blocks save traffic on small changes, and cost more metadata and more requests.

### Exercise

A user moves a folder with 10,000 files to another folder. What does your design do, and how do you make it cheap?

### Solution

No block changes, so nothing is uploaded. If each file row has its `folder_id`, only the parent of the moved folder changes: one row in a `folders` table with `parent_id`. If paths were stored as text in each file, 10,000 rows would change. If the target is a shared folder, the rights change, so the change must appear in the change list of both the old and the new members.

### Key points

- Cut files into blocks that are named by their hash, and store versions as lists of hashes.
- Upload blocks first, then save the metadata in one transaction.
- A version is saved only if its base is still current. Otherwise make a conflict copy.
- Each folder has a numbered list of changes, so devices can catch up.
- Remove unused blocks with a careful background job.

### Questions

Question: How does a client know what changed while it was offline?
Answer: Each folder has a list of changes with a growing number. The client remembers the last number that it handled and asks for everything after it. A push message only says that there is something new, so a lost message does no harm.

Question: Why upload blocks before the metadata?
Answer: If the client dies in the middle, there are only some blocks that nobody uses, and a job removes them later. In the other order, other devices could see a version whose blocks do not exist.

Question: Two people edit the same file offline. What happens?
Answer: The first to sync creates the next version. The second one's change is based on the old version, so the server refuses, and the client stores it as a separate conflict copy. The system does not choose a winner, because it cannot know which work is less important.

Question: What is content-defined chunking good for?
Answer: Block borders depend on the content, not on fixed positions. If someone inserts bytes at the start of a file, only the blocks near the change get new hashes, and the rest is recognized as known. With fixed blocks, everything after the insertion would be new.

## Design a video platform
Users upload videos of any format, and others watch them on phones, laptops and televisions with good or bad networks. The hard parts are the work after the upload and the huge traffic while watching.

### Requirements

- Upload up to 10 GB, even over a weak network.
- Watch with a quick start and no stops, in a quality that fits the network.
- Title, description, number of views.
- Qualities: playback always works. A new video may need some minutes before it is ready.
- Out: comments, recommendations, live video.

### Numbers

500,000 uploads per day with 300 MB each are 150 TB per day of originals. The versions in other sizes add about the same again. 100 million daily viewers watch 30 minutes at 3 megabits per second. That is 100 million * 1,800 s * 3 Mbit = 5.4 * 10^11 megabits, or about 68 PB per day. On average this is 6,000 gigabits per second. No central servers can or should send this. The CDN is the heart of the design.

### How streaming works

A video file is not sent as one piece. It is cut into **segments** of 2 to 6 seconds, and each segment exists in several qualities. A small text file, the **manifest**, lists them. The player loads the manifest, then segment by segment. For each segment it chooses the quality by the speed that it just measured and by how many seconds it has in reserve. This is **adaptive bitrate streaming**. All of it is plain files over HTTP, so any CDN can cache it.

```python
QUALITIES = [(0.4, "240p"), (1.2, "480p"), (3.0, "720p"), (6.0, "1080p")]


def choose(speed_mbit, buffer_seconds):
    if buffer_seconds < 5:
        return QUALITIES[0][1]
    usable = speed_mbit * 0.8
    best = QUALITIES[0][1]
    for needed, name in QUALITIES:
        if needed <= usable:
            best = name
    return best


history = [(8.0, 0), (8.0, 12), (4.0, 14), (1.0, 9), (1.0, 3), (8.0, 11)]
print([choose(speed, buffer) for speed, buffer in history])
```

Output:
```text
['240p', '1080p', '720p', '240p', '240p', '1080p']
```

The first segment is small, so the picture appears at once. The factor 0.8 is a reserve, because the speed changes.

### Data and API

```text
videos:   video_id (key), owner_id, title, state, duration, manifest_key
segments: only files: video_id/720p/00042.m4s
jobs:     video_id + step (key), state, attempts
views:    video_id + hour (key), count
```

`POST /videos` returns an id and an upload address for parts. `GET /videos/{id}` returns the data and the address of the manifest on the CDN.

### Drawing

```text
uploader -> multipart upload -> storage (originals)
                                    | event
                                    v
                        job controller -> queue -> workers
                          split -> encode pieces in parallel -> join
                                    |
                                    v
                        storage (segments, manifests, pictures)
                                    |
viewer <---- CDN edges <---- CDN middle layer (few misses)
```

### Deep dive: encoding

Encoding is heavy work for processors: one hour of video can take longer than an hour on one machine for all qualities. So cut the original into pieces of some seconds, encode pieces and qualities on many machines at once, and join them. A controller stores the steps of each video and starts the next one when the previous ones are done. Each job writes to a fixed name, so it can be repeated after a crash. This work can run on cheap machines that the provider may take back, because a lost piece is quickly done again.

Make the lowest quality first and publish it, so that the video can be watched early. Encode the expensive modern formats only for videos that become popular.

### Deep dive: delivery

A few videos get most of the views. They stay in the edges. The long tail of rarely watched videos misses at the edge, and a middle layer in the CDN catches these misses so that the storage sees each segment only a few times. The first segments of popular videos can be put into the edges in advance.

Private videos need signed addresses with a short life, checked by the CDN.

### Deep dive: counting views

Do not write one row per view into the main database. The player sends events, such as "watched 30 seconds", into a stream. A stream job removes repeats by session, adds up per minute, and updates the counters. The number shown may be some minutes old. If money depends on it, a batch job calculates the exact number at night and removes robots.

### Trade-offs

Short segments let the player react faster and start sooner, but cost more requests and compress less well. More qualities fit more devices and cost storage and encoding time. Storing seldom watched videos only in two or three qualities, and making others when asked, saves much money.

### Exercise

A popular creator publishes a video at 18:00, and two million people open it in the first minute. Which parts are in danger, and what do you prepare?

### Solution

- CDN: all edges miss at the same time and ask the origin for the same segments. The edges should send only one request per segment to the middle layer and let others wait, and you can load the first minutes into them before 18:00.
- The API for the video data: keep the row in a local cache of each server for some seconds.
- The view counter: events go to a stream, with several keys for this video, so that no single partition is too hot.
- Encoding is finished before, because the video was uploaded earlier and set to "public at 18:00".

### Key points

- Video is served as short segments in several qualities, and the player chooses.
- Upload goes directly to storage. Encoding runs as many repeatable jobs.
- The CDN carries nearly all traffic, with a middle layer for rare videos.
- Views are counted by a stream, not in the request.

### Questions

Question: What is adaptive bitrate streaming?
Answer: The video is stored in several qualities, each cut into segments of a few seconds. The player measures the network and its buffer and chooses the quality for each next segment. So the picture gets worse for a moment, but it does not stop.

Question: Why do you cut a video before encoding it?
Answer: Pieces can be encoded on many machines in parallel, so a long video is ready in minutes. If a machine fails, only a small piece is repeated. The pieces are joined and offered as segments.

Question: Where would you save money in this design?
Answer: In traffic and storage: better compression for popular videos, a high hit rate at the CDN, fewer qualities and cheaper storage for old, seldom watched ones, and encoding on machines that can be interrupted.

Question: What does the user see between upload and the end of encoding?
Answer: The state of the video, such as "processing 40%". The lowest quality is made first, so the video can already be watched while better versions are added to the manifest later.

## Design a web crawler
A crawler visits web pages, saves them, finds the links in them, and goes on. It feeds a search engine or an archive. The program for one site has twenty lines. The one for a billion pages needs a design.

### Requirements

- Start from a list of addresses and follow links.
- Save the content of HTML pages. Out: running scripts, images.
- 1 billion pages per month, and visit pages again when they may have changed.
- **Politeness**: never load a site too fast, and respect its `robots.txt`, a file in which a site says what crawlers may visit.
- Survive traps, broken pages and lost machines.

### Numbers

1 billion pages a month are about 400 per second, so plan 800. At 100 KB per page, that is 40 MB per second, or 100 TB a month, perhaps 25 TB compressed. A page load takes about 1 second, mostly waiting, so by Little's law 800 loads are open at once. A few machines with asynchronous input and output can do that. If each page has 50 links, 40,000 addresses per second must be checked for "already known".

### Drawing

```text
seed list -> URL frontier -> fetchers -> page store
                 ^              |            |
                 |              v            v
                 |          DNS cache     parser -> links
                 |                                    |
                 +---- new? <--- seen filter <--- normalize
```

### Data

```text
urls:  url_hash (key), url, host, state, last_visit, next_visit, etag
hosts: host (key), robots_rules, delay, next_allowed, errors
pages: object storage, key = url_hash/time, compressed
```

### Deep dive: the frontier

The **frontier** is the list of addresses to visit. It is more than a queue, because it must answer: which important page may I load now without disturbing a site?

Use two layers. In the front, several queues by priority. In the back, one queue per host, each owned by a single worker, and a heap ordered by the time when a host may be asked again. A worker takes the host with the earliest time, loads one page, and puts the host back with "now + delay". Hosts are divided over machines by hash of the host name. So politeness needs no talk between machines, and connections and `robots.txt` can be used again.

```python
import heapq
from collections import deque

queues = {
    "a.example": deque(["/1", "/2", "/3"]),
    "b.example": deque(["/x"]),
}
DELAY = 2
ready = [(0, host) for host in queues]
heapq.heapify(ready)
clock = 0
while ready:
    allowed_at, host = heapq.heappop(ready)
    clock = max(clock + 1, allowed_at)
    print(clock, host + queues[host].popleft())
    if queues[host]:
        heapq.heappush(ready, (clock + DELAY, host))
```

Output:
```text
1 a.example/1
2 b.example/x
3 a.example/2
5 a.example/3
```

Between two pages of the same host there is always a pause, and other hosts use the time.

### Deep dive: seen before?

The same page has many addresses. First **normalize**: lower-case host, no fragment after `#`, sorted parameters, no known tracking parameters. Then look up the hash. With 10 billion known addresses and 16 bytes each, that is 160 GB, so it is spread over the machines by host. A Bloom filter in memory answers most lookups. With about 10 bits per entry, it wrongly says "seen" in about 1% of cases, so check the store when it says yes, or accept that a few pages are missed.

Different addresses can also give the same text. Compare a hash of the content to find exact copies. To find near copies, such as the same article with another date, use a fingerprint in which similar texts get similar values, such as **SimHash**.

### Deep dive: traps and trouble

- **Endless pages**: a calendar with a "next month" link never ends. Limit the depth and the number of pages per host.
- **Slow or huge answers**: set time limits and a maximum size.
- **Errors**: after a 429 or 503, make the delay for this host much longer. After many failures, leave it for a day.
- **DNS** is slow and is asked all the time, so keep your own cache.
- **Dangerous targets**: a link may point to an inner address of your own network. Refuse private addresses after the name has been resolved.

### Visiting again

A news page changes every minute, and an old article never. Measure how often a page has changed at past visits, and shorten or lengthen the time to the next visit. Send the saved `ETag`, so that an unchanged page costs only a 304.

### Restart

The frontier and the state of each address are on disk. If a fetcher dies after loading and before saving, the page is loaded once more. That is harmless. Machines report heartbeats, and a dead one's hosts go to others.

### Trade-offs

Strict politeness makes large sites slow to crawl: at one page per second, a site with 10 million pages needs 116 days. So use a faster rate where the site allows it, and choose important pages first. Exact duplicate checks cost storage, and a Bloom filter costs a few lost pages.

### Exercise

Your crawler spends 30% of its time on one shop where each filter combination creates a new address. How do you find this automatically, and what do you do?

### Solution

Measure per host how many loaded pages have content that is already known or nearly the same. If the share is high, the host gets a smaller budget. Look for parameters that do not change the content: load some addresses with and without the parameter `sort`, and if the text is the same, remove the parameter in the normalization for this host. A fixed limit of pages per host is the safety net.

### Key points

- The frontier combines priority with politeness: one queue per host and a time when it may be asked again.
- Divide work by host, so that each site is handled by one worker.
- Normalize addresses, check them with a hash, and compare content for copies.
- Limits on depth, pages, size and time protect against traps.
- State on disk makes restarts harmless.

### Questions

Question: How do you make sure that a crawler does not overload a site?
Answer: Each host has its own queue and belongs to one worker, which waits a delay between two pages. The delay follows the site's rules and gets longer after errors or slow answers. The crawler also reads robots.txt before the first page.

Question: How do you avoid loading the same page twice?
Answer: Normalize the address, hash it and look it up in a store of known addresses, with a Bloom filter in front for speed. After loading, compare a hash of the content, because different addresses can show the same text.

Question: What are the risks of a Bloom filter here?
Answer: It can say "seen" for an address that is new, so a small share of pages is never visited. It never says "new" for a known one. Choose the size so that the share is acceptable, or check the exact store when the filter says yes.

Question: What is a crawler trap, and how do you escape?
Answer: It is a site that produces endless new addresses, by accident or on purpose, such as a calendar. Limits on depth and pages per host stop it, and a high share of copies in the content is a sign to lower the budget.

## Design autocomplete for a search box
The user types "wea", and below the field appear "weather", "weather tomorrow", "wearable". The list must be there before the next key is pressed.

### Requirements

- For a prefix, return the 8 best completions, by popularity.
- New trends appear within an hour.
- Answers in under 50 milliseconds at the server, including the slowest percent.
- Harmful suggestions can be removed at once.
- Out: personal results, except as an extension.

### Numbers

100 million searches a day, and about 6 requests per search while typing: 600 million, 7,000 per second, 20,000 at peak. The set of stored queries is limited to those asked at least some times: 50 million with about 25 characters, so 1.25 GB of text. With the structures around it, some tens of GB. This fits into the memory of one machine, so you copy it for speed and shard it only later.

### API and data

`GET /suggest?q=wea&lang=en` returns a list. It is a GET, so browsers and CDNs can cache it. For one or two letters, the same few answers serve everyone, so the hit rate is very high.

### Finding by prefix

A **trie** is a tree in which each edge is a letter. All words with the same beginning share a path. Walk down three letters, and everything below is a candidate. But below "w" there are millions of queries, and collecting and sorting them takes too long. So store the finished top 8 in each node. The lookup is then a walk of a few steps and a read.

```python
from collections import defaultdict

counts = {"weather": 90, "weather tomorrow": 40, "wearable": 25,
          "web design": 60, "wedding": 30, "water": 70}
TOP = 3


def build(counts):
    best = defaultdict(list)
    for query, count in sorted(counts.items(), key=lambda item: -item[1]):
        for end in range(1, min(len(query), 20) + 1):
            entries = best[query[:end]]
            if len(entries) < TOP:
                entries.append(query)
    return best


best = build(counts)
print(best["we"])
print(best["wea"])
print(best["xyz"] if "xyz" in best else [])
```

Output:
```text
['weather', 'web design', 'weather tomorrow']
['weather', 'weather tomorrow', 'wearable']
[]
```

This version is a table from prefix to its list, which gives the same answers as a trie with stored lists. It uses more memory and is easy to shard and to keep in a key-value store. Queries are sorted by count first, so each list fills with the best ones and then stops.

### Drawing

```text
browser -> CDN -> suggest servers (index in memory)
                        ^
                        | new file every hour
search logs -> stream -> counts per hour -> build job -> file in storage

block list ----------------------------> suggest servers (at once)
```

### Deep dive: building the index

Reading and writing are fully separate. A job takes the counts of searches, gives newer ones more weight, removes rare ones (they are often typing errors or private data), and applies the block list. It builds the complete index and writes it as a file that never changes. The servers load the new file next to the old one, switch, and free the old one. There are no locks and no half-updated lists. If a build is bad, go back to the file before it. A check before the switch, such as "at most 20% of the lists have changed", stops strange results.

For a weight that fades, multiply the old count by a factor each day: `new = 0.8 * old + today`. For fast trends, a small second index from the stream of the last hour is asked too, and the two lists are merged.

### Deep dive: the client

Much of the speed is in the browser:

- Wait about 100 milliseconds after a key before asking (**debounce**), so fast typing causes fewer requests.
- Keep answers in memory. After "weat" and a deleted letter, "wea" is already there.
- Ignore answers that arrive late: show a list only if its prefix still matches the field.

### Deep dive: sharding

If the index is too large, divide it by prefix. Dividing by the first letter is uneven, because many more words start with "s" than with "x". Use ranges chosen by load, such as "sa to sh", and keep the ranges in a small table. Each query has one prefix, so it goes to one shard only.

### Trade-offs

Stored lists give constant time and need more memory and an hour of delay. Counting live would be fresher and slower. Typing errors ("wether") need another method: words within one or two changes, or a table of common errors. Only ask it when the normal list is short, because it costs more.

### Exercise

The product team wants suggestions from the user's own earlier searches first. How do you add this without making the main path slow, and what about the cache?

### Solution

Keep the last 100 searches of the user in the browser, or in a small key-value entry per user. Filter them by prefix in the client, and put up to three above the general list. The general answer stays the same for everyone and can still be cached by the CDN. If the server mixed both lists, each answer would be personal and could not be cached. Let users delete their history, and do not send it to the shared index.

### Key points

- Store the finished best list for each prefix. Do not sort while the user types.
- Build a complete new index from logs and switch to it, so readers never see half a change.
- Short prefixes are ideal for CDN and browser caches.
- Debounce in the client and ignore late answers.
- A block list must work at once, outside the hourly build.

### Questions

Question: Why store the top results in each trie node?
Answer: A short prefix has millions of words below it. Collecting and sorting them for each key press would be too slow. With stored lists, a request is a short walk and one read. The price is more memory and updates only at build time.

Question: How do new trends get into the suggestions?
Answer: A job counts searches with more weight for new ones and builds the index each hour. For faster trends, a small index from a stream of the last minutes is merged with the main one at reading time.

Question: How would you shard the index?
Answer: By ranges of prefixes that are chosen by load, so that each request goes to one shard. The first letter alone is uneven. Because the whole index often fits into one machine, I would first add copies for load and shard only when memory is not enough.

Question: Why are rare queries left out?
Answer: They are often typing errors, they need much memory, and they can contain private information such as a name with an address. A minimum number of different users per query protects privacy and keeps the index small.

## Design a distributed cache
Your services need a shared memory for keys and values that answers in under a millisecond, holds 2 TB and does not stop when a machine dies. You design the cache itself, not only its use.

### Requirements

- `get`, `set` with an optional time limit, `delete`.
- 2 million operations per second, with 80% reads. Values up to 1 MB, usually 1 KB.
- p99 below 2 milliseconds inside the data center.
- Machines can be added without emptying the cache.
- Losing some entries is allowed, because the database is the truth.

### Numbers

2 TB with machines of 64 GB, of which 50 GB are used for data, gives 40 machines, and 80 with one copy each. 2 million operations over 40 machines are 50,000 each, which is easy. Traffic: 2 million * 1 KB = 2 GB per second in total, 50 MB per second for each machine. So memory decides the number of machines, not speed.

### Drawing

```text
service with client library --(slot table)--> node 1 (slots 0-409)
                          \-----------------> node 2 (slots 410-819)
                                                 | copies changes
                                                 v
                                              replica of node 2

coordinator group (3 or 5 machines): slot table, health of nodes
```

### Deep dive: finding the node

Use fixed slots: `slot = hash(key) % 16384`, and a table that says which node owns which slot. The client library has the table and goes directly to the right node, so there is no extra hop. If the table is old, a node answers "moved, slot 900 is at node 7", and the client updates its table. A proxy in between would keep clients simple and add a hop.

To add a machine, move some slots to it, one at a time. While a slot moves, the old node answers for keys that it still has and sends the client to the new node for others.

### Deep dive: inside one node

- A hash table finds the entry. A linked list or an estimate gives the least recently used entry when memory is full.
- Many nodes run commands in a single thread per part of the data. Each command is short, so there are no locks, and each command is atomic. The opposite side: one slow command, such as reading a list with a million entries, blocks all others.
- **Time limits**: checking all entries every second is too expensive. Remove an ended entry when someone reads it (**lazy**), and also test a few random entries regularly (**active**).
- **Memory** gets holes when values of different sizes come and go. Taking memory in fixed size classes, such as 64, 128 and 256 bytes, avoids most of it and wastes a little inside each piece.

```python
class Node:
    def __init__(self):
        self.data = {}

    def set(self, key, value, now, ttl=None):
        self.data[key] = (value, None if ttl is None else now + ttl)

    def get(self, key, now):
        value, ends = self.data.get(key, (None, None))
        if ends is not None and now >= ends:
            del self.data[key]
            return None
        return value

    def sweep(self, sample, now):
        dead = [k for k in sample if k in self.data
                and self.data[k][1] is not None and now >= self.data[k][1]]
        for key in dead:
            del self.data[key]
        return len(dead)


node = Node()
for number in range(4):
    node.set(f"k{number}", number, now=0, ttl=10 * number + 5)
print(node.get("k0", now=3), node.get("k0", now=6), len(node.data))
print(node.sweep(["k1", "k2", "k3"], now=20), sorted(node.data))
```

Output:
```text
0 None 3
1 ['k2', 'k3']
```

### Deep dive: copies and failure

Each node has a replica that receives changes asynchronously. If the node dies, the coordinator group notices missing heartbeats, makes the replica the owner and publishes a new table. Writes of the last moments may be lost. For a cache this is fine, with one trap: a lost **delete** brings an old value back. So every entry should have a time limit, even a long one.

Without replicas, the loss of one of 40 machines means 2.5% more misses. If the database can take this, replicas may not be worth double cost. Calculate it. Do not add copies only because it sounds safe.

### Deep dive: hot keys

Slots spread keys, but not the load of one key. The client library can count its own requests and keep the ten hottest keys in local memory for one second. With 500 service instances, that turns a million reads per second for one key into 500.

### Trade-offs

Direct clients are fast, but every language needs the library, and changes to it take months to arrive everywhere. Batching several `get` calls to the same node saves much network time. Values above some 100 KB should be compressed or divided. If the data must survive a restart, you are designing a database, with a log on disk and other promises.

### Exercise

During a move of slots, the p99 rises from 1 to 40 milliseconds. What could be the reasons, and how do you do the next move better?

### Solution

A slot with many or very large entries may be sent in one step, which blocks the single thread of the node. Clients may also be sent to the new node with an extra round trip for each key. Move in small groups of keys with pauses, limit the speed of the copy, send the new table to clients early, and move at a quiet time. Look for very large values first, and divide them.

### Key points

- Memory size usually decides the number of machines.
- Fixed slots and a table let clients go directly to the node and make moves small.
- One thread per part of the data gives atomic commands without locks, but slow commands block.
- Ended entries are removed when read and by random tests.
- Replicas protect the database from extra load, so check whether you need them.

### Questions

Question: How does a client find the right cache node?
Answer: It hashes the key to one of a fixed number of slots and looks in a table that maps slots to nodes. It keeps this table locally. If a slot has moved, the node answers with the new place, and the client updates the table.

Question: How are entries with a time limit removed?
Answer: On reading, an ended entry is deleted and counts as a miss. In addition, a background step tests a small random sample again and again, so that entries that nobody reads do not fill the memory. A full scan would block other work.

Question: Why can a single-threaded cache node be so fast?
Answer: Each operation is a short memory access, so the network is the main cost. One thread needs no locks and no switching. To use more cores, run several parts per machine. The danger is a slow command that blocks everything behind it.

Question: Is it acceptable to lose data when a cache node fails?
Answer: Yes, if the database is the truth and can carry the extra misses. Lost deletes are more dangerous than lost values, because an old value can return. So every entry gets a time limit.
