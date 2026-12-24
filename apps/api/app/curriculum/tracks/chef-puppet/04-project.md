---
title: A complete project
level: advanced
---

## Project: one application server, built with both tools
You describe a server for a small shop application: a user, the program as a systemd service, nginx in front, and a check. You write it once for Puppet and once for Chef. Comparing the two is the best way to learn both, and a typical task in interviews.

### The wanted state

| Part | State |
|---|---|
| user `shop` | exists, no login shell |
| `/opt/shop/<version>` | the unpacked release |
| `/opt/shop/current` | a link to the wanted version |
| `/etc/shop/shop.env` | settings, readable for root and the group |
| `shop.service` | enabled and running, restarted after a change |
| nginx | forwards port 80 to 9000 |

A new version should need only one changed value.

### Puppet: the profile

```puppet
class profile::shop_app (
  Pattern[/\A\d+\.\d+\.\d+\z/] $version,
  String[64, 64]               $sha256,
  Hash[String, String]         $settings = {},
) {
  $dir     = "/opt/shop/${version}"
  $archive = "/var/cache/shop-${version}.tar.gz"

  user { 'shop':
    ensure => present,
    system => true,
    shell  => '/usr/sbin/nologin',
  }

  file { ['/opt/shop', '/etc/shop', $dir]:
    ensure => directory,
  }
  file { $archive:
    ensure         => file,
    source         => "https://files.example.com/shop-${version}.tar.gz",
    checksum       => 'sha256',
    checksum_value => $sha256,
  }
  -> exec { "unpack shop ${version}":
    command => "/usr/bin/tar xzf ${archive} -C ${dir}",
    creates => "${dir}/bin/shop",
    require => File[$dir],
  }
  -> file { '/opt/shop/current':
    ensure => link,
    target => $dir,
    notify => Service['shop'],
  }

  file { '/etc/shop/shop.env':
    ensure  => file,
    mode    => '0640',
    group   => 'shop',
    content => epp('profile/shop.env.epp', { 'settings' => $settings }),
    notify  => Service['shop'],
  }
  systemd::unit_file { 'shop.service':
    source => 'puppet:///modules/profile/shop.service',
    notify => Service['shop'],
  }
  service { 'shop':
    ensure => running,
    enable => true,
  }
}
```

The archive has a checksum, so a changed download stops the run. The version is part of each path, so the old release stays on the disk for the way back. The link is changed only after the unpacking worked. The type `systemd::unit_file` comes from a community module and takes care of reloading systemd.

The template sorts the settings, so its text is always the same:

```epp
<%- | Hash[String, String] $settings | -%>
<% $settings.keys.sort.each |$key| { -%>
<%= $key %>=<%= $settings[$key] %>
<% } -%>
```

The values are in Hiera:

```yaml
# data/roles/shop.yaml
profile::shop_app::version: 2.4.1
profile::shop_app::sha256: "<the 64 characters of the checksum>"
profile::shop_app::settings:
  PORT: "9000"
  LOG_LEVEL: info
```

### Chef: the recipe

```ruby
# cookbooks/shop/recipes/default.rb
version = node['shop']['version']
dir = "/opt/shop/#{version}"

user 'shop' do
  system true
  shell '/usr/sbin/nologin'
end

directory '/etc/shop'

archive_file "/var/cache/shop-#{version}.tar.gz" do
  destination dir
  action :nothing
end

remote_file "/var/cache/shop-#{version}.tar.gz" do
  source "https://files.example.com/shop-#{version}.tar.gz"
  checksum node['shop']['sha256']
  notifies :extract, "archive_file[/var/cache/shop-#{version}.tar.gz]",
           :immediately
end

link '/opt/shop/current' do
  to dir
  notifies :restart, 'service[shop]'
end

file '/etc/shop/shop.env' do
  content node['shop']['settings'].sort.map { |k, v| "#{k}=#{v}\n" }.join
  group 'shop'
  mode '0640'
  notifies :restart, 'service[shop]'
end

systemd_unit 'shop.service' do
  content(
    Unit: { Description: 'Shop application' },
    Service: { User: 'shop', EnvironmentFile: '/etc/shop/shop.env',
               ExecStart: '/opt/shop/current/bin/shop',
               Restart: 'on-failure' },
    Install: { WantedBy: 'multi-user.target' }
  )
  action [:create, :enable]
  notifies :restart, 'service[shop]'
end

service 'shop' do
  action :start
end
```

There is a weak point that the lesson on guards described: if the run stops between the download and the extraction, the next run sees a finished download and does not notify. The Puppet version with `creates` is safer. In Chef, you can let `archive_file` run by itself with `not_if { ::File.exist?("#{dir}/bin/shop") }` instead of the notification.

### Comparing the two

| Point | Puppet | Chef |
|---|---|---|
| Order | arrows and `notify` | the written order |
| Types of inputs | checked at compile time | your own check needed |
| Settings file | EPP template | one line of Ruby |
| Unit file | module from the community | built in |
| Wrong value in the data | stops before any change | may stop in the middle |

### The test for both

Because InSpec tests the result, one file is enough:

```ruby
describe service('shop') do
  it { should be_enabled }
  it { should be_running }
end
describe file('/opt/shop/current') do
  its('link_path') { should match(%r{/opt/shop/\d+\.\d+\.\d+$}) }
end
describe file('/etc/shop/shop.env') do
  its('mode') { should cmp '0640' }
end
describe http('http://localhost/health') do
  its('status') { should eq 200 }
end
```

Run it after a first and after a second run. The second must change nothing.

### Release and way back

Change the version and the checksum in the data, in a branch. Look at the noop output on one server. It must show exactly: a new folder, the archive, the unpacking, the link, and one restart. Merge, and watch the first group. To go back, revert the commit. The old folder is still there, so only the link changes and the service restarts.

Old releases collect in `/opt/shop`. Remove them with a small timer that keeps the last three. Neither tool deletes what is no longer described.

### Exercise

In the project, the servers of a cluster of six restart the application at random moments within 30 minutes after a merge. During this time, two versions run at once. When is this a problem, and what are two solutions?

### Solution

It is a problem if both versions cannot work together, for example because the new one changes the database schema or the format of messages. It is also a problem if several servers restart in the same minute and capacity is missing.

First solution: the application is made so that neighboring versions work together, with schema changes in small steps. That is needed for every rolling update. Second: the configuration tool prepares the release folder, and a separate tool with control over the order, such as Bolt, Ansible or a deployment system, changes the link server by server with a health check. Pulling agents are good for a stable state and weak for coordinated steps.

### Key points

- The version is one value, and each release has its own folder with a link to the present one.
- A checksum, a test on creation and the right order make the installation safe.
- Puppet checks inputs before it changes anything, and Chef gives the freedom of Ruby.
- One InSpec test covers both, because it tests the result.
- Agents that pull do not coordinate, so releases across a cluster need more.

### Questions

Question: How do you deploy an application version with Puppet or Chef and keep a way back?
Answer: Each version goes into its own folder with a checksum check, and a link points to the active one. The version is one value in the data. Going back is a revert of this value, and only the link changes and the service restarts.

Question: Would you use Chef or Puppet for application releases?
Answer: They can do it, but agents pull at different times, so there is no control over the order in a cluster. I use them for the base of the servers and for settings, and a deployment tool for releases that need coordination.

Question: Why does the settings file sort its keys?
Answer: The text must be the same in each run when the data is the same. Without a fixed order, the file could differ, and the service would restart without a reason.
