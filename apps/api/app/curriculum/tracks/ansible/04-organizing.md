---
title: Roles, collections and secrets
level: intermediate
---

## Roles: reusable units of configuration
After some weeks, your playbook has 300 lines. The second project needs the same Nginx setup, so you copy 80 of them. A **role** prevents both problems. It is a folder with a fixed layout that holds everything for one job.

### The layout

```text
roles/
  nginx/
    defaults/main.yml     settings that users may change
    vars/main.yml         constants of the role
    tasks/main.yml        the tasks
    handlers/main.yml     the handlers
    templates/            files for the template module
    files/                files for the copy module
    meta/main.yml         description and dependencies
    README.md             what it does and which settings it has
```

Only the parts that you need must exist. `ansible-galaxy role init roles/nginx` creates an empty set.

`main.yml` in each folder is loaded by itself. In `tasks/main.yml`, you write the list of tasks directly, without `hosts` and without the word `tasks`:

```yaml
# roles/nginx/tasks/main.yml
- name: Install Nginx
  ansible.builtin.package:
    name: nginx
    state: present

- name: Write the site
  ansible.builtin.template:
    src: site.conf.j2
    dest: "/etc/nginx/conf.d/{{ nginx_site_name }}.conf"
    mode: "0644"
  notify: Reload nginx role
```

```yaml
# roles/nginx/defaults/main.yml
nginx_site_name: default
nginx_listen_port: 80
nginx_upstreams: []
```

`src: site.conf.j2` needs no path, because Ansible looks into the `templates` folder of the role first.

### Using a role

```yaml
- name: Configure the web servers
  hosts: web
  become: true
  roles:
    - role: base
    - role: nginx
      vars:
        nginx_site_name: shop
        nginx_listen_port: 8080
```

The roles run in this order. Inside a play the full order is: `pre_tasks`, then `roles`, then `tasks`, then `post_tasks`, and the handlers after each section. So a task under `tasks` always comes after all roles, even if you write it above them.

You can also start a role in the middle of other tasks:

```yaml
tasks:
  - name: Take the server out of the load balancer
    ansible.builtin.command: /usr/local/bin/lb-disable

  - name: Update Nginx
    ansible.builtin.include_role:
      name: nginx
```

### Names with a prefix

All variables of a play share one space. If two roles have a variable `port`, they disturb each other. So every variable of a role begins with the name of the role: `nginx_listen_port`. The same holds for handlers: two roles with a handler named `Restart` conflict, and the one loaded last wins. A clear name such as `Reload nginx role` avoids it, or you notify it as `nginx : Reload nginx role`.

### Checking the input

A role can describe its settings in `meta/argument_specs.yml`. Ansible checks them before the first task and stops with a clear message if one is wrong or missing:

```yaml
argument_specs:
  main:
    short_description: Install and configure Nginx
    options:
      nginx_site_name:
        type: str
        required: true
      nginx_listen_port:
        type: int
        default: 80
```

### Dependencies between roles

`meta/main.yml` can list other roles under `dependencies`. They run before this one. It looks handy, but it hides work: a reader of the playbook does not see that `shop` also installs `java`. Many teams list all roles in the playbook instead, in the visible order.

### What makes a good role

- It does one job, and its name says which.
- It works with its defaults alone, or fails early with a clear message.
- Everything a user may change is in `defaults`, with a comment. Nothing there names your servers.
- It does not depend on facts of your company, such as a group with a special name.
- It can run twice without a change.
- For different systems, it loads a file by name, such as `include_vars: "{{ ansible_facts['os_family'] }}.yml"`, instead of a condition on every task.

A role is not always needed. A playbook of 40 lines that is used once is fine as it is.

### Exercise

You have a role `shop` that needs a port, a version and a folder. The port is 8080 for most users, the folder never changes, and there is no sensible default for the version. Say where each belongs, and write the files.

### Solution

```yaml
# roles/shop/defaults/main.yml
shop_port: 8080

# roles/shop/vars/main.yml
shop_dir: /srv/shop

# roles/shop/meta/argument_specs.yml
argument_specs:
  main:
    options:
      shop_version:
        type: str
        required: true
      shop_port:
        type: int
        default: 8080
```

The port can be overridden, so it is a default. The folder is a constant of the role. The version has no default, and the check stops a run without it. A default version would silently install something old.

### Key points

