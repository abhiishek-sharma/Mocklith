---
title: Files, buffers and events
level: basic
---

## Paths, folders and file details
A program that works in one folder and fails in another usually has a path problem. File work starts with paths, so learn them before you read or write anything.

### Two starting points

A path such as `data/orders.csv` is **relative**. It needs a starting point, and there are two candidates.

- The **working directory** is the folder in which the user started the program. `process.cwd()` returns it. All functions of `node:fs` use it for relative paths.
- The **folder of the module** is where your source file lies. In an ES module it is `import.meta.dirname`. In CommonJS it is `__dirname`.

If your program reads its own template file with `readFile("./mail.html")`, it works when you start it in the project folder and fails when a scheduler starts it elsewhere. Use the folder of the module for files that belong to the program, and the working directory for files that the user names.

```javascript
import path from "node:path";

const template = path.join(import.meta.dirname, "templates", "mail.html");
console.log(path.isAbsolute(template), path.basename(template));
```

Output:
```text
true mail.html
```

### Building paths

Do not join paths with `+` and slashes. Windows uses a backslash, and a missing or doubled slash is easy to write. The module `node:path` knows the rules of the system it runs on. This table shows the results on Linux and macOS.

| Call | Result |
|---|---|
| `path.join("a", "../b", "c.txt")` | `b/c.txt` |
| `path.resolve("/srv", "app", "x.js")` | `/srv/app/x.js` |
| `path.resolve("/srv", "/etc")` | `/etc` |
| `path.dirname("/srv/app/x.js")` | `/srv/app` |
| `path.extname("photo.min.jpg")` | `.jpg` |
| `path.relative("/srv/app", "/srv/logs")` | `../logs` |

`join` puts pieces together and removes `..`. `resolve` works from right to left until it has an absolute path, and adds the working directory if there is none. The third row is a trap: an absolute second part replaces everything before it.

### Keeping a user inside a folder

If a part of the path comes from a user, they can send `../../etc/passwd`. This attack is called **path traversal**. Resolve the full path first, then check that it is still inside the folder you meant.

```javascript
import path from "node:path";

function insideFolder(folder, name) {
  const root = path.resolve(folder);
  const full = path.resolve(root, name);
  if (!full.startsWith(root + path.sep)) {
    throw new Error("Path is outside the folder");
  }
  return full;
}

console.log(insideFolder("/srv/uploads", "2026/cat.png"));
for (const name of ["../secret.txt", "/etc/passwd", "../uploads-old/a"]) {
  try {
    insideFolder("/srv/uploads", name);
  } catch (error) {
    console.log(name, "->", error.message);
  }
}
```

Output:
```text
/srv/uploads/2026/cat.png
../secret.txt -> Path is outside the folder
/etc/passwd -> Path is outside the folder
../uploads-old/a -> Path is outside the folder
```

`path.sep` at the end of the root is needed. Without it, `/srv/uploads-old` would pass, because its text also starts with `/srv/uploads`. If users can create symbolic links in the folder, resolve those too with `fs.realpath`.

### Listing folders and reading details

The functions for folders live in `node:fs/promises`. They return promises, so you use `await`.

```javascript
import { mkdtemp, mkdir, writeFile, readdir, stat, rm } from
  "node:fs/promises";
import os from "node:os";
import path from "node:path";

const root = await mkdtemp(path.join(os.tmpdir(), "demo-"));
await mkdir(path.join(root, "2026", "may"), { recursive: true });
await writeFile(path.join(root, "2026", "may", "list.txt"), "milk\ntea\n");
await writeFile(path.join(root, "readme.md"), "# Notes\n");

for (const entry of await readdir(root, { withFileTypes: true })) {
  console.log(entry.name, entry.isDirectory() ? "folder" : "file");
}
const details = await stat(path.join(root, "2026", "may", "list.txt"));
console.log(details.size, details.isFile());

await rm(root, { recursive: true, force: true });
```

Output:
```text
2026 folder
readme.md file
9 true
```

- `mkdtemp` creates a new, empty folder with a random ending. That is the safe way to get a temporary place.
- `mkdir` with `recursive: true` creates all missing folders, and it does not fail if they exist.
- `readdir` with `withFileTypes` returns entries that know whether they are files or folders, which saves a `stat` call for each. The order is not promised by every system, so sort when it matters.
- `stat` gives size, dates and type. `details.mtime` is the time of the last change. `lstat` describes a symbolic link itself instead of the file it points at.
- `rm` with `recursive` deletes a whole tree without asking. With `force` it does not complain when nothing is there. Check a path twice before you pass it to this function.

