---
title: Inside, evidence and the whole chain
level: advanced
---

## How Trivy works inside, and what goes wrong
Two scanners look at the same image. One reports 40 holes, the other 70. Which one is right? To answer this, and to repair failed scans, you need to know what happens between the command and the table.

### Four steps

1. **Fetch.** Trivy takes the manifest of the image, a list of its layers, from the local engine or the registry. It opens layer by layer.
2. **Analyze.** Small programs, called **analyzers**, look at file names. One knows `/var/lib/dpkg/status`, where Debian records installed packages. Another knows `package.json`, another `*.jar`. Each returns names and versions. The result for a layer is stored in the cache under the hash of the layer. So the second scan of an image with the same base is much faster.
3. **Combine.** The layers are put on top of each other. A package that was removed in a later layer is not counted. Secrets are different: they are searched for in each layer.
4. **Detect.** The packages are compared with the database. System packages are compared with the data of the maker of the system, and language packages with sources such as the GitHub Advisory Database.

### Why the maker's data matters

Debian does not take a new version of a program into a stable release. It takes only the repair and builds it into the old version. This is called a **backport**. The version may be `3.0.11-1~deb12u2`: old number, repaired. A scanner that looks only at `3.0.11` reports a hole that is closed.

```python
def naive(installed, fixed_upstream):
    version = installed.split("-")[0]
    return tuple(map(int, version.split("."))) < fixed_upstream


def with_vendor(installed, fixed_in_debian):
    def key(text):
        base, revision = text.split("-")
        return tuple(map(int, base.split("."))), int(revision.split("u")[1])

    return key(installed) < key(fixed_in_debian)


installed = "3.0.11-1~deb12u2"
print("naive scanner reports it:", naive(installed, (3, 0, 13)))
print("with the data of the maker:", with_vendor(installed, "3.0.11-1~deb12u2"))
```

Output:
```text
naive scanner reports it: True
with the data of the maker: False
```

The comparison here is simplified. The real rules of each system are long, and Trivy implements them.

### Why results differ

- **Other sources.** Some makers publish holes without a repair, and others only repaired ones. Alpine lists only repaired holes, so its reports look shorter.
- **Another age of the database.**
- **Another recognition.** One scanner finds a program that was copied by hand, by a check of its content, and another does not.
- **Other rules for counting.** One hole in five packages made from the same source can be one line or five.

So choose one scanner as the judge for the gate, and use a second one now and then as a comparison. If one finds something that the other lacks, look at the original advisory.

### What it misses

A program that you download in the Dockerfile with `curl` and unpack has no package record. Trivy recognizes some known programs and those written in Go, because Go stores the module list inside the program. Other binaries stay invisible. This is a good reason to install software from packages, or to add it to an SBOM by hand.

### Failed scans

| Message or sign | Cause and cure |
|---|---|
| download of the database fails, `TOOMANYREQUESTS` | limit of the registry; keep the cache, use a mirror with `--db-repository` |
| `context deadline exceeded` | the time limit of 5 minutes; raise `--timeout`, skip large folders |
| very slow | the search for secrets in large files; use `--scanners vuln` or `--skip-dirs` |
| `unable to find the specified image` | wrong name, no login for the registry, or another platform |
| `cache may be in use by another process` | several jobs share one cache folder; one folder per job or server mode |
| no space on the device | the temporary folder is too small; set `TMPDIR` |
| `OS is not detected` | an image from `scratch`; no system packages, and the libraries are still scanned |
| suddenly 0 findings | wrong scanner option, a new ignore file, or the file format is unknown |

For more detail use `--debug`. For an image for another processor type, use `--platform linux/arm64`. One tag can stand for several images, and the scan sees only one of them.

### Without internet

In a closed network, a machine with access downloads the database and copies it into your own registry. The build machines use `--db-repository registry.example.com/mirror/trivy-db` and `--offline-scan`, which prevents further requests. Plan the daily refresh, because a scan with a database from three months ago gives false calm. `trivy version` shows the date of the database. Check it in the pipeline.

