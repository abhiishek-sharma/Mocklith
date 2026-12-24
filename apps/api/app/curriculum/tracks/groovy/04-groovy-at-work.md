---
title: Groovy at work
level: advanced
---

## Libraries, Gradle and tests with Spock
A single script file grows in three directions: it needs libraries, it needs a build, and it needs tests.

### Libraries in a script

`@Grab` names a library, and Groovy downloads it from a Maven repository when the script starts for the first time.

```groovy
@Grab('org.apache.commons:commons-csv:1.10.0')
import org.apache.commons.csv.CSVFormat

def text = 'name,qty\npen,3\n"cup, blue",2\n'
def format = CSVFormat.DEFAULT.builder()
    .setHeader().setSkipHeaderRecord(true).build()
format.parse(new StringReader(text)).each { row ->
    println "${row.get('name')}: ${row.get('qty')}"
}
```

The three parts between the colons are the group, the name and the version. Always give an exact version. `@Grab` is good for a tool in one file. A project with several files needs a real build.

### A Gradle project

A package is a folder, as in Java. The class `shop.Price` lives in `src/main/groovy/shop/Price.groovy`, and its first line is `package shop`.

```text
shop/
  build.gradle
  settings.gradle
  src/main/groovy/shop/Price.groovy
  src/test/groovy/shop/PriceSpec.groovy
```

```groovy
plugins {
    id 'groovy'
    id 'application'
}

repositories {
    mavenCentral()
}

dependencies {
    implementation 'org.apache.groovy:groovy:4.0.24'
    implementation 'org.apache.groovy:groovy-json:4.0.24'
    testImplementation 'org.spockframework:spock-core:2.3-groovy-4.0'
}

application {
    mainClass = 'shop.Main'
}

tasks.named('test') {
    useJUnitPlatform()
}
```

You can now read this file as code. `plugins`, `repositories` and `dependencies` are methods that take a closure, and `implementation '...'` is a method call without brackets. `./gradlew test` runs the tests, and `./gradlew run` starts the program. Since version 4, the group is `org.apache.groovy`. Older versions used `org.codehaus.groovy`, and both must never be in one project. Groovy itself is split into modules, so JSON, XML and SQL are separate lines. Gradle files can also be written in Kotlin, with the ending `.gradle.kts`.

### A test with Spock

**Spock** is a test framework that uses Groovy's syntax. It is popular for testing Java code too. A test class extends `Specification`, a test method has a sentence as its name, and labels divide it into blocks.

```groovy
package shop

import spock.lang.Specification

class PriceSpec extends Specification {

    def "a price with tax for #net at #rate percent is #gross"() {
        expect:
        Price.withTax(net, rate) == gross

        where:
        net  | rate || gross
        100  | 25   || 125
        100  | 0    || 100
        19.5 | 10   || 21.45
    }

    def "a negative price is refused"() {
        when:
        Price.withTax(-1, 25)

        then:
        def error = thrown(IllegalArgumentException)
        error.message.contains('-1')
    }
}
```

| Block | Purpose |
|---|---|
| `given:` | prepare |
| `when:` | the one action under test |
| `then:` | conditions that must be true |
| `expect:` | action and condition in one, for pure functions |
| `where:` | a table of inputs, one run per row |
| `cleanup:` | runs in every case at the end |

Each line in `then:` or `expect:` that is a boolean expression is checked like an `assert`, with the same detailed message. `@Unroll` was once needed to show each row as its own test. Since Spock 2 this is the default.

### Mocks

To test a class without its real helpers, make a **mock**, an object that only records its calls. The number before the star says how often a call is expected.

```groovy
def "a reminder is sent only for overdue bills"() {
    given:
    def mailer = Mock(Mailer)
    def bills = Stub(BillStore) {
        overdue() >> [new Bill(owner: 'Mina', total: 30)]
    }

    when:
    new Reminder(bills, mailer).run()

    then:
    1 * mailer.send('Mina', { it.contains('30') })
    0 * mailer._
}
```

