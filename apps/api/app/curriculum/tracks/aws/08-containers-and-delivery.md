---
title: Containers, infrastructure as code and deployment
level: intermediate
---

## ECS and Fargate: running containers
A container image packs your app with everything it needs, and it runs the same on your laptop and in production. But who starts it on which machine, restarts it after a crash, and connects it to the load balancer? This is the job of an **orchestrator**. **ECS** (Elastic Container Service) is the orchestrator made by AWS.

### The words

- **ECR** (Elastic Container Registry) stores your images.
- A **task definition** is the recipe: images, CPU, memory, ports, settings, roles. Each change makes a new **revision**.
- A **task** is a running copy of it, with one or more containers.
- A **service** keeps a number of tasks running and connects them to a target group.
- A **cluster** is the group in which tasks run.

### Where do tasks run?

| Property | Fargate | EC2 |
|---|---|---|
| Servers | none that you see | you manage them, or ECS does as managed instances |
| Charge | per task, by CPU and memory | per instance, full or empty |
| Graphics cards, special types | no | yes |
| Good for | most services, uneven load | large steady load, special hardware |

Start with **Fargate**. Each task gets its own small virtual machine and its own network address.

### A task definition

```json
{
  "family": "orders-api",
  "requiresCompatibilities": ["FARGATE"],
  "networkMode": "awsvpc",
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::111122223333:role/ecs-execution",
  "taskRoleArn": "arn:aws:iam::111122223333:role/orders-api",
  "containerDefinitions": [
    {
      "name": "api",
      "image": "111122223333.dkr.ecr.eu-west-1.amazonaws.com/orders-api:2.7.1",
      "essential": true,
      "portMappings": [{ "containerPort": 8080 }],
      "environment": [{ "name": "LOG_LEVEL", "value": "info" }],
      "secrets": [
        {
          "name": "DB_PASSWORD",
          "valueFrom": "arn:aws:ssm:eu-west-1:111122223333:parameter/orders/db"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/orders-api",
          "awslogs-region": "eu-west-1",
          "awslogs-stream-prefix": "api"
        }
      }
    }
  ]
}
```

`cpu` 512 is half a virtual CPU. If an `essential` container stops, the whole task stops.

The two roles confuse many people. The **execution role** is used by ECS **before** your code runs: pull the image, read the secrets, write logs. The **task role** is used by your code. If the secret cannot be read at the start, the execution role is wrong. If the app gets "access denied" for S3, it is the task role.

### Pushing an image

```bash
REGISTRY=111122223333.dkr.ecr.eu-west-1.amazonaws.com
aws ecr get-login-password | docker login --username AWS --password-stdin $REGISTRY
docker build --platform linux/arm64 -t $REGISTRY/orders-api:2.7.1 .
docker push $REGISTRY/orders-api:2.7.1
```

Never deploy `latest`. Nobody can tell later which code ran. Turn on **immutable tags** in ECR, so that a tag cannot be used twice, and scanning for known holes. A lifecycle policy deletes old images.

### Services, updates and scaling

When you give the service a new revision, it does a **rolling update**. With `minimumHealthyPercent` 100 and `maximumPercent` 200, it first starts new tasks, waits until they are healthy in the target group, and then stops old ones. Turn on the **deployment circuit breaker** with rollback. Without it, ECS tries to start a broken version again and again.

Services scale by the same target tracking as Auto Scaling groups, for example on CPU or requests per target.

For calls between services, **Service Connect** gives names such as `http://orders:8080` and metrics.

### Why does my task stop?

`aws ecs describe-tasks` shows `stoppedReason` and the exit code.

| Sign | Cause |
|---|---|
| `CannotPullContainerError` | wrong name, no right, or no way to ECR and S3 |
| `ResourceInitializationError` | secret or log access failed, often the network |
| Exit code 137 | killed, usually out of memory |
| Exit code 1 right after the start | your app failed, read the log |
| `exec format error` | the image is built for the other processor type |
| Failed ELB health checks | wrong path or port, slow start, security group |

