---
title: Writing playbooks
level: basic
---

## A first playbook, line by line
Ad hoc commands are lost as soon as you close the terminal. A playbook writes the same work down in a file that you can review, repeat and share.

### The file

```yaml
---
- name: Set up the web servers
  hosts: web
  become: true
  vars:
    site_title: Order desk

  tasks:
    - name: Install Nginx
      ansible.builtin.package:
        name: nginx
        state: present

    - name: Write the start page
      ansible.builtin.copy:
        content: "<h1>{{ site_title }}</h1>\n"
        dest: /var/www/html/index.html
        mode: "0644"

    - name: Start Nginx now and at every boot
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
```

- `---` marks the start of a YAML document. It is optional.
- The file is a list of **plays**. Each `-` at the left edge starts a play. This file has one.
- `hosts` is a pattern from the inventory lesson.
- `become: true` runs the tasks as root. You can also set it on a single task, and `become_user: postgres` chooses another user.
- `vars` defines variables. `{{ site_title }}` is replaced by the value.
- `tasks` is an ordered list. Each task has a name, a module and the arguments of the module, indented below it.

`ansible.builtin.package` is the full name of a module: the collection `ansible.builtin` and the module `package`. Older playbooks write only `package`. The full name is clearer and cannot be confused with a module of the same name in another collection.

### Three YAML traps

- Indentation is done with spaces, never with tabs. Items of one list must start in the same column.
- A value that begins with `{{` must be in quotes: `dest: "{{ app_dir }}/config"`. Without quotes, YAML reads the brace as the start of a dictionary.
- File modes are strings: `mode: "0644"`. Without quotes, a YAML reader can turn the number into another value, and the file gets wrong rights.

A text that contains a colon followed by a space needs quotes too.

### Running it

```bash
ansible-playbook -i inventory.yml site.yml --syntax-check
ansible-playbook -i inventory.yml site.yml
```

```text
PLAY [Set up the web servers] **************************************

TASK [Gathering Facts] *********************************************
ok: [web1.example.com]
ok: [web2.example.com]

TASK [Install Nginx] ***********************************************
changed: [web1.example.com]
ok: [web2.example.com]

TASK [Write the start page] ****************************************
changed: [web1.example.com]
changed: [web2.example.com]

TASK [Start Nginx now and at every boot] ***************************
changed: [web1.example.com]
ok: [web2.example.com]

PLAY RECAP *********************************************************
web1.example.com : ok=4 changed=3 unreachable=0 failed=0 skipped=0
web2.example.com : ok=4 changed=1 unreachable=0 failed=0 skipped=0
```

The first task, `Gathering Facts`, was not in your file. Ansible collects facts about every host at the start of a play. `ok` means that the state was already right, and `changed` means that Ansible changed something. In the recap, `ok` counts all successful tasks, including the changed ones.

### The order of the work

By default, one task runs on all hosts before the next task starts. If a task fails on one host, that host is out for the rest of the play, and the others go on. The command then ends with a code that is not zero, so a pipeline notices the failure.

The servers now differ. After you fix the cause, run the whole playbook again. That is safe, because finished tasks report `ok` and do nothing.

### Several plays

A playbook can work on different groups, one after the other:

```yaml
- name: Prepare the database
  hosts: db
  become: true
  tasks:
    - name: Install PostgreSQL
      ansible.builtin.package:
        name: postgresql

- name: Prepare the application
  hosts: web
  become: true
  tasks:
    - name: Install Python
      ansible.builtin.package:
        name: python3
```

This is the strength of the push model: the database is ready on all hosts of `db` before the first web server is touched.

### Useful options of ansible-playbook

| Option | Effect |
|---|---|
| `--limit web1.example.com` | only these hosts |
| `--list-tasks`, `--list-hosts` | show, do not run |
| `--start-at-task "Install Nginx"` | skip what comes before |
| `--step` | ask before each task |
| `-e "site_title=Test"` | set a variable |
| `--check`, `--diff` | the subject of the next lesson |

### Exercise

Write a playbook for the group `db` that installs the package `chrony` and makes sure that its service, `chronyd`, runs now and after a reboot. Then write the command that runs it on `db1.example.com` only.

### Solution

```yaml
- name: Keep the time correct
  hosts: db
  become: true
  tasks:
    - name: Install chrony
      ansible.builtin.package:
        name: chrony
        state: present

    - name: Start chrony now and at boot
      ansible.builtin.service:
        name: chronyd
        state: started
        enabled: true
```

```bash
ansible-playbook -i inventory.yml time.yml --limit db1.example.com
```

