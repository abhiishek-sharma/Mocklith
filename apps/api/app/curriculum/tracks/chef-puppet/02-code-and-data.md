---
title: Code, data and the central server
level: intermediate
---

## Cookbooks, attributes and templates in Chef
One recipe file is enough for a test. For real work, you need files, default settings, tests and a version number. In Chef, all of this together is a **cookbook**.

### The structure

```bash
chef generate cookbook cookbooks/web
```

```text
cookbooks/web/
  metadata.rb            name, version, dependencies
  attributes/default.rb  default settings
  recipes/default.rb     the main recipe
  recipes/firewall.rb    called web::firewall
  templates/site.conf.erb
  files/                 files that are copied as they are
  resources/             your own resource types
  spec/ and test/        tests
  Policyfile.rb          what runs on a server, with versions
```

`web` in a list of recipes means `web::default`. A recipe loads another one with `include_recipe 'web::firewall'`. If it belongs to another cookbook, `metadata.rb` needs `depends 'other_cookbook'`.

### Attributes

Settings that may differ between servers are **attributes**:

```ruby
# attributes/default.rb
default['web']['port'] = 8080
default['web']['domain'] = 'shop.example.com'
default['web']['workers'] = 2
```

A recipe reads them with `node['web']['port']`. `node` is the object for the present server. It contains your settings and also the facts that Chef collected. Put your settings under the name of the cookbook, so that they do not clash with others.

### Templates

A **template** is a file with gaps. Chef uses **ERB**, a part of Ruby. `<%= ... %>` writes a value, and `<% ... %>` runs code without writing anything.

```ruby
# recipes/default.rb
package 'nginx'

template '/etc/nginx/conf.d/shop.conf' do
  source 'site.conf.erb'
  variables(
    domain: node['web']['domain'],
    port: node['web']['port'],
    backends: ['10.0.1.10:9000', '10.0.1.11:9000']
  )
  mode '0644'
  notifies :reload, 'service[nginx]'
end

service 'nginx' do
  action [:enable, :start]
end
```

In the template, the variables have an `@`. You can try this in plain Ruby, since ERB belongs to the language:

```ruby
require "erb"

text = <<~SITE
  upstream shop {
  <% @backends.each do |address| -%>
    server <%= address %>;
  <% end -%>
  }
  server {
    listen <%= @port %>;
    server_name <%= @domain %>;
  }
SITE

@domain = "shop.example.com"
@port = 8080
@backends = ["10.0.1.10:9000", "10.0.1.11:9000"]
puts ERB.new(text, trim_mode: "-").result(binding)
```

Output:
```text
upstream shop {
  server 10.0.1.10:9000;
  server 10.0.1.11:9000;
}
server {
  listen 8080;
  server_name shop.example.com;
}
```

The dash in `-%>` removes the line break, so that the loop leaves no empty lines.

Chef compares the finished text with the file on the server. It writes and notifies only if they differ. So a template must not contain the current time, or it changes in every run.

### Checking before replacing

```ruby
  verify 'nginx -t -c %{path}'
```

With `verify`, Chef writes the new content to a temporary file, runs the command, and replaces the real file only when it succeeds. For nginx, this works when the template is the main configuration file. A part in `conf.d` is not a complete configuration. Then check in a separate step before the reload.

### Wrapper cookbooks

Many cookbooks exist already, for example for databases. Do not copy and change them, because you would lose the updates. Write a small cookbook of your own that sets attributes or uses their resources, and adds what is missing. This is called a **wrapper cookbook**.

### Exercise

Add a setting `maintenance` with the default `false`. When it is true, the site should answer 503. Change the attribute file, the recipe and the template.

### Solution

```ruby
# attributes/default.rb
default['web']['maintenance'] = false
```

In the recipe, add `maintenance: node['web']['maintenance']` to the variables. In the template, within the `server` block:

```erb
<% if @maintenance -%>
  return 503;
<% end -%>
```

When the attribute changes, the text of the file changes, so Chef writes it and reloads nginx. Nothing else is needed.

### Key points

- A cookbook holds recipes, default settings, templates, files and tests with one version.
- Attributes are the inputs, stored under the name of the cookbook.
- Templates use ERB, and variables appear with an at sign.
- Chef writes a file only if the text differs, so templates must be deterministic.
- Extend community cookbooks with a wrapper.

