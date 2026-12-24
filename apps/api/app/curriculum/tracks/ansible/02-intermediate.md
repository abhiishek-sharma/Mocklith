---
title: Going further
level: intermediate
---

## Which variable value wins
A variable can be set in many places, and Ansible has a fixed order that decides which one wins. You do not need the full list. Remember the ends and the middle. Role defaults are the weakest, so they are the right place for values users should override. Inventory variables come next, where a host value beats a group value. Variables in the play are stronger, and extra variables given with `-e` on the command line beat everything. A frequent surprise is a role that puts a value in `vars/main.yml` instead of `defaults/main.yml`. It then beats the inventory, and nobody can see why their setting is ignored.

```bash
ansible-inventory -i inventory.yml --host web1.example.com
ansible web1.example.com -i inventory.yml -m ansible.builtin.debug -a "var=http_port"
ansible-playbook -i inventory.yml site.yml -e http_port=8081
```

### Key points

- The role probably sets it in vars/main.yml, which is stronger than inventory variables.

### Questions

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

### Key points

- The handler was waiting for the end of the play and never ran because of the failure.

### Questions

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

### Key points

- A role groups the tasks, templates and defaults for one job, while a collection is a package that can hold modules, plugins and roles.

### Questions

Question: What is the difference between a role and a collection, and why do you pin their versions?
Answer: A role groups the tasks, templates and defaults for one job, while a collection is a package that can hold modules, plugins and roles. Pinned versions make every run use the same code, so an update elsewhere cannot change your servers without review.
