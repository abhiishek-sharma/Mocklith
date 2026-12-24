---
title: Interview preparation
level: advanced
---

## Quick review, tricky cases and scenarios on secrets
Questions about secrets come up in interviews for operations, back end and security. The interviewer rarely wants a list of commands. They want to see that you think in identities, lifetimes and failures. This lesson has the facts for a quick review, the cases that catch people, and longer scenarios.

### One sentence for each term

| Term | Sentence |
|---|---|
| Seal | Vault has the data but not the key in memory |
| Barrier | encrypts everything before it reaches the storage |
| Token | proof of a login, with policies and an end |
| Accessor | lets you revoke a token without knowing it |
| Lease | end time of a dynamic secret, can be revoked |
| Policy | paths and actions, everything else is refused |
| Entity | one person or program behind several logins |
| Response wrapping | an answer that can be opened once |
| Transit | encrypts data, never stores it, never shows the key |
| Secret zero | the first proof of identity, best given by the platform |

### Comparisons that are often asked

| Question | Answer in short |
|---|---|
| Vault or Kubernetes Secrets | a Kubernetes Secret is only base64 in etcd, without leases or its own log; Vault adds identity, end times and an audit log |
| Vault or a cloud secret manager | less to operate in one cloud; Vault for many platforms, dynamic secrets and encryption |
| Vault or encrypted files in Git, such as SOPS | simple and reviewable, but no end time, and a person with the key can read all versions |
| KV or dynamic | KV for values from outside, dynamic for systems where Vault can create users |
| Agent or operator in Kubernetes | files in memory with leases, or simple Secrets with a copy in etcd |

### Cases that surprise people

- A policy for KV version 2 without `data` in the path is valid and allows nothing useful.
- `vault kv put` removes fields that you do not name.
- Recovery keys cannot unseal Vault.
- If every audit device fails, Vault stops answering.
- More standby servers do not make the free version faster.
- If the parent token ends, its children and their leases end too.
- Changing a policy counts at once for existing tokens. Changing the policies of a role does not.
- A snapshot without the unseal keys is useless.
- Vault cannot take back a KV value that somebody has read.

### How to structure a design answer

For "design secret management for us", go through five questions:

1. **Who** needs secrets: people, services, build jobs?
2. **How** does each prove its identity, without a stored password?
3. **What** can be dynamic, and what must be stored?
4. **How long** is each valid, and how does the application notice a change?
5. **What if** Vault is down, a secret leaks, or the region is lost?

Most candidates talk only about the third question. The first two and the last one show experience.

### Exercise

Scenario: "We have 60 microservices on Kubernetes, one shared PostgreSQL password, and API keys in the environment variables of the manifests in Git. You have three months. What do you do?" Prepare an answer of two minutes.

### Solution

"First I stop the bleeding. The keys are in Git, so they count as leaked. I list them with a scanner, order them by damage, and change the most dangerous ones in the first week. At the same time, a check in the pipeline stops new secrets from being committed.

In the first month, I set up Vault with five servers in three zones, auto-unseal, TLS, two audit devices and hourly snapshots, and I test a restore. If the company is only in one cloud and has a small team, I would compare this with the secret manager of the cloud first, because it saves the operation.

Then I take one friendly service as a pilot. It logs in with its Kubernetes service account, and its role is bound to its name and namespace. Stored values come through the operator into Kubernetes Secrets, because the 60 teams then need no change in their code. I switch on encryption of Secrets in etcd.

For the database, I create a group role for each service and dynamic users with a lease of a few hours. This finds the first problems: pools that do not notice a change. We solve this in the common library or with a restart. Then the other services follow in groups, with templates for role and policy in Git.

At the end, I remove the shared password. Before that, I look in the log of the database for who still uses it. Success is measured: number of secrets in Git, share of services with their own identity, and the time that we need to change a leaked key."

The answer is good because it has an order by risk, a pilot, a real end, and a number for success.

### Exercise

Scenario: "At 10:00, all new pods hang in the init phase, old ones run normally. Vault was restarted at 09:55 by an update of the nodes." Explain and act.

### Solution

After the restart, Vault is probably sealed. New pods need a login, and the init container waits for it. Old pods still have valid leases, so the time until the first lease ends is my deadline. I check `vault status` on every server. With Shamir, I call the holders of the shares and unseal the servers. With auto-unseal, I look in the log for errors of the key service: rights, network, or a missing key. When a leader exists, the pods continue by themselves. Afterwards, I ask why all servers were restarted at the same time. A PodDisruptionBudget and rules that spread the servers over nodes would have kept the majority. An alert on "sealed" would have told us at 09:55.

### Key points

- Speak about identity, lifetime and failure, and not only about storage.
- A leaked secret is changed at its source before anything else.
- Name the price of Vault: operation, dependency and the work in applications.
- A migration ends when the old credential no longer works.

### Questions

Question: Explain the way of a request from a pod to a dynamic database password.
Answer: The pod sends its service account token to the Kubernetes auth method. Vault checks it with the TokenReview API, compares it with the role and returns a token with policies. With this token, the pod reads database/creds/shop. Vault checks the policy, creates a user in the database, stores a lease, writes the audit log and returns name and password.

Question: Kubernetes already has Secrets. Why would you still use Vault?
Answer: A Kubernetes Secret is stored in etcd and is only encoded unless you encrypt it. Everyone with read rights in the namespace sees it, it has no end time, and rotation is your work. Vault gives short-lived credentials, fine rules, a log for each access, and one place for clusters and other systems.

Question: A developer asks for the production database password to debug a problem. What do you offer?
Answer: Their own short-lived access. They log in with single sign-on, a role gives a read-only database user for one hour, and the log shows their name. Nobody passes on a shared password. For sensitive data, I would add an approval or offer a masked copy.

Question: How do you find out whether a leaked secret was misused?
Answer: Two logs. The audit log of Vault shows which identity read the path and when. The log of the target system shows logins with the credential, with times and addresses. I compare them with the known services. If I cannot exclude misuse, I treat it as misused.

Question: Which failures of Vault would stop your applications, and how do you reduce the effect?
Answer: A sealed or unreachable cluster stops new logins, renewals and transit calls. I use several servers in different zones, auto-unseal with a protected key, leases longer than a likely failure, clients that go on with their last values, and health checks that do not depend on Vault. Transit is the hardest dependency, because every call needs Vault.