`readdir(root, { recursive: true })` returns everything below a folder as relative paths. To react to changes, `fs.watch` reports events, but the details differ between systems, so tools often use a package for it.

### Exercise

Write `totalSize(folder)`, which returns the sum of the sizes of all files in a folder and in all folders below it.

### Solution

```javascript
import { mkdtemp, mkdir, writeFile, readdir, stat, rm } from
  "node:fs/promises";
import os from "node:os";
import path from "node:path";

async function totalSize(folder) {
  let total = 0;
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) total += await totalSize(full);
    else if (entry.isFile()) total += (await stat(full)).size;
  }
  return total;
}

const root = await mkdtemp(path.join(os.tmpdir(), "size-"));
await mkdir(path.join(root, "sub"));
await writeFile(path.join(root, "a.txt"), "12345");
await writeFile(path.join(root, "sub", "b.txt"), "123");
console.log(await totalSize(root));
await rm(root, { recursive: true });
```

Output:
```text
8
```

The function calls itself for each folder. Symbolic links are neither files nor folders for `withFileTypes`, so they are skipped. This also prevents an endless walk when a link points back to a parent.

### Key points

- Relative paths start at the working directory, not at your source file. Use `import.meta.dirname` for your own files.
- Build paths with `path.join` or `path.resolve`, never with string addition.
- Resolve a user's path and check that it starts with the root plus the separator.
- `mkdir` and `rm` take `recursive`, and `readdir` takes `withFileTypes`.

### Questions

Question: What is the difference between process.cwd() and import.meta.dirname?
Answer: process.cwd() is the folder from which the program was started, so it changes with the caller. import.meta.dirname is the folder of the source file and stays the same. Files that belong to the program should be found with the second.

Question: What is the difference between path.join and path.resolve?
Answer: join puts the pieces together and tidies the result, which may stay relative. resolve always returns an absolute path. It treats a later absolute part as a new start, and it adds the working directory when no part is absolute.

Question: An endpoint returns the file that is named in the URL. How do you make it safe?
Answer: I resolve the name against the allowed folder and check that the result still starts with that folder plus a separator, so ../ cannot escape. Better still, the client sends an id, and the server looks up the path itself.

## Reading and writing files safely
Reading a file takes a line of code. Doing it so that the program does not block, does not lose data in a crash and gives a useful message when a file is missing takes a little more.

### Three ways to do the same thing

The file functions come in three styles.

```javascript
import { readFile } from "node:fs/promises";
import { readFile as readWithCallback, readFileSync } from "node:fs";

const text = await readFile("config.json", "utf8");

readWithCallback("config.json", "utf8", (error, content) => {
  if (error) return console.error(error.message);
  console.log(content.length);
});

const sameText = readFileSync("config.json", "utf8");
```

- The **promise** style is the normal choice.
- The **callback** style is older. The callback gets the error as its first parameter, and `null` when all went well. Many older packages still use this convention, and `util.promisify` turns such a function into one that returns a promise.
- The **synchronous** style, with `Sync` in the name, stops the whole program until the file is read. It is fine in a small script or while a server starts. In a request handler it makes every other user wait.

Pass the encoding, usually `"utf8"`, to get text. Without it you get a `Buffer`, which is a list of raw bytes. The next lesson is about them.

### Errors have codes

File calls fail for reasons outside your control. The error object has a `code` that you can test. Do not test the message, because it is meant for people.

| Code | Meaning |
|---|---|
| `ENOENT` | no such file or folder |
| `EACCES`, `EPERM` | no permission |
| `EEXIST` | the target exists already |
| `EISDIR`, `ENOTDIR` | a folder where a file was needed, or the reverse |
| `EMFILE` | too many files are open |

Catch only what you can handle, and throw the rest again.

```javascript
import { readFile } from "node:fs/promises";

async function readSettings(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { theme: "light" };
    throw new Error(`Cannot read ${file}`, { cause: error });
  }
}

console.log(await readSettings("does-not-exist.json"));
```