- A role is a folder with fixed names for tasks, defaults, handlers, templates and files.
- Order in a play: pre_tasks, roles, tasks, post_tasks.
- Begin all variables of a role with its name.
- `defaults` holds what users may change, `vars` holds constants, and argument specs check the input.

### Questions

Question: What is the directory structure of a role, and which parts are required?
Answer: The folders are tasks, handlers, defaults, vars, templates, files and meta, each with a main.yml where it holds YAML. None is strictly required. A role with only tasks/main.yml works.

Question: In which order do pre_tasks, roles, tasks and handlers run?
Answer: First pre_tasks, then the roles, then tasks, then post_tasks. Handlers that were notified run after pre_tasks, again after roles and tasks, and again after post_tasks. The position in the file does not matter.

Question: Two roles in a play both use a variable named port. What can go wrong?
Answer: The variables of roles are not private, so one role can see and change the value of the other. The result depends on precedence and order. The solution is a prefix with the role's name, such as nginx_port and shop_port.

## Import, include and tags
Long task lists should be split into files. Ansible has two ways to pull a file in, and they behave differently. Interviewers like this question, because the difference explains many strange effects.

### Two moments

- `import_tasks` is **static**. Ansible reads the file while it loads the playbook, before anything runs, and puts the tasks in place, as if you had written them there.
- `include_tasks` is **dynamic**. The file is read during the run, when Ansible reaches that line.

```yaml
- name: Prepare the system
  ansible.builtin.import_tasks: prepare.yml

- name: Do the steps for this operating system
  ansible.builtin.include_tasks: "{{ ansible_facts['os_family'] | lower }}.yml"
```

The second must be an include, because the name depends on a fact, and facts are not known before the run.

| Question | import_tasks | include_tasks |
|---|---|---|
| When is it read | before the run | when reached |
| File name from facts or registered values | no | yes |
| `loop` | not possible | possible |
| `when` | copied to every task inside | decides once about the whole file |
| Tags | passed on to every task inside | only on the include itself |
| Visible in `--list-tasks` | yes | only the include line |
| `--start-at-task` inside | works | does not work |

The same pair exists for roles, `import_role` and `include_role`, and `roles:` in a play is static. For whole playbooks there is only `import_playbook`, at the top level of a file:

```yaml
# site.yml
- name: Databases first
  ansible.builtin.import_playbook: db.yml

- name: Then the web servers
  ansible.builtin.import_playbook: web.yml
```

### The surprise with when

Suppose `setup.yml` has two tasks. The first one creates `/etc/shop.conf`, and you import the file with a condition that looks at a registered `stat` of that path. The condition is copied to both tasks. If a task inside the file changes the variable that the condition uses, for example with `set_fact` or a new `register`, the remaining tasks are skipped. With `include_tasks`, the condition is evaluated once at the start, and the whole file runs. If you want a decision about the file as a whole, use include.

### Loops over several tasks

```yaml
- name: Set up every site
  ansible.builtin.include_tasks: site.yml
  loop: "{{ sites }}"
  loop_control:
    loop_var: site
```

Inside `site.yml`, each task uses `site.name`. This is the usual way to repeat a group of tasks.

### Tags

A **tag** is a label that lets you run a part of a playbook:

```yaml
- name: Write the configuration
  ansible.builtin.template:
    src: shop.conf.j2
    dest: /etc/shop.conf
    mode: "0644"
  tags: [config]
```

```bash
ansible-playbook site.yml --tags config
ansible-playbook site.yml --skip-tags slow
ansible-playbook site.yml --list-tags
```

Two tags have a fixed meaning. `always` runs even if you ask for other tags. `never` runs only if you ask for one of the task's tags, which suits dangerous steps:

```yaml
- name: Delete all data
  ansible.builtin.file:
    path: /srv/shop/data
    state: absent
  tags: [never, reset]
```

### Problems with tags

- A tag on `include_tasks` applies to the include line only. With `--tags config`, the file is loaded, but its tasks without the tag do not run. Either tag the tasks inside, or use `apply`:

```yaml
- name: Configuration steps
  ansible.builtin.include_tasks:
    file: config.yml
    apply:
      tags: [config]
  tags: [config]
```

- A tagged run may skip a task that later tasks need. A `register` that did not happen leaves an undefined variable. Give such tasks the tag `always`.
- A role with thirty tags is a sign that it does too much. Few tags with clear names, such as `packages`, `config` and `deploy`, are enough.
- The most important test is the complete run. If people only ever run with tags, nobody knows whether the whole playbook still works.

