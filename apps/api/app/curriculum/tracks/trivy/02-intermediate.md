---
title: Going further
level: intermediate
---

## Stop the pipeline for the right reasons
By default, Trivy reports problems but ends with exit code 0, so the pipeline goes on. With `--exit-code 1` it fails. If you fail for every finding, nobody can release, and people soon turn the check off. A useful rule blocks only serious problems that have a fix, because those can be acted on today. Report the others without blocking. For an accepted risk, write an exception with a reason and an end date, so that it comes back for a new decision. Remember that a new CVE can break the build of a small text change. Many teams therefore block on pull requests and also scan running images on a schedule, which creates tasks instead of stopping releases.

```yaml
# .trivyignore.yaml, used with: trivy image --ignorefile .trivyignore.yaml ...
vulnerabilities:
  - id: CVE-2099-0001
    statement: The affected command is never started in our image
    expired_at: 2027-03-31
```

### Key points

- The reason can stop being true, for example when a fix appears or the code is used in a new way.

### Questions

Question: Why is an exception with an end date better than one without?
Answer: The reason can stop being true, for example when a fix appears or the code is used in a new way. An end date brings the finding back, so somebody must decide again instead of forgetting it.

## Configuration mistakes and leaked secrets
Known holes in packages are only one kind of risk. Trivy can also check configuration files such as Dockerfiles, Kubernetes manifests and Terraform. It finds a container that runs as root, a storage bucket open to everyone or a database without encryption. It can also search for secrets, such as private keys left in the code or in an image. A secret in an early image layer stays there even when a later layer deletes the file, because each layer is stored separately. If a secret is found, replace it first. Removing it from the file comes second. Checks on files see only what is written there, not what somebody changed by hand in the cloud.

```bash
trivy config ./infrastructure
trivy fs --scanners secret,misconfig .
trivy image --scanners secret registry.example.com/shop:1.4.2
```

### Key points

- Each step makes a layer, and the later one only hides the file.

### Questions

Question: A Dockerfile copies a key in one step and deletes it in the next. Why is the key still in the image?
Answer: Each step makes a layer, and the later one only hides the file. The earlier layer with the key is still part of the image, so anyone who can download it can read the key. Use a build secret instead.
