---
title: Variables, templates and logic
level: intermediate
---

## Variables, facts and registered results
Two servers rarely need exactly the same values. One listens on another port, one has more memory. Variables keep these differences out of the tasks, so one playbook serves all of them.

### Defining and using

A variable name has letters, digits and underscores and does not start with a digit. You already know three places for variables: `vars` in a play, and the files in `group_vars` and `host_vars`. A play can also load a file by name:

```yaml
- name: Configure the shop
  hosts: web
  vars_files:
    - vars/common.yml
  vars:
    app:
      name: shop
      port: 8080
    admins:
      - asha
      - tomas
  tasks:
    - name: Show some values
      ansible.builtin.debug:
        msg: "{{ app.name }} on {{ app['port'] }}, first admin {{ admins[0] }}"
```

Values can be text, numbers, booleans, lists and dictionaries. `app.name` and `app['name']` mean the same. The form with brackets is safer, because names such as `items` or `keys` are also methods of a dictionary, and the dot can find the method instead of your key.

`debug` with `var: app` prints a whole variable. That is the quickest way to understand a structure.

### Facts

At the start of a play, Ansible runs the module `setup` on each host and keeps what it finds in the dictionary `ansible_facts`:

| Fact | Example |
|---|---|
| `ansible_facts['distribution']` | `Ubuntu` |
| `ansible_facts['distribution_major_version']` | `24` (a text, not a number) |
| `ansible_facts['os_family']` | `Debian` |
| `ansible_facts['hostname']` | `web1` |
| `ansible_facts['processor_vcpus']` | `4` |
| `ansible_facts['memtotal_mb']` | `7941` |
| `ansible_facts['default_ipv4']['address']` | `10.0.1.11` |

You will often see the older form `ansible_distribution`, with a prefix and without the dictionary. It still appears in many playbooks, but newer versions mark it as deprecated. Write new code with `ansible_facts`.

If a play uses no facts, set `gather_facts: false` and save some seconds per host. A server can also give its own facts: a file `/etc/ansible/facts.d/shop.fact` in INI or JSON format appears under `ansible_facts['ansible_local']['shop']`.

### Registered results

`register` stores the answer of a task. Later tasks can use it:

```yaml
- name: Ask for the running version
  ansible.builtin.command: /srv/shop/bin/shop --version
  register: shop_version
  changed_when: false

- name: Show it
  ansible.builtin.debug:
    msg: "Running {{ shop_version.stdout }}"

- name: Remember the major version for this host
  ansible.builtin.set_fact:
    shop_major: "{{ shop_version.stdout.split('.')[0] }}"
```

A result has fields such as `changed`, `failed` and `skipped`. Commands add `rc` (the exit code), `stdout`, `stderr` and `stdout_lines`, which is the output as a list. A skipped task still registers a result, but without `stdout`. This surprises people when the next task reads it.

`set_fact` creates a variable during the run. It belongs to one host and lasts until the end of the playbook. Unlike `vars`, its value is computed at that moment and not again at each use.

### Magic variables

Ansible defines some variables by itself:

| Variable | Content |
|---|---|
| `inventory_hostname` | the name of the present host in the inventory |
| `groups` | a dictionary: group name to list of hosts |
| `group_names` | the groups of the present host |
| `hostvars` | the variables of every host |
| `ansible_play_hosts` | hosts of the play that are still active |
| `role_path`, `playbook_dir` | folders |

With them, one host can use facts of another. This expression builds the list of the addresses of all database servers:

```yaml
- name: Show the addresses of the databases
  ansible.builtin.debug:
    msg: >-
      {{ groups['db']
         | map('extract', hostvars, ['ansible_facts', 'default_ipv4', 'address'])
         | list }}
```

`map('extract', ...)` takes each host name and looks up a path in `hostvars`. It works only if the facts of those hosts are known in this run. So a play for `web` alone does not know the addresses of `db`. Add a short play for `db` before it that only collects facts, or use a fact cache, which the lesson on speed explains.

### Exercise

Write tasks that read the file `/srv/shop/VERSION` on each host and print one line such as `web1.example.com runs 2.4.0`. Do not use `command`.

### Solution

