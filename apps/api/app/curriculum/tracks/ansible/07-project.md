---
title: A complete project
level: advanced
---

## Project part 1: from empty servers to a running application
You will now build one system from start to end: a small web application named `orders` on two web servers, a PostgreSQL database on a third, and Nginx in front of each application. Everything comes from one repository, and a new server can join in minutes.

### The plan

```text
orders-infra/
  ansible.cfg
  requirements.yml
  inventories/test/hosts.yml
  inventories/test/group_vars/all/main.yml
  inventories/test/group_vars/all/vault.yml
  playbooks/site.yml
  playbooks/release.yml
  roles/base/
  roles/database/
  roles/orders/
  roles/proxy/
```

Start with the inventory and the shared values:

```yaml
# inventories/test/hosts.yml
all:
  children:
    web:
      hosts:
        web[1:2].example.com:
    db:
      hosts:
        db1.example.com:
```

```yaml
# inventories/test/group_vars/all/main.yml
ansible_user: ansible
db_host: db1.example.com
db_name: orders
db_user: orders
db_password: "{{ vault_db_password }}"
orders_version: "1.4.0"
```

### The base role

Every server gets the same foundation: current package lists, basic tools, correct time, a firewall and safe SSH settings.

```yaml
# roles/base/tasks/main.yml
- name: Install the base packages
  ansible.builtin.apt:
    name: [chrony, curl, ufw, unattended-upgrades]
    update_cache: true
    cache_valid_time: 3600

- name: Allow SSH through the firewall
  community.general.ufw:
    rule: allow
    port: "22"
    proto: tcp

- name: Turn the firewall on and refuse everything else
  community.general.ufw:
    state: enabled
    policy: deny
    direction: incoming

- name: Forbid passwords over SSH
  ansible.builtin.copy:
    content: |
      PasswordAuthentication no
      PermitRootLogin no
    dest: /etc/ssh/sshd_config.d/10-hardening.conf
    owner: root
    group: root
    mode: "0600"
  notify: Reload ssh
```

The order is important. The rule for SSH comes before the firewall is switched on. The other way round, Ansible locks itself out after the second task. The SSH settings go into a file of their own, so you never edit the file of the package.

The handler belongs in `roles/base/handlers/main.yml` and reloads the service `ssh`.

### The database role

```yaml
# roles/database/tasks/main.yml
- name: Install PostgreSQL and the library for the modules
  ansible.builtin.apt:
    name: [postgresql, python3-psycopg2]

- name: Create the user, the database and the access rule
  become: true
  become_user: postgres
  block:
    - name: User
      community.postgresql.postgresql_user:
        name: "{{ db_user }}"
        password: "{{ db_password }}"
      no_log: true

    - name: Database
      community.postgresql.postgresql_db:
        name: "{{ db_name }}"
        owner: "{{ db_user }}"

    - name: Listen on all addresses
      community.postgresql.postgresql_set:
        name: listen_addresses
        value: "*"
      notify: Restart postgresql

- name: Let only the web servers reach the port
  community.general.ufw:
    rule: allow
    port: "5432"
    proto: tcp
    src: "{{ hostvars[item]['ansible_facts']['default_ipv4']['address'] }}"
  loop: "{{ groups['web'] }}"
```

The handler `Restart postgresql` restarts the service, like the one for SSH. `become_user: postgres` works because PostgreSQL trusts the system user of that name. To switch to a user who is not root, Ansible needs a way to share temporary files with that user. On Debian and Ubuntu the package `acl` provides it. If you see an error about "permissions on the temporary files", install `acl`.

The last task reads facts of the web servers, so they must be known. `site.yml` begins with a play for all hosts, and that play collects them. A complete role also adds one line per web server to `pg_hba.conf`, with the module `community.postgresql.postgresql_pg_hba`.

### The application role

Each release gets a folder of its own, and a link named `current` points to the active one:

```yaml
# roles/orders/tasks/main.yml
- name: Create the user of the application
  ansible.builtin.user:
    name: orders
    system: true
    shell: /usr/sbin/nologin

- name: Create the folder for this release
  ansible.builtin.file:
    path: "/srv/orders/releases/{{ orders_version }}"
    state: directory
    mode: "0755"

- name: Fetch and unpack the release
  ansible.builtin.unarchive:
    src: "https://builds.example.com/orders-{{ orders_version }}.tar.gz"
    dest: "/srv/orders/releases/{{ orders_version }}"
    remote_src: true
    creates: "/srv/orders/releases/{{ orders_version }}/bin/orders"

- name: Write the settings
  ansible.builtin.template:
    src: orders.env.j2
    dest: /etc/orders.env
    owner: root
    group: orders
    mode: "0640"
  no_log: true
  notify: Restart orders

- name: Write the unit file
  ansible.builtin.template:
    src: orders.service.j2
    dest: /etc/systemd/system/orders.service
    mode: "0644"
  notify: Restart orders

- name: Activate the release
  ansible.builtin.file:
    src: "/srv/orders/releases/{{ orders_version }}"
    dest: /srv/orders/current
    state: link
  notify: Restart orders

- name: Start at boot
  ansible.builtin.systemd_service:
    name: orders
    enabled: true
    state: started
    daemon_reload: true
```

The unit file starts `/srv/orders/current/bin/orders` as the user `orders` and reads `/etc/orders.env`. A new version changes the link, the task reports `changed`, and the handler restarts the application. Without a change, nothing happens.

### The complete description

```yaml
# playbooks/site.yml
- name: Every server
  hosts: all
  become: true
  roles: [base]

- name: Database
  hosts: db
  become: true
  roles: [database]

- name: Application and proxy
  hosts: web
  become: true
  roles: [orders, proxy]
```

The role `proxy` installs Nginx and writes one site that forwards to port 8080, as in the lesson on templates. It also opens port 80 in the firewall.

### Exercise

You add `web3.example.com` to the inventory and run `site.yml --limit web3.example.com`. The application on the new server cannot reach the database. Why, and which command is right?

### Solution

The firewall of `db1` has a rule only for the old web servers. The new rule is written by the play for `db`, and `--limit` excluded that host. The database must learn about the new server too:

```bash
ansible-playbook -i inventories/test playbooks/site.yml \
  --limit web3.example.com,db1.example.com
```

But the loop in the database role also needs the facts of `web1` and `web2`, which are not in this run. A fact cache solves that, or simply a run without a limit. Because all tasks are idempotent, the full run is safe, and it is the better habit.

### Key points

- Order matters where a mistake locks you out, such as the firewall and SSH.
- Release folders with a link to the active one make updates and rollbacks cheap.
- Roles that use facts of other hosts need those facts in the same run or in a cache.
- A full run of `site.yml` is the safest way to add a server.

### Questions

Question: Why keep each release in its own folder with a link to the current one?
Answer: The new version is prepared completely while the old one still runs. The switch is one quick change of a link plus a restart. A rollback points the link to the old folder, without a new download.

Question: You configure a firewall with Ansible. What do you have to be careful about?
Answer: The rule that allows SSH must exist before the firewall is enabled with a default of deny, or Ansible and I lose access. I try it on one host first and keep an open session or a console as a way back.

Question: A new web server works, but it cannot reach the database after a run with --limit. What is a likely reason?
Answer: Something on the database host depends on the list of web servers, for example a firewall rule. The limit excluded the database host, so its rule was not updated. A full run fixes it.

## Project part 2: releases, rollback and a pipeline
The servers run. Now version 1.5.0 is ready, and users must not notice the change. This lesson adds the release playbook, a way back, tests and a pipeline.

### The release playbook

```yaml
# playbooks/release.yml
- name: Check the request
  hosts: localhost
  gather_facts: false
  tasks:
    - name: A version is required
      ansible.builtin.assert:
        that:
          - orders_version is match('^\d+\.\d+\.\d+$')
        fail_msg: "Start with -e orders_version=1.5.0"

- name: Prepare the schema
  hosts: web[0]
  become: true
  tasks:
    - name: Unpack the new release without activating it
      ansible.builtin.include_role:
        name: orders
        tasks_from: unpack.yml

    - name: Run the migrations
      ansible.builtin.command:
        cmd: "/srv/orders/releases/{{ orders_version }}/bin/orders migrate"
      become_user: orders
      register: migration
      changed_when: "'applied' in migration.stdout"

- name: Release one server at a time
  hosts: web
  become: true
  serial: 1
  max_fail_percentage: 0
  roles:
    - orders
  post_tasks:
    - name: Wait for the right version
      ansible.builtin.uri:
        url: "http://{{ inventory_hostname }}/version"
        return_content: true
      register: answer
      until: answer.status == 200 and orders_version in answer.content
      retries: 20
      delay: 3
      delegate_to: localhost
```

