---
title: Files, foreign addresses and unsafe data formats
level: intermediate
---

## Path traversal
A page offers downloads: `/download?file=manual.pdf`. The program joins the name to a folder and sends the file. What if the name is `../../settings.env`? In a path, `..` means "one folder up". The visitor climbs out of the folder and reads whatever the server process can read. This is **path traversal**.

```python
import tempfile
from pathlib import Path

root = Path(tempfile.mkdtemp())
public = root / "public"
public.mkdir()
(public / "manual.txt").write_text("the manual")
(root / "settings.env").write_text("key=EXAMPLE")


def read_unsafe(name):
    return (public / name).read_text()


def read_safe(name):
    target = (public / name).resolve()
    if not target.is_relative_to(public.resolve()) or not target.is_file():
        raise FileNotFoundError("no such file")
    return target.read_text()


print(read_unsafe("../settings.env"))
print(read_safe("manual.txt"))
for name in ("../settings.env", str(root / "settings.env"), "."):
    try:
        read_safe(name)
    except FileNotFoundError as error:
        print(error)
```

Output:
```text
key=EXAMPLE
the manual
no such file
no such file
no such file
```

### How the safe version works

1. `resolve()` calculates the real path: it removes `..` and follows symbolic links.
2. `is_relative_to` checks that the result is still inside the folder.
3. Only then is the file read.

The order matters. If you check the text for `..` first and resolve afterwards, you miss other ways to write it. Two traps are visible in the examples:

- **Absolute paths.** `public / "/etc/passwd"` in Python gives `/etc/passwd`. The folder on the left is ignored. Java's `resolve` and other functions do the same.
- **Comparing text beginnings.** `path.startswith("/srv/public")` is also true for `/srv/public-old/secret`. Compare paths, not texts, or add the separator.

### Better: do not use names from outside at all

Give each file an id, and keep the real name in a database. The visitor sends a number, and the program looks up the path. There is nothing left to manipulate:

```python
FILES = {17: ("mina", "a81f.pdf"), 18: ("omar", "c02b.pdf")}


def stored_name(user, file_id):
    owner, name = FILES.get(file_id, (None, None))
    if owner != user:
        raise PermissionError("not found")
    return name


print(stored_name("mina", 17))
try:
    stored_name("mina", 18)
except PermissionError as error:
    print(error)
```

Output:
```text
a81f.pdf
not found
```

This also solves a second problem: a download must check **who** may read the file, not only whether the path is allowed.

### Where else it happens

- **Writing.** If an upload is stored under the name that the client sent, `../app/main.py` can replace a program file.
- **Unpacking archives.** An entry in a ZIP or TAR file can be named `../../x`. A careless program writes outside the target folder. This is known as **zip slip**. Check each entry as above. In Python, use `tar.extractall(path, filter="data")`, which refuses such entries.
- **Templates and languages.** `include("lang/" + language + ".php")` reads any file, or even runs it.
- **Static files.** A wrong setting in the web server can offer the hidden folder `.git` or a backup file. Look what your server delivers, and publish only one dedicated folder.

### Unusual spellings

Attackers write the dots encoded, as `%2e%2e%2f`, or doubly encoded, use the backslash on Windows, or add a zero byte. If you use the parsed value that the framework gives you, never decode again, and check the resolved path, these tricks have no effect.

### Limit the damage

The server process should run as its own user with rights only for what it needs. Then even a successful traversal cannot read system files or change the program. In containers, mount the file system read-only where possible. Keep secrets out of folders that the process does not need.

### Send files correctly

For downloads that users uploaded, set headers so that the browser does not run them:

```http
Content-Type: application/octet-stream
Content-Disposition: attachment; filename="report.pdf"
X-Content-Type-Options: nosniff
```

Frameworks have ready functions, such as Flask's `send_from_directory(folder, name)`, which contain the check for the folder. Use them in place of your own `open`.

### Exercise

A colleague repaired a path traversal with `name = name.replace("../", "")`. Show a name that still gets through, and explain the general mistake.

### Solution

```python
name = "....//settings.env"
print(name.replace("../", ""))
```

Output:
```text
../settings.env
```

The filter removes the inner part, and the rest forms `../` again. The general mistake is to repair forbidden input with a deny list. Resolve the path and check where it ends, or use ids that do not contain a path at all.

### Key points

- `..`, absolute paths and links can lead out of the intended folder.
- Resolve the path first, then check that it lies inside the folder, then use it.
- Ids that refer to stored names are safer than names from the client.
- Check names inside archives before unpacking.
- Checking the path does not replace checking the right to read the file.