```yaml
- name: Read the version file
  ansible.builtin.slurp:
    src: /srv/shop/VERSION
  register: version_file

- name: Show the version
  ansible.builtin.debug:
    msg: >-
      {{ inventory_hostname }} runs
      {{ version_file.content | b64decode | trim }}
```

`slurp` returns the content in base64, a way to write any bytes as plain letters. The filter `b64decode` turns it back, and `trim` removes the newline at the end. `cat` with `command` also works, but needs `changed_when: false`.

### Key points

- Facts describe a host and are collected at the start of a play into `ansible_facts`.
- `register` keeps the result of a task, with `rc`, `stdout` and `changed`.
- `set_fact` creates a value for one host during the run.
- `hostvars` and `groups` let a host use values of other hosts, if their facts were collected.

### Questions

Question: What are facts, and how can you make a playbook faster when you do not need them?
Answer: Facts are details that Ansible collects from each host at the start of a play, such as the operating system, addresses and memory. If the play uses none, `gather_facts: false` skips the step. Otherwise a fact cache or a smaller subset saves time.

Question: How do you use the IP address of the database server in a template for the web servers?
Answer: I read it from `hostvars` with the first host of `groups['db']` and its fact for the default address. The facts of the database host must be known, so I gather them in an earlier play or use a fact cache.

Question: What is the difference between a variable in vars and one made with set_fact?
Answer: A variable in vars is evaluated each time it is used, and it lives with its play. set_fact computes the value once, stores it for that host, and later plays of the same run can use it. It also has a higher precedence than play variables.

## Which value wins: variable precedence
You set `http_port` to 8080 in the inventory, but the server listens on 80. Somewhere, another definition was stronger. Ansible has a fixed order for this, called **variable precedence**. It is a favorite of interviewers and a daily source of confusion.

### The order

From weak to strong, in groups that are easy to remember:

| Strength | Source |
|---|---|
| 1, weakest | `defaults/main.yml` of a role |
| 2 | group variables: `all` first, then parent groups, then child groups |
| 3 | host variables: inventory file, then `host_vars` |
| 4 | facts of the host |
| 5 | the play: `vars`, then `vars_prompt`, then `vars_files` |
| 6 | `vars/main.yml` of a role |
| 7 | `vars` on a block, then on a task |
| 8 | `include_vars` |
| 9 | `set_fact` and registered results |
| 10 | parameters given when a role is used or a file is included |
| 11, strongest | extra variables: `-e` on the command line |

You do not need all of it by heart. Keep three ideas:

- The more specific place wins: a host beats a group, a task beats a play.
- A role has two places. `defaults` is the weakest place of all, made to be overridden. `vars` is strong and beats the inventory.
- `-e` always wins, even over `set_fact`.

### An example

```yaml
# group_vars/all.yml
http_port: 8000

# group_vars/web.yml
http_port: 8080

# host_vars/web1.example.com.yml
http_port: 8081
```

`web1.example.com` gets 8081, other hosts in `web` get 8080, and `db1` gets 8000. If the play has `vars: {http_port: 9000}`, all of them get 9000, because the play is stronger than the inventory. With `-e http_port=7000`, all get 7000.

So avoid `vars` in a play for values that should differ between hosts or stages. Many people expect that the inventory wins, and it does not.

### Dictionaries are replaced, not merged

```yaml
# group_vars/all.yml
app:
  port: 8080
  workers: 2

# group_vars/web.yml
app:
  workers: 8
```

A host in `web` has only `app.workers`. The key `port` is gone, because the stronger dictionary replaces the weaker one completely. Then a template fails with `'dict object' has no attribute 'port'`, or in the words of newer versions, `object of type 'dict' has no attribute 'port'`.

There are two good answers. Use flat names, `app_port` and `app_workers`, so each can be overridden alone. Or merge on purpose where the value is used:

```yaml
app_defaults:
  port: 8080
  workers: 2
app_overrides:
  workers: 8
app: "{{ app_defaults | combine(app_overrides, recursive=True) }}"
```

A setting `hash_behaviour = merge` exists, but it changes the meaning of every playbook, and roles of others are not made for it. Leave it alone.

### Variables are lazy

