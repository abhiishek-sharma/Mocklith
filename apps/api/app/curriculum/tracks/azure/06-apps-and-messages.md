---
title: Containers, functions and messages
level: intermediate
---

## Containers: registry, Container Apps and Kubernetes
A **container** is a package with your program and everything that it needs. It runs the same on your laptop and in the cloud. Azure has several places to run one, and they differ in how much you see and how much you must look after.

| Service | You manage | Good for |
|---|---|---|
| Container Instances | one container | a short job, a test |
| App Service | an app on a plan | one web app in a container |
| Container Apps | apps and scaling rules | several services, APIs, workers |
| Kubernetes Service (AKS) | a cluster | many teams, special needs, tools for Kubernetes |

### The registry

Images are stored in **Azure Container Registry** (ACR). It can also build them, so you need no Docker on your machine:

```bash
az acr create --name acrordersprod --resource-group rg-orders-prod \
  --sku Standard --admin-enabled false
az acr build --registry acrordersprod --image orders-api:1.4.2 .
```

Keep the admin user off. The app pulls its image with a managed identity that has the role `AcrPull`. Give each image a version of its own and never write over it. With the label `latest`, you cannot say what is running, and you cannot go back.

### Container Apps

In **Azure Container Apps** you say: run this image, open this port, scale between these numbers. Under it runs Kubernetes, but you never see it.

- An **environment** is the shared space with a network and a log target. Apps in one environment call each other by name.
- A **revision** is an unchanging version of your app. A new image or a new setting creates a new one.
- **Ingress** is the entrance: `external` for the world, or `internal` for the environment only.
- **Secrets** are kept beside the app and can point to Key Vault.
- **Jobs** run to an end: by hand, by a schedule or by an event.

```bash
az containerapp create --name orders-api \
  --resource-group rg-orders-prod --environment cae-prod \
  --image acrordersprod.azurecr.io/orders-api:1.4.2 \
  --user-assigned "$IDENTITY_ID" \
  --registry-server acrordersprod.azurecr.io \
  --registry-identity "$IDENTITY_ID" \
  --ingress external --target-port 8000 \
  --cpu 0.5 --memory 1Gi \
  --min-replicas 2 --max-replicas 20 \
  --scale-rule-name http --scale-rule-type http \
  --scale-rule-http-concurrency 50
```

### Scaling

Container Apps uses **KEDA**, a scaler that reacts to events. For HTTP, it counts requests at the same time per copy. For a worker, it can look at the length of a queue: one more copy for each 20 waiting messages. Rules for processor and memory exist too, but such rules cannot go down to zero.

With `--min-replicas 0`, the app disappears when nobody uses it and costs no computing. The first request then waits some seconds for a new copy, the **cold start**. Keep at least one copy for a public API, or two or more if the loss of one must not be felt.

### Sending a part of the traffic

In the mode with several active revisions, you divide visitors:

```bash
az containerapp ingress traffic set --name orders-api \
  --resource-group rg-orders-prod \
  --revision-weight orders-api--v141=90 orders-api--v142=10
```

Watch errors and delay of the new revision, then move to 100. To go back, change the numbers again.

### Probes and stopping

A **startup probe** gives a slow program time. A **readiness probe** says if a copy may get requests. A **liveness probe** restarts a copy that hangs. Do not let the liveness probe check the database: if the database is slow, all copies would restart, and that makes it worse.

Before a copy is removed, it gets the signal `SIGTERM` and, by default, 30 seconds. Finish the open requests and do not take new work.

### When Kubernetes

**Azure Kubernetes Service** (AKS) runs the control part of the cluster for you. You choose **node pools**, which are groups of machines, and you deploy with the normal Kubernetes tools. The mode **AKS Automatic** also manages the nodes, scaling and many settings.

