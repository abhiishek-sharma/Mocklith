---
title: First steps with Jenkins
level: basic
---

## What Jenkins does and its main parts
A team writes code all day. Someone must build it, run the tests, make a package and bring it to a server. Done by hand, this work is slow, and each person does it a little differently. **Jenkins** is a server that does it for you, each time in the same way, and keeps a record of every result.

### Automation around a repository

The usual process looks like this. A developer pushes a commit. Jenkins notices it, fetches the code, runs the build and the tests, and reports the result back to the pull request. If the change is good and merged, Jenkins can also package and deploy it. Testing each change right away is called **continuous integration**. Preparing or releasing each good version automatically is called **continuous delivery**.

Jenkins is open source, it is written in Java, and you run it yourself. That is its main difference from services such as GitHub Actions. You decide where it runs, which network it can reach and what it is allowed to do. You also have to update it, protect it and back it up.

### The words you need

| Word | Meaning |
|---|---|
| Controller | the central server with the web pages, the settings and the schedule |
| Agent | a machine or container that does the work for the controller |
| Node | any machine that Jenkins knows, so the controller or an agent |
| Executor | one slot for work on a node |
| Job, or project | a described piece of work, for example "build the shop" |
| Build, or run | one execution of a job, with a number |
| Workspace | the folder on the node where a build works |
| Plugin | an extension that adds a function to Jenkins |
| Pipeline | a job whose steps are written as code |

In older texts the controller is called "master" and the agents "slaves". These words were replaced, but you still find them in old scripts.

### Controller and agents

The **controller** thinks and the **agents** work. The controller stores the jobs, shows the results, decides which agent gets which build, and holds the passwords. An agent only needs Java and a connection to the controller. It receives commands, runs them and sends the output back.

An **executor** is one place for a build. An agent with four executors can run four builds at the same time. If all executors are busy, the build waits in the **queue**. A good first number is one executor for each processor core, and fewer if the builds need much memory.

A **label** is a word that you attach to an agent, such as `linux`, `docker` or `gpu`. A job asks for a label and not for a certain machine, so you can add or replace machines at any time.

### Why builds do not belong on the controller

After the installation, the controller itself has executors, so that you can try something at once. For real work, set this number to zero. There are two reasons:

- **Security.** A build runs code that others wrote. On the controller, it could read the files of Jenkins, and these include the stored credentials and the keys that decrypt them.
- **Stability.** A build that uses all memory or fills the disk stops Jenkins for everyone.

### Plugins

Jenkins itself is small. Git support, pipelines, test reports and the connections to other systems are **plugins**. There are far more than a thousand. That is the great strength of Jenkins, because there is a plugin for almost any tool, and also its weak side: each plugin must be updated, may have security holes, and may not fit the others.

### When to choose Jenkins

Jenkins fits when builds must stay in a closed network, when you need special machines, when your process does not fit a simple service, or when a company already has years of work in it. If your code is on a platform with built-in pipelines and you have no special needs, that platform is less work. Say this openly in an interview. It shows judgment, and it does not make your Jenkins knowledge smaller.

### Exercise

A company has one server with Jenkins. All builds run on it, and it has 8 executors. During the day the web page hangs, and last week a build filled the disk. Which two changes do you propose, and which words from the table do they use?

### Solution

Connect one or more **agents** and give them the **label** `linux`, which the jobs ask for. Then set the number of **executors** on the **controller** to zero. The builds now use the processor, memory and disk of the agents. If a build fills a disk, only that agent stops, and the controller still shows the results and sends the next builds elsewhere. The credentials are also no longer within reach of the builds.

### Key points

- Jenkins is an automation server that you run yourself, extended by plugins.
- The controller plans and stores, and the agents do the work.
- An executor is one slot for a build, and a full set of executors makes builds wait in the queue.
- Builds do not belong on the controller, for reasons of security and stability.

### Questions

Question: Describe the architecture of Jenkins.
Answer: A controller stores the configuration, serves the web pages, holds the credentials and schedules the builds. Agents are machines or containers that run them in a workspace. Each node has a number of executors, and labels connect jobs with suitable agents.

Question: Why should you not run builds on the controller?
Answer: A build runs foreign code, which could read the credentials and keys in the Jenkins home directory. Heavy builds also take memory, processor time and disk space from the server that everyone needs. So the controller gets zero executors.

Question: What is the difference between a node, an agent and an executor?
Answer: A node is any machine in Jenkins, including the controller. An agent is a node that does work for the controller. An executor is one slot on a node, so an agent with four executors runs up to four builds at the same time.

Question: When would you prefer Jenkins to a hosted CI service?
Answer: When code or test systems must stay in a closed network, when special hardware or operating systems are needed, or when complex existing pipelines and plugins would be expensive to replace. The price is that my team maintains the server, the plugins and the security.

## Installing Jenkins and running a first job
You learn Jenkins best with a server of your own. In a container it takes a few minutes, and you can throw it away afterwards. This lesson assumes that Docker is installed.

