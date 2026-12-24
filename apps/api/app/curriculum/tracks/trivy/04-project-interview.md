---
title: Project and interview preparation
level: advanced
---

## Project: from a neglected image to a proven release
You take a small service with a poor Dockerfile, scan it, repair it in groups, add a gate and an SBOM, and measure the difference. You need Docker and Trivy. The numbers on your machine will be different from those in the text, because the databases change daily. The direction will be the same.

### Step 1: the starting point

```dockerfile
FROM node:20
COPY . /app
WORKDIR /app
RUN npm install
EXPOSE 22 3000
CMD npm start
```

```json
{
  "name": "shop",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "start": "node server.js" },
  "dependencies": { "express": "4.17.1" }
}
```

```javascript
import http from "node:http";

const server = http.createServer((request, response) => {
  response.end("ok\n");
});

server.listen(0, () => {
  console.log("ready");
  server.close();
});
```

Output:
```text
ready
```

The program here listens on a free port and stops at once, so that you can test it alone. In the project, replace the last lines by `server.listen(3000)`. Build the image as `shop:before`, and save the first result:

```bash
docker build -t shop:before .
trivy image --format json --output before.json shop:before
trivy convert --format table --severity HIGH,CRITICAL before.json | less
trivy config .
```

### Step 2: understand before you repair

Write three numbers down: findings in system packages, findings in libraries, findings in the Dockerfile. This program counts the first two from the JSON file. Here it has a small example built in:

```python
from collections import Counter

REPORT = {
    "Results": [
        {
            "Class": "os-pkgs",
            "Vulnerabilities": [
                {"Severity": "HIGH", "FixedVersion": "1.2"},
                {"Severity": "LOW"},
            ],
        },
        {
            "Class": "lang-pkgs",
            "Vulnerabilities": [{"Severity": "HIGH", "FixedVersion": "4.21.2"}],
        },
        {"Class": "secret"},
    ]
}

counts = Counter()
for result in REPORT["Results"]:
    for found in result.get("Vulnerabilities") or []:
        repair = "repair exists" if found.get("FixedVersion") else "no repair"
        counts[result["Class"], repair] += 1
for (group, repair), number in sorted(counts.items()):
    print(f"{group}: {number} ({repair})")
```

Output:
```text
lang-pkgs: 1 (repair exists)
os-pkgs: 1 (no repair)
os-pkgs: 1 (repair exists)
```

You will see that the full `node` image brings hundreds of system findings, from compilers and tools that the service never uses.

### Step 3: a new Dockerfile

```dockerfile
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./

FROM gcr.io/distroless/nodejs24-debian12:nonroot
WORKDIR /app
COPY --from=build /app /app
EXPOSE 3000
CMD ["server.js"]
```

Create the lock file first with `npm install`, and update `express` to the newest 4.x version. The second stage has no shell, no package manager and no root user. Its start program is already `node`, so `CMD` names only the file. Add a `.dockerignore` with `node_modules`, `.git` and `.env`.

Scan again as `after.json` and compare your three numbers. Typically the system findings fall from hundreds to a handful. Check also that the program still works. A clean image with a broken service is no progress.

### Step 4: the gate and the evidence

```bash
#!/usr/bin/env bash
set -euo pipefail
NAME="registry.example.com/shop"
TAG="$NAME:$GIT_COMMIT"

docker build --pull -t "$TAG" .
trivy image --scanners vuln,secret --severity HIGH,CRITICAL \
  --ignore-unfixed --exit-code 1 "$TAG"
docker push "$TAG"

DIGEST=$(docker inspect --format '{{index .RepoDigests 0}}' "$TAG")
trivy image --format cyclonedx --output sbom.cdx.json "$DIGEST"
cosign sign --yes "$DIGEST"
cosign attest --yes --type cyclonedx --predicate sbom.cdx.json "$DIGEST"
echo "deploy $DIGEST"
```

`set -e` stops the script at the first error, so nothing is pushed after a failed scan. `RepoDigests` exists only after the push. From this line on, only the digest is used. If you have no registry, leave out the push and the signature, and make the SBOM from the local tag.

### Step 5: the night run

Add a scheduled job that scans the SBOM of the released version every night with `trivy sbom` and creates a task for new critical findings with a repair. This job needs no image and no rights in the registry.

### Exercise

Your new image has one HIGH finding left with a repair, in a library that `express` brings. `express` is at the newest 4.x version. Which two ways do you have, and how do you prove success?

### Solution

First, `npm audit fix` or `npm update <package>`: if the range in `express` allows the repaired version, only the lock file changes. Second, an entry under `overrides` in `package.json` with the repaired version and a comment in the pull request. Prove it with `npm ls <package>`, which shows the installed version, with the tests of the service, and with a new scan of the image and not only of the folder.

### Key points

- Measure before and after with the same options.
- Smaller base, several stages, no root: this removes most findings.
- Scan before the push, and use only the digest after it.
- Check that the service still works.

### Questions