### Exercise

A pipeline reports 0 vulnerabilities for a week. Before, there were always about 30. Everybody is happy. Name four things you check.

### Solution

(1) The date of the database with `trivy version`: did the download fail, and is an old or empty one in use? (2) The options and the configuration file: did somebody add `--scanners secret` or a filter? (3) The ignore file or a policy: a pattern may hide everything. (4) The target: does the image name still point to the right image, or is a tiny one scanned? The best permanent check is a scan of an old test image that must always have findings. If it reports nothing, the scanner is broken.

### Key points

- Analyzers read package records layer by layer, and then the list is compared with the database.
- Backports make the maker's data more reliable than the plain version number.
- Different scanners have different sources and rules.
- An unexpected zero is a reason to check the scanner.

### Questions

Question: Two scanners give different results for one image. How do you explain this?
Answer: They use different data sources, databases of different age, recognize packages differently and count differently. The treatment of holes without a repair and of backports also differs. For single cases I read the advisory of the system's maker and use one scanner as the standard.

Question: What is a backport, and what does it have to do with false alarms?
Answer: The maker of a system builds a security repair into the old version instead of delivering the new one. The main version number stays old although the hole is closed. A scanner that does not use the maker's data reports it wrongly.

Question: Jobs fail again and again because the vulnerability database cannot be downloaded. What do you do?
Answer: I keep the cache between jobs and refresh it only once per day in one job, or use a mirror in our own registry. With many jobs, a Trivy server is better. I would not ignore the error, because then nobody scans any more.

Question: Which software in an image does Trivy not see?
Answer: Files that were copied or downloaded without a package record, unless it knows the program or it is a Go program with module data. Bundled JavaScript code is another case. I install from packages where possible and add other parts to the SBOM.

## SBOMs: knowing what you shipped
A serious hole in a widely used logging library is announced on a Friday evening. The boss calls: "Are we affected?" Company A begins to search through 300 images. Company B types one search and has the list after two minutes. The difference is an SBOM.

### What it is

An **SBOM**, software bill of materials, is a list of all parts of a product with versions and further data, like the list of ingredients on food. Two formats are common: **CycloneDX**, which comes from the security world, and **SPDX**, which comes from the world of licenses. Both are standards, and Trivy writes both.

```bash
trivy image --format cyclonedx --output shop-1.4.2.cdx.json \
  registry.example.com/shop:1.4.2
trivy sbom shop-1.4.2.cdx.json
```

The first command creates the list. The second scans it for vulnerabilities, without the image and within a second. So you can check old releases again, even if the image has been deleted.

A part in the list looks like this:

```json
{
  "type": "library",
  "name": "logkit",
  "version": "2.14.1",
  "purl": "pkg:maven/org.example/logkit@2.14.1"
}
```

The **purl**, package URL, names the part without doubt: kind, group, name and version. Searching by name alone is dangerous, since `logkit` can exist in the Java and in the JavaScript world.

### The search on Friday evening

```python
import json

SBOMS = {
    "shop-1.4.2": ["pkg:maven/org.example/logkit@2.14.1", "pkg:npm/logkit@1.0.0"],
    "mail-3.0.0": ["pkg:maven/org.example/logkit@2.17.0"],
    "admin-0.9.1": ["pkg:maven/org.example/logkit@2.9.0"],
}


def affected(sboms, package, fixed):
    for product, parts in sorted(sboms.items()):
        for purl in parts:
            name, version = purl.rsplit("@", 1)
            if name == package and tuple(map(int, version.split("."))) < fixed:
                yield {"product": product, "version": version}


hits = affected(SBOMS, "pkg:maven/org.example/logkit", (2, 17, 0))
for hit in hits:
    print(json.dumps(hit))
```