Set a **health check grace period** for slow starters. For a look inside a running container, use `aws ecs execute-command`, which must be turned on for the service.

### Exercise

A new service on Fargate in private subnets never becomes stable. Tasks start, run for about a minute, and are stopped with "Task failed ELB health checks". The app log shows "listening on 127.0.0.1:8080". What is wrong, and what else do you check?

### Solution

The app accepts connections only from inside its own container, because it listens on `127.0.0.1`. The load balancer connects from outside and gets no answer. The app must listen on `0.0.0.0:8080`.

Then check that the target group has the type `ip` and port 8080, that the health path returns 200 without a sign-in, that the security group of the tasks allows 8080 from the group of the load balancer, and that the grace period is longer than the start time.

### Key points

- A task definition is the recipe, a task is a running copy, and a service keeps tasks alive.
- The execution role is for ECS at the start, and the task role is for your code.
- Use fixed, immutable image tags.
- Turn on the circuit breaker, so that a broken deployment goes back by itself.

### Questions

Question: What is the difference between the task role and the task execution role?
Answer: ECS uses the execution role to start the task: pulling the image, reading secrets for the environment and writing logs. The code in the container uses the task role to call AWS services. A missing S3 permission belongs in the task role, and a missing ECR permission in the execution role.

Question: When do you choose Fargate and when EC2 for containers?
Answer: Fargate when you want no servers to manage and the load is uneven or small to medium. EC2 when you need graphics processors, special instance types or very large steady loads that fill the machines well. Starting with Fargate and moving later is easy, because the task definition stays almost the same.

Question: A container stops with exit code 137. What does that mean?
Answer: It received SIGKILL, most often because it used more memory than its limit. It can also happen when it did not end within the stop timeout after SIGTERM. Check the memory metric and the stopped reason, then raise the limit or fix the leak, and handle SIGTERM.

Question: How does ECS update a service without downtime?
Answer: With a rolling update it starts tasks of the new revision, waits until they pass the health checks, and only then drains and stops old ones. This needs enough room above the desired count, good health checks, an app that handles SIGTERM, and the circuit breaker to return to the old revision if the new one fails.

## EKS: Kubernetes on AWS
Kubernetes is an open system for running containers that works on all clouds. **EKS** (Elastic Kubernetes Service) runs its control plane for you: the API servers and their database, spread over several zones. This lesson assumes that you know pods, deployments and services, and it shows what is special on AWS.

### ECS or EKS?

| Question | ECS | EKS |
|---|---|---|
| Learning effort | small | large |
| Works outside AWS | hardly | yes |
| Tools and add-ons by others | few | very many |
| Updates | almost none | Kubernetes versions, add-ons and nodes |

A small team that only uses AWS is usually faster with ECS. Choose EKS if you already know Kubernetes, need its many tools, or must run in several clouds. "Everybody uses it" is not a reason.

### Where pods run

- **Managed node groups**: EC2 instances in an Auto Scaling group, with updates that move pods away first.
- **Karpenter**: looks at pods that wait for room and starts fitting instances within a minute, often of mixed types and Spot. It also packs pods closer and removes empty nodes.
- **Fargate**: one small machine per pod. No daemon sets and some other limits.
- **EKS Auto Mode**: AWS manages nodes, scaling, network and storage add-ons for you.

### The network

The default network plugin gives **each pod a real address of the VPC**. So pods talk directly to databases, and flow logs show them. The price is addresses. A node of a certain type can hold only a limited number of them, and small subnets run empty. Then pods stay in `ContainerCreating` with a message about IP addresses. Solutions are larger or additional subnets, **prefix delegation**, which gives a node blocks of 16 addresses, or IPv6.

For traffic from outside, the **AWS Load Balancer Controller** creates an ALB for an `Ingress` and an NLB for a `Service` of type `LoadBalancer`.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: orders
  annotations:
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
spec:
  ingressClassName: alb
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api/orders
            pathType: Prefix
            backend:
              service:
                name: orders
                port: { number: 80 }