Output:
```text
{ theme: 'light' }
```

A missing file means default settings, and that is fine. A file with broken JSON is a different case: the user would lose their settings without a word if you returned the defaults. So that error goes up, with the original one as its `cause`.

### Do not check first

It is tempting to ask whether a file exists and then open it. Between the two steps, another program can delete or create it. This gap is a **race condition**. Just open the file and handle the error.

For creating, the flag `wx` means "write, but fail if the file exists". The system does both in one step, so only one of two programs can win.

```javascript
import { writeFile, rm } from "node:fs/promises";

const lock = "import.lock";
for (const job of ["job 1", "job 2"]) {
  try {
    await writeFile(lock, job, { flag: "wx" });
    console.log(job, "may run");
  } catch (error) {
    console.log(job, "must wait:", error.code);
  }
}
await rm(lock);
```

Output:
```text
job 1 may run
job 2 must wait: EEXIST
```

Other flags are `w`, which replaces the content and is the default for writing, and `a`, which adds to the end. `appendFile` uses `a`.

### A write that cannot be half done

`writeFile` first empties the file and then writes. If the process dies in between, you have lost the old content and do not have the new one. The solution is to write a temporary file in the same folder and then **rename** it. On one disk, a rename replaces the target in one step, so other programs see either the old file or the new one, never half of it.

```javascript
import { writeFile, rename, readFile, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";

async function writeAtomic(file, text) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, text, { flush: true });
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

await writeAtomic("state.json", JSON.stringify({ step: 2 }));
console.log(await readFile("state.json", "utf8"));
await rm("state.json");
```

Output:
```text
{"step":2}
```

The random name keeps two writers from using one temporary file. `flush: true` asks the system to put the data on the disk before the promise resolves. The temporary file must be in the same folder, because a rename across two disks fails with the code `EXDEV`.

### Two writers at once

Even an atomic write does not protect against lost updates. If two requests read a counter of 5, and both write 6, one count is gone. Inside one process you can put the changes in a line, one after the other. With several processes, use a database. A file is a poor database as soon as more than one writer exists.

### When the file is large

`readFile` puts the whole content in memory. For a file of 2 GB and ten users at once, that is 20 GB. Read large files in pieces with streams, which have their own chapter. As a rough rule, use `readFile` for files whose size you control, such as settings and templates.

### Exercise

Write `appendLine(file, line)` that adds a line to a log file and works correctly when it is called many times without `await` in between: the lines must be in the order of the calls.

### Solution

```javascript
import { appendFile, readFile, rm } from "node:fs/promises";

let last = Promise.resolve();
function appendLine(file, line) {
  last = last.catch(() => {}).then(() => appendFile(file, line + "\n"));
  return last;
}

await Promise.all([1, 2, 3].map((n) => appendLine("app.log", `event ${n}`)));
console.log((await readFile("app.log", "utf8")).trim().split("\n"));
await rm("app.log");
```

Output:
```text
[ 'event 1', 'event 2', 'event 3' ]
```

Each call waits for the one before it, because `last` always holds the newest promise. The `catch` keeps one failed write from stopping all later ones, while the caller of the failed write still sees its error.

### Key points

- Use `node:fs/promises`. Keep the `Sync` functions for start-up code and small scripts.
- Test `error.code`, handle the codes you expect, and throw the others again.
- Do not check whether a file exists before you open it. Open it and handle `ENOENT`, or create it with the flag `wx`.
- Write to a temporary file and rename it, so that a crash cannot leave half a file.

### Questions

Question: Why should a request handler not use readFileSync?
Answer: It blocks the main thread until the file is read, so all other requests wait too. The promise version lets Node.js serve others in the meantime. Synchronous reading is acceptable once, while the server starts.

Question: Why is it a mistake to call exists before opening a file?
Answer: The file can be deleted or created between the check and the opening, so the result of the check may be wrong already. Open the file directly and handle the error code. That is one step and always correct.

Question: The power failed while your program saved its settings, and now the file is empty. How do you prevent this?
Answer: Write the new content to a temporary file in the same folder, flush it to disk, and then rename it over the old file. The rename happens in one step, so there is always a complete file, either the old or the new one.

Question: What is an error-first callback?
Answer: It is the older convention of Node.js, in which a callback receives the error as the first parameter and the result as the second. The error is null on success. util.promisify converts a function with this convention into one that returns a promise.