Ansible does not compute a variable when it reads it, but each time it is used. So a variable may refer to another one that is defined later or overridden for a host:

```yaml
app_name: shop
app_dir: "/srv/{{ app_name }}"
```

If a host sets `app_name: shop-test`, its `app_dir` becomes `/srv/shop-test`. You do not repeat the second line. A definition that refers to itself, such as `path: "{{ path }}/bin"`, fails with a recursive loop.

### Types from the command line

`-e port=8080` gives the text `"8080"`, and `-e debug=false` gives the text `"false"`. A text that is not empty is not the boolean value false. Pass JSON or a file when the type matters:

```bash
ansible-playbook site.yml -e '{"debug": false, "port": 8080}'
ansible-playbook site.yml -e @release.yml
```

### Finding the winner

```bash
ansible-inventory --host web1.example.com
ansible web1.example.com -m ansible.builtin.debug -a "var=http_port"
ansible-playbook site.yml --limit web1.example.com -v
```

The first two know only the inventory and its folders. For variables of plays and roles, put a `debug` task right before the task in question. Then search the whole repository for the name. In a clean project, each variable is set in one default place and overridden in at most one or two others.

### Exercise

A role has `workers: 2` in `defaults/main.yml` and `log_dir: /var/log/shop` in `vars/main.yml`. The file `group_vars/web.yml` sets `workers: 6` and `log_dir: /data/log`. Which values does a host in `web` get, and how would you change the role?

### Solution

`workers` is 6, because the inventory beats the defaults of a role. `log_dir` stays `/var/log/shop`, because the `vars` of a role beat the inventory. If users of the role should be able to choose the folder, move `log_dir` to `defaults/main.yml`. Keep `vars/main.yml` for constants that belong to the role, such as names of packages.

### Key points

- Role defaults are the weakest and extra variables are the strongest.
- Play variables beat the inventory, which surprises many people.
- A stronger dictionary replaces a weaker one completely.
- Values from `-e key=value` are always text.
- Use as few places as possible for each variable.

### Questions

Question: What is the difference between defaults and vars in a role?
Answer: `defaults/main.yml` has the lowest precedence, so inventory, play and everything else can override it. `vars/main.yml` is much stronger and beats inventory and play variables. So settings for users go into defaults, and internal constants go into vars.

Question: You set a value in host_vars, but the playbook uses another one. How do you find the reason?
Answer: I print the inventory view with `ansible-inventory --host`, and then I print the value with a debug task in the play. If they differ, something stronger sets it: play vars, role vars, set_fact or an extra variable. A search for the name in the repository finds the place.

Question: Why is `-e debug=false` dangerous with `when: debug`?
Answer: Values in the form key=value are text, so debug is the text "false" and not a boolean. Depending on the version, a text in a condition is treated as true or refused. I pass JSON, or write `when: debug | bool`.

Question: group_vars/all sets a dictionary with ten keys, and a host overrides one key. What happens to the others?
Answer: They are lost for this host, because by default the stronger dictionary replaces the weaker one. I use separate flat variables, or merge two dictionaries with the combine filter.

## Templates and filters with Jinja2
A configuration file is mostly the same on every server, with some different values. A **template** is that file with placeholders. Ansible fills it in for each host with the template language **Jinja2**, on the control node, and sends the finished file.

### Three kinds of marks

- `{{ ... }}` prints a value.
- `{% ... %}` is logic: a condition or a loop.
- `{# ... #}` is a comment that does not appear in the result.

```text
# {{ ansible_managed }}
upstream shop {
{% for host in groups['web'] %}
    server {{ host }}:{{ app_port }};
{% endfor %}
}

server {
    listen 80;
    server_name {{ site_name }};
{% if tls_enabled | default(false) %}
    listen 443 ssl;
    ssl_certificate /etc/ssl/{{ site_name }}.pem;
{% endif %}
}
```

The file is stored as `templates/site.conf.j2`, and this task uses it:

```yaml
- name: Write the site configuration
  ansible.builtin.template:
    src: site.conf.j2
    dest: /etc/nginx/conf.d/site.conf
    owner: root
    group: root
    mode: "0644"
  notify: Reload Nginx
```

`ansible_managed` is a text that warns people not to edit the file by hand.