### Which one to choose

Start with `import_tasks`, because errors are found early and `--list-tasks` shows everything. Change to `include_tasks` when you need a loop, a name from a fact, or one decision for the whole file.

### Exercise

You have `backup.yml` with three tasks. It should run for each database in the list `databases`, and only on hosts of the group `db`. Write the task that brings it in, and explain the choice.

### Solution

```yaml
- name: Back up every database
  ansible.builtin.include_tasks: backup.yml
  loop: "{{ databases }}"
  loop_control:
    loop_var: database
  when: "'db' in group_names"
```

Only an include can be repeated in a loop. `loop_var` leaves the name `item` free for loops inside `backup.yml`. The value of `when` begins with a quote, so the whole expression stands in another pair of quotes.

### Key points

- Import happens before the run, include happens during it.
- A `when` on an import is checked for each task, on an include only once.
- Loops and names from facts need an include.
- Tags on an include do not reach the tasks inside, unless you use `apply`.
- `always` and `never` are tags with a special meaning.

### Questions

Question: What is the difference between import_tasks and include_tasks?
Answer: An import is static: the file is read when the playbook is loaded, and conditions and tags are copied to each task. An include is dynamic: the file is read when the run reaches it, so it can use facts in its name and can be looped, and its condition is checked once.

Question: You put a tag on include_tasks and run with that tag, but nothing in the file runs. Why?
Answer: The tag selects only the include statement. The tasks inside are loaded, but they do not have the tag, so they are skipped. I use `apply` with the tag, tag the tasks inside, or change to an import.

Question: What do the tags always and never do?
Answer: A task with `always` runs with any `--tags` selection, unless it is skipped on purpose. A task with `never` is left out of normal runs and runs only when one of its tags is requested. I use never for destructive steps such as a reset.

## Collections, Galaxy and fixed versions
You need to create a PostgreSQL user, and `ansible.builtin` has no module for it. Somebody has written one. Collections are how such work is packaged, and they are also how your company can share its own roles between teams.

### What a collection is

A **collection** is a package with modules, plugins, roles and sometimes playbooks. It has a name of two parts, the namespace and the name: `community.postgresql`. A module in it has a full name of three parts, `community.postgresql.postgresql_user`. This is called the **fully qualified collection name**, often shortened to FQCN.

| Collection | Content |
|---|---|
| `ansible.builtin` | the basic modules, part of ansible-core |
| `ansible.posix` | more for Linux: `synchronize`, `authorized_key`, `sysctl` |
| `community.general` | a very large mixed set |
| `community.docker` | containers, images and Compose |
| `kubernetes.core` | Kubernetes objects and Helm |
| `amazon.aws`, `google.cloud` and others | cloud services |
| `ansible.windows` | Windows servers |

A **role** is one job written in YAML. A **collection** is the box that can hold many roles together with Python code.

### Installing

**Ansible Galaxy** is the public place for collections and roles, and `ansible-galaxy` is the command that installs them. Do not install by hand. Write what you need into a file:

```yaml
# requirements.yml
collections:
  - name: community.postgresql
    version: ">=4.0.0,<5.0.0"
  - name: ansible.posix
    version: "2.1.0"
  - name: https://git.example.com/platform/ansible-base.git
    type: git
    version: v1.4.2

roles:
  - name: backup
    src: https://git.example.com/ops/ansible-role-backup.git
    scm: git
    version: v2.0.1
```

```bash
ansible-galaxy install -r requirements.yml
ansible-galaxy collection list
```

The first command installs both sections. By default they go into `~/.ansible`. Many teams set `collections_path` and `roles_path` in `ansible.cfg` to a folder of the project, so two projects can use different versions.

### Why versions must be fixed

Without a version, you get the newest one on the day of the installation. Your laptop has one from March, the build server one from today. A new major version may remove a module or change a default. So every entry needs a version, and a change of it is a normal change in Git with a test run. The versions of ansible-core and of Python packages belong in a `requirements.txt` for the same reason.

Some modules need a Python library **on the machine where they run**, which is normally the managed host. `postgresql_user` needs `psycopg` there. The error `Failed to import the required Python library` means exactly that. Install the package with a task before, or run the module on the control node with `delegate_to: localhost` when it talks to a remote service anyway.

### Your own collection

