---
title: Identity and access
level: basic
---

## Microsoft Entra ID: users, groups, apps and sign-in
A firewall alone no longer protects a company. People work from home, apps run in the cloud, and partners need access. So the first check for every request is: who is this? In Azure the answer comes from **Microsoft Entra ID**, which was called Azure Active Directory until 2023. Old documents and interviewers still say "Azure AD" or "AAD".

Entra ID is a service for identities on the web. It is not the old Active Directory for Windows networks. That one uses protocols such as Kerberos and has organizational units and group policies. Entra ID speaks HTTP with **OAuth 2.0**, **OpenID Connect** and **SAML**. Companies often have both and copy accounts from the old one to the new one with a sync tool.

### The kinds of identity

| Identity | Stands for |
|---|---|
| User | a person, an employee or a guest from another organization |
| Group | several users, so that you give access once |
| Service principal | an app or script in your tenant |
| Managed identity | a service principal whose password Azure handles |

Give access to groups and not to single people. When somebody changes teams, you change one membership and not thirty access rules.

**Guests** come from another tenant. They sign in at home, and your tenant only stores a reference. When they leave their company, their sign-in stops working by itself, but remove their access anyway.

### App registration and service principal

These two confuse nearly everybody. An **app registration** describes an app: its name, the addresses it may return to, the permissions it asks for. It exists once, in its home tenant. A **service principal** is the local account of this app in a tenant, and it is what receives access rights. An app that 50 companies use has one registration and 50 service principals.

An app can act in two ways:

- **Delegated permissions**: the app acts for a signed-in user and can never do more than this user.
- **Application permissions**: the app acts as itself, without a user, for example in a night job. This is far more powerful, and an administrator must agree to it.

An app proves its identity with a client secret, a certificate or, better, with no stored secret at all. The lesson on managed identities shows how.

### What a sign-in produces

After a sign-in, Entra ID gives the app a **token**. It is a signed text with facts about the user, and it expires after about an hour. The parts between the dots are only encoded, not encrypted, so everybody can read them:

```python
import base64
import json


def part(data):
    raw = json.dumps(data, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


claims = {"aud": "api://orders", "oid": "user-17", "roles": ["Orders.Read"]}
token = f"{part({'alg': 'RS256'})}.{part(claims)}.signature"

payload = token.split(".")[1]
payload += "=" * (-len(payload) % 4)
print(json.loads(base64.urlsafe_b64decode(payload)))
```

Output:
```text
{'aud': 'api://orders', 'oid': 'user-17', 'roles': ['Orders.Read']}
```

The function `part` packs the data as base64 text, and the last lines unpack it. Your API must check more than this. It checks the **signature** with the public keys of Entra ID, the **issuer** (which tenant), the **audience** `aud` (is the token meant for me?) and the **expiry**. Use a library for it. The claim `oid` is the fixed ID of the user in the tenant, so use it as a key, and not the email address, which can change.

### Safer sign-ins

A password alone is weak, since people reuse passwords and type them into false pages.

- **Multi-factor authentication** (MFA) asks for a second proof. An app with a number to type is good. A passkey or a hardware key is better, because it does not work on a false page.
- **Security defaults** turn on basic protection for a small tenant with one switch.
- **Conditional Access** is for larger ones and needs a paid license. A rule has the form "if these people open this app under these conditions, then demand this". For example: administrators must always use a passkey, and sign-ins with old protocols are blocked.

> Always keep two emergency accounts that Conditional Access rules exclude. Store their keys in a safe and set an alarm on each use. A wrong rule can otherwise lock out every administrator, you included.

### Rights only when needed

**Privileged Identity Management** (PIM) makes powerful roles temporary. A person is *eligible* for a role and activates it for some hours, with a reason, MFA and perhaps an approval. A stolen account then has no lasting power.

### Customers of your app

The accounts of your employees and those of your customers should not be in one tenant. For customers, **Microsoft Entra External ID** offers sign-up pages and sign-in with social accounts in a separate tenant.

### Exercise

Your company builds an internal web app that shows a user's own calendar, and a nightly job that checks the calendars of all meeting rooms. Which kind of permission does each one need, and what is the risk of the second?

### Solution

The web app uses delegated permissions. It acts for the signed-in user and sees only what this user may see. The nightly job has no user, so it needs an application permission, which an administrator approves. Its risk is size: by default such a permission covers every mailbox of the tenant. Limit it to the room mailboxes with the access rules of the mail service, and let the job sign in with a managed identity instead of a secret.

### Key points