### Trying a template in Python

Jinja2 is a Python library, so you can test an expression without any server. Ansible removes the newline after a `{% %}` line, which is the option `trim_blocks`:

```python
from jinja2 import Environment, StrictUndefined

env = Environment(trim_blocks=True, undefined=StrictUndefined)
text = """workers = {{ workers }}
{% for name, port in backends.items() %}
backend {{ name }} = {{ port }}
{% endfor %}
{% if debug %}
log = verbose
{% endif %}
mode = {{ mode | default('safe') }}"""

print(env.from_string(text).render(
    workers=4, backends={"cart": 8001, "search": 8002}, debug=False,
))
```

Output:
```text
workers = 4
backend cart = 8001
backend search = 8002
mode = safe
```

An undefined variable stops the run with an error. This is good, because a silent empty value in a configuration file is worse.

### Filters

A **filter** changes a value and is written after a vertical bar. Filters can be chained and are read from left to right.

| Filter | Result |
|---|---|
| `x \| default('a')` | `a` if x is undefined |
| `x \| default('a', true)` | `a` also if x is empty or false |
| `x \| mandatory` | an error if x is undefined |
| `x \| int`, `x \| bool` | another type |
| `list \| join(', ')` | one text |
| `list \| unique \| sort` | without duplicates, in order |
| `list \| length` | the number of items |
| `text \| regex_replace('a+', 'b')` | text with replacements |
| `data \| to_nice_yaml`, `data \| to_json` | a structure as text |
| `text \| from_json` | text as a structure |
| `path \| basename`, `path \| dirname` | parts of a path |
| `text \| hash('sha256')` | a checksum |
| `d1 \| combine(d2)` | a merged dictionary |

For lists of dictionaries, three filters do most of the work. `selectattr` keeps some items, `map(attribute=...)` takes one field, and `join` or `list` finishes:

```python
from jinja2 import Environment

env = Environment()
users = [
    {"name": "asha", "admin": True, "shell": "/bin/bash"},
    {"name": "tomas", "admin": False, "shell": "/bin/sh"},
    {"name": "li", "admin": True, "shell": "/bin/bash"},
]
expression = "{{ users | selectattr('admin') | map(attribute='name') | join(',') }}"
print(env.from_string(expression).render(users=users))
```

Output:
```text
asha,li
```

This line fits a file such as `AllowUsers` of SSH. In a playbook, you write the same expression.

### Lookups

A filter changes a value that you have. A **lookup** fetches a value from outside: a file, an environment variable, a secret store. It runs on the **control node**, not on the server:

```yaml
vars:
  deploy_key: "{{ lookup('ansible.builtin.file', 'files/deploy.pub') }}"
  build_number: "{{ lookup('ansible.builtin.env', 'BUILD_NUMBER') }}"
```

To read a file on the managed host, use the module `slurp` instead. This difference is a common trap.

### Avoiding trouble

- For a file with a structure, such as JSON, do not build commas with loops. Prepare a dictionary and print it with `{{ settings | to_nice_json }}`.
- Give every host the same order. Loops over dictionaries keep the order of the definition, but sort lists that come from facts. A changing order makes the task report a change in every run.
- Put no logic of ten lines into a template. Compute the value in a variable with a good name, and keep the template easy to read.
- Use `validate` where the program can check its own file.

### Exercise

`servers` is a list of dictionaries with `name`, `ip` and `active`. Write a template that prints one line per active server in the form `10.0.0.5 app1`, and try it in Python with one inactive server.

### Solution

```python
from jinja2 import Environment

env = Environment(trim_blocks=True)
template = """{% for s in servers | selectattr('active') %}
{{ s.ip }} {{ s.name }}
{% endfor %}"""
servers = [
    {"name": "app1", "ip": "10.0.0.5", "active": True},
    {"name": "app2", "ip": "10.0.0.6", "active": False},
    {"name": "app3", "ip": "10.0.0.7", "active": True},
]
print(env.from_string(template).render(servers=servers), end="")
```

Output:
```text
10.0.0.5 app1
10.0.0.7 app3
```

The filter in the `for` line makes an extra `if` inside the loop unnecessary.

### Key points

