---
title: Project and interview preparation
level: advanced
---

## Project: bring an old service under control
You take a small service with real weaknesses, connect it, read the results and improve it in the right order. You can do it with the local server from the second lesson. At the end you have a before and after that you can show.

### Step 1: the old service

```python
# src/orders.py
import random
import sqlite3


def find_orders(db, customer):
    query = "SELECT id FROM orders WHERE customer = '%s'" % customer
    return db.execute(query).fetchall()


def reset_code():
    return "".join(str(random.randint(0, 9)) for _ in range(6))


def total(order, vip):
    if order is not None:
        if order["lines"]:
            result = 0
            for line in order["lines"]:
                if line["qty"] > 0:
                    if vip:
                        result = result + line["price"] * line["qty"] * 0.9
                    else:
                        result = result + line["price"] * line["qty"]
            return result
        else:
            return 0
    else:
        return 0


def connect(path):
    try:
        return sqlite3.connect(path)
    except:
        pass
```

Before you scan, read it yourself and note what you would criticize. Comparing your list with the result is the best exercise in this course.

### Step 2: connect and scan

Create `sonar-project.properties` as in the second lesson. Run the scan. Depending on version and edition you will see about this:

| Finding | Kind | Order |
|---|---|---|
| query built from text | security issue or hotspot | 1 |
| random numbers that can be predicted | hotspot | 2 |
| `except` without a type hides all errors | reliability or maintainability | 3 |
| `total` is too complex | maintainability, perhaps just below the limit | 4 |
| coverage 0 percent | measure | first step before repairs |

### Step 3: tests before changes

`total` must keep its behavior. Write tests that hold it:

```python
def total(order, vip):
    lines = order["lines"] if order else []
    amount = sum(line["price"] * line["qty"] for line in lines if line["qty"] > 0)
    return amount * 0.9 if vip else amount


def test_total():
    order = {"lines": [{"price": 10, "qty": 2}, {"price": 5, "qty": -1}]}
    assert total(order, vip=False) == 20
    assert total(order, vip=True) == 18
    assert total({"lines": []}, vip=False) == 0
    assert total(None, vip=True) == 0


test_total()
print("same behavior, one level of nesting")
```

Output:
```text
same behavior, one level of nesting
```

Run the tests with the old function first, and then with the new one. The strange case is a negative quantity. The old code skips it, so the new code does too. Whether this is right is a question for the shop and not for a refactoring.

### Step 4: the security repairs

```python
import secrets
import sqlite3


def find_orders(db, customer):
    query = "SELECT id FROM orders WHERE customer = ?"
    return db.execute(query, (customer,)).fetchall()


def reset_code():
    return "".join(str(secrets.randbelow(10)) for _ in range(6))


db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE orders (id INTEGER, customer TEXT)")
db.executemany("INSERT INTO orders VALUES (?, ?)", [(1, "ana"), (2, "ben")])
print(find_orders(db, "ana"))
print(find_orders(db, "x' OR '1'='1"))
print(len(reset_code()))
```

Output:
```text
[(1,)]
[]
6
```

The attack text is now only a name that nobody has. For `connect`, remove the `try` completely: if the database cannot be opened, the program should say so and stop.

### Step 5: the gate

Add the coverage report, put the scan into your pipeline, and wait for the gate. Then create a pull request with a mistake on purpose, such as a new function without a test. With an edition that supports pull requests you see the failed check there, otherwise on the main branch. Repair it, and look at how the status changes.

### Step 6: write down what you agreed

A short page in the repository: which gate applies, how new code is defined, who may mark issues, what is excluded and why, and how to connect the editor. New colleagues need this page more than a training.

### Exercise

Your scan shows no finding for the query in `find_orders`. Your edition has no taint analysis, and no rule fired. What do you conclude for your project?

### Solution

"No finding" does not mean safe. The rule may be missing in the edition, or it cannot follow this form of text building. So security needs a second net: code reviews with a list of questions, a free analyzer for your language with its report imported, and tests that send attack texts. Write down in the page from step 6 what your setup does not check.

### Key points

- Read the code yourself before you look at the findings.
- Order: tests, security, reliability, then structure.
- A refactoring keeps the behavior, also the strange one.
- Know and write down what your setup cannot find.

### Questions

Question: In which order do you work on the findings in an old service?
Answer: First I make sure that there are tests for what I will change. Then security issues that can be reached from outside, then reliability, then structure in files that change often. Cosmetic findings come last or never.

Question: During a refactoring you find a strange behavior that is probably a bug. What do you do?
Answer: I keep it in the refactoring and record it in a test, so that the change stays neutral. I report the behavior and correct it in a separate change after asking. If both are mixed, nobody can later see which change caused a problem.