### Starting it

```bash
docker network create jenkins
docker run --detach --name jenkins --network jenkins \
  --publish 8080:8080 --publish 50000:50000 \
  --volume jenkins_home:/var/jenkins_home \
  jenkins/jenkins:lts-jdk21
```

- Port 8080 serves the web pages. Port 50000 is for agents that connect by themselves.
- The volume `jenkins_home` holds everything that matters: jobs, settings, plugins and credentials. This directory is called **JENKINS_HOME**. Without a volume, all of it would vanish with the container.
- `lts` stands for long-term support. This line gets a new release every few weeks and is the right choice for a team. The other line, called weekly, has new functions earlier.

On a Linux server without Docker you would install the package `jenkins` from the project's package source together with a supported version of Java. The home directory is then `/var/lib/jenkins`, and `systemctl status jenkins` shows whether it runs.

### The first visit

Open `http://localhost:8080`. Jenkins asks for a password that only the owner of the server can read:

```bash
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Then choose "Install suggested plugins", which brings Git and pipeline support, and create your administrator account. Do not skip the account. The page "Instance configuration" asks for the address of the server. Write the address that other people and systems will use, because Jenkins puts it into every link.

### A first job by clicking

The oldest kind of job is the **freestyle project**. You fill in a form. It is no longer the way to build real pipelines, but it shows the idea well:

1. "New Item", name `hello`, "Freestyle project".
2. Under "Build Steps" choose "Execute shell".
3. Enter the lines below and save.

```bash
echo "Build number $BUILD_NUMBER of $JOB_NAME"
pwd
date > built-at.txt
ls
```

Press "Build Now". A build appears with the number 1. Click on it and then on "Console Output". You see who started it, the workspace and the output of each command. The last line is `Finished: SUCCESS`.

Now add the line `exit 3` at the end and build again. The build is red and ends with `Finished: FAILURE`. Jenkins judges a shell step by its **exit code**: zero is success, and anything else is failure.

### Results and their colors

| Result | Meaning |
|---|---|
| `SUCCESS` | every step went well |
| `UNSTABLE` | the work was done, but for example some tests failed |
| `FAILURE` | a step failed |
| `ABORTED` | somebody or a time limit stopped the build |
| `NOT_BUILT` | a part was not executed |

`UNSTABLE` is special to Jenkins. It says "the program was built, but look at the tests".

### The workspace remains

Look at the output of `ls` in the second build. The file `built-at.txt` from the first build was still there. Jenkins does **not** empty the workspace between builds. This makes later builds faster, because the code is already there, and it also causes confusing errors: an old file can make a broken build pass. Later you will learn to clean up on purpose.

> If you publish port 8080 of a machine on the internet, strangers will find it within hours. Never do that with a fresh installation, and never without a password and HTTPS.

### The areas of the web page

"Manage Jenkins" holds everything for administrators: "System" for global settings, "Plugins", "Nodes" for agents, "Credentials", "Security" and "System Log". Each job has its own page with its configuration, its history and its last results. "Folders" group jobs, for example one folder for each team. They also carry their own permissions and credentials, so use them from the beginning.

### Exercise

You removed the container `jenkins` with `docker rm -f jenkins` by mistake. Is your work lost? Give the commands to check it and to get a running server again.

### Solution

The work is in the volume, and a volume is not deleted with the container. `docker volume ls` shows `jenkins_home`. Run the same `docker run` command from the beginning of the lesson again. Jenkins finds its old home directory and starts with your jobs, users and plugins. This is also how you update: stop, remove, and start with a newer image. Make a copy of the volume first, because a newer version may change the files so that the older one cannot read them.

### Key points

- Everything that Jenkins knows is in JENKINS_HOME, so it needs a volume and a backup.
- Choose the LTS line for servers that people depend on.
- A shell step succeeds or fails by its exit code.
- The workspace keeps old files between builds unless you clean it.

### Questions

Question: What is JENKINS_HOME?
Answer: The directory with all data of the controller: configuration, jobs, build history, plugins, users, credentials and the keys that encrypt them. Whoever has it has the whole server, so it must be backed up and protected.

Question: How does Jenkins decide whether a build step failed?
Answer: By the exit code of the command. Zero means success. Any other number fails the step and normally ends the build. A script must therefore pass on the errors of its commands.

Question: A build passes on Jenkins, but a fresh checkout on another machine fails. What could be the reason?
Answer: The workspace is not emptied between builds, so an old generated file or a leftover package can hide that something is missing. I clean the workspace or build in a fresh container and run the job again.

Question: What does the result UNSTABLE mean?
Answer: The build itself worked, but its quality is not good, usually because tests failed and a report step noticed it. It is between SUCCESS and FAILURE, and pipelines can decide not to deploy after it.

## Your first Jenkinsfile
A job that was clicked together has three problems. Nobody can review a change to it. Nobody knows who changed it last month. And if the server dies, the job dies with it. So today the work is written as code, in a file with the name **Jenkinsfile** in the repository of the project. This is called **pipeline as code**.

### The file

```groovy
pipeline {
    agent any
    stages {
        stage('Build') {
            steps {
                echo 'Installing the packages'
                sh 'npm ci'
            }
        }
        stage('Test') {
            steps {
                sh 'npm test'
            }
        }
    }
}
```

- `pipeline` encloses everything.
- `agent any` says: any free agent will do.
- `stages` holds the large parts of the work. Each `stage` has a name that you see in the web page.
- `steps` holds the commands. `sh` runs a shell command, and `echo` writes a line to the log.

The language is **Groovy**, a relative of Java. You do not have to learn it now. The form above, with a fixed structure, is called **declarative**. There is an older form called **scripted**, which is nearly free Groovy code. Begin with declarative: it is easier to read, and Jenkins checks its structure before anything runs. Mistakes such as a missing `steps` block are reported at once.

### Creating the job

1. "New Item", a name, type "Pipeline".
2. Under "Pipeline" choose "Pipeline script from SCM". SCM means source code management.
3. Choose Git, enter the address of the repository and the branch, for example `*/main`.
4. "Script Path" stays `Jenkinsfile`.
5. Save and press "Build Now".

Jenkins fetches the repository, reads the file and runs it. The log begins with a checkout that you did not write. In a declarative pipeline from a repository, Jenkins fetches the code by itself at the beginning of each `agent`.

For a quick trial you can type the script directly into the job ("Pipeline script"). Do this only to try something.

### Reading the result

The page of the job shows one column for each stage, with its time and color. If `npm ci` fails, the stage "Build" turns red, and "Test" is not run. A failed step ends the pipeline, unless you handle the failure.

The log of a `sh` step looks like this:

```text
[Pipeline] stage
[Pipeline] { (Test)
[Pipeline] sh
+ npm test
12 passing
[Pipeline] }
[Pipeline] End of Pipeline
Finished: SUCCESS
```

The line with `+` shows the command as the shell saw it, because Jenkins starts the shell with the options `-xe`. The `e` means: stop at the first command that fails.

### Several commands in a step

Three quotation marks enclose text over several lines:

```groovy
stage('Package') {
    steps {
        sh '''
            mkdir -p dist
            tar -czf dist/shop.tar.gz src package.json
            ls -l dist
        '''
    }
}
```

Each `sh` step is a new shell. A `cd` or an `export` in one `sh` is gone in the next. Write both commands into the same step, or use `dir('web') { sh 'npm ci' }`, which runs its content in another folder.

### Keep the logic outside

A Jenkinsfile should say **what** happens in which order. **How** it happens belongs in the build tool or in scripts, such as `make test` or `./scripts/package.sh`. Then each developer can run the same command on a laptop, and moving to another CI tool later costs little.

### Help from Jenkins itself

Every pipeline job has a link "Pipeline Syntax". It opens the **Snippet Generator**. You choose a step, fill in a form, and get the line of code. The "Declarative Directive Generator" does the same for blocks such as `options`. This is faster than searching, because it knows exactly the plugins that your server has.

### Exercise

This Jenkinsfile has three mistakes. Find them:

```groovy
pipeline {
    stages {
        stage('Build') {
            sh 'cd web'
            sh 'npm ci'
        }
    }
}
```

### Solution

```groovy
pipeline {
    agent any
    stages {
        stage('Build') {
            steps {
                dir('web') {
                    sh 'npm ci'
                }
            }
        }
    }
}
```

`agent` was missing, and a declarative pipeline needs it. The steps must stand in a `steps` block. The `cd` had no effect on the second `sh`, because each one starts its own shell in the workspace.

### Key points

- A Jenkinsfile keeps the pipeline in the repository, with history and review.
- Declarative pipelines have a fixed structure: `pipeline`, `agent`, `stages`, `stage`, `steps`.
- Each `sh` is a new shell, and a failing command ends the pipeline.
- Use the Snippet Generator to find the right step.

### Questions

Question: What are the advantages of a Jenkinsfile over a job made in the web page?
Answer: The pipeline is stored with the code, so changes are reviewed, have an author and a history, and can differ between branches. If the server is lost, the pipeline is still there. It can also be copied and shared more easily.

Question: What is the difference between declarative and scripted pipelines?
Answer: Declarative has a fixed structure that Jenkins checks before the run, with ready blocks for options, conditions and actions at the end. Scripted is Groovy code inside node blocks, with all freedom and few guards. I start with declarative and use a small script block where I need logic.

Question: You run sh 'cd app' and then sh './build.sh', and the script is not found. Why?
Answer: Each sh step starts a new shell in the workspace, so the change of directory is lost. I put both commands in one step or wrap the second in dir('app').

Question: Where does the code come from if there is no checkout step in the Jenkinsfile?
Answer: In a declarative pipeline that is loaded from source control, Jenkins runs a checkout automatically when it enters an agent. It can be turned off with the option skipDefaultCheckout and called by hand with checkout scm.
