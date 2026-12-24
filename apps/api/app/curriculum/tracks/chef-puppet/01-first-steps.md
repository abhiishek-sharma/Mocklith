---
title: First steps with both tools
level: basic
---

## Configuration management, Chef and Puppet in one picture
A company has 200 servers. Each needs the same users, the same time settings, a monitoring agent and the right version of a web server. If people do this by hand, every server is slightly different after a year. Nobody knows which one has the old setting.

**Configuration management** means that files in Git describe how servers should be, and a tool makes them so. **Chef** and **Puppet** are two tools of this kind. They solve the same problem with different words, so it pays to learn them together.

### Describe the state

A script lists steps. Run it twice, and it adds the same line twice or stops with an error. Chef and Puppet describe a **state**: "the package is installed", "the service runs". The tool looks at each point and acts only when something differs. If you run it again, nothing happens. This is called **idempotence**.

```ruby
server = { package: nil, config: "port 80", running: false }

wanted = [
  [:package, "nginx"],
  [:config, "port 8080"],
  [:running, true]
]

run = lambda do
  changed = wanted.reject { |name, value| server[name] == value }
  changed.each do |name, value|
    puts "  #{name}: #{server[name].inspect} -> #{value.inspect}"
    server[name] = value
  end
  puts "  #{changed.size} of #{wanted.size} changed"
end

puts "first run"
run.call
puts "second run"
run.call
server[:config] = "port 9999"
puts "after a manual change"
run.call
```

Output:
```text
first run
  package: nil -> "nginx"
  config: "port 80" -> "port 8080"
  running: false -> true
  3 of 3 changed
second run
  0 of 3 changed
after a manual change
  config: "port 9999" -> "port 8080"
  1 of 3 changed
```

The last part is important. The usual setup runs every 30 minutes. A manual change is therefore not only forbidden, it is also undone.

### The words

| Idea | Chef | Puppet |
|---|---|---|
| One thing to manage | resource | resource |
| File with resources | recipe | manifest |
| Named group | recipe, custom resource | class, defined type |
| Package of code | cookbook | module |
| Language | Ruby | a language of its own |
| Data about the machine | Ohai, `node` | Facter, `$facts` |
| Settings apart from code | attributes, data bags | Hiera |
| Program on the server | `chef-client` | `puppet agent` |
| Central service | Chef Infra Server | Puppet server |

The largest difference is the language. A Chef recipe is a Ruby program with special words. You can do everything in it, for better and worse. Puppet's language can only describe resources. It is easier to check, and you reach its limits sooner.

### Pull instead of push

Both normally **pull**: an agent on each server asks the central service for its configuration. Ansible, in contrast, **pushes** over SSH when you start it, and needs no agent. Pulling means that a server which was switched off corrects itself later, and that manual changes disappear. The price is an agent on every machine and a central service that you must run and protect.

### Names and editions

Chef is a commercial product with open source code. Its official packages ask you to accept a license. **Cinc** is a free build of the same code by a community. For Puppet, there is the commercial Puppet Enterprise, and **OpenVox** is a community project that continues the open source packages. The language and the commands are the same for practice. Read the license before you use official packages in a company.

### When you need them

For servers that live for years, for many machines with strict rules, and for databases or machines in your own data center, they are a good choice. For containers and for servers that are replaced with each release, finished images do most of the work. Many companies still have both worlds.

### Exercise

A colleague says: "Our installation script is idempotent, because it only runs once on each server." Correct the statement in two sentences.

### Solution

Idempotent does not mean "is run once". It means that a second run is allowed and changes nothing if the state is already right, so the script can run every day and also repair differences.

### Key points

- You describe a state, and the tool changes only what differs.
- Agents pull their configuration regularly, so manual changes are undone.
- Chef recipes are Ruby, and Puppet has a small language of its own.
- Resource, recipe or manifest, cookbook or module are the basic words.

### Questions

Question: What is idempotence, and why does configuration management need it?
Answer: Running the same configuration again changes nothing when the state is already right. Agents run every half hour, so without it they would restart services or add lines again and again. It also makes repairs simple: just run it.

Question: What is the difference between pull and push?
Answer: With pull, an agent on each server fetches its configuration at intervals, as in Chef and Puppet. With push, a central machine connects to the servers and applies changes, as in Ansible. Pull corrects drift by itself, while push gives direct control over the moment.

Question: Name the main difference between Chef and Puppet.
Answer: Chef recipes are Ruby code that runs in the written order, so they are flexible and feel like programming. Puppet has its own declarative language, and the server compiles it to a catalog of resources with dependencies. Puppet is more restricted and easier to check.

## A first Chef recipe
You can try Chef on one Linux machine without a server. Use a virtual machine that you may break. Install Chef Workstation, or the free build Cinc Workstation, which has the same commands with other names.