`state: started` is about now, and `enabled: true` is about the next boot. Forgetting one of them is a common mistake.

### Key points

- A playbook is a list of plays, and a play connects hosts with an ordered list of tasks.
- One task finishes on all hosts before the next begins, unless you change the strategy.
- A host with a failed task leaves the play, and the other hosts continue.
- Quote values that start with `{{` and quote file modes.

### Questions

Question: What is the difference between a playbook, a play and a task?
Answer: A task calls one module. A play maps a group of hosts to an ordered list of tasks, with settings such as become. A playbook is a file with one or more plays that run one after the other.

Question: A task fails on one of ten servers. What does Ansible do by default?
Answer: The failed server gets no more tasks in this run of the play, and the other nine continue. The recap shows the failure and the exit code is not zero. After the fix I run the playbook again, because repeated tasks do nothing where the state is right.

Question: Why must `mode: 0644` be written in quotes?
Answer: Without quotes it is a number, and depending on how YAML reads it, the module may get a decimal value instead of the octal one. The file then has wrong permissions. As a string, `"0644"` always means what you see.

Question: What does ok mean compared with changed?
Answer: `ok` says that the host was already in the wanted state, so nothing was done. `changed` says that the module changed something. A second run of a good playbook shows no changed tasks.

## Idempotence, check mode and diff
A playbook is useful only if you dare to run it again. That needs tasks that can be repeated, and a way to see in advance what would happen.

### How modules decide

A module of Ansible works in three steps: read the present state, compare it with the wanted state, and change only the difference. `ansible.builtin.user` first looks for the user. `ansible.builtin.copy` compares the checksum of the file on the server with the source.

Here is the idea as a small Python program. The function plays the role of the module:

```python
def ensure_line(lines, wanted):
    if wanted in lines:
        return {"changed": False}
    lines.append(wanted)
    return {"changed": True}


config = ["PORT=8080"]
print(ensure_line(config, "MODE=production"))
print(ensure_line(config, "MODE=production"))
print(config)
```

Output:
```text
{'changed': True}
{'changed': False}
['PORT=8080', 'MODE=production']
```

The second call finds the line and reports no change. The module `ansible.builtin.lineinfile` works in the same way with a real file.

### The shell trap

`ansible.builtin.command` and `ansible.builtin.shell` run whatever you give them. They cannot know what it does, so they run every time and always report `changed`.

```yaml
- name: Wrong, adds the line on every run
  ansible.builtin.shell: echo "MODE=production" >> /etc/shop.conf

- name: Right, adds the line only if it is missing
  ansible.builtin.lineinfile:
    path: /etc/shop.conf
    line: MODE=production
```

`command` starts a program directly. `shell` starts it through a shell, so pipes, `>` and `$HOME` work. Prefer `command`, because special characters in a variable cannot do harm there.

Look for a real module first. If there is none, teach the task when to run and what counts as a change:

```yaml
- name: Create the database schema once
  ansible.builtin.command:
    cmd: /srv/shop/bin/init-db
    creates: /srv/shop/.db-initialized

- name: Read the installed version
  ansible.builtin.command: /srv/shop/bin/shop --version
  register: shop_version
  changed_when: false

- name: Apply migrations
  ansible.builtin.command: /srv/shop/bin/migrate
  register: migrate
  changed_when: "'Nothing to do' not in migrate.stdout"
```

- `creates` skips the task if the file exists. The opposite is `removes`. The command itself must create that file.
- `register` keeps the result of a task in a variable.
- `changed_when: false` says that this command only reads.
- The last task decides from the text of the program whether something changed.

### Check mode

`--check` runs the playbook as a rehearsal. Modules report what they would change, but change nothing. `--diff` shows the differences in files.

```bash
ansible-playbook site.yml --check --diff --limit web1.example.com
```

```text
TASK [Set the mode] ************************************************
--- before: /etc/shop.conf (content)
+++ after: /etc/shop.conf (content)
@@ -1 +1,2 @@
 PORT=8080
+MODE=production

changed: [web1.example.com]
```

This is the best habit before a run in production, and a good addition to a pull request.

### The limits of check mode

- `command` and `shell` are skipped, unless they have `creates` or `removes`, which are still checked. If a later task uses the registered result, it may fail in the rehearsal. For a command that only reads, set `check_mode: false` on the task, so it runs in check mode too.
- Tasks that depend on an earlier change can fail. If the package is not installed yet, its service cannot be found.
- A module may not support check mode. Then the task is skipped.
- `--diff` can print secrets from files. Set `diff: false` or `no_log: true` on such tasks.

So a clean check run is good evidence, not proof. Test on a separate system too.