`Stub` only gives answers, and `>>` sets them. `Mock` also checks the calls. `_` stands for anything, so the last line says that nothing else was sent. An argument can be checked by a closure. Check only the calls that matter, or the test breaks with every small change of the code.

### Quality tools

**CodeNarc** checks Groovy code for unused variables, empty `catch` blocks and risky habits, and it runs as a Gradle plugin. Coverage works with JaCoCo, as for Java. Because dynamic code fails only when it runs, tests and `@CompileStatic` matter more than in Java.

### Exercise

Write the class `Price` that passes the specification above, and try it in a script with the same three rows.

### Solution

```groovy
class Price {
    static BigDecimal withTax(BigDecimal net, BigDecimal rate) {
        if (net < 0) throw new IllegalArgumentException("bad price $net")
        net * (100 + rate) / 100
    }
}

assert Price.withTax(100, 25) == 125
assert Price.withTax(100, 0) == 100
assert Price.withTax(19.5, 10) == 21.45
try {
    Price.withTax(-1, 25)
} catch (IllegalArgumentException e) {
    println e.message
}
println 'all rows pass'
```

Output:
```text
bad price -1
all rows pass
```

Groovy converts the whole numbers to `BigDecimal` for the parameters. In a script, plain asserts are enough for a first check.

### Key points

- `@Grab` loads a library for one script, and Gradle manages a project.
- A Gradle file is Groovy: blocks are closures, and lines are method calls.
- Spock uses `given`, `when`, `then`, `expect` and `where`.
- `Stub` gives answers, and `Mock` also checks how often it was called.

### Questions

Question: What makes Spock attractive compared with JUnit?
Answer: Test names are sentences, the blocks show the structure, data tables in where: make many cases readable, mocks are built in, and a failed condition shows the value of each part. It runs on the JUnit platform, so normal tools work with it.

Question: What is the difference between a Stub and a Mock in Spock?
Answer: A Stub only returns prepared answers. A Mock can do that too and also verifies calls, for example 1 * mailer.send(_). Use a Stub for input and a Mock when the call itself is the result that you test.

Question: When is @Grab a good choice?
Answer: For a script in a single file that needs one or two libraries, because nothing else must be set up. For several files, tests or a release, use Gradle, which handles versions, tests and packaging.

## Jenkins pipelines and why they save their state
Many people write Groovy only in a `Jenkinsfile`. It looks like normal Groovy, but it runs in a special way. If you know why, its strange errors make sense.

### Two styles

A **declarative** pipeline has a fixed structure, and most teams use it. A **scripted** pipeline is free Groovy inside `node { }`. In the declarative form, free code goes into a `script { }` block.

```groovy
@NonCPS
def versionFrom(String text) {
    def match = text =~ /version=(\S+)/
    return match ? match[0][1] : null
}

pipeline {
    agent any
    stages {
        stage('Read version') {
            steps {
                script {
                    def version = versionFrom(readFile('build.properties'))
                    echo "Building ${version}"
                }
            }
        }
    }
}
```

You know the parts now: `stage('...') { }` is a method with a text and a closure, and `sh 'make'` or `echo` are method calls. Jenkins calls them **steps**.

### The pipeline must survive a restart

The **controller** is the main Jenkins process. It runs the Groovy code. An **agent** is a computer that runs commands such as `sh`. A build can take an hour, and the controller may restart meanwhile. So Jenkins rewrites your code to run in small pieces and saves the state to disk, mainly between steps. This is called CPS, continuation passing style.

Two rules follow:

- Every local variable that is alive at a step must be **serializable**, which means that Java can write it to disk. Texts, numbers, lists and simple maps are fine. A regex matcher, an open connection or some JSON objects are not. You get a `NotSerializableException`.
- Code that must run in one piece goes into a method with `@NonCPS`. It runs as normal Groovy, and it must not call pipeline steps such as `sh` or `echo`. It should return a plain value.