### Questions

Question: How do you prevent path traversal in a download function?
Answer: Best with an id that the server maps to a stored file, together with a check of the owner. If a name is needed, join it to the base folder, resolve the result to a real path, and check that it is inside the folder before opening. Removing ../ from the text is not enough.

Question: Why is a check with startswith on the path risky?
Answer: The text /srv/files is also the beginning of /srv/files-private. And if the path is not resolved first, ../ or symbolic links can lead elsewhere. Compare resolved paths with a function that understands path parts.

Question: What is zip slip?
Answer: An archive contains an entry whose name has ../ in it. If the program joins it to the target folder without a check, unpacking writes a file somewhere else, for example over a program file. Every entry must be checked, or a safe extraction function used.

## File uploads
Uploading a picture sounds harmless. For the server, it means: a stranger may put any bytes of any size on our disk, under a name of their choice, and we give them to other people. Each part of this sentence is a risk.

### What can happen

- The file is a **program** or a page with a script. If it lies in a folder where the web server runs scripts, the attacker can call it.
- An HTML or SVG file that is opened under your address is **stored XSS**. An SVG picture may contain scripts. They do not run inside an `<img>` tag, but they do when somebody opens the file's address directly.
- The name contains `../`, or replaces an existing file.
- The file is huge, or a small archive that unpacks to many gigabytes, a **decompression bomb**.
- The file attacks the library that reads it. Image and video libraries have had many weaknesses.
- The file is malware that your users download, and they trust it because it comes from you.

### Do not believe what the client says

The file name, its ending and the header `Content-Type` are only text that the client wrote. Look into the content. Many formats begin with known bytes:

```python
SIGNATURES = {
    b"\x89PNG\r\n\x1a\n": "png",
    b"\xff\xd8\xff": "jpg",
    b"%PDF-": "pdf",
}


def kind_of(data):
    for start, kind in SIGNATURES.items():
        if data.startswith(start):
            return kind
    return None


uploads = {
    "cat.png": b"\x89PNG\r\n\x1a\n....",
    "dog.png": b"<script>alert(1)</script>",
}
for name, data in uploads.items():
    print(name, kind_of(data))
```

Output:
```text
cat.png png
dog.png None
```

This is a first filter, not a proof. A file can begin like a picture and contain something else further on. The strongest measure for pictures is to **read and write them again**: open the picture with an image library, limit its dimensions, and save a new file. Everything that is not picture data is lost, including hidden information such as the place where a photo was taken.

### A complete procedure

```python
import secrets

LIMIT = 1_000_000
ENDINGS = {"png", "jpg", "pdf"}


class UploadError(ValueError):
    pass


def store(data, kind_of, save):
    if not data:
        raise UploadError("empty file")
    if len(data) > LIMIT:
        raise UploadError("file is too large")
    kind = kind_of(data)
    if kind not in ENDINGS:
        raise UploadError("this kind of file is not allowed")
    name = f"{secrets.token_hex(16)}.{kind}"
    save(name, data)
    return name


disk = {}
name = store(b"%PDF-1.7 ...", lambda data: "pdf", disk.__setitem__)
print(len(name), name.endswith(".pdf"), len(disk))
try:
    store(b"x" * 2_000_000, lambda data: "pdf", disk.__setitem__)
except UploadError as error:
    print(error)
```

Output:
```text
36 True 1
file is too large
```

1. **Limit the size**, already in the web server or framework, so that a large request is stopped before it fills the memory. Flask has `MAX_CONTENT_LENGTH`, Nginx has `client_max_body_size`.
2. **Allow a few kinds** by content.
3. **Make a new random name.** Keep the original name in the database only for display, and encode it there.
4. **Store outside the web folder**, or better in an object store. Nothing in this place may be executed.
5. **Check the right** at every download.
6. **Limit** the number and total size per user.

### Deliver from another domain

If users can upload files that a browser shows, serve them from a completely different domain, such as `example-files.net`, and not from a subdomain of your site. If a script gets through, it runs in an origin without cookies and without value. Add `Content-Disposition: attachment` for everything that need not be shown in the page, and `X-Content-Type-Options: nosniff`, so that the browser does not guess a type.

### Upload directly to an object store

For large files, the browser can send them straight to the store with a **presigned URL**. Your server signs a permission for one name, one type, a maximum size and a few minutes. The bytes never pass your server. Check the file afterwards, in a separate job, and only then mark it as usable. Until then, nobody else may see it.

### Archives and complex formats

