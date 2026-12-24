---
title: First steps with SonarQube
level: basic
---

## What static analysis can and cannot find
A reviewer looks at 400 changed lines on a Friday afternoon. They discuss the names of variables and miss that a file is opened and never closed when an error occurs. People are good at judging ideas and bad at checking the same hundred small things in each change. A program is the opposite. **SonarQube** is such a program. It reads your source code, compares it with rules and shows what breaks them.

Reading code without running it is called **static analysis**. Running the program and watching it, as tests do, is dynamic.

### What it finds

| Kind of problem | Example |
|---|---|
| Reliability | a value that can be null is used, a condition is always true |
| Security | a password in the code, a query built from user input |
| Maintainability | a function that nobody can follow, a copied block, a variable that is never used |

Look at this function. It runs, and the first test passes.

```python
def average_price(items):
    total = 0
    for item in items:
        total += item["price"]
        if item["price"] < 0:
            raise ValueError("negative price")
            print("skipped", item)
    return total / len(items)


print(average_price([{"price": 10}, {"price": 20}]))
```

Output:
```text
15.0
```

Static analysis reports that the `print` can never run, because it stands after `raise`. It sees this in a second and without a test. For an empty list, the function divides by zero. Some analyzers can find this kind of mistake when they can follow the value; often they cannot, because an empty list from outside is only possible and not proven.

### How it works

The analyzer does not search for text. It first builds a **syntax tree**, a structure that shows what is a call, a condition or a name. Rules walk through this tree. Better rules also follow the possible ways through a function, step by step, and remember what is known about each value on the way. This is called **symbolic execution** or data flow analysis. So a rule can say "on this path, `user` is null, and here you use it".

Python can show you its own tree, and a tiny rule on it takes a few lines:

```python
import ast

SOURCE = """
def load(path, cache={}):
    try:
        return open(path).read()
    except:
        return None
"""


def check(tree):
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef):
            for default in node.args.defaults:
                if isinstance(default, (ast.Dict, ast.List, ast.Set)):
                    yield default.lineno, "a changeable default is shared by all calls"
        if isinstance(node, ast.ExceptHandler) and node.type is None:
            yield node.lineno, "this except hides every kind of error"


for line, message in sorted(check(ast.parse(SOURCE))):
    print(f"line {line}: {message}")
```

Output:
```text
line 2: a changeable default is shared by all calls
line 5: this except hides every kind of error
```

SonarQube has thousands of such rules for more than thirty languages, each with an explanation and an example of the repair.

### What it cannot know

It does not know what your program **should** do. If the discount is calculated with 20 instead of 10 percent, the code is perfect for the analyzer. It does not see that a page lacks a permission check, because nothing in the code says that one is needed. It does not see that a service is slow under load.

So it is one of several nets, and each has different holes: the compiler, static analysis, tests, review by people, and monitoring in production.

### Two kinds of mistakes of the tool

A **false positive** is a report about code that is fine. A **false negative** is a problem that is not reported. A tool that reports everything suspicious has many of the first kind, and people stop reading. A careful tool has more of the second kind. SonarQube tries to keep false positives low for its default rules. "No issues" therefore means "nothing was found" and never "there is nothing".

### Exercise

Decide for each problem whether static analysis is likely to find it: (a) a variable is assigned and never read, (b) the invoice shows the wrong tax for one country, (c) a private key lies in the repository, (d) the search needs 9 seconds with a million products, (e) a file is not closed if an error occurs.

### Solution

(a), (c) and (e) are likely to be found, since the pattern is visible in the code. (b) needs a test with the right expected value. (d) needs a load test or monitoring. Analysis can at most warn about a pattern that is known to be slow.

### Key points

- Static analysis reads code without running it and compares it with rules.
- It works on a syntax tree and follows values along the possible paths.
- It cannot know the intention, so wrong business logic stays invisible.
- No findings does not mean no problems.