## Buffers and character encodings
Files, network connections and images are not text. They are **bytes**, numbers from 0 to 255. A **Buffer** is how Node.js holds bytes in memory. You need it whenever you read a file without an encoding, receive data from a connection, or work with passwords, signatures and images.

### Bytes and text

An **encoding** is a rule that says which bytes stand for which characters. **UTF-8** is the standard. It uses 1 byte for the letters of English, and 2 to 4 bytes for all others.

```javascript
const buffer = Buffer.from("Zoë", "utf8");
console.log(buffer);
console.log("Zoë".length, buffer.length, Buffer.byteLength("€"));
console.log(buffer.toString("utf8"), buffer[0]);
```

Output:
```text
<Buffer 5a 6f c3 ab>
3 4 3
Zoë 90
```

Printing a buffer shows each byte as two **hexadecimal** digits. The letter with two dots needs two bytes, so the text has 3 characters and the buffer has 4 bytes. This matters in HTTP: the header `Content-Length` counts bytes, so `text.length` is wrong as soon as someone has such a letter in their name. Use `Buffer.byteLength(text)`.

A buffer is also a `Uint8Array`, the standard type for bytes in JavaScript. So `for...of`, `map`, indexes and most functions that expect a `Uint8Array` work with it.

### Three ways to write bytes as text

Sometimes bytes must travel through a place that accepts only text, such as JSON or a URL.

```javascript
const bytes = Buffer.from([0, 255, 62, 63]);
console.log(bytes.toString("hex"));
console.log(bytes.toString("base64"), bytes.toString("base64url"));
console.log(Buffer.from("AP8+Pw==", "base64").equals(bytes));
console.log(bytes.toString("utf8") === "\u0000\ufffd>?");
```

Output:
```text
00ff3e3f
AP8+Pw== AP8-Pw
true
true
```

- **hex** uses two characters per byte. It is easy to read and doubles the size.
- **base64** uses four characters for three bytes, so the size grows by a third. **base64url** replaces the characters `+` and `/`, which have a meaning in URLs, and drops the `=` at the end.
- **utf8** is for bytes that really are text. The byte 255 is not valid UTF-8, so it became the replacement character, and the original value is lost. Never turn an image into a UTF-8 string and back.

Base64 is not encryption. Anyone can decode it.

### Creating buffers

`Buffer.alloc(size)` gives a buffer full of zeros. `Buffer.allocUnsafe(size)` skips the filling, so it is faster, but it can contain old data from the memory of your process. If you send such a buffer before you have overwritten all of it, you may leak a secret. Use `alloc` unless you measured a need. `Buffer.concat(list)` joins many buffers into one.

Take care with slices:

```javascript
const packet = Buffer.from("HEADbody");
const head = packet.subarray(0, 4);
head[0] = "D".charCodeAt(0);
console.log(packet.toString(), head.toString());

const copy = Buffer.from(packet.subarray(4));
copy[0] = 0x42;
console.log(packet.toString(), copy.toString());
```

Output:
```text
DEADbody DEAD
DEADbody Body
```

`subarray` does not copy. Both names look at the same memory, so a change is seen through both. It also means that a tiny piece keeps the whole large buffer in memory. If you store a small part for long, copy it with `Buffer.from`.

### Characters cut in half

Data from a file or a connection arrives in pieces, called **chunks**, and a cut can fall in the middle of a character. If you decode each chunk by itself, that character breaks.

```javascript
import { StringDecoder } from "node:string_decoder";

const all = Buffer.from("café au lait");
const chunks = [all.subarray(0, 4), all.subarray(4)];

console.log(chunks.map((chunk) => chunk.toString()).join(""));

const decoder = new StringDecoder("utf8");
const text = chunks.map((chunk) => decoder.write(chunk)).join("");
console.log(text + decoder.end());

console.log(Buffer.concat(chunks).toString());
```

Output:
```text
caf�� au lait
café au lait
café au lait
```

`StringDecoder` keeps the incomplete bytes and puts them before the next chunk. If the data is small, collect all chunks and decode once at the end, as in the last line. With a stream, `stream.setEncoding("utf8")` does the same work for you.

### Reading numbers from bytes

