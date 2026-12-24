---
title: Images, releases and environments
level: intermediate
---

## Building container images and making releases
Most programs are shipped as a container image. GitLab has a registry for images in every project, so a pipeline can build, store and deploy without another service. The build itself needs some thought, because your job already runs in a container.

### Docker inside Docker

The Docker command is only a client. It needs a **daemon** that does the work. The usual way is a second container as a service:

```yaml
build-image:
  stage: build
  image: docker:28
  services:
    - docker:28-dind
  variables:
    DOCKER_TLS_CERTDIR: "/certs"
    IMAGE: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA
  script:
    - echo "$CI_REGISTRY_PASSWORD" |
      docker login "$CI_REGISTRY" --username "$CI_REGISTRY_USER" --password-stdin
    - docker build --pull --tag "$IMAGE" .
    - docker push "$IMAGE"
```

- `dind` means "Docker in Docker". The service runs the daemon, and the job talks to it over an encrypted connection. Both share the certificates in `/certs`.
- The variables with `CI_REGISTRY` are set by GitLab. The password is valid only during the job.
- `$CI_REGISTRY_IMAGE` is the address of your project in the registry.

The daemon needs a runner in **privileged** mode. A privileged container has nearly the same power as root on the machine. Use such runners only for this purpose, and not together with jobs of strangers. Tools such as Buildah or BuildKit without root build images without a daemon and without this mode. They are the better choice on common clusters.

If you see "Cannot connect to the Docker daemon", the service is missing, the runner is not privileged, or the certificate folder is not shared.

### Tags for images

| Tag | Example | Use |
|---|---|---|
| commit | `shop:9fceb02d...` | exactly one build, this one is deployed |
| branch | `shop:main` | moves, for people |
| version | `shop:2.4.0` | releases |
| `latest` | `shop:latest` | never for deployments |

Build **once** and later only add names. This makes release 2.4.0 the same image that was tested:

```yaml
release-image:
  stage: release
  image: docker:28
  services: [docker:28-dind]
  variables:
    GIT_STRATEGY: none
    DOCKER_TLS_CERTDIR: "/certs"
  script:
    - echo "$CI_REGISTRY_PASSWORD" |
      docker login "$CI_REGISTRY" --username "$CI_REGISTRY_USER" --password-stdin
    - docker buildx imagetools create
      --tag "$CI_REGISTRY_IMAGE:$CI_COMMIT_TAG" "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA"
  rules:
    - if: $CI_COMMIT_TAG
```

`imagetools create` gives an existing image another name in the registry, without downloading it.

### Faster builds

Each daemon starts empty, so Docker finds no old layers. Take them from the registry:

```yaml
  script:
    - docker buildx create --use
    - docker buildx build
      --cache-from "type=registry,ref=$CI_REGISTRY_IMAGE:cache"
      --cache-to "type=registry,ref=$CI_REGISTRY_IMAGE:cache,mode=max"
      --tag "$IMAGE" --push .
```

With the certificates for the connection, `docker buildx create` may need a Docker context first. The error message says so, and `docker context create ci` followed by `docker buildx create --use ci` solves it.

### Cleaning up the registry

An image for each commit fills the storage. Under Settings, "Packages and registries", define a clean-up rule: keep the newest ten and everything that looks like a version, and delete the rest after some weeks. Take care that images running in production are kept.

### Releases

A **release** in GitLab is a page for a Git tag, with notes and files. The keyword `release` creates it:

```yaml
create-release:
  stage: release
  image: registry.gitlab.com/gitlab-org/cli:latest
  script:
    - echo "Creating the release for $CI_COMMIT_TAG"
  release:
    tag_name: $CI_COMMIT_TAG
    description: "See CHANGES.md for all changes in $CI_COMMIT_TAG."
  rules:
    - if: $CI_COMMIT_TAG =~ /^v\d+\.\d+\.\d+$/
```

