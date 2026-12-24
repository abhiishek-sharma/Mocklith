---
title: Inside Vault and running it in production
level: advanced
---

## Seal, unseal and the keys behind it
You start a production Vault, and it refuses to work: `Vault is sealed`. This is not a fault. It is the central idea of the design. The server has the encrypted data, but it does not have the key, and it cannot get the key alone.

### Three layers of keys

```text
your data        encrypted with   the encryption key (in the keyring)
the keyring      encrypted with   the root key
the root key     encrypted with   the unseal key
the unseal key   split into       shares for several people
```

Everything that Vault writes goes through the **barrier**. This is the layer that encrypts and decrypts, with AES-256 in GCM mode. Storage behind the barrier is considered untrusted: it sees only encrypted values. While Vault is running, the keys are only in memory. A restart forgets them, and so Vault is sealed again.

Why several layers? You can change the unseal key, for example when a person leaves, without encrypting all data again. Only the root key has to be encrypted anew.

### Splitting the key

The unseal key is split with **Shamir's secret sharing**. With 5 shares and a threshold of 3, any three people can open Vault, and two cannot find out anything.

The idea is geometry. A straight line is fixed by two points, a parabola by three. The secret is the point of the curve at `x = 0`. Each person gets another point of the same curve. With enough points, you can calculate the curve. Here is the principle in a tiny number range, too small for real use:

```python
P = 257
secret, a, b = 123, 45, 67          # y = secret + a*x + b*x*x


def share(x):
    return x, (secret + a * x + b * x * x) % P


def recover(points):
    total = 0
    for i, (xi, yi) in enumerate(points):
        term = yi
        for j, (xj, _) in enumerate(points):
            if i != j:
                term = term * xj * pow(xj - xi, -1, P) % P
        total = (total + term) % P
    return total


shares = [share(x) for x in range(1, 6)]
print("three shares:", recover([shares[0], shares[2], shares[4]]))
print("other three: ", recover(shares[1:4]))
print("only two:    ", recover(shares[:2]))
```

Output:
```text
three shares: 123
other three:  123
only two:     246
```

Any three points give the secret 123. Two give a wrong number, and nothing shows how wrong.

### Initialize and unseal

```bash
vault operator init -key-shares=5 -key-threshold=3
vault operator unseal        # three times, by three people
vault status
```

`init` runs once in the life of a cluster. It prints the shares and the first root token, once and never again. Give each share to another person, best encrypted with their PGP key (`-pgp-keys`). Every server must be unsealed separately after each restart.

### Auto-unseal

Three people at three in the morning is hard to organize. With **auto-unseal**, a key service in the cloud or a hardware device decrypts the root key:

```hcl
seal "awskms" {
  region     = "eu-central-1"
  kms_key_id = "alias/vault-unseal"
}
```

The servers now unseal themselves. During `init`, you get **recovery keys** instead of unseal keys. They approve certain operations, such as creating a new root token. They **cannot** unseal Vault.

This moves the trust. If the cloud key is deleted, your data is lost, together with all backups, because they are encrypted with the same chain. Protect this key against deletion, and limit who may use it.

| Point | Shamir | Auto-unseal |
|---|---|---|
| After a restart | people enter shares | works alone |
| Depends on | enough people | the key service and the network |
| Fits | few restarts, strict separation | cloud, containers, many clusters |

### Maintenance of keys

| Command | Effect |
|---|---|
| `vault operator rotate` | a new encryption key for new data, old ones stay in the keyring |
| `vault operator rekey` | new unseal or recovery shares, for example after a person leaves |
| `vault operator generate-root` | a new root token, approved by several people |
| `vault operator seal` | seal at once, in an emergency |

In version 2, `rekey` and `generate-root` also need a valid token. The shares alone are no longer enough.

> The root token of `init` should be used only for the setup and then be revoked. If you need one later, create it with `generate-root`, use it, and revoke it on the same day.

### Exercise

A team stores all five unseal shares in one shared folder "so that we do not lose them". Another team uses auto-unseal, and any administrator of the cloud account can delete the key. Name the risk of each and one improvement.

### Solution

First team: whoever opens the folder has the full key, so splitting has no effect. Give the shares to different people, encrypted for each of them. Second team: one mistake or one hacked account destroys all secrets forever. Forbid deletion for normal administrators, use the waiting time that key services offer before a deletion, and set an alert on every attempt. Then test a restore.

### Key points

- Data is encrypted by the keyring, the keyring by the root key, and the root key by the unseal key.
- After a restart, Vault is sealed, because keys exist only in memory.
- With Shamir, a number of shares below the threshold tells nothing.
- With auto-unseal, losing the cloud key means losing all data and backups.

