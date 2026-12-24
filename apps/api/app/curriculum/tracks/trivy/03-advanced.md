---
title: In depth
level: advanced
---

## Lists of contents and real risk
An SBOM, or software bill of materials, is a list of all components in a build, in a standard format such as CycloneDX or SPDX. Create it at build time and keep it with the image. When a new serious hole is announced, you search your SBOMs and know in minutes which releases contain the library. Without them you must scan or guess. The next step is deciding what is urgent. Severity alone is weak. Ask whether attackers already use the hole, whether your code calls the affected part, and whether the service is open to the internet. A VEX document records such a decision in a form that scanners read, for example "not affected, because this code is never called". It is only as honest as the check behind it.

```bash
trivy image --format cyclonedx --output shop.cdx.json \
  registry.example.com/shop:1.4.2
trivy sbom shop.cdx.json
```

### Key points

- You can search them for the library and its version and get a list of affected releases at once.

### Questions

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

### Key points

- A tag can be moved to other content, so an attacker who takes over the project can run new code in your pipeline with your secrets.

### Questions

Question: Why should a pipeline use a digest or full commit hash for third-party tools instead of a version tag?
Answer: A tag can be moved to other content, so an attacker who takes over the project can run new code in your pipeline with your secrets. A hash names exact content that cannot change under the same name.