Before unpacking, check the number of entries and the sum of the unpacked sizes, and stop during unpacking when a limit is passed. The sizes stated in the archive may be false. Do heavy work, such as converting office documents or videos, in a separate process or container with no network, few rights, and limits for memory and time. If it is attacked, the rest of the system stays safe.

A virus scanner is useful when users exchange files. It finds known malware, and it does not replace the other steps.

### Exercise

An application accepts avatars. It checks that the name ends with `.png` or `.svg`, stores the file under `/static/avatars/<original name>`, and shows it on the profile page. List at least four problems, with a repair for each.

### Solution

1. SVG files can contain scripts, which run when the file's address is opened, here in the site's own origin. Do not allow SVG for uploads, or convert it to PNG.
2. The ending says nothing about the content. Check the content, and best write the picture again.
3. The original name can contain `../`, or overwrite another user's picture. Use a random name.
4. There is no size limit, so the disk can be filled. Limit bytes and picture dimensions.
5. Files are under the site's own origin. Serve them from a separate domain with `nosniff`.

### Key points

- Name, ending and content type of an upload are claims of the client.
- Check the content, and create pictures anew.
- Store under a random name, outside the web folder, where nothing can be executed.
- Serve user files from a separate domain with `nosniff` and, where possible, as a download.
- Limit size, number, unpacked size and processing time.

### Questions

Question: Why is checking the file extension of an upload not enough?
Answer: The name is chosen by the client and says nothing about the content. A script can be named photo.png, and some servers or browsers decide by content. Check the content, allow few types, store it under your own name, and serve it with the correct type and nosniff.

Question: Why should uploaded files be served from a different domain?
Answer: If an uploaded file contains a script and the browser runs it, the script has the rights of its origin. On your main domain, it could use the user's session. On a separate domain without cookies, it reaches nothing of value.

Question: What is a decompression bomb, and how do you defend against it?
Answer: A small file that becomes enormous when unpacked and fills memory or disk. Set limits for the unpacked size, the number of files and the ratio, check them while unpacking, and do the work in a process with limited resources.

Question: Why re-encode images that users upload?
Answer: Reading the picture and writing a new one keeps only the picture data. Hidden scripts, files attached to the end and private metadata such as GPS data are removed. It also proves that the file is a readable picture. The work should run isolated, since image libraries can have weaknesses.

## Server-side request forgery
Some features load an address that the user provides: a preview of a link, a profile picture by URL, a webhook, an import from a feed. Now your **server** makes the request, and it stands inside your network. It reaches things that nobody outside can: admin pages, databases with an HTTP interface, the service on `localhost`, or the cloud's **metadata service** at `169.254.169.254`, which can hand out credentials. If an attacker provides such an address, this is **server-side request forgery**, SSRF.

```text
attacker ---> your server ---> http://10.0.0.5/admin
              (inside)          trusts everything from inside
```

Even without seeing the answer, the attacker learns from errors and response times which internal systems exist. And a GET request can trigger actions in badly built internal tools.

### Why checking the text is not enough

The obvious filter "the address must not contain localhost or 10." has many holes:

- Other spellings of the same address: `127.1`, `2130706433`, `[::1]`.
- A public name whose DNS record points to `127.0.0.1`. Anyone can create that.
- A **redirect**: the public address answers "go to http://169.254.169.254/".
- **DNS rebinding**: the name points to a good address when you check it, and to an internal one a moment later, when you connect.

### A sound check

Allow only what you want: the schemes `http` and `https`, the usual ports, and then judge the **IP address**, not the name.

```python
import ipaddress
from urllib.parse import urlsplit


def allowed_address(text):
    address = ipaddress.ip_address(text)
    if address.version == 6 and address.ipv4_mapped:
        address = address.ipv4_mapped
    return address.is_global and not address.is_multicast


def check(url, lookup):
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ValueError("only web addresses")
    if parts.port not in (None, 80, 443):
        raise ValueError("port not allowed")
    addresses = lookup(parts.hostname)
    if not addresses or not all(map(allowed_address, addresses)):
        raise ValueError("address not allowed")
    return addresses[0]


DNS = {
    "pictures.example.com": ["8.8.8.8"],
    "trick.example.net": ["127.0.0.1"],
    "metadata": ["169.254.169.254"],
}
for url in [
    "https://pictures.example.com/a.png",
    "https://trick.example.net/",
    "http://metadata/latest",
    "file:///etc/passwd",
    "https://pictures.example.com:6379/",
]:
    try:
        print("connect to", check(url, DNS.get))
    except ValueError as error:
        print(error)
```

Output:
```text
connect to 8.8.8.8
address not allowed
address not allowed
only web addresses
port not allowed
```