```

`target-type: ip` sends requests straight to the pods and saves a hop.

### Two kinds of permission

**Who may use the cluster?** Kubernetes has its own rights system, RBAC. An **access entry** connects an IAM role with rights in the cluster. The older way was a config map named `aws-auth`. If `kubectl` says "You must be logged in to the server", your IAM identity has no entry, or your kubeconfig uses another identity.

**What may a pod do in AWS?** Do not give the rights to the node, because then every pod on it has them. Two ways connect a Kubernetes **service account** with an IAM role:

- **EKS Pod Identity**: an agent on the node hands out credentials. You create an association of cluster, namespace, service account and role. This is the simpler way.
- **IRSA**: the cluster is an OIDC provider, and the trust policy of the role names the service account. It works in more places, such as Fargate.

```bash
aws eks create-pod-identity-association --cluster-name shop \
  --namespace orders --service-account orders-api \
  --role-arn arn:aws:iam::111122223333:role/orders-api
```

Also block pods from the metadata service of the node, by requiring IMDSv2 with a hop limit of 1. Otherwise a pod can use the role of the node.

### Storage

The **EBS CSI driver** gives a pod a disk. An EBS volume lives in one zone, so the pod can only run in that zone. Use `volumeBindingMode: WaitForFirstConsumer`, which creates the disk where the pod is placed. For a folder shared by many pods, use the EFS driver.

### Updates never end

A Kubernetes version on EKS has standard support for about 14 months, then extended support for a year at an additional charge. Plan an update two or three times a year:

1. Read the notes for removed APIs, and look at the upgrade insights of EKS.
2. Update the control plane by one minor version. It cannot skip versions, and going back is not a plan you should count on.
3. Update the add-ons: network plugin, CoreDNS, kube-proxy, CSI driver.
4. Replace the nodes. **Pod disruption budgets** and several copies keep services alive meanwhile.

Test all of it in another cluster first. Some teams build a new cluster and move the traffic.

### Exercise

Pods of a new deployment stay in `Pending`. The message is "0/6 nodes are available: 6 Insufficient cpu", but the nodes use only 20 percent of their CPU. Explain, and give two solutions.

### Solution

The scheduler counts **requests** and not real use. The pods on the nodes have reserved nearly all of the CPU by their `requests`, though they use little of it. A new pod whose request does not fit has to wait.

First, compare requests with the measured use and lower those that are too high. This is the real problem and saves money. Second, add room: with Karpenter or a node group that scales, a new node starts for the waiting pods. If no node came, check the limits of the Karpenter node pool, the maximum of the group and the EC2 quota.

### Key points

- EKS runs the control plane, and you run or delegate the nodes and all updates.
- Each pod takes an address of the VPC, so plan large subnets.
- Give AWS rights to service accounts with Pod Identity or IRSA, not to nodes.
- An EBS volume ties a pod to one zone.
- Version updates are regular work, two or three times a year.

### Questions

Question: How do you decide between ECS and EKS?
Answer: ECS is simpler, has no version updates to manage and fits teams that work only on AWS. EKS brings the Kubernetes API with its large set of tools and works like clusters elsewhere, but it needs more knowledge and regular upgrades. The skills of the team weigh more than the features.

Question: How does a pod on EKS get permission to read an S3 bucket?
Answer: Its service account is connected to an IAM role, either by an EKS Pod Identity association or by IRSA through the OIDC provider of the cluster. The SDK in the pod then receives temporary credentials for this role. The node role should not have the permission, because all pods could use it.

Question: New pods cannot start and the events mention that no IP address could be assigned. What do you do?
Answer: The subnets or the nodes have no free addresses, because each pod takes one from the VPC. Free or add subnets, turn on prefix delegation to fit more pods on a node, or use IPv6 clusters. Also look for many small nodes that keep unused addresses in reserve.

Question: What must you check before you upgrade an EKS cluster?
Answer: Removed Kubernetes APIs in your manifests and add-ons, the compatibility of add-ons and nodes, disruption budgets and copy counts, and enough free addresses for the new control plane interfaces and nodes. Practice in a test cluster, then update control plane, add-ons and nodes in this order.

## CloudFormation, CDK and other infrastructure as code
You built a network by clicking. Now you need the same for the test account, and in three months somebody asks why port 9000 is open. **Infrastructure as code** describes resources in files. The files are reviewed, versioned and can be run again.

### CloudFormation

**CloudFormation** is the built-in service. You write a **template**, and it creates a **stack**, a group of resources with a common life.

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Parameters:
  Environment:
    Type: String
    AllowedValues: [test, live]
Conditions:
  IsLive: !Equals [!Ref Environment, live]
Resources:
  Jobs:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: !Sub "jobs-${Environment}"
      VisibilityTimeout: 120
      RedrivePolicy:
        deadLetterTargetArn: !GetAtt FailedJobs.Arn
        maxReceiveCount: 5
  FailedJobs:
    Type: AWS::SQS::Queue
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      MessageRetentionPeriod: !If [IsLive, 1209600, 345600]
Outputs:
  JobsUrl:
    Value: !Ref Jobs
```