```bash
az aks create --name aks-prod --resource-group rg-platform-prod \
  --node-count 3 --zones 1 2 3 --network-plugin azure \
  --network-plugin-mode overlay --enable-managed-identity \
  --enable-oidc-issuer --enable-workload-identity \
  --attach-acr acrordersprod
az aks get-credentials --name aks-prod --resource-group rg-platform-prod
kubectl get nodes
```

What stays your work:

- **Versions.** Each Kubernetes version has support for about a year. Upgrade regularly, test first, and set a disruption budget so that not all copies of an app stop at once.
- **Node pools.** A **system** pool holds the parts of the cluster, and **user** pools hold your apps.
- **Identity.** **Workload identity** gives each app its own Entra identity through federation. Do not give the rights to the nodes, or every app on them has them.
- **Network.** With the overlay mode, containers use a range of their own and do not eat up your subnet.

Take AKS when you need operators, custom resources, special scheduling, or a platform for many teams, and when somebody has time to care for it. "We might need it later" is no reason. A container moves from Container Apps to AKS without a change of the image.

### Exercise

A company has one API, one web page and one worker that reads a queue. Four developers, nobody knows Kubernetes. At night there is no traffic, except that the queue may fill. Choose a platform and the scale limits.

### Solution

Container Apps, one environment with three apps. The API: 2 to 20 copies by requests, so that there is no cold start and the loss of one copy is harmless. The page: 1 to 10. The worker: 0 to 10 by queue length, without ingress. It costs nothing when the queue is empty and wakes up by itself. The upper limit of the worker follows from the database: copies times connections must stay below its limit.

### Key points

- Container Apps scales by requests and events, down to zero.
- A revision never changes, and traffic can be divided between revisions.
- Images need unique versions, and apps pull them with a managed identity.
- AKS gives full Kubernetes and leaves upgrades and nodes partly to you.

### Questions

Question: A small team has one web app and an API. Why might AKS be the wrong choice, and what would you suggest?
Answer: Kubernetes brings upgrades, networking and monitoring work that a small team must do and hardly profits from. App Service or Container Apps runs the same app while Azure manages the platform. The image can move to AKS later if a real need appears.

Question: How does a worker in Container Apps scale with a queue?
Answer: Through a KEDA scale rule that reads the length of the queue and starts one copy for a set number of messages, between a minimum and a maximum. With a minimum of zero, no copy runs while the queue is empty. The rule should sign in with a managed identity.

Question: A container works on your laptop, but the revision in Container Apps never becomes healthy. What do you check?
Answer: Whether the target port matches the port on which the program listens, and whether it listens on 0.0.0.0 and not on localhost. Then the console logs for missing settings, the pull rights on the registry, and whether the probes allow enough time for the start.

Question: Why should a liveness probe not test the database?
Answer: If the database has a problem, every copy fails the probe and is restarted, although a restart cannot help. The restarts add load and make recovery slower. The liveness probe should only show whether the process itself hangs, and readiness may take dependencies into account with care.

## Azure Functions: triggers, bindings and plans
Some code has to run only when something happens: a file arrives, a message waits, it is two in the morning. A server that waits all day for this is a waste. With **Azure Functions** you write only the reaction. Azure starts copies when there is work and removes them later.

### Triggers and bindings

A **trigger** says what starts the function. Each function has exactly one. A **binding** connects it to a service without any client code: an input binding reads, and an output binding writes.

```python
import json
import logging

import azure.functions as func

app = func.FunctionApp()


@app.function_name(name="store_order")
@app.service_bus_queue_trigger(
    arg_name="message", queue_name="orders", connection="ServiceBus"
)
@app.cosmos_db_output(
    arg_name="saved", database_name="shop", container_name="orders",
    connection="Cosmos",
)
def store_order(message: func.ServiceBusMessage, saved: func.Out[func.Document]):
    order = json.loads(message.get_body().decode("utf-8"))
    order["id"] = order["orderId"]
    saved.set(func.Document.from_dict(order))
    logging.info("stored order %s", order["orderId"])
```

