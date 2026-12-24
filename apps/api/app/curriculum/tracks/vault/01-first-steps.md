---
title: First steps with Vault
level: basic
---

## Why secrets need their own store
A **secret** is any piece of data that gives access: a password, an API token, a private key, a connection string. An application with ten services may use fifty of them. This lesson explains why the usual places for them fail, and what a secret store does differently.

### Where secrets end up without a plan

| Place | What goes wrong |
|---|---|
| In the source code | everybody with access to the repository has them, also in old commits |
| In a `.env` file on servers | many copies, no list of readers, forgotten at the next change |
| In chat or email | stays in the archive of every participant |
| In the settings of a build system | one hacked build reads all of them |
| In a shared document | nobody knows who has copied it |

Security teams call this **secret sprawl**. The problem is not only that secrets are readable. When something happens, nobody can answer three simple questions: Who has this password? Who used it yesterday? What breaks if we change it now?

> If a secret was ever committed to Git, removing the line is not enough. It stays in the history and in every clone. Change the secret at its source first, so that the old value is worthless. Clean the history afterwards.

### What a secret store does

**Vault** is a server that keeps secrets and gives them out by rules. It does five things:

1. It **encrypts** everything before it writes to the disk. A stolen disk is useless.
2. It **authenticates** each caller: a person, a server, a container.
3. It **authorizes** by policies. What is not allowed is refused.
4. It writes an **audit log** of each request.
5. It **creates** secrets when they are needed, and removes them after a set time.

The last point is the biggest difference to a password manager. For a database, Vault does not have to store one password for all. It can create a new user for each application, valid for one hour. Such secrets are called **dynamic**. A stolen one is soon worthless.

### The words you need

| Word | Meaning |
|---|---|
| Secrets engine | a part that stores or creates secrets, mounted at a path such as `database/` |
| Auth method | a way to prove who you are, such as a Kubernetes identity or single sign-on |
| Token | what you get after the login; you show it with every request |
| Policy | a list of paths and allowed actions |
| Lease | the time for which a dynamic secret is valid |
| Seal | the state in which Vault has data but cannot decrypt it |

A request always has the same way: log in with an auth method, get a token with policies, ask for a path, and Vault checks the policy, lets the engine answer and writes the audit log.

```text
application --login--> auth method --> token (policies, end time)
application --token + path--> policy check --> secrets engine --> secret
                                   |
                                   +--> audit log
```

### When you do not need it

Vault is a server that you must run, back up, update and unseal. If it is down, applications cannot get new secrets. For a small team in one cloud, the secret manager of the cloud provider is often enough: nobody runs a server, and access uses the rights of the cloud. Vault is worth the work if you have several clouds or your own data center, if you want dynamic secrets for many systems, or if you want one set of rules and one log for everything.

There is also **OpenBao**, a free version that was split off from Vault after its license changed in 2023. The basic ideas and most commands are the same, so this course helps with both.

### Encoding is not encryption

A frequent mistake is to think that a value in base64 is protected. Base64 only changes the alphabet. Anyone can turn it back, without a key.

```python
import base64

stored = base64.b64encode(b"db-password-example").decode()
print("stored: ", stored)
print("decoded:", base64.b64decode(stored).decode())
```

Output:
```text
stored:  ZGItcGFzc3dvcmQtZXhhbXBsZQ==
decoded: db-password-example
```

Kubernetes Secrets show their values in this form. So a manifest with such a value does not belong into Git.

### Exercise

A colleague committed an API key of a payment provider an hour ago, noticed it, and pushed a second commit that deletes the line. List what must happen, in the right order, and give the reason for the order.

### Solution

1. Create a new key at the provider and give it to the application.
2. Revoke the old key. From now on the copy in the history is harmless.
3. Read the log of the provider for the last hour, to see whether somebody used the key.
4. Then remove the value from the history if the rules demand it, and tell everybody with a clone.
5. Add a scanner for secrets that runs before each commit, and move the key into the secret store.

Cleaning the history first would waste time, while the key still works for anyone who has already copied it.

### Key points

- A secret store encrypts, checks identity, applies policies, logs each access and can create short-lived secrets.
- A leaked secret must be changed at its source. Deleting it from Git is not enough.
- Dynamic secrets are created for one user and removed after a set time.
- Base64 is an encoding and protects nothing.

### Questions