- Templates are filled in on the control node, once per host.
- `default` gives a value for undefined variables, and otherwise an undefined variable stops the run.
- `selectattr`, `map` and `join` turn lists of dictionaries into the text you need.
- Lookups read from the control node, `slurp` reads from the managed host.

### Questions

Question: What is the difference between a filter and a lookup?
Answer: A filter transforms a value that already exists, such as joining a list. A lookup fetches a value from outside, such as a file, an environment variable or a secret manager. Lookups run on the control node.

Question: A template task reports changed in every run although nobody changed anything. What are likely causes?
Answer: The result differs each time. It may contain the current time, a random value, or a list whose order changes, such as items from facts. Running with `--diff` shows which lines move, and sorting the list or removing the time fixes it.

Question: Where is a Jinja2 template rendered, and what follows from that?
Answer: On the control node, separately for each host with that host's variables. The managed host needs no Jinja2. A lookup inside the template reads files of the control node, not of the server.

Question: What does default('x', true) do compared with default('x')?
Answer: With only one argument, the default is used if the variable is undefined. With `true` as the second argument, it is also used if the value is empty, zero or false. So an empty text from the inventory is replaced too.

## Conditions and loops
Real servers differ: one runs Debian, another Red Hat, one has a large disk. And real work repeats: ten users, five folders. `when` and `loop` handle both.

### when

```yaml
- name: Install the web server on Debian and Ubuntu
  ansible.builtin.apt:
    name: apache2
  when: ansible_facts['os_family'] == 'Debian'

- name: Install the web server on Red Hat and relatives
  ansible.builtin.dnf:
    name: httpd
  when: ansible_facts['os_family'] == 'RedHat'
```

The value of `when` is already an expression, so you write no `{{ }}`. The condition is checked for each host separately. If it is false, the task is `skipping` for that host.

A list means "and":

```yaml
when:
  - app_version is defined
  - app_version is version('2.0', '>=')
  - ansible_facts['memtotal_mb'] > 2000
```

Words after `is` are **tests**. Useful ones are `defined`, `version`, `changed`, `failed`, `skipped`, `match` and `in`-style checks such as `'web' in group_names`. Compare versions with `version(...)`, because as plain text `"10.0"` is smaller than `"9.0"`.

A condition must give a real boolean. Newer versions of Ansible refuse a condition such as `when: some_list`, which older ones accepted. Write what you mean: `when: some_list | length > 0`.

### loop

```yaml
- name: Create the users
  ansible.builtin.user:
    name: "{{ item.name }}"
    groups: "{{ item.groups | default([]) }}"
    append: true
  loop:
    - name: asha
      groups: [sudo, docker]
    - name: tomas
  loop_control:
    label: "{{ item.name }}"
```

The task runs once per item, and `item` holds the present one. `label` keeps the output short: without it, Ansible prints the whole item, which may be long or secret.

| You have | Loop over |
|---|---|
| a list | `loop: "{{ users }}"` |
| a dictionary | `loop: "{{ ports \| dict2items }}"`, then `item.key`, `item.value` |
| two lists combined | `loop: "{{ a \| product(b) \| list }}"` |
| a list inside each item | `loop: "{{ users \| subelements('keys') }}"` |
| numbers | `loop: "{{ range(1, 4) \| list }}"` |

Older playbooks use `with_items`, `with_dict` and others. They still work. `with_items` also flattens lists one level, which `loop` does not do.

When `when` and `loop` stand together, the condition is checked for each item:

```yaml
- name: Create only the active users
  ansible.builtin.user:
    name: "{{ item.name }}"
  loop: "{{ users }}"
  when: item.active
```

### Results of a loop

`register` on a loop gives a result with a list named `results`, one entry per item, each with its own `item`:

```yaml
- name: Ask each service
  ansible.builtin.command: systemctl is-active {{ item }}
  loop: [nginx, shop, redis]
  register: states
  changed_when: false
  failed_when: false

- name: Name the services that do not run
  ansible.builtin.debug:
    msg: "{{ states.results | rejectattr('rc', 'equalto', 0)
      | map(attribute='item') | list }}"
```

`rejectattr` drops the entries with exit code 0, so the names of the others remain.

