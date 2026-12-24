---
title: Containers, functions and messages
level: intermediate
---

## Cloud Run: services, revisions and traffic
You have a program in a container and want it on the web, with HTTPS, and without caring for servers. **Cloud Run** does this. It starts copies of your container when requests come, more when there are many, and none when there are none.

### What your container must do

- Listen on `0.0.0.0` and on the port in the variable `PORT`, 8080 by default.
- Start quickly.
- Keep no state. A copy can disappear at any time, and files are written to **memory**, so they count against the memory limit.

```python
import os
from http.server import BaseHTTPRequestHandler, HTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = b'{"status": "ok"}'
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    port = int(os.environ.get("PORT", "8080"))
    HTTPServer(("0.0.0.0", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
```

This is enough to understand the contract. In real work you use a web framework and a production server.

```bash
gcloud artifacts repositories create apps \
  --repository-format=docker --location=europe-west1
gcloud builds submit --region=europe-west1 \
  --tag=europe-west1-docker.pkg.dev/shop-prod-4821/apps/api:1.4.2
gcloud run deploy api --region=europe-west1 \
  --image=europe-west1-docker.pkg.dev/shop-prod-4821/apps/api:1.4.2 \
  --service-account=api@shop-prod-4821.iam.gserviceaccount.com \
  --no-allow-unauthenticated --memory=512Mi --cpu=1
```

**Artifact Registry** stores the images, and `gcloud builds submit` builds them in the cloud. With `gcloud run deploy --source .`, you can even do it in one step without a Dockerfile.

### Who may call it

- `--allow-unauthenticated` makes the service public. Take it for websites.
- Without it, the caller needs the role `roles/run.invoker` and an ID token.
- The **ingress** setting says **from where**: `all`, `internal`, or `internal-and-cloud-load-balancing`.

The two are independent. A 403 means that the identity is missing or wrong. A 404 for a service that exists often means that the ingress setting refuses the way.

### Revisions and traffic

Each deployment or change of a setting makes a **revision**, which never changes. You decide which revision gets how much:

```bash
gcloud run deploy api --region=europe-west1 --image="$NEW_IMAGE" \
  --no-traffic --tag=next
gcloud run services update-traffic api --region=europe-west1 \
  --to-tags=next=10
gcloud run services update-traffic api --region=europe-west1 \
  --to-latest
```

The new revision first gets no visitors, only its own test address through the tag `next`. Then it gets ten percent, then all. To go back, send 100 percent to the old revision: `--to-revisions=api-00041-abc=100`. It takes seconds.

> After you have named a certain revision once, new deployments do **not** get traffic by themselves until you say `--to-latest`. "I deployed, but nothing changed" is often this.

### Settings and secrets

Settings are environment variables. Secrets come from Secret Manager as a variable or a file. The variables `K_SERVICE` and `K_REVISION` exist by themselves and are useful in logs.

### Connecting to data

- Cloud SQL: with the option `--add-cloudsql-instances` or a language connector.
- Private addresses: with Direct VPC egress, as in the lesson on private access.
- Cloud Storage: with the client library, or mounted as a volume.

### Jobs and worker pools

Not everything answers requests.

- A **job** runs to its end and stops: a nightly import, a database change. It can have many **tasks** at the same time, and each knows its number by `CLOUD_RUN_TASK_INDEX`.
- A **worker pool** runs all the time without an address, for example to read from a queue by pull.

```bash
gcloud run jobs create import --region=europe-west1 \
  --image="$IMAGE" --tasks=20 --parallelism=5 \
  --max-retries=3 --task-timeout=30m
gcloud run jobs execute import --region=europe-west1 --wait
```

Twenty tasks each take a twentieth of the work, five at a time. A failed task is repeated up to three times, so it must be safe to run twice.

### When a revision does not start

The message `The user-provided container failed to start and listen on the port defined provided by the PORT environment variable` has few causes:

1. The program listens on another port or only on `127.0.0.1`.
2. It crashes at the start. Read the logs: a missing variable, a missing right on a secret.
3. It needs too long, for example for a database change at the start. Put that into a job.
4. The image is built for the wrong processor. An image from a laptop with an Arm chip must be built with `--platform linux/amd64`.

### Exercise

