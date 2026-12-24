---
title: Identity and access
level: basic
---

## IAM: principals, roles and policies
Someone wants to read a file in your bucket. **Identity and Access Management** (IAM) decides. Every decision has three parts: **who** wants to do **what** on **which resource**.

### Who: principals

| Principal | Written as |
|---|---|
| A person | `user:dana@example.com` |
| A group | `group:shop-developers@example.com` |
| A program | `serviceAccount:web@shop-prod-4821.iam.gserviceaccount.com` |
| Everybody in a company | `domain:example.com` |
| Any signed-in Google account | `allAuthenticatedUsers` |
| Everybody | `allUsers` |

The fifth line fools people. `allAuthenticatedUsers` is **not** "all of our employees". It is anyone in the world with a Google account, so practically everybody.

Give roles to groups. When a person moves, you change one membership.

### What: roles

A **permission** is one action, such as `storage.objects.get`. You cannot give single permissions. You give a **role**, which is a bundle of them.

- **Basic roles**: Owner, Editor, Viewer. They cover nearly all services. Editor can change almost everything in the project. Do not use them in production.
- **Predefined roles**: made by Google for one service, such as `roles/storage.objectViewer`. This is the normal choice.
- **Custom roles**: your own bundle. They fit exactly, but you must maintain them when services get new permissions.

### Where: the allow policy

An **allow policy** is attached to a resource, a project, a folder or the organization. It is a list of **bindings**, and each binds principals to one role:

```json
{
  "bindings": [
    {
      "role": "roles/storage.objectViewer",
      "members": [
        "group:shop-support@example.com",
        "serviceAccount:web@shop-prod-4821.iam.gserviceaccount.com"
      ]
    }
  ],
  "etag": "BwYx3kQ=",
  "version": 3
}
```

```bash
gcloud projects add-iam-policy-binding shop-prod-4821 \
  --member="group:shop-support@example.com" \
  --role="roles/run.viewer"
gcloud storage buckets add-iam-policy-binding gs://shop-invoices-4821 \
  --member="serviceAccount:web@shop-prod-4821.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"
```

The second command is better than a role on the project, because it opens one bucket and not all of them.

> `set-iam-policy` **replaces** the whole policy with your file. If somebody was missing in the file, they are locked out. Use `add-iam-policy-binding`. The `etag` protects you a little: a change with an old value is refused.

### How the decision is made

IAM takes the policies of the resource and of everything above it and adds them up. If any of them gives the permission, access is allowed, unless a **deny policy** forbids it. A small model:

```python
parents = {"bucket": "project", "project": "folder", "folder": None}
allow = {
    "folder": {("group:audit", "read")},
    "project": {("group:devs", "read"), ("group:devs", "write")},
}
deny = {"folder": {("group:devs", "write")}}


def chain(resource):
    while resource:
        yield resource
        resource = parents[resource]


def decide(who, action, resource):
    levels = list(chain(resource))
    if any((who, action) in deny.get(level, set()) for level in levels):
        return "denied by a deny policy"
    if any((who, action) in allow.get(level, set()) for level in levels):
        return "allowed"
    return "denied, no binding"


print(decide("group:audit", "read", "bucket"))
print(decide("group:devs", "write", "bucket"))
print(decide("group:audit", "write", "bucket"))
```

Output:
```text
allowed
denied by a deny policy
denied, no binding
```

`chain` walks from the resource to the top. Deny is checked first and wins. Then one matching allow is enough. A lower level cannot take away what a higher level gave, except with a deny policy.

**Deny policies** are for guardrails, such as "nobody except the security group may delete projects". They cover many permissions, but not all, so check the list. Use them rarely, because they surprise people.

### Conditions

A binding can have a condition: valid until a date, only for certain resource names, or only for resources with a certain tag.

```bash
gcloud projects add-iam-policy-binding shop-prod-4821 \
  --member="user:dana@example.com" --role="roles/cloudsql.viewer" \
  --condition='title=until-april,expression=
request.time < timestamp("2026-04-01T00:00:00Z")'
```

