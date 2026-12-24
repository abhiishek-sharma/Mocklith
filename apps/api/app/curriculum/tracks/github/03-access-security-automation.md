---
title: Access, security and automation
level: advanced
---

## Organizations, roles and tokens
With three people, everybody has every right. With fifty people and 200 repositories, this is dangerous, and nobody knows any more who can delete what. GitHub has a system of roles for people and of tokens for programs. The principle for both: as little as is needed for the work.

### Personal account and organization

A repository belongs to a personal account or to an **organization**. A personal account is a poor owner for company code, because if the person leaves, the code hangs on their account. An organization belongs to several **owners**. Have at least two of them, and not more than a handful, because owners can do everything.

Members of an organization belong to **teams**. Teams can contain other teams, and the inner ones inherit the rights. Give rights to teams and not to individuals. A new colleague joins the team and has everything they need. When they leave the team, the rights are gone.

### The roles for a repository

| Role | Can do |
|---|---|
| Read | read, clone, open issues, comment |
| Triage | also sort issues and pull requests, but not change code |
| Write | also push branches and merge pull requests |
| Maintain | also manage many settings, but nothing destructive |
| Admin | everything, including rights, rules and deletion |

Large organizations can define more roles on certain plans. If somebody gets rights in several ways, the **highest** counts. That is why the **base permission** of the organization matters: it applies to all members in all repositories. If it is "Write", a restriction by teams has no effect. Set it to "Read" or "None".

An **outside collaborator** is a person who is not a member and has access to single repositories, for example a contractor. Look through this list regularly, because it is often forgotten.

### Tokens for programs

A script cannot use your browser login. It needs a token:

| Kind | Belongs to | Lives | Use |
|---|---|---|---|
| Fine-grained personal token | a person, for chosen repositories and rights | until a date that you set | own scripts |
| Classic personal token | a person, for everything they can reach | possibly forever | only where nothing else works |
| GitHub App | an installation in chosen repositories | one hour for each token | integrations, automation |
| Deploy key | a single repository | until it is deleted | a server that only reads one repository |
| `GITHUB_TOKEN` | a job in GitHub Actions | as long as the job | workflows |

A classic token with the scope `repo` can read and write **every** repository of the person, private ones too. If it leaks, everything is open. So choose the smallest kind: for a workflow the built-in token, for a server a deploy key, for a shared bot a GitHub App.

An app has another advantage. It is not a person. If the author of the script leaves the company, a personal token stops working on a Sunday night, but the app goes on.

> Treat a token like a password. Never write it into code, an issue or a chat. If it happens, revoke it at once in the settings. Deleting the message is not enough.

### Single sign-on and leaving

Companies on certain plans connect GitHub with their central login. Then a blocked company account also ends the access to the organization. Tokens and SSH keys must be approved for the organization separately. An owner can require two-factor authentication for all members.

When someone leaves, check: membership, access as outside collaborator, deploy keys that they made, tokens in automation, and webhooks. The **audit log** of the organization shows who did what, for example who changed a rule or added a member.

### Exercise

A company has a base permission of "Write". A contractor is a member. Five scripts use the classic token of one developer. Name the risks, and give a new order.

### Solution

Each member, and so also the contractor, can change code in every repository. The five scripts have all rights of the developer and fail if the developer leaves, or if the token is revoked because one script leaked it. New order: base permission "Read" or "None", with teams that get "Write" for their repositories. The contractor becomes an outside collaborator with "Write" in the one repository that they need, with an end date in the calendar. For the scripts, create a GitHub App with only the needed rights, installed in only the needed repositories. Then revoke the classic token, and watch what stops working, because there is often a sixth script.

### Key points

- Company code belongs to an organization with at least two owners.
- Give rights to teams, set a low base permission, and remember that the highest right counts.
- Prefer GitHub Apps and fine-grained tokens to classic tokens.
- When somebody leaves, check tokens, keys and automation too.

### Questions

Question: Which roles does a repository have, and which one do you give a normal developer?
Answer: Read, Triage, Write, Maintain and Admin. A developer needs Write to push branches and merge under the branch rules. Triage suits people who sort issues, and Admin is for very few. I give roles to teams.

Question: Why is a GitHub App better than a personal token for automation?
Answer: The app has its own identity, is installed only in chosen repositories with chosen rights, and uses tokens that expire after an hour. A personal token has the rights of a person and stops working when this person leaves or loses access.

Question: A member of the team "guests" with Read can push to a repository. How can that be?
Answer: The highest right counts. The base permission of the organization may be Write, or the person is in another team or has access directly. The access page of the repository shows where the right comes from.

Question: What is a deploy key?
Answer: An SSH key that belongs to a single repository and not to a person, by default with read access only. It suits a server that has to fetch the code of one project. For several repositories or more functions, a GitHub App is better.

## Security features of GitHub
Most attacks on projects do not break clever cryptography. They use a password that was committed, a package with a known hole, or an account without a second factor. GitHub has functions against each of these. In public repositories they are mostly free of charge. In private ones, some need a paid product, so check what your plan contains.

### Secrets in the code