### The recipe

```ruby
# first.rb
apt_update 'daily' do
  frequency 86_400
  action :periodic
end

package 'nginx'

directory '/srv/shop' do
  owner 'root'
  group 'root'
  mode '0755'
end

file '/srv/shop/index.html' do
  content "<h1>Shop</h1>\n"
  mode '0644'
end

service 'nginx' do
  action [:enable, :start]
end
```

A **resource** has a type, a name in quotes, and a block with **properties**. `action` says what should happen. Each type has a default action: `:install` for `package`, `:create` for `file` and `directory`. A service has the default `:nothing`, so you write it.

The mode is a text with a zero in front. `mode 755` without quotes would be the decimal number and give strange rights.

### Running it

```bash
sudo chef-client --local-mode --why-run first.rb
sudo chef-client --local-mode first.rb
```

`--local-mode` (short `-z`) needs no server. `--why-run` only shows what would change. The output of the second command looks like this:

```text
  * apt_update[daily] action periodic
    - update new lists of packages
  * apt_package[nginx] action install
    - install version 1.26.3 of package nginx
  * directory[/srv/shop] action create
    - create new directory /srv/shop
    - change mode from '' to '0755'
  * file[/srv/shop/index.html] action create
    - create new file /srv/shop/index.html
  * service[nginx] action enable (up to date)
  * service[nginx] action start (up to date)

Infra Phase complete, 4/6 resources updated in 21 seconds
```

`(up to date)` means that nothing had to change. Run it again, and every line says so. Note the first lines: `package` became `apt_package`. Chef chose the right tool for this system. On Red Hat, it would be `dnf_package`.

### The most used resources

| Resource | Manages |
|---|---|
| `package` | software packages |
| `service`, `systemd_unit` | services and unit files |
| `file`, `cookbook_file`, `template` | a file with text, copied, or filled in |
| `remote_file` | a download, with a checksum |
| `directory`, `link` | folders and links |
| `user`, `group` | accounts |
| `cron`, `systemd_unit` | regular jobs |
| `execute`, `bash` | commands, when no resource fits |

### It is Ruby

A recipe may use loops, conditions and variables of Ruby:

```ruby
%w[curl git unzip].each do |name|
  package name
end

if platform_family?('debian')
  package 'ufw'
end
```

`%w[...]` is a list of words. `platform_family?` is a small helper of Chef. Use Ruby for such simple cases. A recipe full of calculations is hard to read.

### When a resource fails

Chef stops at the first error, for example when a package name is wrong. The output names the resource, the file and the line, and the command ends with an exit code that is not zero. Everything before the error stays changed, because there is no automatic way back. Correct the recipe and run it again. The finished parts are skipped, so you lose no time.

### Removing something

If you delete the resource `package 'git'` from the recipe, git stays installed. Chef only cares about what is written. To remove it, write it:

```ruby
package 'git' do
  action :remove
end
```

After all servers have run it, you can delete these lines.

### Exercise

Write a recipe that creates a user `deploy` with a home directory and the shell `/bin/bash`, and a folder `/srv/releases` that belongs to this user. What does the second run show?

### Solution

```ruby
user 'deploy' do
  shell '/bin/bash'
  home '/home/deploy'
  manage_home true
end

directory '/srv/releases' do
  owner 'deploy'
  group 'deploy'
  mode '0755'
end
```

Chef works from top to bottom, so the user exists before the folder needs it. On most Linux systems, a group with the same name is created with the user. The second run shows both resources as "up to date".

### Key points

- A resource has a type, a name, properties and an action.
- chef-client in local mode needs no server, and why-run changes nothing.
- "Up to date" means that the state was already right.
- Deleting a resource from the recipe does not remove the thing from the server.

### Questions

Question: What is a resource in Chef?
Answer: A description of one part of the system, such as a package, file or service, with its wanted state. Chef has a provider for each type and system that checks the present state and changes it only if needed.

Question: You removed a package resource from the recipe. Is the package now removed from the servers?
Answer: No. Chef manages only what the recipe names, so the package stays. I would set the action to remove, let it run on all servers, and delete the resource afterwards.

Question: What does why-run do, and how far can you trust it?
Answer: It shows what Chef would change without doing it. It must guess when a later step depends on an earlier one, for example a service of a package that is not yet installed. So it is a good hint, but no proof.

## A first Puppet manifest
Now the same server with Puppet. Install the agent package of Puppet or of OpenVox. The command `puppet apply` works without a server.

### The manifest

```puppet
# first.pp
package { 'nginx':
  ensure => installed,
}

file { '/srv/shop':
  ensure => directory,
  owner  => 'root',
  group  => 'root',
  mode   => '0755',
}

file { '/srv/shop/index.html':
  ensure  => file,
  content => "<h1>Shop</h1>\n",
  mode    => '0644',
}

service { 'nginx':
  ensure  => running,
  enable  => true,
  require => Package['nginx'],
}
```

