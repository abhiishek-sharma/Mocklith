---
title: A full project and moving pipelines
level: advanced
---

## Project part 1: from a repository to a tested image
In this project you build the complete pipeline of a service, step by step. The service is a small web application with the name `booking`, written in Node.js. Its repository has the script `./scripts/lint.sh`, unit tests with `npm test`, integration tests that need PostgreSQL, and a `Dockerfile`. You add one thing at a time and run it before you go on.

### Step 1: the smallest useful pipeline

```groovy
pipeline {
    agent { label 'docker' }
    options {
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '50'))
        disableConcurrentBuilds(abortPrevious: env.BRANCH_NAME != 'main')
    }
    stages {
        stage('Unit tests') {
            agent {
                docker { image 'node:24'; reuseNode true }
            }
            environment { HOME = "${env.WORKSPACE}" }
            steps {
                sh 'npm ci'
                sh 'npm test'
            }
        }
    }
}
```

Create a folder `booking` in Jenkins, and in it a multibranch pipeline for the repository. Set up the webhook. Push a branch, and the run starts by itself.

The three options are there from the first day: a time limit, a limited history, and no outdated runs on branches. On `main` the runs wait for each other, because later they deploy. The container brings Node.js, and `HOME` points to the workspace, because the user of the container has no home directory.

Now break a test on purpose, and see that the pull request turns red. Then protect the branch `main` on your Git platform, so that this status is required.

### Step 2: results that people can read

Let the test tool write a JUnit file, and collect it in every case:

```groovy
post {
    always {
        junit testResults: 'reports/unit.xml', allowEmptyResults: true
    }
}
```

This block goes into the stage "Unit tests". `allowEmptyResults` matters when `npm ci` already failed, because then there is no report. Without it, a second error would hide the first.

### Step 3: checks side by side

Lint needs one minute and the integration tests four. None of them needs the results of the others, so all run in parallel. Each stage that installs packages gets its own place:

```groovy
stage('Checks') {
    parallel {
        stage('Lint') {
            agent { label 'docker' }
            steps { sh './scripts/lint.sh' }
        }
        stage('Integration tests') {
            agent { label 'docker' }
            environment {
                COMPOSE_PROJECT_NAME = "booking-${env.EXECUTOR_NUMBER}"
            }
            steps {
                sh 'docker compose up --detach --wait db'
                sh 'docker compose run --rm app npm run test:integration'
            }
            post {
                cleanup { sh 'docker compose down --volumes' }
            }
        }
    }
}
```

The variable `COMPOSE_PROJECT_NAME` separates the containers of runs that work on the same agent at the same time, because each of them uses another executor. The tests run as a container of the same Compose project, so they find the database under the name `db`, and no port of the machine is used. `cleanup` removes everything, also after a failure or an abort.

The first pipeline had one agent at the top. For the parallel stages this one is still reserved while nothing happens on it. You can live with that in a small setup. With many runs, change to `agent none` at the top and an agent for each stage.

### Step 4: one image for each commit

```groovy
stage('Image') {
    environment {
        IMAGE = "registry.example.com/booking:${env.GIT_COMMIT}"
    }
    steps {
        sh 'docker build --pull --tag "$IMAGE" .'
        sh './scripts/start-and-check.sh "$IMAGE"'
        script {
            if (env.BRANCH_NAME == 'main') {
                withCredentials([usernamePassword(
                        credentialsId: 'registry-push',
                        usernameVariable: 'REG_USER',
                        passwordVariable: 'REG_PASS')]) {
                    sh '''
                        echo "$REG_PASS" | docker login registry.example.com \
                          --username "$REG_USER" --password-stdin
                        docker push "$IMAGE"
                        docker logout registry.example.com
                    '''
                }
            }
        }
    }
}
```

Each branch builds the image and starts it for a moment, so a broken Dockerfile is found before the merge. Only `main` pushes. The credential `registry-push` is in the folder `booking`, so other teams cannot use it. `docker logout` removes the login from the agent, which stays after the run.

Inside three single quotes, a backslash at the end of a line needs attention. Groovy treats a backslash before a line break as "join these lines", so the shell gets one long line. The result is the same here.

### What you have

Each change is tested within about five minutes, and each commit on `main` gives exactly one image with a known name. Part 2 brings this image to the servers.

### Exercise

