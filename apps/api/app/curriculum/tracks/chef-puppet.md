---
title: Chef and Puppet
group: devops
summary: Keep many servers in a described state with repeated, checked and tested configuration runs.
aliases: Chef Infra, Progress Chef, Puppet Enterprise, OpenVox, configuration management
---

# Basic

## Describe the state, not the steps
A shell script lists steps: install this, copy that. Run it twice and it may fail or add the same line again. Chef and Puppet work the other way. You describe how a server should be, for example "this package is installed and this service runs", and the tool checks each point and changes only what is different. This is called idempotence: a second run changes nothing. Because it is safe to repeat, the tool runs regularly and also repairs manual changes. The trap is a raw command inside this code. The tool cannot know whether a command is needed, so you must add a condition, or it runs every time.

```ruby
# Chef recipe
package "nginx"

service "nginx" do
  action [:enable, :start]
end

execute "create database" do
  command "createdb shop"
  not_if "psql --list | grep --quiet shop"
end
```

Question: Why does a raw command in Chef or Puppet need a condition, while a package resource does not?
Answer: The tool knows how to check whether a package is installed and skips it. For a raw command it cannot tell whether the work is already done, so without a condition it runs each time.

## How the code is organized
The two tools use different words for similar things. In Chef, a recipe is a file of resources, a cookbook is a package of recipes, templates and default settings, and it is written in Ruby. In Puppet, a manifest is a file of resources, a class groups them, and a module is the package, written in Puppet's own language. In both, a resource is one thing to manage: a package, a file, a service, a user. Write small modules that do one job and take their settings as inputs. Then decide in one separate place which servers get which modules. If you write host names inside a module, nobody else can use it.

```puppet
class web (
  Integer $port = 8080,
) {
  package { 'nginx':
    ensure => installed,
  }
  file { '/etc/nginx/conf.d/app.conf':
    ensure  => file,
    content => epp('web/app.conf.epp', { 'port' => $port }),
    require => Package['nginx'],
    notify  => Service['nginx'],
  }
  service { 'nginx':
    ensure => running,
    enable => true,
  }
}
```

Question: Why should a module take the port as an input instead of having it written in the code?
Answer: Then the same module works for many servers and environments with different settings. The code stays the same and is tested once, while the values live in one separate place.

# Intermediate

## An agent asks a server for its work
The usual setup has a central server and an agent on each machine. In Puppet, the agent collects facts about its machine, such as the system and memory, and sends them. The server combines them with your code into a catalog, which is the full list of wanted resources for that machine. The agent applies it and sends a report. Chef is a little different: the client downloads the cookbooks and calculates the list on the machine itself. Because machines ask by themselves at intervals, a machine that was off catches up later. The price is time: a change does not reach all machines at once. The server is also very powerful, since it decides what runs as root everywhere, so protect it well.

```bash
puppet agent --test --noop   # show what would change, change nothing
puppet agent --test
chef-client --why-run
```

Question: What is one advantage and one disadvantage when servers ask for their configuration instead of receiving it?
Answer: A server that was off or new gets the right state by itself at its next run, and manual changes are repaired. But a change arrives only with the next run, so servers are different for a while.

## Keep settings apart from code
Code says how to set up a web server. Data says that production has 16 workers and test has 2. Keep them apart. Puppet uses Hiera, which looks up a value in a list of files from the most special to the most general: first the file for this machine, then for its environment, then the common one. The first match normally wins. Chef uses attributes with levels of precedence, and cookbook defaults are the weakest. Too many levels are a trap, because nobody can say where a value comes from. Use few, and use the tool's lookup command to explain a value. Passwords must not stand in these files as plain text. Encrypt them or read them from a secret store.

```yaml
# hiera.yaml
version: 5
hierarchy:
  - name: "One machine"
    path: "nodes/%{trusted.certname}.yaml"
  - name: "Environment"
    path: "env/%{server_facts.environment}.yaml"
  - name: "Common"
    path: "common.yaml"
```

Question: A server has a value that nobody expected. How do levels of settings cause this, and how do you find the reason?
Answer: The same setting can exist in several levels, and the more special one wins over the general one. Use the lookup command with its explain option to see which file gave the value.

# Advanced

## Order, notifications and two phases
Order matters: a service cannot start before its package is there. In Puppet, you state relations with `require`, `before` and `notify`, and the agent builds a graph from them. If two resources need each other, the run fails with a dependency cycle. A notification does more than order: it restarts the service, but only when the file really changed. Chef runs resources in the order you write them, but in two phases. First it reads all recipes and collects the resources, then it applies them. Plain Ruby code outside a resource runs in the first phase. So code that reads a file created by an earlier resource finds nothing on the first run and works on the second. Use `lazy` to read the value later.

```ruby
file "/etc/app/id" do
  content "web-01"
end

file "/etc/app/banner" do
  # Without lazy, the read happens before the first file exists.
  content lazy { "This is #{::File.read('/etc/app/id')}" }
end
```

Question: A Chef recipe fails on a new server but works on the second run. What is a typical reason?
Answer: Plain Ruby code runs while the recipes are being read, before any resource is applied. It needs a file or program that the first run only creates later, so the read must be delayed, for example with lazy.

## Changing a thousand servers safely
One wrong line can break every server at the next run, so treat this code like an application. Unit tests check quickly that the right resources are declared. Integration tests apply the code to a fresh machine and check the result, and then run it again to prove that the second run changes nothing. Send a change to a test environment first, then to a few production servers, then to the rest, and watch the reports of failed runs. Reports also show drift: a resource that is corrected in every run means that somebody or something else keeps changing it. Finally, ask whether you still need it. For short-lived servers and containers, finished images replace these tools. They stay useful for long-lived machines, for rules that must hold all the time, and for building the images.

```bash
# Chef: create a machine, apply, check, apply again, remove
kitchen test

# Puppet: check the code before it reaches any server
puppet parser validate manifests/
bundle exec rspec
```

Question: A report shows that the same file is corrected in every run. What does this tell you?
Answer: Something else also changes the file, such as a person, a script or another module, so the two fight each other. Find the second owner and let only one of them manage the file.
