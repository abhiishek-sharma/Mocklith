---
title: Running and scaling the server
level: advanced
---

## Plugins and updates
Without plugins, Jenkins can do very little. With two hundred of them, nobody dares to update it. Most stories about "Jenkins is a nightmare" are really stories about plugins without a plan.

### How plugins work

A plugin is a file with Java code that runs inside the controller, with full rights. It can depend on other plugins, so installing one may bring ten more. Each plugin has a page on the official site with its version history, its health and open security warnings. Before you install one, check:

- Is it needed, or does one line of shell do the same?
- When was the last release, and is it marked as looking for a new maintainer?
- Are there open security warnings?
- Which other plugins does it bring?

A calculation in pipelines rarely needs a plugin. Integrations with your Git platform, credentials, test reports and agents usually do.

### Why updating is necessary

Security problems in Jenkins and its plugins are published regularly, with a description of how they work. From this day on, attackers know them too. A Jenkins that nobody has updated for a year is an open door to all your source code and passwords.

There is a second reason. Small steps are easy. If you update monthly, you change a few things and know what to look at. If you wait two years, forty changes come together, and one of them breaks something.

### Update without fear

1. **Read** the changelog and the upgrade guide of the LTS version. Look for removed functions and for a new minimum version of Java.
2. **Copy**: start a test server from the backup of the real one, without connection to production systems.
3. **Update** Jenkins and the plugins there, and run some typical pipelines.
4. **Back up** the real server.
5. **Prepare** the change with "Prepare for Shutdown", so that no new builds start.
6. **Update**, watch the log during the start, and run the same typical pipelines.
7. **Way back**: the old version together with the backup. Going back only with the program, on data that the new version has already changed, may fail.

Before updating a plugin, Jenkins keeps the previous file, so a single plugin can be set back on the page "Plugins".

### Plugins as a list in Git

On a server that is managed by clicking, nobody knows why a plugin is there. With the official container image you write a file `plugins.txt`:

```text
configuration-as-code:<version>
git:<version>
workflow-aggregator:<version>
credentials-binding:<version>
junit:<version>
```

Put a real version number in place of each `<version>`. `workflow-aggregator` is the id of the plugin "Pipeline", which brings the parts for pipelines.

```dockerfile
FROM jenkins/jenkins:lts-jdk21
COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt
```

Now an update is a pull request that changes version numbers. The image is built and tested once, and then it replaces the old one. The way back is the old image, plus the old data if they were changed. In production, name an exact version of the base image and not only `lts-jdk21`.

### Too many plugins

Look at the list twice a year. The page "Plugins" shows which ones are not needed by others. Disable a plugin first, wait a month, and then remove it. Take care that no job uses it. A look for its step names through all Jenkinsfiles, for example with a code search, helps.

### A frequent problem

After an update, Jenkins starts but shows "Some plugins could not be loaded due to unsatisfied dependencies". One plugin needs a newer version of another or of Jenkins. The message names them. Update the named ones, or go back. If Jenkins does not start at all, you can disable a plugin by hand: create an empty file with its name and the ending `.jpi.disabled` in the folder `plugins`, and start again.

### Exercise

A server has 180 plugins, an 18 month old version, and no test server. Security demands an update within four weeks. Write a plan with five steps.

### Solution

1. Make a full backup and restore it on a new machine. This is now the test server, and the restore has been proven.
2. Export the list of plugins, mark what is really used, and disable the rest on the test server.
3. Update in stages on the test server: first Java if needed, then Jenkins to the next LTS versions in order, reading each upgrade guide, then the plugins. Run ten typical pipelines after each stage.
4. Write down each correction as a script or a list, and repeat the whole run once from a fresh copy, with a watch. Then you know how long the real one takes.
5. Do the real update at a quiet time, with a backup and a decision time for going back. Afterwards, put the list of plugins into Git and set a monthly date.

Until then, make sure that the server cannot be reached from the internet.

### Key points

- A plugin runs with full rights in the controller, so install few and check them first.
- Update often and in small steps, on a copy first.
- Keep the plugin list with versions in Git and build an image from it.
- The way back needs the old version and the backup of the data.

### Questions

Question: How do you update Jenkins safely?
Answer: I read the upgrade notes, restore a backup on a test server, update there and run typical pipelines. Then I take a new backup, stop new builds, update the real server and check the same pipelines. The way back is the old version together with the backup.

