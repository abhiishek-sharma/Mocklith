---
title: Going further
level: intermediate
---

## An agent asks a server for its work
The usual setup has a central server and an agent on each machine. In Puppet, the agent collects facts about its machine, such as the system and memory, and sends them. The server combines them with your code into a catalog, which is the full list of wanted resources for that machine. The agent applies it and sends a report. Chef is a little different: the client downloads the cookbooks and calculates the list on the machine itself. Because machines ask by themselves at intervals, a machine that was off catches up later. The price is time: a change does not reach all machines at once. The server is also very powerful, since it decides what runs as root everywhere, so protect it well.

```bash
puppet agent --test --noop   # show what would change, change nothing
puppet agent --test
chef-client --why-run
```

### Key points

- A server that was off or new gets the right state by itself at its next run, and manual changes are repaired.

### Questions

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

### Key points

- The same setting can exist in several levels, and the more special one wins over the general one.

### Questions

Question: A server has a value that nobody expected. How do levels of settings cause this, and how do you find the reason?
Answer: The same setting can exist in several levels, and the more special one wins over the general one. Use the lookup command with its explain option to see which file gave the value.