The image must contain GitLab's command line tool, which does the work. The normal flow: somebody creates the tag `v2.4.0`, the tag pipeline names the image and creates the page. Protect the pattern `v*` under "Protected tags", so that only chosen people can start a release.

### Packages

Besides images, GitLab has a **package registry** for npm, Maven, PyPI, and general files. Jobs log in with `CI_JOB_TOKEN`. A general file goes in with a single request:

```yaml
upload:
  script:
    - 'curl --fail --header "JOB-TOKEN: $CI_JOB_TOKEN"
      --upload-file dist/shop.tgz
      "$CI_API_V4_URL/projects/$CI_PROJECT_ID/packages/generic/shop/2.4.0/shop.tgz"'
```

### Exercise

A pipeline builds the image in the branch pipeline, and again in the tag pipeline with the version as its name. After a release, an error appeared that no test had shown. How can this be, and what do you change?

### Solution

The second build is a different image. Between the two builds the base image or a package may have changed, and nobody tested the second one. Build only in the pipeline of the commit, with the commit as the tag. In the tag pipeline, only add the version name with `imagetools create`, as shown above. If the image of the commit does not exist, the job should fail and not build it silently.

### Key points

- Docker in Docker needs a service with the daemon and a privileged runner.
- `CI_REGISTRY_*` variables log the job in to the project's registry.
- Build once with the commit as the tag, and add the version later without building.
- Protect release tags, and clean up the registry with rules.

### Questions

Question: What is Docker in Docker, and why is it a risk?
Answer: A service container runs a Docker daemon, and the job uses it to build images. The daemon needs a privileged container, which has almost root power on the runner's machine. I use separate runners for it or tools that build without a daemon and without privileges.

Question: Why should a release not build the image again?
Answer: The new build could contain other versions of the base image or packages, so users would get something that was never tested. I give the tested image of the commit an additional tag with the version.

Question: How does a job log in to the registry of its project?
Answer: With the variables CI_REGISTRY, CI_REGISTRY_USER and CI_REGISTRY_PASSWORD, which GitLab sets for each job. The password is valid only while the job runs, and it should be passed through standard input.

Question: A build job says "Cannot connect to the Docker daemon". What do you check?
Answer: Whether the service with the dind image is defined, whether the runner allows privileged containers, and whether the TLS settings match, so that both containers share the certificates. On a shell runner the user needs access to the local daemon.

## Environments, review apps and safe deployments
A script that copies files to a server is not yet a deployment process. You want to see what is live, go back quickly, and prevent two deployments from disturbing each other. GitLab gives you these with a few lines.

### Naming the environment

```yaml
deploy-staging:
  stage: deploy
  script: ./scripts/deploy.sh staging "$CI_COMMIT_SHA"
  environment:
    name: staging
    url: https://staging.shop.example.com
  resource_group: staging
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

With `environment`, GitLab records each deployment. Under "Operate", "Environments" you see which commit is live, when it came and who started it. Merge requests show where their change has arrived. The job also gets the variables with the scope of this environment.

### Two deployments at once

Two merges within a minute start two pipelines. Two things can go wrong:

1. Both jobs work at the same time and mix their files. `resource_group` prevents this. Only one job of the group runs at a time, and the others wait.
2. The older pipeline is slower and deploys last, so old code replaces new code. The project setting "Prevent outdated deployment jobs" stops this.

You need both. The first keeps order, and the second makes sure that it only goes forward.

### Production with a person

```yaml
deploy-production:
  stage: production
  script: ./scripts/deploy.sh production "$CI_COMMIT_SHA"
  environment:
    name: production
    url: https://shop.example.com
  resource_group: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