Question: Why are too many plugins a problem?
Answer: Each one runs with full rights in the controller, can have security holes, depends on others and must be updated. The more there are, the more likely an update breaks something, so people avoid updates and the risk grows.

Question: How do you make the plugin setup reproducible?
Answer: I list the plugins with exact versions in a file in Git and install them with the plugin tool while building a container image. Updates are pull requests, and the image is tested before it replaces the old one.

## Configuration as code and generated jobs
The server broke, and somebody asks: "Who remembers how it was configured?" With hundreds of fields in the web page, nobody does. The plugin **Configuration as Code**, short JCasC, describes the settings in a YAML file.

### The file

```yaml
jenkins:
  systemMessage: "Managed from Git. Changes made here will be lost."
  numExecutors: 0
  securityRealm:
    ldap:
      configurations:
        - server: ldaps://ldap.example.com
          rootDN: dc=example,dc=com
  authorizationStrategy:
    roleBased:
      roles:
        global:
          - name: admin
            permissions: ["Overall/Administer"]
            entries:
              - group: platform-team
          - name: reader
            permissions: ["Overall/Read"]
            entries:
              - group: developers
credentials:
  system:
    domainCredentials:
      - credentials:
          - string:
              scope: GLOBAL
              id: chat-token
              secret: ${CHAT_TOKEN}
unclassified:
  location:
    url: https://jenkins.example.com/
```

The variable `CASC_JENKINS_CONFIG` names the file or a folder. Jenkins reads it at the start. After a change you can load it again on the page "Configuration as Code" without a restart.

- `jenkins` holds the core settings, here zero executors, the login and the rights.
- `credentials` holds entries of the store.
- `unclassified` holds the settings of most plugins.

You do not have to learn the names. The page "Configuration as Code" can **export** the current settings as YAML. Use the export to look things up and copy the parts that you need. The whole export is not meant to be loaded as it is.

### Secrets

`${CHAT_TOKEN}` is replaced when the file is loaded. The value comes from an environment variable or from a file in a secret folder, for example `/run/secrets` with Docker, and there are plugins for secret managers. A real password never belongs in this YAML, because the file is in Git.

### Jobs from code

Jobs are not part of the core settings. With multibranch pipelines and organization folders you need only a few, but these few should also be code. The plugin **Job DSL** creates jobs from a description:

```groovy
folder('shop') {
    description('Team shop')
}
multibranchPipelineJob('shop/api') {
    branchSources {
        git {
            id('shop-api')
            remote('https://git.example.com/shop/api.git')
            credentialsId('git-reader')
        }
    }
    orphanedItemStrategy {
        discardOldItems { numToKeep(10) }
    }
}
```

A job that runs such scripts is called a **seed job**. It creates the others, and it can also remove those that are no longer in the script. The scripts can be put into JCasC under the key `jobs`, so that a new server creates everything at the start:

```yaml
jobs:
  - file: /var/jenkins_config/jobs.groovy
```

### The complete picture

| Part | Described by |
|---|---|
| Version of Jenkins and plugins | Dockerfile and `plugins.txt` |
| Settings, login, rights | JCasC file |
| Folders and jobs | Job DSL |
| The work itself | a Jenkinsfile in each project |
| Shared steps | shared library |
| Secret values | secret manager |

With this, a lost server is replaced within minutes, a test server is the same as the real one, and every change has an author and a review. What remains only in JENKINS_HOME is the history of the builds.

### Clicking and code do not mix

If somebody changes a setting in the web page that is also in the file, the file wins at the next start. That surprises people. Take away the right to configure from everyone except the automation, and say in the system message where the source is.

### Exercise

You start a new server from the image and the JCasC file. The log says that `CHAT_TOKEN` could not be resolved, and the server uses an empty token. What did you forget, and how do you protect yourself from silent mistakes of this kind?

### Solution

The value for the variable was not given to the new container, neither as a variable nor as a file in the secret folder. Add it in the place that starts the container. For protection, test the start in the pipeline that builds the image: start a container with sample values, ask for the page `/login`, and search the log for warnings of Configuration as Code. Fail if there are any. Such a test takes about two minutes and also finds wrong keys after a plugin update.

### Key points

