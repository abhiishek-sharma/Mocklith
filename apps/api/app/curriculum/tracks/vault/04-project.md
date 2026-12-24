---
title: Project, from a .env file to Vault
level: advanced
---

## Project part 1: a real server, policies and a database
A small shop has an application and a PostgreSQL database. The password is in a `.env` file on the server, and five people have a copy. In this project, you move it to Vault: first the server and the rules, and in the second part the application. Everything runs on one machine with Docker, and you need the `vault` program on your computer for the commands. Work through the steps in order, and read the audit log after each one, because it shows you what Vault really does.

### Step 1: a server that is not in dev mode

Create a folder `vault-lab` with this file `config/vault.hcl`:

```hcl
ui           = true
api_addr     = "http://127.0.0.1:8200"
cluster_addr = "http://127.0.0.1:8201"
disable_mlock = true

listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = true
}

storage "raft" {
  path    = "/vault/file"
  node_id = "lab"
}
```

`tls_disable` is only for this practice on your own machine. The file `compose.yaml` starts both services:

```yaml
services:
  vault:
    image: hashicorp/vault
    command: server
    ports: ["127.0.0.1:8200:8200"]
    volumes:
      - ./config:/vault/config:ro
      - vault-data:/vault/file
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: only-for-the-lab
      POSTGRES_DB: shop
volumes:
  vault-data:
```

The port is bound to `127.0.0.1`, so nobody else in your network reaches it.

### Step 2: initialize and unseal

```bash
docker compose up -d
export VAULT_ADDR=http://127.0.0.1:8200
vault operator init -key-shares=3 -key-threshold=2
vault operator unseal
vault operator unseal
export VAULT_TOKEN=...   # the root token that init printed
vault status
```

`init` creates the keys and prints three shares, of which two are enough. Each call of `unseal` asks for one share and shows the progress. Write down the three shares and the token for this exercise. Now run `docker compose restart vault` and `vault status`. It says `Sealed true`: the keys were only in memory. Unseal it again.

### Step 3: switch on the audit log first

```bash
vault audit enable file file_path=stdout
docker compose logs -f vault
```

In a container, `stdout` is practical. From now on, you see each request. Look at how the values are hashed.

### Step 4: prepare the database

```bash
docker compose exec -T db psql -U postgres shop <<'EOF'
CREATE TABLE orders (id serial PRIMARY KEY, item text NOT NULL);
INSERT INTO orders (item) VALUES ('tea'), ('cup');
CREATE ROLE shop_app NOLOGIN;
GRANT SELECT, INSERT ON orders TO shop_app;
GRANT USAGE ON SEQUENCE orders_id_seq TO shop_app;
CREATE ROLE vault_admin LOGIN CREATEROLE PASSWORD 'first-password';
GRANT shop_app TO vault_admin WITH ADMIN OPTION;
EOF
```

- `shop_app` is the group role with the rights. Nobody can log in with it.
- `vault_admin` may create roles and hand out the membership in `shop_app`. It is not a superuser.

### Step 5: the database engine

```bash
vault secrets enable database
vault write database/config/shopdb \
  plugin_name=postgresql-database-plugin allowed_roles=shop \
  connection_url="postgresql://{{username}}:{{password}}@db:5432/shop" \
  username=vault_admin password=first-password
vault write -f database/rotate-root/shopdb

cat > create.sql <<'EOF'
CREATE ROLE "{{name}}" WITH LOGIN PASSWORD '{{password}}'
  VALID UNTIL '{{expiration}}' IN ROLE shop_app;
EOF
vault write database/roles/shop db_name=shopdb \
  default_ttl=2m max_ttl=6m creation_statements=@create.sql \
  revocation_statements='DROP ROLE IF EXISTS "{{name}}";'
```

`creation_statements` runs when somebody reads the role, and `revocation_statements` when the lease ends. The database user needs no rights of its own, since the membership in `shop_app` brings them, and the membership disappears together with the user.

The times are very short on purpose, so that you can watch the end. After `rotate-root`, the value `first-password` no longer works. Only Vault knows the new one.

### Step 6: try it

```bash
vault read database/creds/shop
docker compose exec db psql -U postgres -c '\du'
sleep 150
docker compose exec db psql -U postgres -c '\du'
```

In the first list, you see a user whose name begins with `v-`. After two minutes, it is gone. Now create two more, and use the emergency brake:

```bash
vault read database/creds/shop
vault read database/creds/shop
vault lease revoke -prefix database/creds/shop
```

Both users vanish at once.

### Step 7: policy and login for the application

```bash
vault policy write shop - <<'EOF'
path "database/creds/shop" {
  capabilities = ["read"]
}
EOF

vault auth enable approle
vault write auth/approle/role/shop token_policies=shop \
  token_ttl=5m token_max_ttl=1h \
  secret_id_ttl=10m secret_id_num_uses=1
```

