---
title: SonarQube in daily work
level: intermediate
---

## New code: how old projects become clean
You connect SonarQube to a project that is ten years old. It shows 8,000 issues. The manager wants them "all fixed by summer". This will not happen, and it should not: each repair of old code that works can break something. There is a better way.

### Clean as you code

The idea is to hold only **new code** to the high standard. New code is everything that was added or changed since a chosen point. Old issues are visible, but they do not block anybody. Two things then happen. The project stops getting worse from the first day. And it gets better by itself, because code that matters is changed often.

```python
def years_until_renewed(changed_per_year, target):
    old, years = 1.0, 0
    while 1 - old < target:
        old *= 1 - changed_per_year
        years += 1
    return years


for share in (0.1, 0.2, 0.3):
    print(f"{share:.0%} changed per year: half is new after", end=" ")
    print(years_until_renewed(share, 0.5), "years")
```

Output:
```text
10% changed per year: half is new after 7 years
20% changed per year: half is new after 4 years
30% changed per year: half is new after 2 years
```

The files that nobody changes stay old. But they also cause no work, as long as they run.

### What counts as new?

You choose the **new code definition** for all projects or for each one.

| Definition | New is what changed since | Fits |
|---|---|---|
| Previous version | the last change of the version number | projects with releases |
| Number of days | for example 30 days ago | continuous delivery without versions |
| Reference branch | it left the branch, for example `main` | branches with a clear base |
| Specific analysis | one chosen analysis | a fixed starting point |

For "previous version", the scanner must tell the version, for example with `sonar.projectVersion=2.4.0`. Maven and Gradle do this by themselves. If the version never changes, the new code grows for years, and the gate means less and less. If it changes with each build, new code is only the last build, and a problem from yesterday is already old. Set it to the version that you release.

"Number of days" has a hole: an issue that is 31 days old is suddenly old code and no longer in the gate, without a repair. So with this definition, look at new issues every week.

In a **pull request**, new code is always the change of this request. There you do not have to choose anything.

### How it knows the age of a line

The scanner asks Git who changed each line and when. For this it needs the history. If the pipeline fetches only the newest commit, which many do to save time, the ages are missing or wrong. Then old code can appear as new. The scanner warns with "Shallow clone detected". The cure is a full clone, for example `fetch-depth: 0` in GitHub Actions.

If somebody formats the whole project, every line is new, and thousands of old issues become new ones. Do such a change separately, and tell the others before. For issues that were already known, SonarQube tries to keep the original date by matching rule and content of the line.

### The old issues that you should not ignore

"New code only" is a rule for the gate and not an excuse. Plan separate work for the dangerous old ones:

1. Filter for security, Blocker and High, all code. This is often a list of ten to fifty and not of 8,000.
2. Review the hotspots of parts that can be reached from outside.
3. Look at reliability issues in the files that you change most often, since bugs live there.
4. Leave the rest until you work on the file for another reason.

> If you touch a function for a new feature, repair its old issues in a separate commit. Then the reviewer can see what is a repair and what is new behavior.

### Exercise

A team releases every day, automatically, without version numbers. They use "previous version" and never set a version. What goes wrong, and what do you suggest?

### Solution

Without a change of the version, everything since the first analysis counts as new. After a year, the condition "no new issues" covers the work of the whole year, and one forgotten issue blocks all. Suggest 30 days for the main branch, together with checks on each pull request, so that problems are stopped before they reach the main branch at all.

### Key points

- The gate judges new code, so old projects can start today.
- The new code definition must fit the way you release.
- The scanner needs the full Git history to know the age of lines.
- Old security and reliability issues with high severity get their own plan.

### Questions

Question: You add SonarQube to a ten year old project with 8,000 issues. How do you begin?
Answer: I put the gate on new code only, so each change must be clean and nobody is blocked by old issues. Then I list the old security and reliability issues with high severity and plan their repair. The rest improves when the files are changed anyway.

