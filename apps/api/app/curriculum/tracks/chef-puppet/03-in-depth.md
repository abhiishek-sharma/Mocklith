---
title: Extending, testing and operating
level: advanced
---

## Your own resources: custom resources and defined types
Your company has thirty small web sites. Each needs a configuration file, a folder and a log rule. Copying these resources thirty times is wrong, and one class can exist only once. Both tools let you build a new kind of resource from others.

### A custom resource in Chef

A file in the folder `resources` of a cookbook defines it:

```ruby
# cookbooks/web/resources/site.rb
provides :web_site
unified_mode true

property :domain, String, name_property: true
property :port, Integer, default: 8080
property :root, String, default: lazy { "/srv/#{domain}" }

action :create do
  directory new_resource.root do
    mode '0755'
  end

  template "/etc/nginx/conf.d/#{new_resource.domain}.conf" do
    cookbook 'web'
    source 'site.conf.erb'
    variables(domain: new_resource.domain, port: new_resource.port,
              root: new_resource.root)
    notifies :reload, 'service[nginx]', :delayed
  end
end

action :delete do
  file "/etc/nginx/conf.d/#{new_resource.domain}.conf" do
    action :delete
    notifies :reload, 'service[nginx]', :delayed
  end
end
```

```ruby
web_site 'shop.example.com' do
  port 9000
end

web_site 'old.example.com' do
  action :delete
end
```

- `property` declares an input with a type. `name_property` means that the name of the resource is used if nothing else is given.
- `new_resource` holds the wanted values.
- The first `action` in the file is the default.
- `unified_mode true` makes Chef apply the inner resources directly, line by line, without a separate compile phase. That removes the trap of the last lesson inside your resource.

For things without an inner resource, such as an API of a device, `load_current_value` reads the present state, and `converge_if_changed` acts only when a property differs. That gives idempotence also for your own code.

### A defined type in Puppet

```puppet
# modules/web/manifests/site.pp
define web::site (
  Stdlib::Port              $port   = 8080,
  Enum['present', 'absent'] $ensure = 'present',
  String[1]                 $domain = $title,
) {
  file { "/etc/nginx/conf.d/${domain}.conf":
    ensure  => $ensure,
    content => epp('web/site.conf.epp', {
      'domain' => $domain,
      'port'   => $port,
    }),
    notify  => Service['nginx'],
  }
}
```

```puppet
web::site { 'shop.example.com':
  port => 9000,
}

$sites = lookup('web::sites', Hash, 'deep', {})
$sites.each |$name, $settings| {
  web::site { $name:
    * => $settings,
  }
}
```

A **defined type** can be used many times, each with another title. `$title` is always there. Every resource inside must contain it in its own title, or the second use gives a duplicate declaration. The star `*` fills the attributes from a hash, so the list of sites can live in Hiera.

| Point | Class | Defined type |
|---|---|---|
| How often | once for each machine | many times, with different titles |
| Declared with | `include web` | `web::site { 'name': }` |
| Parameters from Hiera | automatic | no, pass them yourself |
| Example | the web server | one site on it |

### Functions

For calculations, write a function. In Puppet's own language:

```puppet
# modules/web/functions/workers.pp
function web::workers(Integer $cpus, Integer $limit = 32) >> Integer {
  min($cpus * 2, $limit)
}
```

In Chef, put Ruby methods into the folder `libraries` of the cookbook, in a module with a clear name.

### Types and providers

In Puppet, a real new type, such as one that talks to the API of a storage system, is written in Ruby. The **type** describes the attributes, and the **provider** reads and changes the state. The Resource API makes this shorter. You need it seldom. First look for an existing module, and then ask if a defined type is enough.

### Exercise

This defined type works for the first site and fails for the second. Correct it.

```puppet
define web::folder (String $owner) {
  file { '/srv/site':
    ensure => directory,
    owner  => $owner,
  }
  package { 'logrotate':
    ensure => installed,
  }
}
```

### Solution

```puppet
define web::folder (String $owner) {
  include web::logrotate

  file { "/srv/${title}":
    ensure => directory,
    owner  => $owner,
  }
}
```

Both inner titles were fixed, so the second use declared the same file and the same package again. The folder now contains the title. The package is needed only once, so it moves into a class `web::logrotate`, which `include` may load many times.