`!Ref` returns the main ID of a resource, here the URL of the queue. `!GetAtt` returns another attribute. `!Sub` puts values into a text. CloudFormation sees that `Jobs` uses `FailedJobs`, so it creates that first. `DeletionPolicy: Retain` keeps the queue when the stack is deleted. Use it, or `Snapshot`, for all resources with data.

### Change sets

```bash
aws cloudformation deploy --stack-name jobs-test \
  --template-file jobs.yaml --parameter-overrides Environment=test \
  --no-execute-changeset
aws cloudformation describe-stack-events --stack-name jobs-test --max-items 10
```

A **change set** shows what would happen before it happens. The word to look for is **Replacement: True**. Some properties, such as the name of a queue or the engine of a database, cannot be changed in place. CloudFormation then creates a new resource and deletes the old one, with its data.

If something fails, the stack goes back to its last state by itself. To find the reason, read the events from the bottom up, and look for the **first** `CREATE_FAILED` or `UPDATE_FAILED`. Later ones say only "cancelled". If the way back fails too, the stack is in `UPDATE_ROLLBACK_FAILED`. Fix the cause, for example a resource that was deleted by hand, and continue the rollback.

**Drift detection** compares the stack with reality and shows what was changed by hand.

### The CDK

The **CDK** (Cloud Development Kit) lets you write a program in TypeScript, Python or another language that produces a CloudFormation template.

```typescript
import { Duration, Stack } from "aws-cdk-lib";
import { Runtime, Function, Code } from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";

export class JobsStack extends Stack {
  constructor(scope: Construct, id: string) {
    super(scope, id);
    const failed = new Queue(this, "Failed", {
      retentionPeriod: Duration.days(14),
    });
    const jobs = new Queue(this, "Jobs", {
      visibilityTimeout: Duration.seconds(180),
      deadLetterQueue: { queue: failed, maxReceiveCount: 5 },
    });
    const worker = new Function(this, "Worker", {
      runtime: Runtime.PYTHON_3_13,
      handler: "app.handler",
      code: Code.fromAsset("worker"),
      timeout: Duration.seconds(30),
    });
    worker.addEventSource(new SqsEventSource(jobs));
  }
}
```

A few lines create queues, a function, its role and the right policy. `cdk diff` shows the changes, and `cdk deploy` runs them. Read the diff, because defaults do a lot that you did not write. One trap: the second argument, such as `"Jobs"`, is the identity. If you rename it, the resource is replaced.

### Comparing tools

| Tool | Language | State | Strength |
|---|---|---|---|
| CloudFormation | YAML, JSON | in AWS | no extra tool, rollback |
| CDK | TypeScript, Python and others | in AWS | reuse by normal code |
| SAM | YAML | in AWS | short templates and local tests for Lambda |
| Terraform, OpenTofu | HCL | a file that you store | many providers, clear plans |