### Questions

Question: A project has no open issues in SonarQube. Why can it still have serious bugs?
Answer: The analysis only checks code against general rules. It does not know what the program should do, so wrong calculations, missing features, missing permission checks and slow behavior remain. These need tests, review and monitoring.

Question: What is the difference between static and dynamic analysis?
Answer: Static analysis reads the source or the compiled code without running it, so it covers all paths but may be unsure about real values. Dynamic analysis watches the running program, so what it finds really happened, but only for the inputs that were tried.

Question: What are false positives, and why are they dangerous?
Answer: They are reports about code that is correct. If there are many, developers learn to ignore the tool or to silence it, and then real problems are missed too. That is why the choice of rules matters more than their number.

## Running a server and the first scan
SonarQube has two halves. The **server** stores results and shows them in the browser. The **scanner** runs where your code is, on your laptop or in the pipeline, reads the code and sends a report. If you keep these two apart in your head, most setup problems become simple.

### Start a server for learning

```bash
docker run -d --name sonarqube -p 127.0.0.1:9000:9000 sonarqube:community
```

After a minute or two, open `http://localhost:9000`. The first login is `admin` with the password `admin`, and you must change it at once. This start uses a small database inside the container. It is only for trying: it cannot be updated to a new version, and everything is gone with the container. A real server needs an external database, and a later lesson shows this.

If the container stops at once on Linux, its log probably mentions `vm.max_map_count`. SonarQube contains the search program Elasticsearch, which needs this kernel limit raised: `sudo sysctl -w vm.max_map_count=524288`.

### Create a project and a token

In the web page, create a project with a key such as `shop-api`. Then create a **token** for the analysis. A token is a long random text that replaces a password for programs. A project token can only send analyses for one project, so it does little harm if it leaks. You see it once. Store it in the secret store of your pipeline, never in the repository.

### Describe the project

```properties
# sonar-project.properties, in the root of the repository
sonar.projectKey=shop-api
sonar.sources=src
sonar.tests=tests
sonar.python.version=3.13
sonar.sourceEncoding=UTF-8
```

`sonar.sources` is the code to check, `sonar.tests` the test code. The separation matters: test code has other rules and does not count for coverage and size. If a folder is in both, the scanner stops with the message that a file cannot be indexed twice.

### Scan

```bash
export SONAR_HOST_URL=http://localhost:9000
export SONAR_TOKEN="<your token>"
sonar-scanner
```

The program `sonar-scanner` needs to be installed first, or you use its container:

```bash
docker run --rm --network host \
  -e SONAR_HOST_URL -e SONAR_TOKEN \
  -v "$PWD:/usr/src" sonarsource/sonar-scanner-cli
```

At the end of its output you find a line with the address of the result. In between stands `ANALYSIS SUCCESSFUL`. This only means that the report was sent. The server now works on it, and the result appears some seconds later.

### The right scanner for your build

| You build with | Use |
|---|---|
| Maven | the goal `sonar:sonar` |
| Gradle | the plugin `org.sonarqube` and the task `sonar` |
| .NET | `dotnet sonarscanner begin`, then build, then `end` |
| anything else | `sonar-scanner` with the properties file |

For Java and C#, the scanner must know the compiled classes and libraries. With them, it knows which type a name has, and many rules need this. That is why the special scanners run together with the build. For a Java project with plain `sonar-scanner`, you have to give `sonar.java.binaries` yourself. For C and C++, the analysis needs a record of the compiler calls.

### Which edition?

- **Community Build** is free and open source. It analyzes the main branch only.
- **Developer Edition** adds branches, pull requests, more languages and deeper security analysis.
- **Enterprise Edition** adds overviews over many projects, reports and faster processing.
- **Data Center Edition** runs on several nodes, so that one can fail.
- **SonarQube Cloud** is the hosted form: nothing to install.

