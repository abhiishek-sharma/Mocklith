---
title: Security, governance and operation
level: advanced
---

## Security: vulnerabilities, hotspots and data flow
A user types their name into a search field. Two functions later, this text is part of a SQL statement. No single line looks dangerous. The problem is the **way** between them. In this lesson you learn how SonarQube follows this way, and which security questions it leaves to you.

### Three kinds of findings

| Finding | Who decides | Example |
|---|---|---|
| Security issue by pattern | the tool is fairly sure | a password in the code, TLS checks switched off |
| Security issue by data flow | the tool is fairly sure | user input reaches a SQL query |
| Security hotspot | a person | a random number that is not made for secrets |

### Following the data

The deep check is called **taint analysis**. Tainted means that a value comes from outside and cannot be trusted.

- A **source** is where data enters: a request parameter, a header, a file name.
- A **sink** is where it can do harm: a query, a shell command, a file path, an HTML page.
- A **sanitizer** is a step that makes it harmless: a check against a list, an escape function, a query with parameters.

If there is a way from a source to a sink without a sanitizer, an issue is reported. A small model of it:

```python
CALLS = {
    "read_name": ["build_filter"],
    "build_filter": ["run_query"],
    "read_page": ["to_int"],
    "to_int": ["run_query"],
}
SOURCES, SINKS, SANITIZERS = {"read_name", "read_page"}, {"run_query"}, {"to_int"}


def dangerous_paths(step, path=()):
    path = (*path, step)
    if step in SANITIZERS:
        return
    if step in SINKS:
        yield " -> ".join(path)
    for following in CALLS.get(step, []):
        yield from dangerous_paths(following, path)


for source in sorted(SOURCES):
    print(source, list(dangerous_paths(source)))
```

Output:
```text
read_name ['read_name -> build_filter -> run_query']
read_page []
```

The page number is turned into an integer on the way, so it cannot carry an attack. The name goes on unchanged.

This analysis works across functions and files. It is available for some languages and depends on the edition: the Community Build does not have it. It also has limits. It may not know your own cleaning function and then reports a false positive. And it may not know a rare framework as a source and then says nothing.

### The repair belongs at the sink

```python
def find_user(request, db):
    name = request.args["name"]
    query = "SELECT * FROM users WHERE name = '" + name + "'"
    return db.execute(query)


def find_user_safe(request, db):
    name = request.args["name"]
    return db.execute("SELECT * FROM users WHERE name = ?", (name,))
```

In the second form, the database receives the statement and the value separately. The value can never become part of the statement. Do not try to remove dangerous characters by hand. Somebody always finds one more.

### Reviewing a hotspot

A hotspot is a question to you. It shows the code, the risk, how to judge it and how to repair it. Its status can be:

- **To review:** nobody has looked yet.
- **Acknowledged:** there is a risk that is not repaired yet.
- **Safe:** in this place there is no risk, with a reason.
- **Fixed:** the code was changed.

An example is `random.randint` in Python. Ask: what happens if an attacker can predict the number? For the color of a chart, nothing: safe. For a code to reset a password, the attacker gets into the account: use `secrets.token_urlsafe`. Another example is a cookie without the `Secure` flag, or a very open CORS setting. The condition "100 percent of the new hotspots reviewed" in the gate makes sure that somebody asks the question.

### Secrets in the code

SonarQube has rules for keys and tokens of many services. If a real one is found, first make it invalid at the service that issued it. Then remove it from the code. The Git history still holds it, so deleting the line repairs nothing. The best place for this check is the editor, before the commit.

### What is still missing

- **Permissions.** "Any logged-in user can open the invoices of others" is invisible, because no line is wrong. Use tests and reviews.
- **Known holes in libraries.** The code analysis looks at your code. For libraries you need a scan of dependencies. SonarQube offers one as a paid addition, and there are separate tools such as Trivy.
- **The running system.** Wrong server settings and open ports need other checks.

### Exercise

Judge these hotspots: (a) MD5 is used to calculate a name for a cache file from a web address, (b) MD5 is used to store passwords, (c) `http://` without encryption is used for `http://localhost:9200` in a developer script.

### Solution

(a) Safe: the hash only makes a short name, and nobody gains anything from a collision. Even so, SHA-256 costs nothing and avoids the discussion. (b) A real problem: MD5 is so fast that stolen passwords can be guessed in masses. Use an algorithm made for passwords, such as Argon2 or bcrypt. (c) Safe, since the traffic does not leave the machine, as long as this script is not used elsewhere.