Binary formats store numbers in a fixed number of bytes. Buffers have methods to read them, such as `readUInt32BE(offset)`. The `BE` means **big endian**: the most important byte comes first. `LE` is the reverse order. The format's description tells you which one it uses.

### Exercise

PNG images start with the eight bytes `89 50 4e 47 0d 0a 1a 0a`. Write `isPng(buffer)`. Why is this better than checking the end of the file name?

### Solution

```javascript
const PNG = Buffer.from("89504e470d0a1a0a", "hex");

function isPng(buffer) {
  return buffer.length >= PNG.length && buffer.subarray(0, 8).equals(PNG);
}

console.log(isPng(Buffer.concat([PNG, Buffer.from("rest")])));
console.log(isPng(Buffer.from("<script>")));
```

Output:
```text
true
false
```

A user can give any file any name. The first bytes, sometimes called **magic bytes**, say what the content claims to be. For uploads, also limit the size, and do not trust the content type that the client sends.

### Key points

- A Buffer holds bytes, and an encoding turns bytes into text and back.
- Text length and byte length differ. Use `Buffer.byteLength` for `Content-Length`.
- Base64 grows the data by a third and hides nothing.
- `subarray` shares memory with the original, and `Buffer.from(buffer)` copies.
- A character can be split between two chunks. Collect first or use a decoder.

### Questions

Question: What is a Buffer, and when do you need one?
Answer: It is a fixed-length piece of raw bytes, and a subclass of Uint8Array. You need it for data that is not text, such as images and encrypted data, and for data from files and sockets before it is decoded.

Question: Users with accents in their name get broken JSON from your hand-written server. The Content-Length is set to body.length. What is wrong?
Answer: body.length counts characters, but the header must count bytes. A letter with an accent takes two bytes in UTF-8, so the client stops reading too early. Use Buffer.byteLength(body).

Question: What is dangerous about Buffer.allocUnsafe?
Answer: The memory is not cleared, so it can hold old data of the process, such as parts of other requests. If any part is sent before it was overwritten, that data leaks. Buffer.alloc fills it with zeros.

Question: A stream of text sometimes shows a strange question mark symbol in the middle of a word. Why?
Answer: A character of several bytes was cut between two chunks, and each chunk was decoded alone. Use a StringDecoder or setEncoding on the stream, or join all chunks before decoding.

## Events with EventEmitter
Some things happen more than once, and at a time you cannot predict: a request arrives, a chunk of data is ready, a connection closes. A promise fits only a single result. For repeated happenings Node.js uses **events**. Servers, streams and processes are all built on the class `EventEmitter`.

### Listening and emitting

An **emitter** is an object that announces events by name. A **listener** is a function that runs when the event is announced.

```javascript
import { EventEmitter } from "node:events";

class Shop extends EventEmitter {
  order(item, price) {
    this.emit("order", item, price);
    return "order stored";
  }
}

const shop = new Shop();
shop.on("order", (item, price) => console.log(`mail about ${item}`, price));
shop.once("order", () => console.log("first order of the day"));

console.log(shop.order("lamp", 40));
console.log(shop.order("desk", 90));
```

Output:
```text
mail about lamp 40
first order of the day
order stored
mail about desk 90
order stored
```

`on` adds a listener that stays. `once` adds one that is removed after the first event. `emit` calls all listeners, in the order in which they were added, and passes them its other arguments.

The benefit is that the shop does not know who listens. You can add a listener for statistics later and never touch the class.

### Emit is synchronous

Look at the output again. The mail line came **before** "order stored". `emit` calls the listeners directly, one after the other, and returns when all are done. Nothing is put in a queue. Two things follow.

- A slow listener makes the emitter slow.
- An error thrown in a listener comes out of `emit`, and the remaining listeners do not run.

If a listener is an `async` function, `emit` does not wait for its promise. A rejection then has no one who catches it, and by default an unhandled rejection ends the process. So handle errors inside every async listener. If the caller has to know the result, events are the wrong tool. Call a function instead.

### The special event named error

If an emitter emits `"error"` and nobody listens for it, Node.js throws the error, and the process usually ends.

```javascript
import { EventEmitter } from "node:events";

const connection = new EventEmitter();
try {
  connection.emit("error", new Error("line is down"));
} catch (error) {
  console.log("nobody listened:", error.message);
}

connection.on("error", (error) => console.log("handled:", error.message));
connection.emit("error", new Error("line is down"));
```

