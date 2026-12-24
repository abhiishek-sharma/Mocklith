---
title: In depth
level: advanced
---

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

### Key points

- Plain Ruby code runs while the recipes are being read, before any resource is applied.

### Questions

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

### Key points

- Something else also changes the file, such as a person, a script or another module, so the two fight each other.

### Questions

Question: A report shows that the same file is corrected in every run. What does this tell you?
Answer: Something else also changes the file, such as a person, a script or another module, so the two fight each other. Find the second owner and let only one of them manage the file.