### Key points

- Taint analysis follows data from a source to a sink and stops at a sanitizer.
- Repair at the sink, with parameters and not by removing characters.
- A hotspot needs a person, who writes down the reason.
- Missing permission checks and holes in libraries need other methods.

### Questions

Question: Why does a security hotspot need a person, while a vulnerability can go directly on the list of repairs?
Answer: A hotspot marks code whose risk depends on the use, for example a simple random number. Only someone who knows the purpose can decide. For a vulnerability, the analysis already has strong evidence that the code is unsafe.

Question: Explain taint analysis with an example.
Answer: It follows untrusted data from where it enters, such as a request parameter, through the functions to a dangerous place, such as a SQL query. If no step on the way makes the value safe, it reports the complete path. A conversion to an integer or a query with parameters ends the danger.

Question: A secret was committed yesterday, and SonarQube reports it today. What do you do, in order?
Answer: First I revoke the secret at the service and create a new one, because it must be seen as known to others. Then I check whether it was used by strangers. Then I remove it from the code and load it from a secret store. Finally I add a check before the commit.

Question: The security rating is A. Is the application secure?
Answer: It means that the analysis found no security issue in our own code. It does not cover missing permission checks, holes in libraries, wrong server settings or design mistakes. I would name dependency scans, reviews and penetration tests as further parts.

## False alarms, exclusions and shared rules
Every analyzer is wrong sometimes. How a team handles these cases decides whether the tool stays useful for years or is silently ignored after three months.

### Four ways to handle a wrong or unwanted finding

| Way | Works on | Use when |
|---|---|---|
| Mark as false positive | one issue | the rule misjudges this place |
| Accept | one issue | right, but not now, with a reason |
| Change the profile | the rule in all projects | the rule does not fit you in general |
| Exclude files | files or rule and files together | code that nobody maintains by hand |

Go through them in this order of questions. Is the finding right? If yes, repair it or accept it. If not, is it a single case? Then mark it. Does the same rule fail everywhere? Then it is a matter for the profile. A hundred marks for one rule are a hundred small pieces of work, and the next file brings more.

### Comments in the code

A line that ends with `# NOSONAR` in Python or `// NOSONAR` in Java is ignored by **all** rules. This is easy and dangerous. Today you silence a remark about a name. In a year somebody changes the line and builds in a security hole, and nobody is told. Prefer the mark on the server, which concerns one rule and holds a reason and a name. Several analyzers also allow a comment for a single rule, such as `@SuppressWarnings("java:S1172")` in Java. Search for `NOSONAR` from time to time. There is even a rule that reports its use.

### Exclusions

```properties
sonar.exclusions=**/generated/**,**/vendor/**,**/*.min.js
sonar.coverage.exclusions=**/migrations/**,**/main.py
sonar.cpd.exclusions=**/testdata/**
sonar.issue.ignore.multicriteria=e1
sonar.issue.ignore.multicriteria.e1.ruleKey=python:S1192
sonar.issue.ignore.multicriteria.e1.resourceKey=**/migrations/**
```

- `sonar.exclusions`: the files are not analyzed at all.
- `sonar.coverage.exclusions`: no coverage expected, rules still apply.
- `sonar.cpd.exclusions`: not searched for duplicates.
- `multicriteria`: one rule is ignored in certain files. Here the rule about repeated texts in database migrations.

In the patterns, `*` stands for any characters in one name, `**` for any number of folders and `?` for one character. A common mistake is to write `generated/` without stars, which fits nothing.

> Put exclusions into the repository, not only into the web page. Then a change is visible in the review: "This pull request excludes the payment folder. Why?"

### Rights and responsibility

- Who may mark an issue as a false positive or accept it? The right is called "Administer Issues". Give it to experienced people of the team and not to everybody and not to one single central person.
- Hotspots have their own right, "Administer Security Hotspots".
- Profiles and gates belong to a small group from several teams that meets every few months.
- Once a quarter, look at the accepted issues. A reason such as "will disappear with the new payment system" has an end.

### Measure the health of the tool