Question: Why is an environment file on each server not good enough for secrets?
Answer: There are many copies, and nobody knows who has read them. There is no log, no end date and no central place to change a value. A change must reach every server at the same time, so in practice nobody changes anything.

Question: What does Vault offer that a shared password manager does not?
Answer: Applications can log in with their own identity and get only what a policy allows. Vault can create credentials on demand with an end time, encrypt data as a service, issue certificates and write an audit log for each request.

Question: A password was committed and removed in the next commit. Is it safe now?
Answer: No. It is still in the history and in all clones and forks. Change the password first, check for misuse, and clean the history later.

Question: When would you use the secret manager of a cloud instead of Vault?
Answer: When everything runs in that cloud and stored secrets with rotation are enough. It needs no operation and uses the existing access rights. Vault pays off with several platforms, dynamic secrets for many systems, or certificates and encryption as a service.

## A practice server, the command line and the API
You can learn all of Vault on your own machine. It has a **dev mode** that starts in a second, needs no setup and forgets everything when it stops.

### Start it

```bash
vault server -dev -dev-root-token-id=root
```

Or with Docker:

```bash
docker run --rm --name vault -p 8200:8200 \
  -e VAULT_DEV_ROOT_TOKEN_ID=root hashicorp/vault
```

Dev mode differs from a real server in several ways. The data is only in memory. It is already unsealed. It speaks HTTP without encryption. You know the root token, which may do everything. Never use it for real secrets, and never let it be reachable from other machines.

In a second terminal, tell the command line tool where the server is:

```bash
export VAULT_ADDR=http://127.0.0.1:8200
export VAULT_TOKEN=root
vault status
```

```text
Key             Value
---             -----
Seal Type       shamir
Initialized     true
Sealed          false
Total Shares    1
Threshold       1
Storage Type    inmem
HA Enabled      false
```

(Shortened.) The most important line is `Sealed false`. A sealed Vault answers almost no request.

| Variable | Meaning |
|---|---|
| `VAULT_ADDR` | address of the server, the default is `https://127.0.0.1:8200` |
| `VAULT_TOKEN` | the token to use |
| `VAULT_CACERT` | the file with the authority for its certificate |
| `VAULT_NAMESPACE` | the namespace, in the commercial version |

If you forget `VAULT_ADDR` with a dev server, you see `server gave HTTP response to HTTPS client`, because the default address begins with `https`.

### The first secret

```bash
vault kv put -mount=secret shop/db username=shop password=example-only
vault kv get -mount=secret shop/db
vault kv get -mount=secret -field=password shop/db
vault kv get -mount=secret -format=json shop/db
```

`secret` is the path of the engine, and `shop/db` is the name inside it. One entry holds several fields. `-field` prints a single value and is meant for scripts. `-format=json` works with nearly every command.

> What you type on the command line stays in the history of your shell and is visible in the list of processes. For real values, read from a file or from the standard input: `vault kv put -mount=secret shop/db password=-` or `password=@file.txt`.

### Everything is a path

Vault looks like a file system. Every function has a path, and there are only a few actions:

| Command | HTTP | Meaning |
|---|---|---|
| `vault read` | `GET` | read, or create a dynamic secret |
| `vault write` | `POST` or `PUT` | store, configure or call a function |
| `vault list` | `LIST` | names below a path |
| `vault delete` | `DELETE` | remove |

The groups `vault kv`, `vault token`, `vault policy`, `vault auth` and `vault secrets` are comfortable forms of these four. `vault path-help database/` explains the paths of a mounted engine.

### Engines are mounted

```bash
vault secrets list
vault secrets enable -path=team-a kv-v2
vault secrets disable team-a
vault auth list
vault auth enable userpass
```

You can mount the same engine several times at different paths, for example one for each team. The data of the mounts is strictly separated. Be careful with `disable`: it deletes everything below the path, and the leases of the mount are revoked.

### The HTTP API

The command line does nothing that you could not do with HTTP. Applications use the API directly or through a library. The token goes into a header:

```bash
curl -s -H "X-Vault-Token: $VAULT_TOKEN" \
  "$VAULT_ADDR/v1/secret/data/shop/db"
```

```json
{
  "request_id": "example",
  "lease_id": "",
  "renewable": false,
  "lease_duration": 0,
  "data": {
    "data": { "password": "example-only", "username": "shop" },
    "metadata": { "version": 1, "destroyed": false }
  }
}
```

