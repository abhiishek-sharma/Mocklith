---
title: Secrets, supply chain, logs and incidents
level: advanced
---

## Secrets, keys and safe cryptography
An application needs secrets: the database password, keys for partner services, the key that signs sessions. If one of them gets out, all other protection can be useless. The most common way out is not a clever attack. It is a commit.

### Where secrets do not belong

- **In the source code.** Everyone with access to the repository has it, and so has every copy and backup. Bots scan public repositories and find a new key within minutes.
- **In the front end.** Everything in the JavaScript bundle or in a mobile app is public. Build tools put variables with a certain prefix, such as `VITE_` or `NEXT_PUBLIC_`, into the bundle.
- **In images.** A file that was copied into a container image and deleted in a later layer is still there.
- **In logs, error reports, chat and tickets.**

### Where they belong

From simple to strong: a file outside the repository with narrow rights, environment variables set by the platform, a **secret manager** that encrypts values, controls access and records every read. Best is **no lasting secret at all**: the platform gives the service an identity, and with it the service gets short-lived credentials. Cloud roles and workload identities work this way, also for CI systems through OpenID Connect.

A program should refuse to start when a secret is missing, and it should never print one:

```python
class Secret:
    def __init__(self, value):
        self._value = value

    def reveal(self):
        return self._value

    def __repr__(self):
        return "Secret(***)"


def load(environment, name):
    value = environment.get(name, "")
    if len(value) < 16 or value.lower().startswith("change"):
        raise SystemExit(f"{name} is missing or weak")
    return Secret(value)


key = load({"SESSION_KEY": "EXAMPLE-EXAMPLE-EXAMPLE"}, "SESSION_KEY")
print(key, f"{key}", len(key.reveal()))
try:
    load({"SESSION_KEY": "changeme"}, "SESSION_KEY")
except SystemExit as error:
    print(error)
```

Output:
```text
Secret(***) Secret(***) 23
SESSION_KEY is missing or weak
```

### When a secret has leaked

Deleting it from the code is not enough. The history keeps it, and somebody may have a copy. The order is:

1. **Replace** it: create a new one and make the old one invalid.
2. Look in the logs for what was done with the old one.
3. Then clean the history if it is worth it.
4. Prevent the next case: a scanner before each commit and in CI.

So plan from the beginning how to exchange a secret without a break: accept two keys at the same time for a while, sign with the new one, and check with both.

### Random values

Tokens, session ids and keys must be impossible to guess. The normal random functions, `random` in Python and `Math.random` in JavaScript, are made for games and simulations. Their future output can be calculated from the past:

```python
import random
import secrets

random.seed(1767225600)            # for example the start time
token = random.getrandbits(64)
random.seed(1767225600)            # the attacker tries likely times
print(random.getrandbits(64) == token)
print(len(secrets.token_urlsafe(32)))
```

Output:
```text
True
43
```

Use `secrets` in Python, `crypto.randomBytes` or `crypto.getRandomValues` in JavaScript, `SecureRandom` in Java, `crypto/rand` in Go.

### Which tool for which job

| Goal | Tool |
|---|---|
| nobody can read it | encryption: AES-GCM, ChaCha20-Poly1305 |
| nobody can change it, one party | HMAC with SHA-256 |
| others can check who made it | digital signature: Ed25519, ECDSA, RSA-PSS |
| recognize a file again | hash: SHA-256 |
| store passwords | Argon2id, scrypt, bcrypt |
| protect the way | TLS |

Encoding such as Base64 is none of these. It protects nothing.

The most important rule: **do not build your own.** Not an own algorithm, and also not an own combination of known ones. Use high-level libraries: Fernet or the AEAD classes in Python's `cryptography`, libsodium, Tink. Typical mistakes in home-made solutions:

- Encryption **without** protection against change. Then an attacker can alter the hidden text in a targeted way. AES-GCM and ChaCha20-Poly1305 contain this protection. They are called **authenticated encryption**.
- The same **nonce** used twice with the same key. With AES-GCM, this destroys the protection completely. A nonce is a value used only once. It need not be secret.
- ECB mode, which encrypts equal blocks equally, so that patterns stay visible.
- MD5 or SHA-1 for signatures. Two different files with the same hash can be created.
- `hash(secret + message)` in place of HMAC.

### Encrypt stored data

Encrypting the disk protects against a stolen disk and old backups. It does not protect against an attacker in the running application, for whom everything is decrypted. Particularly sensitive fields can be encrypted by the application itself, with a key that lies in a key service (KMS) and not next to the data. Then a stolen database dump alone is worthless.

### Exercise

A developer finds an old commit with a working key for the mail service, eight months old, in a private repository. "The repository is private, and I deleted the line in the next commit." What do you answer?

### Solution

The key must be replaced today. Private means that all present and past employees, contractors, build servers and connected tools could read it, for eight months, and every clone still has it. Deleting the line changes nothing in the history. So: create a new key with the smallest rights, put it into the secret manager, switch over, make the old key invalid, and look at the mail service's log for strange sending. Then switch on a secret scanner for commits, and scan the whole history for others.

### Key points

- Secrets do not belong in code, front end, images or logs, but in a secret manager, or better, are replaced by short-lived identities.
- A leaked secret must be replaced first. Deleting it from the code does not help.
- Use the cryptographic random source for tokens and keys.
- Use authenticated encryption from a proven library, and never design your own.
- Plan the exchange of keys before you need it.

### Questions

Question: You find an API key in the Git history. What is the first step?
Answer: Make the key invalid and replace it, because anyone with a copy of the repository may have it. Then check the logs for misuse. Cleaning the history comes later and is optional. Finally I add automatic secret scanning.

Question: What is the difference between encoding, encryption and hashing?
Answer: Encoding, such as Base64, only changes the form and protects nothing. Encryption hides content and can be reversed with the key. Hashing gives a fixed fingerprint that cannot be reversed. Passwords need a slow, salted hash.

Question: Why must you not use Math.random for a password reset token?
Answer: It is a predictable generator. From some outputs or the start value, an attacker can calculate the next ones and guess valid tokens. A cryptographic random source is made so that this is not possible.

Question: What does authenticated encryption add to normal encryption?
Answer: It detects changes. Plain encryption hides the content, but an attacker can still alter the bytes and sometimes influence the result in a useful way. Methods such as AES-GCM refuse to decrypt data that was changed.

## Dependencies and the supply chain
Your application consists mostly of code that you did not write: a framework, dozens of direct libraries, and hundreds that these bring along, plus a base image, build tools and scripts from others. All of it runs with your rights. An attacker who gets into one of these parts gets into all its users. These are **supply chain** attacks.

### Two different dangers

1. **Known weaknesses.** Somebody finds a hole in a library and publishes it, usually with a number, a **CVE**. From this moment, everybody can look for sites that have not updated.
2. **Malicious packages.** Somebody puts harmful code in, for example:
   - **typosquatting**: a package `reqeusts` waits for typing errors
   - a **taken over account** of a maintainer publishes a "new version"
   - **dependency confusion**: a public package gets the name of your internal one, and the build takes the public one
   - a package name that a code generator invented is registered by an attacker

Harmful code often runs already during **installation**, on the developer's machine or in the build, where secrets lie around.

### Know what you have

You can only repair what you know. A **lock file** states the exact version and the hash of every package, direct and indirect. A **software bill of materials**, SBOM, is a list of all parts of a product in a standard format, CycloneDX or SPDX. When the next great weakness appears in the news, the list answers "are we affected?" in minutes.

### Check automatically

```bash
npm audit
pip-audit
cargo audit
govulncheck ./...
trivy image registry.example.com/shop:1.4
```

