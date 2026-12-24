---
title: Identity and short-lived secrets
level: intermediate
---

## Tokens and leases: access that ends
After a login you hold a **token**. It is like a key card: whoever has it can use it, and nobody asks again who you are. So the important question is how long it works and how you can switch it off. The same is true for the secrets that Vault creates.

### What a token contains

```bash
vault token create -policy=shop-read -ttl=1h -explicit-max-ttl=8h
vault token lookup
vault token renew
vault token revoke -accessor "$ACCESSOR"
```

| Field | Meaning |
|---|---|
| `policies` | what it may do |
| `ttl` | time that is left |
| `renewable` | whether the time can be extended |
| `explicit_max_ttl` | an end that no renewal can move |
| `num_uses` | allowed number of requests, 0 means no limit |
| `accessor` | a second identifier, to look up or revoke, but not to use the token |

**TTL** means "time to live". Without a setting, tokens and leases live for 32 days, which is too long for most uses. Set your own values for each role or mount.

A **renewal** starts the time again, as long as the maximum is not reached. After the maximum, only a new login helps. So a program must be able to do both: renew, and log in again.

The accessor is useful for administrators. The audit log contains accessors in a form that can be compared, and you can revoke a token by its accessor without ever seeing the token.

### Kinds of tokens

| Kind | Begins with | Properties |
|---|---|---|
| service token | `hvs.` | the normal one: stored, renewable, can be revoked, can have children |
| batch token | `hvb.` | not stored, cheap, cannot be renewed or revoked one by one |
| root token | `hvs.` | the policy `root`, usually without an end |

**Batch tokens** hold all their data in an encrypted text. Vault writes nothing to the disk for them. They fit many short jobs, such as ten thousand functions a minute.

A **periodic** token has no maximum. It can be renewed forever, if it is renewed in time. It is meant for long-running programs that have no other way to log in again.

### Parents and children

If a token creates another one, the new token is its **child**. If the parent is revoked or ends, all children end as well, with all their secrets. This is good for security: one command cuts off a whole tree. It can also surprise you. An administrator creates a token for an application by hand, their own token ends in the evening, and the application stops. **Orphan** tokens have no parent. Tokens from a login are orphans.

### Leases

Every dynamic secret comes with a **lease**: an identifier, a duration, and the information whether it can be renewed.

```bash
vault read database/creds/shop
vault lease renew database/creds/shop/abc123
vault lease revoke database/creds/shop/abc123
vault lease revoke -prefix database/creds/shop
```

When the lease ends, Vault goes to the database and removes the user. The last command ends all leases below a path. This is your emergency brake: if a service was broken into, one line makes all its database users invalid. Values from KV have no lease. Vault cannot take back a value that was read.

The limits work together. A lease never lives longer than the token that created it. This program calculates when a program must act:

```python
def plan(ttl, max_ttl, step=0.66):
    now, events = 0, []
    expires = ttl
    while expires < max_ttl:
        now += round((expires - now) * step)
        expires = min(now + ttl, max_ttl)
        events.append(f"renew at minute {now}, valid until {expires}")
    events.append(f"new secret needed before minute {max_ttl}")
    return events


print("\n".join(plan(ttl=60, max_ttl=120)))
```

Output:
```text
renew at minute 40, valid until 100
renew at minute 80, valid until 120
new secret needed before minute 120
```

Renew after about two thirds of the time. Then a short failure of Vault does no harm. Add a small random part, or a thousand programs that started together also renew together.

### Mistakes with times

- **Too long.** A leaked token works for weeks.
- **Too short.** Five minutes sounds safe, but each failure of Vault for six minutes then stops everything, and the load is high.
- **No reaction at the end.** The program reads its secret once at the start and fails exactly after the maximum time. If a service breaks every 24 hours, look here first.

Reasonable first values are one hour for tokens of applications with a maximum of a day, and one working day for people.

### Exercise

An application logs in with a token of TTL 1 hour and a maximum of 4 hours. With it, it reads a database user with TTL 2 hours and a maximum of 24 hours. It renews both on time. After how many hours do the database connections fail, and why?

### Solution

After 4 hours. The token reaches its maximum and ends. All leases that were created with it are revoked, although the lease itself would allow 24 hours. The application must log in again before the 4 hours are over, get a new database user, and open new connections with it.

### Key points

