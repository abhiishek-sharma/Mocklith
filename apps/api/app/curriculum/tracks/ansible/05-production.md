---
title: Ansible in production
level: advanced
---

## Rolling updates and delegation
Forty web servers run your shop. A normal play updates all of them task by task, so for some seconds every server is stopped at the same time. And if the new version is broken, it is broken everywhere. A **rolling update** changes a few servers at a time while the others serve the users.

### serial

```yaml
- name: Update the shop in small groups
  hosts: web
  become: true
  serial:
    - 1
    - "25%"
    - "100%"
  max_fail_percentage: 0
  tasks:
    - name: Update the application
      ansible.builtin.include_role:
        name: shop
```

`serial` divides the hosts into **batches**. The complete play, with its handlers, runs for the first batch, then for the second. Here the first batch has one server, the second 10 of 40, and the third the rest. The single server is a **canary**: if something is wrong, only one server is affected.

`max_fail_percentage: 0` stops the whole play after any failure. Without it, Ansible goes on with the next batch as long as at least one host of the present batch survived. If all hosts of a batch fail, the play stops in any case.

> Some things behave differently with `serial`. `run_once` runs once per batch, not once per play. And `ansible_play_hosts` holds all active hosts of the play, while `ansible_play_batch` holds only the present batch.

### Delegation

While a server restarts, no user should be sent to it. So you must tell the load balancer first. But the play runs on the web servers. `delegate_to` runs one task on another machine, while all variables still belong to the present host:

```yaml
pre_tasks:
  - name: Take this server out of the load balancer
    ansible.builtin.command: "/usr/local/bin/pool disable {{ inventory_hostname }}"
    delegate_to: lb1.example.com
    changed_when: true

  - name: Give open requests time to finish
    ansible.builtin.pause:
      seconds: 15

roles:
  - role: shop

post_tasks:
  - name: Wait until the server answers
    ansible.builtin.uri:
      url: "http://{{ inventory_hostname }}:8080/health"
    register: health
    until: health.status == 200
    retries: 20
    delay: 3
    delegate_to: localhost

  - name: Put it back into the load balancer
    ansible.builtin.command: "/usr/local/bin/pool enable {{ inventory_hostname }}"
    delegate_to: lb1.example.com
    changed_when: true
```

Read it as a story for one server: out of the pool, wait, update, check, back into the pool. The check runs on `localhost`, the control node. So it also proves that the server can be reached over the network, not just from itself.

If the check fails, the server stays out of the pool, `max_fail_percentage` stops the play, and the other servers still run the old version. That is the best result a bad release can have.

The handler that restarts the application runs before `post_tasks`, because handlers run after each section. So the check sees the new version.

### run_once

Some steps must happen once and not per server, such as a change of the database schema:

```yaml
- name: Change the schema
  ansible.builtin.command: /srv/shop/current/bin/migrate
  run_once: true
```

It runs on the first host of the batch, and a registered result is given to all of them. With `serial`, it would run again for each batch, so do the migration in its own play before the rolling part. During the update, old and new versions run side by side. So the new schema must also work with the old version.

### throttle

`throttle: 1` on a task limits how many hosts run this one task at the same time. The rest of the play stays parallel. It fits a step that loads a shared system, such as a download from a small server.

### Long tasks: async and poll

An SSH connection that is open for an hour may break. `async` starts the task in the background on the host, and `poll` says how often Ansible asks:

```yaml
- name: Rebuild the search index
  ansible.builtin.command: /srv/shop/bin/reindex
  async: 3600
  poll: 30
```

With `poll: 0`, Ansible does not wait at all. It goes on, and you can collect the result later with `async_status` and the job id. That also lets several long tasks run at once on one host.

### Exercise

Six servers must be rebooted for a new kernel. At most two may be away at once, and the play must stop if one does not come back. Write the play. The module `ansible.builtin.reboot` waits for the host by itself.

### Solution

```yaml
- name: Reboot in pairs
  hosts: web
  become: true
  serial: 2
  max_fail_percentage: 0
  tasks:
    - name: Reboot and wait
      ansible.builtin.reboot:
        reboot_timeout: 600

    - name: Check that the application answers
      ansible.builtin.wait_for:
        port: 8080
        timeout: 120
```

