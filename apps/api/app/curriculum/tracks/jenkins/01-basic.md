---
title: The basics
level: basic
---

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

### Key points

- A build runs code that others wrote, and on the controller it could read Jenkins's settings and credentials.

### Questions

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

### Key points

- The pipeline lives with the code, so changes are reviewed, have a history and can differ by branch.

### Questions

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

### Key points

- A webhook starts the build as soon as a push happens and avoids constant checks of the Git server.

### Questions

Question: Why are webhooks better than polling, and why write H in a schedule?
Answer: A webhook starts the build as soon as a push happens and avoids constant checks of the Git server. H picks a different but steady time for each job, so many scheduled jobs do not all start at the same moment.
