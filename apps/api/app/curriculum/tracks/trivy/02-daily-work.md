---
title: Trivy in daily work
level: intermediate
---

## A gate in the pipeline that people accept
A report that nobody reads changes nothing. So the scan goes into the pipeline and may stop a release. But if you stop everything for every finding, nobody can ship, and after a week somebody deletes the step. The art is to stop for the right reasons.

### Exit codes

By default, Trivy ends with 0 even when it finds a hundred holes, because the scan itself worked. With `--exit-code 1` it ends with an error if there is a finding that passes the filters. This leads to a pattern with two calls:

```bash
set -euo pipefail
IMAGE="registry.example.com/shop:$GIT_COMMIT"

trivy image --format json --output trivy.json --list-all-pkgs "$IMAGE"

trivy convert --format table --severity MEDIUM,HIGH,CRITICAL trivy.json

trivy image --skip-db-update --scanners vuln --severity HIGH,CRITICAL \
  --ignore-unfixed --exit-code 1 "$IMAGE"
```

The first call writes the complete result and never fails. `convert` turns it into a readable table for the log. The last one is the gate: only high and critical holes that have a repair. `--skip-db-update` uses the database that the first call has just loaded, so both judge with the same knowledge. Keep `trivy.json` as an artifact, because later somebody will ask what was known at the release.

### Which rule?

| Finding | In a pull request | Reason |
|---|---|---|
| critical or high, repair exists | stop | can be done today |
| critical or high, no repair | show, create a task | the author can do nothing now |
| medium and low | show | goes away with regular updates |
| a secret | stop always | must never be shipped |
| system at its end of life | stop after a warning period | will get worse only |

For the last row there is `--exit-on-eol 1`.

### The surprise on Monday

On Friday the pipeline was green. On Monday, a pull request that changes one word in a text is red. Nothing is wrong with this change: over the weekend a new hole was published. For the author this is annoying. Two measures help:

- In pull requests, stop only for what the change **brings**. Compare with the result of the main branch and stop for new findings.
- Scan the main branch and the running images **on a schedule**, for example each night, and turn new findings into tasks.

The comparison is a small program:

```python
def keys(report):
    return {
        (found["PkgName"], found["VulnerabilityID"])
        for result in report.get("Results", [])
        for found in result.get("Vulnerabilities") or []
    }


def report(*pairs):
    found = [{"PkgName": name, "VulnerabilityID": cve} for name, cve in pairs]
    return {"Results": [{"Target": "app", "Vulnerabilities": found}, {"Target": "os"}]}


main = report(("webkit", "CVE-2099-0001"), ("yamlkit", "CVE-2099-0002"))
change = report(("webkit", "CVE-2099-0001"), ("imagelib", "CVE-2099-0003"))

print("new:", sorted(keys(change) - keys(main)))
print("repaired:", sorted(keys(main) - keys(change)))
```

Output:
```text
new: [('imagelib', 'CVE-2099-0003')]
repaired: [('yamlkit', 'CVE-2099-0002')]
```

### In GitHub Actions

```yaml
jobs:
  scan:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      security-events: write
    steps:
      - uses: actions/checkout@v5
      - run: docker build -t shop:${{ github.sha }} .
      - uses: aquasecurity/trivy-action@<full commit hash>
        with:
          image-ref: shop:${{ github.sha }}
          format: sarif
          output: trivy.sarif
      - uses: github/codeql-action/upload-sarif@<full commit hash>
        with:
          sarif_file: trivy.sarif
```

**SARIF** is a common format for the results of analysis tools. GitHub shows it in the security area of the repository. Write a full commit hash in place of the two marks; the lesson about protecting the pipeline explains why this matters. The scan happens before the push to the registry, so a bad image never gets there.

### Where to scan

1. In the editor or before the commit: `trivy fs` for quick feedback.
2. In the pull request: lock files and configuration.
3. After the build, before the push: the image, with the gate.
4. In the registry or the cluster: again and again, for what is in use.

### Exercise

A team has this step: `trivy image --exit-code 1 shop:latest || true`. What is wrong with it? Write a better one.

### Solution

`|| true` turns each error into success, so the gate has no effect, also when the scan could not run at all. Without a filter it would fail for every small finding, and this is probably why somebody added it. The tag `latest` may be a different image from the one just built.

```bash
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 \
  "registry.example.com/shop:$GIT_COMMIT"
```

### Key points

