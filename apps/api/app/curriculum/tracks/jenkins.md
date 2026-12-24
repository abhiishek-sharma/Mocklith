---
title: Jenkins
group: devops
summary: Run and maintain pipelines on Jenkins, and keep the server behind them safe and stable.
aliases: Jenkins Pipeline, Jenkinsfile, CloudBees
---

# Basic

## The controller and its agents
Jenkins is an automation server that you host yourself. The controller stores the settings, shows the web pages and decides what runs where. Agents are the machines or containers that do the work, and a label such as `linux` lets a job ask for a suitable one. An executor is one slot on an agent, so an agent with four executors can run four builds at once. Do not run builds on the controller. A build there can read Jenkins's own files, including stored credentials, and a heavy build slows down everyone. Files stay in the agent's workspace between builds, so an old file can make a broken build pass.

```groovy
pipeline {
    agent { label 'linux' }
    stages {
        stage('Build') {
            steps {
                sh 'make build'
            }
        }
    }
}
```

Question: Why should builds run on agents and not on the Jenkins controller?
Answer: A build runs code that others wrote, and on the controller it could read Jenkins's settings and credentials. Heavy builds would also take CPU and memory from the server that everyone depends on.

## Keeping the pipeline in a Jenkinsfile
You can set up a job by clicking in the web page, but then nobody can review the change or see its history. A Jenkinsfile puts the pipeline in the repository next to the code, so it is reviewed, versioned and different on each branch when needed. The declarative form has a fixed structure: `agent`, `stages`, `steps` and `post`. It is easier to read and is checked before it runs. The scripted form is close to plain Groovy, more flexible and easier to get wrong. Start with declarative, and keep the real work in scripts that a developer can also run without Jenkins.

```groovy
pipeline {
    agent any
    options {
        timeout(time: 30, unit: 'MINUTES')
    }
    stages {
        stage('Test') {
            steps {
                sh './scripts/test.sh'
            }
        }
        stage('Package') {
            steps {
                sh './scripts/package.sh'
            }
        }
    }
}
```

Question: What do you gain by moving a job from the web interface into a Jenkinsfile?
Answer: The pipeline lives with the code, so changes are reviewed, have a history and can differ by branch. If the server is lost, the pipeline definition is still in the repository.

## Triggers and multibranch pipelines
A build can start in several ways. A webhook from the Git server tells Jenkins about a push at once. With polling, Jenkins asks the Git server again and again, which is slower and puts load on both sides, so use it only when webhooks cannot reach Jenkins. A schedule suits nightly work. Write `H` in place of a fixed minute, so Jenkins spreads jobs out rather than starting them all at midnight. A multibranch pipeline scans a repository and makes a job for each branch or pull request that has a Jenkinsfile. Triggers written in a Jenkinsfile take effect only after the job has run once.

```groovy
pipeline {
    agent { label 'linux' }
    triggers {
        cron('H 2 * * 1-5')
    }
    stages {
        stage('Nightly tests') {
            steps {
                sh './scripts/slow-tests.sh'
            }
        }
    }
}
```

Question: Why are webhooks better than polling, and why write H in a schedule?
Answer: A webhook starts the build as soon as a push happens and avoids constant checks of the Git server. H picks a different but steady time for each job, so many scheduled jobs do not all start at the same moment.

# Intermediate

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

Question: Test reports appear only when all tests pass. What is wrong, and how do you fix it?
Answer: The report step comes after the test step, and a failing test ends the stage before it runs. Move it to the always block in post, so it runs for every result.

# Advanced

## Shared libraries for many pipelines
When many repositories copy the same Jenkinsfile, one change means editing all of them. A shared library is a Git repository with common pipeline code. A file such as `vars/deployApp.groovy` with a `call` method becomes a step named `deployApp` that any pipeline can use. Load the library with a fixed version, so a new release does not change every build at once. Security depends on where it is set up. A global trusted library runs outside the Groovy sandbox with full rights on the controller, so anyone who can push to it has, in effect, admin rights. Review it like production code, and keep it small enough that a team can still see what its pipeline does.

```groovy
// vars/deployApp.groovy in the shared library
def call(Map config) {
    if (!config.environment) {
        error 'deployApp needs an environment'
    }
    sh "./deploy.sh ${config.environment}"
}

// Jenkinsfile in an application repository
// @Library('team-pipelines@2.4.0') _
// deployApp(environment: 'staging')
```

Question: Why must write access to a global trusted shared library be limited to a few people?
Answer: Its code runs outside the Groovy sandbox with full rights on the controller. Anyone who can push to it could read credentials or change Jenkins, so write access is close to admin access.

## Why pipelines survive a restart
Jenkins saves the state of a running pipeline to disk, so a build can continue after the controller restarts. To do this, the Groovy code runs in a special style that can pause at each step, and it runs on the controller, even inside an `agent` block. Only steps such as `sh` do their work on the agent. Two problems follow. A variable that cannot be saved to disk, such as a regular expression matcher, can fail with `NotSerializableException`. Large loops or file parsing in Groovy also load the controller. Mark small helper methods with `@NonCPS` when they need such objects, but do not call pipeline steps inside them. Better still, move heavy work into a script.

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

Question: A pipeline parses a huge log file with Groovy code inside an agent block, and the whole Jenkins server becomes slow. Why?
Answer: Pipeline Groovy runs on the controller, even when the stage has an agent. Only steps such as sh run on the agent, so do the parsing in a shell command or a small program there.

## Keeping the controller safe and replaceable
The controller holds credentials and can reach your systems, so treat it as a critical server. Set its own executors to zero, turn on access control, and do not let pull requests from strangers change the pipeline that runs with your secrets. Plugins bring most of the features and also many of the security fixes you must install, so keep few and update them often, on a test copy first. Store the settings as files with the Configuration as Code plugin, and pin the plugin list, so you can build a new controller from scratch. Back up `JENKINS_HOME`, including the keys in its `secrets` folder. Without them the saved credentials cannot be decrypted. Test the restore.

```yaml
jenkins:
  systemMessage: "Managed from code. Do not change settings here."
  numExecutors: 0
  mode: EXCLUSIVE
unclassified:
  location:
    url: "https://jenkins.example.com/"
```

Question: You restored credentials.xml on a new controller, but none of the credentials work. What was missing from the backup?
Answer: The encryption keys in the secrets folder of JENKINS_HOME were missing. The credentials are stored encrypted, so they are useless without the keys, and a restore test would have shown it.