Question: Why is random.randint wrong for a reset code?
Answer: Its numbers come from a formula whose state can be calculated from earlier values, so an attacker may predict the next code. The secrets module uses the secure source of the operating system. The code should also expire quickly and allow only a few attempts.

## Quick review and tricky questions
SonarQube is seldom a whole interview. It comes up as a part of questions about quality, pipelines and security. Good candidates know the words exactly and speak soberly about the limits.

### Terms side by side

| Pair | Difference |
|---|---|
| Profile and gate | which rules, and which conditions on the result |
| Scanner and server | analyzes the code, and stores and judges |
| Vulnerability and hotspot | the tool is fairly sure, and a person must decide |
| Bug and code smell | behaves wrongly, and is hard to maintain |
| False positive and accepted | the rule is wrong, and we live with it for now |
| Overall code and new code | everything, and what changed since a chosen point |
| Cyclomatic and cognitive | number of paths, and difficulty of reading |

### Numbers to remember

- The built-in gate: 0 new issues, 80 percent coverage, 3 percent duplication, 100 percent reviewed hotspots, all on new code.
- Limit for cognitive complexity in most languages: 15 for a function.
- Port 9000, first login `admin` and `admin`, change it at once.
- Fewer than 20 new lines: coverage and duplication are not checked.

### Tricky cases

**"Does SonarQube run your tests?"** No, it only reads their reports.

**"Can SonarQube replace code review?"** No. It takes the mechanical part away, so that people have time for the question whether the change is right and simple enough.

**"Is SonarQube a security scanner?"** Partly. It finds unsafe patterns in your own code. It does not attack the running application, and holes in libraries need an additional function or tool.

**"We have 95 percent coverage and still many bugs."** Coverage measures execution, not checking. Look at the assertions, the edge cases and the integration between parts.

**"Let us set the gate to zero issues for all code."** Then every team with an old project is blocked, and exceptions follow until the gate means nothing. New code first.

**"Why does the scan find less in Java than expected?"** Often the libraries were not given to the analyzer, so types are unknown. The output has a warning about unresolved classes.

### Old and new names

Job advertisements and older articles use other names, and an interviewer may too. SonarLint is now SonarQube for IDE. SonarCloud is now SonarQube Cloud. The self-hosted product is SonarQube Server, and its free form is the Community Build, earlier the Community Edition. The setting `sonar.login` for the token was replaced by `sonar.token`. If you use an old name, nobody minds. If you know both, you show that you have followed the product for a while.

### SonarQube compared with other tools

- **Linters** such as ESLint, Ruff or Checkstyle: quick, close to the code, no history, no gate over several languages.
- **Security analyzers** such as Semgrep or CodeQL: strong in rules that you write yourself or in deep queries, less about maintainability.
- **Dependency scanners** such as Trivy: known holes in libraries and images, nothing about your own code.

A usual combination: formatter and linter in the editor, SonarQube for quality with a gate, a dependency scanner for libraries.

### Exercise

You have one minute. Explain to a manager without technical knowledge why the team wants SonarQube, what it costs and what it does not do.

### Solution

"Each change to our software is checked automatically against known mistakes, before customers see it. This finds some errors and security problems early, when a repair takes minutes. It costs a server or a subscription, some days for the setup, and a few minutes with each change. It does not check whether we build the right thing. For that we still need tests and people who read the changes. We will see the effect in the number of problems after releases."

### Key points

- Know the pairs of terms, because interviewers love to swap them.
- The built-in gate concerns new code only.
- Say what the tool does not do before you are asked.
- Linter, SonarQube and dependency scanner complete each other.

### Questions

Question: What does it mean that a quality gate has failed?
Answer: At least one condition on the analysis result is not met, for example the coverage of new code is below 80 percent. It does not mean that the analysis was broken. The page shows the condition, and the change should be corrected before the merge.

Question: How do you explain clean as you code in one sentence?
Answer: Everything that we add or change must meet the standard, while old code is only improved when we work on it. So quality rises without a large cleaning project, and no change is blocked by problems that others made years ago.

Question: Why should coverage not be a personal target for developers?
Answer: People optimize what is measured. They write tests that run code without checking results, and the number rises while the safety does not. I use coverage to find untested parts and talk about the value of tests in the review.

Question: What is the difference between SonarQube and a tool such as Trivy?
Answer: SonarQube analyzes the code that we wrote for bugs, unsafe patterns and maintainability. Trivy looks at what we took from others: packages in images and lock files with known vulnerabilities, and also configuration. A pipeline usually needs both kinds.

## Longer scenarios with full answers
These cases are about people as much as about technology. An interviewer wants to see that you protect quality without stopping work.

### Scenario 1: the release on Friday

