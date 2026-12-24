---
title: The basics
level: basic
---

## Projects are the main boundary
In Google Cloud every resource belongs to a project. A project is the unit for billing, quotas, enabled APIs and most access rules. Above it there can be folders and one organization at the top, and access granted higher up flows down to all projects below. Use separate projects for test and production, so a mistake or a used-up quota in one does not reach the other. A project has a name, a number and an id. The id must be unique in all of Google Cloud and cannot be changed later. New APIs are off until you enable them, which explains many first errors.

```bash
gcloud projects create orders-test-example --name="Orders test"
gcloud config set project orders-test-example
gcloud services enable run.googleapis.com
```

### Key points

- A project separates access, quotas and billing, so a mistake, a wide permission or a used-up quota in test does not affect production.

### Questions

Question: Why do most teams put test and production in separate projects?
Answer: A project separates access, quotas and billing, so a mistake, a wide permission or a used-up quota in test does not affect production. It also shows the cost of each environment clearly.

## Choosing where your code runs
Google Cloud has three main places to run an app. Compute Engine gives you virtual machines that you patch and scale. GKE runs Kubernetes for you, and its Autopilot mode also manages the nodes. Cloud Run takes a container, or your source code, and runs it with no servers to manage. It scales with traffic, down to zero when nobody calls it. Start with Cloud Run for a web service that keeps no state. Choose GKE when you run many services that need Kubernetes features. Choose Compute Engine for special operating system needs or old software. On Cloud Run your server must listen on the port given in the `PORT` variable, and files written locally do not last.

```bash
gcloud run deploy orders-api \
  --source . \
  --region europe-west1 \
  --allow-unauthenticated
```

### Key points

- Cloud Run tells the container which port to use through the PORT variable, and the app must listen on that port on all interfaces.

### Questions

Question: Your container works on your laptop on port 3000, but Cloud Run says it failed to start. What is a likely cause?
Answer: Cloud Run tells the container which port to use through the PORT variable, and the app must listen on that port on all interfaces. An app fixed to port 3000 or bound only to localhost is never seen as ready.

## Buckets, storage classes and access
Cloud Storage keeps objects in buckets. A bucket name is unique across all of Google Cloud, and its location is a region, a pair of regions or a large area. You choose it at creation, so think about distance and legal rules first. Storage classes trade storage cost against reading cost. Standard is for data you use often. Nearline, Coldline and Archive cost less to keep, but reading costs more and each has a minimum storage time. Lifecycle rules can move or delete old objects for you. Turn on uniform bucket-level access, so permissions come only from IAM and not from separate rules on single files.

```bash
gcloud storage buckets create gs://example-orders-archive \
  --location=europe-west1 \
  --uniform-bucket-level-access \
  --public-access-prevention
gcloud storage cp report.csv gs://example-orders-archive/2026/
```

### Key points

- When the files are read often or deleted soon.

### Questions

Question: When does moving files to an archive class cost more instead of less?
Answer: When the files are read often or deleted soon. The cold classes charge more for reading data and have a minimum storage time, so they pay off only for data you keep for long and rarely touch.
