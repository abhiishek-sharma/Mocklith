---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Interviews about Ansible usually follow a pattern: some definitions, then details that show practice, then a scenario. This lesson repeats the core in a form that you can read in ten minutes, and collects the details that people get wrong.

### The core in ten sentences

1. Ansible connects over SSH, needs no agent, and pushes changes when you start it.
2. The inventory lists hosts and groups, and plugins can build it from a cloud.
3. A play connects hosts with tasks, and each task calls a module.
4. Modules describe a state, so a second run changes nothing.
5. `command` and `shell` are the exception and need `creates` or `changed_when`.
6. Handlers run once, at the end of a section, and only after a change.
7. Role defaults are the weakest variables, and `-e` is the strongest.
8. Roles package one job, and collections package roles, modules and plugins.
9. Vault encrypts files at rest, and `no_log` protects the output.
10. `serial` updates in batches, and `forks` sets how many hosts run at once.

### Pairs that interviewers compare

| Pair | Difference |
|---|---|
| `command` and `shell` | direct start, or through a shell with pipes and variables |
| `copy` and `template` | as it is, or with variables filled in |
| `import_*` and `include_*` | before the run, or during it |
| `defaults` and `vars` in a role | weakest, or stronger than the inventory |
| `forks` and `serial` | hosts at once per task, or hosts per batch for the whole play |
| `failed` and `unreachable` | the module reported an error, or no connection |
| `vars` and `set_fact` | evaluated at each use, or once and kept for the host |
| lookup and `slurp` | reads on the control node, or on the host |
| `started` and `restarted` | only if not running, or in every run |
| `ignore_errors` and `failed_when` | hide every failure, or define what a failure is |

### Facts that surprise people

- A handler whose play fails later does not run, and the next run does not notify it again.
- Removing a task from a playbook removes nothing from the servers.
- A file in `group_vars` with a wrong name gives no message.
- `run_once` with `serial` runs once per batch.
- `when` on `import_tasks` is checked again for each task inside.
- Variables of one role are visible in the next role of the same play.
- `rescue` makes a failed host look healthy, unless it ends with `fail`.
- A tag on `include_tasks` does not reach the tasks inside.
- Ansible uses one `ansible.cfg` only and does not combine several.
- `-e debug=false` is the text "false".
- `register` on a skipped task still defines the variable.
- Check mode skips `command` and `shell` tasks, so later tasks may fail in the rehearsal.

### Reading code in an interview

You may be shown a task and asked what is wrong. Look for these points in this order: Is it idempotent? Can it leak a secret? What happens on the second run after a failure? What if a variable is empty? Is the module the right one? Try it with this one:

```yaml
- name: Update app
  shell: |
    cd {{ app_dir }}
    rm -rf *
    curl http://builds.example.com/app.tar.gz | tar xz
    systemctl restart app
  ignore_errors: true
```

A strong answer lists the problems with their effect:

- It runs in every run, and restarts the application each time.
- If `app_dir` is empty, `cd` goes to the home folder, and `rm -rf *` deletes it. If the folder does not exist, `cd` fails, but the script goes on and deletes what is in the present folder.
- If the download fails, the application is already gone.
- The download uses no encryption and no checksum, and no version is named.
- `ignore_errors` hides all of this.

Then say how you would build it: a release folder per version, `get_url` with a checksum, `unarchive`, a link, and a handler for the restart.

### Exercise

Answer in three sentences each: What is idempotence, and how do you prove it? What happens if one of ten hosts fails? How do you keep a password out of the repository and out of the log?

### Solution

Idempotence means that a repeated run changes nothing once the state is right. I prove it by running the playbook a second time and expecting `changed=0`, and Molecule does this automatically. Tasks with `command` need extra settings for it.

The failed host gets no further tasks in this play, and the other nine continue. The exit code is not zero, so a pipeline stops. With `any_errors_fatal` or `max_fail_percentage` I can stop all of them.

The password is in a file encrypted with Vault, or it is read from a secret manager at run time. The tasks that use it have `no_log: true`, and the file on the server has a strict owner and mode. The password for Vault itself is in the secret store of the pipeline.

### Key points

- Learn the pairs, because most short questions compare two similar things.
- For each feature, know one case where it goes wrong.
- When you read code, ask first about the second run, then about failures and secrets.
- Name the effect of a mistake, not just the rule that it breaks.

### Questions

Question: Is Ansible declarative or procedural?
Answer: It is a mix. Modules are declarative, because they describe a state. A playbook is procedural, because tasks run in the order in which they are written. That order is useful for operations such as rolling updates.

Question: What are the disadvantages of Ansible?
Answer: It has no record of what it created, so removing code does not remove things. Runs over many hosts can be slow, and manual changes stay until the next run. Complex logic in YAML gets hard to read. Tests need extra tools such as Molecule.

Question: How is Ansible different from Puppet or Chef?
Answer: Ansible needs no agent and pushes over SSH, with tasks in YAML that run in order. The other two normally use an agent that pulls its configuration regularly, so they correct manual changes by themselves. Ansible is easier to start with and strong at processes over several machines.

Question: Do you need Ansible if everything runs in containers?
Answer: Much less. The image replaces most configuration of servers, and the orchestrator restarts and updates the applications. Ansible is still useful for the hosts below, for network devices, for old systems and for processes with several steps.

## Scenario questions with full answers
The second half of an interview is often a story: "You are responsible for 200 servers, and ...". There is no single right answer. The interviewer wants to see an order in your thinking, a view of the risks, and practice.

