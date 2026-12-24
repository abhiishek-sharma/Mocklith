---
title: Conditions, agents and parallel work
level: intermediate
---

## Conditions with when and approvals with input
Not every stage should run every time. Deployments belong to `main`, documentation checks to changes in the documentation, and production waits for a person. Declarative pipelines have two blocks for this.

### The when block

```groovy
stage('Deploy to staging') {
    when {
        beforeAgent true
        allOf {
            branch 'main'
            not { changeset 'docs/**' }
        }
    }
    agent { label 'deploy' }
    steps {
        sh './scripts/deploy.sh staging'
    }
}
```

If the condition is false, the stage is marked as skipped, and the pipeline goes on. The most useful conditions:

| Condition | True when |
|---|---|
| `branch 'release/*'` | the branch fits the pattern |
| `changeRequest()` | the run belongs to a pull request |
| `buildingTag()` or `tag 'v*'` | a tag is built |
| `changeset 'web/**'` | a changed file fits the pattern |
| `environment name: 'TARGET', value: 'prod'` | a variable has this value |
| `triggeredBy 'TimerTrigger'` | the schedule started the run |
| `expression { params.DEPLOY }` | the Groovy code returns true |

Several conditions in a row mean "and". `anyOf` means "or", and `not` turns a condition around.

`beforeAgent true` is easy to forget. Without it, Jenkins first gets an agent for the stage, perhaps after minutes in the queue, and only then finds out that there is nothing to do.

`changeset` compares with the previous build of this job. In the first build of a new branch there is nothing to compare, so the condition can be false although files changed. For decisions that matter, compare with the target branch yourself in a script.

### Waiting for a person

```groovy
stage('Approve production') {
    agent none
    options {
        timeout(time: 4, unit: 'HOURS')
    }
    input {
        message 'Release this version to production?'
        ok 'Release'
        submitter 'release-team'
        submitterParameter 'APPROVED_BY'
    }
    steps {
        echo "Approved by ${APPROVED_BY}"
    }
}
```

The pipeline stops, and the page shows the question with two buttons. `submitter` names the users or groups that may answer. Without it, anyone who may build the job can press the button.

Two rules save you trouble:

1. **Never wait while you hold an agent.** If the pipeline has `agent any` at the top, that executor stays reserved during the whole wait. Ten waiting releases can block all builds of the company. Use `agent none` at the top, and give each working stage its own agent.
2. **Always set a time limit.** Without it, a forgotten question waits for weeks. After the limit the run ends as aborted.

`input` can also ask for values, such as a version, through `parameters`. For most teams, a second job "Deploy" with parameters is clearer than long runs that wait. The build job ends quickly, and the release has its own history.

### The shape of a pipeline without a global agent

```groovy
pipeline {
    agent none
    stages {
        stage('Build') {
            agent { label 'linux' }
            steps { sh 'make package' }
        }
        stage('Approve') {
            when { branch 'main' }
            options { timeout(time: 1, unit: 'DAYS') }
            input { message 'Go live?' }
            steps { echo 'Approved' }
        }
        stage('Deploy') {
            when {
                beforeAgent true
                branch 'main'
            }
            agent { label 'deploy' }
            steps { sh './scripts/deploy.sh production' }
        }
    }
}
```

There is a trap in the second stage. By default the `input` block is handled **before** `when`. So on a feature branch the pipeline would ask the question first and then skip the stage. Add `beforeInput true` to the `when` block, and the condition is tested first.

### Exercise

A stage "Browser tests" takes 20 minutes. It should run on `main`, for tags that begin with `v`, and for pull requests only when files under `web/` changed. It uses an agent with the label `browser`. Write the head of the stage.

### Solution

```groovy
stage('Browser tests') {
    when {
        beforeAgent true
        anyOf {
            branch 'main'
            tag 'v*'
            allOf {
                changeRequest()
                changeset 'web/**'
            }
        }
    }
    agent { label 'browser' }
    steps {
        sh './scripts/browser-tests.sh'
    }
}
```