Question: What does "Shallow clone detected" mean for the analysis?
Answer: The pipeline fetched only a part of the Git history. The scanner cannot see when lines were changed, so new code and the author of an issue can be wrong. I configure the checkout to fetch the whole history.

Question: What is the weakness of the definition "last 30 days"?
Answer: After 30 days an unrepaired issue counts as old code and leaves the gate, although nothing was repaired. A definition by version or branch does not have this effect. If days are used, new issues need regular attention.

Question: After a big reformatting, the gate fails with thousands of issues. Why?
Answer: Git shows every line as changed on that day, so old code is now new code. Formatting should be done in one separate change that everybody knows about. For this case the team can choose a new starting point for new code.

## Coverage and test reports
The dashboard says "Coverage 0.0 percent". The tests ran, 400 of them, all green. This is probably the most common question about SonarQube. The answer lies in one sentence: **SonarQube does not run your tests**. Your test tool runs them and writes a report, and the scanner reads the report.

### The way of the number

```text
test tool runs tests -> coverage tool writes a file -> scanner reads it -> server
        pytest               coverage.xml              path in settings
```

```bash
pytest --cov=src --cov-report=xml:coverage.xml --junitxml=tests.xml
sonar-scanner \
  -Dsonar.python.coverage.reportPaths=coverage.xml \
  -Dsonar.python.xunit.reportPath=tests.xml
```

The order is essential: tests first, then the scanner. The second file is optional and brings the number of tests and their results.

| Language | Usual tool | Setting |
|---|---|---|
| Python | coverage.py, pytest-cov | `sonar.python.coverage.reportPaths` |
| JavaScript, TypeScript | Jest, Vitest, c8 (LCOV format) | `sonar.javascript.lcov.reportPaths` |
| Java, Kotlin | JaCoCo (XML format) | `sonar.coverage.jacoco.xmlReportPaths` |
| Go | `go test -coverprofile` | `sonar.go.coverage.reportPaths` |
| C# | coverlet, dotnet-coverage | `sonar.cs.opencover.reportsPaths` and others |

### Zero percent: a checklist

1. **Does the file exist** when the scanner starts? In a pipeline, tests and scan are often separate jobs on separate machines. Then the file must be passed on.
2. **Does the scanner read it?** Search its output for the name of the file. It says "not found" or how many files it understood.
3. **Is it the right format?** JaCoCo must write XML and not only its binary file.
4. **Do the paths fit?** The report may say `/build/app/src/cart.py`, but the scanner sees `src/cart.py`. This happens when tests run in a container with another folder. For Python, `relative_files = true` in the settings of coverage.py helps.
5. **Are the files excluded**, or in `sonar.tests` instead of `sonar.sources`?

### What is counted

SonarQube joins two questions: did the line run, and did each condition have both results?

```python
def coverage(conditions_true, conditions_false, conditions, lines_run, lines):
    reached = conditions_true + conditions_false + lines_run
    return round(100 * reached / (2 * conditions + lines), 1)


print("lines only:", round(100 * 9 / 10, 1))
print("with conditions:", coverage(3, 1, 4, 9, 10))
```

Output:
```text
lines only: 90.0
with conditions: 72.2
```

Here, 9 of 10 lines ran. But of four conditions, three were true at least once and only one was false. So the number in SonarQube is lower than the line coverage in your test tool. This is not a mistake. It says that some branches were never tried.

### What the number does not say

This test raises the coverage and proves nothing:

```python
def discount(price, percent):
    return price * percent / 100


def test_discount():
    discount(200, 10)


def test_discount_checks_result():
    assert discount(200, 10) == 180


test_discount()
try:
    test_discount_checks_result()
except AssertionError:
    print("the second test found the mistake")
```

Output:
```text
the second test found the mistake
```

Both tests run the same line, so both give 100 percent. Only the second one notices that the function returns the discount and not the new price. Coverage tells you which code **no** test has touched. It never tells you that tested code is right.

When people are measured by the number, they write tests like the first one. Use the 80 percent on new code as a sign to talk about a change, and look in the review at what the tests check.