> Interviewers sometimes ask about pull requests in the free version. The honest answer is that the Community Build does not support them. A team needs a paid edition, or uses the hosted service.

### Exercise

You run the scanner in a container with `SONAR_HOST_URL=http://localhost:9000`, but without `--network host`. It reports that the server cannot be reached, although your browser shows it. Explain and give one other solution.

### Solution

Inside the scanner container, `localhost` is this container, and no server runs there. With `--network host` on Linux, it shares the network of the machine. The other solution is a common Docker network: start both containers in it and use `http://sonarqube:9000`, the name of the server container.

### Key points

- The scanner reads code where the code is, and the server stores and shows results.
- "Analysis successful" means sent, not passed.
- Use the scanner of your build tool, because Java and C# rules need the compiled types.
- Branches and pull requests need a paid edition or the hosted service.

### Questions

Question: What is the difference between the SonarQube server and the scanner?
Answer: The scanner runs next to the code, reads files, applies the rules and sends a report. The server gives it the rules, processes the report, stores issues and measures and shows them. So the scanner needs access to the server, but the server does not need access to the code.

Question: Why should you not run production on the database that comes with the first start?
Answer: The built-in database is only for evaluation. It cannot be upgraded or moved, and it is not made for load. A real installation uses an external database such as PostgreSQL with backups.

Question: Why does the scan of a Java project need the compiled classes?
Answer: Many rules must know the types behind names and calls, also from libraries. The analyzer reads this from the compiled code. Without it, the analysis fails or finds less. With the Maven or Gradle scanner after a build, this is set automatically.

Question: Which token would you use in a pipeline, and why?
Answer: A token for the analysis of one project. It can only send results for this project, so a leak has a small effect. I store it as a secret with an expiry date and never use the token of a person or administrator.

## Reading the result: issues, ratings and measures
The first scan of a real project shows 1,340 issues, two hotspots, a letter C and "12 d debt". What is important here? This lesson explains the words, so that you can look at the right five things and leave the rest.

### An issue

An **issue** is a place in the code that breaks a rule. It has the rule with an explanation, the file and line, a severity, an estimated time for the repair, a status and possibly a person who takes care of it. For rules that follow values, it also shows the steps: "here it can be null, here it is passed on, here it is used". Read these steps from the first to the last, since the mistake is often at the beginning and not at the marked line.

### Three qualities

Each issue harms at least one **software quality**:

- **Security:** protection against attackers.
- **Reliability:** the program does what it should, also in unusual cases.
- **Maintainability:** people can understand and change the code.

One issue can affect several of them with different severities. From the highest to the lowest they are Blocker, High, Medium, Low and Info.

Older versions and many companies use other words for the same: **Bug** for reliability, **Vulnerability** for security and **Code smell** for maintainability, with the severities Blocker, Critical, Major, Minor and Info. The administrator can choose which of the two views is shown. In an interview, know both.

### Security hotspots

A **hotspot** is not an issue. It is a place where security depends on the use, such as a random number: harmless for a game, dangerous for a password. A person must look and decide. The lesson about security covers this.

### Ratings from A to E

| Rating | Reliability and security: worst open issue | Maintainability: debt compared with size |
|---|---|---|
| A | none above Info | up to 5 percent |
| B | at least one Low | up to 10 percent |
| C | at least one Medium | up to 20 percent |
| D | at least one High | up to 50 percent |
| E | at least one Blocker | over 50 percent |

For reliability and security, a single issue decides. So a project with one Blocker gets an E, no matter how large it is. For maintainability, the size matters. **Technical debt** is the sum of the estimated repair times. It is divided by the estimated time to write all the code again, with 30 minutes per line by default.