The outer `anyOf` lists the three cases, and the inner `allOf` joins the two conditions for pull requests. `beforeAgent true` keeps the rare browser agents free.

### Key points

- `when` skips a stage, and `beforeAgent true` tests the condition before an agent is taken.
- `input` waits for a person, and `submitter` limits who may answer.
- Do not hold an agent while waiting, and always set a timeout.
- `beforeInput true` is needed if the condition should decide whether the question is asked.

### Questions

Question: How do you require an approval before production in Jenkins?
Answer: With the input directive in a stage without an agent, a submitter group and a timeout. Alternatively I use a separate deployment job that only the release team may start. The approval alone is not security, so the credentials for production must also be limited to that job or folder.

Question: Pipelines that wait for approval block all executors. What is wrong?
Answer: The pipeline has a global agent, so each waiting run holds an executor. I set agent none at the top, give agents only to the stages that work, and add a timeout to the approval.

Question: What does beforeAgent true do?
Answer: Jenkins evaluates the when condition before it allocates the agent of the stage. If the condition is false, the stage is skipped at once and does not wait for a free agent.

Question: On feature branches Jenkins asks for approval and then skips the stage. How do you repair it?
Answer: By default the input directive comes before the when condition. I add beforeInput true to the when block, so that the branch is tested first and no question appears.

## Agents, labels and workspaces
A pipeline runs somewhere. If you know how Jenkins finds a machine, connects to it and uses its disk, you can explain most of the problems that begin with "it works in one stage and not in the other".

### Asking for an agent

```groovy
pipeline {
    agent none
    stages {
        stage('Build') {
            agent { label 'linux && docker' }
            steps { sh 'make' }
        }
        stage('Windows build') {
            agent { label 'windows' }
            steps { bat 'build.bat' }
        }
    }
}
```

| Form | Meaning |
|---|---|
| `agent any` | any free node |
| `agent none` | no global agent, each stage names its own |
| `agent { label 'linux && !arm' }` | a node whose labels fit the expression |
| `agent { docker { image 'node:24' } }` | a container on a node |
| `agent { kubernetes { ... } }` | a new pod in a cluster |

Label by ability, such as `docker`, `gpu` or `windows`, and not by machine name. When a machine is replaced, no pipeline has to change.

### How agents connect

An agent is a small Java program, `agent.jar`. There are three usual ways to start it:

- **SSH**: the controller logs in to a Linux machine and starts the program. This is simple when the controller can reach the machines. The agent needs Java and a user with an SSH key.
- **Inbound**: the agent calls the controller. This is right when the agent is behind a firewall, and for Windows. It uses port 50000 or, simpler, a WebSocket over the normal web address.
- **On demand**: a plugin for a cloud, Docker or Kubernetes creates agents when jobs wait and removes them later.

An inbound agent is started like this. The page of the node shows the exact command with its secret:

```bash
java -jar agent.jar -url https://jenkins.example.com/ \
  -name builder-3 -secret @secret-file -webSocket -workDir /var/jenkins
```

If an agent goes offline during a build, the pipeline waits for it for some minutes. A `sh` command that already runs continues on the agent, and Jenkins reads its result after the reconnection. If the machine is gone for good, the build fails.

### The workspace

Each job has its own folder on each agent, for example `/var/jenkins/workspace/shop_main`. If two runs of the same job are active on one agent, the second gets a folder with the ending `@2`. Do not write absolute paths of the workspace into scripts.

Three things follow:

1. **Two stages with their own agents may run on different machines.** Files from the first are then missing in the second. If they happen to run on the same machine, it works by accident, and fails on the day when it is busy. Pass files on purpose, as the lesson about stash shows.
2. **Old files remain.** Decide where to clean: at the beginning with `cleanWs()` or `deleteDir()` followed by `checkout scm`, or at the end in a `post` block. Cleaning at the end also saves disk space.
3. **Git needs a clean state.** The Git plugin has the option "Clean before checkout", which removes files that do not belong to the repository.

