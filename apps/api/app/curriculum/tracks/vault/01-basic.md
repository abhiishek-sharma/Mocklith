---
title: The basics
level: basic
---

## Why secrets need their own store
A secret is anything that gives access: a password, an API token, a private key. Secrets often end up in Git, in chat or in files on servers, and then nobody knows who has them or how to change them. A secret store such as Vault keeps them encrypted, checks who is asking, allows only what a policy says and writes an audit log of each request. Applications ask for a secret when they need it. If a secret was ever committed to Git, deleting the line is not enough, because it stays in the history and in every clone. Replace the secret first, then clean up.

### Key points

- The old commit is still in the history and in every copy that somebody already pulled.

### Questions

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

### Key points

- If one application is broken into, the attacker gets only its secrets and not those of all others.

### Questions

Question: Why should each application have its own Vault policy instead of one policy that reads everything?
Answer: If one application is broken into, the attacker gets only its secrets and not those of all others. The audit log also shows clearly which application read what.