**Secret scanning** looks through the history for texts that look like keys of known services. If it finds one, it raises an alert, and for many services the provider is informed too. **Push protection** acts earlier. It refuses the push:

```text
remote: error: GH013: Repository rule violations found
remote: - GITHUB PUSH PROTECTION
remote:   Push cannot contain secrets
remote:   commit: 8f31c2a  path: config/dev.env:4
```

The right reaction is to take the secret out of the commit and not to press "allow". If it was the last commit, remove the line, run `git commit --amend`, and push. If it is further back, use an interactive rebase.

If a secret has already arrived on GitHub, the order is important: **revoke it first**, at the service that issued it. Then clean the code. Rewriting the history alone does not help, because copies, forks and caches may still have it.

### Vulnerable packages

GitHub reads your lock files and knows which packages you use. That is the **dependency graph**. When a hole in one of them becomes known, you get a **Dependabot alert** with the affected and the repaired version. Two functions build on it:

- **Security updates**: a pull request that raises exactly the vulnerable package.
- **Version updates**: regular pull requests for all packages, set up in a file.

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    groups:
      small-updates:
        update-types: [minor, patch]
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
```

`groups` joins small updates into one pull request. Without it you drown in single ones, and a team that drowns stops reading.

Not every alert is an emergency. Ask three questions: Does our program use the vulnerable function? Can an attacker reach it from outside? Is it part of the product, or only a tool for tests? Sort by the answers, set times for each level, and close alerts that do not apply with a reason.

### Mistakes in your own code

**Code scanning** analyzes the source. GitHub's own tool is called CodeQL. It follows data through the program, for example from a web request to a database query, and finds injections in this way. The default setup needs a few clicks in the settings. Results appear as comments in the pull request, and a rule can demand that serious ones are solved before the merge. Other scanners can upload their results in the format SARIF.

Such tools find patterns and do not understand your business rules. That a customer can see the invoice of another one is something that a review or a test has to find.

### Reports from outside

If someone finds a hole in your project, they need a private way to tell you. Write a file `SECURITY.md` with the supported versions and the way to report. Turn on **private vulnerability reporting**. A reporter then opens a confidential entry, and you can discuss it and prepare the repair in a private copy. When the new version is out, you publish a **security advisory**. It can get an official CVE number, and the users of your package receive an alert.

### The basis

| Measure | Against |
|---|---|
| two-factor authentication for all | stolen passwords |
| push protection | keys in the code |
| Dependabot with groups | known holes in packages |
| code scanning on pull requests | typical programming mistakes |
| rules for `main`, review by code owners | harmful or careless changes |
| few owners, small tokens | a large effect of one stolen account |

An organization can set all of this for all repositories at once with a security configuration.

### Exercise

A developer pushed a commit with a cloud key to a private repository yesterday, then noticed it and deleted the line in a new commit. "It is private anyway", they say. What do you do, in which order?

### Solution

1. Revoke the key at the cloud provider, and create a new one. The old key is still in the history, and everyone with read access, every clone and every automation has it.
2. Look at the records of the cloud for use since yesterday.
3. Store the new key as a secret, or better, use a login without a permanent key.
4. Decide about the history. After the revocation, the old key is worthless, so rewriting the history is often not worth the trouble. If other sensitive data are in the commit, clean it with a tool for this purpose, and tell everyone to clone again.
5. Turn on push protection, so that it does not happen again.

Without blame: the developer has reported it, and that was right.

### Key points

- A leaked secret is revoked first, and the history comes later.
- Push protection stops keys before they arrive.
- Dependabot reports vulnerable packages and opens pull requests, best in groups.
- `SECURITY.md` and private reporting give finders a confidential way.

### Questions

Question: Someone committed an API key. What are your steps?
Answer: I revoke the key at the service and replace it, because it counts as known. Then I check the logs of the service for misuse, remove the key from the code, and store the new one as a secret. Rewriting the history is optional after that. Push protection prevents a repetition.

Question: What is the difference between Dependabot alerts, security updates and version updates?
Answer: Alerts inform about known holes in packages that we use. Security updates are pull requests that raise exactly these packages. Version updates are regular pull requests for all packages, independent of security, and are configured in a file.

Question: You have 140 open Dependabot alerts. How do you proceed?
Answer: I sort by severity, by whether the package is part of the running product, and by whether the vulnerable part can be reached. Many disappear with one update of a direct dependency. Then I turn on grouped updates and set times for each severity, so that the number stays small.

Question: What can code scanning not find?
Answer: Mistakes in the business logic, for example that a user may see foreign data although the code is technically clean. It also misses problems in the operation of the system. It adds to review and tests and does not replace them.

## Command line, API and webhooks
Clicking is fine for one pull request. For 60 repositories, a report each Monday or a connection to another system, you need programs. GitHub offers three ways: a command line tool, an API that you ask, and webhooks that tell you.

### The command line tool

`gh` knows the repository in which you stand:

```bash
gh pr list --author @me
gh issue create --title "Export stops at 1,000 rows" --label bug
gh pr view 57 --json title,reviewDecision,mergeable
gh run watch
gh repo clone example-org/shop
```

With `--json` and a list of fields you get data and not text for people. `--jq` filters them directly:

```bash
gh pr list --json number,title,createdAt \
  --jq '.[] | select(.createdAt < "2026-01-01") | "\(.number) \(.title)"'
