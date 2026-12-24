---
title: Injection
level: basic
---

## SQL injection
**Injection** always has the same cause: a program mixes its own commands with foreign data in one text, and another program reads that text. The reader cannot tell which part came from whom. SQL injection is the best-known form.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (name TEXT, secret TEXT)")
db.execute("INSERT INTO users VALUES ('mina', 'blue'), ('omar', 'green')")

typed = "x' OR '1'='1"
unsafe = "SELECT name FROM users WHERE name = '" + typed + "'"
print(unsafe)
print("unsafe:", db.execute(unsafe).fetchall())

safe = "SELECT name FROM users WHERE name = ?"
print("safe:", db.execute(safe, (typed,)).fetchall())
```

Output:
```text
SELECT name FROM users WHERE name = 'x' OR '1'='1'
unsafe: [('mina',), ('omar',)]
safe: []
```

The visitor's text contains a quote, which ends the value. What follows is read as SQL. The condition is now always true, and the query returns everybody.

### What an attacker can reach

- Read data that the page should not show, even from other tables, by adding a `UNION SELECT`.
- Log in without a password, if the login query is built like this.
- Change or delete data.
- In some databases, read files or run programs, when the database user has the rights.

Showing nothing does not help. In a **blind** injection, the attacker sees no data but notices whether the page is different for a true and a false condition, or how long the answer takes. With many such yes-or-no questions, the data comes out letter by letter. Tools do this automatically.

### The repair: parameters

With a **parameterized query**, also called a prepared statement, the command and the values travel separately. The database first reads the command. The value is then only a value, whatever it contains.

```python
db.execute("SELECT * FROM orders WHERE owner = ? AND total > ?", (user, 100))
```

```java
var statement = connection.prepareStatement(
    "SELECT * FROM orders WHERE owner = ? AND total > ?");
statement.setString(1, user);
statement.setInt(2, 100);
```

The sign for a place differs: `?`, `%s`, `:name` or `$1`. In Python's PostgreSQL drivers it is `%s`. This looks like text formatting and is not. Compare the two lines:

```python
cursor.execute("SELECT * FROM t WHERE id = %s", (value,))   # safe
cursor.execute("SELECT * FROM t WHERE id = %s" % value)     # injection
```

The first gives the value to the driver. The second builds the text itself. An f-string has the same problem.

### Parts that cannot be parameters

Names of tables and columns, and words such as `ASC`, cannot be parameters. Choose them from a fixed list, as in the last lesson. For a list of values, create as many places as you need:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE products (id INTEGER, name TEXT)")
db.execute("INSERT INTO products VALUES (1,'tea'),(2,'rice'),(3,'100% oats')")

ids = [1, 3]
places = ",".join("?" * len(ids))
query = f"SELECT name FROM products WHERE id IN ({places})"
print(db.execute(query, ids).fetchall())

typed = "%"
pattern = "%" + typed.replace("\\", "\\\\").replace("%", "\\%")
pattern = pattern.replace("_", "\\_") + "%"
query = "SELECT name FROM products WHERE name LIKE ? ESCAPE '\\'"
print(db.execute(query, (pattern,)).fetchall())
```

Output:
```text
[('tea',), ('100% oats',)]
[('100% oats',)]
```

The f-string adds only question marks, never data. The second query shows a smaller problem: in `LIKE`, the signs `%` and `_` have a meaning. Without the escaping, a search for `%` would return everything. That is no injection, but it can be slow or show too much.

### Object mappers

Libraries such as SQLAlchemy, Hibernate or Django's ORM use parameters by themselves. They are safe as long as you use their normal methods. Each has a way to pass raw SQL, `text()`, `raw()`, `nativeQuery`, and there the danger is back:

```python
session.execute(text("SELECT * FROM t WHERE id = :id"), {"id": value})  # safe
session.execute(text(f"SELECT * FROM t WHERE id = {value}"))            # not
```

### Stored data comes back

