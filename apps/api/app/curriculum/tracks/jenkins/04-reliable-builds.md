---
title: Credentials, reports and reliable builds
level: intermediate
---

## Credentials without leaks
A pipeline needs passwords: for the registry, the server, the package store. In the Jenkinsfile they would be visible to everyone who can read the repository. Jenkins has a store for them, and a pipeline refers to an entry only by its **id**.

### The store

"Manage Jenkins", "Credentials" lists the entries. The common kinds:

| Kind | Example |
|---|---|
| Secret text | a token |
| Username with password | login to a registry |
| SSH username with private key | access to a server or to Git |
| Secret file | a kubeconfig file |
| Certificate | a key store |

Give each a clear id, such as `registry-login`, because pipelines use it. The id is not secret. The values are stored encrypted in JENKINS_HOME. The keys for it are in the folder `secrets` of the same directory, so whoever can read the whole directory can also read the credentials.

### Where an entry is visible

- **Global**: every job may use it.
- **Folder**: only the jobs in this folder. This is the right place for nearly everything.
- **System**: only Jenkins itself, for example to log in to agents. Jobs cannot use it.

If the password of production is global, any developer who can write a Jenkinsfile can print it. Put it into a folder that contains only the deployment jobs and that few people may change.

### Using a credential

```groovy
stage('Publish') {
    steps {
        withCredentials([usernamePassword(
                credentialsId: 'registry-login',
                usernameVariable: 'REG_USER',
                passwordVariable: 'REG_PASS')]) {
            sh '''
                echo "$REG_PASS" |
                  docker login registry.example.com -u "$REG_USER" --password-stdin
                docker push registry.example.com/shop:"$GIT_COMMIT"
            '''
        }
    }
}
```

`withCredentials` sets the variables only inside its braces. Other forms are `string(credentialsId: 'api-token', variable: 'TOKEN')`, `file(...)`, which gives you the path of a temporary file, and `sshUserPrivateKey(...)`.

The declarative short form binds an entry to a variable for a stage:

```groovy
environment {
    REGISTRY = credentials('registry-login')
}
```

For a username with password you get three variables: `REGISTRY` with both, joined by a colon, and `REGISTRY_USR` and `REGISTRY_PSW`. Use it in the stage that needs it and not at the top, because at the top every command of the whole pipeline can read it.

For SSH there is the plugin SSH Agent: `sshagent(['deploy-key']) { sh 'ssh deploy@server.example.com uptime' }`.

### The mistake with double quotes

```groovy
sh "curl -H 'Authorization: Bearer ${TOKEN}' https://api.example.com"
sh 'curl -H "Authorization: Bearer $TOKEN" https://api.example.com'
```

In the first line Groovy inserts the secret into the text of the command. The text is then visible in the list of processes on the agent, and special characters in a password can break the command or start another one. In the second line the shell reads the variable. Jenkins warns about the first form in the log. The rule is short: **commands with secrets stand in single quotes.**

### What masking does

Jenkins replaces the value in the log with `****`. It looks for the exact text and some simple encodings. A value that is cut, reversed or sent somewhere is not found. Masking protects from accidents and not from a person who can edit the pipeline.

It has another effect that confuses people: if a password is very short or a common word, such as `test`, this word disappears from the log everywhere.

### Better than a stored password

- A **secret manager** such as Vault: Jenkins fetches a short-lived password for each run, and the store holds only the login for the manager.
- A **cloud role**: the agent machine has an identity with limited rights, so nothing is stored. Remember that every job on this agent then has these rights.
- An identity token for each run (OpenID Connect), through a plugin, which the cloud exchanges for short access.

### Exercise

A Jenkinsfile contains `environment { DB = credentials('prod-db') }` at the top and `sh "mysql -u ${DB_USR} -p${DB_PSW} < migrate.sql"` in the last stage. Name three problems and write a better stage.

### Solution

```groovy
stage('Migrate') {
    environment {
        DB = credentials('prod-db')
    }
    steps {
        sh 'MYSQL_PWD="$DB_PSW" mysql -u "$DB_USR" < migrate.sql'
    }
}
```

The credential was available to every stage, including those that run foreign packages. Double quotes put the password into the command text. And `-p` on the command line shows it in the process list. Now one stage has it, the shell reads it, and the program gets it through the environment.