Question: Your image had 400 findings and now has 5. How did you do it?
Answer: I moved to a build with several stages and a minimal base image without shell and tools, so most system packages disappeared. Then I updated the direct libraries with a lock file. The remaining ones were judged individually and recorded with a reason and a date.

Question: Why do you create the SBOM from the digest and not from the tag?
Answer: The tag could be moved between two steps. The digest names exactly the content that was scanned, pushed and signed. So the list, the signature and the running image demonstrably belong together.

Question: What is difficult about distroless images in daily work?
Answer: There is no shell and no package manager, so you cannot simply look around inside. I use kubectl debug with a temporary container, good logs and metrics, or a debug variant of the image in a test environment.

## Quick review and tricky questions
Questions about scanning come up in interviews for DevOps, platform and security roles. What counts is judgment: what does a finding mean, and what do you do on Monday morning? Repeat the terms first.

### Terms

| Term | In one sentence |
|---|---|
| CVE | number of a published hole |
| CVSS | how serious it is in general, 0 to 10 |
| EPSS | estimated chance of an attack in the next 30 days |
| KEV | list of holes that are known to be attacked |
| SBOM | list of all parts of a release |
| VEX | statement whether a product is affected by a hole |
| purl | exact name of a package with kind and version |
| Digest | hash that names exact content |
| Provenance | signed statement how something was built |
| SLSA | levels for the trust in a build |
| SARIF | common format for results of analysis tools |

### Commands to know by heart

```bash
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 IMAGE
trivy fs --scanners vuln,secret,misconfig .
trivy config ./infrastructure
trivy image --format cyclonedx --output sbom.json IMAGE
trivy sbom sbom.json
trivy k8s --report summary
```

### Tricky cases

**"Zero findings, so we are safe?"** It means: no known hole in recognized packages today. Name what is missing: own code, unknown holes, settings, rights.

**"A CVE is in the kernel headers of the image."** A container uses the kernel of the host. The headers are only files for compiling. Update the host for kernel holes, and remove build tools from the image.

**"We scan at build time. Why again?"** The image stands still, the knowledge grows.

**"Can Trivy repair?"** It names the repaired version. The repair is a new build with new versions, and this must go through your tests.

**"Alpine has fewer findings than Debian. Is it safer?"** Fewer packages mean less to attack, and this is real. But part of the difference comes from the way the makers publish: Alpine lists only holes with a repair. Compare what is contained, not only the number.

**"The scanner finds a hole in the test part of a library."** It is in the package but never loaded. A candidate for an exception with a reason, or for an update when it is convenient.

**"Trivy or Grype?"** Both scan images and folders for known holes and are free. Trivy also has settings, secrets, licenses and Kubernetes in one tool. Grype concentrates on vulnerabilities and works together with Syft, which creates SBOMs. The choice matters less than the process around it: gate, exceptions, deadlines, updates.

### A good answer has three parts

When you are asked "what do you do with this finding?", answer: (1) **Is it relevant?** Package, use, exposure, known attacks. (2) **What is the repair?** Base image, library, forced version, protection until then. (3) **How do we prevent it?** Regular updates, smaller images, a rule in the pipeline. Many candidates give only the second part.

### Exercise

Explain to a developer in three or four sentences why their pull request is red because of a library that they have never heard of, and what they should do.

### Solution

"Your direct package `webframe` brings `tinyparser` with it, and a serious hole was published for the version in our lock file. Your change is not the cause, but there is a repaired version. Run `npm update tinyparser`, let the tests run and add the changed lock file. If this does not work because `webframe` demands the old version, tell us, and we will look at a forced version or an exception with a date together."

### Key points

- Know the short terms and what they do not say.
- Zero findings is a statement about known holes in recognized packages.
- Kernel holes are repaired on the host.
- Answer in three parts: relevance, repair, prevention.

### Questions

Question: How would you explain the difference between SBOM, vulnerability report and VEX?
Answer: The SBOM says what is inside a release. The vulnerability report compares this list with known holes on a certain day. VEX says for single holes whether the product is really affected and why. They build on each other.

Question: The scan reports a hole in the Linux kernel headers of your image. What do you do?
Answer: The running kernel belongs to the host, so the image is not affected by this. I look at why headers are in it: usually compilers were left behind. A multi-stage build removes them. For the kernel itself I check the state of the hosts.

Question: How do you keep the number of findings low without judging each one?
Answer: With routine: small base images, weekly rebuilds with fresh bases, automatic pull requests for libraries and good tests, so that updates can be merged without fear. Then only a few cases are left that need a decision.

Question: What would you improve first in a company that has no scanning at all?
Answer: I scan the running images once, to know the state, and group the results by base image. Then I offer a few maintained base images and automatic updates. A gate for new serious findings comes after that, and blocking old problems comes last.

## Longer scenarios with full answers
Try to answer aloud before you read. Say first what you would find out, then what you would do today, and then what should change for good.

### Scenario 1: the Friday announcement

*"It is 17:30. A critical hole in a very common library is in the news, and attacks are running. You are on call."*