### Waiting with until

`until` repeats a task until a condition is true. It is the right tool for services that need time:

```yaml
- name: Wait for the application
  ansible.builtin.uri:
    url: "http://localhost:{{ app_port }}/health"
  register: health
  until: health.status == 200
  retries: 20
  delay: 3
```

This tries up to 20 more times with 3 seconds between the attempts. If it never succeeds, the task fails.

### When a loop is wrong

- Many modules take a list. `apt: {name: [a, b, c]}` is one call, and a loop is three.
- A loop of `template` tasks over fifty files is slow, because each item is a separate transfer. A folder that does not change per host can be sent with `ansible.posix.synchronize`.
- A loop cannot cover several tasks. Put them into a file and loop over `include_tasks`. If that file has a loop too, rename the outer variable with `loop_control: {loop_var: site}`, or the inner `item` hides the outer one.

### Exercise

`databases` is a dictionary such as `{shop: 5432, stats: 5433}`. Write a task that writes one file `/etc/monitor/<name>.port` with the port for each entry, but only for ports above 5432.

### Solution

```yaml
- name: Write the port files
  ansible.builtin.copy:
    content: "{{ item.value }}\n"
    dest: "/etc/monitor/{{ item.key }}.port"
    mode: "0644"
  loop: "{{ databases | dict2items }}"
  loop_control:
    label: "{{ item.key }}"
  when: item.value | int > 5432
```

`dict2items` turns the dictionary into a list of pairs. `int` makes the comparison safe if a port arrives as text. Only `stats.port` is written.

### Key points

- `when` takes an expression without braces, is checked per host, and also per item in a loop.
- Compare versions with the `version` test, not as text.
- `loop` with `dict2items`, `product` or `subelements` covers nested data.
- A registered loop has a list `results`.
- Give a whole list to a module when the module accepts one.

### Questions

Question: How do you loop over a dictionary in Ansible?
Answer: I convert it with `dict2items` and loop over the result. Each item then has `item.key` and `item.value`. For a short output, I set a label in loop_control.

Question: when and loop are on the same task. Which is evaluated first?
Answer: The loop goes through the items, and the condition is evaluated for each one. So `when` can use `item`, and the task is skipped only for items where it is false. If the list itself may be undefined, I loop over `my_list | default([])`.

Question: How do you wait until an application is ready before the next task?
Answer: I call its health address with the uri module, register the result, and use `until` with `retries` and `delay`. A fixed pause is worse, because it is either too short or wastes time.

Question: Why does `when: version > '9.0'` give a wrong answer for version 10.0?
Answer: Both are text, and text is compared character by character, so "1" comes before "9". The test `version is version('9.0', '>')` compares the numbers of the version correctly.

## Handling errors: blocks, rescue and failed_when
A release has six steps. The fourth one fails on one server. Should the server stay half updated? This lesson shows how to decide what a failure is, and what happens after it.

### Deciding what counts as failure

A module says itself whether it failed. For `command` and `shell`, every exit code except 0 is a failure. Some programs do not follow that rule: `grep` returns 1 when it finds nothing, and some tools return 0 although they print an error.

```yaml
- name: Look for old settings
  ansible.builtin.command: grep -c legacy_mode /etc/shop.conf
  register: legacy
  changed_when: false
  failed_when: legacy.rc > 1

- name: Run the import
  ansible.builtin.command: /srv/shop/bin/import
  register: import_run
  failed_when: import_run.rc != 0 or 'ERROR' in import_run.stdout
```

`failed_when` replaces the rule of the module. With `grep`, 0 means found, 1 means not found, and only 2 or more is a real error.

`ignore_errors: true` is different. The task still counts as failed and is shown in red, but the host continues. It hides real problems such as a typing mistake in the command. Use `failed_when` with an exact condition wherever you can.

### Checking before you start

It is better to stop early than in the middle:

```yaml
- name: Check the input
  ansible.builtin.assert:
    that:
      - app_version is defined
      - app_version is match('^\d+\.\d+\.\d+$')
      - ansible_facts['memtotal_mb'] >= 1000
    fail_msg: Set app_version to a version such as 2.4.0
```

