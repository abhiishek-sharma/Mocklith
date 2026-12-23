---
title: Ansible
group: devops
summary: Configure many servers from readable files, safely and in a way you can repeat.
aliases: Ansible playbooks, Ansible Automation Platform, AWX, configuration management
---

# Basic

## Managing servers without an agent
Ansible configures servers over SSH from a machine called the control node. The managed servers need no Ansible software of their own. For most Linux modules they need only SSH access and Python. The inventory lists the servers and puts them in groups, so one command can reach all web servers. Changes are pushed when you run Ansible, which means nothing corrects a server between runs. If someone edits a file by hand, it stays edited until the next run. An ad hoc command is a quick way to run one module on a group.

```yaml
all:
  children:
    web:
      hosts:
        web1.example.com:
        web2.example.com:
    db:
      hosts:
        db1.example.com:
          ansible_user: admin
```

Question: What must be installed on a Linux server before Ansible can manage it, and what follows from the push model?
Answer: No agent is needed, just SSH access and Python for most modules. Because changes are pushed only when someone runs Ansible, a manual change on a server stays there until the next run.

## Playbooks, tasks and modules
A playbook is a YAML file with one or more plays. A play picks a group of hosts and lists tasks, and each task calls one module, such as `package`, `template` or `service`. Tasks run from top to bottom, and by default each task finishes on all hosts before the next one starts. `become: true` runs tasks with higher rights, usually through sudo. If a task fails on one host, Ansible stops working on that host and carries on with the others, so read the summary at the end. Give each task a clear name, because the names are what you see in the output.

```yaml
- name: Set up web servers
  hosts: web
  become: true
  tasks:
    - name: Install Nginx
      ansible.builtin.package:
        name: nginx
        state: present

    - name: Start Nginx now and at boot
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
```

Question: A task fails on one of ten web servers. What does Ansible do with that server and with the other nine by default?
Answer: It runs no more tasks on the failed server in that play and carries on with the other nine. The summary at the end shows the failure, so the servers may now differ until you fix the problem and run the playbook again.

## Idempotent tasks and the shell trap
A task is idempotent if running it again changes nothing once the server is in the right state. Most modules work this way: they check first, change only what is wrong and report `changed` or `ok`. The `shell` and `command` modules cannot know what your command does, so they run each time and report `changed`. Use a real module when one exists. If you must run a command, add `creates` so it is skipped when a file is already there, or set `changed_when` to report the truth. A second run that reports no changes is a good test of a playbook.

```yaml
- name: Add a line to a file, safe to repeat
  ansible.builtin.lineinfile:
    path: /etc/environment
    line: APP_ENV=production

- name: Unpack the app only once
  ansible.builtin.command:
    cmd: tar -xzf /tmp/app-1.4.0.tar.gz -C /srv/app
    creates: /srv/app/VERSION
```

Question: Why is adding a line to a file with the shell module a problem, and what do you use instead?
Answer: The shell command runs every time, so the line is added again on each run and the task always reports a change. The lineinfile module checks whether the line exists and adds it only when it is missing.

# Intermediate

## Which variable value wins
A variable can be set in many places, and Ansible has a fixed order that decides which one wins. You do not need the full list. Remember the ends and the middle. Role defaults are the weakest, so they are the right place for values users should override. Inventory variables come next, where a host value beats a group value. Variables in the play are stronger, and extra variables given with `-e` on the command line beat everything. A frequent surprise is a role that puts a value in `vars/main.yml` instead of `defaults/main.yml`. It then beats the inventory, and nobody can see why their setting is ignored.

```bash
ansible-inventory -i inventory.yml --host web1.example.com
ansible web1.example.com -i inventory.yml -m ansible.builtin.debug -a "var=http_port"
ansible-playbook -i inventory.yml site.yml -e http_port=8081
```

Question: You set http_port in your inventory, but a role keeps using another value. What is a likely reason?
Answer: The role probably sets it in vars/main.yml, which is stronger than inventory variables. A value meant to be changed belongs in the role's defaults, which have the lowest priority.

## Templates and handlers
A template is a text file with Jinja placeholders that Ansible fills in for each host, so one file serves many servers. A handler is a task that runs only when another task notifies it, and only if that task really changed something. This way a service restarts only when its configuration changed. Handlers run once, at the end of the play, even if several tasks notify them. That timing has a trap. If a later task fails on a host, the waiting handler does not run there, and on the next run the file is unchanged, so nothing triggers the restart. Use `force_handlers`, or `meta: flush_handlers` to run them earlier.

