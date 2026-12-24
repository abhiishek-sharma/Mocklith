---
title: Interview preparation
level: advanced
---

## Quick review and tricky questions
Jenkins comes up in interviews for DevOps, platform and backend roles. For users the questions are about pipelines. For people who run it they are about security, updates and scaling. This lesson repeats the facts in a form that you can say aloud, and shows the questions that are meant to catch you.

### The answer in one sentence

| Topic | One sentence |
|---|---|
| Jenkins | an automation server that you run yourself, extended by plugins |
| Controller | plans, stores and shows, but should not build |
| Agent | the machine that runs the steps |
| Executor | one slot for a build on a node |
| Jenkinsfile | the pipeline as code in the repository |
| Multibranch | a job for each branch and pull request, made automatically |
| Stash | files between agents within one run |
| Shared library | pipeline code for many repositories |
| JCasC | the settings of the server as YAML |
| JENKINS_HOME | the directory with everything, including the keys |

### A pipeline from memory

In many interviews you are asked to write a pipeline on a whiteboard. Practice this frame until you can write it without looking:

```groovy
pipeline {
    agent { label 'linux' }
    options { timeout(time: 20, unit: 'MINUTES') }
    stages {
        stage('Test') {
            steps { sh './scripts/test.sh' }
            post { always { junit 'reports/*.xml' } }
        }
        stage('Deploy') {
            when { branch 'main' }
            steps {
                withCredentials([string(credentialsId: 'deploy-token',
                                        variable: 'TOKEN')]) {
                    sh './scripts/deploy.sh'
                }
            }
        }
    }
    post { cleanup { deleteDir() } }
}
```

While you write, say why each part is there: the time limit against hanging, `always` for the report, `when` for the branch, and the credential only around the one command.

### Questions with a trap

**"Where does the Groovy code of a pipeline run?"** On the controller, also inside an agent block. Many people say "on the agent".

**"Is a build green if the tests failed?"** It depends. If the command returns an error, it is red. If the error is swallowed and `junit` finds failures, it is UNSTABLE.

**"Does Jenkins delete old builds?"** No, unless a build discarder is set.

**"Does Jenkins clean the workspace?"** No. This is the reason for "works only on this agent".

**"I added a parameter, but it does not appear."** The Jenkinsfile must run once first.

**"Is masking a protection?"** Only against accidents. A person who can change the pipeline can read the value.

**"`sh "echo ${PASSWORD}"` or `sh 'echo $PASSWORD'`?"** The second one, because the shell reads the variable and the value does not enter the command text.

**"Can two pipelines deploy at the same time?"** Yes, by default. `disableConcurrentBuilds` prevents it within one job, and `lock` prevents it between jobs.

**"What happens at a restart?"** Pipelines go on, and freestyle builds are lost.

### Typical exit codes

You can produce the common ones yourself and then recognize them in any log:

```bash
bash -c 'exit 3'; echo "own error: $?"
bash -c 'no-such-tool' 2>/dev/null; echo "not found: $?"
touch plain.sh; ./plain.sh 2>/dev/null; echo "not executable: $?"
bash -c 'kill -9 $$' 2>/dev/null; echo "killed: $?"
```

Output:
```text
own error: 3
not found: 127
not executable: 126
killed: 137
```

126 often means that a script was committed without the executable mark. `git update-index --chmod=+x script.sh` repairs it for everybody.

### Comparing without a religious war

You will be asked: "Jenkins or a modern service?" A good answer names both sides. For Jenkins: full control, any network, any machine, plugins for unusual tools. Against it: you maintain the server, the plugins and the security. For a service: no maintenance, close to the code, clean machines. Against it: dependence on the provider, limits for special hardware, and cost at high use. Then say what you would choose for the case at hand, and why.

### Exercise

Find six problems in this Jenkinsfile.