### Tools

Different projects need different versions of Java, Maven or Node.js. Jenkins can install them:

```groovy
pipeline {
    agent { label 'linux' }
    tools {
        jdk 'jdk-21'
        maven 'maven-3.9'
    }
    stages {
        stage('Build') {
            steps { sh 'mvn --batch-mode verify' }
        }
    }
}
```

The names are defined under "Manage Jenkins", "Tools". This works, but the versions are then settings of the server and not part of the repository. A container image is usually better, and it comes next.

### Finding out why a job waits

Point at the waiting job in the queue. Jenkins tells you the reason:

| Message | Meaning |
|---|---|
| "Waiting for next available executor on linux" | all executors with this label are busy |
| "There are no nodes with the label gpu" | wrong label or agent not created |
| "builder-3 is offline" | the agent has lost its connection |

Jenkins also takes nodes out of service by itself when disk space, temporary space or the clock is outside the limits. This looks like "offline", but the page of the node names the true reason. A full disk is the most frequent one.

### Exercise

A pipeline has `agent { label 'linux' }` in two stages. "Build" makes `app.jar`, and "Test" uses it. For months this worked. After a second Linux agent was added, "Test" fails about every second time with "file not found". Explain, and give two repairs.

### Solution

With one agent, both stages always used the same workspace. With two, Jenkins may choose another machine for the second stage. Repair one: put `agent { label 'linux' }` at the top of the pipeline, so that all stages share one agent and workspace. This is best when the stages belong together. Repair two: keep separate agents and pass the file with `stash` and `unstash`. This is needed when the stages really need different machines.

### Key points

- Ask for abilities with labels, and combine them with `&&`, `||` and `!`.
- Agents connect over SSH, or inbound, or are created on demand.
- Each agent has its own workspace, so files do not travel between stages with different agents.
- The queue and the page of the node tell you why a job waits.

### Questions

Question: How can an agent connect to the controller if a firewall blocks incoming connections to the agent?
Answer: As an inbound agent. The agent program opens the connection to the controller, preferably as a WebSocket over the normal HTTPS address, so that no extra port is needed.

Question: A file built in one stage is missing in the next, but only sometimes. Why?
Answer: The stages have separate agent blocks and sometimes run on different machines, each with its own workspace. I use one agent for both stages or pass the file with stash and unstash.

Question: A build has been in the queue for an hour. How do you find the reason?
Answer: The queue shows a message for each waiting job: no free executor, no node with the label, or a node offline. Then I look at the node, where Jenkins shows its state, including disk space. Runs that wait for approval while holding executors are another typical cause.

Question: What is the @2 at the end of a workspace path?
Answer: Two runs of the same job are active on the same agent, so the second one gets its own folder. Scripts with fixed workspace paths break in this case. Using the WORKSPACE variable avoids that.

## Containers as build environments
Project A needs Node 22 and project B needs Node 24. Installing both on every agent, and updating them for twenty projects, becomes a job of its own. With containers, each project names the image that it needs, and the agent needs only Docker.

### One image for the pipeline

```groovy
pipeline {
    agent {
        docker {
            image 'node:24'
            label 'docker'
            args '--volume /var/jenkins/npm-cache:/tmp/npm-cache'
        }
    }
    environment {
        npm_config_cache = '/tmp/npm-cache'
    }
    stages {
        stage('Test') {
            steps {
                sh 'npm ci'
                sh 'npm test'
            }
        }
    }
}
```

The plugin "Docker Pipeline" does the following. It finds a node with the label `docker`, pulls the image, starts a container, mounts the **workspace** into it at the same path, and runs each `sh` step inside it. At the end it removes the container, and the workspace remains on the node. The line `args` adds options to the start of the container. Here it mounts a folder of the agent as a cache for downloads. This folder must belong to the Jenkins user.