A colleague wants to run a database change (a migration) at the start of the web container. Name two problems, and describe a better way.

### Solution

With several copies, several migrations start at the same time and disturb each other. And a long migration delays the start until Cloud Run gives up. In addition, the web app would need rights to change tables, which it should not have. Better: a Cloud Run **job** with the same image and another command, with its own service account. The pipeline runs it with `--wait` before it moves traffic to the new revision. The change must work with old and new code, since both run for a while.

### Key points

- The container listens on `PORT` on all interfaces and keeps no state.
- Revisions never change, so going back is a change of traffic.
- Authentication and ingress are two separate checks.
- Jobs run to an end and can divide work over tasks.

### Questions

Question: Your container works on your laptop on port 3000, but Cloud Run says it failed to start. What is a likely cause?
Answer: Cloud Run tells the container the port in the PORT variable, and the app must listen there on all interfaces. An app fixed to port 3000 or bound to localhost is never seen as ready. I could also set the container port to 3000, but reading PORT is cleaner.

Question: How do you roll back a bad release on Cloud Run?
Answer: I send all traffic to the previous revision, which still exists unchanged. This takes seconds and needs no build. Before that, new revisions should start without traffic, be tested by a tag, and then get a small share. Database changes must still fit the old code.

Question: A request to a Cloud Run service returns 403. What are the possible reasons?
Answer: The service requires authentication, and the caller sends no ID token, a token with the wrong audience, or an identity without the invoker role. If the service should be public, allUsers must have the invoker role, which an organization policy may forbid.

Question: When do you use a Cloud Run job and not a service?
Answer: When the work has an end and nobody waits for an HTTP answer, such as imports, reports or migrations. A job can run for many hours, divide the work into parallel tasks and repeat failed ones. A service is for requests and ends each of them after at most 60 minutes.

## Cloud Run under load and Cloud Run functions
A service that works for ten users can fail for ten thousand in ways that have nothing to do with your code. Four settings decide it: concurrency, instances, processor and time limits.

### Concurrency

One copy, called an **instance**, can handle many requests at once, 80 by default and up to 1,000. This is the big difference from many function services, where a copy takes one at a time.

```python
import math


def instances(per_second, seconds, concurrency):
    at_once = per_second * seconds
    return math.ceil(at_once / concurrency)


for value in (1, 20, 80):
    print(value, instances(per_second=400, seconds=0.25, concurrency=value))
```

Output:
```text
1 100
20 5
80 2
```

400 requests per second of 250 milliseconds are 100 at the same moment. The setting decides whether this needs 100 instances or two.

- **High** (80 and more): the program mostly waits for databases and other services. Fewer instances, fewer cold starts, lower cost.
- **Low** (1 to 10): the program computes much, for example pictures, or it uses much memory per request.

Your program must be able to do it. A web server with one worker and no threads that says "80" lets 79 requests wait. Test with real load.

### Instances

```bash
gcloud run services update api --region=europe-west1 \
  --concurrency=40 --min-instances=2 --max-instances=30 \
  --cpu-boost --timeout=60
```

- `--max-instances` protects the database and your budget. Instances times connections per instance must stay below the database's limit.
- `--min-instances` keeps warm copies, so that nobody meets a cold start. You pay a lower rate while they are idle.
- `--cpu-boost` gives more processor during the start.

When the maximum is reached, requests wait for a few seconds, and then they get 429 or 500. So a maximum that is too low is also an outage.

A **cold start** is the time to load the image, start the program and run its first code. Make it short: small image, few libraries, load rarely used parts later, and no network calls at the start that could be made later.

### When does the processor work?

There are two kinds of billing, and they change how your code behaves:

- **Request-based**: the instance has full processor power only while it handles a request. Between requests, it gets almost none.
- **Instance-based**: the processor works as long as the instance lives.

With the first kind, a thread that goes on **after** the answer simply stands still. A mail that is sent "in the background" arrives late or never. Finish the work before the answer, put it on a queue, or choose instance-based billing.

### Stopping

Before an instance ends, the program gets the signal `SIGTERM` and has 10 seconds. Close connections and write what is left. Do not count on more.

### Long answers