### Questions

Question: What is the difference between a recipe and a cookbook?
Answer: A recipe is one file with resources. A cookbook is the package around it, with several recipes, attributes, templates, files, own resources, metadata and tests. The cookbook has the version and is what you share.

Question: What is a wrapper cookbook?
Answer: A small cookbook of your own that uses a community cookbook, sets its attributes or resources and adds local rules. The original stays unchanged, so you can take new versions.

Question: A template resource reports a change in every run. What may be the reason?
Answer: The text differs each time, for example because of a date, a random value or a list in changing order. Or another program or recipe also changes the file. I compare two versions and sort lists before I write them.

## Modules, classes and templates in Puppet
In Puppet, the package of code is a **module**. Its main part is a **class**: a named group of resources with inputs.

### The structure

```text
modules/web/
  metadata.json         name, version, dependencies
  manifests/init.pp     class web
  manifests/config.pp   class web::config
  templates/site.conf.epp
  files/robots.txt
  data/common.yaml      defaults of the module
  hiera.yaml
  spec/                 tests
```

The file name follows from the class name, and Puppet finds the file by it. `web` is in `init.pp`, and `web::config` in `config.pp`. If they do not match, you see "Could not find class". The tool `pdk new module web` (Puppet Development Kit) creates the structure.

### A class with parameters

```puppet
# manifests/init.pp
class web (
  Integer[1024, 65535]     $port     = 8080,
  String[1]                $domain   = 'shop.example.com',
  Array[String[1]]         $backends = [],
  Enum['running', 'stopped'] $service = 'running',
) {
  contain web::install
  contain web::config
  contain web::service

  Class['web::install']
  -> Class['web::config']
  ~> Class['web::service']
}
```

```puppet
# manifests/config.pp
class web::config {
  file { '/etc/nginx/conf.d/shop.conf':
    ensure  => file,
    content => epp('web/site.conf.epp', {
      'port'     => $web::port,
      'domain'   => $web::domain,
      'backends' => $web::backends,
    }),
  }
}
```

The **data types** in front of the parameters are checked at compile time. A port `'80a'` stops the compilation before any server is touched. `Optional[String]` also allows no value, which is `undef`.

The arrows set the order: `->` means "before", and `~>` means "before, and notify". So a changed configuration restarts the service. `contain` keeps the resources of a class inside the outer class, so that order works for the whole. With `include`, they could float out.

### Declaring a class

```puppet
include web

class { 'web':
  port => 9090,
}
```

`include` can be written many times, and the class is still applied once. The second form sets parameters in the code, but it may appear only once. Use `include` and give the values through Hiera, which the next lesson shows.

### Templates with EPP

**EPP** is ERB with the Puppet language. Parameters are declared at the top:

```epp
<%- | Integer $port,
      String $domain,
      Array[String] $backends,
| -%>
upstream shop {
<% $backends.each |$address| { -%>
  server <%= $address %>;
<% } -%>
}
server {
  listen <%= $port %>;
  server_name <%= $domain %>;
}
```

If a parameter is missing or has the wrong type, the compilation fails. ERB templates in Ruby also work, with the function `template`, but they get all variables without a check. Prefer EPP.

For files without gaps, use `source => 'puppet:///modules/web/robots.txt'`. This address means the folder `files` of the module `web`. The word `files` is not part of it, which confuses many people.

### Validating the result

`file` has the attribute `validate_cmd`, for example `'/usr/sbin/sshd -t -f %'`. The percent sign is the temporary file. As in Chef, the file must be complete for the check.

### Modules from others

The **Puppet Forge** is the public place for modules. Look at the date of the last release, the supported systems and the tests. `puppetlabs-stdlib` is needed by nearly all others. It brings many functions and types such as `Stdlib::Port` and `Stdlib::Absolutepath`. Fix the versions of all modules in one file, the `Puppetfile`, which a later lesson covers.

### Exercise

A colleague wrote a class with `if $facts['networking']['hostname'] == 'web7' { $port = 9090 }`. Say why this is a problem, and what the class should look like.

### Solution