For rights that people need only sometimes, **Privileged Access Manager** lets them ask for a role for some hours, with a reason and an approval.

### When access does not work

1. Read the error. It names the permission and the resource: `Permission 'run.services.update' denied on resource ...`.
2. Is it the right account and project? `gcloud config list`.
3. Ask the **Policy Troubleshooter** in the console. It explains the decision for a person, a permission and a resource.
4. Did you change it just now? It usually takes about two minutes, sometimes more than seven. Group changes can take longer.
5. Could something other than IAM say no? An organization policy, VPC Service Controls, a disabled API or a missing right on the **service account** that the action uses.

**IAM recommender** compares the granted rights with those that were used in the last 90 days, and suggests smaller roles. **Policy Analyzer** answers the opposite question: who has access to this resource?

### Exercise

`group:shop-developers` has Editor on the folder `shop`. The boss wants them to have only read rights in `shop-prod`. A colleague adds Viewer for the group on this project. Does it work? What do you do?

### Solution

No. Viewer is added to what the folder gives, so they keep Editor. Remove Editor from the folder. Give a suitable set of roles in `shop-test`, and in `shop-prod` only viewer roles for the services in use, plus log access. A deny policy on `shop-prod` would also stop writing, but then two rules contradict each other, and the next person will not understand it.

### Key points

- A binding connects principals and one role on a resource.
- Rights from all levels above add up, and only a deny policy takes away.
- `allAuthenticatedUsers` means anyone with a Google account.
- Prefer predefined roles for groups on the smallest resource.

### Questions

Question: What kinds of IAM roles exist, and which do you use?
Answer: Basic roles such as Owner, Editor and Viewer cover nearly all services and are too wide for production. Predefined roles cover one service and are my normal choice. Custom roles fit exactly, but I have to maintain them, so I use them when no predefined role is small enough.

Question: A user has Editor on a folder. Can you make them a viewer in one project below?
Answer: Not by adding a Viewer role, since permissions add up over all levels. I must remove the role at the folder and grant what is needed in each project. A deny policy could block certain permissions, but a clean set of allow bindings is easier to understand.

Question: A bucket gives read access to allAuthenticatedUsers. The owner says it is internal. What do you answer?
Answer: It is public in practice. The group contains every person and service with a Google account, not only our company. I would replace it with a company group or the domain, and set public access prevention through an organization policy.

Question: What does the etag in an IAM policy do?
Answer: It marks the version of the policy that I read. When I write a changed policy, IAM compares the value and refuses if somebody else changed it in between. So two administrators do not overwrite each other. The gcloud commands that add a binding do this for me.

## Service accounts, impersonation and federation
Programs need an identity too. In Google Cloud it is a **service account**, with an address such as `web@shop-prod-4821.iam.gserviceaccount.com`. It has no password and no person. The most important sentence of this lesson: attach the account to the resource, and never download a key.

### Attached accounts

```bash
gcloud iam service-accounts create web --display-name="Shop web"
gcloud storage buckets add-iam-policy-binding gs://shop-invoices-4821 \
  --member="serviceAccount:web@shop-prod-4821.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"
gcloud run deploy web --image="$IMAGE" --region=europe-west1 \
  --service-account=web@shop-prod-4821.iam.gserviceaccount.com
```

Now the program on Cloud Run **is** `web`. It needs no code for that:

```python
from google.cloud import storage

client = storage.Client()
for blob in client.list_blobs("shop-invoices-4821", prefix="2026/"):
    print(blob.name)
```

The library asks the **metadata server**, a local address that only the machine or container itself can reach. It returns a token that is valid for about an hour, and the library fetches a new one in time.

Create **one account per app**. With a common one, every app has the rights of all, and the logs do not show which app acted.

### The default account