- Trivy ends with 0 unless you set `--exit-code`.
- Stop only for serious findings that can be repaired today, and report the rest.
- New holes appear without your change, so scan on a schedule and compare with the main branch.
- Scan before the push and use the exact image.

### Questions

Question: Trivy finds critical holes, but the pipeline is green. Why?
Answer: By default Trivy ends with exit code 0 when the scan worked, no matter what it found. The option --exit-code 1 is missing, or somebody added something like || true. I set the exit code together with filters for severity and available repairs.

Question: Why not stop the pipeline for every finding?
Answer: Many findings are small or have no repair, so developers would be blocked by things they cannot change. They would soon switch the check off or ignore everything. A rule that stops only serious, repairable problems is respected.

Question: A pull request with a text change fails because of a vulnerability. How do you avoid such cases?
Answer: The hole was published after the last run and has nothing to do with the change. I let pull requests fail only for findings that are not on the main branch, and scan the main branch and running images every night to create tasks for new ones.

Question: Why scan the image before you push it to the registry?
Answer: After the push, others can already pull and deploy it. If the scan comes first, an image that fails never becomes available. In addition, I scan images in the registry regularly, because new holes appear later.

## Exceptions: ignore files, policies and VEX
Some findings are right and still not a problem for you. Others need three weeks until the repair is possible. For both you need exceptions. A bad exception is a line without a reason that stays forever. A good one has a reason, a person and an end.

### The simple file

Trivy reads `.trivyignore` from the current folder:

```text
# The affected command line tool is not part of our image. Owner: shop team
CVE-2099-0001 exp:2027-03-31

CVE-2099-0007
```

After the date behind `exp:`, the finding is shown again. The second entry is a bad one: no reason and no end.

The YAML form can do more:

```yaml
# .trivyignore.yaml
vulnerabilities:
  - id: CVE-2099-0001
    paths:
      - "app/node_modules/imagelib/package.json"
    statement: We never open files from users with this library. Owner shop team.
    expired_at: 2027-03-31
misconfigurations:
  - id: DS-0002
    paths: ["tools/debug.Dockerfile"]
    statement: Debug image, never deployed
```

```bash
trivy image --ignorefile .trivyignore.yaml registry.example.com/shop:1.4.2
```

`paths` limits the exception to one place. If the same hole appears in another library tomorrow, you still see it. With `--show-suppressed`, the table also lists what was hidden.

### Rules for a good exception

1. **Reason:** why is it no risk here, or why must it wait?
2. **Check:** how was this found out? "We think so" is no check.
3. **Owner** and **end:** at most 90 days for "must wait".
4. **Review:** the file is in the repository and is changed by pull request, with a second person from security for critical ones.

This small check can run in the pipeline and refuse entries that break the rules:

```python
from datetime import date

ENTRIES = [
    {"id": "CVE-2099-0001", "statement": "never started", "until": date(2027, 1, 31)},
    {"id": "CVE-2099-0007", "statement": "", "until": None},
    {"id": "CVE-2099-0009", "statement": "waits for vendor", "until": date(2029, 1, 1)},
]


def problems(entry, today):
    if not entry["statement"]:
        yield "no reason"
    if entry["until"] is None:
        yield "no end"
    elif (entry["until"] - today).days > 90:
        yield "end is too far away"


for entry in ENTRIES:
    found = list(problems(entry, today=date(2026, 12, 1)))
    print(entry["id"], "ok" if not found else ", ".join(found))
```

Output:
```text
CVE-2099-0001 ok
CVE-2099-0007 no reason, no end
CVE-2099-0009 end is too far away
```

### General rules with a policy

If you want to ignore by a condition and not by a number, write a policy in **Rego**, the language of the Open Policy Agent, and pass it with `--ignore-policy`:

```rego
package trivy

import rego.v1

default ignore := false

ignore if {
	input.PkgName == "kernel-headers"
	input.Severity != "CRITICAL"
}
```

This says: for kernel headers in an image, ignore everything below critical, because a container uses the kernel of its host. Such a rule is powerful, so review it with special care. One wrong condition hides a thousand findings. Also, the interface for these policies may change between versions, so test it after each update.

### VEX: tell others

If you ship software to customers, they scan it too and ask you about each finding. A **VEX** document, Vulnerability Exploitability eXchange, is your answer in a form that machines can read. It says for a product and a hole: `not_affected`, `affected`, `fixed` or `under_investigation`.