**The first 30 minutes:** read the advisory of the makers, not only the news. Which versions, under which condition, is there a repair or a setting that protects? Search the SBOMs or the reports of the cluster scan for the package. Make a table: service, version, open to the internet, owner.

**The first evening:** protect the exposed ones first. If there is a safe setting or a filter rule, set it now. Build new versions with the repaired library, test the most important paths, deploy. Look in the logs for the known pattern since the first reported attacks. A repair does not remove an attacker who is already inside.

**Communication:** one person writes, every hour, briefly: what we know, what is protected, what comes next. Others need quiet to work.

**Afterwards:** what took long? If finding the affected services needed three hours, SBOMs or a cluster scan are the next project.

### Scenario 2: 12,000 findings

*"We introduced Trivy, and the first report has 12,000 findings. The teams are in despair."*

Do not send the list. Group it. By image: a few base images are behind most entries. Build new versions of these, together with the platform team. By status: remove from view what has no repair. Then look at what is left by exposure and known attacks. For the teams there should be a short list of actions with dates.

In parallel, stop the growth: a gate that allows no new serious findings. After some weeks, show the course. Measure the time until repair and not the sum. The rest is worked off by regular updates.

### Scenario 3: the scanner blocks an emergency repair

*"Production is down. The repair is ready, but the pipeline refuses it because of a critical CVE that was published this morning."*

Ask one question: is the hole also in the version that is running now? If yes, the repair does not make security worse, and holding it back makes the outage longer. So use the agreed emergency way: a named person allows an exception for this CVE with an end in two days, the release goes out, a task is created. If the pipeline has no such way, that is the real defect. Afterwards change the rule: pull requests stop only for findings that they bring themselves.

### Scenario 4: does our image come from us?

*"An unknown image is running in the production cluster. How did it get there, and how do you prevent this?"*

First find out: which workload, who created it (the audit log of the cluster shows this), from which registry. Isolate it with a network rule and keep a copy for the investigation before you delete it. If it is an attack, treat the rights of the creator as stolen.

Prevention in layers: only the delivery system may write in production, people only in emergencies. An admission rule allows only the company's own registry and demands a signature from the release pipeline. Deployments name a digest. Alerts for new images that do not fit. Begin with reporting, clean up what is found, and then enforce.

### Scenario 5: design it

*"Plan the protection of the supply chain for 50 teams that build containers."*

1. **Bases:** five maintained images, rebuilt weekly, small and without root. The platform team is responsible.
2. **Updates:** automatic pull requests for libraries and base images. Security repairs at once, others weekly with a waiting time.
3. **Pipeline template:** test without secrets, build, scan with a gate, push, SBOM, signature. Foreign steps pinned to a hash. Teams include the template with a few lines.
4. **Exceptions:** a file in the repository with reason, owner and end, and a check for these fields.
5. **Cluster:** operator for continuous scans, admission rule for origin and signature.
6. **Deadlines:** agreed by exposure and known attacks, visible for each team.
7. **Emergency:** a written plan, one search over all SBOMs, a practice twice a year.
8. **Order:** bases and updates first, because they help everybody at once. Blocking comes last.

Say what it costs: a small team that maintains the bases and the template permanently. Without it, everything is outdated after a year.

### Exercise

*"A customer sends a scan report of our product with 35 findings and demands a statement by tomorrow."* Describe your procedure.

### Solution

Check first which version was scanned and with which tool; maybe it is an old release. Scan the same version yourself and compare. Then sort the 35 into three groups: repaired in the current version, not affected with a reason, affected with a date for the repair. Check the reasons for "not affected" with a developer; a wrong statement is worse than an open one. Send a short table with these three groups, name the version to update to, and add a VEX file if the customer can use it. For the future: deliver an SBOM and a VEX file with each release, so that most of these questions never arise.

### Key points

- In an emergency: find, protect the exposed ones, repair, look for traces, communicate.
- Turn thousands of findings into a few actions with owners.
- An urgent repair must not fail because of a hole that is running anyway.
- Bases and automatic updates come before blocking.

### Questions

Question: What do you do in the first hour after a critical hole in a common library becomes known?
Answer: I read the original advisory for versions and conditions and search SBOMs and cluster reports for the package. From this I make a list with exposure and owners. The exposed services get an immediate protection or update first, and somebody informs the others regularly.

Question: After the repair of an attacked hole, is the case closed?
Answer: No. The attacker may have come in before the repair and left an access behind. I look through logs for the known pattern since the first attacks, check for unusual accounts, processes and connections, and replace secrets if there are signs.

Question: How do you get teams to accept a security gate?
Answer: It must stop rarely and for good reasons: only new, serious, repairable findings, with a clear hint for the repair. There must be a quick way for exceptions. I introduce it first as a report only and take away work with maintained base images and automatic updates.

Question: In which order would you build supply chain protection?
Answer: First an overview of what runs, then maintained base images and automatic updates, because they remove the most risk for the least work. After that a pipeline template with scan, SBOM and signature, and finally enforcement in the cluster. Enforcing first would only create outages and resistance.