After two weeks, the agent's disk is full of old images. Add a clean-up that does not disturb other runs. Say why `docker system prune --all` in each pipeline would be a bad idea.

### Solution

Remove the image of this run at the end of the stage "Image":

```groovy
post {
    cleanup {
        sh 'docker image rm "$IMAGE" || true'
    }
}
```

The layers of the base image stay as long as another image uses them. `prune --all` removes all images that no container uses at this moment, so also those that other runs have just built, and the cache that makes builds fast. A better place for a general clean-up is a job at night for each agent, with a filter by age: `docker image prune --all --force --filter until=72h`.

### Key points

- Begin with time limit, limited history and handling of outdated runs.
- Parallel stages with Docker need separate workspaces and separate project names.
- Build and start the image on every branch, but push only from `main`.
- Clean up in `cleanup` what the run created, and nothing else.

### Questions

Question: Which options do you put into every Jenkins pipeline?
Answer: A timeout, a build discarder, and a rule for parallel runs, which aborts the previous run on branches and lets runs wait on main. I also collect test results in post always and clean up in post cleanup.

Question: Two runs of a pipeline with Docker Compose disturb each other on one agent. Why?
Answer: Compose names the project after the folder, and fixed host ports can be used only once. I give each run its own project name through COMPOSE_PROJECT_NAME and avoid published ports by running the tests inside the Compose network.

Question: Why build the image on feature branches if it is not pushed?
Answer: So that errors in the Dockerfile or a program that does not start are found before the merge. Otherwise the main branch breaks, and nobody can release until it is repaired.

## Project part 2: staging, approval, production and rollback
The image `registry.example.com/booking:<commit>` exists. Now it goes to staging automatically, then after an approval to production, and in an emergency back again. Many teams put all of this into one long pipeline. You will use **two jobs** instead, and see why.

### Step 5: a separate deployment job

The build pipeline ends when the image is stored. A second pipeline can deploy any image:

```groovy
// deploy/Jenkinsfile
pipeline {
    agent none
    parameters {
        choice(name: 'TARGET', choices: ['staging', 'production'],
               description: 'Environment')
        string(name: 'VERSION', defaultValue: '',
               description: 'Commit id of the image')
    }
    options {
        timeout(time: 1, unit: 'DAYS')
        buildDiscarder(logRotator(numToKeepStr: '200'))
    }
    stages {
        stage('Check input') {
            steps {
                script {
                    if (!(params.VERSION ==~ /[0-9a-f]{40}/)) {
                        error 'VERSION must be a full commit id'
                    }
                    currentBuild.displayName =
                        "${params.TARGET} ${params.VERSION.take(8)}"
                }
            }
        }
        stage('Approve') {
            when {
                beforeInput true
                environment name: 'TARGET', value: 'production'
            }
            input {
                message 'Release to production?'
                submitter 'booking-release'
            }
            steps { echo 'Approved' }
        }
        stage('Deploy') {
            agent { label 'deploy' }
            steps {
                lock("booking-${params.TARGET}") {
                    sshagent(["booking-${params.TARGET}"]) {
                        sh './scripts/deploy.sh "$TARGET" "$VERSION"'
                    }
                }
            }
        }
    }
}
```

`==~` in Groovy tests whether the whole text fits the pattern. This check is also protection: only a commit id can reach the shell. The name of the run becomes `production 9fceb02d`, so the history of this job answers "what was released when, and by whom?" at a glance.

The option `disableConcurrentBuilds()` is left out on purpose. A production run that waits for its approval would otherwise block every deployment to staging. The `lock` with the name of the target is enough: two runs for the same target wait for each other, and different targets do not.

Why two jobs?

- A **rollback** is an ordinary run with an older commit id. Nothing is built.
- The job is in its own folder `booking-deploy`. Only this folder has the SSH keys, and only the release group may start it for production. Developers may change the build pipeline without reaching production.
- The build does not wait for days for an approval.

For real protection, the job reads its Jenkinsfile from the protected branch `main`, and the agent `deploy` accepts only jobs from this folder.

### Step 6: starting it from the build

At the end of the build pipeline:

```groovy
stage('Staging') {
    when { branch 'main' }
    steps {
        build job: '/booking-deploy/deploy', wait: true, parameters: [
            string(name: 'TARGET', value: 'staging'),
            string(name: 'VERSION', value: env.GIT_COMMIT)
        ]
    }
}
```

