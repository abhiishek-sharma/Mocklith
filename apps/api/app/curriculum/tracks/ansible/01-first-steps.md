---
title: First steps with Ansible
level: basic
---

## What Ansible does and how a run works
You have ten servers. Each needs the same packages, the same users, the same configuration files and the same running services. You could log in to each one and type the commands. After a month, nobody knows which server got which change, and a new server takes a day. A shell script helps a little, but most scripts work only on a fresh machine. Run them twice, and lines are added twice or commands fail.

**Ansible** solves this. You describe the state that you want in text files, and Ansible connects to the servers and changes only what differs from that description. The files live in Git, so every change has an author, a reason and a review. This way of working is called **configuration management**.

### The parts

- The **control node** is the machine where Ansible is installed and where you start it: your laptop or a build server. It runs Linux or macOS. On Windows you use the Windows Subsystem for Linux.
- A **managed node**, also called a host, is a server that Ansible configures.
- The **inventory** is the list of managed nodes, arranged in groups.
- A **module** is a small program that does one kind of work, such as installing a package or writing a file.
- A **task** calls one module with arguments.
- A **playbook** is a file that says which tasks run on which hosts.

### What happens in a run

1. You start `ansible-playbook` on the control node.
2. Ansible reads the inventory and the playbook, and works out which hosts are meant.
3. It opens SSH connections to several hosts at the same time.
4. For each task, it sends the module and its arguments to each host and runs it there, normally with Python.
5. The module checks the present state, changes it if needed, and answers with a small JSON document.
6. Ansible shows the result, removes the temporary files, and goes on with the next task.

Nothing stays behind on the server. There is no **agent**, which would be a program that runs there all the time. A Linux server needs only an SSH service, a login and Python. So you can manage a server the minute it exists, and there is no extra service to update or protect.

### Push, not pull

Ansible works by **push**: changes happen when you run it. Some other tools install an agent that pulls its configuration every half hour and repairs manual changes. With Ansible, a manual change stays on the server until the next run. If you need regular correction, you must start the runs on a schedule.

### State instead of steps

Compare two ways to say the same thing:

```bash
useradd deploy
mkdir /srv/app
chown deploy /srv/app
```

```yaml
- name: Create the deploy user
  ansible.builtin.user:
    name: deploy
    state: present

- name: Create the application folder
  ansible.builtin.file:
    path: /srv/app
    state: directory
    owner: deploy
```

The first says what to do. On a second run, `useradd` fails because the user exists. The second says what should be true. On a second run, Ansible finds that everything is right and does nothing. A task that you can repeat without a further effect is **idempotent**, a word you will meet in every interview about Ansible.

The order still matters. Ansible runs the tasks from top to bottom, so the user must come before the folder that belongs to it.

### Where Ansible fits

| Job | Usual tool |
|---|---|
| Create servers, networks and databases in a cloud | Terraform or a similar tool |
| Configure what runs inside the servers | Ansible |
| Run containers on many machines | Kubernetes |
| Build a machine image in advance | Packer, often with Ansible inside |

The borders are soft. Ansible has modules that create cloud servers, but it does not keep a record of what it created, as Terraform does with its state file. So removing something from a playbook does not remove it from the cloud. Ansible is also good at tasks that are no configuration at all, such as updating a cluster in the right order or restarting an application on fifty machines.

If your whole system runs in containers on a managed platform, you may need little Ansible. It is strongest where there are real or virtual machines, network devices, and processes with many steps.

### Exercise

A colleague deletes a task that installs the package `telnet` from a playbook, runs the playbook, and expects that the package disappears from the servers. What happens, and what should the colleague write?

### Solution

The package stays. Ansible does only what the tasks say, and no task mentions `telnet` now. To remove it, keep a task that describes the absence:

```yaml
- name: Remove telnet
  ansible.builtin.package:
    name: telnet
    state: absent
```

After it has run on all servers, the task can be deleted.

### Key points

- Ansible describes the wanted state in files and changes only what differs.
- It needs no agent: SSH and Python are enough on a Linux host.
- It pushes changes when you run it, so manual changes stay until the next run.
- Removing a task does not undo what it did.