A request may take 5 minutes by default and at most 60. Streaming answers and WebSockets work and count as one long request. For real work of an hour, use a job.

### Cloud Run functions

Sometimes you only want to write one function. **Cloud Run functions**, formerly Cloud Functions, build a container from your function and run it on Cloud Run. All settings of this lesson apply.

```python
import functions_framework


@functions_framework.cloud_event
def on_upload(event):
    data = event.data
    name = data["name"]
    if not name.startswith("incoming/"):
        return
    print(f"new file {data['bucket']}/{name}, {data['size']} bytes")
```

```bash
gcloud run deploy on-upload --source=. --function=on_upload \
  --base-image=python313 --region=europe-west1 \
  --no-allow-unauthenticated
gcloud eventarc triggers create on-upload --location=europe-west1 \
  --destination-run-service=on-upload \
  --event-filters="type=google.cloud.storage.object.v1.finalized" \
  --event-filters="bucket=shop-incoming-4821" \
  --service-account=trigger@shop-prod-4821.iam.gserviceaccount.com
```

`@functions_framework.cloud_event` says that the function gets an event and no web request. **Eventarc** carries the events: from Cloud Storage, from Pub/Sub and from the audit log of nearly every service. The check on `incoming/` is important. A function that writes its result into the **same bucket** starts itself again without end.

Events can come twice, so the function must be idempotent. If it raises an error, Eventarc tries again, and a file that always fails comes back for a day. Catch errors that will never go away, note them and end normally.

### Service or function?

Take a function for a small reaction to an event. Take a service with a web framework as soon as there are several paths, shared code or tests of the whole. Ten functions that call each other are harder to run than one service.

### Exercise

A picture service has concurrency 80. At noon, requests take 20 seconds in place of one, instances run out of memory, and Cloud Run shows only three instances. What is wrong, and which values would you try?

### Solution

Working on pictures needs processor and memory for each request. With 80 at once in one instance with one processor, all are slow, and 80 pictures in memory are too many. Cloud Run sees "80 fit" and starts few instances. Set the concurrency to something like the number of processors, for example `--cpu=2 --concurrency=2`, and measure the memory per picture. Raise `--max-instances` to match. If users need not wait, put a queue in between.

### Key points

- Concurrency is requests at the same time per instance, and it depends on the kind of work.
- The maximum number of instances protects the database.
- With request-based billing, nothing runs after the answer.
- A function must not write to the place that starts it.

### Questions

Question: A Cloud Run service sends an email in a background thread after it returns the response, and some emails arrive very late or never. Why?
Answer: With request-based billing, the instance has almost no processor when no request is active, so the thread stands still and is lost when the instance stops. I send the email before responding, hand it to Cloud Tasks or Pub/Sub, or use instance-based billing.

Question: How do you choose the concurrency setting?
Answer: By the kind of work. If requests mostly wait for other systems, a high value saves instances and cold starts. If they need much processor or memory, a low value keeps them from disturbing each other. I start with an estimate and check delay, processor and memory in a load test.

Question: How do you reduce cold starts on Cloud Run?
Answer: With minimum instances for the services where it matters, startup CPU boost, a small image, fewer imports and no slow work at the start. A higher concurrency also helps, because fewer new instances are needed during a peak.

Question: Why did a function that shrinks pictures run thousands of times after one upload?
Answer: It wrote the small picture into the same bucket, which created a new event and started it again. The result belongs in another bucket, or the function must check a prefix. A maximum number of instances and a budget alert limit the damage.

## GKE: Kubernetes on Google Cloud
**Google Kubernetes Engine** (GKE) runs Kubernetes clusters. Kubernetes keeps a wanted number of containers running on a group of machines and offers names, updates and scaling for them. This lesson assumes that you know pods, deployments and services from a Kubernetes course. It shows what is special in Google Cloud.

### Do you need it?

| Question | Cloud Run | GKE |
|---|---|---|
| Time to the first app | minutes | hours to days |
| Goes down to zero | yes | pods can, the cluster cannot |
| Own operators, custom resources | no | yes |
| Several containers that work closely together | limited | yes |
| Data on disks in the cluster | no | yes |
| Work for you each month | nearly none | upgrades, policies, sizes |