```python
def maintainability(debt_minutes, lines, minutes_per_line=30):
    ratio = debt_minutes / (lines * minutes_per_line)
    for letter, limit in (("A", 0.05), ("B", 0.10), ("C", 0.20), ("D", 0.50)):
        if ratio <= limit:
            return letter, f"{ratio:.1%}"
    return "E", f"{ratio:.1%}"


one_day = 8 * 60
print(maintainability(12 * one_day, 20_000))
print(maintainability(12 * one_day, 1_500))
```

Output:
```text
('A', '1.0%')
('C', '12.8%')
```

Twelve days of debt are little for 20,000 lines and much for 1,500. The number is an estimate for comparing. Do not plan a calendar with it.

### Other measures

- **Coverage:** the share of code that ran during tests. It comes from your test tool.
- **Duplications:** the share of lines in blocks that exist more than once.
- **Cognitive complexity:** how hard a function is to understand.
- **Lines of code:** without comments and empty lines. Some licenses are based on it.

### The status of an issue

| Status | Meaning |
|---|---|
| Open | found and not handled |
| Fixed | the last analysis did not find it any more; set automatically |
| False positive | the rule is wrong here; set by a person |
| Accepted | it is right, but we will not repair it now; set by a person |

You never set "Fixed" by hand. You repair the code, and the next analysis notices it. If you mark an issue as a false positive or accept it, write a comment with the reason.

### What to look at first

1. The status of the quality gate: passed or failed.
2. The tab for **new code**: what did we add lately?
3. Security and reliability with the severities Blocker and High.
4. Hotspots that wait for a review.
5. Then the rest, when you work on that file anyway.

### Exercise

Project A has 300 low maintainability issues and nothing else. Project B has one reliability issue with the severity Blocker. Which ratings for reliability do they get, and which one worries you more?

### Solution

A gets an A for reliability, because no issue affects it. B gets an E because of the single Blocker. B is more urgent: a Blocker means a high chance that the program fails in production, and it is one repair. The 300 small ones make changes slower over time, and they are repaired step by step.

### Key points

- Three qualities: security, reliability, maintainability. The older words are vulnerability, bug and code smell.
- For reliability and security, the worst open issue decides the letter.
- The maintainability rating compares estimated repair time with size.
- "Fixed" comes from the next analysis, not from a click.

### Questions

Question: How can a project of a million lines get an E for security?
Answer: The rating depends on the worst open issue, not on the number or the size. One open security issue with the severity Blocker is enough. This is intended, because a single serious hole is enough for an attacker.

Question: What is technical debt in SonarQube, and how seriously do you take the number?
Answer: It is the sum of the estimated times to repair all maintainability issues. I use it to compare and to see a direction over months. I would not promise a manager that the work takes exactly that long, because each estimate is a fixed value for its rule.

Question: What is the difference between Accepted and False positive?
Answer: False positive says that the rule is wrong at this place and nothing needs to be repaired. Accepted says that the problem is real, but we decided not to repair it now. Both need a reason, and accepted issues should be looked at again.

Question: What is the difference between a bug and a code smell?
Answer: A bug is likely to make the program behave wrongly, so it affects reliability. A code smell works today but makes the code harder to understand and change, so it affects maintainability. Newer versions speak of software qualities, and one issue can affect several.

## Rules, quality profiles and quality gates
The scan now runs after each change. Two questions remain: what is it looking for, and when is the result good enough to go on? SonarQube has a separate object for each. Confusing them is the classic mistake in interviews.

### The profile: what do we look for?

A **quality profile** is a list of active rules for one language. Each language has its own profile, so a project with Python and JavaScript uses two. The built-in profile is called **Sonar way**. It is maintained with each update and has a good choice of rules with few false alarms.

If you want changes, do not copy the profile. **Extend** it: your profile inherits all rules of the parent, and you add or switch off some. When Sonar way gets new rules, yours gets them too. A copy stays as it was on the day you made it.

Many rules have parameters. For example, the limit for the complexity of a function is 15 by default, and you can set another number in the profile. You can also change the severity.

### The gate: is it good enough?