```yaml
- name: Configure Nginx
  hosts: web
  become: true
  force_handlers: true
  tasks:
    - name: Write the site configuration
      ansible.builtin.template:
        src: site.conf.j2
        dest: /etc/nginx/conf.d/site.conf
        mode: "0644"
      notify: Reload Nginx
  handlers:
    - name: Reload Nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded
```

Question: A play updated a config file and then failed on a later task. You fix the problem and run it again, but the service still uses the old settings. Why?
Answer: The handler was waiting for the end of the play and never ran because of the failure. On the second run the file already matches, so the task reports no change and does not notify the handler. Force handlers or flush them right after the change.

## Roles and collections
A role is a folder with a fixed layout for tasks, templates, handlers and default variables that belong together, such as everything needed for a PostgreSQL server. It keeps playbooks short and lets several projects share the work. A collection is a larger package that can hold modules, plugins and roles, and modules are named after it, as in `community.postgresql.postgresql_db`. List the ones you need in `requirements.yml` with versions, so every machine installs the same code. Keep a role about one job, and put each value a user may change in `defaults/main.yml`.

```yaml
# requirements.yml
collections:
  - name: community.postgresql
    version: ">=4.0.0,<5.0.0"
roles:
  - name: app_base
    src: https://git.example.com/ops/app_base.git
    scm: git
    version: v1.6.0
```

Question: What is the difference between a role and a collection, and why do you pin their versions?
Answer: A role groups the tasks, templates and defaults for one job, while a collection is a package that can hold modules, plugins and roles. Pinned versions make every run use the same code, so an update elsewhere cannot change your servers without review.

# Advanced

## Keeping secrets out of plain text
Ansible Vault encrypts whole files or single values, so you can keep them in Git. You give the password at run time, from a prompt, a file or a script that asks a secret manager. Vault protects data only at rest. During a run the value is decrypted on the control node, and it can appear in verbose output, in a failed task's message or in a file on the server. Set `no_log: true` on tasks that handle secrets, and set strict permissions on the files they write. Changing the vault password does not help if an old one leaked, because the old encrypted version is still in Git history. Change the secrets themselves.

```yaml
- name: Write the database password
  ansible.builtin.copy:
    content: "{{ vault_db_password }}"
    dest: /etc/orders/db_password
    owner: orders
    group: orders
    mode: "0400"
  no_log: true
```

Question: All your secrets are encrypted with Ansible Vault. How can one still leak during a run?
Answer: The value is decrypted on the control node while tasks run, so it can show up in verbose output, error messages or logs. Use no_log on those tasks and strict permissions on files written to the servers.

## Rolling updates across a group
By default a play works on all hosts of the group together, so a bad release breaks every server at once. `serial` splits the hosts into batches, and the whole play finishes on one batch before the next begins. A good pattern starts with one host, then grows. Take the host out of the load balancer, update it, check that the app answers, then put it back. `delegate_to` runs a single task on another machine, such as the load balancer. Set `max_fail_percentage: 0` so that any failure stops the rollout. Without it, Ansible goes on with later batches as long as some hosts in the batch still work.

```yaml
- name: Release the orders app
  hosts: web
  serial: [1, "25%", "100%"]
  max_fail_percentage: 0
  tasks:
    - name: Install the new version
      ansible.builtin.include_role:
        name: orders_app

    - name: Apply pending restarts now
      ansible.builtin.meta: flush_handlers

    - name: Wait until the app answers
      ansible.builtin.uri:
        url: "http://{{ inventory_hostname }}:8000/health"
      register: health
      until: health.status == 200
      retries: 12
      delay: 5
      delegate_to: localhost
```

Question: How do you release a new version to 40 servers with Ansible so that a bad release stops early?
Answer: Use serial with a first batch of one host and larger batches after it, and check the app's health at the end of each batch. Set max_fail_percentage to 0 so a failed check stops the play before the next batch starts.

## Making slow playbooks faster
Most of the time in a slow run goes to connections and waiting. `forks` sets how many hosts Ansible works on at once, and its default of 5 is low for a large group. Pipelining sends modules with fewer SSH operations, but sudo must not require a terminal. Gathering facts takes time on each host, so turn it off or cache facts when you do not need them. Give the package module a full list instead of looping over single packages. The default `linear` strategy waits for the slowest host at every task. The `free` strategy lets each host run ahead, but then hosts are no longer in step. Measure first with a profiling callback, since one slow task is often the real cause.

```ini
[defaults]
forks = 30
callbacks_enabled = ansible.posix.profile_tasks

[ssh_connection]
pipelining = True
```

Question: A playbook takes 40 minutes on 200 servers. What do you measure and change first?
Answer: Profile the tasks to find the slow ones, then raise forks, because the default of 5 handles only five servers at a time. After that, turn on pipelining, skip or cache facts and replace package loops with one list.