A value can be stored safely and cause harm later, when another part of the program reads it and glues it into a query. This is **second-order** injection. So the rule is not "use parameters for user input". It is "use parameters for **every** value, wherever it comes from".

Stored procedures are not automatically safe either. If a procedure builds SQL from text inside, it has the same problem.

### More layers

1. The application's database user has only the rights it needs. A reporting page needs no right to write, and no application needs the right to drop tables.
2. Do not show database errors to visitors. They tell an attacker about tables and columns. Log them, and show a general message.
3. Static analysis tools find queries that are built from text. Run them in CI.
4. A web application firewall blocks simple attempts. It buys time and is not the repair.

### Exercise

Find the two mistakes and repair them: `query = f"SELECT * FROM logs WHERE level = '{level}' ORDER BY {column} LIMIT " + limit`.

### Solution

All three values are put into the text. `level` and `limit` are values, so they become parameters. `column` is a name, so it is chosen from a list. The limit also gets a range.

```python
COLUMNS = {"time", "level", "source"}


def build(level, column, limit):
    if column not in COLUMNS:
        raise ValueError("unknown column")
    count = min(max(int(limit), 1), 100)
    query = f"SELECT * FROM logs WHERE level = ? ORDER BY {column} LIMIT ?"
    return query, (level, count)


print(build("error", "time", "5000"))
```

Output:
```text
('SELECT * FROM logs WHERE level = ? ORDER BY time LIMIT ?', ('error', 100))
```

### Key points

- Injection happens when commands and foreign data are mixed in one text.
- Parameters send the command and the values separately, so a value can never become a command.
- Use parameters for every value, also for data from your own database.
- Names of columns and tables come from a fixed list.
- Few rights for the database user and hidden error messages limit the damage.

### Questions

Question: Why does a parameterized query stop SQL injection, while escaping quotes by hand is risky?
Answer: With parameters, the database gets the command and the values separately, so a value is never read as SQL. Escaping by hand must be right for every place, character set and database, and numbers without quotes are not protected at all. One forgotten place is enough.

Question: Does using an ORM mean that you are safe from SQL injection?
Answer: Its normal methods use parameters, so they are safe. But each ORM allows raw SQL, and text that is built with user data there is open to injection. Sorting columns and dynamic filters are typical places. These need review.

Question: What is a blind SQL injection?
Answer: The page shows no data and no error, but it behaves differently for true and false conditions, or it answers later. An attacker asks many yes-or-no questions this way and reads data step by step. So hiding error messages alone does not solve the problem.

Question: What is second-order SQL injection?
Answer: Harmful text is stored correctly at first. Later, other code reads it from the database, trusts it and builds a query from it. The defense is to use parameters for every value and not only for direct user input.

## Cross-site scripting and output encoding
In **cross-site scripting**, XSS for short, an attacker gets their own script into a page that another person opens. The browser cannot know that it does not belong to you. It runs with all rights of your site: it can read the page, send requests as the user, and change what the user sees. In effect, the attacker sits at the victim's keyboard.

The cause is again injection, this time into HTML:

```python
from html import escape

comment = "<script>alert(1)</script>"
print("<p>" + comment + "</p>")
print("<p>" + escape(comment) + "</p>")
```

Output:
```text
<p><script>alert(1)</script></p>
<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>
```

In the second line, the browser **shows** the characters and does not run them. `<` became `&lt;`. This is **output encoding**, also called escaping. The harmless `alert(1)` stands for whatever the attacker would really do.

### Three kinds

| Kind | How the script gets in | Example |
|---|---|---|
| **stored** | it is saved on the server and shown to others | a comment, a profile name |
| **reflected** | it is in the request and comes back in the answer | a search page that shows the search text |
| **DOM-based** | a script in the page puts it there, without the server | text from the address into `innerHTML` |

Stored is the worst, since every visitor is hit. Reflected needs the victim to open a prepared link. The DOM kind is the subject of the next lesson.