- JCasC describes settings, login, rights and credentials in YAML that Jenkins loads at the start.
- Secret values come from outside through variables and never stand in the file.
- Job DSL creates folders and jobs, often through a seed job.
- With image, JCasC, Job DSL and Jenkinsfiles, a server can be rebuilt at any time.

### Questions

Question: What does Jenkins Configuration as Code do?
Answer: It describes the settings of the controller, such as security, agents, credentials and plugin options, in YAML files. Jenkins applies them at the start. The settings can be reviewed and versioned, and a new or test server can be built the same way.

Question: How do you handle secrets in the JCasC file?
Answer: The file contains only placeholders such as ${TOKEN}. The values come from environment variables, mounted secret files or a secret manager when the file is loaded. So the file can be in Git without a risk.

Question: What is a seed job?
Answer: A job that runs Job DSL scripts and creates or changes other jobs from them. So the list of jobs is in Git too. With multibranch pipelines and organization folders, the scripts stay short.

Question: Somebody changed a setting in the web page, and it was gone after the restart. Why?
Answer: The setting is managed by Configuration as Code, and the file is applied again at each start. The change must be made in the file. To avoid confusion, only the automation should have the right to configure the server.

## Securing Jenkins
Jenkins has the source code of all projects, the passwords for all systems, and the power to run commands on many machines. For an attacker there is hardly a better target. This lesson gives you the measures in the order of their effect.

### 1. Who can reach it

Do not put Jenkins on the open internet. Place it behind a VPN or a proxy with login. If webhooks from an outside platform must arrive, let only their path through, or use a small relay. Use HTTPS, usually with a proxy such as nginx in front, and set the "Jenkins URL" to the HTTPS address.

### 2. Who can log in

"Security" has two separate questions. The **security realm** says who you are: users in Jenkins, LDAP, or single sign-on through SAML or OpenID Connect. Use the central login of the company, so that a person who leaves loses the access. The **authorization** says what you may do:

| Strategy | Use |
|---|---|
| Anyone can do anything | never |
| Logged-in users can do anything | only for a private test |
| Matrix-based | small teams |
| Project-based matrix | rights for each folder or job |
| Role-based (plugin) | larger companies, roles for groups and folders |

Give rights to groups and not to persons. Developers of a team get `Read`, `Build` and `Cancel` in their folder. The right `Job/Configure` is strong, because whoever can change a job can use its credentials. `Overall/Administer` is for very few.

### 3. Where builds run

- Zero executors on the controller.
- Agents that are thrown away after each build, for example containers.
- Separate agents for deployments, with labels that only certain folders may use.
- Agents without access to the network of the controller, except for the connection itself.

### 4. What pipelines may do

Three facts belong together:

- A Jenkinsfile runs in the sandbox, but a global trusted library does not.
- Anyone who can push to a repository can change its Jenkinsfile, and so use every credential that this job can see.
- For pull requests from strangers, the setting "Trust" of the branch source decides whose Jenkinsfile is used. It does not make the code of the pull request harmless.

So put important credentials into folders whose repositories are protected by reviews. Keep the page "In-process Script Approval" almost empty.

### 5. Credentials

Store them in folders, replace them regularly, prefer short-lived ones, and look at who uses what. The credentials plugin shows the last use of an entry. Delete what nobody uses.

### 6. Updates

Security warnings appear in "Manage Jenkins" as a red or yellow note. Also subscribe to the mailing list for security advisories of the project. Plan a way to install an urgent update within a day.

### 7. The script console

"Script Console" under "Manage Jenkins" runs any Groovy code with full rights on the controller. With a few lines, an administrator can print all passwords. This is a useful tool for repairs, and it shows what the administrator right really means. A similar page exists for each agent.

### Two protections that people switch off by mistake

**CSRF protection** demands an extra value, called a crumb, for requests from a browser. When a script gets the error "No valid crumb was included in the request", some people turn the protection off. The right answer is a personal **API token** in place of the password, because requests with a token need no crumb.

**Content security**: Jenkins limits what archived HTML reports may do, so reports can look plain, without scripts. Do not remove the limit for the whole server. Set a separate "Resource Root URL", so that such files come from another address.

### Traces

The plugin Audit Trail writes down who changed which setting and who started which job. Send this and the normal logs to a central place, where a person with administrator rights on Jenkins cannot delete them.

### Exercise