Take GKE for many services with common rules, for tools that need Kubernetes, for special machines, or if your company runs Kubernetes elsewhere too. A single web app is no reason.

### Autopilot or Standard

- **Autopilot**: Google manages the machines, called **nodes**. You describe pods, and you pay for what they request. Safe settings are switched on. Some things are not allowed, such as pods with full rights on the host.
- **Standard**: you manage **node pools**, so groups of equal machines, and pay for the machines, whether they are full or not.

Start with Autopilot. Choose Standard if you need settings on the machines that Autopilot does not permit.

```bash
gcloud container clusters create-auto platform \
  --region=europe-west1 --network=shop --subnetwork=apps-eu \
  --enable-private-nodes --release-channel=regular
gcloud container clusters get-credentials platform --region=europe-west1
kubectl get nodes
```

`--region` gives a **regional** cluster: the control part runs in several zones and stays reachable during an upgrade. A **zonal** one is cheaper in some cases and has one control part. Private nodes have no external addresses, so they need Cloud NAT for images from outside.

### Requests are money and safety

In Autopilot, you pay for the **requests** of your pods. In Standard, the requests decide how many pods fit on a machine. In both, a wrong number is either waste or an outage.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 3
  selector:
    matchLabels: { app: api }
  template:
    metadata:
      labels: { app: api }
    spec:
      serviceAccountName: api
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app: api }
      containers:
        - name: api
          image: europe-west1-docker.pkg.dev/shop-prod-4821/apps/api:1.4.2
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 250m, memory: 512Mi }
            limits: { memory: 512Mi }
          readinessProbe:
            httpGet: { path: /ready, port: 8080 }
```

The part `topologySpreadConstraints` spreads the pods over zones. Add a **PodDisruptionBudget**, so that an upgrade never stops too many at once.

### Scaling on two levels

The **Horizontal Pod Autoscaler** changes the number of pods. The **cluster autoscaler** changes the number of machines. New pods may wait one or two minutes in the state `Pending`, until a machine is there. For quick peaks, keep some room, for example with pods of low priority that give way.

### Identity for each app

With **Workload Identity Federation for GKE**, a Kubernetes service account gets rights in IAM directly:

```bash
gcloud storage buckets add-iam-policy-binding gs://shop-invoices-4821 \
  --role=roles/storage.objectViewer \
  --member="principal://iam.googleapis.com/projects/123456789012/\
locations/global/workloadIdentityPools/shop-prod-4821.svc.id.goog/\
subject/ns/shop/sa/api"
```

The member means: the service account `api` in the namespace `shop`. Never give these rights to the account of the nodes, since every pod could then use them, and never put key files into the cluster.

### Network

GKE clusters are **VPC-native**: pods have real addresses from a secondary range of the subnet. So a load balancer can reach pods directly, and firewall rules see them. The danger is an address range that is too small. By default, each node in Standard takes a block of 256 addresses for up to 110 pods. So a `/20` range for pods is full after 16 nodes.

For traffic from outside, use the **Gateway API**. A `Gateway` creates a Cloud Load Balancer, and an `HTTPRoute` sends paths to services. The older `Ingress` works as well.

### Upgrades

A **release channel** (Rapid, Regular, Stable) decides how early you get new versions. Google upgrades by itself. You set **maintenance windows** and exclusions, for example none before a big sale. Test in a cluster on a faster channel first, and look for old API versions that disappear.

### When a pod does not run

| State | Look at |
|---|---|
| `Pending` | `kubectl describe pod`: not enough resources, quota, or no matching node |
| `ImagePullBackOff` | name of the image, or the node account lacks `artifactregistry.reader` |
| `CrashLoopBackOff` | `kubectl logs --previous` |
| `OOMKilled` | memory limit too low, or a leak |
| Runs, but 502 outside | readiness probe, health check of the load balancer |

### Exercise

A team has a Standard cluster with 12 machines. Their processors are used at 15 percent on average, but new pods stay `Pending` with `Insufficient cpu`. How is this possible, and what do you do?

### Solution

Kubernetes plans by **requests** and not by real use. The pods asked for far more than they need, so the machines count as full. Look at the real use of the last two weeks, for example with the cost view of GKE or the recommendations of the Vertical Pod Autoscaler. Lower the requests to a little above the usual peak. Then the pods fit on perhaps four or five machines, and the cluster autoscaler removes the rest. In Autopilot, the same correction lowers the bill directly.

### Key points

- Start with Cloud Run, and take GKE for real Kubernetes needs.
- Autopilot manages the nodes, and you pay for the requests of the pods.
- Give each app its own identity through workload identity.
- Plan large pod ranges, because each node takes a block.

### Questions

Question: What is the difference between GKE Autopilot and Standard?
Answer: In Autopilot, Google manages the nodes, applies safe defaults, and charges for the resources that pods request. In Standard, I manage node pools and pay for the machines. Autopilot is less work, and Standard gives control over the nodes and allows things such as privileged software.

Question: How should a pod in GKE get access to a bucket?
Answer: Through Workload Identity Federation for GKE. The Kubernetes service account of the pod gets an IAM role on the bucket and receives short-lived tokens. Giving the role to the node's service account would open the bucket to all pods, and a key file in a secret could leak.

Question: When would you advise a team against GKE?
Answer: When they have a few stateless HTTP services and no Kubernetes experience. Cloud Run gives scaling, revisions and HTTPS without upgrades and capacity planning. The containers can move to GKE later, so starting simple costs nothing.

Question: New nodes cannot be created, and the message says that the pod address range is exhausted. Why, and what can you do?
Answer: Each node reserves a block of pod addresses, by default a /24 in Standard, so a small secondary range is used up after few nodes. I can add another pod range to the cluster, or create node pools with fewer pods per node, which take smaller blocks. A larger range should have been planned from the start.

## Pub/Sub, Cloud Tasks, Eventarc, Scheduler and Workflows
If the shop calls billing directly and billing is down, the shop cannot sell. A message service stands between them. The shop leaves a message and goes on. Billing handles it when it can. Google Cloud has several services for this, with different aims.

### Pub/Sub

A program **publishes** a message to a **topic**. Each **subscription** of the topic gets its own copy. So billing, stock and statistics each have a subscription, and none knows of the others. If several copies of one service use the **same** subscription, they share the messages.

```bash
gcloud pubsub topics create orders
gcloud pubsub topics create orders-failed
gcloud pubsub subscriptions create orders-billing --topic=orders \
  --ack-deadline=60 --message-retention-duration=7d \
  --enable-message-ordering \
  --min-retry-delay=10s --max-retry-delay=600s \
  --dead-letter-topic=orders-failed --max-delivery-attempts=10
