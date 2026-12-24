---
title: Writing pipelines
level: basic
---

## Shell steps and their results
Most of your pipeline is shell commands. Jenkins only starts them and looks at how they end. So a large part of writing pipelines is knowing how output, exit codes and quotation marks behave between Groovy and the shell.

### Three ways to call sh

```groovy
steps {
    sh './scripts/test.sh'
    script {
        def version = sh(script: 'cat VERSION', returnStdout: true).trim()
        echo "Building version ${version}"

        def code = sh(script: './scripts/has-changes.sh', returnStatus: true)
        if (code != 0) {
            echo 'Nothing changed'
        }
    }
}
```

1. The plain form shows the output in the log and fails the pipeline if the exit code is not zero.
2. With `returnStdout: true` you get the output as text. It ends with a line break, so call `trim()`.
3. With `returnStatus: true` you get the exit code as a number, and the step never fails by itself.

`script { }` is a door in the declarative form. Inside it you may write normal Groovy, such as variables and `if`. Keep these blocks short. If one grows beyond ten lines, the logic belongs in a script file or, later, in a shared library.

On Windows agents use `bat` or `powershell` in place of `sh`. For steps that must run on both, `isUnix()` tells you where you are.

### Single and double quotes

This is the most important detail of the whole chapter. In Groovy, text in **single** quotes stays as it is. In **double** quotes, Groovy replaces `${...}` itself, before the shell sees the text.

```groovy
script {
    def name = 'shop'
    sh 'echo "Folder: $PWD"'
    sh "echo Project: ${name}"
}
```

In the first line, `$PWD` is a variable of the shell, and the shell fills it in. In the second, `${name}` is a Groovy variable, and only double quotes can insert it.

| You want | Quotes |
|---|---|
| an environment variable | single, the shell reads it |
| a password | always single |
| a Groovy variable in the command | double |
| both | double, with `\$` for the shell's variables |

If you paste a value from outside, such as a branch name, into double quotes, a strange name can become a command. Hand it over as an environment variable instead: `withEnv(["NAME=${name}"]) { sh './deploy.sh "$NAME"' }`.

### Pipes hide failures

Jenkins starts the shell with `-xe`. The `-e` stops at the first failing command, but in a pipe only the last command counts. You can test this in any shell:

```bash
sh -e -c 'false | cat; echo "goes on"'
bash -e -c 'set -o pipefail; false | cat; echo "goes on"' || echo "stopped"
```

Output:
```text
goes on
stopped
```

So `./test.sh | tee test.log` is green even if the tests fail. Start the block with a line that chooses bash, and turn on `pipefail`:

```groovy
sh '''#!/usr/bin/env bash
    set -euo pipefail
    ./test.sh | tee test.log
'''
```

The first line must follow the quotes directly, without a line break. With your own first line, the default options `-xe` no longer apply, so set them yourself.

### Other steps you will use daily

| Step | Does |
|---|---|
| `echo 'text'` | writes to the log |
| `dir('web') { }` | runs its content in another folder |
| `error 'text'` | fails the pipeline with a message |
| `writeFile file: 'a.txt', text: '...'` | creates a file |
| `readFile 'a.txt'` | returns the content of a file |
| `fileExists 'a.txt'` | true or false |
| `sleep 10` | waits, without using the processor |
| `deleteDir()` | empties the current folder |
| `checkout scm` | fetches the code of this pipeline |

Steps such as `readJSON` and `readYaml` come from the plugin Pipeline Utility Steps. `cleanWs()` comes from the Workspace Cleanup plugin. If a step is unknown, Jenkins says `No such DSL method`. Then either the name is wrong, or a plugin is missing.

### Exercise

Write a stage "Version" that reads the version from the file `VERSION`, fails with a clear message if the file is empty, and sets the name of the build to that version. `currentBuild.displayName` is the name of the build.

### Solution

```groovy
stage('Version') {
    steps {
        script {
            def version = readFile('VERSION').trim()
            if (!version) {
                error 'The file VERSION is empty'
            }
            currentBuild.displayName = "#${env.BUILD_NUMBER} ${version}"
        }
    }
}
```

An empty text counts as false in Groovy, so `!version` is enough. The history of the job now shows names such as `#42 2.4.0`, which makes it easy to find a release.