### Questions

Question: What does agentless mean, and what are its advantages?
Answer: The managed servers run no special Ansible service. Ansible connects over SSH, runs a small module with the Python on the server, and removes it. So new servers can be managed at once, and there is no agent to install, update or secure.

Question: What is the difference between the push and the pull model?
Answer: With push, the control node connects to the servers and applies changes when somebody starts a run. With pull, an agent on each server fetches its configuration regularly. Pull corrects manual changes by itself, while push gives you direct control over when and in which order things happen.

Question: How do Ansible and Terraform differ?
Answer: Terraform creates and removes infrastructure and keeps a state file of what it owns, so it can delete things that you remove from the code. Ansible configures the inside of machines step by step and keeps no such state. Many teams create servers with Terraform and configure them with Ansible.

## Installing Ansible and running a first command
Before you write a playbook, you want proof that Ansible reaches your servers. This lesson installs it, prepares the login and runs single commands.

### Installing

Ansible is a Python program. There are two packages. **ansible-core** holds the engine and a small set of modules, the collection `ansible.builtin`. The package **ansible** contains ansible-core plus a large set of collections made by the community. Start with the large one. Teams that want exact control often install ansible-core and only the collections that they need.

```bash
pipx install --include-deps ansible
ansible --version
```

`pipx` installs a Python program into its own environment, so it does not disturb other Python packages. `ansible --version` also prints which configuration file and which Python it uses. That is the first thing to read when it behaves differently on two machines.

### Preparing a server

You need a login over SSH with a key, and a user that may become root with `sudo`:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/ansible
ssh-copy-id -i ~/.ssh/ansible.pub admin@web1.example.com
ssh -i ~/.ssh/ansible admin@web1.example.com 'python3 --version'
```

If the last command works without asking for a password, Ansible will work too. When something fails later, this same test tells you whether the problem is SSH or Ansible.

### A project folder

Create a folder with two files. The inventory lists the servers:

```ini
# inventory.ini
[web]
web1.example.com
web2.example.com