Output:
```text
{"product": "admin-0.9.1", "version": "2.9.0"}
{"product": "shop-1.4.2", "version": "2.14.1"}
```

The JavaScript package with the same name is not reported, because the purl is different. In a company, a tool such as Dependency-Track does this. It collects all SBOMs, scans them daily and shows which products contain a part.

### When and where to create it

Create it **at build time** and from the **finished image**, since this is what you ship. An SBOM from the lock file has more detail about the language packages but lacks the system. Some teams create both and merge them.

Store it with the release, and attach it to the image, so that both stay together:

```bash
cosign attest --yes --type cyclonedx \
  --predicate shop-1.4.2.cdx.json \
  "registry.example.com/shop@$DIGEST"
```

`cosign` is a tool for signatures, which the next lessons use. `attest` stores a signed statement about the image in the registry: "this list belongs to exactly this image". Without a signature, anybody could exchange the list.

### Quality

An SBOM is only as good as the recognition behind it. Check: is there a version for each part? Are your own components in it? Are the programs in it that were copied by hand? You can add missing parts by a second small file. And an SBOM from a release two years ago is right for **this** release only. Each version needs its own.

### Who asks for it

Large customers and public authorities ask for SBOMs in contracts, and laws on the security of digital products demand that makers know their components. The details depend on the country and the product, so ask your legal department. Think also about who receives the list. It does not contain secrets, but it shows exactly which versions you use. Many companies give it to customers on request and do not publish it.

### Exercise

You deliver a program to 50 customers, in four versions that are still in use. On Friday, a hole is announced. Write down the steps of the first two hours, if SBOMs for all versions exist.

### Solution

(1) Read the advisory: which package, which versions, under which condition? (2) Search the four SBOMs by purl, and note the affected versions. (3) For each hit, find out whether the dangerous function can be reached and whether the program is open to the internet. (4) Decide on an immediate protection, for example a setting that switches the function off. (5) Inform customers of the affected versions with facts: affected or not, what they can do now, when the repair comes. (6) Update, build, scan, release. For versions that are not affected, a VEX statement answers the questions in advance.

### Key points

- An SBOM is the list of all parts of one release.
- It answers "are we affected?" in minutes and can be scanned again without the image.
- Search by purl and not by name.
- Create it at build time from the finished image, and sign it.

### Questions

Question: A serious hole in a common library is announced. How do stored SBOMs help in the first hour?
Answer: I search all of them for the package URL and get the affected products and versions at once. The time then goes into judging and repairing the exposed ones and not into finding out what we shipped. Old releases can be checked too, even if the images are gone.

Question: What is the difference between an SBOM and a vulnerability report?
Answer: The SBOM lists the parts and does not change for a release. The vulnerability report is the result of comparing this list with a database on a certain day, and it changes daily. So I store the SBOM and create the report anew.

Question: Should the SBOM be made from the source or from the image?
Answer: From the image, because it contains the system packages and what is really shipped. An SBOM from the lock file is a useful addition when the code is bundled and its packages can no longer be recognized. In both cases it is created during the build of the release.

Question: Why sign an SBOM?
Answer: So that the receiver can check that it comes from our build and belongs to exactly this image. An unsigned file could be exchanged or be from another version. The signed statement is stored next to the image and refers to its digest.

## Choosing what to repair first
A company has 12,000 open findings, and the teams can repair 200 a week. New ones arrive too. Whoever sorts only by severity works on hundreds of "critical" ones that nobody can attack, and misses the "medium" one that is used by criminals today.

### Four questions

1. **How bad would it be?** This is the severity, the **CVSS** value from 0 to 10.
2. **How likely is an attack?** Two sources help. **EPSS** gives a value between 0 and 1 for each CVE, an estimate of the chance that it will be attacked within the next 30 days. The **KEV** list of the American authority CISA contains holes that are known to be used in attacks.
3. **Can the attacker reach it with us?** Is the service open to the internet? Does our code call the affected function? Is the program even started?
4. **What stands behind it?** A test system with invented data or the database with customers?