(Shortened.) Note two things. The path contains `data`, although you did not type it on the command line. The next lessons come back to this, because it matters for policies. And the value is at `.data.data`: the outer `data` belongs to every answer of Vault, the inner one to the key/value engine.

To see the request behind a command, add `-output-curl-string`. This is the fastest way to learn the API:

```bash
vault kv get -mount=secret -output-curl-string shop/db
```

There is also a web page at `/ui`, which is useful for people who only look up a value.

### Exercise

Write a shell line that reads the password from `secret`, `shop/db`, and starts `./server` with the environment variable `DB_PASSWORD`, without printing the value. Then name one weakness of this method.

### Solution

```bash
DB_PASSWORD="$(vault kv get -mount=secret -field=password shop/db)" ./server
```

The value is read when the program starts, so a later change is not noticed until the next start. In addition, the environment of a process can be read by the same user and by root, and it often appears in error reports.

### Key points

- Dev mode is unencrypted, in memory and unsealed. It is only for learning.
- Every function is a path, with read, write, list and delete.
- `VAULT_ADDR` and `VAULT_TOKEN` tell the tool where to go and who you are.
- `-output-curl-string` shows the HTTP request behind a command.

### Questions

Question: What is different between a dev server and a production server?
Answer: Dev mode keeps data in memory, starts unsealed, uses plain HTTP and prints a root token. A production server has durable storage, TLS and audit logs, starts sealed, and the root token is revoked after the setup.

Question: The command fails with "server gave HTTP response to HTTPS client". What do you do?
Answer: The tool speaks HTTPS, which is its default, and the server speaks HTTP. For a dev server, set VAULT_ADDR to http://127.0.0.1:8200. For a real server, this message would mean that TLS is missing or a proxy is wrong.

Question: Why should you not write a secret value directly in a command?
Answer: It is saved in the shell history and other users of the machine may see it in the process list. Read it from the standard input or from a file with limited rights.

Question: What happens to the data when you disable a secrets engine?
Answer: All data stored below that mount is deleted, and its leases are revoked. There is no undo except a restored backup, so few people should have this right.

## Key/value secrets with versions
The simplest secrets engine stores what you give it. It is called **key/value**, short KV. It exists in two versions. Version 1 keeps only the last value. Version 2 keeps older ones, and this is what you should use.

### Versions protect you from mistakes

Each write creates a new version. By default, Vault keeps the last ten.

```bash
vault kv put   -mount=secret shop/mail host=mail.example.com key=a1
vault kv patch -mount=secret shop/mail key=b2
vault kv get   -mount=secret -version=1 shop/mail
vault kv rollback -mount=secret -version=1 shop/mail
```

- `put` replaces **all** fields. If you write `vault kv put ... key=b2`, the field `host` is gone in the new version. This is the most common mistake with KV.
- `patch` changes only the named fields and keeps the others.
- `rollback` reads an old version and writes it again as a new one. Nothing is lost by it.

### Three kinds of deleting

| Command | Effect | Can be undone |
|---|---|---|
| `vault kv delete` | marks the latest version as deleted | yes, with `undelete` |
| `vault kv destroy -versions=2` | removes the data of this version | no |
| `vault kv metadata delete` | removes all versions and the name | no |

So after `delete`, the value is still in Vault. If a value must really disappear, use `destroy`. For a leaked password this is still not the point: change it in the system where it is used.

### Data and metadata

Version 2 puts the data and the description of the data at different paths. The command line hides it, but policies and the API need the real paths:

| Action | Real path |
|---|---|
| read or write a value | `secret/data/shop/mail` |
| list names, read or change metadata | `secret/metadata/shop/mail` |
| soft delete of given versions | `secret/delete/shop/mail` |
| undelete | `secret/undelete/shop/mail` |
| destroy | `secret/destroy/shop/mail` |

The metadata holds the times of all versions, and your own notes:

```bash
vault kv metadata put -mount=secret \
  -custom-metadata=owner=team-mail -max-versions=20 shop/mail
vault kv metadata get -mount=secret shop/mail
```

An owner in the metadata answers the question "whom do I ask before I change this?". Field names and paths are not secret. Everybody with the right to list can see them, and paths appear in the logs. Do not put confidential text into a name.

### Two people write at the same time