A resource begins with its type. In the braces, first comes the **title**, then a colon, then **attributes** with arrows. Most types have `ensure`, the wanted state. The last line says that the service needs the package. Note the capital letter: `package { ... }` declares a resource, and `Package['nginx']` refers to one that exists.

### Running it

```bash
puppet parser validate first.pp
sudo puppet apply --noop first.pp
sudo puppet apply first.pp
```

`validate` checks only the syntax. `--noop` means "no operation" and shows what would change.

```text
Notice: Compiled catalog for web1.example.com in environment production
  in 0.42 seconds
Notice: /Stage[main]/Main/Package[nginx]/ensure: created
Notice: /Stage[main]/Main/File[/srv/shop]/ensure: created
Notice: /Stage[main]/Main/File[/srv/shop/index.html]/ensure: defined
  content as '{sha256}5f7c...'
Notice: Applied catalog in 18.31 seconds
```

A second run shows only the first and the last line. Two steps are visible here: Puppet first **compiles** the manifest to a **catalog**, a complete list of resources, and then **applies** it.

### Each thing only once

In Puppet, a resource with the same type and title may exist only once in a catalog. If two files both declare `package { 'curl': }`, the compilation stops with `Duplicate declaration`. That seems annoying, but it protects you: two places could want different versions. Put the shared package into one class, or use the function `ensure_packages` from the standard library module.

### Asking the system

```bash
sudo puppet resource service nginx
puppet describe file --short
facter os.family
```

`puppet resource` writes the present state of a thing as Puppet code. That is a quick way to begin a manifest for an existing server. `puppet describe` shows the documentation of a type.

### The most used types

| Type | Manages |
|---|---|
| `package` | software, with `ensure => installed`, a version, or `absent` |
| `file` | files, folders and links |
| `service` | services |
| `user`, `group` | accounts |
| `cron` | regular jobs |
| `exec` | commands, when no type fits |

Others come from modules, such as `file_line` for one line in a file, or `apt::source` for a package source.

### Variables and conditions

```puppet
$tools = ['curl', 'git', 'unzip']
package { $tools:
  ensure => installed,
}

if $facts['os']['family'] == 'Debian' {
  package { 'ufw':
    ensure => installed,
  }
}

$web_user = $facts['os']['family'] ? {
  'Debian' => 'www-data',
  default  => 'nginx',
}
```

A list as the title declares several resources. The question mark is a **selector**, which chooses a value. A variable can be set only once in its scope. There is no `$x = $x + 1`, because the manifest describes a state and not a sequence.

Texts in double quotes fill in variables, as in `"/home/${name}"`. Texts in single quotes do not. Write braces around the name, or `$name_old` would be read as one variable.

### Exercise

Write the manifest for the user `deploy` with the folder `/srv/releases`, like in the Chef lesson. Do you need `require`?

### Solution

```puppet
user { 'deploy':
  ensure     => present,
  shell      => '/bin/bash',
  home       => '/home/deploy',
  managehome => true,
}

file { '/srv/releases':
  ensure => directory,
  owner  => 'deploy',
  group  => 'deploy',
  mode   => '0755',
}
```

It works without `require`. Puppet knows that a file needs its owner, if this user is in the same catalog, and orders them itself. The same is true for a file and its folder. Between a package and its service, there is no such rule, so you state it.

### Key points

- A resource has a type, a title and attributes, mostly with ensure.
- Small letters declare a resource, and capital letters refer to one.
- Puppet compiles a catalog first and then applies it.
- The same resource may be declared only once.
- Variables cannot be changed after they were set.

### Questions

Question: What is a catalog in Puppet?
Answer: The compiled result for one machine: the list of all resources with their values and the relations between them. All conditions and variables are already resolved. The agent applies it and reports the result.

Question: Why does Puppet stop with a duplicate declaration?
Answer: The same type and title was declared in two places. Puppet cannot know which one is right, so it refuses. The solution is one class that owns the resource, or a function such as ensure_packages for harmless cases.

Question: What is the difference between package and Package in a manifest?
Answer: The small form declares a resource. The capital form with brackets is a reference to a declared one, used for relations such as require and notify.

## Commands without a resource: guards and conditions
Not everything has a resource type. You must create a database, import a key or run an installer. Both tools can run any command. But a command has no state that the tool could check, so it would run every time.

### The problem

```ruby
execute 'create the database' do
  command 'createdb shop'
end
```

The first run works. The second fails, because the database exists. With other commands it is worse: they succeed each time and add another line to a file, 48 times a day.

### Guards in Chef