[db]
db1.example.com
```

`ansible.cfg` holds the settings of the project:

```ini
[defaults]
inventory = inventory.ini
remote_user = admin
private_key_file = ~/.ssh/ansible
```

Ansible uses the first configuration file that it finds, in this order: the path in the variable `ANSIBLE_CONFIG`, `ansible.cfg` in the current folder, `~/.ansible.cfg`, and `/etc/ansible/ansible.cfg`. It does not merge them. So run Ansible from the project folder. For safety, it ignores an `ansible.cfg` in a folder that every user may write to.

### The first command

```bash
ansible all -m ansible.builtin.ping
```

```text
web1.example.com | SUCCESS => {
    "changed": false,
    "ping": "pong"
}
```

This module has nothing to do with the network command `ping`. It logs in, runs Python, and answers `pong`. So a success proves that SSH, the login and Python all work.

A single command like this is an **ad hoc command**. Its form is `ansible <pattern> -m <module> -a "<arguments>"`. The **pattern** says which hosts are meant.

```bash
ansible web -m ansible.builtin.command -a "uptime"
ansible db -b -m ansible.builtin.package -a "name=chrony state=present"
ansible web -b -m ansible.builtin.service -a "name=nginx state=restarted"
ansible web1.example.com -m ansible.builtin.setup -a "filter=ansible_distribution*"
```

`-b` means **become**: run with higher rights, normally as root with sudo. The last command shows **facts**, which are details that Ansible collects about a host. You will use them in playbooks.

| Option | Meaning |
|---|---|
| `-i file` | use this inventory |
| `-m`, `-a` | the module and its arguments |
| `-u name` | log in as this user |
| `-b` | become root |
| `-K` | ask for the sudo password |
| `-k` | ask for the SSH password (needs the program `sshpass`) |
| `-f 20` | work on 20 hosts at a time |
| `-v` to `-vvvv` | show more details |

Ad hoc commands are good for a look at many servers or for an emergency. They leave no record, so do not use them for lasting changes. Those belong in a playbook.

### When the first command fails

| Message | Cause |
|---|---|
| `UNREACHABLE! ... Permission denied (publickey)` | wrong user or key |
| `Host key verification failed` | the server is unknown to SSH, or its key changed |
| `Missing sudo password` | the user needs a password for sudo: add `-K` |
| `/usr/bin/python3: not found` | no Python on the server |
| `provided hosts list is empty` | the inventory was not found or has no hosts |

> Many guides tell you to set `host_key_checking = False`. Then Ansible would also accept a server that pretends to be yours. It is better to collect the real host keys in a `known_hosts` file.

### Exercise

Write three ad hoc commands: show the free disk space on all hosts, create the folder `/srv/backup` as root on the group `db`, and show only the facts about memory for `web1.example.com`.

### Solution

```bash
ansible all -m ansible.builtin.command -a "df -h"
ansible db -b -m ansible.builtin.file -a "path=/srv/backup state=directory"
ansible web1.example.com -m ansible.builtin.setup -a "filter=ansible_mem*"
```

The first only reads, so `command` is fine. The second uses the `file` module and not `mkdir`, so it can be repeated. The third limits the output of `setup`, which is very long.

### Key points

- ansible-core is the engine, and the package ansible adds many collections.
- The ping module tests SSH, login and Python, not the network.
- Only one ansible.cfg is used: the first that is found.
- Ad hoc commands suit quick looks and emergencies, playbooks suit lasting changes.

### Questions

Question: What does the Ansible ping module really test?
Answer: It logs in to the host over the configured connection, runs a small Python program there and returns pong. So it proves that the connection, the login and Python work. It sends no ICMP packets like the network command ping.

Question: Two colleagues run the same playbook from the same repository and get different behavior. What do you check first?
Answer: I compare the output of `ansible --version` on both machines. It shows the version, the Python and which ansible.cfg is used. A run from another folder can use a different configuration file, because Ansible takes only the first one it finds.

Question: When would you use an ad hoc command instead of a playbook?
Answer: For a quick question or an urgent one-time action, such as checking disk space or restarting a service on many hosts. Anything that should stay true belongs in a playbook, because it is then reviewed, recorded and repeatable.

## Inventories: hosts, groups and their variables
Every run starts with the question "on which hosts?". The inventory answers it. A good inventory lets you say `web` or `prod` instead of forty names, and it holds the values that differ between servers.

### Two formats

The INI format is short. The YAML format is better for larger inventories, because its structure is visible. This is the same content as YAML:

```yaml
# inventory.yml
all:
  children:
    web:
      hosts:
        web[1:3].example.com:
    db:
      hosts:
        db1.example.com:
          ansible_host: 10.0.2.15
    prod:
      children:
        web:
        db:
```

- `web[1:3].example.com` is a range. It means `web1`, `web2` and `web3`.
- `children` lists groups inside a group. `prod` contains all hosts of `web` and `db`.
- Two groups always exist: `all`, and `ungrouped` for hosts without another group.
- A host can be in several groups. Useful groups say **what** a host does (`web`), **where** it is (`berlin`) and in which **stage** it is (`prod`).

### Connection settings

Variables whose name starts with `ansible_` tell Ansible how to connect:

| Variable | Meaning |
|---|---|
| `ansible_host` | the real address, if the inventory name is only a label |
| `ansible_port` | the SSH port |
| `ansible_user` | the login name |
| `ansible_ssh_private_key_file` | the key |
| `ansible_connection` | `ssh`, `local`, `winrm` and others |
| `ansible_python_interpreter` | the path of Python on the host |
| `ansible_ssh_common_args` | extra SSH options, for example a jump host |

A server in a private network is often reached through a jump host. Set `ansible_ssh_common_args: "-o ProxyJump=admin@bastion.example.com"` for its group.

### Variables beside the inventory

You can write other variables into the inventory file, but it becomes hard to read. Ansible also loads files from two folders next to the inventory:

```text
inventory.yml
group_vars/
  all.yml
  web.yml
host_vars/
  db1.example.com.yml