The module now knows one certain server. Nobody else can use it, and when `web7` is replaced, the special case is lost or stays for ever. The class should have the parameter `$port` with a type and a default. The value 9090 for this server belongs to the data, for example `web::port: 9090` in the Hiera file of the node. Then the reason can stand next to it as a comment.

### Key points

- A module contains classes, templates, files and data, and file names follow class names.
- Typed parameters find wrong values before a server is touched.
- Install, configure and serve, with arrows for order and notification.
- include is safe to repeat, and values come from Hiera.
- Module code must not know single servers.

### Questions

Question: What is the difference between include and the resource-like declaration of a class?
Answer: include can be used many times and takes parameters from Hiera. The form with class and braces sets parameters in the code and may be used only once, otherwise there is a duplicate declaration. For most cases, include with Hiera is better.

Question: What does the arrow with the tilde mean?
Answer: The left side is applied first, and if it changed, the right side is notified. A service then restarts, and an exec with refreshonly runs. The plain arrow sets only the order.

Question: Why do you give data types to class parameters?
Answer: Puppet checks them while it compiles the catalog. A wrong port or an empty name stops the run with a clear message before any server is changed. They also document what the class expects.

## Facts and Hiera: data for Puppet
The class `web` is the same everywhere. But test needs one worker, production needs sixteen, and one old server needs another port. These differences are data, and they should not stand in the code.

### Facts

Before each run, **Facter** collects facts about the machine:

```bash
facter os.name os.release.major memory.system.total_bytes
facter networking.ip processors.count
```

In code, they are in `$facts`, for example `$facts['processors']['count']`. The hash `$trusted` is different: its values come from the certificate of the machine. An attacker who controls a server can lie about its facts, but not about its certificate. So decide about secrets and roles with `$trusted`.

You can add facts of your own. The simplest way is a file on the server, for example `/etc/puppetlabs/facter/facts.d/site.yaml` with the line `datacenter: berlin`. A module can also bring a small Ruby program:

```ruby
# lib/facter/shop_version.rb
Facter.add(:shop_version) do
  confine kernel: 'Linux'
  setcode do
    file = '/opt/shop/VERSION'
    File.read(file).strip if File.exist?(file)
  end
end
```

Facts run at each start of the agent, on every machine, so they must be fast.

### Hiera

**Hiera** finds values in files, from special to general:

```yaml
# hiera.yaml
version: 5
defaults:
  datadir: data
  data_hash: yaml_data
hierarchy:
  - name: "One machine"
    path: "nodes/%{trusted.certname}.yaml"
  - name: "Role in this environment"
    path: "roles/%{trusted.extensions.pp_role}.yaml"
  - name: "Operating system"
    path: "os/%{facts.os.family}.yaml"
  - name: "Common"
    path: "common.yaml"
```

```yaml
# data/common.yaml
web::port: 8080
web::backends:
  - 10.0.1.10:9000
```

When Puppet needs `$port` of the class `web`, it asks Hiera for the key `web::port`. This is called **automatic parameter lookup**. You write no code for it. The order for a parameter is: a value given in the code, then Hiera, then the default in the class.

By default, the **first** match wins. For lists and hashes, you can merge all levels. This program shows both:

```ruby
levels = {
  "nodes/web7.yaml" => { "web::port" => 9090,
                         "users" => ["night-shift"] },
  "roles/web.yaml"  => { "users" => ["web-team"] },
  "common.yaml"     => { "web::port" => 8080,
                         "users" => ["ops", "web-team"] }
}

first = ->(key) do
  file, data = levels.find { |_, values| values.key?(key) }
  "#{data[key]} from #{file}"
end
unique = ->(key) { levels.values.flat_map { |v| v.fetch(key, []) }.uniq }

puts first.call("web::port")
puts first.call("users")
puts unique.call("users").join(", ")
```

Output:
```text
9090 from nodes/web7.yaml
["night-shift"] from nodes/web7.yaml
night-shift, web-team, ops
```

With the first match, `web7` gets only one user, and the operators cannot sign in. For such lists, merging is what you want.

### Merging

If lists should be combined, say so in the data itself:

```yaml
lookup_options:
  users:
    merge: unique
```

`first` takes one value, `unique` combines lists without duplicates, `hash` combines the top level of hashes, and `deep` combines nested hashes. In code, `lookup('users', Array[String], 'unique')` does the same for one call.

### Finding the origin of a value