- Entra ID is an identity service for web protocols and not a cloud copy of Windows Active Directory.
- An app registration describes an app once, and a service principal is its account in each tenant.
- Delegated permissions act for a user, and application permissions act without one.
- An API checks the signature, issuer, audience and expiry of each token.

### Questions

Question: What is the difference between an app registration and a service principal?
Answer: The app registration is the definition of the app in its home tenant, with its redirect addresses, credentials and requested permissions. The service principal is the instance of that app in a tenant, and roles are assigned to it. A multi-tenant app has one registration and one service principal per tenant.

Question: When do you use delegated permissions and when application permissions?
Answer: Delegated permissions are for apps with a signed-in user, and the app can never do more than that user. Application permissions are for background jobs without a user. They apply to all matching data by default, need admin consent, and so should be rare and limited.

Question: Your API accepts any token that Entra ID signed. What is wrong?
Answer: A valid signature only proves who issued the token. A token meant for another app, or from another tenant, would also pass. The API must check the audience, the issuer, the expiry and the scopes or roles in the token.

Question: Why should you exclude emergency accounts from Conditional Access?
Answer: A wrong rule or a failure of the MFA system could lock out all administrators. Two emergency accounts with strong keys kept offline allow the repair. They are used for nothing else, and each sign-in raises an alarm.

## Roles, scopes and how Azure decides
Now Azure knows who you are. **Azure role-based access control** (Azure RBAC) decides what you may do. Every permission is one **role assignment**, and it has three parts.

- **Who**: a user, a group, a service principal or a managed identity.
- **Which role**: a named list of allowed actions.
- **Where**: the scope, from a management group down to one resource.

```bash
GROUP_ID=$(az ad group show --group "orders-developers" \
  --query id --output tsv)
SUB_ID=$(az account show --query id --output tsv)
az role assignment create --role "Website Contributor" \
  --assignee-object-id "$GROUP_ID" --assignee-principal-type Group \
  --scope "/subscriptions/$SUB_ID/resourceGroups/rg-orders-test"
```

### The roles to know

| Role | May |
|---|---|
| Owner | manage everything and give access to others |
| Contributor | manage everything, but not give access |
| Reader | see everything, change nothing |
| User Access Administrator | only manage access |
| Role Based Access Control Administrator | give roles, and you can limit which ones |

Besides these there are hundreds of roles for single services, such as `Virtual Machine Contributor`. Start with the smallest one that does the job. Contributor on the whole subscription is a common answer to "it does not work", and it is the wrong one.

### Management actions and data actions

A role definition has two lists. `actions` are for the control plane, and `dataActions` are for the data plane. Owner has the action `*`, which means all management, but **no data actions**.

```json
{
  "Name": "Invoice reader",
  "Description": "Read invoice files, and nothing else",
  "Actions": [
    "Microsoft.Storage/storageAccounts/blobServices/containers/read"
  ],
  "NotActions": [],
  "DataActions": [
    "Microsoft.Storage/storageAccounts/blobServices/containers/blobs/read"
  ],
  "NotDataActions": [],
  "AssignableScopes": ["/subscriptions/00000000-0000-0000-0000-000000000000"]
}
```

So an Owner who opens a container with their Entra sign-in gets "not authorized". They need `Storage Blob Data Reader` as well. The same is true for secrets in a key vault and messages in a queue. (An Owner can often reach the files another way, by reading the account key, which is one reason to turn those keys off.)

`NotActions` removes actions from the role's own list. It is not a prohibition. If another role gives the action, the person has it.

### How the decision is made

Access adds up over all roles and all scopes above the resource. This small model shows the rule:

```python
assignments = [
    ("dev", "Reader", "/sub"),
    ("dev", "Contributor", "/sub/rg-test"),
]
rights = {"Reader": {"read"}, "Contributor": {"read", "write", "delete"}}


def allowed(who, action, resource):
    return any(
        person == who
        and action in rights[role]
        and (resource + "/").startswith(scope + "/")
        for person, role, scope in assignments
    )


print(allowed("dev", "write", "/sub/rg-test/web"))
print(allowed("dev", "write", "/sub/rg-prod/web"))
print(allowed("dev", "read", "/sub/rg-prod/web"))
```

Output:
```text
True
False
True
```

The check looks for **any** assignment at the resource or above it. A lower scope cannot take away what a higher scope gave. If somebody is Contributor on the subscription, a Reader role on one group changes nothing. There are **deny assignments**, but only Azure itself creates them, for example through deployment stacks or managed apps.