`service_bus_queue_trigger` waits for messages. `connection="ServiceBus"` is not a password. It is the beginning of the name of settings: with `ServiceBus__fullyQualifiedNamespace` the function signs in by its managed identity.

If the function ends normally, the message is removed. If it raises an error, the message comes back and is tried again.

| Trigger | Starts when |
|---|---|
| HTTP | a request arrives |
| Timer | a time is reached, with a six-part schedule such as `0 0 2 * * *` |
| Service Bus, Storage Queue | a message waits |
| Event Grid | something happened, such as a new file |
| Event Hubs, Cosmos DB | new records are in a stream |

For new files, use the blob trigger with **Event Grid** as its source. The old kind searches the container by polling. It can be minutes late and, on large accounts, miss files.

### The app and its plan

Functions live together in a **function app**. All functions in it share settings, identity, version and plan. So put together what belongs together, and separate a heavy job from a fast API.

| Plan | Scaling | Longest run |
|---|---|---|
| Flex Consumption | from zero, fast, with own network | no fixed limit, 30 minutes by default |
| Consumption (older) | from zero | 5 minutes by default, 10 at most |
| Premium | always some warm copies | no fixed limit, 30 minutes by default |
| Dedicated (App Service plan) | as the plan | no fixed limit |

Take **Flex Consumption** for new apps. You choose the memory of a copy and can keep some copies **always ready** against cold starts. Whatever the plan, an HTTP function must answer within **230 seconds**, because the load balancer in front closes the connection.

A copy can handle several events at the same time. This is unlike AWS Lambda, where an environment takes one at a time. Global variables are then shared by requests that run together, so use them only for clients.

### Creating and testing

```bash
func init orders-functions --python
func new --template "HTTP trigger" --name status
func start
az functionapp create --name func-orders-prod \
  --resource-group rg-orders-prod --storage-account stordersprod001 \
  --flexconsumption-location westeurope --runtime python \
  --runtime-version 3.12
func azure functionapp publish func-orders-prod
```

`func start` runs everything on your machine. Put your logic in plain functions without any Azure type, so that ordinary tests can call them.

### Errors

- **Queue and Service Bus**: the message is tried again. After five tries, a storage queue message goes to a queue with `-poison` in its name. After ten by default, a Service Bus message goes to the **dead-letter queue**.
- **HTTP**: nobody repeats. The caller must.
- **Timer**: a failed run is not repeated by itself.
- **Event Hubs**: a stream moves on after an error, so failed records are lost unless you save them or set a retry policy.

Somebody must look at the poison queues. Set an alarm on their length.

### Long processes with Durable Functions

An order needs five steps, one waits two days for a person, and the machine may restart in between. **Durable Functions** lets you write this as code. An **orchestrator** calls **activities** and waits for them:

```python
import azure.durable_functions as df

app = df.DFApp()


@app.orchestration_trigger(context_name="context")
def order_flow(context: df.DurableOrchestrationContext):
    order = context.get_input()
    yield context.call_activity("reserve_stock", order)
    try:
        yield context.call_activity("charge_card", order)
    except Exception:
        yield context.call_activity("release_stock", order)
        return "cancelled"
    yield context.call_activity("send_receipt", order)
    return "done"
```

Each result is written to storage. After every `yield`, the orchestrator may be stopped, and later it is run **from the beginning** with the stored results. So its code must give the same result each time. No current time, random numbers or network calls belong in it. Use `context.current_utc_datetime`, and put everything else into activities.

If people without code should draw the process, or many outside systems are connected, look at **Logic Apps**, a visual tool with hundreds of ready connectors.

### Exercise

A function with an HTTP trigger creates a PDF, takes three to six minutes, and callers often see an error. Design it better.

### Solution

