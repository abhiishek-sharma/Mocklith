---
title: Groovy, pipeline internals and shared libraries
level: advanced
---

## Groovy for pipeline authors and scripted pipelines
A declarative pipeline hides the language behind it. As soon as you write a `script` block, a shared library or read an older Jenkinsfile, you need some Groovy. You need only a small part of it.

### The language in ten minutes

```groovy
def name = 'shop'
def count = 3
def services = ['cart', 'search', 'mail']
def ports = [cart: 8001, search: 8002]

services << 'login'
println "${name} has ${services.size()} services"
println ports['cart'] + ports.search

if (!ports.mail) {
    println 'mail has no port'
}
for (service in services) {
    println service.toUpperCase()
}
```

- `def` declares a variable without naming a type. Semicolons are optional.
- `[...]` is a list, and `[key: value]` is a map. An empty map is `[:]`.
- Double quotes insert variables, and single quotes do not.
- `null`, `0`, an empty text and an empty list count as false.
- Brackets around the arguments of a call may be left out. So `echo 'hi'` is the call `echo('hi')`.
- `value ?: 'default'` gives the default if the value is empty. `user?.name` gives null instead of an error if `user` is null.

### Closures

A **closure** is a piece of code in braces that can be stored and passed on. Now you can read a pipeline with new eyes: `stage('Test') { ... }` is a call of a method `stage` with a text and a closure. The pipeline language is Groovy with well-chosen methods.

```groovy
def twice = { action ->
    action()
    action()
}
twice { echo 'hello' }
```

### Scripted pipelines

The older form looks like this:

```groovy
node('linux') {
    try {
        stage('Checkout') {
            checkout scm
        }
        stage('Test') {
            timeout(time: 10, unit: 'MINUTES') {
                sh './scripts/test.sh'
            }
        }
        if (env.BRANCH_NAME == 'main') {
            stage('Deploy') {
                sh './scripts/deploy.sh'
            }
        }
    } finally {
        junit testResults: 'reports/*.xml', allowEmptyResults: true
        deleteDir()
    }
}
```

| Declarative | Scripted |
|---|---|
| `agent { label 'linux' }` | `node('linux') { }` |
| automatic checkout | `checkout scm` written by you |
| `when { }` | `if` |
| `post { always { } }` | `try` and `finally` |
| `options { timeout }` | `timeout { }` around the code |
| `environment { }` | `withEnv([...]) { }` |

`node` does two things: it reserves an executor and creates a workspace. Code outside of `node` runs without a workspace, so `sh` is not possible there.

### Which one to choose

Choose declarative for the pipelines of projects. It is checked before the run, new team members can read it, and functions such as "Restart from Stage" and the matrix work only there. Choose scripted when the **structure** of the pipeline depends on data, for example a number of stages that is known only during the run. In most cases a short `script` block or a shared library is enough, so pure scripted pipelines have become rare. You will meet them mainly in older companies.

### The sandbox

A Jenkinsfile comes from a repository, so many people can change it. Jenkins therefore runs it in a **sandbox**: only methods on an allowed list work. For a forbidden method the run stops with `Scripts not permitted to use method`, and an administrator finds it under "In-process Script Approval". Do not approve things without thinking. A call such as `Jenkins.instance` gives access to the whole server, including the credentials, and the approval is valid for all pipelines.

### Common mistakes

- Writing `=` where `==` is meant. One sign assigns, two compare.
- Forgetting `def`. The variable then belongs to the whole script and can be shared between parallel branches.
- `$` in double quotes that was meant for the shell.
- Long calculations in Groovy. The next lesson explains why this hurts the server.

### Exercise

Write Groovy code for a `script` block that has a map from service to port and starts `./check.sh` for each with the port as an argument. A service without a port gets 8080. The services are cart (8001), search (8002) and mail (none).

### Solution

```groovy
script {
    def ports = [cart: 8001, search: 8002, mail: null]
    for (name in ['cart', 'search', 'mail']) {
        def port = ports[name] ?: 8080
        withEnv(["SERVICE=${name}", "PORT=${port}"]) {
            sh './check.sh "$SERVICE" "$PORT"'
        }
    }
}
```

`?:` supplies the default, because null counts as false. The values reach the shell through the environment, so the command can stay in single quotes. The loop goes over the names and not over the entries of the map. Entry objects can cause an error in pipelines, for a reason that the next lesson gives.