That is why `versionFrom` returns a text and not the matcher. For JSON, use the step `readJSON`, or `JsonSlurperClassic`, whose results can be saved.

### The sandbox

A pipeline from a repository runs in a **sandbox**, which allows only safe methods. An unknown one fails with "Scripts not permitted to use method ...". An administrator can approve it. Think before you do so: with `File` or `Runtime`, a pipeline could read secrets from the controller. Note also that `new File('x')` looks on the **controller**, not on the agent. Use `readFile`, `writeFile` and `fileExists`.

### Quotes and secrets

```groovy
withCredentials([string(credentialsId: 'api', variable: 'TOKEN')]) {
    sh 'curl -H "Authorization: Bearer $TOKEN" https://api.example.com/deploy'
}
```

Single quotes matter here. With double quotes, **Groovy** would put the secret into the command text, where it can show up in process lists and logs. With single quotes, the shell on the agent reads the variable. The same rule protects you from injection: a branch name such as `x; rm -rf .` in a double-quoted `sh` becomes part of the command. Pass such values as environment variables, and quote them in the shell.

### Shared libraries

When ten projects copy the same pipeline code, put it into a **shared library**, a repository with a fixed form.

```text
vars/deployApp.groovy         a step that everybody can call
src/com/example/Version.groovy   normal classes
resources/                    files such as templates
```

```groovy
// vars/deployApp.groovy
def call(Map config) {
    if (!config.name) error 'deployApp needs a name'
    def target = config.target ?: 'test'
    stage("Deploy to ${target}") {
        sh "./deploy.sh ${config.name} ${target}"
    }
}
```

A file in `vars` becomes a step with the name of the file, and Jenkins runs its method `call`. The project writes:

```groovy
@Library('team-lib@v3') _

pipeline {
    agent any
    stages {
        stage('Deploy') {
            steps { deployApp name: 'shop', target: 'live' }
        }
    }
}
```

`name: 'shop'` are named arguments, collected into the map. `@v3` fixes the version, so a change in the library cannot break all projects at once. Classes in `src` cannot call steps by themselves. Pass the pipeline object: `new Version(this)`, and use `steps.sh` inside. Values from outside, such as a branch name, must not go into that `sh` text without a check.

### Keep pipelines thin

The controller is slow for heavy Groovy, and every running pipeline uses its memory. So do real work in a script or build tool that runs on an agent. Keep the pipeline for order, conditions and messages. Then you can also run the same script on your own computer. Test library code with ordinary unit tests. The framework JenkinsPipelineUnit offers fake steps for this.

### Exercise

This code fails with `NotSerializableException`. Explain why, and repair it: `def m = (text =~ /id=(\d+)/); sh 'make'; echo m[0][1]`.

### Solution

```groovy
String firstId(String text) {
    def m = text =~ /id=(\d+)/
    m ? m[0][1] : null
}

println firstId('build id=42 ok')
println firstId('nothing here')
```

Output:
```text
42
null
```

The matcher `m` is still alive when `sh` runs, so Jenkins tries to save it. In the Jenkinsfile, put `@NonCPS` above `firstId`, call it before `sh`, and keep only the text.

### Key points

- Jenkins saves the state of a pipeline between steps, so local variables must be serializable.
- `@NonCPS` methods run as normal Groovy, call no steps and return plain values.
- Use single quotes for secrets in `sh`, so the shell reads them and not Groovy.
- A shared library offers steps in `vars` and classes in `src`, with a fixed version.
- Do the real work in scripts on agents.

### Questions

Question: Why does a Jenkins pipeline fail with NotSerializableException when a regex matcher is kept in a variable?
Answer: Jenkins saves the pipeline's variables to disk between steps so it can continue after a restart, and a matcher cannot be saved. Use it inside a @NonCPS function and return a plain value such as a string.