```

The click alone is no protection, because anyone who may run jobs can click. **Protected environments** limit who may deploy, and **deployment approvals** require a second person. Both depend on your plan. Without them, at least protect the branch and make the variables protected.

### Going back

On the page of the environment, each earlier deployment has a button to run it again. It starts the old **job** with its old commit. This works well if the job deploys an image that already exists. If the job builds first, going back takes as long as a build, and the result may differ. The image must also still be in the registry, so clean-up rules must keep it.

A rollback changes the program and not the database. Change the schema so that the previous version can still work with it: first add, then use, and remove only in a later release.

### Review apps

A **review app** is a copy of the application for one merge request. Testers and designers can try the change before it is merged.

```yaml
review:
  stage: deploy
  script: ./scripts/deploy-review.sh "$CI_COMMIT_REF_SLUG"
  environment:
    name: review/$CI_COMMIT_REF_SLUG
    url: https://$CI_COMMIT_REF_SLUG.review.example.com
    on_stop: stop-review
    auto_stop_in: 3 days
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"

stop-review:
  stage: deploy
  variables:
    GIT_STRATEGY: none
  script: curl --fail --request DELETE "$REVIEW_API/$CI_COMMIT_REF_SLUG"
  environment:
    name: review/$CI_COMMIT_REF_SLUG
    action: stop
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      when: manual
      allow_failure: true
```

The name of the environment contains the branch, so each merge request has its own. GitLab runs `stop-review` when the merge request is merged or closed, and at the latest after `auto_stop_in`. Two details are often wrong:

- Both jobs need the same rules, or the stop job does not exist in the pipeline.
- When the branch has been deleted, the code is no longer there to fetch. So `GIT_STRATEGY: none`, and the job must not need files from the repository.

Without the stop job, old copies run forever and cost money.

### Checking after the deployment

A deployment is successful when the new version answers, not when the script ends. Return the commit at an address such as `/version`, and compare:

```yaml
verify-staging:
  stage: verify
  script:
    - |
      for attempt in $(seq 1 20); do
        live=$(curl --silent --fail "$STAGING_URL/version" || true)
        [ "$live" = "$CI_COMMIT_SHA" ] && echo "Version is live" && exit 0
        sleep 3
      done
      echo "Expected $CI_COMMIT_SHA, found $live"
      exit 1
```

### Exercise

A team has 35 review apps running, although only six merge requests are open. The job `stop-review` exists, but it fails with "fatal: couldn't find remote ref". Explain, and repair the cause and the present state.

### Solution

The branches were deleted at the merge, and the stop job tried to fetch the code of a branch that no longer exists. Set `GIT_STRATEGY: none` for this job, and let it work without files of the repository. Add `auto_stop_in: 3 days` as a second safety net. For the present state, stop the old environments by hand on the page "Environments", or with a script through the API, and check that the servers are really gone.

### Key points

- `environment` records deployments and selects the variables for the target.
- `resource_group` lets one deployment run at a time, and "Prevent outdated deployment jobs" stops old ones.
- A rollback runs an old job again, so it should deploy a finished image.
- Review apps need a stop job without a checkout, and an automatic end.

### Questions

Question: Two merges land within a minute. What can go wrong with the deployments, and what helps?
Answer: Both jobs can run at the same time, or the older one can finish last and put old code live. A resource group makes them run one after another, and the setting that prevents outdated deployment jobs stops the older one.

Question: What is a review app, and what must you not forget?
Answer: A temporary copy of the application for one merge request, with its own address. It must be removed when the merge request is closed. For this I define a stop job with on_stop and an automatic end with auto_stop_in, and the stop job must work without the deleted branch.

Question: How do you roll back a deployment in GitLab?
Answer: On the page of the environment I run an earlier deployment again. It repeats the old job, so it is fast and safe if the job deploys an image that was already built and is still in the registry. The database must still fit the old version.

Question: Is when: manual enough to protect production?
Answer: No. It only requires a click, and everyone who may run jobs can make it. I protect the environment so that only certain people can deploy, limit the variables to protected branches, and ask for an approval where the plan offers it.