### Questions

Question: What does sealed mean?
Answer: Vault can reach its storage but does not have the key in memory to decrypt it. It answers almost no request until enough unseal shares are entered or auto-unseal gets the root key decrypted.

Question: Why is the unseal key split, and what does a threshold of three out of five mean?
Answer: So that no single person can open Vault. Any three of the five shares rebuild the key. Two shares give no information. At the same time, two people can be missing without a problem.

Question: What is the difference between unseal keys and recovery keys?
Answer: Unseal keys decrypt the root key and open Vault. Recovery keys exist with auto-unseal. They only authorize operations such as generating a root token, and they cannot unseal if the key service is gone.

Question: What is the biggest risk of auto-unseal?
Answer: The dependency on the external key. If it is unreachable, restarted servers stay sealed. If it is deleted, the data and all backups can never be decrypted. So protect it against deletion and monitor its use.

## High availability, backups and upgrades
If Vault is down, new pods do not start, leases are not renewed, and data encrypted with transit cannot be read. So production needs several servers and a tested way back after a disaster.

### A cluster with integrated storage

Vault can keep its data itself and copy it between servers with the **Raft** protocol. This is called **integrated storage**, and it is the recommended choice today. Raft is a method by which servers agree on one order of changes. A write counts when a **majority** has it on disk.

| Servers | Majority | Can lose |
|---|---|---|
| 1 | 1 | 0 |
| 3 | 2 | 1 |
| 5 | 3 | 2 |

Four servers are not better than three: the majority is three, so again only one may fail. Five servers in three data centers or zones are the usual size for important clusters.

```hcl
ui            = true
api_addr      = "https://vault-1.example.com:8200"
cluster_addr  = "https://vault-1.example.com:8201"
disable_mlock = true

listener "tcp" {
  address       = "0.0.0.0:8200"
  tls_cert_file = "/etc/vault/tls/tls.crt"
  tls_key_file  = "/etc/vault/tls/tls.key"
}

storage "raft" {
  path    = "/opt/vault/data"
  node_id = "vault-1"
  retry_join {
    leader_api_addr = "https://vault-2.example.com:8200"
  }
}
```

- Port 8200 is for clients. Port 8201 is for the servers among themselves.
- `api_addr` is the address that other servers give to clients. A wrong value leads to strange redirects.
- `disable_mlock = true` is recommended with integrated storage. `mlock` prevents memory from being written to the swap area. Without it, you must switch swap off or encrypt it, or keys could reach the disk.

### Active and standby

Only one server is **active** and does the work. The others are on **standby**. If a request reaches a standby, it is forwarded to the active server. So in the free version, more servers bring safety but **not** more speed. The commercial version has performance standbys that answer reads.

If the active server fails, the others elect a new one within seconds. Clients should repeat a failed request.

A load balancer finds out the state with `/v1/sys/health`:

| Status | Meaning |
|---|---|
| 200 | active and unsealed |
| 429 | unsealed standby |
| 501 | not initialized |
| 503 | sealed |

You can send traffic only to servers with 200, or also accept standbys with `?standbyok=true`.

```bash
vault operator raft list-peers
vault operator raft autopilot state
vault operator step-down
```

### When the majority is lost

If two of three servers are destroyed, the last one cannot become active. It refuses to work alone, because it cannot know whether the others are only out of reach and accept different changes. If they really are gone, you write a file `peers.json` that names the remaining server and restart it. This is a step for emergencies. Do it only when you are sure that the others never come back.

### Backups

```bash
vault operator raft snapshot save backup.snap
vault operator raft snapshot restore backup.snap
```

A **snapshot** is a complete copy at one moment, still encrypted. You need the same unseal keys, or the same cloud key, to use it. So the backup alone is useless, and this is on purpose. Three rules:

1. Create snapshots regularly, for example each hour, and store them in another place.
2. Keep unseal shares or access to the key apart from the snapshots.
3. **Test the restore.** Put a snapshot into an empty cluster with `restore -force`, since its own keys differ, unseal it with the keys of the old cluster, and read a known value. A backup without a test is a hope.

A snapshot also contains leases. After a restore to yesterday, users that were created today still exist in the database, and Vault does not know them. Clean them up by their name and age.

> Copies on three servers are not a backup. If somebody deletes a mount, it is deleted on all three within milliseconds.

### Upgrades

Read the notes on important changes for each version on the way first. Then:

1. Take a snapshot.
2. Update the standby servers one after the other. After each one, unseal it and wait until it follows again.
3. Run `vault operator step-down` on the active server, so that an updated one takes over.
4. Update the old active server last.