So give wide scopes only small rights, and give large rights only on small scopes.

### Entra roles are something else

**Entra roles**, such as Global Administrator or User Administrator, manage the directory: users, groups, apps, licenses. **Azure roles** manage resources. A Global Administrator has no access to subscriptions at first, but can switch on access to all of them. Treat this role with the greatest care, and keep the number of people with it below five.

### Conditions

For some data roles you can add a **condition**. For example, a person may read only blobs whose tag `project` is `falcon`. It is useful when one storage account serves many projects. Use it rarely, because it is harder to see than a separate account.

### When access does not work

1. Is it the right account, tenant and subscription? Check `az account show`.
2. Read the error text. It names the action and the scope, for example `does not have authorization to perform action 'Microsoft.Web/sites/write' over scope ...`.
3. List the roles, including those from above:

```bash
az role assignment list --assignee "dana@example.com" --all \
  --include-inherited --include-groups --output table
```

4. Is it a data action? Then a management role does not help.
5. Did you just change it? A new assignment can take up to ten minutes. The membership of a group counts only from the next sign-in or the next token.
6. Is it a firewall, a lock or a policy? These errors look alike, but have other names in the text.

### Exercise

A support team must restart web apps in production and read their settings, but not change code or give access. A colleague suggests Contributor on the production subscription. Improve this.

### Solution

Contributor could delete databases and networks. Create a custom role with the actions `Microsoft.Web/sites/read`, `Microsoft.Web/sites/config/list/action` if the values are needed, and `Microsoft.Web/sites/restart/action`. Assign it to the group `support`, not to people, on the resource group of the web apps. Settings may contain passwords, so first check whether the team needs the values at all. If the role must be used only sometimes, make it eligible in PIM.

### Key points

- A role assignment is who, which role and at what scope.
- Rights add up and flow down, and a lower scope cannot remove them.
- Owner has all management actions and no data actions.
- Entra roles manage the directory, and Azure roles manage resources.

### Questions

Question: What are the three parts of a role assignment?
Answer: The principal, which is a user, group, service principal or managed identity. The role definition, which is a list of allowed actions. And the scope, which is a management group, subscription, resource group or resource. The assignment is valid at the scope and everything below it.

Question: You are Owner of a storage account, and the portal says you may not read the blobs. Why?
Answer: Owner covers the control plane but has no data actions. With Entra sign-in, reading blobs needs a data role such as Storage Blob Data Reader. The portal can fall back to the account key, but that fails when shared key access is disabled, which is the safer setting.

Question: Somebody is Contributor on the subscription. How do you stop them from changing one resource group?
Answer: Not with a Reader role on that group, because rights only add up. Remove the wide assignment and give Contributor on the groups they need. A read-only lock can prevent changes for everybody, and a policy can block certain settings, but the clean fix is a smaller scope.

Question: A developer was added to a group with access an hour ago and is still refused. What do you check?
Answer: Whether they signed in again, since group membership is part of the token and an old token stays valid for about an hour. Then whether the group has the role at the right scope, whether a data role is needed, and whether the error really is about authorization and not a firewall.

## Managed identities, federation and Key Vault
Your web app must read files and connect to a database. The old way is a password in a settings file. It gets copied into chats, into the code repository, into backups, and nobody dares to change it. The best secret is one that does not exist.

### Managed identities

A **managed identity** is an account for a resource. Azure creates it, keeps its credentials and changes them. Your code never sees them.

| Kind | Life | Use it when |
|---|---|---|
| System-assigned | created and deleted with one resource | one app needs its own rights |
| User-assigned | a separate resource, usable by many | several copies share rights, or the rights must exist before the app |

```bash
az webapp identity assign --name app-orders-prod \
  --resource-group rg-orders-prod
PRINCIPAL_ID=$(az webapp identity show --name app-orders-prod \
  --resource-group rg-orders-prod --query principalId --output tsv)
az role assignment create --role "Storage Blob Data Reader" \
  --assignee-object-id "$PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --scope "$STORAGE_ID"
```

The first command switches the identity on. The second reads its ID, and the third gives it one data role on one storage account.

### How the code gets a token

Inside the machine, Azure offers a local address that only this machine can reach. The code asks it for a token, and Azure answers with one that is valid for the wanted service. Libraries hide this step:

```python
from azure.identity import DefaultAzureCredential
from azure.storage.blob import BlobServiceClient

service = BlobServiceClient(
    account_url="https://stordersprod001.blob.core.windows.net",
    credential=DefaultAzureCredential(),
)
container = service.get_container_client("invoices")
for blob in container.list_blobs(name_starts_with="2026/"):
    print(blob.name)
```