A **quality gate** is a list of conditions on the result. If one is not met, the gate fails. The built-in gate looks only at **new code**, which is code that was added or changed lately:

| Condition on new code | Limit |
|---|---|
| Issues | none |
| Security hotspots reviewed | 100 percent |
| Coverage | at least 80 percent |
| Duplicated lines | at most 3 percent |

This is the logic of such a gate:

```python
GATE = [
    ("new issues", lambda value: value == 0),
    ("hotspots reviewed", lambda value: value == 100),
    ("coverage", lambda value: value >= 80),
    ("duplication", lambda value: value <= 3),
]


def gate(result, new_lines):
    failed = []
    for name, is_good in GATE:
        too_small = new_lines < 20 and name in ("coverage", "duplication")
        if not too_small and not is_good(result[name]):
            failed.append(name)
    return "FAILED: " + ", ".join(failed) if failed else "PASSED"


result = {
    "new issues": 0,
    "hotspots reviewed": 100,
    "coverage": 61.5,
    "duplication": 0,
}
print(gate(result, new_lines=140))
print(gate(result, new_lines=8))
```

Output:
```text
FAILED: coverage
PASSED
```

The second call shows a detail that surprises many people. For changes with fewer than 20 new lines, coverage and duplication are not checked by default, because a percentage of three lines says little.

### Making the pipeline wait

The scanner sends its report and ends with success, even if the gate fails later. If the pipeline should stop, tell the scanner to wait:

```bash
sonar-scanner -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=300
```

Now it asks the server until the result is ready and ends with an error if the gate failed. If the server needs longer than the timeout in seconds, the step fails as well.

### How strict?

Start with the built-in profile and the built-in gate. Change something only for a reason that you can write in one sentence. If you switch on all rules, developers get hundreds of remarks about style. They stop reading, and the one real bug is lost among them. Do not lower the gate for a single project because of a deadline either. Everybody will ask for the same.

Good reasons for a change are a company rule, such as "no direct output to the console in services", or a rule that is wrong for your framework in nearly every case.

### Who may change it?

Restrict the rights for profiles and gates to a small group. Every change affects all projects at once: a new rule can create 5,000 issues overnight. SonarQube lists the changes of a profile with date and author, so you can explain why the numbers jumped.

### Exercise

A team says: "Our gate is too strict. The rule about unused imports annoys us." Is this a matter for the gate or for the profile? What do you suggest?

### Solution

It is a matter for the profile, because it decides which rules are active. The gate only counts the result. Suggest first to let the editor remove unused imports automatically; then the rule never disturbs anyone. If the team still does not want it, switch it off in an extended profile and write down the reason.

### Key points

- Profile: which rules. Gate: which conditions on the result.
- Extend the built-in profile instead of copying it.
- The built-in gate checks new code: no issues, reviewed hotspots, 80 percent coverage, 3 percent duplication.
- The pipeline stops only if the scanner waits for the gate.

### Questions

Question: What is the difference between a quality profile and a quality gate?
Answer: The profile is the set of active rules for a language and decides what the analysis looks for. The gate is a set of conditions on the measured result and decides whether it is good enough. A profile change creates or removes issues, and a gate change only judges them differently.

Question: The quality gate failed, but the pipeline is green. Why?
Answer: The scanner only sends the report and does not wait for the result by default. With sonar.qualitygate.wait=true it waits and ends with an error when the gate fails. Another way is a webhook that tells the pipeline the result.

Question: Why extend the Sonar way profile instead of copying it?
Answer: An extended profile keeps its connection to the parent, so new and improved rules arrive with updates. A copy is frozen and becomes outdated without anybody noticing. In both cases I can switch rules on and off.

Question: Coverage of the new code is only 40 percent, but the gate passes. How can this be?
Answer: The change probably has fewer than 20 new lines. Then the conditions for coverage and duplication are ignored by default. It is also possible that the project uses another gate without a coverage condition.