You take over a Jenkins with these facts: "Logged-in users can do anything", 90 users with local passwords, all credentials global, builds on the controller, reachable from the internet. You have one week. In which order do you act?

### Solution

Day one: remove it from the internet, install the open security updates, and make a backup. Day two: connect an agent and set the executors of the controller to zero. Day three: connect the central login and give rights by group, with few administrators. Days four and five: create folders for the teams, move credentials into them, and **replace** all important passwords at their systems. Moving is not enough, because until now everyone could have read them. After that come configuration as code, agents for one build only, and the audit log. The order follows one question: what could a stranger do today?

### Key points

- Keep Jenkins off the open internet, and use central login with rights for groups.
- Whoever can change a pipeline can use its credentials, so protect repositories and folders.
- No builds on the controller, and agents that live for one build.
- Install security updates quickly, and use API tokens instead of switching off CSRF protection.

### Questions

Question: How do you secure a Jenkins server?
Answer: I limit the network access and use HTTPS, connect single sign-on, and give rights through roles and folders. Builds run only on separate, short-lived agents. Credentials are stored in folders and replaced regularly. Jenkins and its plugins are updated quickly, trusted libraries are reviewed, and an audit log is sent to another system.

Question: A developer has only the right to change a Jenkinsfile. Why can that still be dangerous?
Answer: The pipeline can use every credential that is visible to its job and can run commands on the agents. A changed file could print or send away a deployment password. So the credentials must be limited to the folder, and the branch must need a review.

Question: A script gets the error "No valid crumb". What do you do?
Answer: I use a personal API token for the login instead of the password, because requests with a token need no crumb. I do not disable the CSRF protection, because it protects logged-in users from requests that foreign web pages send in their name.

Question: What can someone with administrator rights in Jenkins do?
Answer: Everything on the controller. The script console runs any Groovy code, so an administrator can read and decrypt all credentials, change users and reach all agents. This is why the role is given to very few people.

## Scaling and agents on Kubernetes
In the morning 60 builds wait, and at night ten agents have nothing to do. And the web page gets slower every month. These are two different problems: too little capacity for builds, and a controller with too much work.

### More builds: agents on demand

Permanent agents have to be cared for, and their number is always wrong. Better are agents that are created for a build and removed afterwards. Plugins exist for the large clouds, for Docker and for **Kubernetes**. With Kubernetes, each build gets its own pod:

```groovy
pipeline {
    agent {
        kubernetes {
            defaultContainer 'node'
            yaml '''
                apiVersion: v1
                kind: Pod
                spec:
                  containers:
                    - name: node
                      image: node:24
                      command: ["sleep"]
                      args: ["infinity"]
                      resources:
                        requests:
                          cpu: "1"
                          memory: 2Gi
                        limits:
                          memory: 2Gi
                    - name: db
                      image: postgres:17
                      env:
                        - name: POSTGRES_PASSWORD
                          value: test
            '''
        }
    }
    stages {
        stage('Test') {
            steps {
                sh 'npm ci && npm test'
            }
        }
    }
}
```

The plugin adds one more container, `jnlp`, which holds the agent program and connects to the controller. All containers of the pod share the workspace and the network, so the tests reach the database at `localhost:5432`. The command `sleep infinity` keeps the container `node` alive, because it would otherwise end at once. `defaultContainer` says where `sh` runs. With `container('db') { sh '...' }` you choose another one.

What to watch:

- **Requests and limits**: without them, too many pods land on one machine. With a limit that is too low, the process is killed with exit code 137.
- **Start time**: pulling large images takes long. Keep them small and near the cluster.
- **Caches**: each pod starts empty. Use a volume or a proxy for packages in the cluster.
- **Building images**: Docker in a pod needs a privileged container. Prefer builders without a daemon.

### The controller at its limit

There is only one controller. In the open source version you cannot place two active ones side by side for the same JENKINS_HOME. So first take work off it:

1. No builds, and no heavy Groovy code on it.
2. Webhooks instead of polling, and fewer automatic scans of the repositories.
3. Delete old builds. Thousands of runs in a job make the start and the pages slow.
4. A fast disk for JENKINS_HOME. Pipelines write many small files. Network file systems are a frequent cause of slowness.
5. Enough memory for Java, set with `-Xmx`, and a look at the garbage collection. Very large values without measuring do not help.
6. Lower the durability for test pipelines, and archive less.

### More than one controller