How do you see whether the tool is still trusted? Look at a few numbers: how long does a new issue stay open? What share of the issues is marked as false positive, and for which rules? How often was the gate skipped? If one rule makes 40 percent of all false positives, take it out of the profile. If the gate is skipped every week, find out why.

Do not use the number of issues to compare people or teams. The day after such a list appears, people begin to mark issues instead of repairing them.

### Exercise

A colleague adds `sonar.exclusions=**/payment/**`, because the payment code has 60 issues and blocks his change. What is your answer in the review, and what do you suggest?

### Solution

Reject it: the most sensitive code of the shop would no longer be checked at all, also not for security. Ask why old issues block his change, because the gate should judge new code only. Perhaps the new code definition is wrong, or a reformatting made old lines new. Then repair that. If the 60 issues really are new, they belong to his change. If a rule is wrong for this code, discuss this rule for the profile.

### Key points

- One case: mark it with a reason. Many cases: change the profile.
- `NOSONAR` silences all rules on a line, also future ones.
- Exclusions belong in the repository and through the review.
- Never use the number of issues to judge people.

### Questions

Question: One rule gives false alarms in almost every file. Why change the profile instead of marking each case?
Answer: Each mark costs time and must be repeated for every new file, and people learn to click findings away. A change of the profile is one visible decision of the team, and the remaining findings keep their meaning.

Question: What is the problem with NOSONAR comments?
Answer: They switch off all rules for this line, also rules that would find a different and more serious problem later. They have no person and no date. I mark the issue on the server with a reason or suppress only the one rule.

Question: Which code would you exclude from analysis, and which never?
Answer: Generated code, copied libraries and minified files, because nobody repairs them there. Never code that we maintain ourselves only because it has many issues, and above all not security-relevant parts. For migrations I would exclude only coverage or single rules.

Question: How do you find out whether the team still trusts SonarQube?
Answer: I look at how often the gate is bypassed, how old new issues become and how many are marked as false positives for which rule. I also ask developers about their most annoying rule. If a few rules cause most of the trouble, removing them brings back trust.

## Inside the server: running SonarQube for a company
Four hundred developers wait for the gate. The server is slow, and the last update was two years ago. Whoever runs SonarQube needs to know which parts it has, because each of them fails in its own way.

### The parts

```text
scanner --report--> web server --task--> compute engine --> database
                        |                      |
                     browser               search index (Elasticsearch)
```

- The **web server** shows pages, answers the API and receives reports.
- The **compute engine** works on the reports one after the other: it finds new and fixed issues, calculates measures and the gate, and writes the results.
- The **search index** is a built-in Elasticsearch. It makes searches for issues fast. It is only a copy: if it is damaged, you can stop the server, delete its folder below `data`, and it is built again from the database.
- The **database** holds everything of value: projects, issues, profiles, users, history.

The analysis itself takes place in the scanner. So a long scan is a matter for the pipeline machine, and a long time between scan and result is a matter for the compute engine.

### A real installation

```yaml
services:
  sonarqube:
    image: sonarqube:${SONAR_VERSION}
    depends_on: [db]
    environment:
      SONAR_JDBC_URL: jdbc:postgresql://db:5432/sonar
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: ${SONAR_DB_PASSWORD}
    volumes:
      - data:/opt/sonarqube/data
      - extensions:/opt/sonarqube/extensions
      - logs:/opt/sonarqube/logs
    ports: ["127.0.0.1:9000:9000"]
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: ${SONAR_DB_PASSWORD}
      POSTGRES_DB: sonar
    volumes: ["db:/var/lib/postgresql/data"]
volumes: { data: {}, extensions: {}, logs: {}, db: {} }
```

A web server in front, such as nginx, does TLS and forwards to port 9000. The data folder needs a fast local disk, because the search index is there. Network drives make it slow or damage it.

### The queue

Each report becomes a **background task**. In the Community and Developer editions, one worker handles them one at a time. So if 40 pipelines finish together, the last one waits for all others.

```python
def last_wait(reports, seconds_each, workers):
    rounds = -(-reports // workers)
    return rounds * seconds_each


for workers in (1, 4):
    print(workers, "worker(s):", last_wait(40, 20, workers), "s for the last report")
```

Output:
```text
1 worker(s): 800 s for the last report
4 worker(s): 200 s for the last report
```