### Leaving things out

Some code does not need coverage: generated files, database migrations, start scripts. Use `sonar.coverage.exclusions` for them. This only removes them from the coverage. The rules still check them. Keep the list short and reviewed, because it is tempting to exclude everything difficult.

### Exercise

In the pipeline, tests run in one job and write `coverage.xml`. The scan runs in a second job. SonarQube shows 0 percent. The output of the scanner contains `Report not found: coverage.xml`. Explain and solve it.

### Solution

Each job starts on a clean machine, so the file of the first job does not exist in the second. Store the report as an artifact in the first job and download it in the second before the scan. Or run tests and scan in the same job. Afterwards, check that the paths in the report still fit, because the second machine may use another folder.

### Key points

- Tests produce a report, and the scanner only reads it.
- Zero percent: file, order, format, paths, exclusions.
- SonarQube counts lines and conditions together, so its number is lower than line coverage.
- Coverage shows untested code and never proves that a test checks something.

### Questions

Question: Your tests pass, but SonarQube shows zero coverage. What do you check first?
Answer: Whether the coverage report exists when the scanner runs and whether the scanner reads it: order of steps, the setting with its path, the format, and passing files between jobs. If it is read, I compare the paths inside the report with the source folder.

Question: Why is the coverage in SonarQube lower than in the test tool?
Answer: Most test tools show line coverage first. SonarQube also counts for each condition whether it was true and false. Code that ran only on one side of an if counts as partly covered. Different exclusions can be a second reason.

Question: Is 80 percent coverage a sign of good tests?
Answer: It shows that much code ran during tests, not that results were checked. Tests without assertions also raise it. I use it to find untested parts, and judge the quality of tests in the review or with mutation testing, where small mistakes are put in on purpose.

Question: What is the difference between sonar.exclusions and sonar.coverage.exclusions?
Answer: The first removes files from the analysis completely, so no rules are checked. The second only leaves them out of the coverage calculation, and issues in them are still reported. For migrations I use the second, for generated code usually the first.

## Complexity and duplication: understanding and repairing
Two findings appear in almost every project: "Refactor this function to reduce its Cognitive Complexity from 27 to the 15 allowed" and "Duplicated block". Both annoy people, because the repair takes more than one line. Here you learn what is measured, and how to repair it without breaking anything.

### Cognitive complexity

**Cyclomatic complexity**, an older measure, counts the paths through a function. It says how many tests you need. **Cognitive complexity** tries to measure how hard the code is to **read**. Its main idea: nesting is expensive.

- Each break in the straight flow adds 1: `if`, `else`, loops, `catch`, a chain of `and` or `or`.
- For `if`, loops and `catch`, one more is added for each level of nesting around them.
- Calling another function adds nothing.

```python
import ast


def complexity(node, depth=0):
    total = 0
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.For, ast.While, ast.If, ast.ExceptHandler)):
            total += 1 + depth + complexity(child, depth + 1)
        elif isinstance(child, ast.BoolOp):
            total += 1 + complexity(child, depth)
        else:
            total += complexity(child, depth)
    return total


NESTED = """
def shipping(order):
    if order.items:
        for item in order.items:
            if item.heavy:
                if order.country != "DE" and not order.express:
                    return 30
    return 5
"""
FLAT = """
def shipping(order):
    if order.country == "DE" or order.express:
        return 5
    if any(item.heavy for item in order.items):
        return 30
    return 5
"""
print("nested:", complexity(ast.parse(NESTED)))
print("flat:", complexity(ast.parse(FLAT)))
```

Output:
```text
nested: 11
flat: 3
```

The counter is simplified, for example it ignores `else`. But you see the effect: four levels cost 1 + 2 + 3 + 4, and the `and` one more. Both functions give the same results.

### How to lower it

1. **Return early.** Treat the special cases at the top and leave the function. Then the normal case is not inside three conditions.
2. **Give a block a name.** Move a loop body or a long condition into a small function with a name that says what it does.
3. **Replace a chain by a table.** A dictionary from country to price is easier than twelve `elif`.
4. **Split flags.** A function with a parameter `is_admin` that changes everything is really two functions.