### Key points

- Refer to credentials by id, and store them in the folder of the jobs that need them.
- Use `withCredentials` or `credentials()` for the smallest possible part.
- Write commands with secrets in single quotes.
- Masking hides accidents only, so limit who may change pipelines with important secrets.

### Questions

Question: How do you use a password in a Jenkins pipeline?
Answer: I store it as a credential in the folder of the job and bind it with withCredentials, or with credentials() in the environment of one stage. The shell command stands in single quotes, so that the shell reads the variable and Groovy does not insert the value into the command text.

Question: What is the difference between a global and a folder credential?
Answer: A global one can be used by every job on the server. A folder credential can be used only by jobs inside this folder. Since anyone who can edit a pipeline can read its credentials, important ones belong in a folder with few editors.

Question: Can a developer find out the value of a credential that their pipeline may use?
Answer: Yes. They can write it to a file, encode it or send it away, and masking does not stop this. The protection is to decide which jobs may use it and who may change these jobs, and to use short-lived credentials.

Question: Why does the word test appear as **** everywhere in the log?
Answer: Some credential in this run has the value test, and Jenkins masks every place where the text appears. It shows that the password is very weak, so it should be replaced.

## Test reports, post blocks and notifications
A red build without a reason costs time. People open the log, search through 4,000 lines and give up. A good pipeline shows which test failed, keeps the evidence, and tells the right person. And it does so above all when something went wrong.

### The post block

`post` contains steps that run at the end of a stage or of the pipeline, depending on the result:

```groovy
pipeline {
    agent { label 'linux' }
    stages {
        stage('Test') {
            steps {
                sh './gradlew test'
            }
            post {
                always {
                    junit 'build/test-results/test/*.xml'
                }
            }
        }
    }
    post {
        failure {
            archiveArtifacts artifacts: 'build/reports/**', allowEmptyArchive: true
        }
        cleanup {
            deleteDir()
        }
    }
}
```

| Condition | Runs when |
|---|---|
| `always` | in every case |
| `success` | the result is SUCCESS |
| `failure` | the result is FAILURE |
| `unstable` | tests failed, but the build did not |
| `unsuccessful` | anything other than SUCCESS |
| `aborted` | a person or a time limit stopped it |
| `changed` | the result differs from the last run |
| `fixed` | it is good again after a bad run |
| `regression` | it is worse than the last run |
| `cleanup` | last of all, after the other conditions |

### Why reports belong in always

If you write the `junit` step as a normal line after the tests, it runs only when they pass. A failing test ends the stage first, and the report is missing exactly when somebody needs it. In `post { always { } }` it runs in every case.

`junit` reads result files in the JUnit XML format, which test tools of nearly all languages can write. Jenkins then shows the number of tests, the failed ones with their messages, and a curve over the last runs. It also marks tests that fail for the first time, and this points to the commit that is to blame.

### Failure or unstable

If the test command returns an error, the build is red. If you let the command succeed and only the report shows failures, `junit` sets the result to `UNSTABLE`, which is yellow:

```groovy
sh './gradlew test --continue || true'
junit 'build/test-results/test/*.xml'
```

Yellow has a purpose: later stages still run, for example to collect more reports. It has a danger as well: many people ignore yellow. If a deployment follows, protect it. The option `skipStagesAfterUnstable()` stops the pipeline at this point. Decide on one meaning in the team. For most, "a failed test makes the build red" is the clearest rule.

Never use `|| true` without a report step after it. Then a failure disappears completely.

### Other reports

The plugin "Warnings Next Generation" reads the output of many linters and compilers and shows new problems compared with an earlier run. For code coverage there is the plugin "Coverage". Both can set a **quality gate**, for example "no new warnings". A gate for new problems works better than an absolute number, because an old project with 3,000 warnings can begin with it today.

### Telling people

```groovy
post {
    regression {
        emailext(
            to: 'team-shop@example.com',
            recipientProviders: [culprits()],
            subject: "Broken: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
            body: "Look at ${env.BUILD_URL}"
        )
    }
    fixed {
        mail to: 'team-shop@example.com',
             subject: "Good again: ${env.JOB_NAME}",
             body: env.BUILD_URL
    }
}
```

`emailext` comes from the plugin Email Extension. `culprits()` finds the authors of the commits since the last good build. For chat systems there are plugins, or you send a request to a web address with `httpRequest` or `curl`.