Most published holes are never used in an attack. So question 2 removes a large part of the list, and question 3 another.

### A simple order

```python
FINDINGS = [
    ("CVE-2099-0001", 9.8, 0.01, False, False),
    ("CVE-2099-0002", 6.5, 0.89, True, True),
    ("CVE-2099-0003", 9.1, 0.42, False, True),
    ("CVE-2099-0004", 7.5, 0.02, False, True),
]


def deadline(cvss, epss, exploited, exposed):
    if exploited and exposed:
        return 2
    if exploited or (epss >= 0.1 and exposed):
        return 7
    if cvss >= 7 and exposed:
        return 30
    return 90


for name, *facts in sorted(FINDINGS, key=lambda item: deadline(*item[1:])):
    print(name, "CVSS", facts[0], "-> repair within", deadline(*facts), "days")
```

Output:
```text
CVE-2099-0002 CVSS 6.5 -> repair within 2 days
CVE-2099-0003 CVSS 9.1 -> repair within 7 days
CVE-2099-0004 CVSS 7.5 -> repair within 30 days
CVE-2099-0001 CVSS 9.8 -> repair within 90 days
```

The hole with the highest CVSS comes last, because it is not reachable and hardly anybody attacks it. The medium one comes first, because it is being attacked and open to the internet. The numbers in this rule are an example. What matters is that the rule is written down and the same for everybody.

### Reachability

**Reachability analysis** asks whether your code can get to the affected function at all. For Go, the tool `govulncheck` does this well: it follows the calls and reports only what is used. For other languages there are mostly commercial tools, with varying accuracy. Trivy itself does not do this. In languages where code is loaded by name at run time, "not reachable" can be wrong. So take it as a reason for a later date and not for deleting the finding.

### Protect before you repair

Sometimes there is no repair yet, or it takes days. Then reduce the risk:

- switch off the affected function with a setting,
- limit access by network or login,
- add a rule in the web application firewall,
- take away rights from the program,
- watch the logs for the known pattern of the attack.

Write such a step into the exception with an end date. It is a bridge and not a repair.

### Deadlines and numbers

A written agreement helps both sides, for example: attacked and reachable 2 days, critical and exposed 7 days, high 30 days, the rest with the regular updates. Measure:

- the average time from publication to repair in production, for each class,
- the share repaired within the deadline,
- the age of base images.

Do not measure the plain number of open findings. It depends on what the world publishes, and a new scanner can double it in a day.

The largest lever is not in the list at all: rebuild all images weekly with fresh bases, and update libraries automatically. Then most findings disappear before anybody has to judge them.

### Exercise

Order these cases and give a reason for each: (a) critical, in an image processing library of the public upload service, EPSS 0.35; (b) critical, in a compiler that is only in the build stage; (c) high, on the KEV list, in the internal wiki; (d) medium, in a test cluster.

### Solution

(a) first: hostile files come directly from the internet, and an attack is likely. (c) second: it is really attacked, and internal is no complete protection, because one stolen laptop is enough. (b) later: it is not shipped, but the build machine has secrets, so it goes away with the next update of the build image. (d) last, with the regular updates.

### Key points

- Severity says how bad, EPSS and KEV say how likely, and exposure says whether it is possible with you.
- Most holes are never attacked, so an order by severity alone wastes time.
- "Not reachable" justifies a later date and not silence.
- Regular rebuilds and updates remove more than any judging of single cases.

### Questions

Question: Why is severity alone a poor way to order vulnerabilities?
Answer: It describes the possible damage in general and knows nothing about real attacks or our use. Many critical holes are never attacked or cannot be reached with us. I add the known exploitation, the estimated chance and the exposure of the service.