A **guard** decides if the action is needed.

```ruby
execute 'create the database' do
  command 'createdb shop'
  user 'postgres'
  not_if "psql -lqt | cut -d '|' -f 1 | grep -qw shop", user: 'postgres'
end

execute 'unpack the tool' do
  command 'tar xzf /var/cache/tool-2.1.tgz -C /opt'
  creates '/opt/tool-2.1/bin/tool'
end
```

`not_if` skips when the command succeeds, and `only_if` runs only when it does. Both accept a text, which is run in a shell, or a Ruby block: `only_if { ::File.exist?('/etc/shop.key') }`. The two colons mean Ruby's own `File` class. `creates` is a short form for "not if this file exists".

A common mistake is `not_if { 'grep -q x /etc/file' }`. The braces make it a Ruby block that only returns a text. A text counts as true, so the resource is always skipped.

```ruby
def skipped?(guard)
  guard.respond_to?(:call) ? !!guard.call : system(guard)
end

puts "text, command fails:  #{skipped?('false')}"
puts "text, command works:  #{skipped?('true')}"
puts "block with a text:    #{skipped?(-> { 'false' })}"
```

Output:
```text
text, command fails:  false
text, command works:  true
block with a text:    true
```

### Conditions in Puppet

```puppet
exec { 'create the database':
  command  => 'createdb shop',
  path     => ['/usr/bin', '/bin'],
  user     => 'postgres',
  provider => shell,
  unless   => "psql -lqt | cut -d '|' -f 1 | grep -qw shop",
}

exec { 'unpack the tool':
  command => 'tar xzf /var/cache/tool-2.1.tgz -C /opt',
  path    => ['/usr/bin', '/bin'],
  creates => '/opt/tool-2.1/bin/tool',
}
```

| Chef | Puppet | Meaning |
|---|---|---|
| `not_if` | `unless` | skip when the test succeeds |
| `only_if` | `onlyif` | run only when the test succeeds |
| `creates` | `creates` | skip when the file exists |
| `action :nothing` with a notification | `refreshonly => true` | run only when another resource changed |

Puppet demands full paths or the attribute `path`. The first test uses pipes, so the resource has `provider => shell`. It runs the command and the tests in a shell.

### Run only after a change

Some commands belong to a file: reload the system settings after a new file in `/etc/sysctl.d`.

```puppet
file { '/etc/sysctl.d/60-shop.conf':
  content => "net.core.somaxconn = 1024\n",
  notify  => Exec['load kernel settings'],
}
exec { 'load kernel settings':
  command     => '/usr/sbin/sysctl --system',
  refreshonly => true,
}
```

In Chef, the `execute` resource has `action :nothing`, and the file has `notifies :run, 'execute[load kernel settings]'`.

There is a weak point. If the file is written and the run is then aborted before the command, the next run sees a correct file and does not notify again. For important steps, a real test with `unless` is safer.

### Look for a resource first

Before you write a command, check in this order: a built-in resource, a module or cookbook from the community, and only then a command with a guard. `command 'useradd ...'` is a sign that somebody did not look.

Do not download a script from the internet and pipe it into a shell. Use `remote_file` in Chef or `file` with an `https` source and a checksum in Puppet, so that you know what you run.

### Exercise

This resource appends a line in every run. Correct it with a guard, and then name a better way.

```ruby
execute 'limit' do
  command 'echo "shop soft nofile 65536" >> /etc/security/limits.conf'
end
```

### Solution

```ruby
file '/etc/security/limits.d/shop.conf' do
  content "shop soft nofile 65536\n"
  mode '0644'
end
```

A guard would be `not_if 'grep -q "^shop soft nofile" /etc/security/limits.conf'`. It stops the repetition, but an old value would stay for ever, since the line is found. The better way owns a whole file in the folder that the system reads in addition. Then the content is always exactly what the recipe says.

### Key points

- A command needs a guard, because the tool cannot see if it is necessary.
- In Chef, a guard in braces is Ruby, and a guard in quotes is a shell command.
- refreshonly and action :nothing run a command only after a change.
- Own a whole file instead of adding lines to a shared one.

### Questions

Question: Why does an exec or execute resource need a condition, but a package does not?
Answer: The package resource can ask the system if the package is installed. A command is only a text for the tool, so it cannot know if the work is already done. The guard gives this test.

Question: What is wrong with not_if { 'test -f /tmp/x' } in Chef?
Answer: The braces are a Ruby block, and it returns a non-empty text, which is always true. The resource is never executed. Write the command without braces, or use File.exist? in the block.

Question: What is the danger of a command that runs only after a notification?
Answer: If the run stops between the change and the command, the notification is lost. The next run finds the file in the right state and does not notify. A condition that tests the real effect does not have this problem.