- A token carries policies and an end time. Whoever holds it can use it.
- Renewal works only up to the maximum. After that, a new login is needed.
- Revoking a token also ends its child tokens and all leases that it created.
- `vault lease revoke -prefix` ends all secrets of a path at once.

### Questions

Question: What is the difference between TTL and maximum TTL?
Answer: The TTL is how long a token or lease is valid without a renewal. The maximum is the total time that renewals can reach. After it, a new login or a new secret is needed.

Question: What is a token accessor good for?
Answer: It lets you look up or revoke a token without knowing the token itself. It appears in the audit log, so an administrator can end a suspicious token, but nobody can use an accessor to read secrets.

Question: An application stops working exactly 24 hours after each start. What do you suspect?
Answer: Its token or dynamic secret reached the maximum TTL of 24 hours. The application renews it but never logs in again. It must fetch a new secret before the end and replace its connections, or an agent must do this for it.

Question: When do you use batch tokens?
Answer: For a very high number of short tasks. They are not written to storage, so they are cheap. In return, they cannot be renewed, have no children and cannot be revoked one by one.

## How people and machines log in
Before Vault gives out anything, it must know who is asking. An **auth method** checks this and maps the identity to policies. The choice for people is easy. For programs it is the most interesting question of the whole subject.

### People

| Method | Use |
|---|---|
| OIDC or JWT | single sign-on with the login service of the company |
| LDAP | a company directory |
| `userpass` | names and passwords in Vault itself, for tests and small teams |

With OIDC, the browser opens, the person logs in as usual, also with a second factor, and Vault gets the groups. You connect groups with policies. If somebody leaves the company, the account is closed in one place.

```bash
vault login -method=oidc
vault login -method=userpass username=anna
```

`vault login` stores the token in `~/.vault-token`, and the following commands use it.

### Machines, and the first secret

A program cannot type a password. If you give it a password for Vault in a file, you have only moved the problem: this file is now the secret to protect. This is the problem of the **first secret**, also called secret zero.

The best answer is an identity that the platform already gives:

| Platform | Proof of identity |
|---|---|
| Kubernetes | the service account token of the pod |
| AWS | a request signed with the role of the machine |
| Azure, Google Cloud | a signed token from the cloud |
| CI systems such as GitHub Actions, GitLab | a short-lived JWT for the job |
| own servers | a client certificate |

In all cases, nobody has to store anything. The platform creates a proof that is valid for a short time, and Vault checks it with the platform or with its public key.

For a build system, a role can demand more than the right issuer. It can demand a certain repository and branch:

```bash
vault write auth/jwt/role/deploy-shop - <<'EOF'
{
  "role_type": "jwt",
  "user_claim": "repository",
  "bound_audiences": ["vault"],
  "bound_claims": {
    "repository": "example/shop",
    "ref": "refs/heads/main"
  },
  "token_policies": ["deploy-shop"],
  "token_ttl": "10m"
}
EOF
```

Without `bound_claims`, **every** repository on the same platform could log in. This is a real and serious mistake.

### AppRole, when nothing else is possible

**AppRole** works with two parts, like a name and a password. The **role ID** is not very secret and can be part of the configuration. The **secret ID** is the password, and you must bring it to the machine safely.

```bash
vault auth enable approle
vault write auth/approle/role/shop token_policies=shop-read \
  token_ttl=1h token_max_ttl=8h \
  secret_id_ttl=10m secret_id_num_uses=1
vault read auth/approle/role/shop/role-id
vault write -f auth/approle/role/shop/secret-id
```

Here the secret ID works for ten minutes and only once. If somebody finds it later in a log, it is worthless. You can also bind it to a network range with `secret_id_bound_cidrs`.

### Response wrapping

How does a trusted system, such as your deployment tool, bring the secret ID to the machine without seeing it? Vault can **wrap** an answer. It keeps the real answer and returns only a wrapping token.

```bash
vault write -wrap-ttl=60s -f auth/approle/role/shop/secret-id
VAULT_TOKEN="$WRAPPING_TOKEN" vault unwrap
```

The wrapping token opens the content exactly **once** and ends after 60 seconds. This has two advantages. The deployment tool passes on something that has no value later. And theft is noticed: if somebody opened it before, the machine gets an error. Then it must raise an alarm, and not simply ask for a new one. The machine should also check the path from which the wrapped answer came, with `sys/wrapping/lookup`, so that nobody can hand it a false one.