### Testing idempotence

Run the playbook twice on a fresh machine. The second run must end with `changed=0`. If a task still says `changed`, find out why. Typical causes are a `shell` task, a file that two tasks write in turn, and a template that contains the current time.

This matters for more than beauty. In the lesson on handlers you will restart services when a task reports a change. A task that always reports a change then restarts a service in every run.

### Exercise

This task runs in every play and is always `changed`: `ansible.builtin.shell: tar -xzf /tmp/shop-2.4.0.tar.gz -C /srv/shop`. The archive contains a file named `VERSION`. Give two better versions, one with `command` and one with a real module.

### Solution

```yaml
- name: Unpack with command
  ansible.builtin.command:
    cmd: tar -xzf /tmp/shop-2.4.0.tar.gz -C /srv/shop
    creates: /srv/shop/VERSION

- name: Unpack with the module
  ansible.builtin.unarchive:
    src: /tmp/shop-2.4.0.tar.gz
    dest: /srv/shop
    remote_src: true
```

`remote_src: true` says that the archive is already on the server. The first version has a weakness: when version 2.5.0 comes, `VERSION` already exists and nothing is unpacked. Unpacking into a folder with the version in its name solves that.

### Key points

- Idempotent means that a second run changes nothing if the state is already right.
- `command` and `shell` always run and report changed, unless you add `creates`, `removes` or `changed_when`.
- `--check --diff` shows what would happen, but it cannot foresee everything.
- A second run with `changed=0` is a simple and strong test.

### Questions

Question: What does idempotent mean, and why does it matter for Ansible?
Answer: Running the task again has no further effect once the state is right. So you can repeat a playbook after a failure, run it on a schedule and add new hosts to a group without fear. It also makes the changed reports trustworthy.

Question: What is the difference between the command and the shell module?
Answer: `command` starts the program directly, without a shell, so pipes, redirection and variables of the shell do not work. `shell` runs the text through a shell. `command` is safer, because special characters in the input are not interpreted.

Question: A playbook passes with --check but fails in the real run. How can that be?
Answer: Check mode only predicts. Commands are skipped, and tasks cannot see the effect of earlier tasks. Problems such as a full disk, a wrong package name in a skipped step or a service that does not start appear only in the real run.

Question: A shell task has no matching module. How do you make it behave well?
Answer: I give it `creates` or `removes`, or a `when` condition based on an earlier check, so it runs only when needed. I set `changed_when` so that it reports the truth, and `failed_when` if the exit code is not reliable.

## Everyday modules for packages, files and services
There are thousands of modules, but about thirty do most of the work. This lesson shows them by task. For the details of any module, ask your own terminal:

```bash
ansible-doc ansible.builtin.copy
ansible-doc -s ansible.builtin.user
ansible-doc -l ansible.builtin
```

The first prints the full description with examples. `-s` prints a short template to copy, and `-l` lists all modules of a collection.

### Packages

`ansible.builtin.package` uses the package manager of the system. It is enough when the name of the package is the same everywhere. For options of one system, use its own module:

```yaml
- name: Install the base packages on Debian or Ubuntu
  ansible.builtin.apt:
    name:
      - curl
      - git
      - nginx
    state: present
    update_cache: true
    cache_valid_time: 3600
```

Give the list in one task. A loop would call the package manager once per package and be much slower. `cache_valid_time` refreshes the package lists only if they are older than an hour.

`state: latest` upgrades to the newest version in every run. That sounds good, but a run on Tuesday can then change more than the one on Monday. In production, use `present`, or give an exact version such as `nginx=1.26.3-2`, and do upgrades on purpose.

### Files

| Module | Use it to |
|---|---|
| `copy` | send a file or a text (`content`) to the host |
| `template` | the same, with variables filled in |
| `file` | create folders and links, set owner and mode, delete |
| `lineinfile` | keep one line in a file |
| `blockinfile` | keep a marked block of lines |
| `replace` | change text with a regular expression |
| `fetch` | bring a file from the host to the control node |
| `get_url` | download a file to the host |
| `unarchive` | unpack an archive |
| `stat` | ask whether a file exists and what it is |
| `slurp` | read a remote file into a variable |

```yaml
- name: Create the data folder
  ansible.builtin.file:
    path: /srv/shop/data
    state: directory
    owner: shop
    group: shop
    mode: "0750"

- name: Forbid root logins over SSH
  ansible.builtin.lineinfile:
    path: /etc/ssh/sshd_config
    regexp: '^#?PermitRootLogin'
    line: PermitRootLogin no
    validate: /usr/sbin/sshd -t -f %s

- name: Download a release
  ansible.builtin.get_url:
    url: https://downloads.example.com/shop-2.4.0.tar.gz
    dest: /tmp/shop-2.4.0.tar.gz
    checksum: sha256:{{ shop_checksum }}
    mode: "0644"
```