```json
{
  "@context": "https://openvex.dev/ns/v0.2.0",
  "@id": "https://example.com/vex/2027-001",
  "author": "Shop security team",
  "timestamp": "2027-01-10T09:00:00Z",
  "version": 1,
  "statements": [
    {
      "vulnerability": { "name": "CVE-2099-0001" },
      "products": [{ "@id": "pkg:npm/imagelib@2.3.9" }],
      "status": "not_affected",
      "justification": "vulnerable_code_not_in_execute_path"
    }
  ]
}
```

```bash
trivy image --vex shop.openvex.json registry.example.com/shop:1.4.2
```

`pkg:npm/imagelib@2.3.9` is a **package URL**, a standard way to name a package with its kind and version. For `not_affected` you need a justification from a fixed list. The difference from an ignore file: the ignore file is a private note for your scan, and VEX is a statement to others. So it must be true. It is only as good as the check behind it.

### Exercise

Write an entry for this case: `CVE-2099-0042` in the library `pdfmaker`. The repaired version needs a newer runtime, and the change is planned for the end of February 2027. PDF files are created only from your own data.

### Solution

```yaml
vulnerabilities:
  - id: CVE-2099-0042
    paths: ["app/node_modules/pdfmaker/package.json"]
    statement: >-
      Hole needs hostile input. We create PDFs only from our own data.
      Repair needs runtime update, planned for February. Owner billing team.
    expired_at: 2027-02-28
```

The reason names the condition under which it is safe. If somebody later adds uploads by users, the reviewer can see that the exception is no longer valid.

### Key points

- An exception needs a reason, a check, an owner and an end.
- Limit it by path, so that the same hole elsewhere stays visible.
- Rego policies ignore by condition, and need careful review.
- An ignore file is your private note, VEX is a statement to others.

### Questions

Question: Why is an exception with an end date better than one without?
Answer: The reason can stop being true: a repair appears, or the code is used in a new way. After the date the finding returns, and somebody must decide again. Without an end, the list grows, and nobody remembers why.

Question: What is VEX, and when do you need it?
Answer: It is a machine-readable statement about whether a product is affected by a known vulnerability, with a justification. I need it when others scan my software and should not ask about every finding. Scanners such as Trivy can read it and hide what is stated as not affected.

Question: A colleague ignores a critical CVE because "we do not use this function". What do you ask?
Answer: How this was checked, whether an indirect package could call the function, and whether input from outside reaches it. If it holds, I accept an entry with this reason, the path, an owner and an end date. If nobody knows, we treat it as affected.

## Risky settings in infrastructure files
Your packages are up to date, and the image has no holes. Then the container runs as root with full rights, and the storage with customer files is open to the internet. Many real break-ins need no vulnerability, only a wrong setting. Trivy can check the files that describe your infrastructure before they are applied.

### The first check

```bash
trivy config .
```

It finds the types by itself: Dockerfile, Kubernetes manifests, Helm charts, Terraform, CloudFormation and others. A finding looks like this:

```text
deploy/web.yaml (kubernetes)
Tests: 94 (SUCCESSES: 81, FAILURES: 13)

KSV-0012 (MEDIUM): Container 'web' of Deployment 'web' should set
'securityContext.runAsNonRoot' to true
 deploy/web.yaml:16-24
```

Each check has a stable id, an explanation, the place in the file and advice. The ids have been written slightly differently in different versions, for example with the prefix `AVD-`, so look at your own output before you put one into an exception.

### Typical findings in a Dockerfile

| Finding | Why it matters | Better |
|---|---|---|
| no `USER` | the program runs as root | create a user and switch to it |
| `FROM image:latest` | nobody knows what was built | fixed version or digest |
| `ADD` with a web address | content is not checked | `COPY`, or download with a checksum |
| `apt-get install` without `--no-install-recommends` | unneeded packages | add it |
| port 22 exposed | a login service in a container | remove it |