### Comparing the methods

| Question | Platform identity | AppRole | Fixed token in a file |
|---|---|---|---|
| Something to store | nothing | secret ID, short | yes |
| Replaced automatically | yes | by your tool | no |
| Bound to one machine or job | yes | by network, weakly | no |
| Recommended | first choice | second choice | never |

### Exercise

A company runs services on Kubernetes, jobs in GitLab, and one old machine in a cellar without any platform. Choose an auth method for each and one important limit for each role.

### Solution

- Kubernetes: the `kubernetes` method. Bind each role to one service account **and** one namespace.
- GitLab jobs: the `jwt` method. Bind the role to the project and the protected branch, and give a token for ten minutes.
- The old machine: a client certificate with the `cert` method if you can renew it automatically, otherwise AppRole. With AppRole, bind the secret ID to the address of the machine and deliver it wrapped.

### Key points

- People use single sign-on, programs use the identity of their platform.
- A stored credential for Vault is only a new secret to protect.
- Bind roles narrowly: service account and namespace, repository and branch.
- A wrapped answer can be opened once, so a theft is noticed.

### Questions

Question: What is the secret zero problem, and how do you solve it?
Answer: To get secrets, a program must first prove who it is, and a stored credential for this is again a secret. The solution is an identity that the platform creates, such as a Kubernetes service account token or a cloud role. If there is none, use a short-lived AppRole secret ID, delivered with response wrapping.

Question: How does AppRole work, and which part is secret?
Answer: The program sends a role ID and a secret ID and receives a token. The role ID identifies the role and is not very sensitive. The secret ID is like a password, so it should have a short life, few uses and a safe way of delivery.

Question: What does response wrapping protect against?
Answer: The system that delivers a secret never sees the value, only a token for one use. If someone else opens it first, the real receiver gets an error, so a theft is visible. After its short time, the token is worthless.

Question: A CI job logs in to Vault with a JWT. Which mistake would open Vault to strangers?
Answer: To check only the issuer and the audience. All projects on the platform have the same issuer. The role must be bound to claims such as the repository and the branch.

## Secrets for pods in Kubernetes
Kubernetes is the most common place where Vault is used. Each pod has a service account, and so it has an identity. The question is only how the values reach the program. There are four ways, and interviews like to compare them.

### The login

```bash
vault auth enable kubernetes
vault write auth/kubernetes/config \
  kubernetes_host=https://kubernetes.default.svc
vault write auth/kubernetes/role/shop \
  bound_service_account_names=shop \
  bound_service_account_namespaces=prod \
  audience=vault \
  token_policies=shop-read token_ttl=1h
```

1. The pod reads its service account token from a file. It is a signed JWT for a limited time.
2. It sends the token and the role name to `auth/kubernetes/login`.
3. Vault asks the API of the cluster with a **TokenReview** whether the token is real and to whom it belongs.
4. If the name and the namespace fit the role, Vault returns its own token.

For step 3, the service account of Vault needs the right to create token reviews. This is the cluster role `system:auth-delegator`. If it is missing, the login fails with `permission denied`, although the role is right. The `audience` ensures that a token made for another purpose cannot be used. If you set it, the pod must send a token made for this audience.

### Four ways to the application

| Way | How it works | Good to know |
|---|---|---|
| Library in the program | the program speaks with Vault | full control, but every program needs the code |
| Agent sidecar | a second container logs in, renews and writes files | no change in the program, more memory for each pod |
| Secrets operator | an operator copies values into Kubernetes Secrets | easy to use, but the values are now also in etcd |
| CSI provider | the values are mounted as a volume when the pod starts | no copy in etcd, needs a driver on each node |

### The agent sidecar

You install the **agent injector**, and then an annotation is enough:

```yaml
spec:
  template:
    metadata:
      annotations:
        vault.hashicorp.com/agent-inject: "true"
        vault.hashicorp.com/role: "shop"
        vault.hashicorp.com/agent-inject-secret-db: "database/creds/shop"
        vault.hashicorp.com/agent-inject-template-db: |
          {{- with secret "database/creds/shop" -}}
          postgresql://{{ .Data.username }}:{{ .Data.password }}@db/shop
          {{- end }}
    spec:
      serviceAccountName: shop
```

