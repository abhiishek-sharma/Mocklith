---
title: Trivy and supply chain checks
group: devops
summary: Scan images, code and configuration for known problems, and prove where your builds come from.
aliases: Trivy, SBOM, container scanning, supply chain security, Sigstore, Grype
---

# Basic

## What an image scan looks at
Most of what you ship is not your code. A container image has a system with packages, and your application brings libraries, which bring more libraries. Trivy lists all of these with their versions and compares the list with databases of known security holes, called CVEs. It looks at packages from the system and at files such as `package-lock.json`. It only finds problems that are already known and published. It does not test your own code for mistakes. The result also changes over time: an image that was clean last month can have ten findings today, because new holes were published, although nothing in the image changed.

```bash
trivy image registry.example.com/shop:1.4.2
trivy fs --scanners vuln .
```

Question: An image passed the scan when you built it. Why should you scan the same image again a month later?
Answer: The image did not change, but the list of known vulnerabilities did. New ones are published all the time, so an old image that is still running can now contain known holes.

## Reading the report
A first scan can show two hundred findings, and reading them from top to bottom does not help. For each one, look at three things: the severity, the package, and whether a fixed version exists. Then fix in groups. A newer base image often removes most system findings at once. Updating one direct library can fix several indirect ones. A smaller base image, for example one without a shell and package manager, has fewer packages and so fewer findings. Remember that severity describes the hole in general, not your use of it. A critical hole in a part that you never start can matter less than a medium one in your public login page.

```bash
trivy image --severity HIGH,CRITICAL --ignore-unfixed \
  registry.example.com/shop:1.4.2
```

Question: Your scan lists 200 problems. What is usually the fastest first step?
Answer: Update the base image and build again, because most findings often come from its system packages. Then look at the rest that have a fix, starting with those in parts that are reachable from outside.

# Intermediate

## Stop the pipeline for the right reasons
By default, Trivy reports problems but ends with exit code 0, so the pipeline goes on. With `--exit-code 1` it fails. If you fail for every finding, nobody can release, and people soon turn the check off. A useful rule blocks only serious problems that have a fix, because those can be acted on today. Report the others without blocking. For an accepted risk, write an exception with a reason and an end date, so that it comes back for a new decision. Remember that a new CVE can break the build of a small text change. Many teams therefore block on pull requests and also scan running images on a schedule, which creates tasks instead of stopping releases.

```yaml
# .trivyignore.yaml, used with: trivy image --ignorefile .trivyignore.yaml ...
vulnerabilities:
  - id: CVE-2099-0001
    statement: The affected command is never started in our image
    expired_at: 2027-03-31
```

Question: Why is an exception with an end date better than one without?
Answer: The reason can stop being true, for example when a fix appears or the code is used in a new way. An end date brings the finding back, so somebody must decide again instead of forgetting it.

## Configuration mistakes and leaked secrets
Known holes in packages are only one kind of risk. Trivy can also check configuration files such as Dockerfiles, Kubernetes manifests and Terraform. It finds a container that runs as root, a storage bucket open to everyone or a database without encryption. It can also search for secrets, such as private keys left in the code or in an image. A secret in an early image layer stays there even when a later layer deletes the file, because each layer is stored separately. If a secret is found, replace it first. Removing it from the file comes second. Checks on files see only what is written there, not what somebody changed by hand in the cloud.

```bash
trivy config ./infrastructure
trivy fs --scanners secret,misconfig .
trivy image --scanners secret registry.example.com/shop:1.4.2
```

Question: A Dockerfile copies a key in one step and deletes it in the next. Why is the key still in the image?
Answer: Each step makes a layer, and the later one only hides the file. The earlier layer with the key is still part of the image, so anyone who can download it can read the key. Use a build secret instead.

# Advanced

## Lists of contents and real risk
An SBOM, or software bill of materials, is a list of all components in a build, in a standard format such as CycloneDX or SPDX. Create it at build time and keep it with the image. When a new serious hole is announced, you search your SBOMs and know in minutes which releases contain the library. Without them you must scan or guess. The next step is deciding what is urgent. Severity alone is weak. Ask whether attackers already use the hole, whether your code calls the affected part, and whether the service is open to the internet. A VEX document records such a decision in a form that scanners read, for example "not affected, because this code is never called". It is only as honest as the check behind it.

```bash
trivy image --format cyclonedx --output shop.cdx.json \
  registry.example.com/shop:1.4.2
trivy sbom shop.cdx.json
```

Question: A serious hole in a common library is announced. How do stored SBOMs help you in the first hour?
Answer: You can search them for the library and its version and get a list of affected releases at once. Then you use your time on the exposed ones instead of finding out what you ship.

## Signatures, provenance and the pipeline itself
A scan says what is in an image. It does not say who built it. An attacker who can write to your registry could replace a tag with a different image. So refer to images by digest, which is a hash of the content, and sign them after the build. The cluster can then refuse images without a valid signature. Provenance goes further: it is a signed statement of which source and which pipeline made the image. The pipeline is a target too. It runs outside code with access to your secrets. Pin third-party steps and tools, scanners included, to a full commit hash or digest instead of a tag, because a tag can be moved. Give each job only the rights it needs.

```bash
IMAGE="registry.example.com/shop@$DIGEST"
cosign sign --yes "$IMAGE"
cosign verify \
  --certificate-identity-regexp '^https://git.example.com/shop/' \
  --certificate-oidc-issuer https://git.example.com \
  "$IMAGE"
```

Question: Why should a pipeline use a digest or full commit hash for third-party tools instead of a version tag?
Answer: A tag can be moved to other content, so an attacker who takes over the project can run new code in your pipeline with your secrets. A hash names exact content that cannot change under the same name.