A downgrade is not supported, because a new version may change the data on disk. The way back is the snapshot together with the old version. This is why you test in another cluster first.

### Failure of a whole region

The commercial version can copy a cluster to another region. In the free version, you build a second cluster and restore snapshots there. You lose what happened since the last one. Decide with the owners of the applications how much loss and how much time is acceptable, and write it down.

### Exercise

A cluster has three servers in one data center. Every night, a snapshot is stored on the disk of server 1. The unseal shares are held by three people, and the threshold is three. Find four weaknesses.

### Solution

1. All servers are in one data center, so one power failure stops everything. Use several zones.
2. The snapshot lies on a server of the same cluster. If the machine is lost, so is the backup.
3. One snapshot a day can lose up to 24 hours of changes.
4. Three shares with a threshold of three: if one person is ill or loses the share, nobody can unseal. Use five shares with a threshold of three.

Nobody has mentioned a restore test either.

### Key points

- Raft needs a majority. Three servers may lose one, five may lose two.
- One active server does the work in the free version, so more servers do not add speed.
- A snapshot is encrypted and useless without the unseal keys or the cloud key.
- Update standbys first, then step down, and never plan with a downgrade.

### Questions

Question: Why does a Vault cluster have three or five servers and not two or four?
Answer: Raft needs a majority for each write. With two servers, the loss of one stops everything. Four need three for a majority, so they can lose only one, the same as three servers. Odd numbers give the best use.

Question: Do more servers make Vault faster?
Answer: Not in the free version. Only the active server handles requests, and standbys forward to it. More servers give availability. For more speed, reduce the load with caching in the agent, batch requests, batch tokens and longer times.

Question: What do you need to restore Vault after all servers are lost?
Answer: A snapshot, the same or a newer version of Vault, the configuration, and the unseal shares or access to the same cloud key. Without the keys, the snapshot cannot be read. That is why this process must be practiced.

Question: How do you upgrade a cluster without a long outage?
Answer: Take a snapshot, update the standbys one by one and unseal them, let the active server step down so that an updated one takes over, and update the last one. Clients see only a short election. There is no supported downgrade, so test before.

## Audit, hardening and rotation
Vault is the most valuable target in your network, since it leads to all others. This lesson is about three things: seeing everything that happens, giving attackers few chances, and changing secrets without an outage.

### The audit log

```bash
vault audit enable file file_path=/var/log/vault/audit.log
vault audit enable -path=second syslog
vault audit list
```

An **audit device** writes each request and each answer as a line of JSON: time, path, action, policies, address, result. Without at least one, you have no answer to the question "who read this secret?".

Secret values are not written in readable form. Vault stores a keyed hash (HMAC) of them. If you find a leaked token somewhere, you can compute the same hash and search for it:

```bash
vault write sys/audit-hash/file input=-
```

There is an important rule: if at least one audit device is enabled and **none** can write, Vault answers no more requests. A request that cannot be logged must not happen. So a full disk can stop Vault. Use two devices of different kinds, rotate the log file, and watch the space.

This small analysis finds a suspicious reader. The lines are shortened:

```python
import json
from collections import defaultdict

log = """{"who": "shop", "op": "read", "path": "secret/data/prod/shop/db"}
{"who": "report", "op": "read", "path": "secret/data/prod/shop/db"}
{"who": "report", "op": "read", "path": "secret/data/prod/mail/key"}
{"who": "report", "op": "read", "path": "secret/data/prod/pay/token"}
{"who": "shop", "op": "read", "path": "secret/data/prod/shop/db"}"""

paths = defaultdict(set)
for line in log.splitlines():
    entry = json.loads(line)
    paths[entry["who"]].add(entry["path"].rsplit("/", 1)[0])

for who, areas in sorted(paths.items()):
    note = "  <- check" if len(areas) > 2 else ""
    print(f"{who}: {len(areas)} areas{note}")
```

Output:
```text
report: 3 areas  <- check
shop: 1 areas
```

### What to alert on

- Use of a root token, and every `generate-root`.
- Changes of policies, auth methods and audit devices.
- Many refused requests of one identity.
- Reading of many different paths in a short time.
- Any server that becomes sealed.

### Hardening the server

| Measure | Reason |
|---|---|
| TLS on every connection, also behind a load balancer | tokens would be readable on the way |
| own machine or own nodes, no other services | a hole in another program would reach the memory |
| run as a normal user, no swap, no core dumps | memory holds the keys |
| firewall: only 8200 for clients, 8201 between servers | fewer ways in |
| revoke the root token after the setup | it may do everything and has no end |
| policies and configuration in Git with a review | changes are visible and can be undone |
| rate limits with `sys/quotas/rate-limit` | one broken client cannot stop the others |