Compute Engine offers a **default service account** that machines use if you name none. In many older projects it has the role Editor, so each small machine can change nearly everything. Newer organizations no longer give this role automatically. Check it, and name an account of your own for each machine and service.

Do not confuse it with **service agents**. These belong to Google's services and act for them in your project, for example `service-<number>@gcp-sa-pubsub.iam.gserviceaccount.com`. You sometimes have to give them a role, such as the right to use your encryption key.

### Who may use an account

A service account is an identity **and** a resource. So there are two questions: what may the account do, and who may act as it?

| Role on the account | Lets you |
|---|---|
| `roles/iam.serviceAccountUser` | attach it to a resource, called "act as" |
| `roles/iam.serviceAccountTokenCreator` | create tokens for it, so impersonate it |

A person who may attach an account with wide rights to a machine can start one, open a shell on it, and use these rights. So `serviceAccountUser` is as powerful as the account itself. Give it on **single accounts** and never on the project. The error `Permission 'iam.serviceaccounts.actAs' denied` during a deployment means that exactly this right is missing.

### Impersonation

People should not have wide rights all day. With **impersonation**, they become a service account for one command:

```bash
gcloud run services list --region=europe-west1 \
  --impersonate-service-account=\
deployer@shop-prod-4821.iam.gserviceaccount.com
```

`gcloud` gets a short-lived token for `deployer`, and the audit log shows both the account and the person behind it. You take away the right with one binding.

### Why keys are bad

A **service account key** is a file that works from anywhere, for everybody who has it, until somebody deletes it. Such files end in code repositories, in mails and on lost laptops. Many break-ins into clouds begin this way. The organization policy `iam.disableServiceAccountKeyCreation` forbids new ones, and newer organizations have it on from the start.

### Software outside Google Cloud

Your build system runs elsewhere. **Workload Identity Federation** lets Google trust the tokens of another system, so that no key is needed. You create a **pool**, and in it a **provider** that knows the issuer:

```bash
gcloud iam workload-identity-pools create builds --location=global
gcloud iam workload-identity-pools providers create-oidc git \
  --location=global --workload-identity-pool=builds \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,\
attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository_owner == 'example-org'"
```

- `attribute-mapping` takes over fields of the foreign token.
- `attribute-condition` is the **lock on the door**. This issuer serves every user of that platform in the world. Without a condition, a stranger's build could knock at your pool.

Then you give a right to a part of the pool. This one is for a single repository:

```bash
gcloud iam service-accounts add-iam-policy-binding \
  deployer@shop-prod-4821.iam.gserviceaccount.com \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/123456789012/\
locations/global/workloadIdentityPools/builds/\
attribute.repository/example-org/shop"
```

Many services also accept the outside identity directly in a binding, without a service account in between.

In Kubernetes on GKE, the same idea gives each app its own identity, so that the apps on one machine do not share the rights of the machine.

For the sign-in of **people** from another identity system, there is **Workforce Identity Federation**.

### Calling your own services

If one private Cloud Run service calls another, the caller sends an **ID token**. It says who is calling and which service it is for. The caller's account needs `roles/run.invoker` on the target.

```python
import os

import google.auth.transport.requests
import google.oauth2.id_token
import requests

URL = os.environ["STOCK_URL"]  # the address of the service "stock"
auth = google.auth.transport.requests.Request()
token = google.oauth2.id_token.fetch_id_token(auth, URL)
answer = requests.get(
    f"{URL}/items/tea", headers={"Authorization": f"Bearer {token}"}, timeout=5
)
print(answer.status_code)
```

The value `URL` in the token is the **audience**. A token for one service does not work at another. An **access token** is something else: it is for Google's own APIs.

### Exercise

A company has a key file of a service account with Editor. It is used by a nightly script on an office server, by the build system and by three developers. Replace it.

### Solution

- The build system gets Workload Identity Federation and an account `deployer` with only deployment roles, limited to one repository.
- The developers use their own accounts, and may impersonate a suitable account where they need more.
- The script moves to Cloud Run as a scheduled job with an account of its own. If it must stay in the office, use federation with the company's identity system.
- Look in the audit logs for the last use of the key. Disable it, wait two weeks, then delete it, and forbid new keys by policy.

