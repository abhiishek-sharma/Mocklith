---
title: Inside Ansible and troubleshooting
level: advanced
---

## What happens when a task runs
When a task fails with a strange message, it helps to know the way from your YAML line to the change on the server. Every piece on this way is a **plugin** of some kind, and each can be the cause.

### From task to result

1. The **strategy** plugin picks the next task and the hosts for it, up to the number of forks.
2. A worker process on the control node collects all variables for this host, evaluates `when`, and fills in the `{{ }}` expressions in the arguments.
3. The **action plugin** runs, on the control node. Most modules use a general one. Some have their own: `template` renders the file here and then hands it to the `copy` module.
4. The module is packed together with the parts of Ansible that it imports and with its arguments. For Python modules, this package is called **AnsiballZ**: one Python file with a compressed archive inside.
5. The **connection** plugin sends the package to the host and starts it, with the **become** plugin around it, for example `sudo`.
6. The module does its work and prints one JSON document.
7. The control node reads the JSON, applies `changed_when` and `failed_when`, stores `register`, notifies handlers and tells the **callback** plugins, which print the output.

So `when`, templates and lookups are evaluated on the control node, and only the module itself runs on the host.

### Looking at it

```bash
ansible web1.example.com -m ansible.builtin.ping -vvv
```

```text
<web1.example.com> ESTABLISH SSH CONNECTION FOR USER: admin
<web1.example.com> SSH: EXEC ssh ... 'mkdir -p ~/.ansible/tmp/...'
<web1.example.com> PUT /home/me/.ansible/tmp/... TO /home/admin/.ansible/tmp/...
<web1.example.com> SSH: EXEC ssh ... 'sudo -H -S -n -u root /usr/bin/python3 ...'
<web1.example.com> SSH: EXEC ssh ... 'rm -f -r ~/.ansible/tmp/...'
```

You see the steps: create a folder, copy, run with sudo, delete. With pipelining, the first, second and last disappear.

Set `ANSIBLE_KEEP_REMOTE_FILES=1` with pipelining off, and the package stays on the host. You can then start it there by hand, or run it with the argument `explode` to unpack it into readable files. That is useful when you write modules.

### The kinds of plugins

| Kind | Runs on | Example |
|---|---|---|
| module | managed host | `copy`, `user` |
| action | control node | `template`, `assert` |
| connection | control node | `ssh`, `local`, `winrm`, `community.docker.docker` |
| become | control node | `sudo`, `su` |
| lookup | control node | `file`, `env` |
| filter, test | control node | `combine`, `version` |
| inventory | control node | `amazon.aws.aws_ec2` |
| callback | control node | `profile_tasks` |
| strategy | control node | `linear`, `free` |

`ansible-doc -t lookup -l` lists all plugins of one kind.

### Hosts without Python

The modules `raw` and `script` need no Python on the host. `raw` sends a command as it is. So the first task for a very small system can install Python:

```yaml
- name: Prepare new hosts
  hosts: new
  gather_facts: false
  become: true
  tasks:
    - name: Install Python if it is missing
      ansible.builtin.raw: test -e /usr/bin/python3 || apt-get install -y python3
      changed_when: false

    - name: Now collect facts
      ansible.builtin.setup:
```

`gather_facts: false` is necessary, because collecting facts needs Python.

### Windows, network devices and containers

Only the connection and the modules differ:

- **Windows** hosts are reached over WinRM, PowerShell remoting or SSH. The modules are written in PowerShell and live in `ansible.windows`, for example `ansible.windows.win_service`. `become` uses `runas`. The control node itself must be Linux or macOS.
- **Network devices** such as switches usually cannot run Python. The module runs on the control node and talks to the device through the connection `ansible.netcommon.network_cli` or a device API.
- **Containers** can be reached with `community.docker.docker` as the connection. But a running container should normally not be configured from outside. Build a new image instead.
- **APIs** need no host at all. Use `hosts: localhost` with `connection: local` and `gather_facts: false`.

### The Python that runs the module

Ansible looks for a suitable Python on the host, and newer versions of ansible-core drop support for old Python versions, on both sides. So an update on the control node can lose the connection to your oldest servers. Before you update, read the list of supported versions in the release notes, and keep an older execution environment for old hosts. `ansible_python_interpreter` sets the path for a host or group.

### Exercise

A task contains `src: "{{ lookup('ansible.builtin.file', '/etc/shop/token') }}"`. The file exists on every managed host, but the task fails and says that the file was not found. Explain the reason with the steps above, and correct it.