Send messages for **changes** and not for states. A message for each successful build is ignored after three days, and with it the one that matters. For pull requests, the status on the pull request is enough, and the author looks there anyway.

### Cleaning up

The workspace of a finished run takes disk space. `cleanup` runs after all other conditions, so the reports have already been collected. `deleteDir()` empties the workspace. Stop test containers and delete temporary systems here too, because this block also runs after an abort.

### Exercise

A pipeline runs `npm test`, then `junit 'reports/*.xml'`, then `docker compose down`, all in the `steps` of one stage. After failed tests there is no report, and the containers remain. Rewrite the stage.

### Solution

```groovy
stage('Test') {
    steps {
        sh 'docker compose up --detach --wait'
        sh 'npm test'
    }
    post {
        always {
            junit 'reports/*.xml'
        }
        cleanup {
            sh 'docker compose down --volumes'
        }
    }
}
```

Both now run after a failure. `cleanup` comes last, so a problem with the report does not prevent the clean-up.

### Key points

- Put reports into `post { always }`, because a failed step skips the normal steps after it.
- `junit` can set the result to UNSTABLE, and later stages then still run unless you stop them.
- Notify on `regression` and `fixed`, not on every run.
- `cleanup` runs last and is the place for removing containers and files.

### Questions

Question: Test reports appear only when all tests pass. What is wrong?
Answer: The report step stands after the test step in the same block. A failing test ends the block, so the report is skipped. It belongs in the always condition of a post block.

Question: What is the difference between FAILURE and UNSTABLE?
Answer: FAILURE means that a step failed, and the rest of the pipeline is skipped. UNSTABLE means that the work was done but the quality is not good, usually because of failed tests, and later stages still run. The option skipStagesAfterUnstable changes that.

Question: How do you avoid that people ignore notifications?
Answer: I send them only when the state changes, so at the first failure and when it is good again, and only to the people whose commits are involved. Each message contains a link to the failed test. Results of pull requests go to the pull request itself.

Question: How do you introduce a quality gate in an old project with thousands of warnings?
Answer: I compare with a reference, usually the main branch, and fail only for new warnings. So the number cannot grow, the team can work on, and old problems are removed step by step.

## Timeouts, retries and errors
Networks fail, tests hang, and people press "Abort". A pipeline that was written only for the good case blocks executors or hides failures. Jenkins gives you blocks for each of these cases.

### Options for the whole pipeline

```groovy
options {
    timeout(time: 30, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '30'))
    timestamps()
    skipStagesAfterUnstable()
}
```

`timeout` is the most important one. Jenkins has no time limit by default, so a hanging test can hold an executor for days. The clock of a global timeout also runs during waits for an approval, so give the stages their own limits in this case: `options { timeout(...) }` is allowed in a stage as well.

### Trying again

```groovy
stage('Upload') {
    steps {
        retry(3) {
            sh './scripts/upload.sh'
        }
    }
}
```

`retry` repeats its content after a failure. Use it for things that really fail by chance, such as a network call. Do not wrap tests in it. A test that passes on the third try has found a problem, either in the test or in your program.

The block repeats at once. If the other side needs time, wait in between, and longer each time. In a script file this is easy and can be tested:

```bash
attempt=0
upload() {
  attempt=$((attempt + 1))
  echo "attempt $attempt"
  [ "$attempt" -ge 3 ]
}

for wait_seconds in 0 0 0 0; do
  if upload; then
    echo "done"
    break
  fi
  sleep "$wait_seconds"
done
```

Output:
```text
attempt 1
attempt 2
attempt 3
done
```

In real use the list would be `1 2 4 8`. The repeated work must be safe to do twice. This property is called **idempotent**. "Copy this file" is safe, and "add one to the version" is not.

`waitUntil` waits for a condition, for example until a new server answers. Always put it inside a `timeout`:

```groovy
timeout(time: 2, unit: 'MINUTES') {
    waitUntil {
        sh(script: 'curl --fail --silent https://test.example.com/health',
           returnStatus: true) == 0
    }
}
```

### Handling a failure

Sometimes a failure should not stop everything. `catchError` marks the stage and lets the pipeline go on:

```groovy
stage('Optional scan') {
    steps {
        catchError(buildResult: 'SUCCESS', stageResult: 'UNSTABLE') {
            sh './scripts/new-scanner.sh'
        }
    }
}
```

The stage is yellow, and the run stays green. This is honest, because one can see that something happened. `warnError('message')` is a short form that sets both to UNSTABLE.

In a `script` block you can use Groovy's `try`:

```groovy
script {
    try {
        sh './scripts/deploy.sh'
    } catch (err) {
        echo "Deployment failed: ${err.message}"
        sh './scripts/rollback.sh'
        throw err
    }
}
```

The line `throw err` is essential. Without it, the pipeline is green after a failed deployment. There is a second trap: a click on "Abort" and a timeout also arrive as an exception. If you catch it and go on, the build cannot be stopped. So throw it again, or use a `post` block, which avoids the problem.

### Telling a clear story

`error 'No version found in the file VERSION'` fails with a sentence that people understand. Check your assumptions at the beginning, such as a needed parameter or file. A failure after five seconds with a clear text is better than one after twenty minutes with a stack trace.

### When Jenkins itself restarts

Pipelines survive a restart of the controller. Jenkins saves the state and goes on afterwards. Running `sh` commands continue on their agents in the meantime. Freestyle jobs do not survive. If a pipeline must not be continued, for example because of a sensitive deployment, use the option `disableResume()`.

### Exercise

A deployment sometimes hangs because the other server does not answer. When it hangs, no other run can start, because of `disableConcurrentBuilds()`. A colleague has "solved" it with `retry(5)` around the whole deployment. What do you think of it? Write a better stage.

### Solution

`retry` reacts to a failure, but a hanging command never fails, so it changes nothing. And repeating a whole deployment five times can do harm. The stage needs a time limit, and only the harmless question to the server may be repeated:

```groovy
stage('Deploy') {
    options { timeout(time: 10, unit: 'MINUTES') }
    steps {
        retry(3) {
            sh 'curl --max-time 10 --fail https://server.example.com/health'
        }
        sh './scripts/deploy.sh'
    }
}
```

### Key points

- Set a `timeout` in every pipeline, because the default is no limit.
- `retry` is for operations that fail by chance and are safe to repeat.
- `catchError` makes a failure visible without stopping the run.
- After `catch`, throw the error again, or failures and aborts are lost.

### Questions

Question: A build has been running for three days. How do you prevent that?
Answer: With a timeout in the options of the pipeline and shorter ones for risky stages. Jenkins has no limit by default. I also look for the cause, for example a command without its own network timeout or a question that waits for input.

Question: When is retry a bad idea?
Answer: For tests, because it hides real errors, and for work that is not safe to repeat, such as changing a version or sending money. It also does not help against hanging commands, because they never fail.

Question: Your pipeline has try and catch around the deployment, and it is green although the deployment failed. Why?
Answer: The catch block handled the exception, so for Jenkins everything is fine. The block must throw the error again after the rollback, or set the result. A post block with failure is often the cleaner way.

Question: What happens to running pipelines when the controller restarts?
Answer: Their state is saved to disk, so they continue after the restart. Shell commands go on running on the agents, and Jenkins reads their result later. Freestyle builds are lost.

## Debugging a pipeline
A failing pipeline seems harder to repair than a failing program, because each try takes minutes and a commit. With the right tools you need far fewer tries.

### Read the log in the right place

Open the failed stage and not the full console log. Each step has its own output there. Look for the first error. These messages are frequent:

| Message | Usual cause |
|---|---|
| `script returned exit code 1` | a command failed, the reason is above this line |
| `script returned exit code 127` | the command does not exist on this agent |
| `script returned exit code 137` | the process was killed, often for lack of memory |
| `No such DSL method 'x'` | spelling mistake or missing plugin |
| `Scripts not permitted to use method ...` | the sandbox blocks a Groovy call |
| `java.io.NotSerializableException` | a variable that Jenkins cannot save |
| `Expected a step` | plain Groovy in `steps` without `script { }` |
| `Couldn't find any revision to build` | the branch name in the job is wrong |

### Check before you push

Jenkins can check a declarative file without running it:

```bash
curl --user "$JENKINS_USER:$JENKINS_TOKEN" \
  --form "jenkinsfile=<Jenkinsfile" \
  https://jenkins.example.com/pipeline-model-converter/validate
```