Question: What is the difference between CVSS and EPSS?
Answer: CVSS rates how serious a hole is by its properties, from 0 to 10, and rarely changes. EPSS estimates the chance that it will be attacked in the next 30 days, from 0 to 1, and is recalculated daily. A high CVSS value with a tiny EPSS value is common.

Question: There is no repair for a critical hole in your public service yet. What do you do?
Answer: I reduce the risk: switch off the affected function, limit access, take away rights or add a filter rule, and watch the logs for attacks. This is recorded with an end date. In addition I check whether the package can be replaced and follow the maker's news.

Question: Which number would you show to the management?
Answer: The time until serious holes are repaired in production and the share within the agreed deadline. They show how well we react. The count of open findings mostly shows how much was published and which scanner we use.

## Signatures, digests and provenance
The scan was clean, and the image is in the registry. A week later, the cluster pulls `shop:1.4.2`. Is this the image that you scanned? Anybody with write access to the registry could have put another one under the same name. A scan says **what** is in it. It does not say **who** built it and whether it was exchanged.

### Tag and digest

A **tag** such as `1.4.2` is a label that can be moved to another image at any time. A **digest** is a hash of the content. If one byte changes, the digest changes. So `shop@sha256:4f2a...` always means the same content.

```python
import hashlib

registry = {}


def push(name, tag, content):
    digest = "sha256:" + hashlib.sha256(content).hexdigest()[:12]
    registry[digest] = content
    registry[f"{name}:{tag}"] = digest
    return digest


scanned = push("shop", "1.4.2", b"good program")
push("shop", "1.4.2", b"bad program")
print("by tag:   ", registry[registry["shop:1.4.2"]])
print("by digest:", registry[scanned])
```

Output:
```text
by tag:    b'bad program'
by digest: b'good program'
```

Scan, sign and deploy with the digest. Keep the tag for people: `shop:1.4.2@sha256:...` holds both, and then only the digest counts. Many registries can also forbid that a tag is overwritten. Switch this on.

### Signing

The tool **cosign** from the Sigstore project signs an image and stores the signature next to it in the registry. In the classic way you have a pair of keys. The private one must be kept safe for years, and this is the hard part. The newer way needs no lasting key and is called **keyless**:

1. The pipeline proves its identity with a short-lived token from the CI system: "I am the workflow `release` in the repository `shop`".
2. Sigstore issues a certificate for this identity that is valid for some minutes.
3. The image is signed with a key that exists only for this moment.
4. The event is written into a public log that nobody can change unnoticed.

```bash
IMAGE="registry.example.com/shop@$DIGEST"
cosign sign --yes "$IMAGE"

cosign verify \
  --certificate-identity-regexp '^https://git.example.com/shop/' \
  --certificate-oidc-issuer https://git.example.com \
  "$IMAGE"
```

At `verify`, the two conditions are the heart. They say **whose** signature you accept. Without them, every signature would be fine, also one by an attacker. Because the log is public, names of private repositories can become visible there. If that is a problem, use a key in a key management service or your own Sigstore installation.

### Provenance

A signature says: this identity has signed. **Provenance** says how the image came into being: from which repository, which commit, with which build steps, on which system. It is a signed statement in a standard form. The framework **SLSA** describes levels for it:

| Build level | Demand in short |
|---|---|
| 1 | there is provenance |
| 2 | it is signed by a hosted build system |
| 3 | the build is isolated, so that the build steps themselves cannot forge it |

With provenance, the cluster can ask: was this image built from our main branch, by our pipeline? An image from a developer's laptop is then refused, even if it was signed.

### Checking in the cluster

An image that nobody verifies needs no signature. An admission controller such as Kyverno or the Sigstore Policy Controller checks each new pod. This is a rule for Kyverno:

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: only-our-images
spec:
  validationFailureAction: Audit
  rules:
    - name: signed-by-release
      match:
        any:
          - resources: { kinds: [Pod] }
      verifyImages:
        - imageReferences: ["registry.example.com/shop*"]
          attestors:
            - entries:
                - keyless:
                    subject: "https://git.example.com/shop/*"
                    issuer: "https://git.example.com"