If this is not enough, or if several departments disturb each other, divide: one controller for each area. This also limits the damage: an update, a mistake or an attack hits only one part. The price is more servers to maintain. It works only with images, configuration as code and a common library, so that ten controllers are not ten different worlds.

### How many executors do you need?

Think of a simple calculation. If builds take 12 minutes and 30 arrive in an hour, then 30 times 12 is 360 minutes of work in each hour. One executor delivers 60, so you need at least 6. With exactly 6, however, the queue grows with every small variation, because nothing is free for a peak. Plan for about 70 percent use:

```python
from math import ceil


def executors(builds_per_hour, minutes, target_use=0.7):
    return ceil(builds_per_hour * minutes / 60 / target_use)


print(executors(30, 12))
print(executors(90, 12))
print(executors(90, 6))
```

Output:
```text
9
26
13
```

The last line shows the other way: builds that take half the time need half the machines. Before you buy more, look at what makes builds slow.

### Is a highly available Jenkins possible?

Not in the sense of two active servers. You can keep the time without service short: a controller in a container on Kubernetes or a virtual machine, with its disk stored separately, is restarted automatically and continues the pipelines. This takes a few minutes. For most teams that is enough. Commercial products offer more.

### Exercise

A pod is started for each build, and builds now take 4 minutes longer than on the old permanent agent. The log shows 90 seconds for pulling the image and 150 seconds for `npm ci`. Give a measure for each.

### Solution

For the image: use a smaller one, store it in a registry in the same network, and load it on the machines in advance, for example with a DaemonSet that keeps it there. For the packages: a proxy registry in the cluster, so that downloads do not leave the network, or a volume with the npm cache. Avoid a common volume for `node_modules` itself, because parallel builds would write into it at the same time.

### Key points

- Create agents on demand, one for each build, for example as pods.
- In a pod, all containers share network and workspace, and `sh` runs in the default container.
- Relieve the controller: no builds, few plugins, webhooks, short history, a fast disk.
- Beyond that, divide by teams into several controllers with the same code.

### Questions

Question: How does the Kubernetes plugin run a build?
Answer: It creates a pod for the build. One container holds the agent program and connects to the controller, and others hold the tools named in the pipeline. They share the workspace and the network. After the build the pod is deleted, so the next one starts clean.

Question: The Jenkins web page is slow, although the agents are bored. What do you check?
Answer: The controller itself: executors on it, disk speed, memory and garbage collection, jobs with thousands of old builds, polling, large logs or Groovy code that processes data, and plugins. A thread dump shows what it is busy with.

Question: Can you run two Jenkins controllers for high availability?
Answer: Not two active ones on the same home directory in the open source version. I shorten the outage with a quick automatic restart on separately stored data, since pipelines continue afterwards, and I split the load over several independent controllers by team.

Question: How do you estimate the number of executors?
Answer: I multiply the builds per hour at the peak by their average minutes and divide by 60. This is the minimum. I add a reserve, so that they are used at about 70 percent, and compare with the measured waiting time. Making builds faster reduces the number as well.

## Backup, monitoring and troubleshooting
The disk of the controller fails on a Monday morning. If you have a backup that was never tested, you do not know whether you have a backup. This lesson covers the work that keeps Jenkins alive.

### What to save

Everything is in JENKINS_HOME, but not everything is equally important:

| Path | Content | Save it? |
|---|---|---|
| `config.xml` and other `*.xml` | settings of the server | yes |
| `secrets/` | the keys for all credentials | yes, separately protected |
| `credentials.xml` | encrypted global credentials | yes |
| `users/` | users and their tokens | yes |
| `jobs/*/config.xml` | configuration of the jobs, folders with credentials | yes |
| `jobs/*/builds/` | history and artifacts, very large | if the history matters |
| `plugins/` | plugin files | yes, or a list with versions |
| `workspace/`, `caches/`, `war/` | can be made again | no |

The most frequent mistake: `credentials.xml` is there, but `secrets/` is missing. The credentials then cannot be decrypted and are worthless. On the other hand, a thief with both has all passwords. So encrypt the backup, and store `secrets/` in another place if you can.