*"It is 16:00, the release must go out, and the gate fails because of coverage 74 instead of 80 percent. What do you do?"*

First look at what is not covered. If it is the new payment logic, the answer is: write the test, it takes half an hour, or release on Monday. If it is a start script or a part that is hard to test, a person with this responsibility may allow the merge once. The decision is written into the pull request with a name and a task for Monday. What you do not do: lower the gate for all, exclude the folder, or write a test without a check.

Afterwards ask why this was noticed only on Friday at 16:00. The check on each pull request would have shown it on Tuesday.

### Scenario 2: 40 teams, 40 opinions

*"Each team wants its own rules. How do you organize it?"*

One company profile for each language that extends Sonar way, with few additions. Teams may add stricter rules in a profile that extends the company profile, but they cannot switch off the security rules. One gate for all as the default, and a second one for special cases such as prototypes, with an end date. A small group with people from several teams decides on changes, in the open and with a reason. Announce each change a week before. Measure the false positives for each rule, and remove the worst ones quickly. This builds trust faster than any speech.

### Scenario 3: nobody looks at it

*"We have had SonarQube for two years. The gate is red in all projects, and nobody cares."*

A gate that is always red is not a gate. Do not begin with cleaning up. Set the new code definition anew, so that the count starts today, and check that the conditions apply to new code only. Then all projects are green for the moment. Make the check required in two volunteer teams. Collect their complaints for two weeks and remove annoying rules. Show the result to the others: how many problems were stopped, how long it took. Then extend it. Delete projects that do not exist any more, because a clean overview helps too.

### Scenario 4: the hidden hole

*"A penetration test found an SQL injection. SonarQube showed nothing. The management asks whether the tool is useless."*

Look at the facts without defending anything. Was this code analyzed at all, or excluded? Was the rule active? Does the edition have data flow analysis for this language? Does the input come through a framework that the analyzer does not know? Was there a finding that somebody marked as safe? Each answer leads to another step: remove the exclusion, activate the rule, configure the unknown source or use a second tool.

Then the answer to the management: such a tool finds many cases and never all. Security needs several nets. This hole was caught by another one, which is how it should work. Now search the whole code for the same pattern, because it is rarely alone.

### Scenario 5: move to a new server

*"Our SonarQube runs on an old machine with a version from three years ago. Plan the move."*

1. List what is there: version, plugins, number of projects, connections to pipelines and logins, scanner versions.
2. Decide between an own server and the hosted service: who runs it, may the results leave the company, what does it cost?
3. Plan the path of versions. With an old one, you may have to pass through a long-term version in between.
4. Try everything with a copy of the database, and measure the time. Check plugins; replace those that are no longer maintained.
5. Announce the date, make the backup, move, run the change of the database.
6. Use the same address by DNS, so that no pipeline must be changed. Check the certificates in the scanners.
7. Watch the queue for a week, and keep the old backup until everybody has agreed.

Finally: put the installation into code and plan two updates per year, so that the next move is boring.

### Exercise

*"A developer marks 25 issues as false positives in ten minutes, on the evening before the release. You notice it the next day."* What do you do?

### Solution

Do not start with an accusation. Look at the 25: if one rule was really wrong, the developer did the right thing in the wrong form, and the profile should be changed. If they were real problems, open them again and judge the risk of what was released, first security and reliability. Then talk with them: probably there was pressure and no agreed way for emergencies. Create this way. In addition, limit the right to mark security issues to two people per team, and make a comment with a reason a rule. A list of all newly marked issues in the weekly meeting prevents repetition without blame.

### Key points

- An exception is allowed if it has a person, a reason and an end.
- One common base with stricter additions fits many teams better than free choice.
- A gate that is always red must be started anew on new code.
- When the tool missed something, find out why and search for the same pattern everywhere.

### Questions

Question: The gate blocks an urgent repair of a production failure. What is a sensible rule?
Answer: There is an agreed emergency way: a named person allows the merge, the reason is written down, and the missing part is added the next working day. So the outage ends quickly and the exception stays visible. Changing the gate in the middle of an incident is the wrong way.

Question: How do you bring life back to a SonarQube that everybody ignores?
Answer: I start new code from today, so that every project begins green, and make the check required in a few willing teams. Rules with many false alarms are removed quickly. When these teams have good experience, I extend it with their help.

Question: SonarQube missed an SQL injection. What do you examine?
Answer: Whether the file was analyzed, the rule was active, the edition supports data flow for this language and the source of the data was known to the analyzer. I also check whether a finding was marked as safe. Then I search for the same pattern in all projects and add a second check.

Question: Would you allow teams to have their own quality profiles?
Answer: Yes, with a common base. The team profile extends the company profile, so teams can add rules or adjust limits, while the security rules stay active. That respects differences without losing comparability.