What matters is one tool per resource. If two tools or a tool and a human change the same thing, they undo each other's work.

### Good habits

- Several smaller stacks by life: network, data, app. The app changes daily and the network seldom.
- Turn on **termination protection** for stacks with data, and `Retain` in the template.
- No secrets in templates. Refer to Secrets Manager.
- Names that AWS creates are safer than fixed names, because a replacement needs both to exist for a moment.
- **StackSets** put the same stack into many accounts and Regions.

### Exercise

A colleague changes `QueueName` in the template above from `jobs-live` to `work-live` and wants to deploy to production at noon. What happens, and what is the safe way?

### Solution

The name of a queue cannot change, so CloudFormation creates `work-live` and then deletes `jobs-live` with all waiting messages. Producers that know the old URL get errors. The change set shows `Replacement: True`.

The safe way: add a second queue with the new name, let the consumers read both, move the producers, wait until the old queue is empty, and remove it in a later deployment. Best of all, do not rename. The name has no effect on users.

### Key points

- Infrastructure as code gives review, history and repeatable environments.
- Read the change set, and stop at replacements of resources with data.
- Protect data with DeletionPolicy Retain and termination protection.
- The first failed event shows the reason, and the later ones are results.
- One resource belongs to exactly one tool.

### Questions

Question: What is a change set, and what do you look for in it?
Answer: It is a preview of what CloudFormation will add, change or remove. Look for replacements and deletions of resources that hold data or that others depend on, because a replacement means a new resource and the loss of the old one.

Question: A CloudFormation update failed and the stack rolled back. How do you find the cause?
Answer: Open the stack events and find the earliest failed event, since the later ones are only cancellations. Its status reason contains the error of the service, such as a missing permission or a name that already exists. CloudTrail helps if the message is unclear.

Question: How does the CDK relate to CloudFormation?
Answer: A CDK program produces a CloudFormation template and deploys it as a stack. You gain loops, functions, types and ready constructs with safe defaults. Limits, rollback and replacement rules are still those of CloudFormation.

Question: Someone changed a security group by hand that a stack manages. What are the consequences?
Answer: The real state differs from the template, which is called drift. The next update may overwrite the change or fail. Find it with drift detection, put the wanted change into the template, and limit the rights to change production by hand.

## Pipelines and safe deployments
A deployment is the moment in which most systems break. Two things make it safe: every change takes the same automatic way, and a bad change reaches few users and can be taken back within minutes.

### The way of a change

1. **Build** once: compile, test, make an image or package with a unique version.
2. Scan it for known holes and secrets.
3. Deploy the **same** package to test, run tests against it.
4. Deploy it to production in steps, and watch alarms.

Building again for production is a mistake. The second build may contain other library versions than the one that you tested. Only the settings differ between environments.

### Tools

| Service | Does |
|---|---|
| CodeBuild | runs build commands in a container |
| CodePipeline | connects source, build, test, approval and deployment |
| CodeDeploy | moves traffic for EC2, Lambda and ECS |
| ECR, CodeArtifact | store images and packages |

Many teams use the build system of their Git host in place of the first two. The rules are the same. Sign in to AWS by OIDC with a role per environment, and not with stored keys. The role for production trusts only the protected branch or environment.

```yaml
version: 0.2
phases:
  pre_build:
    commands:
      - TAG=${CODEBUILD_RESOLVED_SOURCE_VERSION:0:12}
      - aws ecr get-login-password | docker login --username AWS
        --password-stdin $REGISTRY
  build:
    commands:
      - docker build -t $REGISTRY/orders-api:$TAG .
      - docker run --rm $REGISTRY/orders-api:$TAG pytest -q
  post_build:
    commands:
      - docker push $REGISTRY/orders-api:$TAG
```

This is a `buildspec.yml` for CodeBuild. The tag is the commit, so each running image can be traced to its code.

### Ways to deploy