### Key points

- Custom resources and defined types combine resources under one name with inputs.
- A class exists once, and a defined type many times.
- Inner titles of a defined type must contain the title.
- unified_mode avoids the two phases inside a custom resource.
- Write a real type only when nothing simpler works.

### Questions

Question: What is the difference between a class and a defined type in Puppet?
Answer: A class is applied at most once per machine and can get its parameters from Hiera automatically. A defined type can be declared many times with different titles, like a built-in resource. A web server is a class, and a virtual host is a defined type.

Question: When do you write a custom resource in Chef instead of a recipe?
Answer: When the same group of resources is needed several times with different inputs, or when other cookbooks should use it with a clear interface. A recipe takes its settings from attributes and runs once. A custom resource has typed properties and its own actions.

Question: How do you make a custom resource idempotent when it calls an API?
Answer: I read the present state in load_current_value and put the change into converge_if_changed. Chef compares the properties and calls the API only for a difference. In why-run mode, it only reports it.

## Testing: from syntax to a real machine
A mistake in configuration code reaches all servers within half an hour. Nobody can test this by looking. The tools for both worlds are similar, so learn the levels first.

| Level | Question | Chef | Puppet |
|---|---|---|---|
| Syntax and style | Is it readable and valid? | `cookstyle` | `puppet parser validate`, `puppet-lint` |
| Unit | Are the right resources declared? | ChefSpec | rspec-puppet |
| Integration | Does a real machine end in the right state? | Test Kitchen with InSpec | Litmus, or Test Kitchen |
| Comparison | What changes for my servers? | why-run | noop, catalog comparison |

### Unit tests

Unit tests do not touch a machine. They compile the code for an invented server and look at the list of resources. So they take seconds.

```ruby
# spec/default_spec.rb, ChefSpec
require 'chefspec'

describe 'web::default' do
  platform 'debian', '12'

  context 'with maintenance switched on' do
    default_attributes['web']['maintenance'] = true

    it 'writes a site that answers 503' do
      expect(chef_run).to render_file('/etc/nginx/conf.d/shop.conf')
        .with_content('return 503;')
    end
  end

  it 'reloads nginx after a change' do
    site = chef_run.template('/etc/nginx/conf.d/shop.conf')
    expect(site).to notify('service[nginx]').to(:reload)
  end
end
```

```ruby
# spec/classes/web_spec.rb, rspec-puppet
require 'spec_helper'

describe 'web' do
  on_supported_os.each do |os, facts|
    context "on #{os}" do
      let(:facts) { facts }
      let(:params) { { port: 9090 } }

      it { is_expected.to compile.with_all_deps }
      it do
        is_expected.to contain_file('/etc/nginx/conf.d/shop.conf')
          .with_content(/listen 9090;/)
      end
    end
  end
end
```

`compile.with_all_deps` is the most valuable single line in Puppet: it finds missing classes, wrong relations and cycles on every supported system. Do not write a test for each line of code. Test conditions, calculated values and what must never happen.

### Integration tests

**Test Kitchen** creates a real machine, applies the code, checks it and deletes it.

```yaml
# kitchen.yml
driver:
  name: vagrant
provisioner:
  name: chef_infra
  policyfile_path: Policyfile.rb
  multiple_converge: 2
  enforce_idempotency: true
verifier:
  name: inspec
platforms:
  - name: debian-12
suites:
  - name: default
    verifier:
      inspec_tests:
        - test/integration/default
```

```ruby
# test/integration/default/web_test.rb, InSpec
describe port(8080) do
  it { should be_listening }
end

describe service('nginx') do
  it { should be_enabled }
  it { should be_running }
end

describe http('http://localhost:8080/health') do
  its('status') { should eq 200 }
end
```

```bash
kitchen converge
kitchen verify
kitchen test
```

`converge` applies the code and leaves the machine, so you can look at it with `kitchen login`. `test` does everything from the creation to the deletion.

`multiple_converge: 2` with `enforce_idempotency` runs the code twice and fails if the second run changes anything. This finds commands without guards.

**InSpec** checks the state from outside, without knowing Chef. So you can use the same tests for Puppet, for machine images or for security rules on running servers. Test the result ("the port answers") and not the way ("the package resource exists").