```bash
puppet lookup web::port --node web7.example.com \
  --environment production --explain
```

This prints each level, the file, and if the key was found. It is the first command for the question "Why does this server have this value?".

### How many levels?

Three to five are enough. With ten levels, nobody can predict the result. Do not make a level for each possible fact. If a value is used once and never differs, a default in the class is fine.

### Exercise

All servers should have the time servers `10.0.0.1` and `10.0.0.2`. Servers in Berlin should use `10.7.0.1` only. Write the data. Which level do you add?

### Solution

```yaml
# data/common.yaml
ntp::servers: [10.0.0.1, 10.0.0.2]
```

```yaml
# data/datacenter/berlin.yaml
ntp::servers: [10.7.0.1]
```

Add the level `path: "datacenter/%{facts.datacenter}.yaml"` between the role and the operating system. The default rule "first match wins" gives the Berlin servers only their own list. With `merge: unique`, they would get all three, which is not wanted here.

### Key points

- Facts describe the machine, and trusted facts come from its certificate.
- Hiera looks from special to general, and the first match wins unless you set a merge.
- Class parameters get their values from keys such as web::port.
- puppet lookup with explain shows where a value comes from.
- Few levels keep the data predictable.

### Questions

Question: What is Hiera, and why do you use it?
Answer: It is Puppet's lookup for data in a hierarchy of files. Code stays general, and differences between machines, roles and environments stand in data files. Class parameters are filled automatically by their full name.

Question: A server has an unexpected value. How do you find the reason?
Answer: I run puppet lookup with the key, the node and the explain option. It shows the levels in order, the files, and which one gave the value. I also check if the code sets the parameter directly, because that beats Hiera.

Question: Why should you not decide with normal facts which secrets a machine gets?
Answer: Facts are sent by the machine itself, so an attacker on it can change them and pretend to have another role. Trusted facts come from the signed certificate and cannot be changed by the machine.

## Attribute precedence, Policyfiles and data in Chef
Chef keeps its settings in attributes. They can come from many places, and the question "why does this server have this value?" is as common as with Hiera.

### Levels and places

An attribute has a **level**: `default`, `normal`, `override`, or `automatic`. Automatic ones are the facts from **Ohai** and always win. For the same level, the place decides:

| Level | From weak to strong |
|---|---|
| `default` | attribute file, recipe, environment, role |
| `override` | attribute file, recipe, role, environment |

Any `override` beats any `default`. Note that environment and role change places between the two rows.

```ruby
ORDER = [
  %i[default attribute_file], %i[default recipe],
  %i[default environment], %i[default role],
  %i[override attribute_file], %i[override recipe],
  %i[override role], %i[override environment],
  %i[automatic ohai]
].freeze

def winner(values)
  values.max_by { |place, _| ORDER.index(place) }
end

port = {
  %i[default attribute_file] => 8080,
  %i[default role] => 8081,
  %i[default environment] => 8082
}
puts winner(port).last
port[%i[override attribute_file]] = 9000
puts winner(port).last
```

Output:
```text
8081
9000
```

Use `default` for nearly everything. If people fight with `override`, nobody can predict the result. `normal` values are saved on the server object and stay there even when you delete the line from the recipe. Avoid them.

`node.debug_value('web', 'port')` lists every level with its value. In the interactive shell `chef-shell`, you can call it by hand.

### Ohai

**Ohai** collects facts before each run. Try `ohai platform_family` or `ohai memory/total`. In recipes, use `node['platform_family']`, `node['ipaddress']` or `node['cpu']['total']`.

### Which recipes run: the Policyfile

The list of recipes for a server is its **run list**. In older setups, it stands on the server object, with **roles** and **environments** as extra JSON documents. The problem: the versions of the cookbooks are solved again and again, so test and production could run different ones.

A **Policyfile** puts everything into one file with exact versions:

```ruby
# Policyfile.rb
name 'web'
default_source :supermarket
run_list 'base::default', 'web::default'

cookbook 'base', path: '../base'
cookbook 'web', path: '.'
cookbook 'openssh', '~> 2.11'

default['web']['workers'] = 2
default['prod']['web']['workers'] = 16
```

```bash
chef install Policyfile.rb
chef update Policyfile.rb openssh
chef push test Policyfile.lock.json
chef push prod Policyfile.lock.json
```

