---
title: Going further
level: intermediate
---

## How machines prove who they are
A person can log in with single sign-on, but a program needs another way. Vault has authentication methods that use an identity the platform already gives. In Kubernetes, a Pod shows its service account token, and Vault asks the cluster whether it is real. Cloud servers can use their cloud identity in the same way. After a successful login, Vault returns a token that has policies and an end time. The application renews it or logs in again. Avoid a fixed Vault token in a configuration file: it is simply one more secret to protect. When the platform offers no identity, AppRole uses a role id and a secret id, and you must deliver the secret id safely.

```bash
vault write auth/kubernetes/role/shop \
  bound_service_account_names=shop \
  bound_service_account_namespaces=prod \
  token_policies=shop-read \
  token_ttl=1h
```

### Key points

- The Pod proves its identity with something the cluster already gives it, and receives a token that ends soon.

### Questions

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

### Key points

- The credentials reached their maximum time and Vault removed the user, but the application kept using them.

### Questions

Question: An application works for a day after each start and then loses its database connection. It uses dynamic secrets. What is the likely cause?
Answer: The credentials reached their maximum time and Vault removed the user, but the application kept using them. It must ask for new credentials before the end and rebuild its connection pool with them.
