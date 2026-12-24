---
title: Going further
level: intermediate
---

## Rules that decide when a job runs
`rules` is a list that GitLab reads from top to bottom, and the first rule that matches decides. If no rule matches, the job is not added to the pipeline. Once you add merge request pipelines, one push can start two pipelines, one for the branch and one for the merge request. A `workflow` block with its own rules prevents that by deciding which pipelines exist at all. Another trap is a manual job. With `rules`, a manual job blocks the pipeline until someone starts it, unless you set `allow_failure: true`. Pipelines for tags also need a matching rule, or they silently never start.

```yaml
workflow:
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS
      when: never
    - if: $CI_COMMIT_BRANCH
    - if: $CI_COMMIT_TAG

lint-docs:
  script: ./scripts/lint-docs.sh
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      changes: ["docs/**/*"]
```

### Key points

- GitLab creates one pipeline for the branch and one for the merge request because the jobs match both.

### Questions

Question: Every push to a branch with an open merge request starts two pipelines. Why, and how do you stop it?
Answer: GitLab creates one pipeline for the branch and one for the merge request because the jobs match both. Add workflow rules that allow merge request pipelines and skip branch pipelines when a merge request is open.

## Passing results with artifacts, saving time with cache
Artifacts are the output of a job. GitLab stores them, and jobs in later stages download them by default. Use them for built files and test reports. A cache keeps downloaded packages to speed up later runs. It is best effort: another runner may not have it, so a job must still work when the cache is empty. Tie the cache key to the lock file, so it changes when the packages change. Set `expire_in` on artifacts, otherwise storage fills up. A job that needs no artifacts can set `dependencies: []` to skip the downloads and start sooner.

```yaml
build-site:
  stage: build
  image: node:24-slim
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
  script:
    - npm ci --cache .npm
    - npm run build
  artifacts:
    paths: [dist/]
    expire_in: 1 week
```

### Key points

- A cache is best effort and may be empty or old, for example when another runner takes the job.

### Questions

Question: A deploy job reads the built files from the cache, and it sometimes fails because they are missing. What is wrong with this design?
Answer: A cache is best effort and may be empty or old, for example when another runner takes the job. Built files are a result, so save them as artifacts, which GitLab stores and hands to later jobs.

## Faster pipelines with needs
Stages make every job wait for the slowest job of the stage before. The `needs` keyword connects a job to exactly the jobs it depends on, so it can start as soon as those finish. The pipeline then becomes a graph instead of a row of steps. A job with `needs` downloads artifacts only from the jobs it lists, so a missing entry often shows up as a missing file. An empty list, `needs: []`, lets a job start at once. Before you add `needs` everywhere, look for the longest chain in the pipeline. Only a shorter chain makes the whole pipeline faster.

```yaml
stages: [build, test, deploy]

build-api: { stage: build, script: ./build.sh api }
build-web: { stage: build, script: ./build.sh web }
lint: { stage: test, script: ./lint.sh, needs: [] }

test-api:
  stage: test
  needs: [build-api]
  script: ./test.sh api

deploy-api:
  stage: deploy
  needs: [test-api]
  script: ./deploy.sh api
```

### Key points

- A job with needs downloads artifacts only from the jobs in that list, while without needs it gets them from all earlier stages.

### Questions

Question: After you added needs to a job, it can no longer find a file that another job built. Why?
Answer: A job with needs downloads artifacts only from the jobs in that list, while without needs it gets them from all earlier stages. Add the job that builds the file to the needs list.