```groovy
pipeline {
    agent any
    environment { PASS = credentials('prod-password') }
    stages {
        stage('Test') { steps { sh 'npm install && npm test | tee out.log' } }
        stage('Approve') { steps { input 'Deploy?' } }
        stage('Deploy') { steps { sh "deploy --password ${PASS}" } }
    }
}
```

### Solution

1. The production password is visible to all stages, also to the install scripts of foreign packages.
2. The pipe through `tee` hides failed tests.
3. `input` waits while the agent is held, without a time limit and without a list of people who may answer.
4. The password is inserted by Groovy and stands on the command line.
5. The deployment runs on every branch, because there is no `when`.
6. There is no timeout, no build discarder, no test report and no clean-up. `npm ci` would also be better than `npm install`.

### Key points

- Practice writing one complete pipeline from memory and explaining each line.
- Groovy runs on the controller, builds are not deleted by default, and workspaces are not cleaned.
- Know the exit codes 126, 127 and 137.
- Compare tools by the needs of the case and name both sides.

### Questions

Question: What is the difference between a freestyle job and a pipeline?
Answer: A freestyle job is configured in the web page and consists of a list of build steps. A pipeline is code, usually in the repository, with stages, conditions, parallel work and approvals. It can be reviewed and survives a restart of the controller.

Question: A shell step fails with exit code 126. What does it mean?
Answer: The file was found but could not be executed, usually because it lacks the executable permission. I set it in Git with git update-index --chmod=+x, or start the script with bash script.sh.

Question: How can you see who deployed what and when?
Answer: With a separate deployment job whose runs have the target and the version in their names. The history shows the starter, the time and the result. An audit log records changes to the job itself.

Question: Where would you store a password that five jobs of one team need?
Answer: As a credential in the folder of this team, so that only its jobs can use it. If possible I store only the login for a secret manager there, and the pipeline fetches a short-lived password.

## Scenarios with full answers
In these questions the interviewer describes a situation. Answer in an order that calms people: first stop the damage, then find the cause, then prevent it. Ask for facts that you miss. Try your own answer before you read the text.

### Scenario 1: everything waits

*"It is ten o'clock, 80 builds are in the queue, and nothing moves."*

First look at the reason in the queue, because Jenkins names it. Suppose it says "Waiting for next available executor on linux". Then look at the executors: are they busy or offline? If they are offline, the disk of the agents may be full, or their connection may be lost after a certificate or a password changed. If they are busy, look at **what** they do. Often you find runs that hang or wait for an `input` with a reserved agent. Abort these, and the queue moves.

Afterwards: a time limit for all pipelines, approvals without an agent, an alarm for the waiting time, and agents on demand. Tell the teams early, with a sentence about what you know. People can wait better when they know that somebody is working on it.

### Scenario 2: a stolen server

*"Security says that our Jenkins was attacked last night through an old plugin."*

Take the server off the network, but do not delete it, because its data are needed for the investigation. Assume that **every** credential that Jenkins had is known to the attacker. So the list of credentials is now the work plan: replace them at their systems, in the order of their power, first the cloud and production, then the registries, then the rest. Check the logs of these systems for use since the attack.

Then the question that many forget: what did Jenkins **build** since then? Packages could contain foreign code. Compare or rebuild them on a clean system from a known commit. Build the server anew from the image and the configuration as code, not from the attacked disk. Afterwards close the causes: updates within days, no access from the internet, short-lived credentials.

### Scenario 3: slow for everybody

*"The web page needs 20 seconds. The administrators want to double the memory."*

More memory without a measurement is a guess. Take three thread dumps, look at the garbage collection and the disk. Ask what changed. Frequent findings: a job with 15,000 old builds, polling every minute for 400 jobs, a pipeline that reads log files with Groovy, or JENKINS_HOME on a slow network disk. Repair the largest one, measure, go on. If the use has really grown, divide the server by departments.

A small calculation shows why polling is a good candidate:

```python
jobs, every_minutes, seconds_each = 400, 1, 2
busy = jobs * seconds_each / (every_minutes * 60)
print(f"{busy:.1f} threads are busy all the time only with polling")
print(f"{400 * 2 / (15 * 60):.1f} with a check every 15 minutes")
```

Output:
```text
13.3 threads are busy all the time only with polling
0.9 with a check every 15 minutes
```

With webhooks the number is practically zero.

### Scenario 4: the test that lies

*"Our build is red every third time. The developers simply start it again."*

This is a problem of trust, more than of technology. Use the test reports: which tests fail and then pass on the same commit? Usually a handful of tests causes most of it. Put these into a separate stage with `catchError`, so that they stay visible but do not block, each with an owner and a date. Repair the cause: fixed waiting times, common data, dependence on the order, too little memory on the agent. In parallel, remove every global `retry` around tests. Show the rate of green runs without a code change in the team room or chat each week.

### Scenario 5: a plan for 60 teams

*"Build a CI platform with Jenkins for 60 teams. What does it look like?"*

Ask first: how many builds an hour, which languages, which rules for security, who runs it? Then describe layers:

- **Controllers**: several, each for a group of teams, all from one image with configuration as code and a fixed list of plugins.
- **Agents**: pods in Kubernetes, one for each build, with a few maintained base images. Separate agents for deployments.
- **Pipelines**: an organization folder finds all repositories with a Jenkinsfile. A shared library with versions offers steps and a standard pipeline.
- **Security**: single sign-on, a folder for each team, credentials from a secret manager, no administrator rights for teams.
- **Operation**: metrics and alarms, monthly updates first on one controller, tested restores.
- **People**: templates, a guide, one channel for questions, and an agreement about who is responsible for what.

End with the risk: such a platform needs a team that looks after it permanently. If the company does not want to pay for it, a hosted service is the more honest advice.

### Exercise

*"A release on Friday evening failed halfway. Two of five servers have the new version, and the colleague who did it cannot be reached."* Write your steps in short notes.

### Solution

1. Look at the effect: do users see errors? Check the monitoring, not the pipeline.
2. Decide the direction. If the new version on two servers causes errors, go back, because the old one is known. Otherwise a mixture for an hour may be harmless.
3. Look into the history of the deployment job for the last good version, and start the job with it. It sets all five servers to one version. If the lock of the failed run still exists, end that run first.
4. Check versions and health on all five, and also the database: did a migration run?
5. Inform the team in three sentences. Keep the log.
6. On Monday: why did the pipeline stop halfway? It should check each server and go back by itself. And why did only one person know the way?

### Key points

- Read the reason in the queue before you restart anything.
- After an attack, all credentials of Jenkins count as stolen, and its packages count as suspicious.
- Measure before you buy hardware, and repair the largest cause first.
- A platform for many teams needs layers, standards and permanent owners.

### Questions

Question: Jenkins was compromised. Why is it not enough to install the update and change the administrator password?
Answer: The attacker could read all credentials, change jobs and libraries, and put harmful code into packages that were built. So all credentials must be replaced, the server rebuilt from a clean image, and the packages of that time checked or built again.

Question: Your manager wants to restart Jenkins every morning because it gets slow. What do you answer?
Answer: A restart treats the symptom, and probably a memory leak or growing work is behind it. I would allow it as a short-term help, and look at the heap after garbage collection, thread dumps and recently changed plugins to find the cause.

Question: How do you convince a team to replace its 300 line Jenkinsfile with the shared library?
Answer: I show the advantage for them: fewer lines, faster builds, and security fixes without their work. I move one of their pipelines with them, take their special needs seriously, and leave the possibility to use single steps. A forced standard without help leads to ways around it.

Question: What would you improve first in a Jenkins that you do not know yet?
Answer: I check whether there is a tested backup, whether it can be reached from the internet, how old it is, and whether builds run on the controller. These four points decide between a bad day and a disaster. After that I look at waiting times and failure rates, which decide what the developers feel.