### Typical findings in Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  selector: { matchLabels: { app: web } }
  template:
    metadata: { labels: { app: web } }
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: web
          image: registry.example.com/shop@sha256:<digest>
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: [ALL] }
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
```

This version answers most of the usual findings. `allowPrivilegeEscalation: false` means that a process cannot get more rights than it began with. **Capabilities** are the single rights that together make up root, and a web service needs none of them. With a read-only file system, an attacker cannot store tools. If the program writes temporary files, mount an empty volume for this folder.

### Terraform

For Terraform, Trivy evaluates variables and local modules. Give it the values that you use, or it judges with the defaults:

```bash
trivy config --tf-vars prod.tfvars ./infrastructure
```

You can also scan the result of a plan, which contains all calculated values:

```bash
terraform plan -out plan.bin
terraform show -json plan.bin > plan.json
trivy config plan.json
```

An exception for one resource stands directly above it, where the next reader sees it:

```hcl
# Public on purpose: only images for the website.
#trivy:ignore:AVD-AWS-0092
resource "aws_s3_bucket_acl" "website" {
  bucket = aws_s3_bucket.website.id
  acl    = "public-read"
}
```

### Your own checks

A company has rules of its own, such as "each deployment has a label `team`". You write them in Rego:

```rego
# METADATA
# title: Deployment needs a team label
# custom:
#   id: SHOP-0001
#   severity: MEDIUM
#   input:
#     selector:
#       - type: kubernetes
package user.team_label

import rego.v1

deny contains msg if {
	input.kind == "Deployment"
	not input.metadata.labels.team
	msg := sprintf("Deployment %q has no label team", [input.metadata.name])
}
```

```bash
trivy config --config-check ./checks --check-namespaces user ./deploy
```

The comment at the top gives the id and the severity. `deny` collects messages, and each message is a finding.

### The limit of file checks

A file check sees what is written. It does not see what somebody changed by hand in the cloud console, and not what an operator or admission rule adds later. So check the running state too. And a passed check says that a setting is present, not that it is sensible for your case.

### Exercise

Improve this Dockerfile, and name the findings that disappear.

```dockerfile
FROM python:latest
ADD . /app
RUN pip install -r /app/requirements.txt
CMD python /app/main.py
```

### Solution

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --uid 10001 --no-create-home app
USER 10001
CMD ["python", "main.py"]
```

The version is fixed, `COPY` replaces `ADD`, and the program no longer runs as root. The user is given as a number, so that Kubernetes can check `runAsNonRoot`. The list form of `CMD` makes Python the first process, so that it receives the stop signal. The installation is also kept in the cache when only the code changes.

### Key points

- Wrong settings open doors without any vulnerability.
- Not root, no extra rights, read-only file system, fixed versions: these answer most findings.
- Give Trivy the real variables for Terraform.
- Files show the intention, the running system can differ.

### Questions

Question: Why is it a problem if a container runs as root?
Answer: If an attacker takes over the program, they have root rights inside the container. With another weakness, such as a mounted folder or a hole in the kernel, they get further to the host more easily. A user without rights and dropped capabilities limit the damage.

Question: Trivy finds no wrong settings in the Terraform files, but a storage bucket is public. How is this possible?
Answer: Somebody changed it by hand, another tool created it, or the value came from a variable that Trivy did not know. File checks only see the files. I would also scan the running account and find differences between code and reality.

Question: How do you handle a check that is wrong for one single resource?
Answer: I add an exception directly at this resource with the id of the check and a comment with the reason. The check stays active for all others. If it is wrong everywhere, I discuss switching it off for the whole project.

Question: How do you enforce a rule that only your company has?
Answer: I write a small check in Rego with an id and a severity, keep it in a shared repository with tests and give it to Trivy with an option. If the rule should also hold for changes that bypass the pipeline, I add an admission policy in the cluster.

## Secrets and licenses
Two more scanners look at things that have nothing to do with holes in packages. One finds keys that should not be there. The other finds conditions that you agreed to without reading.

### How a secret gets into an image

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY .npmrc package*.json ./
RUN npm ci
RUN rm .npmrc
COPY . .
```

The file `.npmrc` holds a token for the private package registry. It is deleted in the next step. Still, everybody who can pull the image can read it. Each step creates a **layer**, and the later one only marks the file as deleted. The earlier layer is still delivered.

```python
layers = [
    {"add": {"/app/.npmrc": "token=example"}, "delete": []},
    {"add": {"/app/node_modules": "..."}, "delete": []},
    {"add": {}, "delete": ["/app/.npmrc"]},
]

view = {}
for layer in layers:
    view.update(layer["add"])
    for path in layer["delete"]:
        view.pop(path)