### The place decides the encoding

This is the central point, and a favorite question. Text needs a different treatment in each place:

| Place | Example | What to do |
|---|---|---|
| between tags | `<p>HERE</p>` | HTML encoding |
| in an attribute | `<input value="HERE">` | HTML encoding, **always with quotes** |
| in an address | `<a href="/s?q=HERE">` | URL encoding for the part |
| a whole address | `<a href="HERE">` | check that it begins with `https:` |
| in a script | `<script>let x = HERE</script>` | JSON encoding with `<` escaped, or avoid it |
| in an event attribute | `onclick="f('HERE')"` | do not do it |

Two examples of why HTML encoding alone is not enough:

```python
import json
from html import escape
from urllib.parse import urlsplit


def link(address):
    if urlsplit(address).scheme not in ("http", "https"):
        raise ValueError("only web addresses")
    return f'<a href="{escape(address)}">site</a>'


print(escape("javascript:alert(1)"))
print(link("https://example.com/?a=1&b=2"))
try:
    link("javascript:alert(1)")
except ValueError as error:
    print(error)

data = {"name": "</script><b>"}
print(json.dumps(data).replace("<", "\\u003c"))
```

Output:
```text
javascript:alert(1)
<a href="https://example.com/?a=1&amp;b=2">site</a>
only web addresses
{"name": "\u003c/script>\u003cb>"}
```

An address that begins with `javascript:` runs as a script when it is clicked. It contains no character that HTML encoding would change. So the **scheme** must be checked. In the last case, the text `</script>` inside a JSON value would end the script block early, because the browser looks for the end tag first. Writing `<` as `\u003c` means the same in JSON and is harmless in HTML.

### Let the template engine do it

Modern template engines encode by default. In Jinja, `{{ name }}` is encoded, if auto-escaping is on, as it is in Flask for `.html` files:

```python
from jinja2 import Environment

page = Environment(autoescape=True).from_string(
    '<p title="{{ name }}">{{ name }}</p>'
)
print(page.render(name='<b>"Bo"</b>'))
```

Output:
```text
<p title="&lt;b&gt;&#34;Bo&#34;&lt;/b&gt;">&lt;b&gt;&#34;Bo&#34;&lt;/b&gt;</p>
```

Each engine has a switch that turns the encoding off: `|safe` in Jinja and Django, `raw` in others, `dangerouslySetInnerHTML` in React, `v-html` in Vue. Search your code for them. Each one needs a reason. A plain Jinja `Environment()` outside Flask has auto-escaping **off**.

### Encode at output, not at input

Some programs encode text when it is saved. That is wrong for three reasons. You do not know yet where the text will be used. The data becomes damaged for other uses, so `Tom & Jerry` appears as `Tom &amp; Jerry` in an email. And text can reach the database by other ways that skip the step. Store the original, and encode at the last moment for the place where it goes.

### When users may write formatted text

If visitors may use bold text and links, you cannot encode everything. Then **sanitize**: a library reads the HTML and keeps only allowed tags and attributes. DOMPurify is the usual choice in JavaScript, and `nh3` in Python. Never write such a filter with regular expressions. Browsers repair broken HTML in surprising ways, and simple filters miss these. A language such as Markdown helps, but its output needs sanitizing too, because it may contain raw HTML and `javascript:` links.

### More layers

- `HttpOnly` cookies: the script cannot read the session.
- A **Content Security Policy** forbids inline scripts. It has its own lesson.
- The right content type: a JSON answer that is sent as `text/html` can be opened as a page. Send `application/json` and the header `X-Content-Type-Options: nosniff`.

### Exercise

A page contains `<img src="/avatar/{{ user }}" alt={{ user }}>` in a template with automatic encoding. Is there a way in? What do you change?

### Solution