### Solution

The expression is evaluated in step 2, on the control node, so the lookup searches the file there. Read the remote file with a module first:

```yaml
- name: Read the token from the host
  ansible.builtin.slurp:
    src: /etc/shop/token
  register: token_file
  no_log: true
```

Then use `token_file.content | b64decode | trim` in the later task. `slurp` runs on the host, in step 6.

### Key points

- Expressions, templates and lookups are evaluated on the control node, and modules run on the host.
- A module is sent as one Python package and answers with JSON.
- `-vvv` shows every connection step.
- `raw` works without Python, and most other modules need it.
- Windows and network devices use other connections and modules, but the same playbook language.

### Questions

Question: Describe what happens between a task in YAML and the change on the server.
Answer: On the control node, Ansible collects the variables, checks the condition and fills in the arguments. It packs the module with them, sends it over SSH, and runs it with the host's Python, through sudo if needed. The module prints JSON, which Ansible uses for changed, register and handlers.

Question: How can you manage a host that has no Python?
Answer: I turn off fact gathering and use the raw module, which only sends a command over SSH, to install Python. After that, normal modules work. For network devices without Python, the modules run on the control node and use a special connection.

Question: Where does the template module do its work?
Answer: In two places. An action plugin on the control node renders the Jinja2 template. The finished content is then sent to the host, and the copy module compares and writes it.

## Writing your own module and filter
Your company has a small service that manages feature flags in a JSON file. With `command`, you would need tricks for idempotence. A module of your own makes the task clean, and it is less work than most people expect.

### Is a module needed?

Try the simpler ways first: an existing module, `uri` for an HTTP API, a template for a file, or `command` with `creates` and `changed_when`. Write a module if several playbooks need the same check and change, or if the logic in YAML gets hard to follow.

### The core logic

A module follows the pattern that you know: read, compare, change, report. Write the logic as a plain function, so you can test it without Ansible:

```python
def plan_flag(flags, name, state):
    """Return the new flags and whether they differ."""
    new = dict(flags)
    if state == "absent":
        new.pop(name, None)
    else:
        new[name] = state == "on"
    return new, new != flags


flags = {"new_cart": True}
print(plan_flag(flags, "fast_search", "on"))
print(plan_flag(flags, "new_cart", "on"))
print(plan_flag(flags, "new_cart", "absent"))
```

Output:
```text
({'new_cart': True, 'fast_search': True}, True)
({'new_cart': True}, False)
({}, True)
```

The second call changes nothing, so the module will report `changed: false`. The original dictionary is never modified, which makes check mode easy.

### The module

Put the file into `library/feature_flag.py` beside your playbook, into the folder `library` of a role, or into `plugins/modules` of a collection:

```python
#!/usr/bin/python
import json
import os

from ansible.module_utils.basic import AnsibleModule


def main():
    module = AnsibleModule(
        argument_spec={
            "path": {"type": "path", "required": True},
            "name": {"type": "str", "required": True},
            "state": {"choices": ["on", "off", "absent"], "default": "on"},
        },
        supports_check_mode=True,
    )
    path = module.params["path"]
    flags = {}
    if os.path.exists(path):
        try:
            with open(path) as source:
                flags = json.load(source)
        except ValueError as error:
            module.fail_json(msg=f"{path} is not valid JSON: {error}")

    new, changed = plan_flag(flags, module.params["name"], module.params["state"])
    if changed and not module.check_mode:
        temporary = os.path.join(module.tmpdir, "flags.json")
        with open(temporary, "w") as target:
            json.dump(new, target, indent=2)
        module.atomic_move(temporary, path)
    module.exit_json(changed=changed, flags=new)


if __name__ == "__main__":
    main()
```

The function `plan_flag` from above belongs into the same file. The important parts are:

- `argument_spec` describes the arguments. Ansible checks types, required values and choices before your code runs. An argument with `"no_log": True` is hidden in logs.
- `supports_check_mode=True` is a promise that the module changes nothing when `module.check_mode` is true.
- `fail_json` ends with an error message, and `exit_json` ends with a success. Exactly one JSON document is printed.
- `atomic_move` replaces the file in one step, so no program ever reads half a file.

> Never use `print` in a module. Extra text beside the JSON can make the result unreadable. The message "MODULE FAILURE" with a Python traceback means that your code raised an exception that it did not catch.

### Using it