```

```yaml
# group_vars/web.yml
http_port: 8080
worker_count: 4
```

The names of the files are the names of the groups and hosts. No line loads them. Ansible finds them by name, so a typing mistake such as `group_vars/webs.yml` gives no error. The values are just missing.

If a variable is set in several places, the more specific one wins: a host beats a group, a child group beats its parent, and every group beats `all`. Two groups on the same level are merged in alphabetical order, and the last one wins. Avoid depending on that rule, because nobody remembers it.

### Choosing hosts with patterns

A pattern appears in ad hoc commands, in the `hosts:` line of a play and in `--limit`.

| Pattern | Hosts |
|---|---|
| `all` | every host |
| `web:db` or `web,db` | in web or in db |
| `web:&berlin` | in web and also in berlin |
| `web:!web2.example.com` | in web, without this host |
| `web*.example.com` | names that match |
| `web[0]` | the first host of the group |

Put patterns with `!` or `&` in single quotes, or the shell changes them.

### Looking at the result

```bash
ansible-inventory -i inventory.yml --graph
ansible-inventory -i inventory.yml --host db1.example.com
ansible 'web:&berlin' -i inventory.yml --list-hosts
```

The first prints the groups as a tree:

```text
@all:
  |--@ungrouped:
  |--@prod:
  |  |--@web:
  |  |  |--web1.example.com
  |  |  |--web2.example.com
  |  |  |--web3.example.com
  |  |--@db:
  |  |  |--db1.example.com
```

The second shows every inventory variable of one host after all files are merged. Use it whenever a value is not what you expect. Use `--list-hosts` before a dangerous command, so that you know whom it will hit.

### Dynamic inventories

In a cloud, servers come and go, and a file is out of date within hours. An **inventory plugin** asks the cloud for the present list. You write a small YAML file that names the plugin and says how to form groups:

```yaml
# prod.aws_ec2.yml
plugin: amazon.aws.aws_ec2
regions:
  - eu-central-1
filters:
  tag:stage: prod
  instance-state-name: running
keyed_groups:
  - key: tags.role
    prefix: role
```

A server with the tag `role=web` lands in the group `role_web`. The file name must end with `aws_ec2.yml` or `aws_ec2.yaml`, because the plugin checks it. You use the file with `-i` like any other. `-i` can also name a folder, and then Ansible merges all inventories inside it.

### Exercise

Write a YAML inventory with the groups `web` (`app1.example.com` and `app2.example.com`, port 8080) and `cache` (`cache1.example.com`, reached at 10.0.0.9). Write the pattern for all hosts except the group `cache`.

### Solution

```yaml
all:
  children:
    web:
      hosts:
        app[1:2].example.com:
      vars:
        http_port: 8080
    cache:
      hosts:
        cache1.example.com:
          ansible_host: 10.0.0.9
```

The pattern is `'all:!cache'`. The port belongs to the group, because it is the same for both hosts. The address belongs to the host.

### Key points

- Hosts can be in several groups, and groups can contain groups.
- Files in `group_vars` and `host_vars` are loaded by name, so a wrong file name is silently ignored.
- A host value beats a group value, and a child group beats its parent.
- `ansible-inventory --graph` and `--host` show what Ansible really sees.
- Inventory plugins build the list from a cloud or another source at run time.

### Questions

Question: What is a dynamic inventory, and when do you need one?
Answer: It is an inventory that a plugin builds at run time by asking a source such as a cloud API. You need it when servers are created and removed often, because a file would soon be wrong. Groups can be formed from tags, so the playbooks do not change.

Question: You put a value into group_vars/webserver.yml, but the hosts of the group web do not get it. Why?
Answer: The file name must be the exact name of the group, here `web.yml`. Ansible does not complain about files for groups that do not exist. `ansible-inventory --host` shows the variables that a host really has.

Question: How do you run a playbook on all production web servers but not on web3?
Answer: I use a pattern that combines groups, such as `--limit 'web:&prod:!web3.example.com'`. The ampersand keeps only hosts in both groups, and the exclamation mark removes one. I check it first with `--list-hosts`.
