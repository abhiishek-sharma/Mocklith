---
title: SonarQube
group: devops
summary: Find bugs, security problems and hard to maintain code automatically, and block bad changes early.
aliases: SonarQube Server, SonarQube Cloud, SonarCloud, SonarLint, SonarScanner
---

# Basic

## Static analysis reads code without running it
SonarQube reads your source code and compares it with rules. This is static analysis: the program is not started. It finds things such as a value that can be null when you use it, a password written in the code, a condition that is always true, or a function that is too complex to understand. A scanner runs in your pipeline and sends the result to a server, which shows issues and their history. It does not know what your program is meant to do. So it cannot tell you that a price is calculated wrongly. It works together with tests and code review and does not replace them. The same rules in the editor show problems even before you commit.

```properties
# sonar-project.properties
sonar.projectKey=shop-api
sonar.sources=src
sonar.tests=tests
sonar.python.version=3.13
```

Question: Your project has no open SonarQube issues. Why can it still have serious bugs?
Answer: Static analysis only checks code against general rules. It does not know the intended behavior, so wrong business logic, missing features and many runtime problems need tests and review.

## Rules, quality profiles and quality gates
Two terms sound alike but answer different questions. A quality profile is the set of rules that is active for a language: what do we look for? A quality gate is a list of conditions for the result: is this good enough to go on? Typical conditions are no new serious issues and enough test coverage on new code. The gate gives a clear pass or fail that a pipeline can use. Start with the built-in profile and gate and change them only for a reason. If you switch on every rule, developers get hundreds of small remarks, stop reading them, and miss the important one.

```bash
sonar-scanner \
  -Dsonar.host.url="$SONAR_HOST_URL" \
  -Dsonar.token="$SONAR_TOKEN" \
  -Dsonar.qualitygate.wait=true
```

Question: What is the difference between a quality profile and a quality gate?
Answer: The profile decides which rules are checked. The gate decides whether the measured result passes, for example no new serious issues and enough coverage on new code.

# Intermediate

## Focus on new code
An old project may show thousands of issues on the first day. Nobody can fix them all, and a gate on the whole project would block every release. The practical answer is to put the conditions on new code: everything that changed since a chosen point, such as the last version or the main branch. Every change must be clean, and old code improves when you work on it for another reason. You choose the definition of new code to fit how you release. A period of 30 days is simple, but an issue that is 31 days old stops counting as new without being fixed. Comparing with a branch or version avoids that.

Question: You add SonarQube to a ten year old project with 8,000 issues. How do you start without stopping all work?
Answer: Put the gate on new code only, so each change must be clean while old issues do not block anyone. Old code gets better when it is changed, and you plan separate work only for the serious old risks.

## Coverage comes from your tests
SonarQube does not run your tests. Your test tool runs them and writes a coverage report, and the scanner reads that file. So "0 percent coverage" usually means that the report was not found, was in the wrong format or has paths that do not match the source. Run the tests before the scanner in the pipeline. Coverage tells you which lines ran during tests, not whether the tests checked anything. A test without a single assertion raises coverage and proves nothing. Use the number to find code that no test touches. Do not use it as the only sign of quality, or people will write tests for the number.

```bash
pytest --cov=src --cov-report=xml:coverage.xml
sonar-scanner -Dsonar.python.coverage.reportPaths=coverage.xml
```

Question: Your tests pass, but SonarQube shows zero coverage. What do you check first?
Answer: Whether the coverage report exists and the scanner reads it: the order of steps, the setting with its path, the format, and file paths inside the report that match the source folder.

# Advanced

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

Question: Why does a security hotspot need a person, while a vulnerability finding can go directly on the fix list?
Answer: A hotspot marks sensitive code whose risk depends on how it is used, so someone must review the context and decide. For a vulnerability, the analysis already has a strong reason to say that the code is unsafe.

## False alarms and gates people respect
Every static analysis tool reports some things that are not problems. How a team handles them decides whether the tool stays useful. Mark a single case as a false positive or accept it, with a short reason, so that others can check the decision. If one rule is wrong for your code most of the time, change the profile for everybody instead of hiding a hundred cases. Exclude generated code and copied libraries from the analysis. Limit who may close security issues. The worst habit is an "ignore" comment added only to make the pipeline green, because it hides the next real problem on that line too. Look at the list of accepted issues from time to time, since a reason can become outdated.

```properties
sonar.exclusions=**/generated/**,**/vendor/**
sonar.coverage.exclusions=**/migrations/**
sonar.cpd.exclusions=**/testdata/**
```

Question: One rule gives false alarms in almost every file. Why is it better to change the profile than to mark each case?
Answer: Marking each case costs time again and again and teaches people to ignore the tool. Changing the rule once in the profile is a visible team decision and keeps the remaining findings meaningful.
