---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Interviewers who ask about Chef or Puppet usually run many long-lived servers. They want to know if you can change them without breaking them, and if you know the special ways of the tool that they use.

### The core in ten sentences

1. You describe a state, and a run changes only what differs.
2. Agents pull every 30 minutes and correct manual changes.
3. Chef is Ruby in the written order, and Puppet is a declarative language with a graph.
4. The Puppet server compiles a catalog, and the Chef client evaluates recipes itself.
5. Commands need guards, because the tool cannot see if they are necessary.
6. Chef has a compile phase and a converge phase.
7. Settings live apart from code: Hiera, or attributes and data bags.
8. Hiera takes the first match, and Chef uses levels of precedence.
9. Modules know technology, profiles your company, roles the purpose of a machine.
10. Tests check the resource list, a real machine, and a second run without changes.

### Pairs that interviewers compare

| Pair | Difference |
|---|---|
| `include` and `class { }` | repeatable, or once with parameters |
| class and defined type | once per machine, or many times |
| `require` and `notify` | order, or order with a reaction |
| `->` and `~>` | the same as arrows |
| `$facts` and `$trusted` | sent by the machine, or from its certificate |
| `source` and `content` | a file from the server, or a text |
| `:delayed` and `:immediately` | at the end once, or now |
| `not_if` in quotes and in braces | shell command, or Ruby |
| recipe and custom resource | runs once with attributes, or many times with properties |
| Policyfile and role with environment | exact versions in a lock, or rules that are solved later |
| ChefSpec and InSpec | list of resources, or real state |
| noop and why-run | the rehearsal in Puppet, or in Chef |

### Facts that surprise people

- Deleting a resource from the code does not delete the thing on the server.
- `puppet agent --test` returns 2 after a successful run with changes.
- A Puppet agent goes on with its saved catalog when the server is down.
- `not_if { 'command' }` with a text in braces always skips.
- Plain Ruby in a recipe runs before the first package is installed.
- In Puppet, a variable can be set only once.
- `puppet:///modules/web/x` points to the folder `files`, which is not in the address.
- A `default` attribute of a role beats the attribute file of the cookbook.
- `normal` attributes stay on the node after you removed the line.
- A value in the code beats Hiera.
- A failed resource in Puppet skips what depends on it, and the rest goes on.
- A new node is not in a Chef search until its first run has finished.

### Chef, Puppet, Ansible

| Question | Chef | Puppet | Ansible |
|---|---|---|---|
| Agent | yes | yes | no |
| Direction | pull | pull | push |
| Language | Ruby | own | YAML |
| Order | as written | graph | as written |
| Corrects drift alone | yes | yes | only when started |
| Strong at | complex logic | large, strict fleets | steps across machines |

### Reading code in an interview

What is wrong here?

```puppet
class app {
  exec { 'add user':
    command => '/usr/sbin/useradd app',
  }
  file { '/etc/app.conf':
    content => "password=${facts['app_password']}\nport=8080\n",
    mode    => '0644',
  }
  service { 'app':
    ensure => running,
  }
}
```

- The command fails in the second run, because the user exists. The type `user` solves it.
- The password comes from a fact, which means that the machine sends it to the server and it is stored there. It belongs into encrypted data, with the type `Sensitive`.
- With the mode `0644`, every user can read the password.
- The service does not restart when the file changes, because `notify` is missing. It also does not start at boot without `enable`.
- The port is fixed in the class and should be a parameter.

### Exercise

Explain the two phases of Chef in four sentences, with an example of an error that they cause.

### Solution

"Chef first runs all Ruby code of the recipes and only collects the resources in a list. Then it goes through the list and changes the system. If my Ruby code reads the version of a program with a backtick command, it runs in the first phase, before the package resource installed this program. So the first run on a new server fails and the second works, and I solve it with `lazy` or a guard."

### Key points

- Learn the pairs for the tool that the company uses, and the main idea of the other.
- Know the compile phase of Chef and the catalog of Puppet very well.
- When you read code, look at the second run, at secrets and at missing notifications.
- Be honest about the limits of both tools with containers.

### Questions

Question: When would you choose Puppet or Chef instead of Ansible today?
Answer: When many long-lived servers must stay in a defined state all the time, and drift must be corrected and reported without anyone starting a run. Ansible is easier for small teams, for one-time processes and for machines where no agent is allowed. An existing, well-kept Puppet or Chef setup is also a good reason to stay.

Question: Are Chef and Puppet still useful with containers?
Answer: Not inside containers, because the image already holds the configuration. They are useful for the hosts, for databases and older systems on virtual machines, for rules in regulated companies, and inside image builds. With managed platforms, their part becomes smaller.

Question: What happens if you remove a class from a Puppet node?
Answer: Its resources disappear from the catalog, so Puppet no longer cares about them. The packages, files and services stay as they are. To clean up, the class must first run with ensure absent, or the machine is built again.