A scanner compares versions with a database of weaknesses. The report is often long. Sort it: is the weak function used at all? Is it reachable from outside? Is there an attack in the wild? The score from 0 to 10, **CVSS**, says how bad a weakness is in general, not how bad it is for you.

```python
def priority(finding):
    score = finding["cvss"]
    if finding["exploited"]:
        score += 5
    if not finding["reachable"]:
        score -= 6
    if finding["exposed"]:
        score += 2
    return score


findings = [
    {"name": "parser", "cvss": 9.8, "exploited": False,
     "reachable": False, "exposed": False},
    {"name": "web server", "cvss": 7.5, "exploited": True,
     "reachable": True, "exposed": True},
]
for finding in sorted(findings, key=priority, reverse=True):
    print(finding["name"], round(priority(finding), 1))
```

Output:
```text
web server 14.5
parser 3.8
```

The weights are an example. The point is that the weakness with the lower general score comes first here, because it is used in real attacks and can be reached.

### Update as a habit

A project that updates a little every week has small steps. One that has waited two years cannot install an urgent repair, because everything else breaks. Bots open pull requests for new versions. Good tests make them easy to accept. For normal updates, wait some days after a release. Many malicious versions are discovered in this time. For security repairs, do not wait.

### Before you add a package

Ask: do we need it, or are ten lines enough? Is it maintained, by more than one person? How many others does it bring along? Is the name exactly right? Does it run a script at installation? Every package that is not there cannot be attacked.

### Protect the build

- Install from the lock file: `npm ci`, `pip install --require-hashes`, `cargo build --locked`.
- Switch off installation scripts where possible, for example `npm ci --ignore-scripts`.
- For internal packages, use your own registry with a reserved name area, and set the order of sources clearly.
- Refer to actions and images by an unchangeable value and not by a movable name: `uses: example/checkout@<full commit hash>`, `image@sha256:...`. A tag can be moved to other content.
- Give the build only the secrets that it needs, and none to builds of foreign pull requests.
- Protect the main branch: reviews, signed commits, no direct push.
- Sign what you deliver, and record how it was built (**provenance**), so that the platform can refuse what does not come from your build. The SLSA framework describes levels for this, and Sigstore offers tools.

### Base images

An image with a complete system has hundreds of packages that your program never uses, each with weaknesses. Use small images, build in several stages, do not run as root, and build again regularly, even if your own code has not changed, so that repairs of the base arrive.

### Exercise

On Friday evening the news reports a critical weakness in a logging library that is "in nearly every Java program". Describe the first two hours.

### Solution

First find out whether you are affected: search the SBOMs or lock files of all services for the library, also as an indirect dependency, and ask suppliers. Sort: which affected services are reachable from the internet? Read the maintainers' notice: which versions, which conditions, is there a temporary setting? For the exposed services, apply the setting or a rule in the web application firewall at once, and prepare the update in parallel. Look in the logs for signs of attempts and successes, from the date of the publication and before. Tell those responsible what is known and what is done. Update the internal services afterwards, and write down what was missing, for example a complete list.

### Key points

- Most of your running code comes from others and has all rights of your application.
- Lock files and an SBOM tell you what you really use.
- Scan regularly, and sort findings by reachability, exposure and real attacks.
- Update often in small steps, and look at a package before you add it.
- Pin actions and images by hash, limit secrets in builds, and sign what you ship.

### Questions

Question: What is a supply chain attack? Give two examples.
Answer: The attacker does not attack you directly but something that you use. Examples are a maintainer's stolen account that publishes a harmful version of a library, and a package with a name similar to a popular one. The code then runs with your rights in the build or in production.

Question: What is dependency confusion?
Answer: A company uses an internal package name. An attacker registers the same name with a higher version in the public registry. If the build looks in both places, it takes the public one. Use scoped or reserved names, a single controlled source, and lock files with hashes.

Question: A scanner reports 300 weaknesses. How do you begin?
Answer: I sort by real risk: weaknesses that are used in attacks, in components that are reachable from outside and whose affected code we use, come first. Many disappear with one update of the base image or framework. For the rest I set deadlines by severity and document exceptions with a reason and an end date.