### Key points

- Lists, maps, closures and the two kinds of quotes are the Groovy that you need.
- Pipeline blocks are method calls with a closure.
- Scripted pipelines use `node`, `if` and `try`, and declarative ones have ready blocks for the same.
- The sandbox limits what a Jenkinsfile may call, and approvals apply to the whole server.

### Questions

Question: Compare declarative and scripted pipelines.
Answer: Declarative has a fixed structure, is validated before it runs and offers when, post, options and matrix. Scripted is Groovy code in node blocks, with full control over loops and structure but without that safety. I use declarative with small script blocks and move larger logic into a shared library.

Question: What is a closure, and where do you see it in a Jenkinsfile?
Answer: A block of code that can be passed to a method and run later. Every stage, node or withCredentials block is a closure given to a method. Parallel branches in a map are closures too, and this is why loop variables must be copied before use.

Question: What does the Groovy sandbox protect?
Answer: It stops a Jenkinsfile from calling dangerous methods, for example those that read credentials or change the server. Only allowed methods run, and an administrator must approve others. Trusted shared libraries run outside of it.

## How pipelines run inside and survive restarts
A Jenkinsfile looks like an ordinary program, but Jenkins runs it in a very special way. If you know how, three strange things become clear: why loops are slow, why some variables cause errors, and why the controller gets hot although all builds run on agents.

### Groovy runs on the controller

Only certain steps work on the agent: `sh`, `bat`, `writeFile`, `checkout` and similar ones. All other Groovy code, every loop, every `if`, every text operation, runs on the **controller**, also inside an `agent` block. So this code reads a log of 500 megabytes into the memory of the controller:

```groovy
script {
    def text = readFile('huge.log')
    def errors = text.split('\n').findAll { it.contains('ERROR') }
    echo "Errors: ${errors.size()}"
}
```

The same work on the agent needs one line, and the controller sees only a number:

```groovy
script {
    def errors = sh(script: 'grep -c ERROR huge.log || true', returnStdout: true)
    echo "Errors: ${errors.trim()}"
}
```

The rule: the Jenkinsfile gives orders, and the agent does the work.

### Pausing at any step

A pipeline can wait a day for an approval, and in the meantime the controller may restart. A normal Java program would lose everything. Jenkins therefore changes the Groovy code into a special style, **CPS** (continuation-passing style). In this form the program consists of many small pieces, and after each one Jenkins knows exactly "what comes next". Jenkins writes this state, with all variables, to disk. After a restart it loads the state and goes on.

You pay with speed. Each operation takes much longer than in normal Groovy, and the saving costs disk work.

### Variables that cannot be saved

To write a variable to disk, Java must be able to turn it into bytes. This is called **serialization**. Texts, numbers, lists and simple maps work. Others do not, such as the result object of a regular expression or an open file. If such a variable exists when Jenkins saves the state, the run stops with `java.io.NotSerializableException`. The error appears at the next step, for example at an innocent `echo`, and this makes it confusing.

```groovy
@NonCPS
String findVersion(String text) {
    def match = text =~ /version=(\S+)/
    return match ? match[0][1] : null
}

node('linux') {
    def text = sh(script: 'cat build.properties', returnStdout: true)
    echo "Version: ${findVersion(text)}"
}
```

`@NonCPS` says: run this method as normal Groovy, in one piece. Inside, any object may exist, because Jenkins does not save in the middle. Two rules follow:

- Return only something that can be saved, here a text.
- Never call a pipeline step such as `sh` or `echo` inside. It would not work properly, because the method cannot pause.

### Methods with closures

In normal Groovy code, methods such as `each` and `collect` work in pipelines. Some others, such as `sort` with a closure of your own, had errors in CPS code for a long time or still have limits. If a list function behaves strangely, use a simple `for` loop or a `@NonCPS` method.

### Durability

How often Jenkins saves can be set:

```groovy
options {
    durabilityHint('PERFORMANCE_OPTIMIZED')
}
```

With this setting Jenkins writes much less, which helps on a slow disk with many pipelines. The price: after a **crash** of the controller, the running pipelines may be lost. After a clean restart they usually continue. For normal test pipelines this is a good exchange, because they can simply run again. For deployments, keep the careful default.