Do not split a function in the middle only to please the tool. Two functions of which each makes no sense alone are worse than one of 17.

### Before you change anything

Refactoring means changing the structure and not the behavior. Without tests, you do not know whether you succeeded. If a function has no tests, first write some that hold what it does **now**, even if it looks strange. Then change in small steps, and run the tests after each.

### Duplication

SonarQube looks for blocks of the same code. For most languages, a block counts if at least 100 connected tokens, spread over at least 10 lines, occur again. A token is a word or a sign, such as `if` or `(`. For Java, 10 equal statements count.

Copies are a problem because of repairs: a bug is found, corrected in one place and lives on in the other four. The usual cure is one common function. But look first at **why** the code is equal:

- The same knowledge twice, for example the rule for a discount: join it.
- Equal by accident, for example two forms that have the same fields today: leave it. They will change for different reasons, and a common function would soon need five flags.
- Test data or generated code: exclude it with `sonar.cpd.exclusions`.

```properties
sonar.cpd.exclusions=**/testdata/**,**/migrations/**
```

### Exercise

Lower the complexity of this function without changing the result:

```python
def fee(user, amount):
    if user is not None:
        if user["active"]:
            if amount > 100:
                return 0
            else:
                return 5
        else:
            return 10
    else:
        return 10
```

### Solution

```python
def fee(user, amount):
    if user is None or not user["active"]:
        return 10
    return 0 if amount > 100 else 5


print(fee(None, 50), fee({"active": False}, 500))
print(fee({"active": True}, 500), fee({"active": True}, 50))
```

Output:
```text
10 10
0 5
```

Two cases with the same result became one condition at the top. The four calls show all four paths of the old function, so you can compare before and after.

### Key points

- Cognitive complexity measures how hard code is to read, and nesting costs the most.
- Early returns and named helper functions lower it most.
- Write tests for the present behavior before you refactor.
- Join copies only if they express the same knowledge.

### Questions

Question: What is the difference between cyclomatic and cognitive complexity?
Answer: Cyclomatic complexity counts independent paths and tells how many tests are needed at least. Cognitive complexity estimates how hard the code is to understand, so nested structures count more, and a flat switch counts little. A long switch can have a high value in the first and a low one in the second.

Question: A function is reported with complexity 27 and has no tests. How do you proceed?
Answer: I first write tests that record its present behavior, including edge cases. Then I use early returns, extract blocks with clear names and run the tests after each step. The refactoring goes into its own commit, separate from new features.

Question: Is every duplication bad?
Answer: No. If two blocks express the same rule, they should become one, because a repair must otherwise be made twice. If they are only equal by chance and will change for different reasons, joining them creates a function with many flags. Test data and generated code are excluded.

## Pull requests and the pipeline
A report that arrives after the merge is history. The best moment for a finding is the pull request: the author still knows the code, and nothing has reached the others. In this lesson the scan becomes part of the pipeline.

### A complete job

```yaml
name: quality
on:
  push:
    branches: [main]
  pull_request:
jobs:
  sonarqube:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          fetch-depth: 0
      - uses: actions/setup-python@v6
        with:
          python-version: "3.13"
      - run: pip install -r requirements.txt
      - run: pytest --cov=src --cov-report=xml:coverage.xml
      - uses: SonarSource/sonarqube-scan-action@v6
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
          SONAR_HOST_URL: ${{ vars.SONAR_HOST_URL }}
        with:
          args: -Dsonar.qualitygate.wait=true
```

This is GitHub Actions, and the steps are the same in every system: full history, tests with a report, scan, wait for the gate. For more safety, write the full commit hash of the scan action instead of `v6`, because a tag can be moved to other code, and this step sees your token.

### What happens in a pull request

The scanner recognizes the pull request from variables of the pipeline and sends its number, branch and target. If your system is not recognized, you give them yourself:

```bash
sonar-scanner \
  -Dsonar.pullrequest.key=128 \
  -Dsonar.pullrequest.branch=feature/voucher \
  -Dsonar.pullrequest.base=main
```

The server compares with the target branch and shows only what the change brings. With a connection to GitHub, GitLab, Azure DevOps or Bitbucket, it also sets a check on the pull request and writes a summary or comments at the lines.

For the main branch, the analysis runs again after the merge. This is not double work: this result is the base for all later comparisons and holds the history.

> Remember the editions: the free Community Build analyzes only the main branch. There, a job for pull requests would mix the results of a branch into the main project. So run it only on `main`, and use the editor for early feedback, or choose a paid edition or the hosted service.

### Making it a rule

In the settings of your Git host, mark the check as **required** for the main branch. Without this, the red mark is only advice. Agree at the same time on the way out: who may merge in an emergency with a failed gate, and who checks the next day? If there is no such rule, somebody switches the check off at night, and it stays off.

### Waiting or webhook

`sonar.qualitygate.wait=true` is simple. The job stays busy while the server works, usually some seconds. For large projects or many jobs, a **webhook** is better: the server calls an address of your pipeline when the result is ready. Jenkins, for example, has the step `waitForQualityGate` for this. It needs the webhook to be set up, or it waits until its timeout.

### Pull requests from forks

In a public project, strangers send pull requests from their own copy. The pipeline gives such runs no secrets, and this is right, because the stranger could print them. So the scan fails for lack of a token. Do not solve this by giving secrets to code that you have not read. Projects usually run the tests without secrets and analyze after the review, or use the hosted service, which can analyze public repositories itself.

### Speed

- The scanner stores analyzer files in `~/.sonar/cache`. Keep this folder in the cache of the pipeline.
- Exclude generated code, libraries and large data files.
- In pull requests, several languages reuse results for unchanged files automatically.
- Do not split the scan of one project over several jobs. Each analysis replaces the previous one of the same branch.

### Exercise

A monorepo has two services in the folders `api` and `web`. A colleague runs the scanner once in each folder with the same project key. The dashboard jumps between two contents. Explain it and give the right setup.

### Solution

Each analysis describes the complete state of the project. The scan of `web` therefore replaces that of `api`: its files seem deleted, and their issues are closed. Give each service its own project with its own key, such as `shop-api` and `shop-web`. In SonarQube you can mark them as parts of one monorepo, so that each has its own check on the pull request.

### Key points

- Full history, tests with reports, scan, wait for the gate.
- In a pull request only the change is judged, and the main branch needs its own analysis.
- The check must be required, with an agreed way for emergencies.
- One project key, one complete analysis.

### Questions

Question: Describe the steps of a pipeline with SonarQube.
Answer: Check out with the full history, install and build, run the tests with a coverage report, run the scanner with a token from the secret store, and wait for the quality gate. A failed gate fails the job, and the check is required for merging.

Question: Why do you analyze the main branch again after a merge, if the pull request was clean?
Answer: The analysis of the main branch is the base for comparing later pull requests and holds the history of all measures. Two pull requests that were clean alone can also create a problem together. Without it, the project page shows an old state.

Question: The step waitForQualityGate in Jenkins never ends. What is missing?
Answer: Probably the webhook from SonarQube to Jenkins, or its address cannot be reached from the server. The step waits for that call. I check the list of last deliveries of the webhook in SonarQube and always put a timeout around the step.

Question: Should pull requests from forks get the SonarQube token?
Answer: No. The code in a fork can be changed by anybody, and it could print or send the token. I run tests without secrets for forks and start the analysis only after a review, or use a service that analyzes public code without a secret in the build.

## In the editor: finding problems before the commit
The pipeline answers after ten minutes. By then you are working on something else. In the editor, the same rules answer while you type. This is the cheapest place for a repair, because the code is still in your head.

### SonarQube for IDE