With `wait: true`, the run on `main` turns red if staging fails. So the team sees it at once.

### Step 7: check and go back

`scripts/deploy.sh` replaces the containers and then asks the service for its version until the right one answers or the time is over. If this fails, the script puts the version from before back. It looks like this:

```bash
current="aaa111"
healthy_versions="aaa111 bbb222"

switch_to() { current="$1"; echo "switched to $1"; }
is_healthy() { echo "$healthy_versions" | grep -qw "$current"; }

deploy() {
  previous="$current"
  switch_to "$1"
  if is_healthy; then
    echo "$1 is live"
  else
    echo "$1 is not healthy"
    switch_to "$previous"
    return 1
  fi
}

deploy bbb222
deploy ccc333 || echo "pipeline turns red, users see $current"
```

Output:
```text
switched to bbb222
bbb222 is live
switched to ccc333
ccc333 is not healthy
switched to bbb222
pipeline turns red, users see bbb222
```

In the real script, `switch_to` calls Docker or Kubernetes, and `is_healthy` asks the address `/health`. Two things are important. The function returns an error after the automatic rollback, so that Jenkins shows the failed release. And the old version is remembered **before** the change.

### Step 8: messages

In the `post` block of the deployment job, send one message for each production release, successful or not, with target, version and link. This is one of the few cases in which a message for success is useful, because support and operations want to know when something changed.

### The complete way of a change

1. A pull request: unit tests, lint, integration tests and image, about five minutes.
2. Review and merge.
3. `main`: the same checks, push of the image, deployment to staging.
4. A person tests on staging, if necessary.
5. The release group starts `deploy` with `production` and the commit id.
6. Lock, deployment, check, message.

### Exercise

The team wants to be sure that only images that were on staging can go to production. Suggest a way with Jenkins and the registry.

### Solution

After a successful deployment to staging, the job adds a second tag to the image in the registry, for example `staging-ok-<commit>`. Before the approval, the production way asks the registry for this tag and stops with a clear message if it is missing:

```groovy
sh '''
    docker manifest inspect \
      "registry.example.com/booking:staging-ok-$VERSION" > /dev/null
'''
```

The registry then holds the proof, and not the memory of a person. The right to push such tags belongs only to the credential of the deployment folder.

### Key points

- Separate building and deploying: the build makes images, and the deployment moves them.
- A rollback is the same deployment job with an older version.
- Credentials for production are in their own folder with few people.
- A failed health check puts the old version back and still turns the run red.

### Questions

Question: Why separate the build job and the deployment job?
Answer: A deployment can then be repeated or rolled back without building. Credentials and rights are limited to the deployment job, builds do not wait for approvals, and the history of releases can be read at a glance.

Question: How do you do a rollback with this setup?
Answer: I start the deployment job with production and the commit id of the last good version. The image already exists in the registry, so it takes only the time of a deployment. The database must still fit the older version.

Question: The deployment script restored the old version after a failed check. Should the build be green?
Answer: No. Users are fine, but the release failed. The script returns an error, so the run is red, people are informed, and nobody believes that the new version is live.

Question: Why check the format of the VERSION parameter?
Answer: Free text can contain spelling mistakes or shell commands. The pattern allows only a full commit id, so the script gets a safe value, and an error appears after a second and not in the middle of the deployment.

## Moving to pipelines and away from Jenkins
Two moves are common in practice. Old companies have hundreds of clicked freestyle jobs and want Jenkinsfiles. Others want to leave Jenkins for a CI service that belongs to their Git platform. Both fail for the same reason: people translate line by line what nobody understands any more.

### First take stock

List all jobs with the date of the last run, the last success and the owner. In most companies a third of them has not run for a year. The script console or the web interface with `/api/json` gives you the data:

```bash
curl --silent --globoff --user "$JENKINS_USER:$JENKINS_TOKEN" \
  "https://jenkins.example.com/api/json?tree=jobs[name,lastBuild[timestamp,result]]"
```

Every page of Jenkins has such an `/api/json`, and `tree` chooses the fields. Disable what nobody uses, wait a month, and delete it. You do not have to move these jobs at all.

### From freestyle to a Jenkinsfile

| Freestyle | Pipeline |
|---|---|
| "Execute shell" | `sh`, better a script in the repository |
| "Restrict where this project can be run" | `agent { label }` |
| "Build periodically" | `triggers { cron }` |
| "This project is parameterized" | `parameters` |
| "Use secret text(s) or file(s)" | `withCredentials` |
| "Publish JUnit test result report" | `junit` in `post` |
| "Build other projects" | `build job:` or stages in one pipeline |

