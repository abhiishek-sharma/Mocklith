---
title: In depth
level: advanced
---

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

### Key points

- The value is decrypted on the control node while tasks run, so it can show up in verbose output, error messages or logs.

### Questions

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

### Key points

- Use serial with a first batch of one host and larger batches after it, and check the app's health at the end of each batch.

### Questions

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

### Key points

- Profile the tasks to find the slow ones, then raise forks, because the default of 5 handles only five servers at a time.

### Questions

Question: A playbook takes 40 minutes on 200 servers. What do you measure and change first?
Answer: Profile the tasks to find the slow ones, then raise forks, because the default of 5 handles only five servers at a time. After that, turn on pipelining, skip or cache facts and replace package loops with one list.