```yaml
- name: Switch the fast search on
  feature_flag:
    path: /etc/shop/flags.json
    name: fast_search
    state: "on"
  notify: Restart shop
```

The quotes around `"on"` matter, because YAML reads a plain `on` as true.

To run commands from a module, use `module.run_command(["shopctl", "status"])`. It takes a list, uses no shell, and returns the exit code, the output and the error text.

### A filter plugin

A filter is simpler. It is a Python function that runs on the control node. The file goes into `filter_plugins/shop.py` beside the playbook, or into `plugins/filter` of a collection:

```python
def to_flag_args(flags):
    """Turn {'a': True, 'b': False} into '--a --no-b'."""
    parts = []
    for name in sorted(flags):
        parts.append(f"--{name}" if flags[name] else f"--no-{name}")
    return " ".join(parts)


class FilterModule:
    def filters(self):
        return {"to_flag_args": to_flag_args}


print(FilterModule().filters()["to_flag_args"]({"trace": False, "cache": True}))
```

Output:
```text
--cache --no-trace
```

The last line is only there to try it. In a playbook, you write `{{ flags | to_flag_args }}`. `sorted` keeps the order stable, so that a template does not change without a reason.

### Testing

Test the logic with normal Python tests. Test the whole module in a Molecule scenario, with the idempotence step. Then document the arguments in a variable named `DOCUMENTATION` in the file, so that `ansible-doc` can show them.

### Exercise

Extend `plan_flag` with an argument `prefix`. With `state="absent"` and a prefix, all flags whose name starts with it are removed. Show that a second call reports no change.

### Solution

```python
def plan_flag(flags, name=None, state="on", prefix=None):
    if state == "absent" and prefix:
        new = {k: v for k, v in flags.items() if not k.startswith(prefix)}
    elif state == "absent":
        new = {k: v for k, v in flags.items() if k != name}
    else:
        new = {**flags, name: state == "on"}
    return new, new != flags


flags = {"beta_cart": True, "beta_menu": False, "search": True}
first, changed = plan_flag(flags, state="absent", prefix="beta_")
print(first, changed)
print(plan_flag(first, state="absent", prefix="beta_"))
```

Output:
```text
{'search': True} True
({'search': True}, False)
```

Comparing the old and the new state gives the right `changed` for every case, without a separate rule.

### Key points

- A module reads the state, compares, changes only if needed, and prints one JSON document.
- Keep the logic in a function that you can test without Ansible.
- `supports_check_mode` means that you really change nothing in check mode.
- Filters are Python functions on the control node, modules run on the host.

### Questions

Question: When do you write your own module instead of using command?
Answer: When the same check and change is needed in several places, or when making command idempotent needs many extra tasks. A module checks its arguments, supports check mode and reports changed correctly. For a single simple case, command with creates or changed_when is enough.

Question: What must a module do to support check mode?
Answer: It declares `supports_check_mode=True` and looks at `module.check_mode` before each change. It still computes whether something would change and reports that. If a module does not declare it, Ansible skips the task in check mode.

Question: How does a module give its result back to Ansible?
Answer: It prints one JSON document, which the helpers exit_json and fail_json do. The document contains changed, and other values that the playbook can register. Anything else on standard output can make the result unreadable.

## Troubleshooting playbooks
A run fails, and somebody waits for you. A fixed order of questions is faster than guessing: Can Ansible reach the host? Is the YAML right? Does the variable have the value that I think? What did the module say?

### More details

```bash
ansible-playbook site.yml --limit web1.example.com -vvv
ansible-playbook site.yml --start-at-task "Write the settings"
ansible-config dump --only-changed
ansible-inventory --host web1.example.com
```

One `-v` shows the results of tasks, `-vvv` shows the connection, and `-vvvv` adds the messages of SSH itself. `ansible-config dump --only-changed` lists every setting that differs from the default and where it comes from. Always limit the search to one host.

### Common messages

| Message | Meaning and next step |
|---|---|
| `UNREACHABLE! Failed to connect to the host via ssh` | network, name, user or key: try plain `ssh` with the same user |
| `Missing sudo password` | add `-K` or allow sudo without a password for this user |
| `couldn't resolve module/action 'x.y.z'` | collection not installed, or a typing mistake |
| `'port' is undefined` | wrong name, wrong group file, or the variable of another host |
| `The conditional check ... failed` | error inside `when`, read the part after it |
| `mapping values are not allowed here` | YAML: a colon in a text without quotes, or wrong indentation |
| `The requested handler 'x' was not found` | the name in notify does not match exactly |
| `Could not get lock /var/lib/dpkg/lock-frontend` | another package manager is running, often automatic updates |
| `MODULE FAILURE` | the module crashed: read the traceback, often a problem with Python on the host |
| `Permission denied` in the middle of a task | `become` is missing, or the user has no right to the path |