The attribute `alt` has no quotes. HTML encoding does not touch spaces, so a name such as `x onerror=alert(1)` ends the value at the space and adds a new attribute. No special character is needed. Put quotes around every attribute: `alt="{{ user }}"`. In `src`, use URL encoding for the part of the address (`{{ user|urlencode }}`), and limit user names to simple characters in the first place.

### Key points

- XSS runs an attacker's script in your page with the rights of the user.
- Encode at the moment of output, for the exact place: HTML, attribute, address or script.
- Always put attributes in quotes, and check the scheme of addresses that users provide.
- Template engines encode by default, so look at every place where this is turned off.
- For formatted text from users, use a proven sanitizer.

### Questions

Question: Why should you encode user text when you show it, and not when it is saved?
Answer: The right encoding depends on the place, such as HTML, an address or a script, and you know that only at output. Encoding at input damages the data for other uses and misses text that arrives in other ways. So store the original and encode for each output.

Question: What can an attacker do with XSS if the session cookie is HttpOnly?
Answer: They cannot read the cookie, but the script still runs in the user's page. It can send requests that carry the cookie, read what the page shows, change forms or display a false login. HttpOnly limits the damage and does not solve the problem.

Question: What is the difference between stored, reflected and DOM-based XSS?
Answer: Stored XSS is saved on the server and shown to other users. Reflected XSS is part of the request and is sent back in the answer, so the victim must open a prepared link. DOM-based XSS happens completely in the browser, when a script writes untrusted text into the page.

Question: Why is HTML encoding not enough for a link that a user provides?
Answer: An address that starts with javascript: contains no characters that HTML encoding changes, and it runs a script on click. You must check that the scheme is http or https, and then encode the address for the attribute.

## XSS in the browser and in modern frameworks
Much of today's HTML is not made by the server but by scripts in the browser. So injection can happen there, without the server ever seeing it. This is **DOM-based XSS**.

```javascript
// the address is /search#<img src=x onerror=...>
const query = decodeURIComponent(location.hash.slice(1));
document.querySelector("#title").innerHTML = "Results for " + query;
```

The part after `#` is never sent to the server, so no server log shows the attack. The script takes text from a **source** that the attacker controls and gives it to a **sink** that reads it as HTML.

| Sources | Sinks that run or build code |
|---|---|
| `location` and its parts | `innerHTML`, `outerHTML`, `insertAdjacentHTML` |
| `document.referrer` | `document.write` |
| `postMessage` data | `eval`, `new Function`, `setTimeout("text")` |
| `localStorage`, answers of an API | `element.src`, `href` with a foreign address |

A script tag that is inserted with `innerHTML` does not run. That is no protection, because other elements have event attributes such as `onerror`.

### The repair

Use functions that treat text as text:

```javascript
title.textContent = "Results for " + query;     // text, never HTML

const link = document.createElement("a");
link.textContent = name;
link.href = new URL("/users/" + encodeURIComponent(name), location.origin);
list.append(link);
```

`textContent` never creates elements. If you really must insert HTML, sanitize it first: `box.innerHTML = DOMPurify.sanitize(html)`.

If a page receives messages from other windows, it must check who sent them:

```javascript
window.addEventListener("message", (event) => {
  if (event.origin !== "https://pay.example.com") return;
  showStatus(String(event.data.status));
});
```

### What frameworks do, and what not

React, Vue, Angular and Svelte put values into the page as text by default. `<p>{comment}</p>` is safe in React. That removes most XSS. These gaps remain:

- **The raw HTML switch**: `dangerouslySetInnerHTML`, `v-html`, `{@html}`. Sanitize what you put there.
- **Addresses**: `<a href={user.website}>` accepts `javascript:` in several frameworks. Check the scheme yourself.
- **Direct access** to the DOM through references and old libraries.
- **Data in the first page**: with rendering on the server, state is often written into a script block as JSON. It must be escaped as in the last lesson.
- **Templates from users**: if a user's text is compiled as a template, the user can write code.

A small check for addresses:

```javascript
function safeLink(value) {
  try {
    const url = new URL(value, "https://app.example.com");
    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.href
      : "#";
  } catch {
    return "#";
  }
}

console.log(safeLink("/help"));
console.log(safeLink("https://example.com/a b"));
console.log(safeLink("JavaScript:alert(1)"));
console.log(safeLink("java\nscript:alert(1)"));
```

Output:
```text
https://app.example.com/help
https://example.com/a%20b
#
#
```

The last two lines show why you use the browser's own parser and not `startsWith("javascript:")`. Browsers ignore case and remove line breaks inside the address. A simple comparison would miss both.

### Trusted Types

A large program has hundreds of places that could write to `innerHTML`. **Trusted Types** is a browser feature that you switch on with a header:

```http
Content-Security-Policy: require-trusted-types-for 'script'
```

Then the dangerous sinks refuse plain text. They accept only values that went through a policy that you wrote, for example one that sanitizes. A review then needs to look only at the policies. Check whether all browsers that you support have it. Others simply ignore the header.

### Prototype pollution

A JavaScript speciality: every normal object inherits from one shared object. If code copies fields from user data without care, a field named `__proto__` can change that shared object, and suddenly **all** objects have a new property.

```javascript
function mergeUnsafe(target, source) {
  for (const key in source) {
    if (typeof source[key] === "object" && source[key] !== null) {
      target[key] = mergeUnsafe(target[key] ?? {}, source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

function merge(target, source) {
  for (const key of Object.keys(source)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) continue;
    const value = source[key];
    target[key] = value !== null && typeof value === "object"
      ? merge(Object.create(null), value)
      : value;
  }
  return target;
}

const input = JSON.parse('{"__proto__": {"isAdmin": true}}');
merge({}, input);
console.log("careful:", {}.isAdmin);
mergeUnsafe({}, input);
console.log("unsafe:", {}.isAdmin);
```

Output:
```text
careful: undefined
unsafe: true
```

After the unsafe merge, a check such as `if (user.isAdmin)` is true for everybody. Validate input with a schema, use `Map` for free keys, keep merge libraries up to date, and check own properties with `Object.hasOwn`.

### Scripts from others

A chat box or an analytics script that you include runs as part of your page and can do everything that XSS can. Include few, load them only on pages that need them, never on the payment page if you can avoid it. For a file that does not change, add its fingerprint, so that the browser refuses a changed one:

```html
<script src="https://cdn.example.com/lib.js"
        integrity="sha384-..." crossorigin="anonymous"></script>
```

This is called **subresource integrity**.

### Exercise

A single-page application shows a message after login: `box.innerHTML = params.get("msg")`, so that the address `/login?msg=Please+sign+in` works. Name the danger beyond scripts, and propose a better design.

### Solution

An attacker can send a link to the real site with their own HTML in it. Besides scripts, they can show a false form or a text such as "call this number", and the address in the browser is the correct one. With `textContent`, scripts and forms are gone, but foreign text can still be shown. Better: allow only known codes, `/login?msg=signin`, and look up the text in a table in the program. Unknown codes show nothing.

### Key points

- DOM-based XSS moves text from a source such as the address into a sink such as `innerHTML`.
- Use `textContent` and element functions, and sanitize when HTML is really needed.
- Frameworks encode text but do not protect raw HTML switches, `javascript:` addresses and templates from users.
- Parse addresses with `URL` and allow only certain schemes.
- Every foreign script on your page has all rights of your page.

### Questions

Question: Why can DOM-based XSS be invisible in the server's logs?
Answer: The harmful text may be in the part of the address after the hash sign, which the browser does not send. The page's own script reads it and writes it into the document. So the server never sees it, and the repair must be in the front-end code.

Question: Is a React application safe from XSS?
Answer: Mostly, since values in JSX are inserted as text. Gaps are dangerouslySetInnerHTML with unsanitized data, links with a javascript: address, direct DOM access, badly escaped server-side state, and vulnerable third-party scripts. So it still needs review and a Content Security Policy.