A company with twenty roles puts them into one collection, so one version number covers all:

```text
acme/platform/
  galaxy.yml            name, namespace, version, dependencies
  roles/
    base/
    nginx/
  plugins/
    modules/
    filter/
  README.md
```

```bash
ansible-galaxy collection init acme.platform
ansible-galaxy collection build
ansible-galaxy collection install acme-platform-1.0.0.tar.gz
```

A playbook then uses `role: acme.platform.nginx`. You can publish the archive on a private Galaxy server, or let `requirements.yml` point to a Git tag, which is the simplest way.

### Trust

A role from the internet runs as root on your servers. Before you use one:

1. Read its tasks. Look for downloads, `shell` tasks and changes to users or SSH.
2. Check whether it is maintained and works with your version of Ansible.
3. Fix the version, and read the changes before each update.
4. Keep a copy in your own Git or artifact store, so a deleted repository does not stop your work.

Often the better way is to write your own role of 60 lines. A public role that supports six systems and forty options is hard to understand when it fails at night.

### Exercise

Your playbook uses `authorized_key`, `postgresql_db` and `copy`. Write the requirements file, and the full names for the three modules.

### Solution

```yaml
collections:
  - name: ansible.posix
    version: ">=2.0.0,<3.0.0"
  - name: community.postgresql
    version: ">=4.0.0,<5.0.0"
```

The names are `ansible.posix.authorized_key`, `community.postgresql.postgresql_db` and `ansible.builtin.copy`. The last one comes with ansible-core, so it needs no entry. The upper limit keeps out the next major version, where incompatible changes are allowed.

### Key points

- A collection packages modules, plugins and roles under a name such as `community.postgresql`.
- Full names with three parts make clear where a module comes from.
- `requirements.yml` lists collections and roles with versions, so all machines run the same code.
- Modules need their Python libraries on the machine where they run.
- Read foreign roles before you run them as root.

### Questions

Question: What is the difference between a role and a collection?
Answer: A role holds tasks, templates, handlers and defaults for one job. A collection is a distribution package with a version that can hold many roles plus modules and other plugins. Roles can be shared through a collection.

Question: What is an FQCN, and why should you use it?
Answer: It is the full name of a module with namespace, collection and module, such as `ansible.builtin.copy`. It says exactly which code runs, even if another collection has a module with the same short name. It also makes the documentation easy to find.

Question: A playbook works on your laptop, but the build server reports that a module cannot be resolved. What is missing?
Answer: The collection with this module is not installed there, or in another version. I add it to requirements.yml with a version and let the pipeline run `ansible-galaxy install -r requirements.yml` before the playbook.

Question: A module fails with a message about a missing Python library, although you installed it on the control node. Why?
Answer: The module runs on the managed host, so it needs the library there. I install it on the host with a package task first, or delegate the task to localhost if it only talks to a remote API.

## Secrets with Ansible Vault
The playbook needs the password of a database. In plain text it must not go into Git, because everyone with access to the repository, and every copy of it, would have it. **Ansible Vault** encrypts files and values, so they can live beside the code.

### Encrypting a file

```bash
ansible-vault create group_vars/prod/vault.yml
ansible-vault edit group_vars/prod/vault.yml
ansible-vault view group_vars/prod/vault.yml
ansible-vault encrypt secrets.yml
ansible-vault rekey group_vars/prod/vault.yml
```

`create` asks for a password and opens your editor. The saved file starts with `$ANSIBLE_VAULT;1.1;AES256`, followed by hexadecimal digits. `rekey` changes the password.

`group_vars/prod/` is a folder instead of a file. Ansible loads all files in it. This allows a useful pattern with two files:

```yaml
# group_vars/prod/main.yml, readable
db_user: shop
db_password: "{{ vault_db_password }}"
```

```yaml
# group_vars/prod/vault.yml, encrypted
vault_db_password: example-only
```

A search for `db_password` in the repository finds the readable file and the name of the secret. With the secret only in the encrypted file, nobody can see where the variable comes from.

A single value can be encrypted too:

```bash
ansible-vault encrypt_string --name db_password
```

It prints a block that starts with `db_password: !vault |`, which you paste into a normal file. The names stay visible, but each value has to be replaced one by one when the password changes.

### Giving the password to a run

```bash
ansible-playbook site.yml --ask-vault-pass
ansible-playbook site.yml --vault-password-file ~/.vault-prod
ansible-playbook site.yml --vault-id prod@~/.vault-prod --vault-id dev@prompt
```