Question: What must you not do inside a @NonCPS method?
Answer: You must not call pipeline steps such as sh, echo or readFile, or methods that use them. The method runs in one piece without saved state, so such calls behave wrongly or end the method early.

Question: Why is sh "curl -H 'Token: ${TOKEN}'" a problem?
Answer: Groovy puts the secret into the command text before the shell starts, so it can appear in logs and process lists. Use single quotes, so that the shell reads the environment variable.

Question: How do you share pipeline code between many projects?
Answer: With a shared library: a repository with steps in vars and classes in src, configured in Jenkins and loaded with @Library and a fixed version. Changes are reviewed and tested once, and each project moves to a new version when it is ready.

## Project: a release notes tool
You will build a tool that reads commit messages and writes release notes. It uses patterns, collections, a small DSL for settings, JSON and tests. Each step runs alone.

### What it should do

The input is one line per commit, as `git log --format=%s` prints it:

```text
feat(cart): add discount codes
fix(login): refuse empty password (#42)
Merge branch 'main'
fix: wrong total for two items
feat(cart)!: new price format
```

The first word is the kind of change, the word in brackets is the area, `!` marks a change that breaks existing users, and `(#42)` is a ticket. The tool groups the commits, chooses the next version number and prints Markdown or JSON.

### Step 1: parse a line

```groovy
import groovy.transform.Immutable

@Immutable
class Change {
    String kind, area, text, ticket
    boolean breaking

    static Change parse(String line) {
        def m = line =~ /^(\w+)(?:\((\w+)\))?(!)?: (.+?)(?: \(#(\d+)\))?$/
        if (!m) return null
        def (all, kind, area, bang, text, ticket) = m[0]
        new Change(kind, area, text, ticket, bang != null)
    }
}

def lines = [
    'fix(login): refuse empty password (#42)',
    "Merge branch 'main'",
    'feat(cart)!: new price format'
]
lines.collect { Change.parse(it) }.each { println it ?: 'skipped' }
```

Output:
```text
Change(fix, login, refuse empty password, 42, false)
skipped
Change(feat, cart, new price format, null, true)
```

The groups with `?:` only group and do not count. Optional parts that are missing give `null`. `.+?` is lazy, so the ticket at the end is not taken into the text. A line of another form gives `null`, and the caller decides what to do with it.

### Step 2: the next version

The rule is common: a breaking change raises the first number, a new feature the second, everything else the third.

```groovy
String nextVersion(String current, List<Map> changes) {
    def (major, minor, patch) = current.tokenize('.')*.toInteger()
    if (changes.any { it.breaking }) return "${major + 1}.0.0"
    if (changes.any { it.kind == 'feat' }) return "$major.${minor + 1}.0"
    "$major.$minor.${patch + 1}"
}

println nextVersion('1.4.2', [[kind: 'fix']])
println nextVersion('1.4.2', [[kind: 'fix'], [kind: 'feat']])
println nextVersion('1.4.2', [[kind: 'fix', breaking: true]])
```

Output:
```text
1.4.3
1.5.0
2.0.0
```

The function needs only maps with two keys, so a test is one line. It would accept `Change` objects as well, if the type of the parameter were just `List`. Dynamic Groovy looks only at the names.

### Step 3: settings as a small DSL

Teams want their own titles. A settings file `notes.groovy` can look like this: `title 'fix', 'Repairs'` and `skip 'chore'`.

```groovy
class Settings {
    Map<String, String> titles = [feat: 'New', fix: 'Fixed']
    Set<String> skipped = []
    void title(String kind, String text) { titles[kind] = text }
    void skip(String... kinds) { skipped.addAll(kinds) }

    static Settings read(String source) {
        def config = new Settings()
        def code = new GroovyShell().evaluate("{ it -> $source }") as Closure
        config.with(code)
        config
    }
}

def settings = Settings.read("title 'fix', 'Repairs'; skip 'chore', 'docs'")
println settings.titles
println settings.skipped
```

Output:
```text
[feat:New, fix:Repairs]
[chore, docs]
```