Question: Why pin a CI action to a commit hash and not to a tag?
Answer: A tag can be moved to other code, for example when the owner's account is taken over, and the next build runs it with your secrets. A commit hash always means the same content. Updates then come as a visible change that can be reviewed.

## Logs and alerts for security
Attackers often stay in a system for weeks before anyone notices. Without logs, you cannot say what happened, which data is affected, or whether they are still there. Good logs are not an attack defense. They decide how long and how expensive an attack becomes.

### What to record

- logins, successful and failed, logouts, password changes, new devices
- refused access: 401, 403, foreign objects
- changes of rights and roles, new users, new API keys
- actions of administrators and support staff, also reading of customer data
- important business events: payments, refunds, exports, deletions
- input that no normal client sends, for example a wrong CSRF token or a broken signature
- start, stop and changes of settings

For each event: **when** (UTC), **who** (user id), **from where** (address, device), **what** (action and object), **with what result**, and a **request id** that connects all lines of one request.

### What never to record

Passwords, tokens, session ids, complete card numbers, private keys, and as little personal data as possible. Logs are read by many people, copied to other systems and kept for long. A typical accident is to log the complete request with all headers and form fields.

```python
import json

SECRET_FIELDS = {"password", "token", "authorization", "cookie", "card"}


def clean(value):
    if isinstance(value, dict):
        return {
            key: "***" if key.lower() in SECRET_FIELDS else clean(inner)
            for key, inner in value.items()
        }
    if isinstance(value, list):
        return [clean(item) for item in value]
    return value


def event(name, **details):
    return json.dumps({"event": name, **clean(details)}, sort_keys=True)


print(event(
    "login_failed", user="mina\nadmin", address="192.0.2.7",
    form={"email": "m@example.com", "Password": "green tea"},
))
```

Output:
```text
{"address": "192.0.2.7", "event": "login_failed", "form": {"Password": "***", "email": "m@example.com"}, "user": "mina\nadmin"}
```

JSON also keeps the line break in the user name inside the value, so nobody can add false lines. An allow list of fields to record is even safer than the list of secret names here.

### Keep them safe

Whoever takes over a server likes to delete the traces. So send logs to another system at once, where the application can only add and not change or delete. Limit who may read. Set clocks by a common time source. Keep them long enough: many break-ins are discovered only after months. Privacy laws limit how long personal data may be kept, so agree on this with the people responsible.

An **audit log** is a special log for people: "support agent 12 opened the account of customer 81". It belongs to the product, is often shown to the customer, and must be complete.

### Alerts

A log that nobody reads helps only afterwards. An alert should fire when a person has to act. Good candidates:

| Signal | Possible meaning |
|---|---|
| failed logins far above normal | credential stuffing |
| one account logs in from two far apart countries in an hour | stolen login |
| many 403 or 404 answers for one user | someone tries foreign ids |
| large export at an unusual time | data theft |
| new administrator, logging switched off | takeover |
| a service calls an unknown address | malware, SSRF |

A simple example: notice users who touch many foreign objects.

```python
from collections import Counter


def suspicious(events, limit=3):
    refused = Counter(
        e["user"] for e in events
        if e["event"] == "access_denied" and e["kind"] == "invoice"
    )
    return [user for user, count in refused.most_common() if count >= limit]


events = [
    {"event": "access_denied", "kind": "invoice", "user": "omar", "id": n}
    for n in range(1040, 1046)
] + [{"event": "access_denied", "kind": "invoice", "user": "mina", "id": 7}]
print(suspicious(events))
```

Output:
```text
['omar']
```

One refused access can be a mistake. Six in a row with consecutive numbers are not.

Every alert needs a description: what does it mean, how do I check it, whom do I call? Remove alerts that are always false. A team that gets a hundred per day looks at none.