For Puppet, the PDK gives the usual commands: `pdk validate`, `pdk test unit`. **Litmus** runs integration tests on containers or virtual machines.

### Comparing catalogs

With 300 servers, the best question is: "Which of them will change, and how?" In Puppet, a program such as `octocatalog-diff` compiles the catalog of a server with the old and with the new code and shows the difference. If you only wanted to tidy up, the difference must be empty.

### The pipeline

On each pull request: style, unit tests, and an integration test for the changed modules. After the merge: a test environment with real machines. Then production in groups. Integration tests take minutes, so run them in parallel, and use containers where systemd is available in them.

### Exercise

`kitchen verify` is green, but `kitchen test` with `enforce_idempotency` fails with "1 resource updated" for `execute[load schema]`. What does it mean, and what do you do?

### Solution

The result on the machine is right, but the command also runs in the second run. In production, it would load the schema every 30 minutes, which can delete data or cost time. Add a guard that tests the effect, for example `not_if "psql -d shop -c 'SELECT 1 FROM schema_version'", user: 'postgres'`. Then the second run has no change, and the test is green.

### Key points

- Unit tests look at the resource list, and integration tests at a real machine.
- The compile test in rspec-puppet finds most mistakes for one line of code.
- A second run without changes proves idempotence.
- InSpec tests the result and does not depend on the tool.
- A catalog comparison shows the effect on real servers before the rollout.

### Questions

Question: What is the difference between ChefSpec and Test Kitchen?
Answer: ChefSpec simulates a run in memory and checks which resources would be used, so it is fast and proves nothing about a real system. Test Kitchen starts a machine, applies the cookbook and checks the result with InSpec. Use many of the first and few of the second.

Question: How do you test that a cookbook is idempotent?
Answer: Test Kitchen applies it twice with multiple_converge and enforce_idempotency. If the second run updates any resource, the test fails. The usual reasons are commands without guards and templates with changing content.

Question: How do you review a large refactoring of Puppet code that should change nothing?
Answer: I compile the catalogs of real nodes with the old and new code and compare them, for example with octocatalog-diff. They must be equal. In addition, I run noop on a few servers from each role.

## Environments, roles, releases and secrets
Everything so far was one module or cookbook. A company has fifty of them, three environments, and passwords. This lesson shows a structure that works in practice.

### Roles and profiles in Puppet

Three layers, and each has one job:

- **Modules** know one technology: `nginx`, `postgresql`. Often they come from others.
- **Profiles** combine modules in the way of your company: `profile::web` uses nginx, opens the firewall, adds monitoring, and reads its values from Hiera.
- **Roles** say what a machine is: `role::shop` includes a few profiles and nothing else.

```puppet
class role::shop {
  include profile::base
  include profile::web
  include profile::shop_app
}
```

```puppet
class profile::web (
  Array[String[1]] $backends,
) {
  class { 'web':
    backends => $backends,
  }
  include profile::web::monitoring
}
```

Each machine gets exactly **one** role. If a machine needs something different, it is another role. So a look at the role tells you what the machine does. In Chef, a Policyfile takes the place of the role, and wrapper cookbooks take the place of the profiles.

### The control repository

One Git repository contains everything that describes the environment:

```text
control-repo/
  Puppetfile         modules from outside, with versions
  hiera.yaml
  data/
  manifests/site.pp
  site-modules/profile/
  site-modules/role/
```

```ruby
# Puppetfile
mod 'puppetlabs-stdlib', '9.7.0'
mod 'puppetlabs-postgresql', '10.5.0'
mod 'web',
  git: 'https://git.example.com/puppet/web.git',
  tag: 'v2.3.1'
```

**r10k** turns each **branch** of this repository into a Puppet environment. The branch `production` becomes the environment `production`, and the branch `new_tls` becomes the environment `new_tls`. You can try a branch on one server without touching the others:

```bash
r10k deploy environment new_tls --modules
sudo puppet agent --test --noop --environment new_tls
```

After the merge into `production`, a deployment updates the server. Always name exact versions of modules. Without them, a deployment on Friday can bring a new major version.

### Releases with Chef

`chef push test` uploads the lock file for the test group. After the tests, `chef push prod` uploads **the same file**. To go back, push the old lock file from Git. For groups within production, use several policy groups, such as `prod-canary` and `prod`.