Question: What is prototype pollution?
Answer: Code that copies user-controlled keys into an object lets an attacker set __proto__ or constructor properties. This changes the shared prototype, so all objects get a new property, such as isAdmin. Prevent it with schema validation, by skipping these keys, and by using Map or objects without a prototype.

Question: What does subresource integrity protect against?
Answer: It protects against a changed file on a foreign server, for example a hacked content network. The page states the hash of the expected file, and the browser refuses to run anything else. It does not help when the original file was already harmful.

## Command, template and other injections
SQL and HTML are only two of many languages that a program writes. Whenever you build a text for another interpreter, ask the same question: can the data become a command?

### Shell commands

A page makes a thumbnail by starting a program. The file name comes from the user:

```python
import subprocess

name = "photo.jpg; echo injected"

subprocess.run(f"echo converting {name}", shell=True)
subprocess.run(["echo", "converting", name])
```

Output:
```text
converting photo.jpg
injected
converting photo.jpg; echo injected
```

With `shell=True`, a shell reads the text. For it, `;` separates two commands. The second form starts the program directly with a list of arguments. There is no shell, so special characters mean nothing.

The rules, best first:

1. **Do not start a program.** Use a library: an image library, a function for DNS, `shutil` for files.
2. If you must, pass a **list of arguments** and no shell. In Node, that is `execFile` or `spawn`, not `exec`. In Java, `ProcessBuilder` with a list.
3. Validate the arguments with an allow list.
4. Beware of **options**. A file name such as `--output=/etc/x` is one argument, but the program may read it as an option. Put `--` before file names, if the program supports it, or make sure that names begin with `./`.
5. Run it with few rights, a time limit and a memory limit.

`shlex.quote` in Python makes a text safe for a Unix shell. It is a last resort for cases where a shell is unavoidable.

### Code

`eval`, `exec`, `new Function` and similar functions run text as code of your own language. With user data in it, an attacker has everything. A calculator does not need `eval`:

```python
import ast
import operator

OPERATORS = {ast.Add: operator.add, ast.Sub: operator.sub,
             ast.Mult: operator.mul, ast.Div: operator.truediv}


def calculate(text):
    def value(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return node.value
        if isinstance(node, ast.BinOp) and type(node.op) in OPERATORS:
            return OPERATORS[type(node.op)](value(node.left), value(node.right))
        raise ValueError("not allowed")

    if len(text) > 100:
        raise ValueError("too long")
    return value(ast.parse(text, mode="eval").body)


print(calculate("2 + 3 * 4"))
try:
    calculate("__import__('os').getcwd()")
except ValueError as error:
    print(error)
```

Output:
```text
14
not allowed
```

The program accepts numbers and four operators and refuses everything else: an allow list for a small language.

### Templates

Server-side template injection happens when the user's text becomes part of the **template** and not of its data:

```python
from jinja2 import Environment
from jinja2.sandbox import SandboxedEnvironment

name = "{{ 7 * 7 }}"
env = Environment(autoescape=True)
print(env.from_string("Hello " + name).render())
print(env.from_string("Hello {{ name }}").render(name=name))
```

Output:
```text
Hello 49
Hello {{ 7 * 7 }}
```

The first page calculated what the visitor wrote. In many template languages, that leads to running any code on the server. Always pass user text as a value. If customers may write their own mail templates, use a simple language made for it, or a sandbox, and expect that sandboxes have holes.

### NoSQL

Document databases take structures as queries. If the web framework turns input into an object, the visitor can send an operator in place of a value:

```python
def find(users, query):
    def fits(user):
        for field, wanted in query.items():
            if isinstance(wanted, dict) and "$ne" in wanted:
                if user[field] == wanted["$ne"]:
                    return False
            elif user[field] != wanted:
                return False
        return True
    return [user["name"] for user in users if fits(user)]


users = [{"name": "mina", "pin": "4821"}]
sent = {"name": "mina", "pin": {"$ne": ""}}
print("unsafe:", find(users, sent))
print("safe:", find(users, {key: str(value) for key, value in sent.items()}))
```