Whoever is root on the server while it is unsealed can read the memory. So Vault cannot protect against the administrators of its own machines. Keep this group small.

### Rotation without an outage

Changing a password seems easy: write a new one. But the database accepts the new password at one moment, and forty programs learn it at forty other moments. In between, they fail.

The safe way lets **two** credentials work at the same time:

1. Create a second credential in the target system.
2. Store it in Vault.
3. Let all programs move to it.
4. Check that nobody uses the first one any more, in the log of the target system.
5. Remove the first one.

Many systems support this, for example with two API keys for each account, or with two database users `shop_a` and `shop_b` that are used in turn. Dynamic secrets do the same automatically: old and new users overlap, because each lease ends on its own.

### A plan for a leak

1. Revoke: `vault token revoke -accessor`, or `vault lease revoke -prefix` for all dynamic secrets of a path.
2. Change static values at their source.
3. Read the audit log: what did this identity read in the time in question? Change these secrets as well.
4. Close the way in: a role that is too wide, a value in a log, a hacked build job.
5. If the server itself is in doubt: `vault operator seal`. This stops everything at once, so agree on who may decide it.

Practice this once a year with a test secret. People who search for the right command during an attack lose time.

### Exercise

On Monday at 9:00, every request to Vault fails, and the servers are unsealed. The log says that the audit device cannot write, `no space left on device`. How do you repair it, and which three changes prevent it?

### Solution

Free some space on the volume with the audit log, for example by moving old, already transferred files. Vault then answers again. Do not switch off the audit log to win time, because then nobody sees what happens. For the future: rotate the file daily and send the lines to a central system, use a second audit device of another kind, and alert when the volume is 80 percent full.

### Key points

- Enable at least two audit devices. If none can write, Vault refuses all requests.
- Values appear in the log only as a keyed hash, which you can compute for a search.
- Rotate with two valid credentials, and remove the old one only when nobody uses it.
- Prepare for a leak: revoke by accessor or prefix, then read what was accessed.

### Questions

Question: Why can a full disk of the audit log stop Vault?
Answer: Vault does not answer requests that it cannot log. If all enabled audit devices fail, it refuses everything. So you use at least two different devices and watch their space.

Question: Are secrets visible in the audit log?
Answer: No, sensitive values are replaced by an HMAC. Paths, names and times are readable, so do not put confidential data into paths. With the audit-hash function, you can compute the hash of a known value and search for it.

Question: How do you change a shared password without an outage?
Answer: Two credentials must be valid at the same time. Create the second one, distribute it, wait until all programs use it, verify that the first is unused, and only then remove it.

Question: You learn that a pod was taken over. What do you do in Vault?
Answer: Revoke its token by the accessor, which also ends its leases, and close the role until the hole is fixed. From the audit log, I list everything that this identity read and change these secrets. If it had transit rights, I check how much it decrypted.

## Performance and troubleshooting
Most problems with Vault are small: a wrong address, a missing word in a path, an expired token. A few are large: too many leases or a storage that is too slow. This lesson gives you a table for the first kind and a method for the second.

### Messages and their causes

| Message | Usual cause | First check |
|---|---|---|
| `connection refused` | wrong address, server down | `VAULT_ADDR`, `vault status` |
| `server gave HTTP response to HTTPS client` | `https` in the address of a dev server | `VAULT_ADDR` |
| `x509: certificate signed by unknown authority` | your authority is not known | `VAULT_CACERT` |
| `Vault is sealed` | restart without unseal | seal status, access to the key service |
| `missing client token` | no login, header missing | `vault token lookup` |
| `permission denied` | policy, expired token, wrong path | see below |
| `no handler for route` | nothing mounted at this path | `vault secrets list` |
| `wrapping token is not valid or does not exist` | too late, or already opened | treat it as a possible theft |
| `local node not active but active cluster node not found` | no leader | `vault operator raft list-peers` |

### Permission denied, step by step

Vault does not say why it refuses. It also does not tell you whether the path exists, because this would help an attacker. So check in this order:

1. **Is the token valid?** `vault token lookup`. An expired token gives the same message.
2. **Which policies does it have?** They are in the output of the same command.
3. **What may it do on this path?** `vault token capabilities PATH`.
4. **Is the path the real one?** With KV version 2, it contains `data`. See it with `-output-curl-string`.
5. **Namespace?** In the commercial version, a missing namespace is a frequent reason.