Output:
```text
nobody listened: line is down
handled: line is down
```

This rule is on purpose, so that errors do not vanish. In practice it means: every stream, socket and server that you create needs a listener for `error`. A missing one is a common reason for a server that crashes "at random".

### Removing listeners

A listener that you never remove stays, and it keeps everything it uses in memory. The typical leak adds a listener to a long living object for each request:

```javascript
import { EventEmitter } from "node:events";

const prices = new EventEmitter();
function handleRequest(id, whenDone) {
  const update = (price) => console.log(`request ${id} sees ${price}`);
  prices.on("change", update);
  whenDone(() => prices.off("change", update));
}

const endings = [];
handleRequest(1, (stop) => endings.push(stop));
handleRequest(2, (stop) => endings.push(stop));
endings[0]();
prices.emit("change", 12);
console.log(prices.listenerCount("change"));
```

Output:
```text
request 2 sees 12
1
```

`off` needs the same function that you passed to `on`. An arrow function written again in the call is a new function, and nothing is removed.

Node.js prints a warning named `MaxListenersExceededWarning` when more than 10 listeners for one event are added to one emitter. It is not a limit but a hint at such a leak. Raise the number with `setMaxListeners` only if you know why there are so many.

### Waiting for one event

`events.once` turns the next event into a promise. It also rejects when the emitter emits `error` first.

```javascript
import { EventEmitter, once } from "node:events";

const database = new EventEmitter();
setTimeout(() => database.emit("ready", "version 3"), 5);

const [info] = await once(database, "ready");
console.log("connected,", info);
```

Output:
```text
connected, version 3
```

It accepts a `signal`, so you can stop waiting after a time: `once(database, "ready", { signal: AbortSignal.timeout(5000) })`. For many events in a loop there is `events.on`, used with `for await`.

### Exercise

Write a small `Emitter` class with `on`, `once`, `off` and `emit`. `on` returns a function that removes the listener. It must be safe when a listener removes itself during an `emit`.

### Solution

```javascript
class Emitter {
  #listeners = new Map();
  on(name, fn) {
    if (!this.#listeners.has(name)) this.#listeners.set(name, new Set());
    this.#listeners.get(name).add(fn);
    return () => this.off(name, fn);
  }
  once(name, fn) {
    const stop = this.on(name, (...args) => {
      stop();
      fn(...args);
    });
    return stop;
  }
  off(name, fn) {
    this.#listeners.get(name)?.delete(fn);
  }
  emit(name, ...args) {
    for (const fn of [...(this.#listeners.get(name) ?? [])]) fn(...args);
  }
}

const bus = new Emitter();
bus.once("hi", (name) => console.log("once", name));
const stop = bus.on("hi", (name) => console.log("on", name));
bus.emit("hi", "Ana");
bus.emit("hi", "Ben");
stop();
bus.emit("hi", "Cid");
```

Output:
```text
once Ana
on Ana
on Ben
```

`emit` walks over a copy of the listeners, so a change during the walk has no effect on this round. A `Set` stores a function only once. The real `EventEmitter` allows the same function twice.

### Key points

- `on` stays, `once` runs one time, and `off` needs the same function object.
- `emit` calls the listeners synchronously, in order, and does not wait for async ones.
- An `error` event without a listener is thrown, so always listen for it.
- Remove listeners from long living objects, or they leak memory.
- `events.once` gives a promise for the next event.

### Questions

Question: Is emit synchronous or asynchronous?
Answer: Synchronous. It calls all listeners in the order in which they were added and returns afterwards. If a listener is async, emit does not wait for its promise.

Question: What happens when an emitter emits an error event that no one listens to?
Answer: Node.js throws the error. If nothing catches it, the process ends. This is why every stream and socket needs an error listener.

Question: The log shows MaxListenersExceededWarning. What does it mean?
Answer: More than ten listeners for one event were added to the same emitter. Often it means that code adds a listener for each request and never removes it, which leaks memory. I would find the place that adds them and remove the listener when the request ends.

Question: When would you use a promise and when an event emitter?
Answer: A promise fits one result of one operation, with success or failure. An emitter fits things that happen many times or in several kinds, such as data, progress and close, and several independent listeners.