### Different images for different stages

```groovy
pipeline {
    agent { label 'docker' }
    stages {
        stage('Web') {
            agent {
                docker {
                    image 'node:24'
                    reuseNode true
                }
            }
            steps { sh 'cd web && npm ci && npm run build' }
        }
        stage('Service') {
            agent {
                docker {
                    image 'maven:3.9-eclipse-temurin-21'
                    reuseNode true
                }
            }
            steps { sh 'mvn --batch-mode package' }
        }
    }
}
```

`reuseNode true` starts the container on the node that the pipeline already has, with the same workspace. Without it, Jenkins looks for a new node for each stage, and the files of the stage before may be missing.

### The user problem

Jenkins starts the container with the user number of its own user on the agent, so that the files in the workspace do not belong to root. Many images do not know this number. Typical signs:

- `EACCES: permission denied, mkdir '/.npm'`: the user has no home directory, so the tool tries to write into `/`.
- `whoami: cannot find name for user ID 1001`.

Set the home directory to a folder that can be written, for example `environment { HOME = "${WORKSPACE}" }`, or point the cache of the tool to another place, as in the first example. Running with `args '-u root'` removes the error as well, but then files that belong to root stay in the workspace, and the next build cannot delete them.

### An image of your own

If a project needs several tools, describe the image in the repository:

```groovy
agent {
    dockerfile {
        filename 'ci.Dockerfile'
        label 'docker'
    }
}
```

Jenkins builds the image and runs the pipeline in it. The tools now have the same history and review as the code. For large images it is faster to build them in a separate job, push them to a registry and use the finished image.

### Building images

To build the image of your **application**, you need access to a Docker daemon:

```groovy
stage('Image') {
    agent { label 'docker' }
    steps {
        script {
            def image = docker.build("registry.example.com/shop:${env.GIT_COMMIT}")
            docker.withRegistry('https://registry.example.com', 'registry-login') {
                image.push()
            }
        }
    }
}
```

`registry-login` is the id of a stored credential. Plain `docker build` and `docker push` in a `sh` step do the same and can also be run on a laptop.

> Access to the Docker socket is as strong as root on that machine. Anyone who can change a Jenkinsfile that runs there can take over the agent. Use such agents only for trusted code, or build with tools that need no daemon and no root, such as Buildah or rootless BuildKit.

### Services for tests

A database for integration tests can run beside the build:

```groovy
sh '''
    docker compose --project-name "$BUILD_TAG" up --detach --wait db
    ./scripts/integration-tests.sh
'''
```

`BUILD_TAG` is different for each run, so parallel builds on one agent do not share containers. Compose accepts only small letters, digits, hyphens and underscores in a project name, so change the value if your job name contains others. Remove the containers in a `post` block, so that this happens after a failure too.

### Exercise

A pipeline uses `agent { docker { image 'python:3.13' } }`. The step `pip install -r requirements.txt` fails with "Permission denied: '/.local'". Explain, and repair it without using root.

### Solution

The container runs with the user number of the Jenkins user, which has no home directory in the image, so `HOME` is `/`, and pip may not write there. A virtual environment in the workspace solves it and also keeps the packages out of the image:

```groovy
steps {
    sh '''
        export HOME="$WORKSPACE"
        python -m venv .venv
        . .venv/bin/activate
        pip install -r requirements.txt
        pytest
    '''
}
```

All commands are in one `sh`, because the activated environment would be lost in the next one.

### Key points

- `agent { docker }` runs the steps in a container with the workspace mounted.
- `reuseNode true` keeps the same node and workspace for stages with different images.
- The container runs with the number of the Jenkins user, so set `HOME` or a cache folder.
- Access to the Docker socket equals root on the agent.

### Questions

Question: What are the advantages of Docker agents in Jenkins?
Answer: Each project names its own tools in the Jenkinsfile, so agents need only Docker, versions do not conflict, and every run starts with a fresh environment. Developers can use the same image on their machines. The price is the time for pulling images and the need to protect the Docker access.

