---
title: Going further
level: intermediate
---

## Focus on new code
An old project may show thousands of issues on the first day. Nobody can fix them all, and a gate on the whole project would block every release. The practical answer is to put the conditions on new code: everything that changed since a chosen point, such as the last version or the main branch. Every change must be clean, and old code improves when you work on it for another reason. You choose the definition of new code to fit how you release. A period of 30 days is simple, but an issue that is 31 days old stops counting as new without being fixed. Comparing with a branch or version avoids that.

### Key points

- Put the gate on new code only, so each change must be clean while old issues do not block anyone.

### Questions

Question: You add SonarQube to a ten year old project with 8,000 issues. How do you start without stopping all work?
Answer: Put the gate on new code only, so each change must be clean while old issues do not block anyone. Old code gets better when it is changed, and you plan separate work only for the serious old risks.

## Coverage comes from your tests
SonarQube does not run your tests. Your test tool runs them and writes a coverage report, and the scanner reads that file. So "0 percent coverage" usually means that the report was not found, was in the wrong format or has paths that do not match the source. Run the tests before the scanner in the pipeline. Coverage tells you which lines ran during tests, not whether the tests checked anything. A test without a single assertion raises coverage and proves nothing. Use the number to find code that no test touches. Do not use it as the only sign of quality, or people will write tests for the number.

```bash
pytest --cov=src --cov-report=xml:coverage.xml
sonar-scanner -Dsonar.python.coverage.reportPaths=coverage.xml
```

### Key points

- Whether the coverage report exists and the scanner reads it: the order of steps, the setting with its path, the format, and file paths inside the report that match the source folder.

### Questions

Question: Your tests pass, but SonarQube shows zero coverage. What do you check first?
Answer: Whether the coverage report exists and the scanner reads it: the order of steps, the setting with its path, the format, and file paths inside the report that match the source folder.