```bash
backup() {
  tar --create --gzip --file "$2" --directory "$1" \
    --exclude='./workspace' --exclude='./caches' --exclude='./war' \
    --exclude='./jobs/*/builds' .
}

mkdir -p home/secrets home/jobs/shop/builds/1 home/workspace/shop
touch home/config.xml home/secrets/master.key home/jobs/shop/config.xml
touch home/jobs/shop/builds/1/log home/workspace/shop/app.js
backup home jenkins.tar.gz
tar --list --file jenkins.tar.gz | grep -v '/$' | sort
```

Output:
```text
./config.xml
./jobs/shop/config.xml
./secrets/master.key
```

Jenkins writes while you copy. A snapshot of the disk is best, because it shows one moment. Otherwise copy at a quiet time.

### Test the restore

Once in three months, start a new server from the backup, in a network without access to production. Block outgoing connections, or the copy will start jobs and deployments. Check that the jobs are there and that **a credential works**. Measure the time. This is your honest answer to "how long are we without Jenkins?".

### Watching the server

The plugin Prometheus metrics offers values that a monitoring system can read. Good signals:

- **length of the queue** and waiting time: too few agents
- **free disk space** of the controller, with an alarm at 20 percent
- **memory after a garbage collection**: if this value keeps rising, memory is leaking
- **agents that are offline**
- **share of failed builds** over all jobs: a sudden rise points to a common cause, such as the network or a certificate

From outside, test regularly that `/login` answers.

### Typical problems

**The disk is full.** Jenkins can then no longer save its state, and builds fail in strange ways. Find the large folders:

```bash
du --max-depth=2 --human-readable "$JENKINS_HOME/jobs" | sort -rh | head
```

Delete old builds through Jenkins and not by hand, and set a `buildDiscarder` for all jobs.

**Jenkins does not start.** Read the log: `journalctl -u jenkins` or `docker logs jenkins`. The first stack trace usually names a plugin or a broken XML file. Disable the plugin with a `.jpi.disabled` file, or restore the XML file from the backup.

**Nobody can log in**, for example after a mistake in the security settings. With access to the disk, stop Jenkins, set `<useSecurity>false</useSecurity>` in `config.xml`, start it with the network closed, repair the settings and turn security on again at once.

**Jenkins hangs.** Make a thread dump at `/threadDump`, or with `jstack` on the machine. Several dumps, some seconds apart, show which threads do not move. If memory is the problem, `OutOfMemoryError` is in the log.

### Restarting without harm

`/quietDown` stops new builds from starting. `/safeRestart` waits for running builds and then restarts. Pipelines would even survive a normal restart, but freestyle jobs would not.

### Exercise

After a disk failure you restore the backup. All jobs are there, but each pipeline fails with an error about credentials, and in the settings all password fields seem empty. What is missing? What do you do now, and what do you change?

### Solution

The keys from the folder `secrets/` are missing or do not belong to this backup. Without them the credentials cannot be decrypted. If an older backup or a snapshot has the folder, take it from there, because the keys rarely change. If not, all credentials must be created anew at their systems and entered again. Then change three things: include `secrets/` in the backup, protected separately. Test the restore with a pipeline that uses a credential. And move credentials to a secret manager, so that Jenkins needs only one.

### Key points

- Save the configuration, the jobs and above all `secrets/`, and leave out workspaces and caches.
- A backup counts only after a tested restore, including a credential that works.
- Watch the queue, the disk, the memory and offline agents.
- Know the way back in: disable a plugin by file, and repair `config.xml` on the disk.

### Questions

Question: What must a Jenkins backup contain?
Answer: The XML configuration, the jobs, users, plugins or their list, the credentials and the folder secrets with the encryption keys. Workspaces and caches can be left out. Build history is optional. The backup must be encrypted, because credentials and keys together reveal all passwords.

Question: You restored a server, but no credential works. What happened?
Answer: The secrets directory with the keys was not part of the backup, or comes from another installation. The credentials are stored encrypted and cannot be read without these keys. A test of the restore would have shown it.

Question: Jenkins does not start after a plugin update. What do you do?
Answer: I read the log and look for the plugin in the first error. I disable it with an empty file ending in .jpi.disabled in the plugins folder, or put back the previous version, and start again. If more is broken, I restore the version and the data from before the update.

Question: Which metrics tell you that Jenkins needs attention?
Answer: Queue length and waiting time, free disk space, heap use after garbage collection, response time of the web page, offline agents, and the overall failure rate. A trend is more useful than a single value, for example disk space that shrinks by two percent each week.