The page **Background Tasks** shows waiting time and duration. If the waiting time grows: analyze less often (no scan on each push to a branch without a pull request), exclude what nobody needs, give the compute engine more memory with `sonar.ce.javaOpts`, or choose an edition with several workers.

### Users and access

Connect the login with your company directory, by SAML or LDAP or through the Git host. Give rights to groups and not to persons. **Permission templates** define the rights that a new project receives. Set new projects to private by default. Switch off the forced default account: change the password of `admin`, and create personal administrators.

### Backup and update

Only the **database** needs a backup, plus the list of installed plugins and your settings. The search index is rebuilt.

1. Read the notes for the target version, above all the needed Java version, removed functions and plugins.
2. Try the update with a copy of the database.
3. Stop the server, make the backup.
4. Start the new version. It says on the page `/setup` that the database must be changed. Start this step there.
5. Wait for the rebuild of the index, which can take long with many issues.

You cannot skip every version. There are versions with long support, called LTA, long-term active. When you jump over several, you must pass through these. There is no way back without the backup.

> After an update, analyzers are better and find more in the same code. Tell the teams before, so that nobody is surprised by new issues. New issues in old lines keep an old date where this is possible, so the gate usually stays calm.

### Watch it

`GET /api/system/status` says `UP` when the server is ready. Watch the length of the queue, the free disk space, the memory of the three Java processes, and failed background tasks. The logs are separate: `web.log`, `ce.log`, `es.log` and `sonar.log` for the start.

### Exercise

Developers report: "The scan takes 2 minutes, and then we wait 12 minutes for the gate." Which part is slow? Name three steps in a sensible order.

### Solution

The compute engine with its queue is the bottleneck, not the scanner. (1) Look at Background Tasks: do the tasks wait, or does a single one take long? (2) If they wait, reduce unnecessary analyses, for example two for the same commit through push and pull request. (3) If single ones are slow, look at the memory of the compute engine, the speed of the database and unusually large projects. More workers need a higher edition, so this comes last.

### Key points

- Web server, compute engine, search index, database: only the database is irreplaceable.
- The scan runs in the pipeline, and the result is calculated on the server.
- One worker means a queue, so avoid useless analyses.
- Back up the database before every update, and announce new rules.

### Questions

Question: Which data of SonarQube must be backed up?
Answer: The database, since it holds projects, issues, history, users, profiles and settings. The search index can be built again from it. In addition I keep the configuration and the list of plugins with versions in a repository.

Question: The scanner is finished, but the result appears ten minutes later. What happens in between?
Answer: The report waits in the queue of the compute engine and is then processed: comparing issues, calculating measures and the gate, updating the index. The page for background tasks shows whether waiting or processing takes the time.

Question: Searches in SonarQube give errors after a full disk, but the database is fine. What do you do?
Answer: The built-in search index is probably damaged or read-only. I free disk space, stop the server, delete the index folder below data and start again. It is rebuilt from the database, which can take a while.

Question: How do you prepare the update of a server that 400 people use?
Answer: I read the notes, test with a copy of the database, check plugins and the Java version and measure the duration. I announce the time and possible new issues, make a backup directly before, and keep the old version ready for a restore.

## Webhooks, the API, outside reports and your own rules
SonarQube is often one part of a larger chain. A chat message on a failed gate, a report for the management each month, results of another tool on the same page: for this there are open doors.

### The web API

Everything that the page shows can be asked for with HTTP. The page "Web API" in your own server lists all calls.

```bash
curl -s -H "Authorization: Bearer $SONAR_TOKEN" \
  "$SONAR_HOST_URL/api/qualitygates/project_status?projectKey=shop-api"

curl -s -H "Authorization: Bearer $SONAR_TOKEN" \
  "$SONAR_HOST_URL/api/measures/component?component=shop-api\
&metricKeys=coverage,ncloc,duplicated_lines_density"
```

| Call | Gives |
|---|---|
| `api/qualitygates/project_status` | the gate with each condition |
| `api/measures/component` | current measures |
| `api/measures/search_history` | the course over time |
| `api/issues/search` | issues with filters |
| `api/ce/task` | the state of one background task |

A list of issues comes in pages. The search returns at most 10,000 results in total, so narrow it by project, severity or date.

### Webhooks

With a **webhook**, the server calls your address after each processed analysis. The body contains the project, the branch, and the status of the gate. But anybody who knows your address could send such a call. So give the webhook a secret. The server then calculates a check value over the body and sends it in the header `X-Sonar-Webhook-HMAC-SHA256`. You calculate the same:

```python
import hashlib
import hmac
import json


def is_genuine(body, header, secret):
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header)


secret = "example-secret"
body = json.dumps(
    {"project": {"key": "shop-api"}, "qualityGate": {"status": "ERROR"}}
).encode()
signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()

print(is_genuine(body, signature, secret))
print(is_genuine(body.replace(b"ERROR", b"OK"), signature, secret))
```

Output:
```text
True
False
```

The second body was changed on the way, so the values differ. `compare_digest` compares in constant time, so that an attacker cannot guess the value character by character.

### Results of other tools

If a tool has no direct support, you can hand over its findings in a general format:

```json
{
  "rules": [
    {
      "id": "no-print",
      "name": "Do not use print in services",
      "engineId": "shop-lint",
      "cleanCodeAttribute": "CONVENTIONAL",
      "impacts": [{ "softwareQuality": "MAINTAINABILITY", "severity": "LOW" }]
    }
  ],
  "issues": [
    {
      "ruleId": "no-print",
      "primaryLocation": {
        "message": "Use the logger instead of print.",
        "filePath": "src/cart.py",
        "textRange": { "startLine": 14 }
      }
    }
  ]
}
```

The setting is `sonar.externalIssuesReportPaths=report.json`. For tools that write **SARIF**, a common format for analysis results, use `sonar.sarifReportPaths`. External issues count in the gate, but you cannot mark them as false positives on the server. That must be done in the tool itself.

### Your own rules

Before you write one, check the existing rules. Some are **templates**: you fill in a value, for example the name of a forbidden function, and get a new rule without programming.

For real rules there are plugins. For Java, Python, PHP and JavaScript there are interfaces with which your rule visits the syntax tree. For a Java project this means: a small Java program with a class for each rule, tests with example files, built as a JAR file, copied into `extensions/plugins`, and a restart. Plan for the care: at each big update you must check whether the plugin still works. SonarQube Cloud does not accept own plugins.

Often there is a cheaper way. A small script or a rule in your linter, imported as an external report, is ready in an hour. Only if many teams and years are involved does a plugin pay off.

### Exercise

Your company wants: "In services, nobody may call `time.sleep` with more than 5 seconds." Name two ways, and choose one for a team of eight people with Python.

### Solution

Way one is a plugin for the Python analyzer with a rule that visits calls. Way two is a rule in a linter or a script of 30 lines with Python's `ast` module that writes a report in the general format. For eight people, take the second. It needs no access to the server, and it is tested like normal code. A plugin would be worth its care if the rule applied to a hundred projects.

### Key points

- Everything on the page is also available by the API, with a token.
- Check the signature of a webhook before you trust its content.
- Results of other tools come in by a special setting, the general format or SARIF.
- Own plugins are powerful and need care at each update; try a linter rule first.

### Questions

Question: How do you send a chat message when the quality gate of the main branch fails?
Answer: I set up a webhook to a small service. It checks the signature, looks at the branch and the status of the gate, and sends the message only for a change from passed to failed. Asking the API in an interval would also work but is slower and creates load.

Question: Why must a webhook be verified?
Answer: Its address can become known, and then anybody can send a false result, for example a passed gate that starts a deployment. With a shared secret, the server signs the body, and the receiver calculates the same value and compares it. Changed or invented calls are refused.

Question: How do findings of another scanner get into SonarQube?
Answer: Many common linters are supported directly by a setting with the path of their report. Otherwise I convert the result into the general issue format or use SARIF. The issues appear as external: they count in the gate but are managed in the original tool.

Question: When would you write a custom rule as a plugin?
Answer: When a rule is important for many projects, cannot be expressed with a template or a linter, and somebody will care for the plugin over years. Each update of the server can require changes. For one team, a linter rule or a script is usually enough.

## Troubleshooting analyses and results
Most problems fall into one of four groups: the scanner does not reach the server, the analysis stops, the result is incomplete, or the result is surprising. This lesson is a map for them.

### Read the output of the scanner

Run it once with more detail:

```bash
sonar-scanner -X 2>&1 | tee scan.log
```

`-X` switches on debug messages. They can contain settings, so do not paste the whole file into a public chat. Look for these parts, in order: the version and Java, the address of the server, the base folder, the languages found, the reports read, warnings, and the line with the task.