The extension is called **SonarQube for IDE**. Its earlier name was SonarLint, and many people still use it. It exists for Visual Studio Code, the JetBrains editors, Visual Studio and Eclipse. After the installation it works without a server. It underlines problems, explains the rule and offers a **quick fix** for some of them.

By default it checks the open file with the rules of Sonar way. This leads to a well-known problem: the editor shows something, the server does not, or the other way round.

### Connected mode

In **connected mode**, the extension takes from your server:

- the active rules of your quality profile with their parameters,
- the exclusions,
- the decisions: an issue that was accepted or marked as a false positive on the server is not shown,
- issues that only the server can find, such as security problems across several files,
- messages, for example about a changed gate.

So both speak the same language. You need the address and a token of your own user. The connection to the project can be shared in the repository, so that new colleagues only have to log in:

```json
{
  "sonarQubeUri": "https://sonar.example.com",
  "projectKey": "shop-api"
}
```

In Visual Studio Code, this file lies in the folder `.sonarlint` as `connectedMode.json`. The token is never part of it.

### Why results still differ

| Difference | Reason |
|---|---|
| The server shows more | some analyses need the whole project, for example following data across files |
| The editor shows more | you have changes that were not analyzed yet |
| Another version of a rule | the extension and the server have different analyzer versions |
| Nothing in the editor | the file is excluded, or the language needs a build, as for C++ |

The server is the judge, and the editor is the quick helper.

### A workflow that works

1. Write code. Repair underlined places at once, while you know what you meant.
2. Before the commit, look at the list for the changed files.
3. In the pull request, only surprises remain: coverage, duplication, problems across files.
4. If the pipeline finds something that the editor could have found, check the connection of this colleague.

### Together with formatters and linters

A **formatter** such as Prettier or Black decides about spaces and line breaks. A **linter** such as ESLint or Ruff is fast and knows special rules for your framework. SonarQube goes deeper, keeps the history and has the gate. They complete each other if each problem is reported by one tool only:

- Formatting: the formatter, automatically at saving. Switch off style rules elsewhere.
- Framework rules: the linter.
- Bugs, security, complexity, coverage of new code: SonarQube.

You can also read the results of a linter into SonarQube to see everything in one place. The scanner knows the report formats of several linters, for example with `sonar.eslint.reportPaths` or `sonar.python.ruff.reportPaths`. Such issues are shown as external: you can see them, but you cannot change their rule in the quality profile.

```bash
npx eslint . --format json --output-file eslint-report.json || true
sonar-scanner -Dsonar.eslint.reportPaths=eslint-report.json
```

`|| true` lets the script go on although ESLint ends with an error, so that the report still reaches the server. The gate decides later.

### Exercise

A developer complains: "The editor showed nothing, and now the pull request has six issues about function names." Give two likely reasons and how you check them.

### Solution

First, the editor is not in connected mode. Then it uses Sonar way, and your company profile has an extra rule for names. The connection view of the extension shows this. Second, the rule may be switched on only on the server since yesterday, and the extension has not synchronized yet. Compare the change log of the quality profile, and update the binding. If both are right, the file may be excluded in the local settings.

### Key points

- The editor gives an answer in seconds, the pipeline in minutes.
- Connected mode brings your profile, exclusions and decisions into the editor.
- Some findings need the whole project and appear only on the server.
- Each problem should be reported by one tool only.

### Questions

Question: What does connected mode of SonarQube for IDE do?
Answer: It connects the editor to a project on the server. The editor then uses the same rules and parameters, respects exclusions and accepted issues, and shows some server findings. Without it, the editor uses the default rules, and results differ.

Question: Why have ESLint and SonarQube at the same time?
Answer: ESLint is very fast and has rules for the framework, SonarQube follows data more deeply, covers many languages, keeps history and has the quality gate. To avoid double messages, I let each rule live in only one tool. ESLint results can also be imported.

Question: The server reports a security issue that the editor does not show. Is the editor broken?
Answer: Not necessarily. Following user input through several files needs the whole project and is done during the full analysis. The editor sees mainly the open file. In connected mode some of these findings are fetched from the server and shown at the line.