`regexp` finds the line to replace. If no line matches, the line is added. The expression should also match the finished line, or the task adds a second one later. `validate` tests a temporary copy, named `%s`, before the real file is replaced. So a mistake cannot lock you out of SSH.

When you own the whole file, use `template` or `copy`. When a file belongs to somebody else and you need one line in it, use `lineinfile`. Many `lineinfile` tasks for one file are a sign that a template would be better.

> `state: absent` with the `file` module deletes a folder with everything in it. If the path comes from a variable that is empty, the result can be terrible. Check such a variable first.

### Users, services and schedules

```yaml
- name: Create the service user
  ansible.builtin.user:
    name: shop
    system: true
    shell: /usr/sbin/nologin

- name: Allow the key of the deploy user
  ansible.posix.authorized_key:
    user: deploy
    key: "{{ lookup('ansible.builtin.file', 'files/deploy.pub') }}"

- name: Reload systemd and restart the application
  ansible.builtin.systemd_service:
    name: shop
    state: restarted
    enabled: true
    daemon_reload: true

- name: Clean up every night
  ansible.builtin.cron:
    name: shop cleanup
    user: shop
    minute: "15"
    hour: "2"
    job: /srv/shop/bin/cleanup
```

`daemon_reload` tells systemd to read changed unit files again. In `cron`, `name` is how Ansible finds its own entry later, so never change it carelessly.

Know the states of a service: `started` and `stopped` are idempotent. `restarted` and `reloaded` act on every run, so they belong in handlers, which you meet in the next lesson.

### Asking and waiting

| Module | Use it to |
|---|---|
| `uri` | call an HTTP address and check the answer |
| `wait_for` | wait for a port, a file or a text |
| `reboot` | restart the host and wait until it is back |
| `debug` | print a variable or a message |
| `assert` | stop if a condition is not true |
| `git` | check out a repository at a version |

### Exercise

Write tasks that create the user `reports`, the folder `/srv/reports` that only this user can enter, and a cron entry that runs `/srv/reports/daily.sh` at 6:30 as that user.

### Solution

```yaml
- name: Create the user
  ansible.builtin.user:
    name: reports

- name: Create the private folder
  ansible.builtin.file:
    path: /srv/reports
    state: directory
    owner: reports
    group: reports
    mode: "0700"

- name: Run the daily report
  ansible.builtin.cron:
    name: daily report
    user: reports
    minute: "30"
    hour: "6"
    job: /srv/reports/daily.sh
```

The user comes first, because the folder needs an owner that exists. The mode `0700` gives all rights to the owner and none to others.

### Key points

- `ansible-doc` shows every module with examples, without a browser.
- Give a list of packages to one task instead of looping.
- Use `template` or `copy` for files you own and `lineinfile` for a single line in a file of others.
- `validate` protects important files, and `checksum` protects downloads.
- `restarted` acts on every run, `started` does not.

### Questions

Question: What is the difference between state present and state latest for a package?
Answer: `present` installs the package if it is missing and otherwise leaves it alone. `latest` also upgrades it whenever a newer version exists. With `latest`, two runs of the same playbook can give different results, so production playbooks normally use present or a fixed version.

Question: When do you use lineinfile, and when template?
Answer: `lineinfile` fits when another party owns the file and I need one line in it. If my playbook owns the file, a template is better, because the whole content is visible in one place and nothing unknown stays in it.

Question: How do you change sshd_config with Ansible without locking yourself out?
Answer: I use the `validate` option with `sshd -t -f %s`, so a broken file never replaces the good one. The service is reloaded by a handler only after a change, and I try it on one host with `--limit` while an open session is kept as a way back.

Question: What is the difference between copy and fetch?
Answer: `copy` sends a file from the control node to the managed hosts. `fetch` does the opposite and collects files from the hosts, by default into a separate folder per host.

## Handlers: restart only when something changed
Nginx reads its configuration at the start. When your playbook changes the file, the service must be reloaded. When nothing changed, a reload is useless, and a restart even interrupts users. A **handler** is a task that runs only if another task reported a change.

### Notify and handler