The answer is `Jenkinsfile successfully validated.` or a list of errors with line numbers. The token is a personal API token from your user page. Editors have extensions that send the file with one key. The check covers the structure, but not wrong paths or commands.

### Replay

Each finished run has the link **Replay**. It opens the Jenkinsfile of this run in an editor. Change something, press "Run", and Jenkins starts a new run with this text, without a commit. Use it to find the solution in five small steps, and then copy the result into the repository. The code of shared libraries can be changed in the same place, if they are not trusted global ones.

"Restart from Stage" repeats a declarative run from a chosen stage, with the same commit. That is useful when the deployment failed because of a network problem and the 30 minutes of tests before it were fine.

### See what the agent sees

Put this at the place of the failure:

```groovy
sh '''
    whoami
    pwd
    ls -la
    env | sort
    df -h .
'''
```

Many problems are solved by one of these lines: another user, another folder, a missing variable, a full disk. `env` prints secrets only in masked form, but remove the lines afterwards.

A classic: a tool works when you log in to the agent and is "not found" in Jenkins. Your login reads files such as `~/.bashrc`, which extend `PATH`. Jenkins starts a shell without a login, so these files are not read. Set the path in the pipeline or in the settings of the node:

```bash
env -i PATH=/usr/bin:/bin bash -c 'command -v python3 >/dev/null && echo "found"'
env -i PATH=/nowhere /bin/sh -c 'command -v python3 >/dev/null || echo "not found"'
```

Output:
```text
found
not found
```

### Is it the code, the agent or Jenkins?

1. Run the same command in the same container image on your computer. If it fails there too, it is the code.
2. Does it fail only on one agent? Compare the agent names of good and bad runs. Then it is the machine: disk, an old cache, a tool version.
3. Do other jobs fail as well? Then look at "System Log" and at recent changes: plugin updates, certificates that have expired, a new password.

"It worked yesterday" has a precise answer in Jenkins. Each run lists its commits. If there are none, the change came from outside: a base image, a package, a plugin or the agent.

### Builds that wait

A run that shows "Still waiting to schedule task" has no agent. The queue names the reason. If a step hangs, open "Pipeline Steps" of the run to see which one. For a hanging Java program, `jstack` on the agent shows where it stands.

### Exercise

After an update of the agents, `sh 'mvn package'` fails with "exit code 127" on two of three agents. The Jenkinsfile was not changed. Give your steps, and a solution that prevents this in the future.

### Solution

127 means that the shell did not find the program. The run page shows the agent, and the two bad ones are the updated machines. A test with `sh 'command -v mvn; echo "$PATH"'` on them confirms that Maven is missing or not on the path. Quick repair: install it, or take the two agents offline until then. Lasting solution: the project names its tools itself, with `agent { docker { image 'maven:3.9-eclipse-temurin-21' } }`. Then an agent needs only Docker, and an update of the machines cannot take the tool away.

### Key points

- Open the failed stage, find the first error, and translate the exit code.
- Validate the file and use Replay, so that you do not need a commit for each try.
- Print user, folder, variables and disk space where it fails.
- Ask whether the code, the agent or Jenkins is the cause, by comparing runs.

### Questions

Question: How do you test a change to a Jenkinsfile without many commits?
Answer: I validate the structure with the linter of Jenkins, then use Replay on a finished run to try changes directly. When it works, I commit it to a branch, where the multibranch job runs it once more before the merge.

Question: A command works when you log in to the agent, but Jenkins says "command not found". Why?
Answer: Jenkins starts a shell that is not a login shell, so files that extend PATH, such as .bashrc or .profile, are not read. Jenkins may also run as another user. I set PATH in the pipeline or node settings, or use a container image that contains the tool.

Question: A build failed today, and there were no code changes. Where do you look?
Answer: At what changed outside the repository: the agent that was used, base images and packages without fixed versions, plugin or Jenkins updates, expired certificates or passwords, and external systems. Comparing the logs of the last good and the first bad run usually shows it.

Question: What does "Scripts not permitted to use method" mean?
Answer: The Jenkinsfile runs in the Groovy sandbox, and the called method is not on the list of allowed ones. An administrator could approve it, but usually it is better to use a pipeline step or a shell command, because each approval weakens the sandbox for all pipelines.