`chef install` writes `Policyfile.lock.json` with the exact version and a checksum of the content of each cookbook. `chef push` uploads this set to a **policy group**, such as `test` or `prod`. The same lock file goes first to test and later to production, so you run exactly what you tested. Use Policyfiles for new work, but you will still meet roles and environments in older companies.

With `default['prod']['web']...` and the helper cookbook `poise-hoist` or your own lookup, you can hold values for each group. The simple alternative is a hash in the attributes, and the recipe chooses with `node.policy_group`.

### Data bags

Data that does not belong to one cookbook, such as a list of users, can be in **data bags**: JSON documents on the server.

```ruby
data_bag('users').each do |id|
  person = data_bag_item('users', id)
  user person['id'] do
    shell person['shell'] || '/bin/bash'
    action person['active'] ? :create : :remove
  end
end
```

### Search

The Chef server has an index of all nodes. A load balancer can find its backends:

```ruby
backends = search(:node, 'policy_name:shop AND policy_group:prod')
           .map { |found| found['ipaddress'] }.sort
```

`sort` is important, since the order of the result can change, and with it the text of the file. Also note that a new server appears in the search only after its first successful run.

### Exercise

A role sets `default['web']['port'] = 8081`, and the attribute file of the cookbook has 8080. A developer changes the file to 8090 and wonders why nothing happens. Explain it and give the clean solution.

### Solution

On the level `default`, the role is stronger than the attribute file, so 8081 wins. Do not write `override` in the cookbook, since that only starts the next fight. Decide who owns the value. If it is special for this role, change it in the role. If it is the same everywhere, delete it from the role, so that the cookbook decides alone.

### Key points

- Any override beats any default, and automatic values from Ohai beat all.
- Use the default level and few places.
- A Policyfile fixes the run list and exact cookbook versions, and the same lock goes to test and production.
- Data bags hold shared data, and search finds other nodes, so sort the results.

### Questions

Question: Explain attribute precedence in Chef.
Answer: The levels are default, normal, override and automatic, in rising order. Within a level, the place decides, for example a role beats an attribute file for defaults. Teams should use mainly default and find surprises with node.debug_value.

Question: What problem do Policyfiles solve?
Answer: They put the run list and the exact versions of all cookbooks into one locked file. The same lock is pushed first to test and then to production. With roles, environments and separate version rules, both could run different code.

Question: Why must you sort the result of a Chef search before using it in a template?
Answer: The server does not promise an order. If the order changes, the text of the file changes, and Chef writes it and restarts the service without a real reason. Sorting makes the result stable.

## Servers, agents and certificates
So far, everything ran on one machine. In a company, a central server holds the code, and each machine asks for its part. The two tools divide the work differently.

### A Puppet run

1. The agent collects facts and sends them to the server, by default every 30 minutes.
2. The server chooses the environment, reads the code and Hiera, and **compiles a catalog** for this machine.
3. The agent receives the catalog, compares each resource with reality and changes what differs.
4. It sends a **report** back.

The server does the thinking. The agent never sees the code or the data of other machines, only its own catalog. That is good for secrets. The server needs processor power for all compilations.

If the server is not reachable, the agent applies the last catalog that it saved. So a machine keeps its state also during an outage of the server.

### A Chef run

1. `chef-client` runs Ohai and loads the node object from the server.
2. It downloads the cookbooks of its run list, if they changed.
3. The **client** reads the recipes and builds the list of resources itself.
4. It applies them and saves the node object with the new facts on the server.

Here the client does the thinking. The server is mostly a store with an index, so it handles many clients. But every client can read what the server offers, which matters for data bags.

| Question | Puppet | Chef |
|---|---|---|
| Who evaluates the code? | server | client |
| What travels to the machine? | the finished catalog | cookbooks |
| Without the server | saved catalog | the run normally stops |
| Identity | certificate from the server's CA | key pair for each client |
| Default interval | 30 minutes | 30 minutes, when run as a service |

### Certificates in Puppet

Agent and server check each other with TLS certificates. The Puppet server has its own **certificate authority** (CA). A new agent creates a key and sends a request. Somebody must sign it.