print("visible in the container:", sorted(view))
hidden = [path for layer in layers for path in layer["add"] if path not in view]
print("still stored in a layer:", hidden)
```

Output:
```text
visible in the container: ['/app/node_modules']
still stored in a layer: ['/app/.npmrc']
```

The right way is a build secret, which is visible during one step and never stored:

```dockerfile
RUN --mount=type=secret,id=npmrc,target=/app/.npmrc npm ci
```

You call it with `docker build --secret id=npmrc,src=$HOME/.npmrc .`. Add `.npmrc` and `.env` to `.dockerignore` as well, so that `COPY . .` cannot take them along.

### Scanning for secrets

```bash
trivy fs --scanners secret .
trivy image --scanners secret registry.example.com/shop:1.4.2
trivy repo --scanners secret https://git.example.com/shop.git
```

Trivy has rules for the typical shape of keys from many services and for private keys. For your own format, write `trivy-secret.yaml`:

```yaml
rules:
  - id: shop-internal-token
    category: Shop
    title: Internal shop token
    severity: HIGH
    keywords: ["shoptok_"]
    regex: shoptok_[a-z0-9]{32}
allow-rules:
  - id: test-fixtures
    description: Invented tokens in tests
    path: ^tests/fixtures/
```

`keywords` is for speed: only files that contain the word are checked with the regular expression.

Limits: a password such as `summer2027` in a settings file has no special shape and is not found. And a scan of a folder looks at the present files, not at the whole Git history. For the history there are special tools.

### When a real secret is found

1. **Make it invalid** at the service that issued it, and create a new one. This comes first, even if it is inconvenient.
2. Check in its logs whether somebody used it.
3. Remove it from code and image, and take it from a secret store in future.
4. Only then think about cleaning the history. Copies in clones and registries exist anyway, so step 1 counts.
5. Add the check before the commit, so that it cannot happen again.

### Licenses

Each library has a license, and it contains duties. Some demand that you publish your own source code under certain conditions. Trivy lists them:

```bash
trivy image --scanners license --severity HIGH,CRITICAL \
  registry.example.com/shop:1.4.2