When the pod is created, a webhook adds an init container and a sidecar. The init container writes the file `/vault/secrets/db` before your program starts. The sidecar renews the lease and writes a new file when the values change. The folder is in memory and not on a disk.

Annotations belong to the **pod template**, not to the Deployment itself. If they are in the wrong place, nothing happens and there is no error.

> A new file does not help if the program reads it only once. It must read the file again, or the agent must run a command or send a signal after a change, or the pod must be restarted.

### The operator

The **Vault Secrets Operator** uses custom resources:

```yaml
apiVersion: secrets.hashicorp.com/v1beta1
kind: VaultStaticSecret
metadata:
  name: shop-mail
  namespace: prod
spec:
  vaultAuthRef: shop
  mount: secret
  type: kv-v2
  path: prod/shop/mail
  refreshAfter: 60s
  destination:
    name: shop-mail
    create: true
  rolloutRestartTargets:
    - kind: Deployment
      name: shop
```

The program uses a normal Kubernetes Secret and knows nothing about Vault. With `rolloutRestartTargets`, the Deployment is restarted when the value changes. There is also `VaultDynamicSecret` for secrets with a lease. The **External Secrets Operator** is a similar project that supports many secret stores.

The price: the value now lies in the Kubernetes Secret as well. Everyone with the right to read Secrets in the namespace can see it, and the reading does not appear in the log of Vault. Encrypt Secrets in etcd and keep the rights narrow.

### Which one to choose

- Many teams, simple values, existing charts that expect a Secret: the operator.
- High demands, no copy outside of Vault, database users for each pod: the agent.
- A program that needs new credentials without a restart: a library or the agent with a reload.

### When Vault is down

Running pods keep their values until the leases end. New pods cannot start with the agent, because the init container waits for Vault. If you scale up during a failure of Vault, nothing helps. With the operator, the Kubernetes Secret still exists, so new pods start.

### Exercise

A pod with annotations hangs in `Init:0/1`. The log of the container `vault-agent-init` says `permission denied` for `auth/kubernetes/login`. The role is bound to the service account `shop` in `prod`. Name three checks in a good order.

### Solution

1. Which identity does the pod use? `kubectl get pod NAME -n prod -o jsonpath='{.spec.serviceAccountName}'`. If the manifest names none, it is `default`, and the role refuses it.
2. Do the namespace, the role name in the annotation and the audience fit? `vault read auth/kubernetes/role/shop` shows what is expected.
3. May Vault check tokens? Look for the cluster role binding to `system:auth-delegator`, and read the log of the Vault server.

The error is at the login, so the policy for the secret is not the reason. A wrong policy would show up later, at the path of the secret.

### Key points

- Vault checks the service account token of the pod with the API of the cluster.
- Roles bind a service account name and a namespace to policies.
- The agent writes files and renews them. The operator creates Kubernetes Secrets.
- The program must notice new values, or a renewal changes nothing.

### Questions

Question: How does a pod prove its identity to Vault?
Answer: It sends its service account token, a JWT signed by the cluster. Vault checks it with the TokenReview API and compares the service account and the namespace with the role. Then it returns a Vault token with the policies of the role.

Question: Compare the agent sidecar with an operator that creates Kubernetes Secrets.
Answer: The agent writes the values into the memory of the pod and renews leases, so they never reach etcd, but each pod has an extra container. The operator is simpler for applications and needs no sidecar, but there is a copy in Kubernetes, which must be protected and encrypted.

Question: The agent has written a new password into the file, but the application still fails with the old one. Why?
Answer: The application read the file only at the start and keeps the value or its open connections. It must read the file again when it changes, or the agent has to trigger a reload or a restart.

Question: What happens to your pods if Vault is unavailable for an hour?
Answer: Running pods continue as long as their leases are valid. New pods with an agent cannot start, because the init container cannot log in. So lease times must be longer than a realistic failure, and Vault needs high availability.

## Dynamic database credentials
In many companies, one database user is shared by twelve services, with a password that nobody dares to change. If it leaks, you cannot see who used it. The **database secrets engine** ends this. Vault creates a new user for each request and removes it later.

### Setting it up

```bash
vault secrets enable database

vault write database/config/shopdb \
  plugin_name=postgresql-database-plugin \
  allowed_roles=shop \
  connection_url="postgresql://{{username}}:{{password}}@db:5432/shop" \
  username=vault_admin password=-

vault write -f database/rotate-root/shopdb
```

