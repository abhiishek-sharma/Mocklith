---
title: In depth
level: advanced
---

## Security issues, hotspots and data flow
SonarQube treats security findings in two ways. A vulnerability is code that the analysis believes is wrong and must be fixed. A security hotspot is code that may be fine or not, such as the use of a weak random function, and a person must decide. Mark it as safe only after you understand where the value goes. The more advanced check is taint analysis: it follows data from a source an attacker controls, such as a request parameter, to a dangerous place, such as a SQL query, even through several functions. This deep check depends on the language and the product edition. It also has limits, since it may not know that your own function cleans the data, and it cannot see a missing permission check.

```python
def find_user(request, db):
    name = request.args["name"]  # source
    query = "SELECT * FROM users WHERE name = '" + name + "'"
    return db.execute(query)  # dangerous place


def find_user_safe(request, db):
    return db.execute("SELECT * FROM users WHERE name = ?", (request.args["name"],))
```

### Key points

- A hotspot marks sensitive code whose risk depends on how it is used, so someone must review the context and decide.

### Questions

Question: Why does a security hotspot need a person, while a vulnerability finding can go directly on the fix list?
Answer: A hotspot marks sensitive code whose risk depends on how it is used, so someone must review the context and decide. For a vulnerability, the analysis already has a strong reason to say that the code is unsafe.

## False alarms and gates people respect
Every static analysis tool reports some things that are not problems. How a team handles them decides whether the tool stays useful. Mark a single case as a false positive or accept it, with a short reason, so that others can check the decision. If one rule is wrong for your code most of the time, change the profile for everybody instead of hiding a hundred cases. Exclude generated code and copied libraries from the analysis. Limit who may close security issues. The worst habit is an "ignore" comment added only to make the pipeline green, because it hides the next real problem on that line too. Look at the list of accepted issues from time to time, since a reason can become outdated.

```properties
sonar.exclusions=**/generated/**,**/vendor/**
sonar.coverage.exclusions=**/migrations/**
sonar.cpd.exclusions=**/testdata/**
```

### Key points

- Marking each case costs time again and again and teaches people to ignore the tool.

### Questions

Question: One rule gives false alarms in almost every file. Why is it better to change the profile than to mark each case?
Answer: Marking each case costs time again and again and teaches people to ignore the tool. Changing the rule once in the profile is a visible team decision and keeps the remaining findings meaningful.
