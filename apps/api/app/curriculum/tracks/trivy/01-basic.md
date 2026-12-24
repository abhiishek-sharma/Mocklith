---
title: The basics
level: basic
---

## What an image scan looks at
Most of what you ship is not your code. A container image has a system with packages, and your application brings libraries, which bring more libraries. Trivy lists all of these with their versions and compares the list with databases of known security holes, called CVEs. It looks at packages from the system and at files such as `package-lock.json`. It only finds problems that are already known and published. It does not test your own code for mistakes. The result also changes over time: an image that was clean last month can have ten findings today, because new holes were published, although nothing in the image changed.

```bash
trivy image registry.example.com/shop:1.4.2
trivy fs --scanners vuln .
```

### Key points

- The image did not change, but the list of known vulnerabilities did.

### Questions

Question: An image passed the scan when you built it. Why should you scan the same image again a month later?
Answer: The image did not change, but the list of known vulnerabilities did. New ones are published all the time, so an old image that is still running can now contain known holes.

## Reading the report
A first scan can show two hundred findings, and reading them from top to bottom does not help. For each one, look at three things: the severity, the package, and whether a fixed version exists. Then fix in groups. A newer base image often removes most system findings at once. Updating one direct library can fix several indirect ones. A smaller base image, for example one without a shell and package manager, has fewer packages and so fewer findings. Remember that severity describes the hole in general, not your use of it. A critical hole in a part that you never start can matter less than a medium one in your public login page.

```bash
trivy image --severity HIGH,CRITICAL --ignore-unfixed \
  registry.example.com/shop:1.4.2
```

### Key points

- Update the base image and build again, because most findings often come from its system packages.

### Questions

Question: Your scan lists 200 problems. What is usually the fastest first step?
Answer: Update the base image and build again, because most findings often come from its system packages. Then look at the rest that have a fix, starting with those in parts that are reachable from outside.