`assert` stops with a clear message. `ansible.builtin.fail` with a `when` does the same for one condition.

### Blocks

A **block** groups tasks. `when`, `become`, `tags` and `vars` on the block apply to all of them. And a block can react to failures, like exceptions in a programming language:

```yaml
- name: Update the application
  block:
    - name: Stop the application
      ansible.builtin.service:
        name: shop
        state: stopped

    - name: Point to the new release
      ansible.builtin.file:
        src: "/srv/shop/releases/{{ app_version }}"
        dest: /srv/shop/current
        state: link

  rescue:
    - name: Point back to the old release
      ansible.builtin.file:
        src: "/srv/shop/releases/{{ previous_version }}"
        dest: /srv/shop/current
        state: link

    - name: Stop here with a clear message
      ansible.builtin.fail:
        msg: "Failed at task: {{ ansible_failed_task.name }}"

  always:
    - name: Start the application
      ansible.builtin.service:
        name: shop
        state: started
```

- If a task of `block` fails, the rest of the block is skipped and `rescue` runs.
- `always` runs in every case.
- In `rescue`, `ansible_failed_task` and `ansible_failed_result` say what went wrong.

If all tasks of `rescue` succeed, the failure counts as handled. The host continues with the play, and the recap shows `rescued=1` instead of `failed=1`. That is why the example ends with `fail`: a release that was taken back is not a success, and the pipeline must know it.

A block does not react to a host that becomes **unreachable**, for example because the network fails, so `rescue` and `always` do not run for it. A mistake in the syntax also stops everything before the first task.

### Stopping the other servers

By default, other hosts go on after a failure. Two settings change that:

- `any_errors_fatal: true` on a play stops all hosts as soon as one fails.
- `max_fail_percentage: 20` stops the play when more than 20 percent of the hosts have failed.

Use the first when half a change is worse than none, for example with the members of a cluster.

```yaml
- name: Update the cluster
  hosts: cluster
  any_errors_fatal: true
```

### Reading a failure

```text
TASK [Install the shop] ********************************************
fatal: [web1.example.com]: FAILED! => {"changed": false,
"msg": "No package matching 'shop' is available"}
```

Read `msg` first. For a module that started a command, read `stderr` next. The chapter on troubleshooting has a longer list.

### Exercise

A task runs `/usr/local/bin/backup`. The program returns 0 for success, 3 for "nothing to do" and other codes for errors. Write the task so that 3 is no failure, and only 0 counts as a change. If it fails, a file `/var/run/backup.lock` must be removed in any case.

### Solution

```yaml
- name: Back up
  block:
    - name: Run the backup
      ansible.builtin.command: /usr/local/bin/backup
      register: backup
      failed_when: backup.rc not in [0, 3]
      changed_when: backup.rc == 0
  always:
    - name: Remove the lock
      ansible.builtin.file:
        path: /var/run/backup.lock
        state: absent
```

There is no `rescue`, so a failure stays a failure. `always` still cleans up.

### Key points

- `failed_when` and `changed_when` tell Ansible how to read the result of a command.
- `ignore_errors` hides every kind of failure, so prefer an exact condition.
- `rescue` runs after a failure in the block and makes the host count as healthy again, unless you fail on purpose.
- `any_errors_fatal` and `max_fail_percentage` protect the other hosts.

### Questions

Question: What is the difference between ignore_errors and failed_when?
Answer: `ignore_errors` lets the host continue after any failure, whatever the reason, and the output still shows an error. `failed_when` defines what a failure is, so an expected exit code is a success and a real problem still stops the host.

Question: How do block, rescue and always work together?
Answer: The tasks of the block run in order. If one fails, the rest is skipped and the rescue tasks run. The always tasks run in both cases. If rescue succeeds, the host continues as if nothing had failed.

Question: Your playbook has a rescue that restores the old version, and the pipeline is green after a failed release. Why, and what do you do?
Answer: A successful rescue marks the failure as handled, so the exit code is zero. I add a fail task at the end of rescue, so the old version is restored and the run is still reported as failed.

Question: When do you use any_errors_fatal?
Answer: When hosts depend on each other, such as members of a cluster or a schema change before an application update. Going on with the others after one failure could make things worse, so the whole play stops.