`DefaultAzureCredential` tries several sources in order: environment variables, workload identity, managed identity, and on your laptop the account of the Azure CLI. So the same code runs at home and in Azure without a change. In production, name the source directly with `ManagedIdentityCredential`. It starts faster, and it cannot pick a wrong identity by accident. For a user-assigned identity you must pass its **client ID**, or the library does not know which one to take.

> Azure caches tokens of managed identities. If you change group memberships or roles for such an identity, it can take many hours until a group change is visible. Assign roles directly to the identity and not through a group when this matters.

### Software outside Azure

A build pipeline on another platform has no managed identity. Many teams store a client secret there. Better is **workload identity federation**: you tell Entra ID to trust the tokens of the other platform.

```json
{
  "name": "main-branch",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:example-org/orders:environment:production",
  "audiences": ["api://AzureADTokenExchange"]
}
```

The pipeline shows its own short-lived token. Entra ID compares **issuer**, **subject** and **audience** exactly, and returns an Azure token. No secret is stored anywhere. The subject is the lock: this one accepts only jobs of the environment `production` in one repository. A job of another branch is refused with `AADSTS700213` or a similar error that shows the subject it received.

Clusters use the same mechanism, where each app in Kubernetes gets its own identity.

### Key Vault for what remains

Some secrets cannot be avoided, such as the key of a payment partner. **Azure Key Vault** stores three things: **secrets** (any text), **keys** (which sign and encrypt inside the vault and never leave it) and **certificates**.

- Use the RBAC permission model. The older **access policies** are hard to review, and every Contributor could give themselves access.
- `Key Vault Secrets User` lets an app read values. `Key Vault Secrets Officer` is for people who manage them.
- **Soft delete** is always on and keeps deleted items, 90 days unless you choose fewer. **Purge protection** prevents anybody from removing them earlier. Turn it on in production.
- Close the public network access and use a private endpoint.

An App Service setting can point to a secret, so that the app reads an ordinary environment variable:

```text
@Microsoft.KeyVault(VaultName=kv-orders-prod;SecretName=partner-key)
```

Without a fixed version, the app picks up a changed value within a day, and sooner when any change of its settings restarts it. Do not read the vault on each request. It has a request limit and answers `429` above it. Read at start, keep the value in memory for some minutes, and read again when the partner refuses the old one.

### Changing a secret without downtime

A partner that allows two valid keys makes it easy: create key 2, store it as a new version, wait until all copies use it, then delete key 1. For Azure's own services, skip this work. Databases, storage and queues accept identities.

### Exercise

A container app reads a queue and writes to a database and to the API of a partner. Today it has three secrets in its environment variables: the queue key, the database password and the partner key. Describe the better state.

### Solution

The app gets a managed identity. It receives the role `Azure Service Bus Data Receiver` on that one queue, and a user in the database that is created for the identity with only the needed table rights. The queue key and the database password are deleted, and local authentication is switched off on both services. The partner key goes into Key Vault. The identity gets `Key Vault Secrets User` there, and the app refers to the secret. So three secrets become one, and this one has a record of every access.

### Key points

- A managed identity gives an Azure resource an account without a stored password.
- System-assigned identities die with their resource, and user-assigned ones can be shared.
- Federation lets pipelines outside Azure sign in with their own short-lived tokens.
- Key Vault holds the secrets that you cannot avoid, and apps cache them for a short time.

### Questions

Question: A web app must read files from a storage account. How do you give it access without storing a key?
Answer: Turn on a managed identity for the app and assign it Storage Blob Data Reader on that storage account or container. The code uses an Entra credential from the Azure Identity library. No secret is stored, and shared key access can be disabled.

Question: When do you choose a user-assigned identity?
Answer: When several resources need the same rights, or when the identity must exist before the resource, for example so that a container app can pull its image at the first start. It also survives when the app is recreated, so role assignments stay valid.

Question: How can a build pipeline deploy to Azure without a client secret?
Answer: With workload identity federation. An app registration or a user-assigned identity trusts the issuer and the exact subject of the pipeline's token, such as one repository and environment. The pipeline exchanges its token for an Azure token that is valid for a short time.

Question: Your app reads a secret from Key Vault for every request, and under load it gets errors with status 429. What do you change?
Answer: Key Vault limits the number of requests, and it is no cache. Read the secret at start, keep it in memory for a few minutes, and refresh it on expiry or when the target refuses it. Also retry with growing pauses.