### Key points

- Attach one service account per app, and let the libraries fetch tokens.
- The right to act as an account is as powerful as the account.
- Federation replaces keys outside Google Cloud, and it needs a condition.
- ID tokens are for your services, and access tokens are for Google APIs.

### Questions

Question: Why is an attached service account safer than a downloaded service account key?
Answer: Code with an attached account gets tokens that expire in about an hour, and there is no file that can be lost. A key file works from anywhere until someone deletes it, so one copied or committed key can give long access without being noticed.

Question: Why is the role Service Account User dangerous on a project?
Answer: It lets the holder attach any service account of the project to a resource and thereby use its rights. If one account is powerful, the holder is as well. So I give this role only on the single accounts that somebody has to deploy with.

Question: How does a build pipeline outside Google Cloud deploy without a key?
Answer: With Workload Identity Federation. A pool provider trusts the issuer of the pipeline's token, an attribute condition limits it to our organization, and a binding lets one repository impersonate a deployment account. The token that results is short-lived.

Question: Service A calls the private Cloud Run service B and gets 403. What do you check?
Answer: Whether A sends an ID token with B's URL as the audience, and not an access token. Then whether A's service account has the role run.invoker on B, and whether the ingress setting of B accepts calls from where A sends them.

## Guardrails: organization policies, perimeters, secrets and keys
IAM says who may do something. That is not enough. An administrator with all rights can still open a bucket to the world by mistake. A program with correct rights can copy data to a stranger. You need fences around the whole company that also hold for powerful people.

### Organization policies

An **organization policy** limits **what a resource may be**, whoever creates it. It is set on the organization, a folder or a project, and it flows down.

| Constraint | Effect |
|---|---|
| `gcp.resourceLocations` | resources only in allowed regions |
| `iam.disableServiceAccountKeyCreation` | no key files |
| `iam.allowedPolicyMemberDomains` | no rights for outsiders |
| `storage.publicAccessPrevention` | no public buckets |
| `compute.vmExternalIpAccess` | which machines may have a public address |
| `compute.requireOsLogin` | sign-in to machines only through IAM |

```yaml
name: organizations/123456789012/policies/gcp.resourceLocations
spec:
  rules:
    - values:
        allowedValues:
          - in:europe-locations
```

```bash
gcloud org-policies set-policy locations.yaml
```

A policy counts for new resources and for changes. What exists already stays as it is, so search for old offenders. You can first set a policy in **dry-run** mode, which only writes to the log what it would block. A project can have an exception, set by a small group of people. With **custom constraints** you write rules of your own, for example "every database must have backups on".

### VPC Service Controls

Suppose somebody steals a token of your app. From their home they call Cloud Storage and copy all customer files. IAM sees a valid identity and allows it.

**VPC Service Controls** draws a **perimeter** around projects and services. Requests from outside to the protected services are refused, even with a valid token, and so are copies from inside to a bucket outside. **Ingress** and **egress rules** describe the exceptions, for example "the build account from this project".

It is strong and also hard to introduce, because it breaks things that nobody thought of: the laptop of an analyst, a build, a partner. Always begin with dry-run, read the log for some weeks, and write the rules. The error text contains `Request is prohibited by organization's policy` and an ID, with which the analyzer in the console shows the reason. Use it for sensitive data and not for each small app.

### Identity-Aware Proxy

Internal web apps do not need a VPN. **Identity-Aware Proxy** (IAP) stands in front of an app and lets only signed-in people with the role `roles/iap.httpsResourceAccessor` pass. It can also look at the device or the place with **context-aware access**. The app receives a signed header with the user. The same proxy opens SSH to machines without a public address.

### Secret Manager

Passwords of partners and API keys belong in **Secret Manager**. A **secret** has **versions**, and a version never changes.