### A size limit

The code of a pipeline becomes a Java method, and such a method may have at most 64 kilobytes. A very long declarative file with hundreds of stages can break with `Method code too large`. The answer is shorter: move the content of steps into scripts and repeated stages into a shared library.

### What this means for writing pipelines

1. Heavy work and long loops go into a script on the agent.
2. Keep only small values in variables, not whole files.
3. Use `@NonCPS` for a small calculation on text.
4. Do not put data structures from foreign Java classes into variables that live across steps.

### Exercise

A pipeline reads JSON with Groovy's own `JsonSlurper`, keeps the result in a variable, and then calls `sh`. It fails with `NotSerializableException: groovy.json.internal.LazyMap`. Explain, and give two solutions.

### Solution

The result of `JsonSlurper` is a map of a special class that cannot be saved. At the next step Jenkins saves the state and fails. Solution one: use the step `readJSON` from Pipeline Utility Steps, or take the value out of the object at once and set the variable to `null` before the next step. Solution two, usually the best: let the agent do it, `sh(script: 'jq -r .version package.json', returnStdout: true).trim()`. The controller then sees only a short text.

### Key points

- Groovy code of a pipeline runs on the controller, even inside an agent block.
- Pipelines can continue after a restart because their state is saved at the steps.
- Variables must be serializable, or `NotSerializableException` appears at a later step.
- `@NonCPS` methods run in one piece and must not call pipeline steps.

### Questions

Question: Why can a pipeline continue after Jenkins was restarted?
Answer: Jenkins runs the Groovy code in continuation-passing style and saves its state, including the variables, to disk while it runs. After the restart it loads the state and goes on at the next step. Commands that already run on an agent continue there.

Question: What does @NonCPS do, and what is forbidden inside?
Answer: It makes a method run as ordinary Groovy, without pausing and saving. So objects that cannot be serialized may be used inside. Pipeline steps such as sh must not be called there, and the return value must be serializable.

Question: All builds run on agents, but the controller is slow. How can a Jenkinsfile be the cause?
Answer: Groovy code runs on the controller. Reading large files, long loops, and parsing in Groovy load its processor and memory. I look for readFile, readJSON on large files and big loops, and move this work into shell commands or small programs on the agent.

Question: When would you set the durability to performance optimized?
Answer: For test pipelines on a busy server with a slow disk. Jenkins then writes less state, and I accept that these runs may be lost in a crash. Deployment pipelines keep the default, because I want to know their exact state.

## Shared libraries
Fifty Jenkinsfiles contain the same forty lines for building an image. A change to them means fifty pull requests. A **shared library** is a Git repository with pipeline code that all Jenkinsfiles can use.

### The structure

```text
team-pipelines/
  vars/
    buildImage.groovy
    buildImage.txt
    servicePipeline.groovy
  src/
    com/example/ci/Version.groovy
  resources/
    com/example/ci/message.html
```

- `vars` holds global steps. The file `buildImage.groovy` becomes the step `buildImage`.
- `src` holds normal Groovy classes, for logic that you want to test.
- `resources` holds other files, which you read with `libraryResource`.
- The `.txt` file is shown as help in the web page.

### A step of your own

```groovy
// vars/buildImage.groovy
def call(Map args = [:]) {
    def name = args.name
    if (!name) {
        error 'buildImage needs a name'
    }
    def registry = args.registry ?: 'registry.example.com'
    def tag = args.tag ?: env.GIT_COMMIT
    withEnv(["IMAGE=${registry}/${name}:${tag}"]) {
        sh '''
            docker build --tag "$IMAGE" .
            docker push "$IMAGE"
        '''
    }
    return "${registry}/${name}:${tag}"
}
```

The method must be called `call`. A map as the parameter gives named arguments, with checks and defaults. In the Jenkinsfile:

```groovy
@Library('team-pipelines@v2.4.0') _

pipeline {
    agent { label 'docker' }
    stages {
        stage('Image') {
            steps {
                buildImage(name: 'shop')
            }
        }
    }
}
```

The library is set up under "Manage Jenkins", "System", "Global Trusted Pipeline Libraries", with a name, a repository and a default version. The part after `@` is a tag, a branch or a commit. The underscore is needed, because an annotation must stand in front of something.

### A whole pipeline as a step