**Honeytokens** are cheap and strong: a false record, a false key, an unused admin address. Nobody has a good reason to touch them, so any use is an alarm.

A **SIEM** is a system that collects logs from many sources and connects them by rules. A small company gets far with a central log system and five good alerts.

### Exercise

A customer calls: "Somebody changed my delivery address and ordered a phone." Which questions should your logs answer, and which entries do you need for that?

### Solution

When was the address changed, by which session, from which address and device? When and how did this session log in: password, reset, code? Were there failed attempts or a password reset before? What else did this session do? Did the same address or device use other accounts? For that, you need entries for logins, resets, changes of account data with the old and the new value (or at least the fact), and orders, each with user id, session reference (not the session id itself, but a hash or number), address, time and request id. If the change of the address was sent as a notice to the old mail address, the customer would have noticed earlier.

### Key points

- Record logins, refused access, changes of rights, admin actions and important business events, with who, when, from where and the result.
- Never record passwords, tokens or complete cards. Clean data before it is written.
- Send logs to a separate system where the application cannot delete them.
- Alert on few, meaningful signals, each with instructions.
- Honeytokens give alarms with almost no false ones.

### Questions

Question: Which security events should an application log?
Answer: Successful and failed logins, password and second factor changes, refused access, changes of roles, use of admin functions, exports and payments, and invalid tokens or signatures. Each needs time, user, source address, object, result and a request id.

Question: What must not appear in logs, and how do you make sure of it?
Answer: Passwords, session ids, tokens, keys and full card numbers. I log chosen fields and not whole requests, remove known secret fields in one central function, test this function, and scan the logs for patterns that look like secrets.

Question: Why should logs be sent to another system?
Answer: An attacker who controls the server could change or delete local logs. In a separate system with only the right to add, the traces remain. Central logs also allow searches over all services and longer storage.

Question: How do you avoid alert fatigue?
Answer: Alert only when a person must act, with limits based on normal behavior, and group equal events. Each alert has an owner and a short guide. False alarms are fixed or removed, and everything else goes to a report or dashboard.

## Respond to an incident
It is Tuesday, 16:40. A partner writes that customer data of your shop is offered in a forum. What do you do in the next hour? Whoever thinks about it only now loses time and destroys evidence. An **incident response plan** answers it in advance.

### The phases

1. **Prepare**: roles, contacts, access, backups, practice.
2. **Detect and assess**: is it real, how bad, what is affected?
3. **Contain**: stop the damage from growing.
4. **Remove**: close the hole, throw the attacker out completely.
5. **Recover**: bring systems back, watch closely.
6. **Learn**: what do we change?

The phases overlap. New facts often throw you back to step 2.

### The first hour

- **Name one person to lead.** They decide and coordinate, and do not type commands. Others investigate, and one writes a **timeline** with times and facts.
- **Open a separate channel** for communication. If the attacker may be in your mail or chat, do not discuss there.
- **Judge the severity** with a fixed scale, so that nobody has to argue at night.

```python
def severity(data, spreading, public):
    if data == "customer" and (spreading or public):
        return "1: wake everyone, inform management now"
    if data == "customer" or spreading:
        return "2: work now, hourly updates"
    return "3: handle in working hours"


print(severity("customer", spreading=False, public=True))
print(severity("none", spreading=False, public=False))
```

Output:
```text
1: wake everyone, inform management now
3: handle in working hours
```

### Contain without destroying evidence

The first reflex is to switch the server off or delete it. But the memory then is lost, with running programs, connections and keys. Better:

- **Isolate** the machine: cut its network connections, except for the investigation.
- Make a **copy** of disk and memory, and save the logs before they are overwritten.
- Block stolen accounts, end sessions, **replace keys** that the machine could read.
- Switch off the attacked function with a feature flag, if that is enough.

Think before each step: does the attacker notice it? If you block one of five ways in, they may hide the other four. For a serious break-in, call in experts early. Know their number beforehand.

### Remove and recover