### Key points

- `returnStdout` gives the output, `returnStatus` gives the exit code and does not fail.
- In single quotes the shell reads variables, and in double quotes Groovy replaces them first.
- In a pipe only the last command counts, unless you set `pipefail` in bash.
- `script { }` allows Groovy in a declarative pipeline, so keep it short.

### Questions

Question: How do you get the output of a shell command into a variable?
Answer: In a script block with sh(script: 'command', returnStdout: true).trim(). The trim removes the line break at the end, which otherwise breaks file names and comparisons.

Question: What is the difference between sh 'echo $NAME' and sh "echo $NAME" in a Jenkinsfile?
Answer: With single quotes the shell reads the environment variable NAME. With double quotes Groovy replaces it before the shell starts, so the value becomes part of the command text. For secrets and foreign input single quotes are needed.

Question: The step ./test.sh | tee log.txt is green although tests fail. Why?
Answer: The exit code of a pipe is that of the last command, and tee succeeds. I use bash with set -o pipefail, so that the failure of the first command counts.

Question: What does "No such DSL method" mean?
Answer: Jenkins does not know a step with this name. Either it is spelled wrongly, or the plugin that supplies it is not installed. The Snippet Generator shows all steps that this server knows.

## Environment variables and parameters
The same pipeline should build version 2.4 and 2.5, and deploy to staging and to production. You do not want to edit the Jenkinsfile each time. Values that change come from variables and parameters.

### Variables that Jenkins sets

| Variable | Example | Meaning |
|---|---|---|
| `BUILD_NUMBER` | `42` | number of this run |
| `JOB_NAME` | `shop/main` | full name of the job |
| `BUILD_URL` | link to the run | useful in messages |
| `WORKSPACE` | path | the working folder |
| `BRANCH_NAME` | `main` | only in multibranch pipelines |
| `CHANGE_ID` | `57` | number of the pull request, only there |
| `GIT_COMMIT` | commit id | set after the checkout |

In Groovy you read them with `env.BUILD_NUMBER`, in the shell with `$BUILD_NUMBER`. The link "Pipeline Syntax" of a job has a page "Global Variables Reference" that lists all of them.

### Your own variables

```groovy
pipeline {
    agent any
    environment {
        APP = 'shop'
        IMAGE = "registry.example.com/${APP}:${env.BUILD_NUMBER}"
    }
    stages {
        stage('Test') {
            environment {
                LOG_LEVEL = 'debug'
            }
            steps {
                sh 'echo "$IMAGE with $LOG_LEVEL"'
            }
        }
    }
}
```

An `environment` block works for the whole pipeline or for a single stage. Values can be text or the result of a step, for example `VERSION = sh(script: 'cat VERSION', returnStdout: true).trim()`. All values are **text**. So `env.DEPLOY == true` is never true. Compare with `'true'`.

For a value that is calculated during the run, assign it in a `script` block: `env.VERSION = readFile('VERSION').trim()`. It is then visible in all later stages. There is one trap: a name from an `environment` block cannot be changed this way. The block wins.

### Parameters

Parameters are questions that Jenkins asks before a manual run:

```groovy
pipeline {
    agent any
    parameters {
        choice(name: 'TARGET', choices: ['staging', 'production'],
               description: 'Where to deploy')
        string(name: 'VERSION', defaultValue: '',
               description: 'Empty means the newest version')
        booleanParam(name: 'DRY_RUN', defaultValue: true,
                     description: 'Only show the changes')
    }
    stages {
        stage('Deploy') {
            steps {
                sh './scripts/deploy.sh "$TARGET" "$VERSION" "$DRY_RUN"'
            }
        }
    }
}
```

In Groovy you read `params.TARGET`. `params.DRY_RUN` is a real true or false there. In the shell all of them are environment variables, and therefore text. Use `choice` where you can, because free text invites mistakes and also attacks.

A typical surprise: you add a parameter to the Jenkinsfile, and the next run does not ask for it. Jenkins learns the parameters by **running** the file. After the first run with the new version, the button changes to "Build with Parameters". The first run gets the default values, so choose defaults that do no harm, such as a dry run.