Anna reads version 4 and changes a field. At the same moment, Ben does the same with another field. The second write wins, and the change of the first is lost. **Check and set** prevents it: you say which version you believe to be the current one.

```bash
vault kv put -mount=secret -cas=4 shop/mail host=mail.example.com key=c3
```

If the current version is no longer 4, Vault refuses the write. `-cas=0` means "only if it does not exist yet". This small model shows the rule:

```python
class Store:
    def __init__(self):
        self.versions = []

    def put(self, data, cas=None):
        current = len(self.versions)
        if cas is not None and cas != current:
            return f"refused: current version is {current}, not {cas}"
        self.versions.append(data)
        return f"version {current + 1}"


store = Store()
print(store.put({"key": "a"}, cas=0))
print("Anna:", store.put({"key": "b"}, cas=1))
print("Ben: ", store.put({"key": "c"}, cas=1))
```

Output:
```text
version 1
Anna: version 2
Ben:  refused: current version is 2, not 1
```

You can demand this check for a whole mount with `vault write secret/config cas_required=true`.

### A good order of paths

Paths are the base for policies, so plan them before you store the first hundred secrets. A form that works well is `environment/team-or-service/thing`:

```text
prod/shop/db
prod/shop/mail
test/shop/db
```

With this order, one line in a policy gives the shop in production exactly its own secrets. Some teams use one mount for each environment. This separates even more, because a wrong rule in one mount cannot reach another.

### What KV does not do

KV stores a password but does not know what it is for. If you write a new database password into KV, the database still has the old one. Something else must change it there. This is the reason for the dynamic secrets in a later lesson. KV is right for values that come from outside, such as the key of a payment provider.

### Exercise

`secret/shop/api` has the fields `url`, `user` and `token` in version 7. A colleague ran `vault kv put -mount=secret shop/api token=new`. The application now fails because `url` is missing. Repair it so that the new token is kept.

### Solution

```bash
vault kv rollback -mount=secret -version=7 shop/api
vault kv patch -mount=secret shop/api token=-
```

The first command writes the content of version 7 again, now as version 9. The second changes only the token and reads its value from the standard input. For the future, the colleague should use `patch` for single fields.

### Key points

- `put` replaces all fields, `patch` changes single fields.
- `delete` can be undone, `destroy` and `metadata delete` cannot.
- The real path of a value contains `data`, and listing uses `metadata`.
- `-cas` prevents that two writers overwrite each other.

### Questions

Question: What is the difference between KV version 1 and version 2?
Answer: Version 1 stores only the last value. Version 2 keeps several versions, allows undelete and rollback, has metadata and supports check and set. Its API paths contain data and metadata, so policies differ.

Question: You deleted a secret in KV version 2 by mistake. Is it lost?
Answer: No. A normal delete only marks the version as deleted. vault kv undelete with the version number brings it back. Only destroy or deleting the metadata removes the data.

Question: After changing one field, all other fields of a secret are missing. Why?
Answer: vault kv put writes a complete new version with only the given fields. Use patch for single fields. The old version is still there and can be restored with rollback.

Question: How do you prevent two administrators from overwriting each other's changes?
Answer: Use check and set. The writer names the version that the change is based on, and Vault refuses the write if there is a newer one. It can be made mandatory for a mount or a single secret.

## Policies: who may do what
Vault refuses everything that no rule allows. The rules are written in **policies**. A policy is a small text with paths and actions. If you give each application its own policy with only its own paths, a break-in into one application does not reveal the secrets of the others.

### A first policy

```hcl
# shop-read
path "secret/data/prod/shop/*" {
  capabilities = ["read"]
}

path "secret/metadata/prod/shop/*" {
  capabilities = ["list", "read"]
}
```

```bash
vault policy write shop-read shop-read.hcl
vault policy list
vault token create -policy=shop-read -ttl=15m
```

The first path contains `data`, because the policy works on the real API paths. A policy for `secret/prod/shop/*` would be accepted without an error, and every read would fail with `permission denied`. This is the most frequent problem of beginners.

### Capabilities

| Capability | Allows |
|---|---|
| `create` | write to a path that has no value yet |
| `update` | change an existing value, or call a function |
| `patch` | change single fields |
| `read` | read |
| `delete` | delete |
| `list` | see names, not values |
| `sudo` | use paths that are protected as administrative |
| `deny` | refuse, even if another policy allows this path |

For writing you usually give `create` and `update` together. Many functions, such as encryption, are calls with `POST`, so they need `update`.