```bash
# on the new machine
sudo puppet config set server puppet.example.com --section main
sudo puppet ssl bootstrap

# on the server
sudo puppetserver ca list
sudo puppetserver ca sign --certname web7.example.com
```

Signing means: this machine may get the configuration of `web7`, with its secrets. So do not sign everything automatically. For machines in a cloud, use **policy-based autosigning**: a program checks a one-time token or the identity that the cloud gives.

If you build a machine again under the same name, the old certificate does not fit the new key. Clean both sides:

```bash
sudo puppetserver ca clean --certname web7.example.com
```

On the machine, delete the folder that `puppet config print ssldir` shows, and run the agent again. Wrong time on a machine also breaks certificates, so check the clock first.

### Connecting a Chef client

```bash
knife bootstrap web7.example.com --connection-user admin --sudo \
  --node-name web7 --policy-name web --policy-group prod
knife node list
knife ssh 'policy_name:web' 'sudo chef-client' --concurrency 5
```

`bootstrap` connects with SSH once, installs the client, creates its key and starts the first run. After that, the client signs its requests with its own key.

### Which machine gets what?

In Puppet, the file `manifests/site.pp` assigns classes:

```puppet
node default {
  include "role::${trusted['extensions']['pp_role']}"
}
```

The role stands in the certificate. An **external node classifier** (ENC) is another way: a program or the console of Puppet Enterprise that returns the classes for a name.

### Protecting the server

Whoever controls the central server controls all machines as root. So it stands in a protected network, changes come only from Git with a review, few people can sign in, and it has backups. The most important part of the backup is the CA of Puppet. If it is lost, every agent needs a new certificate.

### Exercise

The Puppet server is down for four hours. What happens to the servers, to a manual change on one of them, and to a new machine that should start now? Compare with Chef.

### Solution

Existing agents use their saved catalog. The services run, and a manual change is still corrected at the next run. New code does not arrive. A new machine has no certificate and no catalog, so it cannot be configured.

With Chef, the regular run fails, because the client cannot load its node and policy. Services go on, but manual changes stay until the server is back. New machines cannot be connected either. In both cases, users of the applications notice nothing. That is why such a server is important, but an outage is no emergency.

### Key points

- Puppet compiles on the server, and Chef evaluates on the client.
- A Puppet agent can work with its saved catalog when the server is away.
- Signing a certificate gives a machine access to its configuration and secrets.
- Machines that were built again need their old certificate cleaned.
- Protect the central server like the root account of all machines.

### Questions

Question: Describe a Puppet agent run.
Answer: The agent sends its facts to the server. The server compiles a catalog from code and Hiera data and sends it back. The agent compares each resource with the real state, corrects differences in the order of the dependencies, and sends a report.

Question: What is the difference in how Chef and Puppet use their server?
Answer: The Puppet server compiles a catalog, so machines see only the result. The Chef server stores cookbooks, policies and node data, and the client evaluates the recipes itself. Chef moves the load to the clients, while Puppet keeps code and data of others away from them.

Question: A server was reinstalled, and the Puppet agent reports a certificate mismatch. What do you do?
Answer: The CA still has a certificate for this name that belongs to the old key. I clean it on the server, delete the SSL folder on the machine, check the clock, and let the agent send a new request that I sign after a check.

## Order, notifications and the two phases of Chef
A service cannot start before its package is installed. A configuration must be there before the restart. Both tools handle order, but in different ways, and each way has a classic trap.

### Puppet: a graph

Puppet builds a **graph** from the relations that you state:

| Attribute | Meaning |
|---|---|
| `require` | the other one first |
| `before` | this one first |
| `subscribe` | the other one first, and react to its change |
| `notify` | this one first, and tell the other one about a change |

`require` and `before` are two ways to write the same line, as are `subscribe` and `notify`. Resources without a relation are applied in the order of the file by default. Do not rely on this between classes, where the order of the file is not obvious.

If A requires B and B requires A, the run stops with "Found 1 dependency cycle". Usually, a relation between whole classes and one between single resources go in opposite directions. `puppet agent --test --graph` writes the graph to files.

If a resource fails, all that depend on it are **skipped**, and the rest goes on. So a wrong package name stops the configuration of this service, but not the update of the users.

### Chef: the written order

Chef applies resources in the order in which they are written. That is simple. If one fails, the whole run stops.