If a pipeline is started by a push, nobody can answer questions. Then all parameters have their defaults.

### Starting another job

```groovy
build job: 'deploy-shop',
      parameters: [string(name: 'VERSION', value: env.IMAGE_TAG)],
      wait: true
```

With `wait: true`, the pipeline waits and fails if the other job fails. With `wait: false` it goes on at once.

### Where should a setting be?

- The same for all runs and not secret: the `environment` block in the Jenkinsfile.
- Different for each run, chosen by a person: a parameter.
- Different for each environment, such as an address: a file in the repository for each environment, such as `config/staging.env`.
- Secret: the credentials store, which has its own lesson. Never a parameter with a default value, because parameters are shown on the page of the run.

### Exercise

Add a parameter `SKIP_TESTS` to a pipeline, false by default. The stage "Test" is to be left out if it is true, but never when the branch is `main`. Use a condition inside a `script` block.

### Solution

```groovy
stage('Test') {
    steps {
        script {
            def mayskip = params.SKIP_TESTS && env.BRANCH_NAME != 'main'
            if (mayskip) {
                echo 'Tests skipped on request'
            } else {
                sh './scripts/test.sh'
            }
        }
    }
}
```

`params.SKIP_TESTS` is a real boolean, so it can be used directly. The next chapter shows the `when` block, which expresses such a condition without a script and marks the stage as skipped in the web page.

### Key points

- Read variables with `env.NAME` in Groovy and `$NAME` in the shell, and remember that they are text.
- Names from an `environment` block cannot be overwritten later by assigning to `env`.
- New parameters appear only after the changed Jenkinsfile has run once.
- Secrets never go into parameters or environment blocks as plain text.

### Questions

Question: You added a parameter to the Jenkinsfile, but Jenkins does not ask for it. Why?
Answer: Jenkins reads the parameters when it runs the file. The first run after the change registers them, and it uses the default values. From the second run on, the form appears.

Question: How do you pass a value from one stage to a later one?
Answer: In a script block I assign it to env.NAME, which is visible in all later steps, also in shells. For values used only in Groovy, a variable defined above the pipeline block works too. Files need stash or artifacts if the stages use different agents.

Question: if (env.DEPLOY) runs even though DEPLOY is set to false. What is wrong?
Answer: Environment variables are text, and the text "false" is not empty, so it counts as true. The comparison must be env.DEPLOY == 'true'. A boolean parameter read through params is a real boolean.

Question: Why is a password parameter not a good way to supply credentials?
Answer: People have to know and type the password, it can end up in scripts that call the job, and there is no central place to replace it. The credentials store keeps it encrypted, limits who can use it and hides it in the log.

## Triggers and multibranch pipelines
Until now you pressed "Build Now". A CI server must start by itself, for each change and for each branch. This lesson shows how Jenkins learns about changes, and the kind of job that most teams use.

### Four ways to start

| Trigger | How | Good for |
|---|---|---|
| Webhook | the Git server calls Jenkins at each push | normal work |
| Polling | Jenkins asks the Git server regularly | when Jenkins cannot be reached from outside |
| Schedule | at fixed times | nightly tests, clean-up |
| Another job | at the end of an upstream job | chains between teams |

A **webhook** is an HTTP request that the Git server sends to Jenkins after an event. It starts the build within seconds and causes no load. You enter the address of Jenkins in the settings of the repository, and the plugin of your Git platform receives the message.

**Polling** asks again and again. With hundreds of jobs this puts load on both sides, and each change waits for the next question. Use it only if the network allows nothing else.

```groovy
pipeline {
    agent any
    triggers {
        cron('H 2 * * 1-5')
        pollSCM('H/15 * * * *')
    }
    stages {
        stage('Nightly') {
            when { triggeredBy 'TimerTrigger' }
            steps { sh './scripts/slow-tests.sh' }
        }
    }
}
```

The five fields are minute, hour, day of the month, month and day of the week. The letter **H** is special to Jenkins. It stands for a number that is calculated from the name of the job, so it is different for each job but always the same for one. `H 2 * * 1-5` means "once between 2:00 and 2:59 on working days". If 200 jobs said `0 2 * * *`, all would start in the same minute. `H/15` means every 15 minutes, with a shifted start.