```

There are several ways to receive:

- **Pull**: your program asks. Good for high volume and constant workers.
- **Push**: Pub/Sub calls an HTTPS address, for example Cloud Run. Good for services that go to zero.
- **Export**: directly to BigQuery or Cloud Storage without code.

### Acknowledge

The receiver must **acknowledge** a message (ack) before the **deadline**, 10 seconds by default and at most 600. The client libraries extend it while they work. With push, a status of 200 or 204 is the ack. Without it, the message comes again.

So delivery is **at least once**. The same message may come twice, also when all went well. The handler must be **idempotent**:

```python
import base64
import json

processed = {}


def handle_push(body):
    message = body["message"]
    order = json.loads(base64.b64decode(message["data"]))
    if order["id"] in processed:
        return 204
    if order["total"] <= 0:
        print("rejected", order["id"])
        return 204
    processed[order["id"]] = order["total"]
    return 204


def envelope(order):
    data = base64.b64encode(json.dumps(order).encode()).decode()
    return {"message": {"data": data, "messageId": "1"}}


tea = envelope({"id": "o1", "total": 20})
bad = envelope({"id": "o2", "total": 0})
print([handle_push(item) for item in (tea, tea, bad)])
print(processed)
```

Output:
```text
rejected o2
[204, 204, 204]
{'o1': 20}
```

The data of a push message is base64 text. Look at the bad order: it returns 204, because trying again would never help. Return an error only for problems that can pass, such as a database that does not answer. Use the ID of the **order** and not the `messageId`, since a sender that publishes twice creates two message IDs.

**Exactly-once delivery** exists for pull subscriptions in one region. It prevents a second delivery after a successful ack. It does not help when the sender publishes twice, so stay idempotent.

### Order and bad messages

Messages have no fixed order. With an **ordering key**, for example the customer ID, messages with the same key arrive in order. One message that always fails then holds back all others with this key.

A **dead-letter topic** takes a message after a number of failed tries. Create a subscription on it, or the messages are gone. And give the **service agent** of Pub/Sub the right to publish to it and to acknowledge on the source, or nothing moves there. That is the most common mistake here.

### Looking back

A subscription keeps messages that are not acknowledged for seven days by default. If it also keeps the acknowledged ones, or if the topic does, you can **seek** back to a time and handle everything again, for example after a bug. A subscription that nobody uses for 31 days is deleted by default.

### Cloud Tasks

**Cloud Tasks** looks similar and has another idea. The sender creates a **task for one certain address** and controls when and how fast it is called.

| Question | Pub/Sub | Cloud Tasks |
|---|---|---|
| Who knows whom | the sender knows no receiver | the sender names the target |
| Receivers | many | one |
| Rate limit | no | yes, such as 5 per second |
| Run later | no | yes, up to 30 days |
| Names against duplicates | no | yes |

A partner who allows five calls per second is a typical case for Cloud Tasks.

### The others

- **Eventarc** routes events of Google Cloud, such as "file created" or "machine deleted", to Cloud Run and other targets.
- **Cloud Scheduler** calls an address or a topic at set times, like cron. Name the time zone, and remember that a call can fail, so set retries.
- **Workflows** calls steps in order, keeps the state, waits, repeats and reacts to errors:

```yaml
main:
  params: [order]
  steps:
    - reserve:
        call: http.post
        args:
          url: https://stock.example.com/reserve
          body: ${order}
          auth: { type: OIDC }
    - charge:
        try:
          call: http.post
          args:
            url: https://billing.example.com/charge
            body: ${order}
            auth: { type: OIDC }
        except:
          as: error
          steps:
            - undo:
                call: http.post
                args:
                  url: https://stock.example.com/release
                  body: ${order}
                  auth: { type: OIDC }
            - stop:
                raise: ${error}
    - done:
        return: ok