Question: A tool in a Docker agent fails because it cannot write to its home directory. Why?
Answer: Jenkins starts the container with the user id of the agent's user, so that files in the workspace have the right owner. This id does not exist in the image, so there is no home directory. I set HOME or the tool's cache to a folder in the workspace.

Question: What does reuseNode true do?
Answer: The container for the stage is started on the node that the pipeline already uses, with the same workspace. Without it, Jenkins allocates a node again, possibly another one, and files from earlier stages are missing.

Question: Why is mounting the Docker socket into builds risky?
Answer: Whoever can talk to the Docker daemon can start a container that mounts the whole disk of the host as root. A single harmful build could take over the agent and all other builds on it. I separate such agents, or use a builder that needs no daemon.

## Stash, artifacts and fingerprints
A pipeline produces files: packages, reports, logs. Some must go from one stage to the next, some must be kept for people, and some must be available for years. Jenkins has a different tool for each.

### Between stages: stash

```groovy
stage('Build') {
    agent { label 'linux' }
    steps {
        sh 'make package'
        stash name: 'package', includes: 'dist/**', excludes: 'dist/**/*.map'
    }
}
stage('Test on Windows') {
    agent { label 'windows' }
    steps {
        unstash 'package'
        bat 'test.bat dist'
    }
}
```

`stash` packs files from the workspace and stores them for this run. `unstash` unpacks them on any agent, with the same paths. After the run they are deleted.

By default, stashes travel through the **controller** and are stored on its disk. A few megabytes are fine. A stash of one gigabyte in ten parallel branches brings the server to its knees. For large files use an artifact repository or object storage. A plugin such as the one for S3 can also move stashes and artifacts away from the controller.

### For people: archived artifacts

```groovy
post {
    success {
        archiveArtifacts artifacts: 'dist/*.tar.gz', fingerprint: true
    }
    failure {
        archiveArtifacts artifacts: 'logs/**', allowEmptyArchive: true
    }
}
```

The files appear on the page of the run and stay as long as the run itself. By default the step fails when no file matches, which is good for packages. `allowEmptyArchive: true` allows it for logs.

Runs and their artifacts are never deleted unless you say so. The usual cause of a full disk on the controller is a job without a rule:

```groovy
options {
    buildDiscarder(logRotator(numToKeepStr: '50', artifactNumToKeepStr: '5'))
}
```

This keeps the logs of 50 runs, but artifacts only of the last five.

### For good: an artifact repository

A released version does not belong in Jenkins. Jenkins is a workshop and not a warehouse. Push packages and images to a system that is made for it: a container registry, a Maven or npm repository, or a general store. Advantages: versions that cannot be changed, access rights, clean-up rules, and other systems can fetch from it without knowing Jenkins.

| Need | Use | Lives |
|---|---|---|
| file for the next stage | `stash` | until the end of the run |
| report or package to look at | `archiveArtifacts` | as long as the run |
| released version | artifact repository | by its own rules |
| downloads to save time | cache folder on the agent | until somebody deletes it |

### Build once

Compile and package only once, near the start, and give all later stages this one result. A pipeline that runs `make package` again before the production deployment releases something that was never tested. The commit id in the file name or image tag shows where it came from.

### Fingerprints

A **fingerprint** is a checksum of a file that Jenkins remembers. With `fingerprint: true`, the page of the file shows in which runs of which jobs exactly this file appeared. If job A makes a library and job B uses it, you can answer "which version of the library is in release 42?".

The idea is easy to repeat: the same content always gives the same checksum, whatever the name of the file.

```bash
printf 'library version 7' > built.jar
cp built.jar downloaded.jar
printf 'library version 8' > other.jar
a=$(sha256sum < built.jar)
[ "$a" = "$(sha256sum < downloaded.jar)" ] && echo "same file"
[ "$a" = "$(sha256sum < other.jar)" ] || echo "different file"
```