`is_global` is false for private, local and reserved ranges, so new special ranges are covered better than by your own list. The table stands for the DNS lookup. In a real program, `lookup` calls `socket.getaddrinfo`.

### Connect to what you checked

The function returns the address that was checked. The program must connect to **exactly this** address and send the name only as the `Host` header and for the certificate check. If it looks the name up again, rebinding is possible. Many HTTP libraries let you replace the resolver or the connection for that purpose.

For redirects: switch off automatic following. Read the target yourself, run the same check, and stop after two or three.

Add limits: a short timeout, a maximum size for the answer, and an allowed content type.

### The best protection is outside the code

1. **Fixed list of targets.** If you only talk to three partners, allow only these.
2. **Network rules.** Put the part that fetches foreign addresses into its own small service, whose network can reach the internet and nothing internal. Then a mistake in the check does little harm.
3. **A proxy** for outgoing requests that applies the rules in one place.
4. **Metadata service.** Cloud platforms offer a version that requires a token obtained with a special request. Require it, and switch off the old version. Give the machine a role with few rights.
5. **Internal services need authentication too.** "It comes from inside" is no proof of identity.

### Hidden places

SSRF is not only in features with a field for an address. A PDF generator that turns HTML into a document loads all images and frames in it, and it may read `file://` addresses. An XML parser loads external entities, which the next lesson covers. An SVG picture can contain links. Look for everything that loads something on behalf of the content.

### Exercise

A product offers webhooks: customers enter an address, and your server posts events to it. Which checks do you make, when, and what do you show the customer as the result of a test call?

### Solution

Check the address when it is saved, for quick feedback, and **again at every delivery**, because DNS can change. Allow only `https` on the usual port, check all resolved addresses, connect to the checked one, and do not follow redirects. Use a short timeout and send from a network zone that cannot reach internal systems. In the test result, show only the status code and a short general text such as "connection failed". If you showed the body of the answer or detailed network errors, the feature would be a comfortable tool for looking around your network.

### Key points

- In SSRF, the attacker chooses where your server sends a request, and the server reaches internal systems.
- Text filters fail against other spellings, DNS names, redirects and rebinding.
- Check the resolved IP addresses, connect to exactly the checked one, and treat redirects as new addresses.
- Put fetching into a network zone without access to internal systems, and protect the metadata service.
- Internal services must authenticate their callers.

### Questions

Question: You check that the host name in a URL is not an internal one. Name two ways an attacker can still reach an internal address.
Answer: They can use a public name whose DNS record points to a private address, also one that changes after your check. Or their server answers with a redirect to an internal address, and your client follows it. The check must look at the IP address used for the connection, for each step.

Question: Why is SSRF especially dangerous in the cloud?
Answer: Each machine can reach a metadata service at a fixed internal address, which can return temporary credentials of the machine's role. With them, an attacker can use the cloud's API. Require the token-based version of this service, and give roles few rights.

Question: How would you design a link preview feature safely?
Answer: A separate service in a network zone without internal access fetches the page. It allows only http and https, checks resolved addresses, follows few redirects with the same checks, and limits time, size and content type. The main application gets only a title and a picture that was created anew.

## Unsafe deserialization and XML
Programs turn objects into bytes to store or send them, and back again. That is serialization and deserialization. Some formats describe only **data**. Others can say "create an object of this class and call this function". If an attacker controls such bytes, reading them is enough to run code.

### Formats that can do too much

Python's `pickle` is such a format. This harmless example shows it:

```python
import pickle


class Trick:
    def __reduce__(self):
        return print, ("this ran while loading",)


data = pickle.dumps(Trick())
result = pickle.loads(data)
print("result:", result)
```

Output:
```text
this ran while loading
result: None
```

The class says that it is rebuilt by calling `print`. It could have been any other function. No check **after** loading helps, because the call has already happened. The documentation of the module warns: never load data from an untrusted source.

| Language | Dangerous with foreign data | Use in its place |
|---|---|---|
| Python | `pickle`, `yaml.load` with an unsafe loader | `json`, `yaml.safe_load` |
| Java | `ObjectInputStream.readObject` | JSON with fixed classes |
| PHP | `unserialize` | `json_decode` |
| Ruby | `Marshal.load` | `JSON.parse` |
| .NET | `BinaryFormatter` | `System.Text.Json` |

Machine learning models are often stored with pickle too. Loading a model file from an unknown source is like running a program from there. Formats that contain only numbers, such as safetensors, avoid that.

### JSON can be made dangerous