```

If `charge` fails, the reserved stock is released. This pattern of steps and opposite steps is a **saga**. For large data processes in Python, there is **Cloud Composer**, a managed Apache Airflow.

### Exercise

Choose: (a) a new user must get a mail after three days; (b) five teams want to know about each order; (c) every night at two, a report is made; (d) an order goes through six steps, and one waits for a warehouse worker.

### Solution

- (a) Cloud Tasks with a time of execution in three days. The handler checks whether the user still exists.
- (b) Pub/Sub with one subscription per team.
- (c) Cloud Scheduler that starts a Cloud Run job.
- (d) Workflows, which can wait for a callback of the worker and shows for each order where it stands.

### Key points

- Each subscription gets its own copy, and copies of one service share a subscription.
- Delivery is at least once, so handlers must be idempotent by a business key.
- Acknowledge messages that can never succeed, and keep a record of them.
- Cloud Tasks controls the rate and time for one target, and Workflows keeps the state of steps.

### Questions

Question: Billing charges some customers twice for one order event. How can Pub/Sub cause this, and what is the fix?
Answer: Delivery is at least once. If the handler is slower than the ack deadline or fails after the charge, the message comes again. The handler must be idempotent: record the order ID with a unique key in the same transaction, and pass the same key to the payment partner.

Question: What is the difference between Pub/Sub and Cloud Tasks?
Answer: With Pub/Sub, the sender announces something and does not know the receivers, and many can subscribe. With Cloud Tasks, the sender asks for one call to one target, and can set the time, the rate and a name against duplicates. Events go to Pub/Sub, and controlled calls go to Cloud Tasks.

Question: Your dead-letter topic stays empty, although a message has failed fifty times. Why?
Answer: Usually the Pub/Sub service agent lacks the publisher role on the dead-letter topic or the subscriber role on the source subscription. It is also possible that nobody has a subscription on the dead-letter topic, so its messages are not kept.

Question: One message with an ordering key fails again and again. What is the effect?
Answer: All later messages with the same key wait, because the order must be kept, while other keys go on. A dead-letter topic removes the message after a set number of attempts. The handler should also accept messages that can never succeed and record them elsewhere.