Vault needs its own database user with the right to create others. Create one only for this purpose. The last command changes its password to a random value that **only Vault knows**. Do not do this with the personal account of an administrator, because nobody can use it afterwards.

A **role** describes what Vault creates:

```bash
vault write database/roles/shop db_name=shopdb \
  default_ttl=1h max_ttl=24h \
  creation_statements=@create.sql
```

The file `create.sql` holds the statements, with placeholders:

```sql
CREATE ROLE "{{name}}" WITH LOGIN PASSWORD '{{password}}'
  VALID UNTIL '{{expiration}}' IN ROLE shop_app;
```

The group role `shop_app` exists already and has the rights on the tables. This is better than many `GRANT` lines here: rights are managed in one place, and removing a user is simple. `VALID UNTIL` is a second line of defense. Even if Vault cannot reach the database at the end, the password stops working for new logins.

### Using it

```bash
vault read database/creds/shop
```

```text
Key                Value
---                -----
lease_id           database/creds/shop/Zk3...
lease_duration     1h
lease_renewable    true
password           (random)
username           v-approle-shop-8fJq...-1767225600
```

The name shows the auth method and the role. In the log of the database, you see at once which service ran a slow query.

### What happens to open connections

When the lease ends, Vault removes the user. In PostgreSQL, a user who still owns objects cannot be removed. This happens when a service creates tables with its short-lived user. So create tables with a separate fixed role, for example `SET ROLE shop_owner` in migrations.

A connection pool is the second trap. It keeps connections open and uses the old password for new ones. This is a safe order:

```python
class Pool:
    def __init__(self, user):
        self.user = user
        self.closed = False


class Database:
    def __init__(self, first_user):
        self.pool = Pool(first_user)
        self.old = []

    def rotate(self, new_user):
        self.old.append(self.pool)
        self.pool = Pool(new_user)

    def close_old(self):
        for pool in self.old:
            pool.closed = True
        names = [pool.user for pool in self.old]
        self.old = []
        return names


db = Database("v-shop-1")
db.rotate("v-shop-2")
print("new queries use", db.pool.user)
print("closed after their queries end:", db.close_old())
```

Output:
```text
new queries use v-shop-2
closed after their queries end: ['v-shop-1']
```

First get new credentials, then open a new pool, send new work there, and close the old pool when its queries are finished. All this must happen before the old lease ends. Many pools have a maximum lifetime for a connection. Set it shorter than the lease.

### Static roles

Some programs need a fixed user name, or the database allows only a few users. A **static role** keeps the name, and Vault changes the password on a schedule:

```bash
vault write database/static-roles/report db_name=shopdb \
  username=report rotation_period=24h
vault read database/static-creds/report
```

| Point | Dynamic role | Static role |
|---|---|---|
| User | new for each request | one fixed name |
| Password known to | one instance | all users of the role |
| End | with the lease | at the next rotation |
| Traces in the database | clear for each instance | shared |

### Limits you should know

- Each credential is a real user in the database. A job that reads a new one every second creates 3600 users in an hour with a TTL of one hour. Reuse the credential until its lease ends.
- If Vault cannot reach the database, it cannot remove users. It tries again, and the leases collect.
- A restored database has no users that were created after the backup. After a restore, revoke all leases of this path, and let the services fetch new ones.
- The same idea exists for other systems: cloud access keys, RabbitMQ, SSH certificates and more.

### Exercise

A service has 40 pods. Each reads one credential at the start, with a TTL of 1 hour and a maximum of 24 hours. The database allows 200 connections. Each pod has a pool of 5. After you introduce rotation, errors `too many connections` appear. Explain them and give two remedies.

### Solution

40 pods with 5 connections use all 200. During a rotation, a pod has two pools for a moment, the old and the new one, so it needs up to 10. If many pods change at the same time, the limit is broken. Remedies: smaller pools, for example 3 connections, or a connection pooler in front of the database; and a random delay, so that the pods do not rotate in the same minute. Closing idle connections of the old pool at once also helps.

### Key points

- Vault creates a database user for each request and removes it when the lease ends.
- Put rights into a fixed group role, and let the short-lived users be members.
- Replace the pool before the lease ends: new credentials, new pool, then close the old one.
- Rotate the password of the administrative user, so that only Vault knows it.