The password file holds one line and must never be in Git. If the file is executable, Ansible runs it and takes its output as the password. So a small script can fetch the password from the secret store of your build system.

**Vault ids** are labels for several passwords. With them, a developer can have the password for `dev` and not the one for `prod`.

### Where secrets still escape

Vault protects a file at rest. During the run, the value is plain text in several places:

- With `-v`, and in the message of a failed task, arguments can be printed. Set `no_log: true` on tasks with secrets.
- `--diff` shows the content of templates. Set `diff: false` or `no_log: true`.
- A loop prints each `item`. Use a `label` without the secret, together with `no_log`.
- The finished file on the server contains the secret, so give it a strict owner and mode.
- A secret in the arguments of `command` is visible in the list of processes on the host. Pass it with `stdin` or in a file.

```yaml
- name: Write the database settings
  ansible.builtin.template:
    src: database.ini.j2
    dest: /etc/shop/database.ini
    owner: root
    group: shop
    mode: "0640"
  no_log: true
```

`no_log` also hides the reason of a failure. For a search on a test system, let a variable decide: `no_log: "{{ hide_secrets | default(true) }}"`.

### If a secret leaks

If the plain text or the vault password got out, a new vault password does not help. Old versions of the file are still in the history of Git and can be opened with the old password. Change the secret itself, for example the password of the database, then encrypt the new one.

### Vault or a secret manager

| Ansible Vault | External secret manager |
|---|---|
| part of Ansible, no service needed | a service to run or buy |
| secrets are versioned with the code | one place for all tools |
| one password opens the whole file | access per secret and per person |
| no record of who read it | a log of every access |
| changing a secret means a commit | can create short-lived passwords |

Larger companies often read secrets at run time with a lookup, for example `community.hashi_vault.vault_kv2_get`. The names are easy to confuse: HashiCorp Vault is a server for secrets and has nothing to do with Ansible Vault, except that Ansible can read from it.

### Exercise

A colleague committed `vars/prod.yml` with a plain database password, noticed it, encrypted the file and pushed again. Is everything fine now? List the steps that you would take.

### Solution

No. The plain text is still in the earlier commit. The steps are:

1. Change the password in the database, and give the new one to the application.
2. Put the new password into an encrypted file, with the readable name in a second file.
3. Check the logs of the database for logins that nobody can explain.
4. Clean the history if the rules of the company ask for it. This alone is not enough, because copies exist.
5. Add an automatic check that refuses commits with secrets.

### Key points

- Ansible Vault encrypts files or single values with a password.
- Keep names readable: `db_password` points to `vault_db_password` in the encrypted file.
- `no_log: true` keeps secrets out of the output, and file modes protect them on the server.
- After a leak, change the secret itself, not only the vault password.
- Vault ids allow different passwords for different stages.

### Questions

Question: What does Ansible Vault protect, and what not?
Answer: It encrypts variables and files at rest, so they can be stored in Git. During a run, the values are decrypted on the control node, and they end up in files on the hosts. They can appear in verbose output, diffs and errors, so I also need no_log, strict file modes and care with command arguments.

Question: How does a pipeline decrypt vault files without a person?
Answer: The vault password is stored in the secret store of the build system. The job passes it through a password file or an executable script with `--vault-password-file`. The file exists only during the job and is never in the repository.

Question: Is Ansible Vault the same as HashiCorp Vault?
Answer: No. Ansible Vault is a file encryption feature inside Ansible. HashiCorp Vault is a separate server that stores and creates secrets with access rules and an audit log. Ansible can read from it with a lookup plugin.

Question: Someone who had the vault password leaves the team. What do you do?
Answer: Rekeying the files protects future versions, but the person may have old copies and the Git history. So I change the secrets themselves, encrypt the new values with a new password, and limit each password to the people who need it.

## Project layout and several environments
One playbook on one laptop is easy. Then come a test system, a production system, three colleagues and a pipeline. A clear layout decides whether people trust the repository.

### A layout that works

```text
infra/
  ansible.cfg
  requirements.yml
  requirements.txt
  inventories/
    test/
      hosts.yml
      group_vars/
        all.yml
        web.yml
    prod/
      hosts.yml
      group_vars/
        all/
          main.yml
          vault.yml
        web.yml
  playbooks/
    site.yml
    deploy.yml
    restart.yml
  roles/
    base/
    nginx/
    shop/
```