`GroovyShell` compiles text while the program runs. This is short, and it has a cost: the settings file can run **any** code. That is acceptable for a file in the team's own repository. For a file from strangers, read JSON or YAML.

### Step 4: write the notes

```groovy
def titles = [feat: 'New', fix: 'Fixed']
def changes = [
    [kind: 'feat', area: 'cart', text: 'add discount codes'],
    [kind: 'fix', area: 'login', text: 'refuse empty password', ticket: '42'],
    [kind: 'fix', text: 'wrong total for two items'],
    [kind: 'chore', text: 'update tools']
]

String notes(String version, List<Map> changes, Map titles) {
    def parts = ["# $version"]
    titles.each { kind, title ->
        def rows = changes.findAll { it.kind == kind }
        if (!rows) return
        parts << "\n## $title"
        rows.each { r ->
            def area = r.area ? "**$r.area:** " : ''
            def ticket = r.ticket ? " (#$r.ticket)" : ''
            parts << "- $area$r.text$ticket"
        }
    }
    parts.join('\n')
}
println notes('1.5.0', changes, titles)
```

Output:
```text
# 1.5.0

## New
- **cart:** add discount codes

## Fixed
- **login:** refuse empty password (#42)
- wrong total for two items
```

The loop goes over the titles and not over the changes. So the order is always the same, and kinds without a title are left out. Here `return` inside `each` is right, because it means "go on with the next title".

### Step 5: the program

```groovy
import groovy.cli.picocli.CliBuilder

def cli = new CliBuilder(usage: 'notes [options] <version>')
cli.c(longOpt: 'config', args: 1, 'settings file')
cli.j(longOpt: 'json', 'write JSON')
def options = cli.parse(args)
if (!options) System.exit(2)
if (!options.arguments()) {
    cli.usage()
    System.exit(2)
}
def changes = System.in.readLines().collect { Change.parse(it) }.findAll()
```

`CliBuilder` reads the options of the command line. `findAll()` without a closure keeps everything that counts as true, so the `null` values disappear. The tool is used in a pipe: `git log --format=%s v1.4.2..HEAD | groovy notes.groovy 1.4.2`. In a Jenkins pipeline it runs on the agent with `sh`, and the pipeline stays thin.

### Tests to write

A table in Spock fits step 1 and step 2: with and without area, with ticket, with `!`, a merge line, an empty line. Then check one full text of step 4. When a real commit surprises the parser, add it as a row first.

### Exercise

Add a check to the tool: it should list all lines that it did not understand, except merges, so that the team can correct them. Write the function.

### Solution

```groovy
List<String> unclear(List<String> lines) {
    lines.findAll { it && !(it ==~ /^\w+(\(\w+\))?!?: .+/) }
        .findAll { !it.startsWith('Merge ') }
}

println unclear(['fix: a', 'Merge branch', 'quick hack', '', 'feat(x)!: b'])
```

Output:
```text
[quick hack]
```

The program can print this list to the error channel and end with code 1 in a build, so the problem is seen on the day it is made.

### Key points

- Parse into a small immutable class, and return `null` for lines that do not fit.
- Keep the rules in functions that need no files.
- A settings DSL is short to build and runs any code, so trust its source.
- Read from standard input, and the tool fits into any pipe.

### Questions

Question: What is the risk of reading a settings file with GroovyShell?
Answer: The file is executed as a program with all rights of the user, so it can read or delete anything. Use it only for files that your own team controls. For other sources choose JSON, YAML or properties, or a compiler configuration with strict limits.

Question: Why does the notes function loop over the titles and not over the changes?
Answer: The titles give the order of the sections and define which kinds are shown. Looping over the changes would make the order depend on the commits and would show kinds that nobody wants.

Question: In this project, return is used inside each. Why is that correct here?
Answer: The return ends the closure only for the current item, which is the wish: skip a title without changes and go on. It would be wrong if the goal were to leave the whole method.