The load balancer ends the request after 230 seconds. So split it. The HTTP function checks the input, writes a job with an ID, puts a message on a queue and answers `202` with an address for the state. A queue-triggered function creates the PDF, stores it as a blob and sets the state to `done`. The client asks for the state every few seconds and at the end gets a short-lived link to the blob. Failed jobs land in the dead-letter queue with an alarm. The HTTP pattern of Durable Functions gives you the state address for free.

### Key points

- A function has one trigger and any number of bindings.
- Flex Consumption is the plan for new apps, and an HTTP answer must come within 230 seconds.
- One copy may handle several events at once.
- Orchestrator code runs again from the start, so it must be deterministic.

### Questions

Question: What is the difference between a trigger and a binding?
Answer: The trigger starts the function and delivers the event, and each function has exactly one. Bindings are optional connections for reading or writing data, declared next to the code, so that no client has to be created. Both take their connection from settings, preferably with a managed identity.

Question: What happens to a message when your queue function throws an error?
Answer: The message is not removed. It becomes visible again and is retried. After five attempts by default, a storage queue message moves to a poison queue, and a Service Bus message goes to the dead-letter queue after the maximum delivery count, ten by default. The function must be idempotent.

Question: Why must orchestrator code in Durable Functions be deterministic?
Answer: The orchestrator is replayed from the start after each wait, and the stored results are put in place of the finished steps. If the code took another path because of the current time or a random number, it would no longer match the history and would fail. Such things belong in activities or use the values of the context.

Question: Which plan would you choose for a function that must reach a private database and handles bursts?
Answer: Flex Consumption. It integrates with a virtual network, scales quickly from zero and can keep some instances always ready. I would set a maximum instance count so that a burst does not use up the connections of the database.

## Service Bus, Event Grid, Event Hubs and Storage queues
When one service calls another directly, both must be up at the same time. If billing is down for five minutes, the shop cannot sell. A **message broker** stands between them: the shop leaves a message and goes on, and billing reads it when it can. Azure has four services for this, and choosing among them is a classic question.

### Commands, events and streams

- A **command** says "do this", and one receiver does it. *Charge order 1042.*
- An **event** says "this happened", and whoever is interested reacts. *File uploaded.*
- A **stream** is an endless series of small records that are read in order, and perhaps again. *Temperature of 10,000 sensors.*

| Service | For | Remember |
|---|---|---|
| Service Bus | commands, important business messages | locks, order, dead letters |
| Event Grid | events of Azure and of your apps | pushes, filters, many receivers |
| Event Hubs | streams, telemetry | partitions, can be read again |
| Storage queue | simple background jobs | cheap, few features |

### Service Bus

A **queue** gives each message to one receiver. A **topic** with **subscriptions** gives a copy to each subscription, and filters decide which messages it takes.

The receiver works in **peek-lock** mode:

1. It gets the message, and the message is locked for it, one minute by default and at most five. The lock can be renewed.
2. It does the work.
3. It says **complete**, and the message is deleted.
4. If it says **abandon**, or if the lock ends, the message is offered again.
5. After `MaxDeliveryCount`, 10 by default, it moves to the **dead-letter queue**.

```python
from azure.identity import DefaultAzureCredential
from azure.servicebus import ServiceBusClient, ServiceBusMessage

client = ServiceBusClient(
    "sb-shop-prod.servicebus.windows.net", DefaultAzureCredential()
)
with client.get_queue_sender("orders") as sender:
    sender.send_messages(
        ServiceBusMessage('{"orderId": "1042"}', message_id="order-1042")
    )

with client.get_queue_receiver("orders", max_wait_time=5) as receiver:
    for message in receiver:
        print(str(message))
        receiver.complete_message(message)
```

Useful features:

- **Sessions** keep the order for all messages with the same session ID, for example per customer. Without sessions, do not count on order.
- **Duplicate detection** drops a second message with the same `message_id` within a time window.
- **Scheduled messages** appear only at a certain time.
- Messages may have 256 KB, and up to 100 MB in the Premium tier. For larger content, store a blob and send its address.

### The message can come twice