```

Start with `Audit`, which only reports, and look at the list for two weeks. Then change to `Enforce`. Plan what happens when the check itself is not reachable: if it refuses everything, no pod starts any more.

### What a signature does not say

It does not say that the content is good. Badly written code can be perfectly signed. If an attacker can change your source or your pipeline, they get a genuine signature. So the next lesson is about the pipeline itself.

### Exercise

Put these steps of a pipeline into the right order and give the reason: sign, scan, push, build, deploy by digest, create SBOM.

### Solution

Build, scan, push, create the SBOM and attach it, sign, deploy by digest. The scan comes before the push, so that a bad image never becomes available. The digest is known for sure after the push. The signature comes after all checks, so it means "has passed everything". The deployment uses the digest, so exactly the checked content runs. Some teams push to a separate registry for tests first and copy the image after the checks, which has the same effect.

### Key points

- A tag can be moved, a digest always names the same content.
- A signature proves who signed, and provenance proves how it was built.
- At verification, state exactly whose identity you accept.
- Begin with reporting only, then enforce.

### Questions

Question: Why should you deploy by digest and not by tag?
Answer: A tag can be moved to another image, by mistake or by an attacker, so the thing that runs may not be what was scanned. The digest is calculated from the content and cannot point to anything else. All nodes also get exactly the same image.

Question: What does keyless signing with cosign mean?
Answer: There is no lasting private key. The pipeline proves its identity with a short-lived token, receives a certificate for a few minutes, signs with a temporary key, and the event is recorded in a public log. So no key can be stolen or must be renewed.

Question: What is the difference between a signature and provenance?
Answer: The signature proves that a certain identity confirmed this content. Provenance describes in a signed statement how it was made: source, commit, build system and steps. With it I can demand that only images from our main branch and our pipeline run.

Question: An image has a valid signature. Can it still contain malware?
Answer: Yes. The signature only proves origin and that nothing was changed afterwards. If the source code, a library or the pipeline was manipulated, the result is signed as well. So scans, reviews and a protected pipeline are needed in addition.

## Protecting the pipeline itself
Your pipeline has more power than most employees. It can change the source, push images and deploy to production. And it runs foreign code all day: packages, build steps by strangers, scanners. For an attacker this is the best target. It has happened that a widely used build step or a security tool was changed, and thousands of pipelines ran the new version with their secrets.

### Foreign code by a moving name

```yaml
steps:
  - uses: example-org/scan-action@v2
```

`v2` is a tag in somebody else's repository. Whoever controls this repository, or steals its access, can move the tag to other code. Your next run executes it, with your secrets. The same is true for `image: scanner:latest` and for `curl https://.../install.sh | sh`.

The answer is **pinning**: name exact content.

| Instead of | Write |
|---|---|
| `uses: org/action@v2` | `uses: org/action@<commit hash of 40 characters> # v2.3.1` |
| `image: tool:1.4` | `image: tool:1.4@sha256:<digest>` |
| `npm install` | `npm ci`, which uses the lock file with checksums |
| `pip install -r requirements.txt` | the same with `--require-hashes` |
| script from the internet | download, check the checksum, then run |

This check finds steps that are not pinned:

```python
import re

WORKFLOW = """
- uses: example-org/checkout@0123456789abcdef0123456789abcdef01234567
- uses: example-org/scan-action@v2
- uses: ./local/deploy
- uses: example-org/notify@main
"""

for reference in re.findall(r"uses: (\S+)", WORKFLOW):
    if reference.startswith("./"):
        continue
    name, _, version = reference.partition("@")
    if not re.fullmatch(r"[0-9a-f]{40}", version):
        print("not pinned:", name, "at", version)
```

Output:
```text
not pinned: example-org/scan-action at v2
not pinned: example-org/notify at main
```