### Secrets

Passwords must not stand in Git as plain text. There are three ways:

| Way | Puppet | Chef |
|---|---|---|
| Encrypted in the repository | Hiera with **eyaml** | encrypted data bags |
| Encrypted for certain machines | not built in | **chef-vault** |
| Read from a secret store | lookup in Vault or a cloud store | the same with the `secret` helper |

With eyaml, a value in the data looks like this, and only the Puppet server has the private key:

```yaml
profile::shop_app::db_password: >
  ENC[PKCS7,MIIBexampleonly...]
```

In the class, use the type `Sensitive[String]`. Then Puppet does not print the value in logs and reports:

```puppet
class profile::shop_app (
  Sensitive[String[1]] $db_password,
) {
  file { '/etc/shop/db.env':
    mode    => '0600',
    content => Sensitive("DB_PASSWORD=${db_password.unwrap}\n"),
  }
}
```

Hiera needs `lookup_options` with `convert_to: "Sensitive"` for this key. In Chef, a resource with a secret gets `sensitive true`. Without these marks, the difference of the file with the password appears in the report, which many people can read.

With a **Deferred** function in Puppet, the agent reads the secret itself while it applies the catalog. Then the password never passes through the server or the saved catalog. Remember that in the end the password is on the disk of the machine. Limit who can read the file, and change passwords regularly.

### Exercise

A team writes the node name into profiles: `if $trusted['certname'] == 'db3.example.com' { ... }`. They have eight such places. Describe the way out.

### Solution

For each place, ask what is really different. If only a value differs, make it a parameter of the profile and put the value into `data/nodes/db3.example.com.yaml`. If the machine does something else, for example only nightly reports, create a role such as `role::report_db` with its own profiles, and assign it. If the reason is forgotten, remove the special case in a branch and look at the catalog difference for this machine. In the end, the code contains no names of machines.

### Key points

- Modules know technology, profiles your company, roles the purpose of a machine.
- One machine has one role.
- Branches of the control repository become environments through r10k.
- Exact module versions make a deployment repeatable.
- Encrypt secrets, mark them as sensitive, and think of logs, reports and files.

### Questions

Question: Explain the roles and profiles pattern.
Answer: Component modules handle one technology and know nothing about the company. Profiles combine and configure them with values from Hiera. A role is a list of profiles for one kind of machine, and each node gets exactly one role. So changes have one clear place.

Question: How do you test a Puppet change on one server before all get it?
Answer: I push a branch, r10k makes an environment from it, and I run the agent on one server with this environment, first with noop. After the check, the branch is merged into production.

Question: A password appeared in a Puppet report. How do you prevent this?
Answer: The value must have the Sensitive type from Hiera to the file content, so that Puppet hides it in differences and logs. The exposed password must be changed. Reports should also be readable by few people only.

## Running many servers: reports, drift and troubleshooting
With 1000 servers, some are always broken: a full disk, a stopped agent, an old certificate. The skill is to see them, and to change the rest without breaking them.

### What a report tells you

Each run sends a report. Four numbers matter:

| Number | Question behind it |
|---|---|
| failed | which machines are not in the wanted state? |
| changed | which machines changed something, although nobody released anything? |
| last report | which machines do not answer any more? |
| run time | what becomes slower? |

```ruby
reports = [
  { node: "web1", minutes_ago: 12, failed: 0, changed: ["File[motd]"] },
  { node: "web2", minutes_ago: 9, failed: 2, changed: [] },
  { node: "db1", minutes_ago: 4300, failed: 0, changed: [] },
  { node: "web3", minutes_ago: 20, failed: 0, changed: [] }
]

reports.each do |r|
  state = if r[:minutes_ago] > 120 then "silent for #{r[:minutes_ago] / 60} h"
          elsif r[:failed].positive? then "#{r[:failed]} failed"
          elsif r[:changed].any? then "changed #{r[:changed].join(', ')}"
          end
  puts "#{r[:node]}: #{state}" if state
end
```

Output:
```text
web1: changed File[motd]
web2: 2 failed
db1: silent for 71 h
```

`db1` is the most dangerous. It shows no error, because it shows nothing. Always look for machines that do not report.

A resource that is corrected in **every** run means that two owners fight: a person, a script, a package or another module. Find the second owner. Do not simply accept the noise, since real changes hide in it.