| Way | How | Going back | Weakness |
|---|---|---|---|
| All at once | stop old, start new | deploy again | downtime |
| Rolling | replace a few at a time | slow, roll again | two versions at once |
| Blue/green | a full new set, switch traffic | switch back in seconds | double capacity for a time |
| Canary | 5 percent of traffic first, then all | set back to 0 percent | needs good metrics |

For Lambda, CodeDeploy moves an alias from the old to the new version in steps. For ECS, blue/green uses two target groups and switches the listener. ECS can do blue/green itself or through CodeDeploy.

### Let alarms decide

Nobody looks at graphs at each deployment. Connect alarms to it. This program shows the decision that a canary tool makes:

```python
def judge(old_errors, old_total, new_errors, new_total, least=500, factor=2.0):
    if new_total < least:
        return "wait"
    old_rate = old_errors / old_total
    new_rate = new_errors / new_total
    return "roll back" if new_rate > max(0.005, old_rate * factor) else "continue"


print(judge(40, 20_000, 0, 120))
print(judge(40, 20_000, 3, 1_000))
print(judge(40, 20_000, 14, 1_000))
```

Output:
```text
wait
continue
roll back
```

With 120 requests, nothing can be said yet. Zero errors in a small sample prove little. The fixed lower bound of 0.5 percent avoids a rollback because of three unlucky errors.

### The database is the hard part

Code can go back in seconds, and a changed table cannot. During a rolling or canary deployment, the old and the new code run **at the same time** on the same database. So each change of the schema must work with both. The method is **expand and contract**:

1. Expand: add the new column, which may be empty. Old code ignores it.
2. Deploy code that writes both columns, and copy old rows in small groups.
3. Deploy code that reads the new column.
4. Contract: remove the old column, weeks later.

Every step can be undone without losing data.

### Deploy and release are two things

A **feature flag** puts code into production without showing it. You turn it on for employees, then for 1 percent, then for all. If something is wrong, you turn it off without a deployment. **AWS AppConfig** stores flags, rolls them out in steps and goes back when an alarm rises. Remove old flags, or your code becomes a maze.

### Before and after

- A deployment is small, happens in working hours, and one person watches it.
- The way back is known and tested.
- Smoke tests run right after it: sign in, search, order.
- Metrics carry the version, so that you can compare.

### Exercise

You must rename the column `mail` to `email` in a table with 30 million customers. The service has 12 copies and deploys rolling, five times a day. Write the plan.

### Solution

1. Add the column `email`, nullable. This is instant in modern databases.
2. Deploy version A: it writes `mail` and `email`, and reads `mail`.
3. Copy `mail` to `email` for old rows, 5,000 at a time with pauses. Check that no row differs.
4. Deploy version B: it reads `email`, and still writes both.
5. After a week without problems, deploy version C, which uses only `email`.
6. Remove the column `mail` in a later migration.

A direct rename breaks all copies of the old code in the moment it runs. And going back to the old version would be impossible.

### Key points

- Build once, and deploy the same package to every environment.
- Blue/green goes back fastest, and a canary limits the damage to few users.
- Automatic rollback needs alarms on error rate and latency, and enough traffic.
- Change databases with expand and contract, since two code versions run together.

### Questions

Question: Compare blue/green and canary deployments.
Answer: Blue/green prepares a complete new environment and switches all traffic at once, so going back is just another switch. A canary sends a small share of real traffic to the new version and grows it while metrics stay good, so a fault hits few users. They can be combined, by shifting the traffic to green in steps.

Question: Why should you build an artifact only once?
Answer: A second build can pick up other library versions or a changed base image, so production would run something that nobody tested. One artifact with a unique version moves through all environments, and only the configuration changes.

Question: How do you make a breaking database change with zero downtime?
Answer: With expand and contract. Add the new structure in a compatible way, write to both, copy the old data, switch reads, and remove the old structure in a later release. At each step, the current and the previous version of the code work with the schema.

Question: How does a build system outside AWS deploy without stored credentials?
Answer: It gets a signed OIDC token for each run and exchanges it for temporary credentials of a role. The trust policy checks the repository and the branch or environment. Each environment has its own role with only the rights that the deployment needs.
