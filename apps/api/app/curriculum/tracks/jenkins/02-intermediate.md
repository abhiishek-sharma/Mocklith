---
title: Going further
level: intermediate
---

## Using credentials without leaking them
Store secrets in the Jenkins credentials store and refer to them by id. `withCredentials` makes a secret available as an environment variable for a few steps, and Jenkins replaces its value with stars in the log. The trap is Groovy quoting. In double quotes, Groovy puts the secret into the command text before the shell runs, so it can be seen in the process list and special characters can break the command. In single quotes, the shell reads the variable itself. Also limit where a credential can be used. One stored in a folder is visible only to jobs in that folder, while a global one can be used by any job.

```groovy
stage('Publish') {
    steps {
        withCredentials([string(credentialsId: 'registry-token', variable: 'TOKEN')]) {
            // Single quotes: the shell expands TOKEN, not Groovy.
            sh 'curl --fail -H "Authorization: Bearer $TOKEN" -T app.zip https://registry.example.com/app.zip'
        }
    }
}
```

### Key points

- With double quotes Groovy inserts the secret into the command text, where it can be seen in the process list and special characters can change the command.

### Questions

Question: Why should a shell step that uses a secret be written in single quotes in a Jenkinsfile?
Answer: With double quotes Groovy inserts the secret into the command text, where it can be seen in the process list and special characters can change the command. With single quotes the shell reads it from the environment instead.

## Parallel stages and passing files between agents
Stages that do not depend on each other can run in parallel, which shortens the build if you have enough executors. Each parallel stage may use a different agent, and each agent has its own workspace, so files from an earlier stage are not there. `stash` saves a small set of files and `unstash` restores them on another agent within the same run. Stashed files pass through the controller by default, so do not stash gigabytes. Put large files in an artifact repository instead. Two parallel stages in the same workspace can also overwrite each other's files, so give each its own agent or folder.

```groovy
pipeline {
    agent none
    stages {
        stage('Build') {
            agent { label 'linux' }
            steps {
                sh 'make dist'
                stash name: 'dist', includes: 'dist/**'
            }
        }
        stage('Tests') {
            parallel {
                stage('Linux') {
                    agent { label 'linux' }
                    steps { unstash 'dist'; sh './test.sh' }
                }
                stage('Windows') {
                    agent { label 'windows' }
                    steps { unstash 'dist'; bat 'test.bat' }
                }
            }
        }
    }
}
```

### Key points

- Each agent has its own workspace, so the files must be moved, for example with stash and unstash.

### Questions

Question: The Windows test stage cannot find the files built on Linux. Why, and what is the limit of the simple fix?
Answer: Each agent has its own workspace, so the files must be moved, for example with stash and unstash. Stashes go through the controller by default, so large files should be kept in an artifact repository.

## Reporting and cleaning up after each build
The `post` section runs when a pipeline or stage ends. `always` runs in every case, `success` and `failure` only for that result, and `cleanup` runs last. Publish test reports in `always`. If you publish them as a normal step after the tests, a failing test stops the pipeline first and the report is lost exactly when you need it. Add a timeout so a stuck build does not hold an executor for days, and use `disableConcurrentBuilds` when two runs must not touch the same system. Limit how many old builds you keep, because logs and artifacts can fill the controller's disk.

```groovy
pipeline {
    agent { label 'linux' }
    options {
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '30'))
        disableConcurrentBuilds()
    }
    stages {
        stage('Test') {
            steps { sh './gradlew test' }
        }
    }
    post {
        always { junit 'build/test-results/test/*.xml' }
        failure { echo 'Tell the team that the build is broken' }
        cleanup { deleteDir() }
    }
}
```

### Key points

- The report step comes after the test step, and a failing test ends the stage before it runs.

### Questions

Question: Test reports appear only when all tests pass. What is wrong, and how do you fix it?
Answer: The report step comes after the test step, and a failing test ends the stage before it runs. Move it to the always block in post, so it runs for every result.