Output:
```text
same file
different file
```

### Taking artifacts from another job

The step `copyArtifacts` from the plugin Copy Artifact fetches files of another job, for example its last successful run. The source job must allow this. Prefer a number that was handed over to "last successful", because in the meantime a newer run may have ended, and then you deploy something other than what you tested.

### Caches on the agent

Permanent agents can keep downloads in a folder outside the workspace, such as `~/.m2`. This is fast, but several builds may write at the same time, and a broken file stays. If strange errors appear only on one agent, empty its cache first.

### Exercise

A pipeline archives `target/**` in each run. The folder has 400 MB, there are 30 runs a day, and the disk of the controller is full every week. Give the changes, first the quick one and then the right one.

### Solution

Quick: `buildDiscarder(logRotator(numToKeepStr: '50', artifactNumToKeepStr: '3'))`, and archive only the finished package, `target/*.jar`, instead of the whole folder with its temporary files. Right: push the package to an artifact repository with the commit id in its version, and archive only reports in Jenkins. 30 runs with 400 MB are 12 GB each day, and most of it are files that nobody opens.

### Key points

- `stash` moves files between agents within a run, through the controller by default.
- `archiveArtifacts` keeps files for people as long as the run exists.
- Set `buildDiscarder` in every pipeline, or the disk fills up.
- Build once, and keep releases in an artifact repository.

### Questions

Question: What is the difference between stash and archiveArtifacts?
Answer: stash passes files between stages or agents of the same run and is deleted afterwards. archiveArtifacts stores files with the run, so that people or other jobs can fetch them later. Neither is meant for very large files or for long-term storage of releases.

Question: The disk of the controller is full. Where do you look?
Answer: In JENKINS_HOME/jobs, for jobs with many old runs and large artifacts, because Jenkins deletes nothing by default. I set a build discarder for all jobs, reduce what is archived, and move packages to a repository. Then I look at the caches of the Git scans and at old logs.

Question: What are fingerprints used for?
Answer: Jenkins stores the checksum of a file and records in which builds it appeared. So I can trace which build made a library and which products use it, even across jobs.

Question: Why is it wrong to build again before the production deployment?
Answer: The second build can use other versions of tools or dependencies, so production gets something that was not tested. The package should be built once, stored under its commit, and moved unchanged through all environments.

## Parallel stages and the matrix
Three test suites of ten minutes each take half an hour in a row. If they do not depend on each other, they can run at the same time, and people wait ten minutes. The condition is that there are enough free executors.

### Parallel stages

```groovy
stage('Tests') {
    failFast true
    parallel {
        stage('Unit') {
            agent { label 'linux' }
            steps { sh './scripts/unit.sh' }
        }
        stage('Integration') {
            agent { label 'linux && docker' }
            steps { sh './scripts/integration.sh' }
        }
        stage('Browser') {
            agent { label 'browser' }
            steps { sh './scripts/browser.sh' }
        }
    }
}
```

The outer stage has `parallel` in place of `steps`. It ends when all inner stages have ended, and it fails if one of them fails. `failFast true` stops the others as soon as one fails. That saves machine time, but you see only one failure at a time.

Each inner stage here has its own agent and so its own workspace. That is important. If parallel stages share one workspace, they overwrite each other's files: two `npm ci` runs in one folder destroy each other. Either use separate agents or separate folders with `dir`.

### The matrix

When the parallel stages differ only in values, a matrix writes them once:

```groovy
stage('Compatibility') {
    matrix {
        axes {
            axis {
                name 'PLATFORM'
                values 'linux', 'windows'
            }
            axis {
                name 'JAVA'
                values '21', '25'
            }
        }
        excludes {
            exclude {
                axis { name 'PLATFORM'; values 'windows' }
                axis { name 'JAVA'; values '21' }
            }
        }
        agent { label "${PLATFORM}" }
        stages {
            stage('Test') {
                steps { echo "Testing Java ${JAVA} on ${PLATFORM}" }
            }
        }
    }
}
```