| Message | Cause and cure |
|---|---|
| `Not authorized` or status 401, 403 | token wrong, expired or without the right to analyze this project |
| `Project not found` | wrong key, or the token may not create projects |
| `The folder 'src' does not exist` | the scanner runs in another folder; check the base folder |
| `can't be indexed twice` | a folder is in `sonar.sources` and in `sonar.tests` |
| `Your project contains .java files, please provide compiled classes` | build first, or use the Maven or Gradle scanner |
| `Java heap space` | more memory with `SONAR_SCANNER_JAVA_OPTS=-Xmx2g`, or exclude large files |
| `Shallow clone detected` | fetch the full Git history |
| `PKIX path building failed` | the scanner's Java does not know the certificate authority of your server |
| `Quality gate status: FAILED` | no malfunction; the gate did its work |

For the certificate: add your company's authority to the trust store that the scanner uses. Do not switch to `http`, because the token would be sent readable.

### The report arrived, but nothing changed

The scanner writes a small file `report-task.txt` into the folder `.scannerwork`. It holds the id of the background task. Ask for its state:

```bash
task_url=$(sed -n 's/^ceTaskUrl=//p' .scannerwork/report-task.txt)
curl -s -H "Authorization: Bearer $SONAR_TOKEN" "$task_url"
```

`PENDING` means that it waits, `IN_PROGRESS` that it is being processed, `FAILED` that the server could not do it. The reason for the last is on the page Background Tasks of the project and in `ce.log`.

### Files or languages are missing

- The file ending is unknown. Check the setting for the language, for example `sonar.python.file.suffixes`.
- The file is ignored by Git. The scanner leaves out files that `.gitignore` names. This is often a surprise for generated files that you **do** want to check.
- An exclusion in the web page works in addition to the ones in the repository.
- The parser could not read the file, for example because the language version is newer than the analyzer. The output says `Unable to parse file`.

### Surprising results

**The number of issues jumped without a change in the code.** The server was updated, somebody changed the profile, or the set of files changed. Look at the activity page of the project: updates and changes of the profile are marked there. Compare the lines of code before and after.

**An issue was fixed but is still open.** The analysis of this branch has not run since then. Or you look at the main branch, and the repair is still in the pull request.

**An accepted issue came back.** The file was moved or the line changed so much that SonarQube could not match it. It counts as a new issue then.

**The coverage fell although nobody deleted a test.** One of several test jobs failed, and its report was missing. Make the scan depend on all reports, so that it stops when one is missing.

### Make a small case

If a rule behaves strangely, copy the function into a new small file, analyze only this file in a test project and change it until the finding disappears. In ten minutes you know what the rule reacts to. If it really is a mistake of the analyzer, you now have an example that you can report, without private code.

### Exercise

Since yesterday, a pipeline fails at the scan with `PKIX path building failed`. Nobody changed the pipeline. What probably happened, and which wrong repair will somebody suggest?

### Solution

The server probably has a new certificate from another authority, or the scanner image was updated and has a new Java with its own trust store without your company's authority. Look at the certificate chain with `openssl s_client -connect sonar.example.com:443`. The right repair is to put the authority into the trust store of the image or to mount it. The wrong suggestions are to switch off the check or to use plain HTTP.

### Key points

- Sort the problem first: reach, analysis, completeness or surprise.
- `report-task.txt` leads to the background task on the server.
- Files in `.gitignore` are not analyzed.
- A jump in numbers usually comes from an update, a new profile or other files.

### Questions

Question: The scanner was successful, but the project page shows the old state. Where do you look?
Answer: At the background task. The scanner only delivers the report, and the server processes it later. I check the task by the id in report-task.txt or on the page Background Tasks. If it failed, the reason is there and in ce.log.

Question: Overnight the project has 500 new issues, but nobody changed the code. What are the possible reasons?
Answer: The server was updated and has better rules, a quality profile was changed, or an exclusion was removed so that more files are analyzed. The activity page shows such events. If the lines of code jumped too, the set of files is the reason.

Question: The scan of a Java project stops because compiled classes are missing. What is the best solution?
Answer: Compile before the scan and use the Maven or Gradle scanner, which knows classes and libraries itself. Setting sonar.java.binaries to an empty folder makes the message go away but the analysis then misses types and finds less.