### Patterns in paths

- `*` is allowed only at the **end** and stands for any text: `secret/data/prod/*`.
- `+` stands for exactly one part of a path: `secret/data/+/shop/db`.

If several paths fit, the most **specific** one is used, and not the sum. Exact paths win over patterns, and a longer fixed beginning wins over a shorter one. This program shows it for the simple case with a star at the end:

```python
policy = {
    "secret/data/prod/*": {"read"},
    "secret/data/prod/shop/*": {"read", "create", "update"},
    "secret/data/prod/shop/root": {"deny"},
}


def allowed(path, action):
    if path in policy:
        rules = policy[path]
    else:
        fits = [p for p in policy if p.endswith("*") and path.startswith(p[:-1])]
        if not fits:
            return False
        rules = policy[max(fits, key=len)]
    return "deny" not in rules and action in rules


for path, action in [
    ("secret/data/prod/mail/key", "read"),
    ("secret/data/prod/shop/db", "update"),
    ("secret/data/prod/shop/root", "read"),
    ("secret/data/test/shop/db", "read"),
]:
    print(f"{path:28}{action:8}{allowed(path, action)}")
```

Output:
```text
secret/data/prod/mail/key   read    True
secret/data/prod/shop/db    update  True
secret/data/prod/shop/root  read    False
secret/data/test/shop/db    read    False
```

If a token has **several policies** with the same path, their capabilities are added together. If one of them says `deny` for this path, the answer is no.

### Two special policies

- `root` may do everything. It cannot be changed. The first token has it.
- `default` is added to nearly all tokens. It allows small things, such as looking up and renewing your own token.

### One policy for many users

Imagine that each employee gets a private area. You do not want to write 300 policies. A **template** in the path is filled with data of the caller:

```hcl
path "secret/data/people/{{identity.entity.name}}/*" {
  capabilities = ["create", "update", "read", "delete"]
}
```

The **entity** is the person or program behind the token. Vault creates it at the first login. If a person can log in by two methods, you can connect both to one entity.

### Testing rules

```bash
vault token capabilities secret/data/prod/shop/db
vault token capabilities "$SHOP_TOKEN" secret/data/prod/shop/db
vault kv get -mount=secret -output-policy prod/shop/db
```

The first line shows what your own token may do on a path. The second does it for another token. `-output-policy` prints the rule that a command would need. It does not run the command. Take its answer as a start and make it narrower.

> A change of a policy counts at once, also for tokens that exist already. A change of the **list** of policies of a role counts only for new tokens.

### Keep policies in Git

Write policies as files, have them reviewed, and load them with a tool such as Terraform. Nobody should edit them by hand in production. Otherwise you cannot answer who gave which right, and when.

### Exercise

The service `billing` must read all secrets below `prod/billing/` in the mount `secret`, must not list anything, and must be able to encrypt with the key `invoices` at `transit/encrypt/invoices`. Write the policy.

### Solution

```hcl
path "secret/data/prod/billing/*" {
  capabilities = ["read"]
}

path "transit/encrypt/invoices" {
  capabilities = ["update"]
}
```

Encryption is a `POST` call, so it needs `update`. There is no rule for `metadata`, so listing is refused. There is also no rule for `transit/decrypt/invoices`. If the service only writes invoices, it does not need to read them.

### Key points

- Everything is refused until a policy allows it.
- Policies use real API paths, so KV version 2 needs `data` and `metadata`.
- The most specific path decides. If several policies name this same path, `deny` wins.
- Check rules with `vault token capabilities` before you deploy.

### Questions

Question: A policy allows read on secret/shop/*, but the application gets permission denied. The engine is KV version 2. Why?
Answer: The real path contains data: secret/data/shop/*. The command line adds it, but policies do not. Listing needs secret/metadata/shop/* with the list capability.

Question: A token has two policies. One allows read on a path, the other denies it. What happens?
Answer: The request is refused. Capabilities of the same path from several policies are added together, but deny wins over all of them.

Question: What is the difference between create and update?
Answer: create allows writing to a path that has no value yet, update allows changing an existing one. Calls that run a function, such as encrypting, need update. Writers normally get both.

Question: How do you give each user a private path without writing a policy for each?
Answer: With a templated policy. The path contains a placeholder such as the name of the identity entity, and Vault fills it in for the caller at the time of the request.
