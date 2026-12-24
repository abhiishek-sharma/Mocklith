---
title: The basics
level: basic
---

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

### Key points

- No agent is needed, just SSH access and Python for most modules.

### Questions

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

### Key points

- It runs no more tasks on the failed server in that play and carries on with the other nine.

### Questions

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

### Key points

- The shell command runs every time, so the line is added again on each run and the task always reports a change.

### Questions

Question: Why is adding a line to a file with the shell module a problem, and what do you use instead?
Answer: The shell command runs every time, so the line is added again on each run and the task always reports a change. The lineinfile module checks whether the line exists and adds it only when it is missing.