A good order for each job:

1. Copy the shell commands into a script in the repository, and let the **old** job call the script. Nothing else changes, and you can test it at once.
2. Write a Jenkinsfile that calls the same script, as a second job without deployment.
3. Let both run for a week, and compare the results.
4. Switch over, and disable the old job. Delete it later.

### Away from Jenkins

The ideas are similar, but some are only half the same:

| Jenkins | GitHub Actions | GitLab CI/CD |
|---|---|---|
| `Jenkinsfile` | files in `.github/workflows` | `.gitlab-ci.yml` |
| agent, label | runner, `runs-on` | runner, `tags` |
| stage | job or step | stage and job |
| `stash` | artifact | artifact |
| credentials in folders | secrets in environments | variables, protected and masked |
| shared library | reusable workflow, action | `include`, component |
| `input` | environment with reviewers | manual job |
| multibranch job | built in | built in |
| `lock` | `concurrency` | `resource_group` |

The most important difference: in Jenkins, stages normally share one workspace. In the others, each **job** starts empty. Files that were simply there must now be passed on as artifacts.

There are official tools that translate Jenkinsfiles. They help with the frame, but they do not know your plugins, libraries and hidden settings of the agents. Take the result as a draft.

### What makes it hard

- **Shared libraries** contain half of the logic. Turn this logic into scripts or container images first. These run everywhere.
- **Agents with a history**: nobody knows which tools are installed on them. Describe the environment as an image before you move.
- **Special plugins**, for example for test devices. Check early whether there is a replacement.
- **Credentials** cannot simply be exported. Use the opportunity to create new, short-lived ones.

If the work is in scripts and images, the CI tool is only a thin layer, and moving is a matter of days for each project.

### Order and end

Start with a project that is active, of medium size, and has a friendly team. Then write a guide and a template from what you learned. Move the others in groups, and give a date after which the old server accepts no new jobs. Without a date you run two systems for years, which costs more than either of them alone. The old server remains readable for some months, because of its history. Then make a last backup and switch it off.

### Should you move at all?

Ask what problem the move solves. "Jenkins is old" is not a problem. "Updating takes us two weeks each quarter" is one, and perhaps configuration as code solves it with less effort. Count the hours for running the server, the risk, and the wishes of the developers, and compare them with the cost of the move and of the new service.

### Exercise

You are to move 120 Jenkins jobs to GitLab CI/CD. The manager asks for a date. What do you do in the first two weeks, before you name one?

### Solution

Week one: take stock. Sort the jobs into "unused", "simple", "with library" and "special". Suppose the result is 40, 50, 25 and 5. The 40 are switched off. Week two: really move one job of each of the three other kinds, and measure the time, including the questions to the team. For example half a day, two days, and eight days. This gives 25 + 50 + 40 = 115 days of work. Add a reserve, and name the range together with the assumptions. The five special jobs may stay longer on Jenkins, and this must be decided now and not at the end.

### Key points

- Take stock first, and delete unused jobs instead of moving them.
- Move the logic into scripts and images before you change the tool.
- Run old and new side by side, compare, then switch over.
- Set an end date for the old system, and check whether the move solves a real problem.

### Questions

Question: How do you turn a freestyle job into a pipeline?
Answer: I put its shell commands into a script in the repository and let the old job use it. Then I write a Jenkinsfile that calls the same script and sets agent, triggers, credentials and reports. Both run side by side until the results are the same. Then I disable the old job.

Question: What is the biggest trap when you move from Jenkins to GitHub Actions or GitLab?
Answer: Hidden state. Jenkins stages often share a workspace and use tools that somebody installed on the agent years ago. In the new system every job starts empty, so files must be passed as artifacts and tools must be named in an image.

Question: How do you estimate a migration of a hundred pipelines?
Answer: I group them by difficulty, remove the unused ones, and move one of each group completely while I measure the time. Then I multiply, add a reserve and state the assumptions. Without such samples any date is a guess.

Question: When would you advise a company to stay with Jenkins?
Answer: When it runs stably, is described as code and the team knows it, or when closed networks, special devices or many plugins would make a move expensive. If the pain comes from neglect, updates and cleaning up help more than another tool.