Each environment has its own inventory folder with its own variables. You choose with one option:

```bash
ansible-playbook -i inventories/test playbooks/site.yml
ansible-playbook -i inventories/prod playbooks/site.yml --check --diff
```

This has a strong advantage. A run with the test inventory does not even know the production hosts, so it cannot touch them by mistake. The playbooks and roles are the same for both. Only values differ. If you find `when: env == 'prod'` in a role, turn the difference into a variable, such as `shop_replicas` or `shop_tls_enabled`.

A second way is one inventory with the groups `test` and `prod` and the use of `--limit`. One forgotten `--limit` then hits everything. Add a guard at least:

```yaml
- name: Refuse to run on all environments at once
  hosts: all
  gather_facts: false
  tasks:
    - name: Check that a limit was given
      ansible.builtin.assert:
        that: ansible_limit is defined
        fail_msg: Give --limit with the hosts you mean
      run_once: true
```

### Values that all environments share

Values that are equal everywhere belong in the defaults of the role or in `playbooks/group_vars/all.yml`. A folder `group_vars` next to the playbook is loaded too, and it beats the same file of the inventory only within the same kind. In simple words: `all` of the playbook folder beats `all` of the inventory, but a more specific group in the inventory still wins. Do not define one name in both places.

### site.yml as the full description

`site.yml` builds everything from nothing:

```yaml
- name: Every server
  hosts: all
  become: true
  roles: [base]

- name: Databases
  hosts: db
  become: true
  roles: [postgresql]

- name: Web servers
  hosts: web
  become: true
  roles: [nginx, shop]
```

Keep it short. A reader should see in one screen which group gets which role. Separate playbooks such as `restart.yml` or `deploy.yml` hold operations that are not part of the state.

### Working in a team

- Runs against production come from one place, normally a pipeline or a controller, from the main branch. If everyone runs from a laptop with local changes, nobody knows what is on the servers.
- A pull request shows a check run with the differences.
- Every role has a small README with its variables.
- `ansible.cfg` is in the repository, and private paths are not in it.
- Old hosts are removed from the inventory on the day they are switched off. Otherwise each run waits for them and ends with an error, and people stop reading errors.

### Drift

**Drift** is the difference between the files and the real servers. It comes from manual changes and from playbooks that were never run everywhere. Find it with a regular run in check mode:

```bash
ansible-playbook -i inventories/prod playbooks/site.yml --check --diff
```

If the recap shows `changed` tasks, something differs. Run it every night and report the result. Some teams go further and apply the playbook every night. That needs roles which you trust and handlers that do not restart everything at once.

### Exercise

A role contains this task condition: `when: inventory_hostname.startswith('prod')`, on a task that installs a monitoring agent. Name two problems, and rewrite it.

### Solution

The role depends on how hosts are named, so a host with another name is silently missed. And a user of the role cannot switch the agent on for a test. Use a variable with a default:

```yaml
# roles/base/defaults/main.yml
base_monitoring_enabled: false

# inventories/prod/group_vars/all/main.yml
base_monitoring_enabled: true

# roles/base/tasks/main.yml
- name: Install the monitoring agent
  ansible.builtin.package:
    name: monitoring-agent
  when: base_monitoring_enabled
```

Now the inventory decides, and the decision is visible in one line.

### Key points

- One inventory folder per environment makes it hard to touch the wrong one.
- Roles and playbooks are the same everywhere, only variables differ.
- `site.yml` describes the whole system, and operations have their own playbooks.
- Production runs come from one place and from the main branch.
- A nightly check run finds drift.

### Questions

Question: How do you organize test and production in Ansible?
Answer: I use a separate inventory folder for each, with its own hosts, group variables and vault file, and the same roles and playbooks for both. The inventory is chosen with `-i`. A run for test cannot reach production, because it does not know its hosts.

Question: What is configuration drift, and how do you find it with Ansible?
Answer: Drift is a difference between the code and the real state, often from manual changes. A regular run with `--check --diff` reports every task that would change something. I report the result and either put the change into code or let the playbook correct it.

Question: Why is a condition such as `when: env == 'prod'` in a role a bad sign?
Answer: The role then knows about environments, and test runs follow another path than production, so the test proves less. I replace it with a variable that describes the real difference, set in the inventory of each environment.