### Questions

Question: What are the advantages of dynamic database credentials?
Answer: Each instance has its own user with a short life, so a leaked password soon stops working. The log of the database shows who did what. You can end the access of one service at once, and nobody has to plan password changes.

Question: Why does a service with dynamic credentials fail after some hours, and how do you fix it?
Answer: The lease reached its maximum, Vault removed the user, and the pool still uses it. The service must fetch new credentials before the end, build a new pool and close the old one. Restarting the pod in time is a simple alternative.

Question: What is the difference between a dynamic and a static role?
Answer: A dynamic role creates a new user for each request. A static role manages one existing user and changes its password on a schedule. Static roles are for programs that need a fixed name.

Question: Vault cannot remove an expired PostgreSQL user, because it owns tables. How do you prevent it?
Answer: Let migrations run with a fixed owner role, or use SET ROLE, so that tables never belong to a short-lived user. The dynamic users only get membership in a group role with the needed rights.

## Encryption as a service with transit
An application stores bank details of customers. The rule says that they must be encrypted. So the developers write encryption code, choose a mode, and put the key next to the data in the configuration. Whoever steals the server has both. The **transit** engine turns this around: the application never sees the key.

### Encrypt and decrypt

```bash
vault secrets enable transit
vault write -f transit/keys/customers
vault write transit/encrypt/customers \
  plaintext="$(printf 'example account' | base64)"
vault write -field=plaintext transit/decrypt/customers \
  ciphertext="$CIPHERTEXT" | base64 -d
```

```text
Key            Value
---            -----
ciphertext     vault:v1:8SDd3WHDOjf7mq69...
key_version    1
```

- The input is encoded in base64, so that any bytes can be sent as JSON.
- Vault **does not store** your data. It returns the encrypted text, and you save it in your own database.
- `v1` is the version of the key. Vault needs it to choose the right one later.

The default key type is `aes256-gcm96`. It encrypts and also protects against changes: if one letter of the text is altered, decrypting fails.

### Changing the key

```bash
vault write -f transit/keys/customers/rotate
vault write transit/rewrap/customers ciphertext="$CIPHERTEXT"
vault write transit/keys/customers/config min_decryption_version=2
```

After `rotate`, new data is encrypted with version 2. Old data can still be read, because Vault keeps the old versions. `rewrap` turns an old text into one of the newest version **without showing the plain text**. So a job can go through the table without the right to decrypt. When all rows are done, `min_decryption_version` switches the old key off.

This small model shows the order. The "encryption" here is only a label:

```python
class Transit:
    def __init__(self):
        self.latest, self.minimum = 1, 1

    def encrypt(self, text):
        return f"vault:v{self.latest}:{text[::-1]}"

    def decrypt(self, cipher):
        _, version, body = cipher.split(":", 2)
        if int(version[1:]) < self.minimum:
            return "refused: key version too old"
        return body[::-1]

    def rewrap(self, cipher):
        return self.encrypt(self.decrypt(cipher))


transit = Transit()
rows = [transit.encrypt("one"), transit.encrypt("two")]
transit.latest = 2
rows[0] = transit.rewrap(rows[0])
transit.minimum = 2
for row in rows:
    print(row, "->", transit.decrypt(row))
```

Output:
```text
vault:v2:eno -> one
vault:v1:owt -> refused: key version too old
```

The second row was forgotten before the minimum was raised. Check that no old row is left before you do this step. You can lower the minimum again as long as the old key versions are not deleted.

### Large data: envelope encryption

Sending a file of one gigabyte to Vault is slow, and the size of a request is limited. For this there are **data keys**:

```bash
vault write -f transit/datakey/plaintext/files
```

Vault returns a new random key twice: once readable and once encrypted. The application encrypts the file with the readable one on its own machine, throws it away, and stores the encrypted key beside the file. To read the file, it asks Vault to decrypt the small key. This is called **envelope encryption**. All large clouds use it for their storage.

### Searching in encrypted data

The same text encrypted twice gives two different results, because each encryption uses a new random value. That is right, but you cannot search for "customer with this account number". Two solutions exist:

- Store a second column with a keyed hash from `transit/hmac/customers`. Equal values give equal hashes, and without the key nobody can test guesses.
- Use **convergent encryption**, in which equal inputs with the same context give equal outputs. It shows an attacker which rows are equal, so use it only where you need it.