```

This lists pull requests that were opened before 2026. Scripts should always use `--json`, because the normal output can change with a new version.

### The API

Everything on GitHub can be reached through an HTTP interface at `https://api.github.com`. `gh api` adds the login:

```bash
gh api repos/example-org/shop/issues/42 --jq .state
gh api repos/example-org/shop/labels -f name=needs-info -f color=d4c5f9
gh api "orgs/example-org/repos?per_page=100" --paginate --jq '.[].name'
```

The first line reads. The second creates a label, because `gh api` sends a POST as soon as there are fields. The third goes through all pages. Large lists come in **pages** of at most 100 entries, and a program that forgets this works in a small test and silently misses data in reality.

There are two forms. The **REST** interface has an address for each kind of thing. **GraphQL** has one address, and you describe which fields you want. GraphQL is good if you need nested data, for example pull requests with their reviews and labels, which would take many REST requests. Projects are easiest to reach through GraphQL.

### Limits

A signed-in user has 5,000 REST requests an hour, and without a login only 60. The answers contain headers such as `x-ratelimit-remaining`. If you get status 403 or 429 with a note about the limit, wait until the time in `x-ratelimit-reset`, or as long as `retry-after` says. Do not ask every ten seconds whether something has changed. For that there are webhooks.

### Webhooks

A **webhook** turns the direction around. GitHub sends a POST request to your address when something happens: a push, a new issue, a merged pull request. You set it up for a repository, an organization or in an app, and choose the events.

Anyone could send such a request to your address. So you set a secret, and GitHub signs each message with it. Your program calculates the same signature and compares:

```python
import hashlib
import hmac
import json

SECRET = b"set-this-in-the-environment"


def is_genuine(body, header):
    expected = "sha256=" + hmac.new(SECRET, body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header)


body = json.dumps({"action": "opened", "number": 57}).encode()
good = "sha256=" + hmac.new(SECRET, body, hashlib.sha256).hexdigest()

print(is_genuine(body, good))
print(is_genuine(body.replace(b"57", b"58"), good))
```

Output:
```text
True
False
```

The header has the name `X-Hub-Signature-256`. Calculate over the **raw** body, before you read the JSON, because another order of the fields gives another signature. `compare_digest` takes the same time for each input, so an attacker learns nothing from the duration.

Three more rules for the receiver:

1. **Answer fast.** GitHub waits only ten seconds. Put the work into a queue, and reply with status 202.
2. **Expect repetitions.** Each delivery has an id in `X-GitHub-Delivery`. Remember it, and do nothing the second time.
3. **Expect losses.** If your server is down, GitHub does not send the message again by itself. The page of the webhook shows the last deliveries with a button to repeat them. A small job at night that compares the state through the API closes gaps.

### Which way when?

| Task | Way |
|---|---|
| something once by hand | website or `gh` |
| a script or a report | `gh` with `--json`, or the API |
| react to events in the repository | GitHub Actions |
| react in your own system | webhook |
| a service for many organizations | GitHub App with webhooks |

### Exercise

Write a script that lists all repositories of the organization `example-org` that have no push since January 1, 2025 and are not archived. The API gives `pushed_at` and `archived` for each.

### Solution

```bash
gh api "orgs/example-org/repos?per_page=100" --paginate \
  --jq '.[] | select(.archived == false and .pushed_at < "2025-01-01")
        | "\(.pushed_at[:10]) \(.name)"' | sort
```

`--paginate` is important, or only the first page is examined. Dates in this format can be compared as text, because the year stands first. `sort` puts the oldest at the top. These are the candidates for archiving, after a question to their owners.

### Key points

- `gh` with `--json` and `--jq` is enough for most scripts.
- Lists come in pages, so use `--paginate` or follow the links.
- Webhooks report events, and their signature must be checked over the raw body.
- Answer a webhook fast, and expect repeated and lost messages.

### Questions

Question: How do you check that a webhook really comes from GitHub?
Answer: I set a secret for the webhook. GitHub sends an HMAC with SHA-256 over the body in the header X-Hub-Signature-256. My program calculates it over the raw body and compares the two in constant time. If they differ, I reject the request.

Question: Your script finds only 30 of 140 repositories. Why?
Answer: The API returns lists in pages, by default with 30 entries. The script reads only the first one. I raise per_page to 100 and follow the further pages, or use the paginate option.

Question: Polling or webhook: which one do you choose to react to merged pull requests?
Answer: A webhook, because it arrives within seconds and uses no requests when nothing happens. I add a slow regular check through the API, since single messages can be lost. Polling alone is acceptable only if my system cannot be reached from outside.

Question: What is the difference between the REST and the GraphQL API?
Answer: REST has many addresses with fixed answers. GraphQL has one address, and the query names exactly the fields, also nested ones. GraphQL saves requests for connected data, while REST is simpler for single actions and easier to test.
