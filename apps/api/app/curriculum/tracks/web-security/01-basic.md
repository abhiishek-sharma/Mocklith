---
title: The basics
level: basic
---

## SQL injection
SQL injection happens when user input becomes part of a SQL command. If you build the text yourself, a visitor can type characters that end your value and add their own condition. The database cannot tell your part from theirs. The fix is a query with parameters: you send the command and the values separately, so a value is always only a value. Removing quotes by hand is not a good defense, because you will miss a case. Parameters work for values, not for names of tables or columns. If a user may choose the sort column, compare the choice with a fixed list. As a second protection, give the application's database user only the rights it needs.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (name TEXT, secret TEXT)")
db.execute("INSERT INTO users VALUES ('mina', 'blue'), ('omar', 'green')")

typed = "x' OR '1'='1"
unsafe = "SELECT name FROM users WHERE name = '" + typed + "'"
print("unsafe:", db.execute(unsafe).fetchall())
print("safe:", db.execute("SELECT name FROM users WHERE name = ?", (typed,)).fetchall())
```

Output:
```text
unsafe: [('mina',), ('omar',)]
safe: []
```

### Key points

- With parameters, the database gets the command and the value separately, so the value can never change the command.

### Questions

Question: Why does a query with parameters stop SQL injection, while the joined text does not?
Answer: With parameters, the database gets the command and the value separately, so the value can never change the command. In joined text both are one string, and the input can add its own SQL.

## Cross-site scripting
In cross-site scripting, or XSS, an attacker gets their own script into a page that another person opens. The browser runs it as if it came from your site, so it can read the page, send requests as that user and change what they see. It happens when you put user text into HTML without encoding. The fix is to encode at the moment of output, for the place where the text goes: HTML, an attribute, a URL or a script each need different rules. Modern template engines do this by default, so be careful with functions that switch it off, such as `innerHTML`. If users may write formatted text, clean it with a proven library. A Content Security Policy is a good second layer, but not a replacement.

```python
from html import escape

comment = "<script>steal()</script>"
print("<p>" + comment + "</p>")
print("<p>" + escape(comment) + "</p>")
```

Output:
```text
<p><script>steal()</script></p>
<p>&lt;script&gt;steal()&lt;/script&gt;</p>
```

### Key points

- The right encoding depends on where the text appears, such as HTML, a URL or a script, and you know that only at output.

### Questions

Question: Why should you encode user text when you show it, and not only clean it when it is saved?
Answer: The right encoding depends on where the text appears, such as HTML, a URL or a script, and you know that only at output. Text can also reach the database by other ways that skipped the cleaning.

## Who you are and what you may do
Authentication answers "who are you?". Authorization answers "may you do this?". Many leaks come from checking only the first. Example: a logged-in user opens `/invoices/1041`, changes the number to 1042 and sees another customer's invoice. The server checked the login but not the owner. This is called broken access control or an insecure direct object reference. Check on the server, for each request, that this user may use this object, best as part of the query itself. Hiding a button in the page protects nothing, because anyone can send the request directly. Random ids are harder to guess, but they are no replacement for the check. Refuse by default, and allow what a rule permits.

```python
invoices = {1041: ("mina", 90), 1042: ("omar", 250)}


def get_invoice(user, number):
    owner, amount = invoices.get(number, (None, None))
    if owner != user:
        return "404 not found"
    return f"invoice {number}: {amount}"


print(get_invoice("mina", 1041))
print(get_invoice("mina", 1042))
```

Output:
```text
invoice 1041: 90
404 not found
```

### Key points

- Anyone can type the address or send the request without your page.

### Questions

Question: Why is it not enough to hide the link to other people's invoices in the page?
Answer: Anyone can type the address or send the request without your page. Only a check on the server that the invoice belongs to the logged-in user protects the data.
