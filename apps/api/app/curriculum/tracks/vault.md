---
title: HashiCorp Vault and secrets
group: devops
summary: Store secrets in one place, give short-lived access and rotate without downtime.
aliases: HashiCorp Vault, OpenBao, secrets management
---

# Basic

## Why secrets need their own store
A secret is anything that gives access: a password, an API token, a private key. Secrets often end up in Git, in chat or in files on servers, and then nobody knows who has them or how to change them. A secret store such as Vault keeps them encrypted, checks who is asking, allows only what a policy says and writes an audit log of each request. Applications ask for a secret when they need it. If a secret was ever committed to Git, deleting the line is not enough, because it stays in the history and in every clone. Replace the secret first, then clean up.

Question: A password was pushed to a Git repository and removed in the next commit. Why must you still change it?
Answer: The old commit is still in the history and in every copy that somebody already pulled. You must assume that others have read it, so only a new password makes the old one worthless.

## Paths and policies
Vault works like a tree of paths. A secrets engine is mounted at a path and handles requests under it. The simplest one, key/value, stores the data you give it, and version 2 keeps older versions, so you can undo a wrong write. A policy lists paths and what may be done there: `read`, `create`, `update`, `delete`, `list`. Everything that is not allowed is refused. Give each application its own policy for its own path. One trap: in key/value version 2 the real path contains `data`, so a policy for `secret/shop/db` does not work, while one for `secret/data/shop/db` does. Another is a secret typed on the command line, which stays in your shell history.

```bash
vault kv put -mount=secret shop/db password=-   # reads the value from standard input
vault kv get -mount=secret -field=password shop/db

vault policy write shop-read - <<'EOF'
path "secret/data/shop/*" {
  capabilities = ["read"]
}
EOF
```

Question: Why should each application have its own Vault policy instead of one policy that reads everything?
Answer: If one application is broken into, the attacker gets only its secrets and not those of all others. The audit log also shows clearly which application read what.

# Intermediate

## How machines prove who they are
A person can log in with single sign-on, but a program needs another way. Vault has authentication methods that use an identity the platform already gives. In Kubernetes, a Pod shows its service account token, and Vault asks the cluster whether it is real. Cloud servers can use their cloud identity in the same way. After a successful login, Vault returns a token that has policies and an end time. The application renews it or logs in again. Avoid a fixed Vault token in a configuration file: it is simply one more secret to protect. When the platform offers no identity, AppRole uses a role id and a secret id, and you must deliver the secret id safely.

```bash
vault write auth/kubernetes/role/shop \
  bound_service_account_names=shop \
  bound_service_account_namespaces=prod \
  token_policies=shop-read \
  token_ttl=1h
```

Question: Why is Kubernetes authentication better than putting a long-lived Vault token into the Pod's settings?
Answer: The Pod proves its identity with something the cluster already gives it, and receives a token that ends soon. A fixed token could be copied and used by anyone until somebody notices.

## Dynamic secrets and leases
A static password is shared by many and changed rarely. With dynamic secrets, Vault creates a new account when an application asks. For a database, Vault connects as an administrator and makes a user with a random password and limited rights. The secret comes with a lease, which is a time limit. When the lease ends or is revoked, Vault deletes the user. A stolen password then works only for a short time, and each instance has its own user, so the audit is clear. Applications must be ready for this: they renew the lease and open new connections with new credentials before the old ones end. A pool that holds old credentials forever will fail suddenly.

```bash
vault write database/roles/shop \
  db_name=orders \
  creation_statements="CREATE ROLE \"{{name}}\" LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}'; GRANT SELECT ON ALL TABLES IN SCHEMA public TO \"{{name}}\";" \
  default_ttl=1h max_ttl=24h

vault read database/creds/shop
```

Question: An application works for a day after each start and then loses its database connection. It uses dynamic secrets. What is the likely cause?
Answer: The credentials reached their maximum time and Vault removed the user, but the application kept using them. It must ask for new credentials before the end and rebuild its connection pool with them.

# Advanced

## Sealing and unsealing
Vault encrypts all data before it writes it to storage. The encryption key is protected by a root key, and a freshly started Vault does not have it. This state is called sealed: it knows where the data is but cannot read it. To unseal the classic way, several people enter their parts of a split key, for example three of five, so nobody can do it alone. With auto-unseal, a cloud key service or hardware device decrypts the root key at start. That is practical when servers restart often. It also makes a new dependency: if that key is deleted, your data is gone, even with a perfect backup. So protect the key, test a full restore, and plan how applications behave while Vault is down.

```hcl
seal "awskms" {
  region     = "eu-central-1"
  kms_key_id = "alias/vault-unseal"
}

storage "raft" {
  path    = "/opt/vault/data"
  node_id = "vault-1"
}
```

Question: What do you win and what do you risk when you change from manual unsealing to auto-unseal with a cloud key?
Answer: Servers can restart without several people being present. But Vault now depends on that key service, and if the key is lost or deleted the data cannot be decrypted, not even from a backup.

## The first secret and safe rotation
To read secrets, an application must first prove who it is. If it uses a stored credential for that, you have only moved the problem. This is called the secret zero problem. The best answer is an identity from the platform, which nobody has to store. If you must hand over a credential, use response wrapping: Vault gives a token that opens the real secret once and ends soon. If someone opened it earlier, your own attempt fails, and you know about the theft.

Rotation is the other half. Changing a shared password breaks every program that still has the old one. Let two versions work at the same time: create the new one, move all users to it, check that the old one is no longer used, then remove it. Practice this before an emergency.

```bash
vault write -wrap-ttl=60s -f auth/approle/role/shop/secret-id
vault unwrap "$WRAPPING_TOKEN"
```

Question: How do you replace a password that ten services use without an outage?
Answer: Allow two valid credentials for a while. Create the new one, move the services to it one by one, confirm in the logs that nobody uses the old one, and only then disable it.