If the receiver finishes its work and dies before `complete`, the message comes again. This is **at-least-once** delivery, and all four services have it in some form. So the receiver must be **idempotent**: a second run changes nothing.

```python
done = {}


def charge(message):
    key = message["orderId"]
    if key in done:
        return f"{key}: already charged"
    done[key] = message["amount"]
    return f"{key}: charged {message['amount']}"


for message in [
    {"orderId": "1042", "amount": 20},
    {"orderId": "1043", "amount": 5},
    {"orderId": "1042", "amount": 20},
]:
    print(charge(message))
```

Output:
```text
1042: charged 20
1043: charged 5
1042: already charged
```

In a real system, `done` is a table with a unique key, and the row is written in the same transaction as the result.

### Event Grid

**Event Grid** carries small notices. Azure services send them, for example "blob created", and your apps can send their own to a **custom topic**. A **subscription** filters by type and subject and pushes to a function, a web address, a queue or an event hub. If the target does not answer well, Event Grid tries again for up to 24 hours by default. After that the event is dropped, unless you set a storage container for **dead letters**.

A web address must first prove that it belongs to you: it receives a validation event and must answer it. A new subscription that "does not work" often fails here.

A safe pattern is Event Grid to a queue, and a worker on the queue. The queue holds the events when the worker is down or too slow.

### Event Hubs

**Event Hubs** is a log. Senders add records at the end, and they stay for some days, whether somebody has read them or not. The log is divided into **partitions**. Order holds only **within a partition**, and records with the same **partition key** go to the same one.

Each reading app has its own **consumer group** with its own position. The position is saved from time to time as a **checkpoint**. After a crash, reading goes on from the last checkpoint, so some records come twice.

At one time, one reader in a group handles a partition. With 8 partitions, more than 8 readers bring nothing. Event Hubs also speaks the protocol of Apache Kafka, so many Kafka programs work after a change of settings. **Capture** writes all records to storage without code.

### Exercise

Choose a service for each: (a) a new invoice file must start a check; (b) 5,000 machines send values each second, and two teams evaluate them separately; (c) payments must be handled once each and in order per customer; (d) a small website resizes pictures in the background.

### Solution

- (a) Event Grid with the event "blob created", through a queue to a function.
- (b) Event Hubs with the machine ID as the key and one consumer group per team.
- (c) Service Bus with sessions, session ID equal to the customer ID, plus an idempotent receiver.
- (d) A Storage queue. It is simple and cheap. Service Bus works as well.

### Key points

- Service Bus is for work, Event Grid for notices, and Event Hubs for streams.
- Peek-lock plus complete means at-least-once, so receivers must be idempotent.
- Order needs sessions in Service Bus and a partition key in Event Hubs.
- Watch the dead-letter queue, or lost work stays hidden.

### Questions

Question: What is the difference between Service Bus and Event Hubs?
Answer: Service Bus is a broker for single messages: each is locked, completed and removed, with retries, dead letters and sessions. Event Hubs is a partitioned log for high volumes: records stay for a time, readers keep their own position and can read again. Work items go to Service Bus, telemetry goes to Event Hubs.

Question: A message in Service Bus is processed twice from time to time. Why?
Answer: The receiver took longer than the lock, or it crashed after the work and before complete. The lock ended, and the message was delivered again. I would renew the lock or shorten the work, and in any case make the handler idempotent with a unique business key.

Question: How do you keep the order of messages per customer?
Answer: In Service Bus, with sessions: the session ID is the customer ID, and one receiver at a time handles a session. In Event Hubs, with the customer ID as the partition key. Order over all customers would need a single queue with one receiver, which does not scale.

Question: Messages collect in the dead-letter queue. What do you do?
Answer: I read the reason and description on the messages, for example MaxDeliveryCountExceeded, and look for the error in the logs of the receiver. After fixing it, I send the messages back to the main queue, which is safe if the handler is idempotent. An alarm on the length of the dead-letter queue should have told me early.