JSON itself holds only data. Some libraries can be set to read a class name from the text and create this class. This option goes by names such as "default typing" or "type name handling". Leave it off. Read into a fixed type with a schema:

```python
import json
from dataclasses import dataclass


@dataclass
class Cart:
    user: str
    items: list


def load_cart(text):
    raw = json.loads(text)
    if set(raw) != {"user", "items"} or not isinstance(raw["items"], list):
        raise ValueError("unexpected content")
    return Cart(str(raw["user"]), [int(item) for item in raw["items"]])


print(load_cart('{"user": "mina", "items": [3, 5]}'))
```

Output:
```text
Cart(user='mina', items=[3, 5])
```

The program decides which class is created, never the data.

### Where such data hides

Look for it in cookies, hidden form fields, caches such as Redis, message queues, files, and calls between servers. A cache seems internal. But if an attacker gets write access to it through another weakness, pickled data there turns a small problem into full control. Data that begins with `rO0` in Base64 is a serialized Java object.

If data must travel through the client and come back unchanged, **sign** it. A signature with a secret key (HMAC) proves that the content is yours:

```python
from itsdangerous import BadSignature, URLSafeSerializer

signer = URLSafeSerializer("EXAMPLE-KEY", salt="cart")
text = signer.dumps({"user": "mina", "total": 40})
print(signer.loads(text))
try:
    signer.loads(text[:-1] + ("A" if text[-1] != "A" else "B"))
except BadSignature:
    print("changed on the way")
```

Output:
```text
{'user': 'mina', 'total': 40}
changed on the way
```

This library signs JSON. The content is not secret, only protected against change. And even signed data should be in a harmless format, in case the key leaks.

### XML and external entities

XML has a feature from old times: a document can define **entities**, and an entity can load a file or an address. A parser that supports this can be made to read files from the server:

```xml
<?xml version="1.0"?>
<!DOCTYPE order [ <!ENTITY note SYSTEM "file:///etc/hostname"> ]>
<order><comment>&note;</comment></order>
```

If the program shows the comment, it shows the content of the file. This is **XXE**, XML external entity injection. With a web address in place of the file, it becomes SSRF. Entities that contain other entities many times can also grow to gigabytes and stop the server.

The repair is to switch off document type definitions. In Java, whose standard parsers allow them by default:

```java
var factory = DocumentBuilderFactory.newInstance();
factory.setFeature(
    "http://apache.org/xml/features/disallow-doctype-decl", true);
```

In Python, the built-in `xml.etree` does not load external entities. For foreign documents, the package `defusedxml` also blocks other tricks. With `lxml`, set `resolve_entities=False` and `no_network=True`. Remember hidden XML: office documents, SVG pictures and SAML logins all contain it.

### YAML

`yaml.safe_load` reads only plain data. The unsafe loader of PyYAML can create any Python object. In Ruby and Java libraries, check the same option. YAML also has anchors, which can grow like the XML entities, so limit the size of foreign documents.

### Exercise

A service stores sessions as pickled objects in a cookie, "encrypted with a key, so nobody can change them". What can go wrong, and what do you propose?

### Solution

Encryption alone does not always prevent changes. And if the key ever leaks, for example through a log or a code repository, everybody who has it can run code on the server. The format turns a stolen key into full control. Use a server-side session with a random id in the cookie. If data must be in the cookie, use signed JSON with a schema, so that the worst case with a leaked key is false session data. Replace the key now, since old copies may exist.

### Key points

- Formats such as pickle and Java serialization can run code while loading.
- Use JSON or another pure data format, and let the program choose the type.
- Sign data that travels through the client, and still keep the format harmless.
- Switch off document types and external entities in XML parsers.
- Caches and queues count as input too.

### Questions

Question: Why is unsafe deserialization worse than ordinary bad input?
Answer: The format itself can create any object and call functions while it is being read. So code runs before the program can check anything. The only safe way is not to read such formats from untrusted sources, and to use pure data formats.

Question: Does signing pickled data make it safe?
Answer: It is safe only as long as the key stays secret and is used correctly. If the key leaks, the attacker gets code execution. With signed JSON, a leaked key leads only to forged data. So change the format as well.

Question: What is XXE, and how do you prevent it?
Answer: An XML document defines an external entity that points to a file or address, and the parser inserts its content. An attacker can read files or make the server send requests. Prevent it by disabling document type definitions and external entities in the parser.

Question: Which YAML function do you use in Python, and why?
Answer: yaml.safe_load, because it creates only plain data such as lists, texts and numbers. The unsafe loader can create arbitrary Python objects and thereby run code from the document.