For the lock of the package manager, `ansible.builtin.apt` has the option `lock_timeout`, which waits instead of failing.

### Looking at values

```yaml
- name: Show what this host sees
  ansible.builtin.debug:
    msg:
      port: "{{ shop_port }}"
      type: "{{ shop_port | type_debug }}"
      groups: "{{ group_names }}"
```

`type_debug` tells you whether a value is a number or a text, which explains many failing comparisons. Write `verbosity: 2` in the debug task, and it appears only with `-vv`. Then it can stay in the code.

### The debugger

Set `debugger: on_failed` on a task or a play, and the run stops with a prompt when a task fails:

```text
[web1.example.com] TASK: Write the settings (debug)> p task.args
[web1.example.com] TASK: Write the settings (debug)> p task_vars['shop_port']
[web1.example.com] TASK: Write the settings (debug)> task_vars['shop_port'] = 8080
[web1.example.com] TASK: Write the settings (debug)> update_task
[web1.example.com] TASK: Write the settings (debug)> redo
```

`p` prints, `redo` runs the task again, `continue` goes on, and `quit` stops. It saves time when the failing task comes after ten slow minutes.

### Unreachable is not failed

**Unreachable** means that the connection did not work, so the module never ran. **Failed** means that the module ran and reported an error. The difference matters, because `rescue` and `ignore_errors` react only to failures. For a host that may be down, use `ignore_unreachable: true` on the task.

If a host becomes unreachable in the middle of a run, ask what the playbook just did. A changed firewall, a changed SSH setting or a restarted network service are the usual reasons. Before such a change, start a small job on the host that undoes it after five minutes, and cancel it when the connection still works.

### It works here but not there

When one host behaves differently, compare instead of guessing:

1. `ansible-inventory --host` for both, and compare the results.
2. The facts of both: system version, Python version, architecture.
3. The groups of both. A host in one more group gets other variables.
4. The history: which host was changed by hand or created later?

When one control node behaves differently, compare `ansible --version`, `ansible-config dump --only-changed` and `ansible-galaxy collection list`.

### After an update of Ansible

New versions of ansible-core remove old features after a warning period. The warnings are printed in purple for months, and people ignore them. Read them, because each one names something that will stop working. Before an update, run the pipeline with the new version against the test system. Frequent causes of trouble are conditions that do not give a boolean, undefined variables that were silently accepted before, and hosts with an old Python.

### Exercise

A play fails on 3 of 50 hosts with `'app_port' is undefined`. The variable is in `group_vars/app.yml`. Write the commands that you run, and the most likely reason.

### Solution

```bash
ansible-inventory --graph app
ansible-inventory --host web17.example.com
```

The most likely reason is that these three hosts are not in the group `app`, for example because somebody added them only to `web`. The first command shows the members of the group. The second shows that `app_port` is missing for the host. Add the hosts to the group. Do not add a default to the template, because that would hide the mistake.

### Key points

- Limit the search to one host and use `-vvv`.
- `ansible-inventory --host` and a debug task answer most questions about variables.
- Unreachable means that the connection failed, failed means that the module reported an error.
- Compare a good host with a bad one instead of guessing.
- Deprecation warnings announce what breaks in a later version.

### Questions

Question: What is the difference between unreachable and failed in the recap?
Answer: Unreachable means that Ansible could not connect, so nothing ran on the host. Failed means that a module ran and returned an error. Rescue blocks and ignore_errors handle failures only, so an unreachable host leaves the play.

Question: A variable is undefined on some hosts only. How do you proceed?
Answer: I compare the output of `ansible-inventory --host` for a good and a bad host, and look at the groups with `--graph`. Usually the bad hosts are missing from the group whose file defines the variable. I fix the inventory and do not hide the problem with a default.

Question: How do you debug a task that fails after a long run?
Answer: I repeat it for one host with `--limit` and `--start-at-task`, with `-vvv`. If it depends on earlier results, I set `debugger: on_failed`, look at the arguments and variables in the prompt, correct them, and run the task again there.