### How to answer

1. Ask one or two short questions about size, limits and what exists.
2. Give the simple solution first.
3. Name what can go wrong, and how you would notice it.
4. Say how you would come back if it fails.

### Scenario: a critical security update

"A library on 200 servers has a serious hole. The update needs a restart of the applications. You have today."

A strong answer: "First I need to know which servers are affected. An ad hoc command or a small playbook collects the installed version from all hosts, and I save the list. I write a playbook that installs the fixed version and restarts what uses the library. I test it on the test system, then on one production server, and look at the metrics. After that I run it with `serial` of 10 percent, with a health check after each batch and `max_fail_percentage: 0`. Clusters such as the database get their own play with one member at a time, replicas first. In the end I run the collecting playbook again to prove that no old version is left, and I list the hosts that were unreachable, because these are easy to forget. Later I add the version to the base role, so new servers get it."

The points that many candidates miss are the proof at the end and the unreachable hosts.

### Scenario: servers that somebody configured by hand

"You take over 30 servers without any automation. How do you start?"

"I do not start by applying a big playbook. I begin with read access: an inventory, and facts from all hosts. Then I compare groups of similar servers, for example their package lists and main configuration files with `fetch`. I pick the area with the least risk, such as users and SSH keys, write a role that describes the **present** state, and run it with `--check --diff` until it shows no change. Now the role is right, and applying it is harmless. I continue area by area. Differences between servers become visible in this way, and the owners decide which version is right. For the most important application, I prefer to build a new server from the roles and move the traffic to it, because that proves that the description is complete."

### Scenario: the playbook that destroyed the configuration

"A colleague ran the wrong playbook, and the configuration of all load balancers was overwritten. Go through the first hour, and then the next week."

"First the service: is traffic flowing? The old configuration is in Git, so I run the right playbook, first on one load balancer, check it, and then the others. If it is not in Git, I look at the backup files. The `template` and `copy` modules can keep one with `backup: true`. When users are served again, I write down the times and what happened.

In the week after, I ask why this was possible, not who did it. Likely improvements: separate inventories for test and production, production runs only from the pipeline with an approval, a check run whose output a second person reads, `serial: 1` for load balancers, and `validate` so that a broken file is never activated."

### Scenario: it is too slow

"The nightly run takes six hours and still runs when people arrive."

"I measure with `profile_tasks`. I expect too few forks, facts collected in each play, loops over packages, and hosts that time out because they do not exist any more. I would clean the inventory, raise forks to 30 or more, use pipelining and a fact cache, and give lists to the package module. If one role is needed only on a few hosts, I limit it by group. If it is still too slow, I ask whether the full run is needed every night, or whether base images would take away most of the work."

### Scenario: design for a new team

"Twelve developers should be able to release their services themselves. Design it."

"One repository holds the shared roles as a collection with version numbers. Each team has a small repository with its playbook and variables and names the version of the collection. Pipelines run lint and Molecule, then the test environment, then production after an approval. The controller or the build system holds the keys. A developer may start the release of their own service and nothing else. Every run is recorded and posted to the channel of the team. The platform team owns the base role and reviews changes to it. I would write one good example service, because people copy what exists."

### Exercise

Practice this one aloud for five minutes, then compare: "You must change the port of SSH from 22 to 2222 on 100 servers with Ansible, without losing access."

### Solution

The danger is that Ansible uses the connection which it changes. A safe way has separate steps:

1. Open port 2222 in the firewall, and keep 22 open.
2. Let SSH listen on both ports: two `Port` lines in its configuration, with `validate`, then a reload by a handler. Existing connections survive a reload.
3. Check from the control node that port 2222 answers, with `wait_for` delegated to `localhost`.
4. Change `ansible_port` to 2222 in the inventory, and run the ping module on all hosts.
5. Only when all hosts answer, remove port 22 from SSH and from the firewall.

Try it on one host first, then in batches with `serial`. Hosts that were unreachable in step 4 must be repaired before step 5. On systems with SELinux, the new port must be allowed there too. In the end, mention that a different port reduces noise in the logs but is no real protection. Keys without passwords matter much more.

### Key points

- Give the simple solution, then its risks, then the way back.
- Start work on unknown servers by describing the present state until check mode shows no change.
- After a wide change, prove the result and look for hosts that were unreachable.
- After an accident, ask why it was possible.
- A change to the connection itself needs an overlap of the old and the new way.

### Questions

Question: You inherit servers that were set up by hand. What is your first step with Ansible?
Answer: I collect facts and configuration files without changing anything. Then I write roles that describe the present state for one area at a time and run them in check mode until they report no difference. Only then do I apply them.

Question: How do you prove that a security fix is on all 200 servers?
Answer: I run a playbook that reads the installed version on every host and compares it with the fixed one. The report also lists unreachable hosts and hosts missing from the inventory, because those are the likely gaps. I also check that the services were restarted, since old code can stay in memory.

Question: Would you let Ansible run automatically every hour against production?
Answer: Only after the roles have proved that they are idempotent and that their handlers restart services in small groups. I would begin with an hourly or nightly check run that reports drift. Automatic correction can follow for simple areas such as users and SSH settings.

Question: How do you change something that could cut off your own access, such as firewall or SSH settings?
Answer: I add the new way before I remove the old one, check the new way from the control node, and work on one host first. For risky changes, a timer on the host undoes the change unless I cancel it. A console of the cloud or the data center is my last way back.