As with parameters, triggers take effect only after the Jenkinsfile has run once.

### Multibranch pipelines

With a simple pipeline job you need one job for each branch. Nobody maintains that. A **multibranch pipeline** job is connected to a whole repository:

1. "New Item", type "Multibranch Pipeline".
2. Under "Branch Sources", choose your Git platform, the repository and a credential that can read it.
3. Jenkins scans the repository. For each branch and each pull request with a `Jenkinsfile`, it creates a job.
4. A push to a branch starts that branch's job. When a branch is deleted, its job goes away too, according to the setting for orphaned items.

Each branch uses **its own** version of the Jenkinsfile. So you can change the pipeline on a branch and test it there before it reaches `main`. The result appears as a status on the pull request.

An **organization folder** goes one step further. It scans all repositories of an organization and creates a multibranch job for each that contains a Jenkinsfile. A new repository is then connected without any work.

### Branches, pull requests and forks

For a pull request, Jenkins can build the branch as it is, or the result of merging it with the target. Choose the merge, because that is what will be on `main`. In the pipeline, `env.CHANGE_ID` is set for a pull request, and `env.CHANGE_TARGET` holds the target branch.

> Be careful with pull requests from forks. The Jenkinsfile in the fork was written by a stranger. In the branch source there is a setting "Trust". With "From users with Admin or Write permission", Jenkins uses the Jenkinsfile of the target branch for all others. But the build scripts and tests of the stranger still run on your agent, so such agents must have no access to secrets.

### Different work on different branches

```groovy
stage('Deploy') {
    when {
        branch 'main'
    }
    steps {
        sh './scripts/deploy.sh staging'
    }
}
```

`branch` works only in multibranch jobs, because only there does Jenkins know `BRANCH_NAME`. In a simple pipeline job the condition is never true, and people search for hours.

### Too many builds

Ten pushes in ten minutes start ten builds. For pull requests, only the last one counts:

```groovy
options {
    disableConcurrentBuilds(abortPrevious: true)
}
```

This stops the older run of the same branch when a new one starts. On `main`, where each run may deploy, use it without `abortPrevious`, so that they run one after another.

### Exercise

A company has 40 repositories, each with three clicked jobs: one for `main`, one for pull requests and one at night. All nightly jobs start at midnight, and the server is slow until two. Describe the new structure and write the schedule.

### Solution

One organization folder that scans the organization, and one Jenkinsfile in each repository. Each file builds pull requests and `main`, and the nightly part has a `when` condition with `triggeredBy 'TimerTrigger'`. The schedule is `cron('H H(0-5) * * *')`, so that Jenkins spreads the starts over six hours. From 120 jobs with settings that nobody knows, you get 40 files that can be reviewed.

To give the schedule to `main` only, write `cron(env.BRANCH_NAME == 'main' ? 'H H(0-5) * * *' : '')`. Without this, each branch would have its own nightly run.

### Key points

- Webhooks start a build at once, and polling is only a replacement.
- `H` spreads scheduled jobs, while a fixed minute starts all of them together.
- A multibranch pipeline creates a job for each branch and pull request that has a Jenkinsfile.
- `when { branch 'main' }` works only in multibranch jobs.

### Questions

Question: What is a multibranch pipeline, and why use it?
Answer: A job that scans a repository and creates a pipeline for each branch and pull request with a Jenkinsfile. New branches are built without any setup, deleted ones are removed, and each branch uses its own version of the Jenkinsfile, so pipeline changes can be tested before the merge.

Question: Why are webhooks better than polling?
Answer: A webhook tells Jenkins about a push at once and causes no work when nothing happens. Polling asks regularly, which loads both servers and delays each build. Polling remains useful when the Git server cannot reach Jenkins.

Question: What does H mean in a Jenkins schedule?
Answer: A value calculated from the job name. It gives each job a fixed but different minute or hour, so that many jobs with the same schedule do not start at the same moment.

Question: A stage with when { branch 'main' } never runs in a normal pipeline job. Why?
Answer: The condition compares BRANCH_NAME, which Jenkins sets only in multibranch jobs. In a simple pipeline job it is empty. Either I change to a multibranch job or test GIT_BRANCH with an expression.
