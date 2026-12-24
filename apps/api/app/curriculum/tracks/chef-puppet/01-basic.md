---
title: The basics
level: basic
---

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

### Key points

- The tool knows how to check whether a package is installed and skips it.

### Questions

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

### Key points

- Then the same module works for many servers and environments with different settings.

### Questions

Question: Why should a module take the port as an input instead of having it written in the code?
Answer: Then the same module works for many servers and environments with different settings. The code stays the same and is tested once, while the values live in one separate place.