There are three batches of two. If a host does not return within ten minutes, the task fails and no further batch starts.

### Key points

- `serial` runs the whole play for one batch of hosts after the other.
- `max_fail_percentage: 0` stops the update after the first failure.
- `delegate_to` runs a task on another machine with the variables of the present host.
- `run_once` is per batch when `serial` is used.
- `async` protects long tasks from broken connections.

### Questions

Question: How do you update 40 servers without an outage?
Answer: I use serial with a first batch of one, then larger ones. Each server is taken out of the load balancer with a delegated task, updated, checked over the network, and put back. max_fail_percentage of 0 stops the play at the first failure, so most servers keep the old version.

Question: What does delegate_to do, and whose variables are used?
Answer: The task runs on the machine named in delegate_to, for example the load balancer. The variables, such as inventory_hostname, still belong to the host the play is working on. That is why it can remove exactly this host from the pool.

Question: You use run_once for a migration in a play with serial. What is the problem?
Answer: run_once applies to each batch, so the migration runs several times. I put it in a separate play without serial before the rolling play, and make sure that the migration can be repeated safely.

Question: What is the difference between forks and serial?
Answer: Forks limits how many hosts Ansible works on at the same moment, but every task still reaches all hosts before the next task begins. Serial splits the hosts into groups and finishes the whole play for one group before the next starts.

## Making large runs faster
A run on five servers takes a minute. The same playbook on 300 servers takes an hour, people run it less often, and the servers drift. Most of this time is waiting, not work, so it can be removed.

### Measure first

```ini
[defaults]
callbacks_enabled = ansible.posix.profile_tasks, ansible.posix.timer
```

A **callback plugin** reacts to events of a run. `profile_tasks` prints how long each task took, with the slowest ones at the end. Do not change anything before you have seen this list. Often two tasks use most of the time.

### forks

**Forks** is the number of hosts that Ansible works on at once. The default is 5. With 300 hosts and a task of two seconds, five forks need at least 60 rounds:

```python
import math

hosts, seconds, tasks = 300, 2, 20
for forks in (5, 25, 100):
    rounds = math.ceil(hosts / forks)
    print(forks, "forks:", rounds * seconds * tasks // 60, "minutes")
```

Output:
```text
5 forks: 40 minutes
25 forks: 8 minutes
100 forks: 2 minutes
```

This is a simple estimate for equal tasks. In reality, each fork is a process on the control node and needs memory and processor time. 25 to 50 is a good start, and then look at the load of the control node.

### Pipelining and connections

Without pipelining, Ansible needs several SSH operations per task: create a folder, copy the module, run it, delete it. With **pipelining**, it sends the module through the open connection straight into Python:

```ini
[defaults]
forks = 30

[ssh_connection]
pipelining = True
ssh_args = -o ControlMaster=auto -o ControlPersist=300s
```

`ControlPersist` keeps the SSH connection open for the next tasks, so there is no new login each time. Pipelining does not work if the sudo rules of the host contain `requiretty`. Modern systems do not set it by default. It has one more advantage: no module files are written to the disk of the host.

### Facts

Collecting facts can take several seconds per host, in every play. Three steps help:

- `gather_facts: false` where no fact is used.
- `gather_subset: [min]` (on the play or on the `setup` module) for a small set.
- A **fact cache**, which keeps facts between runs:

```ini
[defaults]
gathering = smart
fact_caching = ansible.builtin.jsonfile
fact_caching_connection = .facts
fact_caching_timeout = 86400
```

With `smart`, Ansible collects facts only for hosts that are not in the cache. The price is that facts can be up to a day old. This also answers the question from the chapter on variables: with a cache, a play for `web` knows the addresses of `db`.

### Fewer and better tasks

- Give a whole list to a package module instead of a loop.
- Replace a loop of fifty `copy` tasks with one archive and `unarchive`, or with `synchronize`, which uses rsync.
- Avoid `state: latest` and a refresh of package lists in every run. Use `cache_valid_time`.
- Skip work early: one `stat` or a check of the version can decide whether a whole block is needed.

### Strategies

The **strategy** decides how the hosts move through the tasks.