Jenkins creates one cell for each combination that is not excluded, here three. The axis names are variables in the cell. Every cell can have several stages of its own, for example one that installs Java and one that tests. The matrix grows by multiplication: three axes with four values each are 64 cells. Test the full set at night, and only the important combinations on pull requests.

### Parallel work from a list

If the list is known only during the run, for example the changed services, use the step `parallel` in a `script` block. It takes a map from a name to a piece of code:

```groovy
script {
    def services = sh(script: 'ls services', returnStdout: true).trim().split('\n')
    def branches = [:]
    for (name in services) {
        def service = name
        branches[service] = {
            node('linux') {
                checkout scm
                sh "./scripts/test.sh services/${service}"
            }
        }
    }
    parallel branches
}
```

The line `def service = name` is not decoration. The code in the braces runs later, after the loop has ended. If it used `name`, all branches would see the last value. The same mistake exists in other languages. In Python, for example:

```python
wrong = []
right = []
for name in ["cart", "search", "mail"]:
    wrong.append(lambda: name)
    right.append(lambda service=name: service)
print([job() for job in wrong])
print([job() for job in right])
```

Output:
```text
['mail', 'mail', 'mail']
['cart', 'search', 'mail']
```

### Limits and locks

More parallel branches than executors do not make anything faster. They only fill the queue. Some resources cannot be used twice, such as one test server. The plugin Lockable Resources protects them:

```groovy
stage('Load test') {
    steps {
        lock(resource: 'load-server') {
            sh './scripts/load-test.sh'
        }
    }
}
```

The lock also works between different jobs. If the resource is taken, the run waits. Combine it with a timeout.

For deployments there is `milestone()`. If run 41 is slow and run 42 has already passed the same milestone, run 41 is stopped. So older code never overwrites newer code. A lock and a milestone together give you "one at a time, and only forward".

### Splitting one suite

A single slow test suite can be split into parts. The plugin "Parallel Test Executor" uses the times of earlier runs to make parts of equal length. Or give your test tool the number of the part, if it supports this.

### Exercise

A stage runs lint (1 minute), unit tests (6) and a security scan (4) in parallel with `agent any` at the top of the pipeline and no other agents. Sometimes the scan reports files that the unit tests create for a short time. Explain, and repair it.

### Solution

The parallel stages have no agent of their own, so all of them work in the same workspace of the one global agent. The scan reads files while the tests write them. Give the scan its own agent, so that it gets its own checkout:

```groovy
stage('Security scan') {
    agent { label 'linux' }
    steps { sh './scripts/scan.sh' }
}
```

Lint reads only source files and can stay. A simple rule: parallel stages that write files need separate workspaces.

### Key points

- `parallel` runs independent stages side by side, and `failFast` stops the rest after a failure.
- Parallel stages that write files need their own agent or folder.
- `matrix` creates one cell for each combination of its axes.
- `lock` protects a shared resource, and `milestone` stops older runs from overtaking newer ones.

### Questions

Question: How do you speed up a pipeline with three independent test suites?
Answer: I put them into parallel stages, each with its own agent, so that the waiting time is that of the slowest one. Enough executors must be free. If one suite dominates, I split it into parts of equal length.

Question: Parallel branches created in a loop all test the same service. What is the mistake?
Answer: The closures use the loop variable, and they run after the loop has ended, so they all see its last value. A new variable inside the loop body keeps the right value for each branch.

Question: Two pipelines must not use the test server at the same time. What do you do?
Answer: I wrap the stage in lock with a named resource from the Lockable Resources plugin. The second run waits, also if it belongs to another job. A timeout makes sure that nobody waits forever.

Question: How do you prevent an older build from deploying over a newer one?
Answer: With a milestone step before the deployment, which aborts older runs once a newer one has passed it, together with a lock or disableConcurrentBuilds so that only one deployment runs at a time.