There is no platform identity on a single machine, so AppRole is the choice here. The policy has exactly one path.

### Step 8: test what is forbidden

A rule is tested only when you have seen it refuse something:

```bash
T=$(vault token create -policy=shop -ttl=5m -field=token)
VAULT_TOKEN=$T vault read database/creds/shop      # works
VAULT_TOKEN=$T vault read database/config/shopdb   # permission denied
VAULT_TOKEN=$T vault policy list                   # permission denied
```

### Step 9: a named administrator instead of root

The root token has no end and may do everything, so it must not be your daily tool. Create an account for yourself with a policy for this laboratory:

```bash
vault auth enable userpass
vault policy write lab-admin - <<'EOF'
path "database/*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}
path "auth/approle/*" {
  capabilities = ["create", "read", "update", "delete", "list"]
}
path "sys/leases/*" {
  capabilities = ["update", "list", "sudo"]
}
EOF
vault write auth/userpass/users/anna token_policies=lab-admin \
  token_ttl=8h password=-
```

`vault login -method=userpass username=anna` gives you a token for one working day. Keep the root token for part 2 only until everything works, and then revoke it.

### Exercise

The step `vault write -f database/rotate-root/shopdb` was run with the user `postgres` instead of `vault_admin`. What are the consequences, and why does the project avoid it?

### Solution

The superuser of the database now has a password that only Vault knows. No person can log in with it over the network, and a broken Vault would mean a locked database. In addition, Vault would work as a superuser, so a mistake in a role could do anything. With an own user that has only `CREATEROLE` and the membership with the admin option, both dangers are smaller.

### Key points

- Enable the audit log before the first real secret.
- Give Vault its own database user with few rights, and rotate its password.
- Practice with very short times to see what happens at the end of a lease.
- Test refusals as well as allowed requests.

### Questions

Question: Which steps do you do right after vault operator init on a production server?
Answer: Distribute the unseal shares to different people, unseal, enable two audit devices, set up a login method and administrator policies, and check that a normal administrator can log in. Then revoke the root token.

Question: Why does Vault get its own database user and not the superuser?
Answer: It needs only the right to create roles and to grant the membership in the application role. With fewer rights, a mistake or a break-in has a smaller effect. After rotating the password, only Vault knows it, and the superuser stays available for people.

Question: How do you prove that a policy is correct?
Answer: Create a token with only this policy and try both: the paths that must work and the paths that must be refused. vault token capabilities gives the same answer without running the request. Such checks can run in a pipeline.

## Project part 2: the application gets its secrets
Vault can now create database users. The application still reads its `.env` file. You change this without teaching the application anything about Vault: an agent logs in, fetches the values, writes a file and keeps it fresh.

### Step 1: the application

The program reads a file with the connection data. It checks the time of the last change before each task. If the file is new, it builds a new connection. The decisive part has no database in it, so you can run it anywhere:

```python
import json
import os
import tempfile


class Credentials:
    def __init__(self, path):
        self.path = path
        self.stamp = None
        self.value = None

    def current(self):
        stamp = os.stat(self.path).st_mtime_ns
        changed = stamp != self.stamp
        if changed:
            with open(self.path) as file:
                self.value = json.load(file)
            self.stamp = stamp
        return self.value, changed


def write(path, user, stamp):
    with open(path + ".new", "w") as file:
        json.dump({"username": user, "password": "example"}, file)
    os.utime(path + ".new", ns=(stamp, stamp))
    os.replace(path + ".new", path)


path = os.path.join(tempfile.mkdtemp(), "db.json")
write(path, "v-shop-1", stamp=1)
creds = Credentials(path)
for step in range(4):
    if step == 2:
        write(path, "v-shop-2", stamp=2)
    value, changed = creds.current()
    print(step, value["username"], "new connection" if changed else "reuse")
```

Output:
```text
0 v-shop-1 new connection
1 v-shop-1 reuse
2 v-shop-2 new connection
3 v-shop-2 reuse
```

`os.replace` exchanges the file in one step, so the program never reads a half-written one. The agent works in the same way.

### Step 2: the agent

```hcl
vault {
  address = "http://vault:8200"
}

auto_auth {
  method "approle" {
    config = {
      role_id_file_path   = "/bootstrap/role_id"
      secret_id_file_path = "/bootstrap/secret_id"
      remove_secret_id_file_after_reading = true
    }
  }
}

template_config {
  exit_on_retry_failure = true
}

template {
  destination = "/secrets/db.json"
  perms       = "0640"
  contents    = <<EOT
{{ with secret "database/creds/shop" }}
{"username": "{{ .Data.username }}", "password": "{{ .Data.password }}"}
{{ end }}
EOT
}
```