| Strategy | Behavior |
|---|---|
| `linear` | default: all hosts finish a task before the next one starts |
| `free` | each host goes on as fast as it can |
| `host_pinned` | like free, but a host keeps its worker until it is done |
| `debug` | like linear, with a prompt after a failure |

`free` helps when some hosts are slow. But you may not rely on an order between hosts any more, and the output is mixed.

### When it is still slow

Ask whether every server needs the full run. Instead of installing everything on each new machine, build an image that contains the packages, and let Ansible do only the last steps. For thousands of machines, let them configure themselves: `ansible-pull` runs on each host, fetches the repository and applies it locally. Then the work is spread, but you lose the central output, so the hosts must report their results somewhere.

### Exercise

`profile_tasks` shows for 200 hosts: `Gathering Facts` 9 minutes, `Install packages` with a loop over 12 names 14 minutes, `Write configuration` 1 minute. The configuration file is the default one. What do you change, in which order?

### Solution

1. Raise `forks` from 5 to about 30. All three tasks become faster at once, because 200 hosts now need 7 rounds instead of 40.
2. Give the 12 packages as one list to the module. This replaces twelve calls of the package manager with one.
3. Turn on pipelining and a fact cache, or a smaller subset of facts.

Then measure again. The writing of the configuration needs no attention.

### Key points

- Measure with `profile_tasks` before you change something.
- The default of 5 forks is low for more than a handful of hosts.
- Pipelining and persistent connections save SSH operations for every task.
- Fact caching avoids repeated collection, but the facts can be old.
- One task with a list is much faster than a loop.

### Questions

Question: A playbook needs an hour for 300 servers. How do you make it faster?
Answer: First I measure with the profile_tasks callback. Then I raise forks, because the default of 5 means 60 rounds per task. After that I turn on pipelining, cache or limit facts, and replace loops with list arguments.

Question: What does pipelining change?
Answer: Without it, Ansible copies each module to a temporary file and runs it in further SSH operations. With pipelining, the module is sent into the Python process over the open connection. That needs fewer operations and leaves no files, but sudo must not require a terminal.

Question: What is the difference between the linear and the free strategy?
Answer: With linear, every host finishes a task before any host starts the next one. With free, each host runs through its tasks without waiting. Free is faster with uneven hosts, but tasks that depend on the order between hosts may break.

## Testing roles: lint, Molecule and pipelines
A mistake in a playbook does not break one web page. It can break every server at once. So test a role before it reaches production, in several steps from cheap to expensive.

### The steps

| Step | Finds | Time |
|---|---|---|
| `ansible-playbook --syntax-check` | broken structure, missing roles | seconds |
| `yamllint`, `ansible-lint` | bad style, risky patterns | seconds |
| Molecule in a container | tasks that fail, missing idempotence | minutes |
| `--check --diff` against test, then production | unexpected changes | minutes |
| The real run on a test system | everything else | minutes |

### ansible-lint

`ansible-lint` reads your code and compares it with known rules:

```text
risky-file-permissions: File permissions unset or incorrect.
roles/shop/tasks/main.yml:14 Task/Handler: Write the settings

no-changed-when: Commands should not change things if nothing needs doing.
roles/shop/tasks/main.yml:22 Task/Handler: Read the version
```

It has **profiles** from `min` to `production`, each stricter than the last. Start with a low one in an old project and raise it step by step. If a rule does not fit in one place, write `# noqa: no-changed-when` at the end of the line, so the exception is visible.

### Molecule

**Molecule** tests a role on a fresh, temporary machine, most often a container. A test is called a **scenario**, and lives in `molecule/default/` in the project:

```yaml
# molecule/default/converge.yml
- name: Apply the role
  hosts: all
  become: true
  roles:
    - role: shop
      vars:
        shop_version: "2.4.0"
```

```yaml
# molecule/default/verify.yml
- name: Check the result
  hosts: all
  tasks:
    - name: Ask the application
      ansible.builtin.uri:
        url: http://localhost:8080/health
        return_content: true
      register: health

    - name: Expect a healthy answer
      ansible.builtin.assert:
        that:
          - health.status == 200
          - "'ok' in health.content"
```

A file `molecule.yml` in the same folder names the containers and the test steps. Then:

```bash
molecule converge
molecule verify
molecule login
molecule test
molecule destroy
```

`converge` applies the role and leaves the container running. Use it again and again while you write. `test` runs the whole sequence: create, converge, **idempotence**, verify, destroy. The idempotence step applies the role a second time and fails if any task reports a change. That one check finds many real mistakes.

Check the result from the outside: does the port answer, does the service run after a restart? A test that only repeats the tasks, such as "the file has mode 0644", proves little.

### Limits of containers

A container is not a full server. It often has no systemd, it shares the kernel of the host, and it has no real disks or firewall. For roles that touch these, use images prepared with systemd, or virtual machines, or temporary cloud servers. Do not add `when: not in container` to every second task, because then the test checks something that never runs in production.

### A pipeline

```yaml
stages: [check, test, preview, deploy]

lint:
  stage: check
  script:
    - ansible-galaxy install -r requirements.yml
    - ansible-lint
    - ansible-playbook -i inventories/test playbooks/site.yml --syntax-check

molecule:
  stage: test
  script:
    - cd roles/shop && molecule test

preview:
  stage: preview
  script:
    - ansible-playbook -i inventories/prod playbooks/site.yml --check --diff

deploy:
  stage: deploy
  when: manual
  script:
    - ansible-playbook -i inventories/prod playbooks/site.yml
```

The syntax belongs to one build system, but the order is the same everywhere: cheap checks first, a preview that a person reads, then a release that a person starts. Only one run per environment may be active at a time, or two runs change the same servers against each other. Most build systems have a lock for this.

After a run in production, start `site.yml` once more in check mode. Zero changes means that the servers now match the code.

### Testing against several systems

If a role supports two operating systems, list both as platforms in `molecule.yml`. If nobody uses the second system, remove its support. Code that is never run is usually broken.

### Exercise

A role passes `converge`, but `molecule test` fails in the idempotence step at the task "Write the build date into the start page", which uses a template with the current time. Explain, and give a fix.

### Solution

The template gives another result in each run, so the second run reports a change. In production, the page would be rewritten and its handler would run every time. Use a value that belongs to the release and not to the run:

```yaml
- name: Write the start page
  ansible.builtin.template:
    src: index.html.j2
    dest: /srv/shop/index.html
    mode: "0644"
  vars:
    page_version: "{{ shop_version }}"
```

If the page needs a date, let the build of the application write it into a file.

### Key points

- Test from cheap to expensive: syntax, lint, Molecule, check mode, test system.
- Molecule applies a role to a fresh machine and applies it again to prove idempotence.
- Verify behavior from outside, such as an answer on a port.
- Containers cannot test everything that a real server does.
- Only one run per environment at a time.

### Questions

Question: How do you test an Ansible role?
Answer: I run ansible-lint and a syntax check, then Molecule, which creates a fresh container or virtual machine, applies the role, applies it a second time to check that nothing changes, and runs my checks. Before production, I read the output of check mode with diff.

Question: What does the idempotence step of Molecule find?
Answer: It runs the role a second time and fails if any task reports a change. That finds shell commands without changed_when, templates with changing content, and two tasks that change the same file against each other.

Question: Why can a role pass in a container and still fail on a server?
Answer: Containers usually lack systemd, their own kernel settings, real disks and firewalls. Tasks for these parts are skipped or behave differently. So I test such roles on virtual machines or on a test system as well.

## Controllers, execution environments and automation by events
As long as three people run playbooks from laptops, simple files are enough. With thirty people come new questions. Who may change production? Where are the keys? Who ran what last Tuesday? A **controller** answers them.

### What a controller adds

**AWX** is an open source web application for running Ansible. The commercial **Ansible Automation Platform** contains a supported product built on the same base. A small team can get much of this from a normal build system. The ideas are the same:

| Term in AWX | Meaning |
|---|---|
| Project | a Git repository with playbooks |
| Inventory | hosts, written by hand or loaded from a cloud |
| Credential | SSH keys, vault passwords, cloud keys, stored encrypted |
| Job template | playbook, inventory and credentials together, ready to start |
| Workflow | several templates with success and failure paths |
| Schedule | starts a template at fixed times |
| Role-based access | who may see, start or change each of these |