### More functions

| Path | Use |
|---|---|
| `transit/sign` and `transit/verify` | signatures, for example for tokens or packages |
| `transit/hmac` | keyed hash |
| `transit/random` | random bytes |
| `transit/hash` | plain hash |

Keys can be of other types for signatures, for example `ed25519` or `ecdsa-p256`. By default a key cannot leave Vault. If you allow export at creation, this cannot be taken back.

### What it protects, and what it does not

It protects against a stolen database, a stolen backup and curious administrators of the database. It does not protect if the application itself is taken over, because the application may call `decrypt`. But the audit log then shows a hundred thousand decrypt calls, and a rate limit can slow them down. Give `decrypt` only to the services that need the plain text.

Every call is a request over the network. For a list with 500 rows, send them together as `batch_input`, or you make 500 requests. And remember that without Vault, no row can be read. Losing the key means losing the data.

### Exercise

A web shop saves tax numbers. The order service writes them, and only the accounting service reads them. Every night, a job must move old rows to the newest key version. Write the three policies.

### Solution

```hcl
# order service
path "transit/encrypt/tax" { capabilities = ["update"] }

# accounting service
path "transit/decrypt/tax" { capabilities = ["update"] }

# nightly job
path "transit/rewrap/tax" { capabilities = ["update"] }
```

They are three separate files. If the order service is taken over, the attacker cannot read a single old number. The job never sees a number either.

### Key points

- Transit encrypts data for you, never stores it and never shows the key.
- Rotation creates a new key version, and `rewrap` updates old texts without revealing them.
- For large data, use data keys: encrypt locally and store the encrypted key with the file.
- Give encrypt, decrypt and rewrap to different services.

### Questions

Question: What is encryption as a service, and which problem does it solve?
Answer: The application sends data to Vault and gets it back encrypted. The key never leaves Vault, so a stolen database or configuration does not reveal the data. Key rotation, access rights and logs are in one place, and developers write no encryption code of their own.

Question: How do you rotate a key without decrypting all data in the application?
Answer: Rotate creates a new version for new data, and the old versions still decrypt. A job sends old texts to rewrap, which returns them in the newest version without showing the plain text. When all rows are done, raise the minimum decryption version.

Question: What is envelope encryption?
Answer: A random data key encrypts the large data locally, and a master key in Vault encrypts the data key. The encrypted data key is stored beside the data. Only the small key has to be sent to Vault for reading.

Question: You must search for an encrypted email address. How?
Answer: Store a keyed hash, such as an HMAC from Vault, in a separate column with an index. For a search, compute the HMAC of the wanted address and compare. A plain hash would be weak, because an attacker could test a list of addresses.

## Certificates from your own authority with PKI
Services inside a company should encrypt their traffic too. For this, each needs a certificate for a name such as `shop.internal.example`. If a person has to create it, it is made for five years, stored in many places, and forgotten until it ends on a Sunday. The **PKI** engine makes Vault a certificate authority that issues certificates in milliseconds.

### Chain of trust

A certificate says: "this public key belongs to this name", signed by an authority. A client trusts it if it trusts the authority. You need two levels:

- The **root authority**. Its key signs only other authorities. It should be kept offline or in a separate, well-protected place.
- The **intermediate authority**. It lives in Vault and signs the certificates of services. If it is compromised, you replace it, and clients that trust the root need no change.

```bash
vault secrets enable -path=pki_int pki
vault secrets tune -max-lease-ttl=43800h pki_int
vault write -field=csr pki_int/intermediate/generate/internal \
  common_name="Example Internal CA" > int.csr
# The root authority signs int.csr and returns int.pem
vault write pki_int/intermediate/set-signed certificate=@int.pem
```

With `internal`, the private key is created in Vault and never leaves it. The file `int.csr` is a **signing request**. It contains only the public key.

### Roles limit what can be issued

```bash
vault write pki_int/roles/shop \
  allowed_domains=shop.internal.example \
  allow_subdomains=true allow_bare_domains=true \
  max_ttl=72h

vault write pki_int/issue/shop \
  common_name=api.shop.internal.example ttl=24h
```

The answer has the certificate, the private key, the chain and a serial number. **Vault does not store the private key.** If you lose the answer, issue a new certificate. A role with `allow_any_name=true` lets its users issue a certificate for any service, also for your login page. So keep roles narrow, one for each service.

