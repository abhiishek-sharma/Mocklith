---
title: In depth
level: advanced
---

## Running notebooks as jobs
You can run a notebook without opening it. `jupyter nbconvert --execute` starts a new kernel, runs all cells in order and saves the results. The tool papermill also passes in parameters: it adds a cell with your values after the one tagged `parameters`, so one notebook can make a report for each region. A failed cell stops the run with an error code, and the copy that papermill saves shows where it failed. This suits reports. It is a weak base for important pipelines, because tests, reviews, logs and reuse are harder. A good compromise is a thin notebook that calls tested modules. Pin package versions, or last year's notebook may no longer run.

```bash
jupyter nbconvert --to notebook --execute report.ipynb --output report-done.ipynb

papermill report.ipynb out/report-north.ipynb -p region north -p month 2026-03
```

### Key points

- It suits a report where the charts and text are the result.

### Questions

Question: When is a scheduled notebook a reasonable choice, and when should the code be a normal program?
Answer: It suits a report where the charts and text are the result. Logic that other systems depend on should be in modules with tests, and a notebook can call them if needed.

## Notebooks in Git without leaks
A notebook file is JSON that holds code, run numbers and all outputs, including pictures. So running it again without any change in the code gives a large diff, and merge conflicts can break the file. The outputs are also a leak risk: a table preview can hold customer data, and a printed setting can hold a password. Deleting it later does not remove it from the Git history. Clear outputs before each commit, ideally with an automatic hook, and read secrets from environment variables. Tools such as jupytext keep a plain text copy that is easy to review. A shared notebook server runs any code its users type, so never leave one open without a login.

```bash
jupyter nbconvert --clear-output --inplace analysis.ipynb
git add analysis.ipynb
git diff --staged --stat
```

### Key points

- Outputs can hold private data or secrets, which then stay in the Git history.

### Questions

Question: Why should you clear the outputs of a notebook before you commit it?
Answer: Outputs can hold private data or secrets, which then stay in the Git history. They also make diffs large and hard to review, even when the code did not change.
