---
title: The basics
level: basic
---

## Static analysis reads code without running it
SonarQube reads your source code and compares it with rules. This is static analysis: the program is not started. It finds things such as a value that can be null when you use it, a password written in the code, a condition that is always true, or a function that is too complex to understand. A scanner runs in your pipeline and sends the result to a server, which shows issues and their history. It does not know what your program is meant to do. So it cannot tell you that a price is calculated wrongly. It works together with tests and code review and does not replace them. The same rules in the editor show problems even before you commit.

```properties
# sonar-project.properties
sonar.projectKey=shop-api
sonar.sources=src
sonar.tests=tests
sonar.python.version=3.13
```

### Key points

- Static analysis only checks code against general rules.

### Questions

Question: Your project has no open SonarQube issues. Why can it still have serious bugs?
Answer: Static analysis only checks code against general rules. It does not know the intended behavior, so wrong business logic, missing features and many runtime problems need tests and review.

## Rules, quality profiles and quality gates
Two terms sound alike but answer different questions. A quality profile is the set of rules that is active for a language: what do we look for? A quality gate is a list of conditions for the result: is this good enough to go on? Typical conditions are no new serious issues and enough test coverage on new code. The gate gives a clear pass or fail that a pipeline can use. Start with the built-in profile and gate and change them only for a reason. If you switch on every rule, developers get hundreds of small remarks, stop reading them, and miss the important one.

```bash
sonar-scanner \
  -Dsonar.host.url="$SONAR_HOST_URL" \
  -Dsonar.token="$SONAR_TOKEN" \
  -Dsonar.qualitygate.wait=true
```

### Key points

- The profile decides which rules are checked.

### Questions

Question: What is the difference between a quality profile and a quality gate?
Answer: The profile decides which rules are checked. The gate decides whether the measured result passes, for example no new serious issues and enough coverage on new code.