Find the **cause**, not only the traces. If you only delete a strange file, it is back tomorrow. How did they get in, what did they change, what have they left behind: new users, scheduled jobs, SSH keys, changed images?

Do not clean a taken-over machine. Build it anew from a known good source, with the hole closed. Take data from a backup that is older than the break-in, and check it. Afterwards, watch the system more closely for some weeks.

### Tell people

Data protection laws often set short limits. Under the European GDPR, the authority must be informed within 72 hours after you become aware of a breach of personal data, unless it is unlikely to be a risk for the people. Other countries and contracts have their own rules. So legal and data protection staff belong to the team from the first hour. One person speaks to the outside.

A good message to customers says: what happened, which data, since when, what you have done, what **they** should do, and where to ask. Only confirmed facts. "There is no evidence of misuse" sounds bad if the logs were missing.

### Learn from it

Within one or two weeks, write a **blameless** report. It asks what made the error possible, not who made it. People who fear punishment hide things.

| Part | Content |
|---|---|
| summary | three sentences for everyone |
| effect | who, what, how long |
| timeline | what happened, when it was noticed, what was done |
| causes | several, not one: "why was it possible, why not noticed?" |
| what went well | keep it |
| actions | few, with owner and date |

"Be more careful" is not an action. "All routes without a permission rule fail in CI, owner Lin, by 1 March" is one.

### Practice

A plan that was never tried does not work. Twice a year, sit together for an hour and play a case on paper, a **tabletop exercise**: "It is Saturday, the on-call person sees this alert. What now?" You find out that nobody has the access to the DNS account, or that the backup was never restored. Test the restore of backups for real, regularly. Ransomware attacks look for backups first, so keep one copy that cannot be changed from the normal systems.

### Reports from outside

Strangers who find a weakness should reach you. Publish an address, for example in the file `/.well-known/security.txt`, answer quickly, thank them, and do not threaten. A clear policy says what may be tested. Many weaknesses are reported this way before anyone misuses them.

### Exercise

At 09:00 an alert says that the honeytoken key, which lies only in the repository of the payment service, was used from an unknown address. List your first five actions in order.

### Solution

1. Declare an incident, name a lead and start the timeline. The use of a honeytoken is no false alarm: somebody has a copy of this repository.
2. Replace all real secrets that are in or near this repository, and block the old ones. This limits the damage at once.
3. Save the logs: access to the repository, sign-ins of all people with access, use of the real keys since the last weeks.
4. Find the way: a stolen token of a developer, a build server, a connected app? Block it, end sessions, and secure the affected device.
5. Check what else this way could reach, and whether code or build results were changed. Then inform the responsible people, including those for data protection.

### Key points

- Prepare roles, contacts, access and backups before an incident, and practice.
- First name a lead and write a timeline, then contain, and keep evidence.
- Replace keys and rebuild machines. Do not only delete what you see.
- Reporting duties have short limits, so involve legal staff early.
- A blameless report with few concrete actions makes the next case smaller.

### Questions

Question: You find out that a server was taken over. Why not just delete it and start a new one?
Answer: You would lose the evidence that shows how the attacker got in, what was stolen and where else they are. The new server would have the same hole. Isolate it, save memory, disk and logs, find the cause, and then rebuild from a clean source.

Question: What are the phases of incident response?
Answer: Prepare, detect and assess, contain, remove, recover, and learn. Preparation is the most important one, because roles, contacts, logs and tested backups cannot be created during the incident.

Question: What does blameless mean in a post-incident review?
Answer: It looks for the conditions that made the error possible, not for a guilty person. People then speak openly, and the actions improve systems, tests and processes. Responsibility for the actions is still assigned, with names and dates.

Question: When must you inform customers or authorities about a data breach?
Answer: That depends on the law, the contracts and the kind of data, and the limits can be short, such as 72 hours for the authority under the GDPR. Engineers should not decide it alone. Involve legal and data protection staff as soon as personal data may be affected.