Three details make it solid:

- The migration runs in its own play on one server, before any application changes. The old version still runs at that time, so the migration may only add things. Removing an old column waits for a later release.
- The task file `unpack.yml` contains the two tasks from part 1 that create the folder and unpack the archive. `tasks/main.yml` imports the same file, so nothing is written twice.
- The check asks for the **version**, not just for any answer. Otherwise the old program, which was never restarted, would pass.

With two servers, one always serves the users. The proxy or load balancer in front must notice that a server is away. If it does not check by itself, take the server out with delegated tasks, as in the lesson on rolling updates.

### Going back

The old folder still exists, so a rollback is the same playbook with the old number:

```bash
ansible-playbook -i inventories/prod playbooks/release.yml -e orders_version=1.4.0
```

`unarchive` finds the folder and skips the download, the link changes, and the handler restarts. No special code is needed. A rollback that uses the normal path is tested with every release. A separate rollback script is usually found to be broken on the day when you need it.

The migrations stay in place. That works because they only added things.

### Cleaning up

Old releases fill the disk. Keep the active one and some others:

```yaml
- name: Find the releases
  ansible.builtin.find:
    paths: /srv/orders/releases
    file_type: directory
  register: releases

- name: Remove all but the four newest
  ansible.builtin.file:
    path: "{{ item }}"
    state: absent
  loop: "{{ (releases.files | sort(attribute='mtime'))[:-4]
    | map(attribute='path')
    | reject('search', orders_version | regex_escape) | list }}"
```

The list is sorted by time, `[:-4]` drops the four newest from the list of candidates, and `reject` protects the active version even if it is old.

### The tests

Each role has a Molecule scenario. For `orders`, the scenario starts a small archive with a fake program that answers on port 8080, so the test needs no real build. Its `verify.yml` asks for `/version`. The idempotence step proves that a second run restarts nothing.

### The pipeline

1. On each change request: lint, syntax check, Molecule.
2. After the merge: `site.yml` runs against the test environment, then again in check mode. If that shows a change, the job fails.
3. For a release: a job with the version as its input runs `release.yml` on the test environment, then runs the tests of the application.
4. A person approves, and the same job runs for production.
5. Every night: `site.yml --check --diff` for production, with a message if anything differs.

The vault password and the SSH key are in the secret store of the build system and reach only the jobs of the protected branch.

### What is still missing

A real system also needs backups of the database with a tested restore, monitoring with alerts, and logs in a central place. Each is one more role. The way of working stays the same: a role, a test, a line in `site.yml`.

### Exercise

During a release, `web1` was updated, and the check failed because the new version crashes. What is the state of the system now? Describe the next commands.

### Solution

`web1` is broken or runs the new version badly, and `web2` was never touched, because `max_fail_percentage: 0` stopped the play after the first batch. The migration was applied. Users are served by `web2`.

```bash
ansible-playbook -i inventories/prod playbooks/release.yml \
  -e orders_version=1.4.0
```

This brings `web1` back to the old version and leaves `web2` as it is, because its link is already right. After that, read the log of the crash with `journalctl -u orders` on `web1` and fix the program. The next release has a new number.

### Key points

- Migrations run once, before the rolling update, and only add things.
- The health check must prove that the new version answers.
- A rollback should be the normal release with an old version number.
- The pipeline proves idempotence on the test system after each merge.
- A nightly check run tells you about manual changes.

### Questions

Question: How do you design a rollback in an Ansible deployment?
Answer: I keep the last releases on the server in separate folders, and a link shows the active one. The release playbook takes the version as a parameter, so a rollback is the same playbook with the old version. Database changes only add things, so the old version still works with the new schema.

Question: Why should a health check after a deployment look at the version?
Answer: A server can answer with the old program, for example when the restart did not happen. A simple check for status 200 would pass and the release would look successful. Checking the version proves that the new program is running.

Question: How do you prevent two people from releasing at the same time?
Answer: Releases run only from one pipeline or controller, which allows one job per environment at a time. Nobody has the production key on a laptop. If something must be started by hand, a lock file on a central host, checked by the first play, can help.