A library can also contain a complete declarative pipeline:

```groovy
// vars/servicePipeline.groovy
def call(Map config) {
    pipeline {
        agent { label 'docker' }
        options { timeout(time: 30, unit: 'MINUTES') }
        stages {
            stage('Test') {
                steps { sh config.testCommand ?: './scripts/test.sh' }
            }
            stage('Image') {
                when { branch 'main' }
                steps { script { buildImage(name: config.name) } }
            }
        }
    }
}
```

The Jenkinsfile of a service then has two lines: the `@Library` line and `servicePipeline(name: 'shop')`. This is attractive for fifty similar services. It becomes a burden when each needs an exception and the step gets thirty options. A good middle way: a standard pipeline for the 80 percent, and small steps such as `buildImage` for all others.

### Versions

If all load the branch `main`, one mistake stops fifty teams at once. So:

1. Release the library with tags, and name the version in the Jenkinsfile.
2. Test a change first with one project, with `@Library('team-pipelines@my-branch') _`.
3. Write down incompatible changes, and raise the first number of the version.

### Trust

Where the library is set up decides what it may do. A **global trusted** library runs **outside the sandbox**. It can call any Java method on the controller, read all credentials and change Jenkins. So the right to push to it is worth as much as an administrator account. Protect its main branch, demand reviews, and give few people write access.

A library that is set up in a **folder** runs in the sandbox, with the same limits as a Jenkinsfile. This is right for the libraries of single teams.

### Testing

Pipeline code is code. Three levels are useful:

- Classes in `src` without pipeline steps, for example for version numbers, can be tested with ordinary unit tests.
- The open source framework JenkinsPipelineUnit runs steps from `vars` in a unit test and replaces `sh` and others with fakes. You check which commands were called.
- A small sample project uses the library's branch in a real Jenkins before each release.

Keep the logic for calculations in small functions. This one decides whether a new version is allowed, and it needs no Jenkins:

```groovy
static boolean isNewer(String current, String candidate) {
    def a = current.tokenize('.')*.toInteger()
    def b = candidate.tokenize('.')*.toInteger()
    for (i in 0..<3) {
        if (a[i] != b[i]) {
            return b[i] > a[i]
        }
    }
    return false
}
println isNewer('2.9.0', '2.10.0')
println isNewer('2.10.0', '2.10.0')
```

Output:
```text
true
false
```

`*.toInteger()` calls the method for each element. A comparison as text would have been wrong, because the text `10` comes before `9`.

### Exercise

Write a library step `withTestDatabase` that starts a database with Compose, runs the code given to it, and always stops the database afterwards. It should be used as `withTestDatabase { sh './scripts/test.sh' }`.

### Solution

```groovy
// vars/withTestDatabase.groovy
def call(Closure body) {
    sh 'docker compose up --detach --wait db'
    try {
        body()
    } finally {
        sh 'docker compose down --volumes'
    }
}
```

The last argument is a closure, so it can be written in braces after the name. `finally` runs after a failure too, and the failure is still passed on, because there is no `catch`.

### Key points

- A file in `vars` with a `call` method becomes a step for all pipelines.
- Load a library with a fixed version, and test changes from a branch first.
- Global trusted libraries run without the sandbox, so write access to them is close to administrator access.
- Put calculations into functions that can be tested without Jenkins.

### Questions

Question: What is a shared library in Jenkins, and how is it structured?
Answer: A Git repository with common pipeline code. The folder vars contains steps, src contains Groovy classes, and resources contains other files. Jenkinsfiles load it with @Library, best with a fixed version.

Question: Why must write access to a global trusted library be limited?
Answer: Its code runs outside the Groovy sandbox on the controller, so it can read credentials and change the configuration. Whoever can push to it can in effect act as an administrator. I require reviews and protect the branch.

Question: How do you change a shared library that fifty teams use?
Answer: I test the change from a branch in a sample project, release it as a new version tag, and let teams move by changing their version. Incompatible changes get a new major version and notes. Urgent security fixes are announced and rolled out in groups.

Question: Should all teams use one standard pipeline from the library?
Answer: For similar services it is a good default, because fixes reach everyone and the Jenkinsfile stays short. But there must be a way out, with small steps that teams can combine themselves. Otherwise the standard collects so many options that nobody understands it.