Notifications connect resources out of order:

```ruby
template '/etc/shop/app.conf' do
  source 'app.conf.erb'
  notifies :restart, 'service[shop]', :delayed
end
```

`:delayed` is the default. The restart happens at the end of the run and only **once**, even if five files changed. `:immediately` acts at once. If the run fails after the change, Chef still tries to send the delayed notifications. In Puppet, a notified service restarts at its place in the graph, also once.

### The two phases of Chef

This is the most asked Chef question. A run has two phases:

1. **Compile phase:** Chef executes the Ruby code of all recipes. A `package` line does not install anything. It only adds a resource to a list.
2. **Converge phase:** Chef goes through the list and applies each resource.

So plain Ruby code runs **before** all resources. This model shows the trap:

```ruby
files = {}
resources = []

file = lambda do |path, content|
  resources << [path, content]
end

file.call("/etc/app/id", "web-01")
early = files["/etc/app/id"]
file.call("/etc/app/early", "id is #{early.inspect}")
file.call("/etc/app/late", -> { "id is #{files['/etc/app/id'].inspect}" })

resources.each do |path, content|
  files[path] = content.respond_to?(:call) ? content.call : content
end
puts files["/etc/app/early"]
puts files["/etc/app/late"]
```

Output:
```text
id is nil
id is "web-01"
```

The first text was calculated in the compile phase, when the file did not exist. The second is a function that runs in the converge phase. In Chef, this is `lazy`:

```ruby
file '/etc/app/banner' do
  content lazy { "id is #{::File.read('/etc/app/id')}" }
end
```

A typical sign of this mistake: the first run on a new server fails or writes a wrong value, and the second works. If a whole block of Ruby must run later, use the resource `ruby_block`.

The guards `only_if` and `not_if` are evaluated in the converge phase. A plain `if ::File.exist?(...)` around a resource is evaluated in the compile phase. That is why a guard is mostly right and an `if` is wrong, when the condition depends on an earlier resource. Use `if` for facts such as the platform.

### Restart or reload?

A restart interrupts, and a reload does not. Use a reload where the service supports it, and check the configuration first. In Puppet, a notified service is restarted. Set the attribute `restart => 'systemctl reload nginx'` on the service to change that.

Also think about many servers. If all 50 web servers get a change in the same half hour, their restarts are spread by the random start times of the agents, but nothing guarantees that. For risky changes, control the rollout, as a later lesson shows.

### Exercise

In this recipe, the service does not start on a new server, but on the second run it does. Why? Correct it.

```ruby
package 'shop'

if ::File.exist?('/usr/lib/systemd/system/shop.service')
  service 'shop' do
    action [:enable, :start]
  end
end
```

### Solution

```ruby
package 'shop'

service 'shop' do
  action [:enable, :start]
  only_if { ::File.exist?('/usr/lib/systemd/system/shop.service') }
end
```

The `if` runs in the compile phase, when the package is not yet installed. The file is missing, so the service never enters the list. The guard is evaluated in the converge phase, after the installation. If the package always brings the unit file, you do not need the condition at all.

### Key points

- Puppet orders by relations, and Chef by the written order.
- A failed Puppet resource skips what depends on it, while Chef stops the run.
- Delayed notifications in Chef run once at the end.
- Chef first executes all Ruby code and then applies the resources.
- Use lazy and guards for values that appear during the run.

### Questions

Question: Explain the compile and converge phases of Chef.
Answer: In the compile phase, Chef runs the Ruby code of all recipes and collects resources in a list. In the converge phase, it applies them in order. Plain Ruby that reads a file created by a resource finds nothing on the first run, so you use lazy or a guard.

Question: What is the difference between require and notify in Puppet?
Answer: Both set an order. require only says that the other resource must be applied first. notify stands on the first resource and also sends an event when it changed, so a service restarts or a refreshonly exec runs.

Question: Five templates notify the same service in one Chef run. How often does it restart?
Answer: Once, at the end, because delayed notifications are collected and duplicates are removed. With immediately, it would restart after each changed template.

Question: Puppet reports a dependency cycle. How do you solve it?
Answer: The message lists the resources in the circle. I look for the relation that points the wrong way, often a class-level arrow together with a require inside. The graph option shows it as a picture. Removing the unneeded relation solves it.