```

| Class | Severity in Trivy | Meaning in short | Example |
|---|---|---|---|
| Forbidden | CRITICAL | very strict duties | AGPL |
| Restricted | HIGH | duties when you distribute | GPL, LGPL |
| Reciprocal | MEDIUM | changes to the library itself must be open | MPL |
| Notice, permissive | LOW | name the author, keep the text | MIT, Apache 2.0, BSD |
| Unknown | UNKNOWN | nothing found | look yourself |

The classes are a proposal. Your legal department decides what is allowed, and you enter this in the configuration under `license`. The use matters too: a tool with GPL in the pipeline is something else than a GPL library in a program that you sell. System packages of Linux contain much GPL code, and shipping them unchanged in an image is common. This is why companies usually check the language libraries first.

### Exercise

A developer finds an old cloud key in a commit from last year. "The repository is private, and I have deleted the line. Is this enough?" Answer.

### Solution

No. The key is still in the history of each clone, on laptops, in the pipeline cache and perhaps in images. Private today does not mean private always, and every person with access can read it. Make the key invalid today and look at its use in the last year. Then give the program a short-lived access or a value from the secret store. Rewriting the history is optional afterwards, because the old key opens nothing any more.

### Key points

- A file deleted in a later layer is still in the image.
- Use build secrets and `.dockerignore`.
- After a find: first make the key invalid, then clean up.
- Licenses bring duties; the company decides which classes are allowed.

### Questions

Question: A Dockerfile copies a key in one step and deletes it in the next. Why is the key still in the image?
Answer: Each step makes a layer, and layers are only added. The deletion hides the file in the final view, but the earlier layer with the key is stored and delivered. A build secret or a multi-stage build avoids this.

Question: What do you do first when a token was committed?
Answer: I make it invalid at the service and create a new one, since it must be treated as known to others. Then I check its use in the logs. Removing it from the code and the history comes afterwards and does not replace this step.

Question: Why does a secret scanner not find every password?
Answer: It looks for known shapes and key words. A plain word as a password looks like any other text. So secrets must not be in files at all; the scanner is only a net for mistakes.

Question: Why should a developer care about licenses of libraries?
Answer: A license contains duties for the user, for example naming the authors or, with some, publishing your own source when you distribute the program. If this is noticed only before a sale, replacing the library is expensive. A scan in the pipeline shows it on the first day.

## Scanning Kubernetes and running images
The pipeline checks what you build. But what is really running in the cluster? There are images from last year, images from other makers, a test deployment that somebody started by hand. For these you need to look from the side of the cluster.

### A single look

```bash
trivy k8s --report summary
trivy k8s --include-namespaces shop --severity CRITICAL --report all
```

Trivy uses your current `kubectl` access. It asks the cluster for its workloads, scans their images and checks the settings and rights. The summary has one row for each workload with numbers by severity. This is good for a first impression or a monthly check. Each call does all the work again, and nobody is informed when something changes.

### The operator

The **Trivy Operator** runs inside the cluster and scans by itself: when a workload is new or changed, and again when a report is too old. It stores the results as Kubernetes objects:

| Object | Content |
|---|---|
| `VulnerabilityReport` | holes in the images of a workload |
| `ConfigAuditReport` | risky settings of a workload |
| `ExposedSecretReport` | secrets in images |
| `RbacAssessmentReport` | roles with too many rights |
| `ClusterComplianceReport` | comparison with a standard such as the CIS list |

```bash
kubectl get vulnerabilityreports -n shop -o wide
kubectl describe vulnerabilityreport -n shop NAME
```

It also offers metrics for Prometheus, for example the number of holes for each image and severity. So you can draw a course over time and set an alert: "a critical hole with a repair has been running in production for more than seven days".

### What it needs

- Rights to read workloads, and the pull secrets for private registries. This is powerful, so protect its namespace.
- Memory and network. Each scan starts a job that loads the image. In a cluster with thousands of images, limit the number of jobs at the same time.
- Access to the vulnerability database, or a mirror of it in your own registry.

For many jobs, use the server mode: one Trivy server holds the database, and the jobs are only clients that send their list of packages. Then not every job downloads the database.

```bash
trivy server --listen 0.0.0.0:4954
trivy image --server http://trivy.security.svc:4954 registry.example.com/shop:1.4.2
```

The client analyzes the image and sends only the list of packages. The server compares it. Protect the server with a token (`--token`) and keep it inside the network.

### Prevent instead of report

A report tells you afterwards. An **admission controller** decides before: each new object in Kubernetes passes it, and it can refuse. Typical rules, written with a policy tool such as Kyverno or OPA Gatekeeper:

- images only from our own registry,
- images only with a digest, not with a moving tag,
- only images with a valid signature,
- no container as root.

Be careful with the rule "no image with critical holes". Imagine a node fails at night, and Kubernetes wants to start the pods elsewhere. Since yesterday there is a new critical CVE, so the controller refuses, and your shop is down because of a hole that was in the running version anyway. Better let the pipeline judge, sign what has passed, and let the cluster check only the signature. For holes that appear later, there are reports and a deadline.

### Who repairs what?

| Origin of the image | Repair |
|---|---|
| your own | rebuild, deploy |
| a product from another maker | update the version or the Helm chart; ask the maker |
| a base part of the cluster | update of the cluster |
| nobody knows | find the owner or remove it |

The last row is often the most interesting result of the first scan. Give each workload a label with its team, so that a report reaches the right people by itself.

### Exercise

The operator shows 3,000 findings in 200 workloads. The boss asks for "the most important ten". How do you find them?

### Solution

First sort out what cannot be repaired. Then group by image, not by workload, because the same image runs many times: often five base images explain half of all findings. Among the rest, take critical holes with a repair in workloads that can be reached from the internet. The list of ten then contains actions such as "new base image for all Python services" and not single CVE numbers. Each action has a team and a date.

### Key points

- The pipeline knows what you build, the cluster scan knows what runs.
- The operator scans continuously and stores results as objects and metrics.
- Let the cluster check signatures instead of blocking by CVE.
- Count actions by image and owner, not single findings.

### Questions

Question: Why scan the cluster if the pipeline already scans all images?
Answer: In the cluster there are older images, images of other makers and things that somebody started by hand. And for images that were clean at build time, new holes have been published since. The cluster scan shows what really runs today.

Question: Would you refuse every image with a critical vulnerability at admission?
Answer: No, not without exceptions. A new CVE could stop restarts of a version that is already running and cause an outage. I judge in the pipeline, sign the image, and let the cluster check signature and origin. New holes in running images get a deadline and an alert.

Question: What is the advantage of Trivy's server mode?
Answer: One server keeps the database up to date, and many clients use it. The clients need no download, so jobs start faster and no limits of the registry are hit. It also fits networks where the build machines have no access to the internet.

Question: How do you find out who must repair a finding in the cluster?
Answer: With labels on the workloads that name the team, and with a list of which images belong to which source. For products of others, the owner is the team that runs them. Workloads without an owner are a risk of their own and are clarified first.