```yaml
- name: Configure Nginx
  hosts: web
  become: true
  tasks:
    - name: Write the main configuration
      ansible.builtin.template:
        src: nginx.conf.j2
        dest: /etc/nginx/nginx.conf
        mode: "0644"
      notify: Reload Nginx

    - name: Write the site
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

`notify` names the handler. The text must match the name exactly. A name that no handler has stops the play with an error.

### When handlers run

1. A task that reports `changed` marks its handler for this host.
2. The play goes on with the other tasks.
3. At the end of the tasks, each marked handler runs **once**, however many tasks notified it.

Handlers run in the order in which they are written in the `handlers` list, not in the order of the notifications. Each host is separate: if the file changed only on `web2`, only `web2` reloads.

To be precise, handlers run after each section of a play. The sections are `pre_tasks`, `roles` and `tasks` together, and `post_tasks`. You will meet roles in a later chapter.

### Running them earlier

Sometimes the next task needs the reloaded service, for example a health check. Then run the waiting handlers at once:

```yaml
- name: Apply pending reloads now
  ansible.builtin.meta: flush_handlers

- name: Check that the site answers
  ansible.builtin.uri:
    url: http://localhost/health
    status_code: 200
```

Without the first task, the check would test the old configuration and pass, and the new one would become active afterwards.

### The lost restart

This is the most important trap. Suppose the first task writes a new file and marks the handler. Then a later task fails. The host leaves the play, and its handler does **not** run. You fix the problem and start again. Now the file is already right, so the task reports `ok`, and nothing marks the handler. The service runs with the old configuration, and the playbook shows success.

There are three answers:

- `force_handlers: true` in the play, or the option `--force-handlers`, runs marked handlers even on hosts that failed.
- `meta: flush_handlers` right after an important change makes the gap small.
- After a failure, think of the restart yourself and check the service.

### Groups of handlers

One change may need several steps. A handler can listen to a topic, and a notification of the topic reaches all of them:

```yaml
handlers:
  - name: Test the configuration
    ansible.builtin.command: nginx -t
    changed_when: false
    listen: web configuration changed

  - name: Reload the web server
    ansible.builtin.service:
      name: nginx
      state: reloaded
    listen: web configuration changed
```

A task uses `notify: web configuration changed`. If the test fails, the host stops, and the reload does not happen, so the old and good configuration stays active in memory. A handler may also notify another handler.

### Restart or reload

**Reload** asks a running service to read its configuration again without dropping connections. **Restart** stops and starts it. Many services support a reload, but not all settings can change that way. For a new version of a program you need a restart. For many hosts at once, a restart of all servers in the same moment is an outage. The chapter on production shows how to do it in small groups.

### Exercise

A playbook writes `/etc/shop/app.conf`, then writes `/etc/systemd/system/shop.service`, then checks `http://localhost:8080/health`. The application must restart if either file changed, before the check. Write the tasks and the handler, with short module arguments.

### Solution

```yaml
tasks:
  - name: Write the application configuration
    ansible.builtin.template:
      src: app.conf.j2
      dest: /etc/shop/app.conf
      mode: "0640"
    notify: Restart shop

  - name: Write the unit file
    ansible.builtin.template:
      src: shop.service.j2
      dest: /etc/systemd/system/shop.service
      mode: "0644"
    notify: Restart shop

  - name: Restart now if needed
    ansible.builtin.meta: flush_handlers

  - name: Check the health
    ansible.builtin.uri:
      url: http://localhost:8080/health
    register: health
    until: health.status == 200
    retries: 10
    delay: 3

handlers:
  - name: Restart shop
    ansible.builtin.systemd_service:
      name: shop
      state: restarted
      daemon_reload: true
```

The handler runs once, even if both files changed. `until` with `retries` gives the application time to start. `daemon_reload` is needed because the unit file may be new.

### Key points

- A handler runs only when a task that notifies it reports a change, and at most once per flush.
- Handlers run at the end of the section, in the order of their definition.
- If a later task fails, waiting handlers are lost, and the next run does not notify them again.
- `flush_handlers` runs them now, and `force_handlers` runs them after a failure.

### Questions

Question: Five tasks notify the same handler. How often does it run, and when?
Answer: Once per host, after the tasks of the section are finished, and only if at least one of the five reported a change on that host. `meta: flush_handlers` can make it run earlier.

Question: A play changed a configuration file and then failed later. You fix the cause and run again with success, but the service uses the old settings. Why?
Answer: The host left the play before its handler ran. In the second run the file was already right, so the task did not report a change and did not notify the handler. I restart the service by hand now, and use force_handlers or flush the handlers after such changes in the future.

Question: Why not simply restart the service with a normal task at the end of the play?
Answer: That task would restart the service in every run, even when nothing changed. Users would see needless interruptions, and people would stop running the playbook often. A handler restarts only when it is necessary.
