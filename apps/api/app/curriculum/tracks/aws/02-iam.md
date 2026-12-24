---
title: Identity and access with IAM
level: basic
---

## Users, groups, roles and policy documents
Each call to AWS must answer two questions. Who is asking? This is **authentication**. May they do this? This is **authorization**. The service that answers both is **IAM**, Identity and Access Management. It is global: a role that you create works in every Region. Most security incidents on AWS are IAM mistakes, and most interviews include it, so this chapter is worth your time.

### The four building blocks

- A **user** stands for one person or program and has long-lived credentials: a password, access keys or both.
- A **group** is a set of users. Policies on the group apply to all its members. A group cannot sign in, and groups cannot contain other groups.
- A **role** is an identity without credentials of its own. Somebody or something **assumes** it for some time and gets temporary credentials.
- A **policy** is a JSON document that says what is allowed or denied.

The word **principal** means whoever makes the request: a user, a role session, an AWS service or another account.

### Reading a policy

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadReports",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:ListBucket"],
      "Resource": [
        "arn:aws:s3:::example-reports",
        "arn:aws:s3:::example-reports/*"
      ],
      "Condition": {
        "StringEquals": { "aws:RequestedRegion": "eu-west-1" }
      }
    }
  ]
}
```

- `Version` is the version of the policy language, not a date for you to change. Always write `2012-10-17`. With the older version, policy variables do not work.
- `Sid` is an optional name for the statement.
- `Effect` is `Allow` or `Deny`.
- `Action` lists API actions as `service:Action`. A `*` matches many, as in `s3:Get*`.
- `Resource` lists ARNs. `NotAction` and `NotResource` exist too and mean "all but these".
- `Condition` limits when the statement counts.

Look at the two resources. `s3:ListBucket` works on the bucket, and `s3:GetObject` works on the objects in it. If you list only the ARN with `/*`, reading files works but listing fails. This is one of the most frequent IAM mistakes.

### Where policies are attached

| Kind | Attached to | Has a Principal | Typical use |
|---|---|---|---|
| Identity policy | user, group or role | no | what this identity may do |
| Resource policy | bucket, queue, key, function | yes | who may use this resource |
| Trust policy | a role | yes | who may assume the role |

**AWS managed policies** such as `ReadOnlyAccess` are written by AWS and handy for a start. They are often wider than you need. **Customer managed policies** are your own and can be used on several identities, with a history of versions. **Inline policies** live inside one identity and disappear with it.

### Conditions and variables

Conditions make policies precise. Some that you will meet often:

| Condition key | Use |
|---|---|
| `aws:SourceIp` | only from these public addresses |
| `aws:SecureTransport` | only over HTTPS |
| `aws:MultiFactorAuthPresent` | only after sign-in with MFA |
| `aws:PrincipalOrgID` | only identities of your organization |
| `aws:ResourceTag/team` | only resources with this tag |

Several condition keys in one block must all be true. Several values for one key mean "any of these".

A **variable** is replaced at the time of the request. With this one statement, each user gets a private folder:

```json
{
  "Effect": "Allow",
  "Action": ["s3:GetObject", "s3:PutObject"],
  "Resource": "arn:aws:s3:::example-home/${aws:username}/*"
}
```

You can compare tags in the same way: allow an action when `aws:ResourceTag/team` equals `${aws:PrincipalTag/team}`. This is **attribute-based access control** (ABAC). One policy then serves many teams, but the right to change tags becomes as important as the right to change policies.

### Least privilege in practice

**Least privilege** means that an identity has only the rights that its work needs. Nobody writes this perfectly on the first day. A practical way is:

1. Start in a development account with a moderately wide policy.
2. Use the app for some weeks, then let IAM Access Analyzer propose a policy from the CloudTrail record of what was really called.
3. Check "last accessed" for each service, and remove what was never used.
4. Run the policy validation of Access Analyzer in your pipeline.

The most dangerous rights are those on IAM itself. Somebody with `iam:PutRolePolicy` or `iam:AttachRolePolicy` on their own role can give themselves everything.

### Exercise

Write a policy that lets a backup program write new objects below `nightly/` in the bucket `example-backup` and list only that folder. It must not be able to read or delete anything.

### Solution

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::example-backup/nightly/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::example-backup",
      "Condition": {
        "StringLike": { "s3:prefix": "nightly/*" }
      }
    }
  ]
}
```

Listing is an action on the bucket, so the folder is limited by the condition `s3:prefix`. `PutObject` can still overwrite an old backup. Turn on versioning in the bucket, so that the old content stays available.

### Key points

- Users have long-lived credentials. Roles give temporary ones.
- A policy statement has an effect, actions, resources and often conditions.
- Bucket actions need the bucket ARN, and object actions need the ARN with /*.
- Rights to change IAM policies are close to administrator rights.

### Questions

Question: What is the difference between an identity policy and a resource policy?
Answer: An identity policy is attached to a user, group or role and says what it may do. A resource policy is attached to a resource such as a bucket or queue, names a principal, and says who may use it. Resource policies can grant access to other accounts directly.

Question: A policy allows s3:GetObject and s3:ListBucket on arn:aws:s3:::example-reports/*. Downloading works, but listing is denied. Why?
Answer: ListBucket is an action on the bucket itself, so its resource must be arn:aws:s3:::example-reports without the slash and star. The given ARN matches only objects. Both ARNs belong in the policy.

Question: What is attribute-based access control, and what must you protect when you use it?
Answer: Access is decided by comparing tags or other attributes, for example the team tag of the caller with the team tag of the resource. One policy then covers many teams and new resources. The permission to set or change those tags must be restricted, because whoever controls the tags controls the access.

Question: How do you arrive at a least privilege policy for an existing application?
Answer: Look at what it really calls, using CloudTrail and the last accessed data, and let Access Analyzer generate a draft from that. Limit resources to specific ARNs, add conditions, test it in a non-production account, and remove unused rights regularly.

## Roles, trust policies and temporary credentials
A long-lived access key is a password that never changes. It gets copied into chat messages, scripts and images, and it works from anywhere in the world. Roles solve this. The credentials of a role expire after a few hours at most, and you never have to store them.

### What happens when a role is assumed

The **Security Token Service** (STS) hands out the credentials.

1. A caller asks STS for a role with `sts:AssumeRole`.
2. STS checks the **trust policy** of the role: may this principal assume it?
3. STS returns an access key ID, a secret key and a **session token**, all with an end time.
4. The caller signs its requests with all three. AWS now sees the role, not the original caller.

So each role has two sides. The trust policy says **who may become this role**. The permission policies say **what the role may do**.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "lambda.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

This trust policy lets the Lambda service assume the role for your function. For EC2 the service is `ec2.amazonaws.com`, and for ECS tasks it is `ecs-tasks.amazonaws.com`.

### Roles for AWS services

- EC2: the role sits in an **instance profile**, a small wrapper that is attached to the instance. The SDK reads fresh credentials from the metadata service.
- Lambda: the **execution role** is part of the function.
- ECS: the **task role** is used by your code, and the **execution role** by ECS itself, for pulling the image and writing logs.

To attach a role to a service, you need the right `iam:PassRole` for that role. This check exists for a good reason. Without it, a developer with few rights could start a server with the administrator role and use its power. Never allow `iam:PassRole` on `*`.

### Access from another account

An auditor in account 444455556666 must read data in your account 111122223333. Do not create a user for them. Create a role in your account that trusts theirs.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::444455556666:root" },
      "Action": "sts:AssumeRole",
      "Condition": {
        "StringEquals": { "sts:ExternalId": "contract-8841" }
      }
    }
  ]
}
```

`:root` in a principal does not mean the root user. It means "the account 444455556666", which then decides by its own policies which of its people may assume the role. Both sides must agree.

The **external ID** protects against the **confused deputy**. Say an outside monitoring service assumes roles in the accounts of all its customers. A bad customer could enter your role ARN in their settings, and the service would read your data for them. With an external ID that the service sets per customer, your role accepts only requests made on your behalf.

A related protection exists for AWS services. When a policy allows a service such as SNS to use your queue, add a condition on `aws:SourceArn` or `aws:SourceAccount`, so that only your own topic can trigger it.

```bash
aws sts assume-role \
  --role-arn arn:aws:iam::111122223333:role/audit-read \
  --role-session-name dana-review \
  --external-id contract-8841 \
  --duration-seconds 3600
```

The session name appears in CloudTrail, so use one that names the person or job. In daily work you do not call this by hand. You put `role_arn` and `source_profile` into a CLI profile, and the CLI does it.

### Federation: identities from outside

People come from the company directory by way of IAM Identity Center. Programs outside AWS can also avoid keys. A build system such as GitHub Actions proves its identity with a signed token (**OpenID Connect**, OIDC), and AWS exchanges it for the credentials of a role with `sts:AssumeRoleWithWebIdentity`.

```json
{
  "Effect": "Allow",
  "Principal": {
    "Federated": "arn:aws:iam::111122223333:oidc-provider/idp.example.com"
  },
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": {
      "idp.example.com:aud": "sts.amazonaws.com",
      "idp.example.com:sub": "repo:shop/orders:ref:refs/heads/main"
    }
  }
}
```

The condition on `sub` is the important line. It names the repository and the branch. Without it, any project on the same build system could take your role.

### Limits of a session

A session of a role lasts between 15 minutes and 12 hours, and the maximum is a setting of the role. If one role assumes another (**role chaining**), the limit is one hour. You cannot call back a token that was handed out, but you can attach a policy that denies all sessions that began before a certain time. The console offers this as "Revoke active sessions".

### Exercise

A function in account A must write to a DynamoDB table in account B. Describe the two roles and the policies that are needed.

### Solution

1. In account B, create the role `orders-writer`. Its permission policy allows `dynamodb:PutItem` on the ARN of the table. Its trust policy names the execution role of the function in account A as the principal.
2. In account A, the execution role gets a permission policy that allows `sts:AssumeRole` on the ARN of `orders-writer`.
3. The function calls `assume_role`, creates a DynamoDB client with the returned credentials, and renews them before they expire.

DynamoDB also supports resource policies on tables. With one, account B can name the role of account A directly, and the second role is not needed. The caller's own policy must still allow the action.

### Key points

- The trust policy says who may assume a role, and the permission policies say what it may do.
- STS gives temporary credentials with a session token and an end time.
- iam:PassRole controls which roles somebody can hand to a service.
- An external ID protects roles that outside services assume.
- Build systems use OIDC and a strict condition on the subject, not stored keys.

### Questions

Question: What is the difference between a trust policy and a permission policy of a role?
Answer: The trust policy is a resource policy on the role and says which principals may assume it. The permission policies say which actions the role may perform after that. Both must be right: a role with broad permissions is useless if nobody may assume it, and dangerous if everybody may.

Question: What is iam:PassRole, and what happens if it is too wide?
Answer: It is the right to hand a role to a service, such as attaching it to an instance or function. If it is allowed for all roles, a user with few rights can start a function with an administrator role and act through it. Limit it to named roles and, with a condition, to the intended service.

Question: What is the confused deputy problem?
Answer: A trusted service with access to many accounts is tricked by one customer into using its access on another customer's resources. An external ID in the trust policy, or conditions on aws:SourceArn for AWS services, makes sure that the service acts only on behalf of the right customer.

Question: How should a build pipeline outside AWS get access to deploy?
Answer: Through OIDC federation. The pipeline presents a short-lived signed token, and a role whose trust policy checks the issuer, the audience and the exact repository and branch returns temporary credentials. Then no access key is stored in the build system.

## How AWS decides whether a request is allowed
"Access denied" is the most common error on AWS. People then add rights until it works, and often leave far too many. If you know the order in which AWS looks at policies, you can find the one missing piece.

### The rules

1. Every request starts as **denied**.
2. AWS collects all policies that apply to the request.
3. If any statement says `Deny` and matches, the answer is no. Nothing can override an **explicit deny**.
4. Otherwise there must be a matching `Allow` in **every layer** that applies.
5. If no `Allow` is found, the answer is no. This is an **implicit deny**.

### The layers

| Layer | Set by | Grants rights? |
|---|---|---|
| Service control policy (SCP) | the organization | no, only sets a limit |
| Resource control policy (RCP) | the organization | no, only sets a limit for resources |
| Permissions boundary | an administrator, on a user or role | no, only sets a limit |
| Session policy | whoever starts the session | no, only narrows it |
| Identity policy | attached to the caller | yes |
| Resource policy | attached to the resource | yes |

The result is an intersection: what the identity policy allows **and** what each limit allows. A role with `AdministratorAccess` in an account whose SCP blocks a Region can do nothing in that Region.

A **permissions boundary** solves a practical problem. You want developers to create roles for their functions without giving themselves more rights. So you allow `iam:CreateRole` only if the new role carries a certain boundary. Whatever policy they attach, the role never exceeds the boundary.

### Same account or another account

Inside one account, an `Allow` in the identity policy **or** in the resource policy is usually enough. Across accounts, **both** are needed: the caller's account must allow the call, and the resource must allow the caller. Two exceptions matter in practice. A KMS key always needs the consent of its key policy, even in the same account. And a role's trust policy must always allow the caller who assumes it.

Here is the core of the decision as a small program. It leaves out many details, but the order is right.

```python
from fnmatch import fnmatchcase


def matches(statement, action, resource):
    return any(fnmatchcase(action, a) for a in statement["Action"]) and any(
        fnmatchcase(resource, r) for r in statement["Resource"]
    )


def decide(limits, grants, action, resource):
    layers = [*limits, grants]
    hits = [
        [s["Effect"] for s in layer if matches(s, action, resource)]
        for layer in layers
    ]
    if any("Deny" in effects for effects in hits):
        return "explicit deny"
    if all("Allow" in effects for effects in hits):
        return "allowed"
    return "implicit deny"


scp = [
    {"Effect": "Allow", "Action": ["*"], "Resource": ["*"]},
    {"Effect": "Deny", "Action": ["s3:DeleteBucket"], "Resource": ["*"]},
]
role = [
    {"Effect": "Allow", "Action": ["s3:*"], "Resource": ["arn:aws:s3:::example-*"]}
]

print(decide([scp], role, "s3:GetObject", "arn:aws:s3:::example-reports/a.csv"))
print(decide([scp], role, "s3:DeleteBucket", "arn:aws:s3:::example-reports"))
print(decide([scp], role, "s3:GetObject", "arn:aws:s3:::payroll/a.csv"))
```

Output:
```text
allowed
explicit deny
implicit deny
```

### Reading the error message

Recent error messages name the kind of policy, for example "no identity-based policy allows the s3:GetObject action" or "with an explicit deny in a service control policy". Read the whole text before you change anything. Some EC2 errors contain an encoded message, which `aws sts decode-authorization-message` turns into JSON.

### A path for debugging

1. `aws sts get-caller-identity`. Are you the role that you think you are?
2. Read the message: which action, which resource, explicit or implicit deny?
3. Compare the ARN in the policy with the real one, character by character. Look for a missing `/*` or a wrong Region.
4. Is the resource in another account? Then check both sides.
5. Is the data encrypted with a customer managed KMS key? Then the caller also needs rights on the key.
6. Does the call go through a VPC endpoint? Its endpoint policy counts too.
7. Ask the organization about SCPs, which you may not be able to see.

The IAM policy simulator answers "would this be allowed?" without making the call:

```bash
aws iam simulate-principal-policy \
  --policy-source-arn arn:aws:iam::111122223333:role/orders-api \
  --action-names s3:GetObject \
  --resource-arns "arn:aws:s3:::example-reports/may.csv"
```

It covers identity policies and boundaries well. It does not know everything about resource policies in other accounts or all conditions, so a "yes" is a strong hint and not a proof.

> IAM changes need a moment to spread. A role that was created a second ago may not be usable yet. Scripts should wait and try again, instead of failing.

### Exercise

A role has the policy `AdministratorAccess`. It still cannot read `s3://example-hr/salaries.csv` in its own account. Name three possible reasons and how you check each.

### Solution

1. The bucket policy contains an explicit deny, for example for everyone who is not a certain role. Read it with `aws s3api get-bucket-policy`.
2. The object is encrypted with a customer managed KMS key whose key policy does not allow this role and does not hand the decision to IAM. The error then mentions `kms:Decrypt`. Read the key policy.
3. An SCP or a permissions boundary limits the role. The error text names the type, and `aws iam get-role` shows the boundary.

Administrator rights are only an allow in the identity layer. They beat neither a deny nor a limit.

### Key points

- An explicit deny always wins, and no matching allow also means no.
- SCPs, boundaries and session policies only limit. They never grant.
- One allow is usually enough inside an account, and both sides are needed across accounts.
- KMS keys need their own permission, even for administrators.

### Questions

Question: Describe how AWS evaluates a request.
Answer: It starts with a deny and gathers all policies that apply. A matching explicit deny in any of them ends it. Otherwise the request must be allowed by every limiting layer, such as SCPs and boundaries, and by an identity policy or a resource policy. For another account both of the last two must allow it.

Question: What is the difference between an explicit and an implicit deny?
Answer: An explicit deny is a statement with the effect Deny that matches the request, and no allow can override it. An implicit deny means that no statement allowed the request. You fix the second by adding an allow, and the first only by changing the deny.

Question: What is a permissions boundary good for?
Answer: It sets the maximum rights of a user or role. An administrator can let developers create roles only with a given boundary attached, so developers work without waiting and still cannot create an identity that is more powerful than intended. The boundary itself grants nothing.

Question: A role in account A may read a bucket in account B according to its own policy, but the request is denied. What do you check?
Answer: Cross-account access needs both sides, so the bucket policy in account B must allow the role. If the objects use a customer managed KMS key, the key policy must allow the role to decrypt too, and the AWS managed key for S3 cannot be shared with other accounts. Then look for explicit denies and SCPs.