**PuppetDB** stores facts, catalogs and reports, and answers questions such as "which machines have openssl older than this version?". Chef has the search of its server and the product Automate.

```bash
puppet query 'inventory[certname] { facts.os.name = "Debian" }'
knife search node 'platform:debian AND policy_group:prod' -i
knife status --hide-by-mins 120
```

### Changing many servers safely

1. Test on a machine of its own, then in the test environment.
2. Compare catalogs or use noop on some machines of each role.
3. Release to a small group in production, and wait for two runs.
4. Release to the rest.
5. Watch the failed runs and the metrics of the services.

If something goes wrong, stop the agents before you think. A tool that runs commands on many machines at once, such as **Bolt** for Puppet or `knife ssh` for Chef, can do it:

```bash
sudo puppet agent --disable "bad nginx release, ticket 481"
sudo puppet agent --enable
```

The reason is shown to everybody who tries to run the agent. A forgotten disabled agent is a silent machine a month later, so note it.

### Load on the server

All agents come every 30 minutes. If they all come in the same minute, the server is overloaded. `splay = true` gives each agent a random delay. Slow compilation has typical reasons: too many `file` resources with `recurse => true` over large folders, slow external lookups, and too few compilers. For thousands of machines, several compile servers stand behind a load balancer.

### Troubleshooting

```bash
sudo puppet agent --test --debug
sudo puppet agent --test --tags web
sudo chef-client --log_level debug
sudo chef-client --local-mode --why-run recipe.rb
```

| Message | Usual reason |
|---|---|
| Puppet: `Could not find class` | module missing, file name does not match, wrong environment |
| Puppet: `expects a value of type ... got Undef` | no value in Hiera for this machine |
| Puppet: `Duplicate declaration` | two places own the same resource |
| Puppet: `certificate verify failed` | wrong clock, old certificate, other CA |
| Puppet: `Run of Puppet configuration client already in progress` | another run, or an old lock file |
| Chef: `Cookbook ... not found` | missing dependency in the metadata or the Policyfile |
| Chef: `undefined method '[]' for nil` | an attribute path that does not exist on this node |
| Chef: `401 Unauthorized` | wrong key, or a clock that is minutes off |

`--test` for Puppet runs once in the foreground and shows differences. Its exit code is useful in scripts: 0 means no change, 2 changes, 4 failures, 6 both. So 2 is a success, which surprises many scripts.

Chef writes the complete error to a file called `chef-stacktrace.out` and names it in the output. For the missing attribute, write `node.dig('web', 'tls', 'port')` or `node.read('web', 'tls', 'port')`, which return nil instead of an error, or define a default.

### Exercise

After a release, 40 of 300 servers fail with `expects a value for parameter 'backends'`. The others are fine. How do you search?

### Solution

The profile has a new parameter without a default, and 40 machines get no value. First I ask what they have in common: location, system, role. `puppet lookup profile::web::backends --node <one of them> --explain` shows which files Hiera reads and that the key is in none of them. Probably the value stands in the file for one datacenter and is missing for another. Nothing is broken on these machines, because without a catalog the agent uses the saved one, so they stay in the old state. I add the value, check with lookup, and release. For the future, a test compiles the catalog of one machine for each role and location before the release.

### Key points

- Look at failed, changed, silent and slow machines.
- A correction in each run means that something else owns the same thing.
- Release in groups, and know how to stop all agents.
- Exit code 2 of puppet agent with the test option means success with changes.
- puppet lookup and the debug output explain most errors.

### Questions

Question: A file is corrected in every run. What do you do?
Answer: Something else writes it too, such as a package script, a cron job, a person or a second module. I look at the time of the change and at the audit log, find the other owner, and let only one of them manage the file.

Question: How do you roll out a risky change to 1000 servers?
Answer: Tests and catalog comparison first, then a small group in production with a check of reports and service metrics, then larger groups. I know how to stop agents and how to go back before I start. Critical clusters are done machine by machine.

Question: Your script treats puppet agent --test as failed, although all is fine. Why?
Answer: With the test option, the agent uses detailed exit codes. 2 means that the run succeeded and changed something, and only 4 and 6 contain failures, while 1 means that the run itself did not work. The script must accept 0 and 2.