```bash
gcloud secrets create partner-key --replication-policy=automatic
gcloud secrets versions add partner-key --data-file=key.txt
gcloud secrets add-iam-policy-binding partner-key \
  --member="serviceAccount:web@shop-prod-4821.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
gcloud run services update web --region=europe-west1 \
  --update-secrets=PARTNER_KEY=partner-key:3
```

Give access per secret and not on the project. Name a fixed version in production. With `latest` as an environment variable, a running copy keeps the old value while new copies take the new one, and nobody knows who has what. A secret that is mounted as a **file** is read fresh with `latest`.

To change a secret: add the new version, deploy with it, check, **disable** the old one, and destroy it some days later. Secret Manager can remind you on a schedule, but the change itself is your code.

### Encryption keys

Google encrypts all stored data by default. If a rule demands control over the key, use a **customer-managed encryption key** (CMEK) from **Cloud KMS**. The service then asks KMS for each use, and disabling the key makes the data unreadable. You need the right for the **service agent**, not for your own account:

```bash
gcloud kms keys add-iam-policy-binding data-key \
  --keyring=shop --location=europe-west1 \
  --member="serviceAccount:service-123456789012@\
gs-project-accounts.iam.gserviceaccount.com" \
  --role="roles/cloudkms.cryptoKeyEncrypterDecrypter"
```

The key must be in the same place as the data. Rotation creates a new version for new data, and old data stays readable by the old version. So never destroy old versions without thinking. Key rings cannot be deleted at all, so choose the names well.

### Finding what is wrong

**Security Command Center** collects findings: public buckets, open firewall rules, old software, strange behavior such as a machine that mines crypto money. **Cloud Audit Logs** show who did what:

- **Admin Activity**: every change of settings. Always on, free, kept for 400 days.
- **Data Access**: who read or wrote data. **Off** by default, except for BigQuery. Turn it on for sensitive services, and think of the amount.
- **System Event** and **Policy Denied**.

Collect the audit logs of all projects with an organization **sink** in a separate project, where the administrators of the apps have no rights. A thief first tries to remove traces.

### Exercise

A company stores health data in BigQuery and Cloud Storage in Europe. List the guardrails that you would set, in the order of effect for effort.

### Solution

1. Organization policies: only European places, no public buckets, no key files, no rights for foreign domains. This is an hour of work and prevents the common mistakes.
2. Groups with small roles on data sets and buckets, and rights with an end date for special cases.
3. Data Access logs for these projects, sent to a separate log project with a locked time of storage.
4. A VPC Service Controls perimeter around the data projects, first as a dry run.
5. CMEK, if the law or a contract demands it.

### Key points

- Organization policies limit what may be created, even by an Owner.
- VPC Service Controls stops data from leaving with a valid but stolen token.
- Pin secret versions in production, and give access per secret.
- With CMEK, the service agent needs the right to use the key.

### Questions

Question: What is the difference between IAM and an organization policy?
Answer: IAM decides who may perform an action. An organization policy limits what the result may look like, for example the region or public access, and it holds for everybody, Owners too. For a safe company I need both, since a person with correct rights can still make a wrong setting.

Question: What does VPC Service Controls protect against that IAM does not?
Answer: Against taking data out with valid credentials. If a token is stolen, IAM would accept it from anywhere. A perimeter refuses calls to the protected services from outside, and copies from inside to projects outside. It is introduced in dry-run mode, because it often breaks unknown uses.

Question: How do you rotate a secret without an outage?
Answer: I add the new value as a new version, while the other side accepts both. Then I deploy the services with the new version number and check that nobody uses the old one. I disable the old version, which can be undone, and destroy it after some days.

Question: Someone downloaded data from a bucket last week. Can you find out who?
Answer: Only if Data Access audit logs were enabled for Cloud Storage, since they are off by default. Admin Activity logs show only changes of settings. For sensitive data I would turn them on in advance and send them to a project where the app administrators cannot delete them.
