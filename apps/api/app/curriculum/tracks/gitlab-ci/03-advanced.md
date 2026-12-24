---
title: In depth
level: advanced
---

## Sharing configuration with include, extends and components
`extends` lets a job take settings from a hidden job, whose name starts with a dot. It merges keyed settings such as `variables`, but a list such as `script` is replaced completely, not joined. That often removes setup commands by accident. `include` pulls YAML from another file or project. For sharing across many teams, CI/CD components are the modern form: they have typed inputs and version numbers, and they can be listed in a catalog. Pin an included project or component to a version. If you point at the main branch of a shared project, one bad commit there breaks every team, and anyone who can write to it can run code in your pipeline.

```yaml
include:
  - component: $CI_SERVER_FQDN/platform/components/container-scan@2.1.0
    inputs:
      image: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA

.python-job:
  image: python:3.13-slim
  variables: { PIP_CACHE_DIR: "$CI_PROJECT_DIR/.pip" }
  before_script: [pip install -r requirements.txt]

unit-tests:
  extends: .python-job
  variables: { APP_ENV: test }
  script: [pytest]
```

### Key points

- They are lost, because extends replaces lists instead of joining them.

### Questions

Question: A job extends a template that has a before_script and also defines its own before_script. What happens to the commands in the template?
Answer: They are lost, because extends replaces lists instead of joining them. Only keyed settings such as variables are merged. Repeat the commands or use a reference to the template's list.

## Deployments with environments and locks
When a job names an `environment`, GitLab records each deployment there, so you can see which commit is live and run an earlier deployment again to roll back. Two things can go wrong when several merges land close together. Two deploy jobs can run at once, and an older pipeline can finish last and put old code live. `resource_group` lets only one job of that group run at a time. The project setting that prevents outdated deployment jobs covers the second case. For production, protect the environment so only chosen people can deploy, and ask for approval where your plan offers it. A rollback of code does not undo a database change, so keep changes to the schema compatible with the version before.

```yaml
deploy-production:
  stage: deploy
  script: ./deploy.sh production
  environment:
    name: production
    url: https://shop.example.com
  resource_group: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

### Key points

- Both jobs may deploy at the same time, or the older one may finish last and put old code live.

### Questions

Question: Two merges land within a minute. What can go wrong with the deployments, and which two features help?
Answer: Both jobs may deploy at the same time, or the older one may finish last and put old code live. A resource group makes the jobs run one at a time, and the setting that blocks outdated deployment jobs stops the older one from replacing newer code.

## Short-lived identity for pipelines
A cloud key in a CI/CD variable stays valid after the job ends, so a leak is serious. With `id_tokens`, a job receives a signed token that says which project, branch and environment it runs for. The cloud or secret manager checks it and returns access that expires. The trust rule must match your exact project path and a protected branch, because a rule that accepts any project lets others in. Inside GitLab, `CI_JOB_TOKEN` plays a similar role: it works only while the job runs, and another project can limit which projects may use it through an allowlist. Remember too that a runner shared by all projects may run code from less trusted ones, so keep deploy runners protected and separate.

```yaml
deploy:
  stage: deploy
  image: registry.example.com/tools/deploy:1.8.0
  id_tokens:
    CLOUD_TOKEN:
      aud: https://cloud.example.com
  script:
    - ./sign-in-to-cloud.sh "$CLOUD_TOKEN"
    - ./deploy.sh production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

### Key points

- The token is short-lived and tied to one job, so a leaked copy soon stops working, while a stored key works until someone replaces it.

### Questions

Question: Why is an ID token safer than a cloud key stored as a CI/CD variable, and what must the cloud side verify?
Answer: The token is short-lived and tied to one job, so a leaked copy soon stops working, while a stored key works until someone replaces it. The cloud must check the issuer and audience, and that the claims name your exact project and a protected branch or environment.