Output:
```text
unsafe: ['mina']
safe: []
```

`{"$ne": ""}` means "not equal to empty", so any PIN fits. The small function imitates how such a database behaves. The repair is to force the expected type. A schema with `pin: str` does it.

### Headers and logs

HTTP headers and log files are separated by line breaks. If user text with a line break gets into a header, an attacker can add their own headers. Modern frameworks refuse this. In log files, they can add false lines:

```python
name = "mina\n2026-01-01 INFO login ok user=admin"
print("login failed user=" + name)
print("login failed user=" + name.encode("unicode_escape").decode())
```

Output:
```text
login failed user=mina
2026-01-01 INFO login ok user=admin
login failed user=mina\n2026-01-01 INFO login ok user=admin
```

Logging in a structured form such as JSON solves this, since it encodes line breaks.

### Regular expressions

A pattern with nested repetition, such as `(a+)+$`, can take a very long time for certain texts, because it tries countless ways to divide them. An attacker sends such a text and blocks a server process. This is called **ReDoS**. Avoid nested repetitions, limit the length of the input before matching, never let users provide patterns, or use an engine that runs in linear time, such as RE2, or the ones in Go and Rust.

### A table of interpreters

| Target | Danger | Safe way |
|---|---|---|
| SQL | text in a query | parameters |
| shell | special characters | list of arguments, no shell |
| HTML | tags, attributes | encoding by the template |
| template language | user text as a template | pass it as data |
| own language | `eval` | a small parser |
| document database | operators as values | force types with a schema |
| LDAP, XPath | special characters in filters | the library's escaping function |
| CSV for a spreadsheet | cells that begin with `=`, `+`, `-` or `@` | put a quote mark in front |
| log | line breaks | structured logs |

### Exercise

A tool runs `os.system("ping -c 1 " + host)` for a host that the user enters. Write a safe function. What remains risky even then?

### Solution

```python
import ipaddress


def ping_command(text):
    address = ipaddress.ip_address(text.strip())
    return ["ping", "-c", "1", str(address)]


print(ping_command(" 192.0.2.10 "))
try:
    ping_command("192.0.2.10; reboot")
except ValueError as error:
    print("refused")
```

Output:
```text
['ping', '-c', '1', '192.0.2.10']
refused
```

The text must be an IP address, and the command is a list for `subprocess.run(..., timeout=5)`. What remains: a visitor can use your server to test addresses inside your own network. That is a form of server-side request forgery, which the next chapter explains. So limit the feature to staff, or refuse private addresses.

### Key points

- Every interpreter that receives text from your program can be injected.
- Do not start shells. Use libraries or a list of arguments.
- Never pass user text to `eval` or as a template.
- Force the expected types before you query a document database.
- Limit the length of input for regular expressions, and avoid nested repetition.

### Questions

Question: What is the difference between subprocess with shell=True and a list of arguments?
Answer: With shell=True, a shell reads the text and gives a meaning to characters such as ; and |, so user data can add commands. With a list, the program starts directly and each item is exactly one argument. Options that begin with a dash still need attention.

Question: What is server-side template injection?
Answer: User text is joined into the template source, so the template engine runs what the user wrote. This can end in full control of the server. Keep templates fixed and pass user text only as variables.

Question: How can a NoSQL database be injected although there is no SQL text?
Answer: The query is a structure. If the input can be an object, the attacker sends an operator such as "not equal" in place of a string, and the condition is true. Validating types with a schema prevents it.

Question: What is ReDoS, and how do you prevent it?
Answer: Some regular expressions with nested repetition need exponential time for specially built text. One request can then keep a processor core busy for a long time. Use simple patterns, limit the input length, or use an engine with guaranteed linear time.