A person can be allowed to start the template "restart the shop" without ever seeing the SSH key. Each run is recorded with its output, its user and its version of the code. Other programs can start templates through an API.

### Execution environments

A playbook needs a version of ansible-core, collections and Python libraries. If the controller, the build server and each laptop have their own mix, a playbook works in one place and fails in another. An **execution environment** is a container image with all of them:

```yaml
# execution-environment.yml
version: 3
images:
  base_image:
    name: registry.example.com/base/ansible-python:3.13
dependencies:
  ansible_core:
    package_pip: ansible-core==2.19.4
  ansible_runner:
    package_pip: ansible-runner
  galaxy: requirements.yml
  python: requirements.txt
```

`ansible-builder build -t registry.example.com/ops/ee:12` creates the image. `ansible-navigator run site.yml --eei registry.example.com/ops/ee:12 --mode stdout` runs a playbook inside it on a laptop. The controller uses the same image. Give each image a fixed tag, and change it like any other code.

### Pull and scheduled runs

`ansible-pull` turns the direction around. It runs on the managed host, clones a repository and applies a playbook to itself:

```bash
ansible-pull -U https://git.example.com/ops/base.git -i localhost, local.yml
```

A timer starts it every 30 minutes. It suits machines that you cannot reach from outside, such as laptops, and very large numbers of servers. The price: each host needs Ansible, the repository and the secrets it uses, and you must collect the results yourself.

### Automation by events

**Event-Driven Ansible** listens to a source, such as a webhook, a message queue or an alert, and starts a playbook when a rule matches:

```yaml
- name: React to alerts
  hosts: all
  sources:
    - ansible.eda.webhook:
        host: 0.0.0.0
        port: 5000
  rules:
    - name: Clean up when a disk is almost full
      condition: event.payload.alert == "DiskAlmostFull"
      action:
        run_playbook:
          name: playbooks/cleanup.yml
```

This file is a **rulebook**. Be careful with automatic repairs. An automatic restart can hide a real fault for months. Limit how often it runs, record each run, and begin with steps that only collect information.

### Protecting the control node

The control node can become root on every server. Whoever controls it controls everything.

- Few people may log in, and production keys are not on laptops.
- Use a separate user such as `ansible` on the hosts, not a shared root login, so the logs show who acted.
- Rules for sudo that allow only some commands do not work well with Ansible, because modules run as Python programs. So protect the key instead: limit from which address it may be used, or use SSH certificates that expire after a short time.
- Keep `host_key_checking` on.
- Reviews of the playbook repository are a security control. Whoever can merge can run code as root everywhere.

### Exercise

The support team should be able to restart the application on production at night, without SSH access and without knowing any key. How do you build this with a controller, and how do you limit the risk?

### Solution

1. A playbook `restart.yml` that only restarts the application, server by server with `serial: 1`, with a health check after each.
2. A job template with this playbook, the production inventory and the stored key. Variables cannot be changed at the start, or only from a fixed list.
3. The support team gets the right to **execute** this template and nothing else.
4. Every run is recorded and sends a message to the team that owns the application, because frequent restarts point to a real fault.

### Key points

- A controller stores credentials, limits who may start what, and records each run.
- An execution environment is a container image with fixed versions of Ansible, collections and libraries.
- `ansible-pull` lets hosts configure themselves on a schedule.
- The control node and the repository need the same protection as root on all servers.

### Questions

Question: What does AWX or a similar controller give you that the command line does not?
Answer: Central storage of credentials that users can use but not read, access rights per template, schedules, an API, workflows and a record of every run. The playbooks stay the same.

Question: What is an execution environment?
Answer: It is a container image with ansible-core, collections and Python libraries in fixed versions. Laptops, pipelines and the controller run playbooks in the same image, so results do not depend on the machine.

Question: When is ansible-pull a good choice?
Answer: When hosts cannot be reached from the control node, or when there are so many that pushing takes too long. Each host fetches the repository on a timer and configures itself. I must then collect logs centrally and think about secrets on each host.

Question: Why is write access to the Ansible repository a security matter?
Answer: The playbooks run as root on all servers. Someone who can merge a change can run any command there. So the main branch is protected, changes need a review, and production runs use only reviewed code.