- `auto_auth` logs in, renews the token and logs in again if necessary.
- `template` reads the secret, writes the file and renews the lease. When the lease reaches its maximum, it fetches a new user and writes the file again.
- For a value from KV version 2, the path would be `secret/data/...`, and the fields would be at `.Data.data`.

### Step 3: a shared folder in memory

```yaml
  agent:
    image: hashicorp/vault
    command: agent -config=/agent/agent.hcl
    volumes:
      - ./agent:/agent:ro
      - ./bootstrap:/bootstrap
      - secrets:/secrets
    depends_on: [vault]
  app:
    image: python:3.13-slim
    command: python /app/app.py
    volumes:
      - ./app:/app:ro
      - secrets:/secrets:ro
    depends_on: [agent]
# and under the top-level key "volumes":
#   secrets:
#     driver_opts: { type: tmpfs, device: tmpfs }
```

A volume of the type `tmpfs` exists only in memory. The application can read it but cannot write. In Kubernetes, the agent injector builds the same arrangement with an init container, a sidecar and a volume in memory.

### Step 4: deliver the first secret

```bash
mkdir -p bootstrap
vault read -field=role_id auth/approle/role/shop/role-id > bootstrap/role_id
vault write -f -field=secret_id auth/approle/role/shop/secret-id \
  > bootstrap/secret_id
docker compose up -d agent app
docker compose logs agent
```

The secret ID works once and for ten minutes. The agent also removes the file after reading, if its user may write in this folder. Now there is a weakness: if the agent restarts, it needs a **new** secret ID. This is the price of AppRole. On a platform with its own identity, the step disappears completely.

### Step 5: watch and break

1. `docker compose exec app cat /secrets/db.json`: note the user. Wait six minutes and look again. The user is a different one, and the application goes on.
2. `docker compose stop vault`: the application works on until the lease ends. With 2 minutes, this is soon. Now you see why real times should be longer than a failure.
3. Start Vault again, unseal it, and read the log of the agent. It logs in or renews by itself, if its token is still valid.
4. Revoke the token of the agent by its accessor from the audit log, and watch what happens to the database user.

### Step 6: remove the old way

1. Change the old password in the database, so that all copies of the `.env` file are worthless.
2. Watch the log of the database for logins with the old user. If somebody still tries, you have found a forgotten script.
3. Remove the old user after a week without logins.
4. Add a scanner for secrets to the pipeline.

Without step 1, the project has achieved nothing: the shared password would still work.

### What is different in production

| Laboratory | Production |
|---|---|
| one server | three or five servers in several zones |
| no TLS | TLS on every connection |
| shares in a text file | auto-unseal, or shares with different people |
| AppRole | identity of the platform |
| commands by hand | policies and roles in Git, applied by a pipeline |
| lease of 2 minutes | 1 hour or more, longer than a likely failure |
| root token | revoked, administrators log in with single sign-on |

### Exercise

The team wants to add an API key for a mail provider. It comes from outside and cannot be dynamic. Add it to the laboratory: the storage, the policy and the template. Say how a new key reaches the application.

### Solution

```bash
vault secrets enable -path=secret kv-v2
vault kv put -mount=secret shop/mail key=-
vault policy write shop - <<'EOF'
path "database/creds/shop" { capabilities = ["read"] }
path "secret/data/shop/mail" { capabilities = ["read"] }
EOF
```

```hcl
template {
  destination = "/secrets/mail.key"
  contents    = <<EOT
{{- with secret "secret/data/shop/mail" }}{{ .Data.data.key }}{{ end -}}
EOT
}
```

KV has no lease, so the agent asks again at a regular interval, about every five minutes by default, and rewrites the file when the value changed. The application must read the file again. During the change, both keys must be valid at the provider for at least this time.

### Key points

- An agent keeps Vault out of the application. The program only reads a file.
- The program must notice a changed file and build new connections.
- The change is complete only when the old password no longer works.
- Leases must be longer than the failures that you want to survive.

### Questions

Question: How can an application use Vault without any change in its code?
Answer: Vault Agent logs in, fetches the secrets and writes them to a file with a template, or starts the program with environment variables. The application reads its usual configuration. It still needs to notice changes, or the agent must restart it.

Question: What are the steps to move an existing application from a shared password to dynamic credentials?
Answer: Create a role and a policy, run the agent beside the application, and let the application read the file. When everything works, change the old password, watch for logins that still use the old user, and remove it at the end.

Question: Why is a lease of two minutes a bad choice in production?
Answer: If Vault is away for more than two minutes, all database users end and the application stops. It also means a lot of work for Vault and the database. The lease should be longer than a realistic failure, for example one hour.

Question: Why is it not enough to put the new secret into Vault?
Answer: All old copies are still valid. Only when the old credential is changed or removed at its source is the risk gone. Watching the old user first shows which forgotten programs still need it.