Pinning has a price: you get no repairs automatically. So let an update tool open pull requests with the new hash, wait a few days with new versions, and read what changed. And be aware that a pinned step can load further code when it runs.

### Few rights

- Give the job's own token only what it needs. In GitHub Actions: `permissions: contents: read` at the top, and more only for single jobs.
- Separate the work. The job that runs tests and installs packages has **no** secrets. The job that pushes and deploys runs no foreign code.
- Use short-lived identities (OIDC) for the cloud instead of fixed keys.
- Never give secrets to runs for pull requests from forks.
- Protect production by an approval, and allow it only from the main branch.

A scanner needs to read the image and nothing else. So run it in a job without a deployment key. Then even a scanner that was taken over can steal little.

### Clean machines

If a job runs on a machine that was used before, something can remain: files, processes, a changed cache. Use machines that exist for one job only. Be careful with caches: a run for a pull request must not be able to write a cache that the release build reads later.

### Who may change the pipeline?

The pipeline files are code with great power. Demand a review by certain people for changes in this folder, for example with a CODEOWNERS file. Demand reviews for the main branch in general, also for administrators. Watch for new secrets and new outside steps.

### If it happens anyway

You read: "The step `scan-action` was manipulated between Tuesday and Thursday."

1. Find out which of your pipelines ran it in this time, and with which hash.
2. Treat every secret that these jobs could read as stolen. Replace them, the most powerful first.
3. Look for use: registry, cloud, repository. Were packages or tags published?
4. Check or rebuild what was built in this time, from a known commit on a clean system.
5. Pin the step or replace it, and lower the rights of the job.

If your jobs had few rights and the steps were pinned, step 1 ends with "none", and you can go home.

### Exercise

Find four risks in this job:

```yaml
on: pull_request_target
permissions: write-all
jobs:
  build:
    runs-on: self-hosted
    steps:
      - uses: actions/checkout@v5
        with:
          ref: ${{ github.event.pull_request.head.sha }}
      - run: npm install && npm test
      - uses: example-org/scan@main
        env:
          CLOUD_KEY: ${{ secrets.CLOUD_KEY }}
```

### Solution

1. `pull_request_target` runs with the secrets of your project, and the checkout takes the code of the stranger. `npm install` executes this code. So any stranger can take the secrets. Use `pull_request` for tests.
2. `write-all` gives the job rights to change everything in the repository.
3. The runner is your own machine and is used again, so foreign code can stay there.
4. The scan step follows a moving branch and receives a cloud key that it does not need. Pin it and remove the key.

### Key points

- The pipeline runs foreign code with your secrets, so it needs protection like production.
- Pin steps, images and packages to exact content, and update them with review.
- Separate jobs with foreign code from jobs with secrets.
- After an attack, replace all secrets the affected jobs could read.

### Questions

Question: Why should a pipeline use a full commit hash instead of a version tag for foreign steps?
Answer: A tag can be moved to other content, so whoever takes over the project can run new code in our pipeline with our secrets. A hash names exact content that cannot change. I add the version as a comment and let a tool propose updates.

Question: A scanner that you use in the pipeline was manipulated last week. What do you do?
Answer: I find all runs with the affected version and list the secrets that these jobs could read. These are replaced at once, beginning with the most powerful. Then I look for misuse and rebuild what was made in this time on a clean system. Afterwards I pin the tool and take unneeded rights away from it.

Question: How do you limit the damage of a poisoned npm package during the build?
Answer: The job that installs packages and runs tests has no secrets and only read rights, runs on a fresh machine and has limited network access if possible. Publishing happens in a separate job that takes the finished result. A lock file with checksums and a short waiting time for new versions lower the chance.

Question: What is wrong with curl piped into sh in a pipeline?
Answer: The content can change at any time and runs unchecked with the rights of the job. Even an interrupted download can execute half a script. I download a fixed version, compare its checksum or signature and only then run it, or I use an image with a digest.