```bash
vault token lookup -format=json | jq '.data | {policies, ttl, path}'
vault token capabilities secret/data/prod/shop/db
```

If `vault kv get` fails with a message about a `preflight capability check`, the tool could not find out the version of the engine, because the token has no right at all below this mount. Then the path or the policy is wrong from the beginning.

### Too many leases

Each login with a service token and each dynamic secret is stored with its end time. A program that logs in for **every** request creates thousands of them. This is called a lease explosion. The signs are growing memory, slow answers and very slow starts, since a new active server must load all leases.

This estimate shows how fast it happens. The number of living leases is the rate multiplied by the lifetime:

```python
def living(per_second, ttl_hours):
    return int(per_second * ttl_hours * 3600)


print("login per request, 32 days:", living(20, 32 * 24))
print("login per request, 1 hour: ", living(20, 1))
print("one login per pod, 1 hour: ", living(300 / 3600, 1))
```

Output:
```text
login per request, 32 days: 55296000
login per request, 1 hour:  72000
one login per pod, 1 hour:  300
```

The remedies: reuse the token until its end, set short times at the role, use batch tokens for short tasks, and set a limit with a lease count quota where your version has it.

### What limits the speed

- **Writes** must reach the disk of a majority of servers. Fast disks and a short network distance between the servers matter most. A login with a service token is a write.
- **Reads** from KV are cheap.
- **Cryptography** costs CPU time: RSA keys in PKI, large transit calls, and `userpass` logins, whose hashes are slow on purpose.

So the order of measures is: fewer logins, fewer writes, caching in the agent, faster disks, more CPU. More servers do not help, as the lesson about high availability showed.

### Numbers to watch

| Metric | Meaning |
|---|---|
| `vault.core.handle_request` | time for requests |
| `vault.expire.num_leases` | number of living leases |
| `vault.core.unsealed` | 1 if unsealed |
| `vault.raft.commitTime` | time until a majority has a change |
| `vault.audit.log_request_failure` | failures of the audit log |

They are available at `/v1/sys/metrics?format=prometheus`, with a token that may read this path. Set alerts on sealed servers, on a leader that changes often, on a rising number of leases, and on the end dates of the server certificate and the authority.

### Tools for a deeper look

`vault operator diagnose` checks the configuration, the storage, TLS and the disk of a server that does not start. `vault debug -duration=2m` collects metrics, state and profiles into one archive. Check what is inside before you send it to anybody.

### Applications must handle failures

A library call to Vault can fail like any network call. Good clients:

- keep the last good value in memory and go on until it ends,
- repeat with growing pauses and a random part,
- report a clear error with the path, but never with the value or the token,
- have a health check that does not fail only because Vault is away. Otherwise a short failure of Vault restarts all your pods, and then none of them can start.

### Exercise

After a new release, Vault answers slowly. `vault.expire.num_leases` rose from 4,000 to 900,000 in two days. The audit log shows the path `auth/kubernetes/login` 5 times a second from one service. The role has no `token_ttl`. What happened, and what do you do now and later?

### Solution

The service logs in for each request, and each token lives for 32 days, because the role sets no time. 5 per second make 432,000 new tokens a day. Now: roll the release back, set `token_ttl=20m` for the role, and revoke the old tokens in portions, so that the removal itself does not overload the server. Later: the service keeps its token and renews it, the review checks for a TTL in every role, and an alert watches the number of leases.

### Key points

- `permission denied` also means an expired token or a wrong path. Check the token first.
- Logging in for each request creates a lease explosion.
- Writes are limited by disks and by the network between servers, not by the number of servers.
- A health check of an application must not depend on Vault.

### Questions

Question: You get permission denied. How do you proceed?
Answer: I check whether the token is valid and which policies it has with token lookup. Then token capabilities for the exact API path. With KV version 2, I make sure that data is in the policy path. In namespaces, I check that the right one is set.

Question: What is a lease explosion, and how do you prevent it?
Answer: The number of stored leases or tokens grows faster than they end, usually because a client logs in for each request with a long TTL. Memory, storage and start times suffer. Reuse tokens, set short TTLs at the roles, use batch tokens for short jobs and alert on the lease count.

Question: Vault is slow. Would adding two more standby servers help?
Answer: No. In the free version, only the active server works, and each write must now reach more servers. Look for clients with too many logins or writes, for slow disks, and for expensive cryptography first.

Question: Vault is unavailable for five minutes. What should a well-built application do?
Answer: It goes on with the credentials it has, tries again with growing pauses, and logs a clear warning. Its leases are longer than such a failure. Its health check stays green, so that the platform does not restart it for no reason.