Question: Which one is better, Chef or Puppet?
Answer: Both work well at a large scale. Teams that like programming often prefer Chef, and teams that want a strict, checkable description prefer Puppet. The quality of tests, data structure and rollout matters more than the choice.

## Scenario questions with full answers
With these tools, small mistakes have a wide effect. Interviewers want to hear that you limit the damage first, understand the cause, and build a safety net.

### Scenario: a bad change is spreading

"You merged a change ten minutes ago. Web servers fail one after the other."

"The agents pull at random times, so about a third have it already. I stop the spread first: I disable the agents on all web servers with a tool that reaches them at once, or I revert the deployment on the central server, which is faster in most setups. Then the broken servers: after the revert, I run the agent on them in small groups and check the service. When users are fine, I look for the reason in one failed report. In the follow-up I ask why the test did not find it and why the change went to all servers at once. The result is a first group of five servers and an automatic stop when failed runs increase."

### Scenario: 300 servers by hand

"A company has 300 servers and no configuration management. How do you start?"

"I collect facts from all of them and group them by purpose. I begin with a base profile that has little risk and clear value: time, users with their keys, monitoring. I describe the **present** state, run everything in noop, and look at the differences. Each difference is a question to somebody: mistake or purpose? When noop is quiet for a group, I switch it on for real. Then I take one application, build a new server from the code, and compare it with the old one. I do not promise to describe all 300. Some should be replaced or switched off."

### Scenario: two owners

"A developer complains that Puppet always resets her change in the nginx configuration."

"Puppet does what it should, so the question is about the process. I ask what she needs. If it is a value, I make it a parameter in Hiera and show her how to open a pull request. If she needs to try things on a test server, she can disable the agent there for a limited time. If the application team should own this file, we take it out of our module and agree on a folder that belongs to them. Turning the agent off for ever is no solution, because the server would no longer get security settings."

### Scenario: an old version

"The company runs a Puppet version that no longer gets support, with 80 modules. Plan the upgrade."

"I read the release notes for removed features and look at the present warnings about deprecated code in the logs, since these are the list of work. I update the modules first to versions that support both the old and the new Puppet. The unit tests run with both versions in the pipeline. Then I set up a new server, compile catalogs for all nodes on both, and compare them. When the differences are explained, the test machines move to the new server, then production in groups. The server is upgraded before the agents, because newer agents with an older server are not supported. The CA is backed up and moved with care."

### Scenario: move away

"Management wants to replace Chef with images and Kubernetes. Is that good, and how?"

"For stateless services, it often is. I would sort the systems: what is stateless moves to containers first. The knowledge in the cookbooks is valuable, since it says exactly what a server needs, so I read them when I write Dockerfiles and images. Databases and special systems stay on virtual machines, and Chef stays for them until the last one is gone. In the meantime, I freeze new development in the old cookbooks. The risk is a double world for years, so each quarter should have a clear goal of what is switched off."

### Exercise

Answer aloud: "A security rule says that SSH must not allow passwords. You have 500 servers under Puppet. Roll it out, and prove it."

### Solution

"First I check who still signs in with a password, from the login records, and give these people keys. Otherwise I lock them out. The change is a parameter in the SSH module, and the file is checked with `sshd -t` through `validate_cmd` before it is used, because a broken SSH configuration on 500 servers would be the worst case.

I run noop everywhere and look for machines with their own special configuration. Then I release it to ten servers, with one open session as a way back, and test a new login. After a day, I release it in groups.

For the proof, I do not use the Puppet report alone, because silent machines are missing there. An InSpec profile runs against all addresses of the inventory and tests the effective setting with `sshd -T`. The list has three groups: right, wrong and not reachable. The last group is work too. Afterwards, the test runs each week."

### Key points

- Stop the spread first, then repair, then look for the cause.
- Begin with the present state and noop on servers that somebody configured by hand.
- A fight over a file is a question of ownership.
- Upgrade the server before the agents, and compare catalogs.
- Prove a rule by testing the machines, and count the silent ones.

### Questions

Question: How do you stop a bad configuration release immediately?
Answer: I revert the release on the central server, so that no further agent gets it, and disable the agents on the affected group if needed. Then I repair the changed machines in small groups. The command to disable all agents should be prepared and tested before the emergency.

Question: How do you handle a server that needs to be different for one week?
Answer: The difference goes into the data of this node, with a comment, a ticket and a date. Disabling the agent for a week would also stop security changes and is easily forgotten. A reminder removes the entry afterwards.

Question: How do you convince a team that fears automatic changes in production?
Answer: I start with noop, so that they see reports without any change. When the reports are quiet and correct for some weeks, we switch on harmless parts, such as users and time. Restarts of critical services stay behind an approval until the trust is there.

Question: You must change a setting that needs a restart on all nodes of a database cluster. Would you let the agents do it?
Answer: No. Agents run at independent times, so two members could restart together. The agent writes the setting without a restart, and a coordinated tool restarts one member at a time, replicas first, with a check of the cluster between the steps.