If the private key should never travel over the network, the service creates it itself and sends only a signing request to `pki_int/sign/shop`.

### Short life instead of revocation

When a private key is stolen, the certificate should become invalid before its end. For this there are lists of revoked certificates (**CRL**) and a question service (**OCSP**). In practice, many clients do not check them, or go on if the check fails.

With a life of 24 hours, the question becomes small: the stolen certificate ends the same day. This is the main idea of PKI in Vault. It works only if the renewal runs without people.

| Life | Revocation | Renewal by hand |
|---|---|---|
| 1 to 5 years | necessary, but often not checked | possible, and forgotten |
| 90 days | useful | annoying |
| 1 to 3 days | hardly needed | impossible, must be automatic |

This calculation shows how many certificates are valid, and how many are issued, for 300 services that renew after two thirds of the life:

```python
services = 300
for hours in (2160, 72, 24, 1):
    renew_every = hours * 2 / 3
    per_day = services * 24 / renew_every
    print(f"life {hours:5}h: {per_day:8.1f} certificates a day")
```

Output:
```text
life  2160h:      5.0 certificates a day
life    72h:    150.0 certificates a day
life    24h:    450.0 certificates a day
life     1h:  10800.0 certificates a day
```

With very short lives, set `no_store=true` in the role. Then Vault does not keep each certificate in its storage. You can no longer revoke such a certificate by its serial number in the normal way, which is acceptable here. Leases for certificates are off by default (`generate_lease=false`), and it should stay so for large numbers. Also run `pki_int/tidy` regularly, or switch on its automatic form, to remove old entries.

### How services get and renew them

- **Vault Agent** writes the files and runs a reload command after a renewal.
- **cert-manager** in Kubernetes has an issuer for Vault and puts the certificate into a Secret.
- **ACME**: Vault can speak the protocol that public authorities use. Then web servers with an ACME client get internal certificates without knowing Vault.

Always reload the server after a renewal. A program that read its certificate at the start goes on with the old one until it ends.

### Common errors

| Message | Cause |
|---|---|
| `common name ... not allowed by this role` | name is outside of `allowed_domains`, or the subdomain is not allowed |
| `x509: certificate signed by unknown authority` | the client does not trust your root |
| `unable to get local issuer certificate` | the server does not send the intermediate |
| `cannot satisfy request, as TTL would result in notAfter ... beyond the expiration of the CA` | the authority itself ends too early |

The last one is dangerous. Watch the end date of the intermediate authority, and replace it long before.

### SSH

A similar engine signs SSH keys. Instead of copying public keys to hundreds of machines, each machine trusts one authority. A person logs in to Vault, gets their key signed for 30 minutes and connects. If somebody leaves, there is nothing to remove from the machines.

### Exercise

The role `shop` allows `shop.internal.example` with subdomains. A developer asks for a certificate for `shop.internal.example.evil.example`, and another for `pay.internal.example`. What happens, and what would happen with `allow_any_name=true`?

### Solution

Both are refused. The first name only contains the allowed domain but does not end with it. The second belongs to another service. With `allow_any_name=true`, both would be issued, and since all clients trust the authority, the shop service could pretend to be the payment service.

### Key points

- Keep the root authority offline, and let Vault hold an intermediate.
- Roles limit names and life. Make one role for each service.
- Short lives replace revocation, and they need automatic renewal and a reload.
- Vault does not keep the private keys that it issues.

### Questions

Question: Why do you use an intermediate authority and not sign directly with the root?
Answer: Clients trust the root for many years, so its key must be protected best and used rarely. The intermediate does the daily work. If it is compromised, you revoke it and create a new one, and clients that trust the root stay unchanged.

Question: Why are short-lived certificates better than revocation lists?
Answer: Many clients do not check revocation or ignore a failed check. A certificate that is valid for one day ends by itself soon after a theft. The condition is an automatic renewal.

Question: A certificate was renewed on disk, but the service still presents the old one. What is missing?
Answer: The service loaded the certificate at its start. After a renewal, it needs a reload or must watch the file. Vault Agent can run a command after it writes the new file.

Question: What is the danger of a PKI role that allows any name?
Answer: Everyone who may use the role can get a valid certificate for any internal service and pretend to be it. This makes the identity check of mutual TLS worthless. Limit the role to the names of one service.
