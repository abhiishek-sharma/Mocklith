---
title: Load balancing, scaling, DNS and content delivery
level: intermediate
---

## Load balancers and target groups
One server is a single point of failure, and it has a limit. With two servers you need something that shares the traffic, notices when a server is broken, and gives users one address. This is a **load balancer**. On AWS the service is called Elastic Load Balancing.

### Three kinds

| Kind | Works with | Special features | Use for |
|---|---|---|---|
| Application (ALB) | HTTP, HTTPS, gRPC, WebSocket | routing by path, host, header | web apps and APIs |
| Network (NLB) | TCP, UDP, TLS | very high load, fixed IP addresses | other protocols, PrivateLink |
| Gateway (GWLB) | IP packets | sends traffic through security appliances | firewalls of other vendors |

The old Classic Load Balancer still exists, but new systems should not use it.

### The parts of an ALB

- A **listener** waits on a port, for example 443, with a TLS certificate from AWS Certificate Manager (ACM).
- **Rules** look at the request and choose an action: forward, redirect, or return a fixed answer.
- A **target group** is a set of servers, IP addresses or a Lambda function, with a health check.

```bash
aws elbv2 create-target-group --name orders-api \
  --protocol HTTP --port 8080 --vpc-id "$VPC_ID" --target-type ip \
  --health-check-path /health --health-check-interval-seconds 15 \
  --healthy-threshold-count 2 --unhealthy-threshold-count 3

aws elbv2 create-rule --listener-arn "$LISTENER_ARN" --priority 10 \
  --conditions Field=path-pattern,Values='/api/orders/*' \
  --actions Type=forward,TargetGroupArn="$TARGET_GROUP_ARN"
```

One ALB can serve many services: `/api/orders/*` goes to one group and `shop.example.com` to another. A second listener on port 80 has only one job, to redirect to HTTPS.

An ALB needs subnets in at least two zones. It scales by itself, and its addresses change. So never store its IP address. Use its DNS name.

### Health checks

The load balancer calls the health path of each target. A target that fails some checks in a row gets no more requests. If **all** targets of a group are unhealthy, the ALB sends requests to all of them, in the hope that some answer.

What should `/health` test? If it checks the database, a short problem of the database makes every server unhealthy at once, and the group may replace them all, which helps nobody. A good health path says "this process can answer". Watch the database with an alarm.

### What your app sees

The connection to the app comes from the load balancer. The address of the client is in the header `X-Forwarded-For`, and the original protocol in `X-Forwarded-Proto`. An app that does not know this creates links with `http://` or redirects forever.

A client can send its own `X-Forwarded-For`, and the ALB adds the true address at the end. So trust only the last entry that your own load balancer wrote.

### Taking a server out

When a target leaves the group, the ALB stops sending new requests and waits for running ones. This is the **deregistration delay**, 300 seconds by default. For short requests, 30 seconds make deployments much faster. The app must cooperate: on the signal `SIGTERM` it finishes open requests and then ends.

### Sticky sessions

With **sticky sessions** a cookie ties a user to one server. It hides the problem that the session is in the memory of that server. When the server goes, the session is lost, and load is uneven. Store sessions in a database or cache, so that any server can answer.

### Reading errors

| Code from the ALB | Meaning | First check |
|---|---|---|
| 502 | the target closed the connection or sent rubbish | crash, or keep-alive of the app shorter than 60 s |
| 503 | no target is registered | the service has no running copies |
| 504 | the target did not answer in time | slow query, or a security group that blocks |
| 460 | the client left before the answer | a client timeout that is too short |

The 502 has a subtle cause. The ALB keeps idle connections for 60 seconds. If your app closes them after 5 seconds, the ALB sometimes sends a request on a connection that is just being closed. Set the keep-alive time of the app a little above that of the ALB.

The metrics show two different counts. `HTTPCode_Target_5XX_Count` are errors of your app, and `HTTPCode_ELB_5XX_Count` are made by the load balancer itself.

### Exercise

After each deployment, some users get a 502 or 503 for a few seconds. The app starts in 20 seconds and handles requests in under a second. The health check runs every 30 seconds with a threshold of five. Suggest changes.

### Solution

- Start new copies first, and remove old ones only when the new ones are **healthy**. With five checks every 30 seconds this takes 150 seconds, so use an interval of 10 seconds and a threshold of two.
- Let the app handle `SIGTERM`: stop accepting connections, finish the open requests, then exit. This removes the 502s.
- Lower the deregistration delay to about 30 seconds, which is enough for requests of one second.
- Set the keep-alive time of the app to 65 seconds or more.

The 503 came from a moment without any healthy registered target, and the first change prevents it.

### Key points

- ALB for HTTP with smart routing, NLB for TCP and UDP or fixed addresses.
- A listener has rules, and rules send requests to target groups.
- The health path should test the process, not every system behind it.
- 503 means no targets, 504 means a slow or unreachable target, and 502 a broken answer.

### Questions

Question: When do you choose a Network Load Balancer over an Application Load Balancer?
Answer: For protocols other than HTTP, for very high connection counts with low delay, when clients need fixed IP addresses, or as the front of a PrivateLink service. If you need routing by path or host, redirects or WAF, choose the ALB.

Question: What should a health check endpoint test?
Answer: Whether this copy of the app can serve requests, quickly and without side effects. If it includes shared systems like the database, one short outage marks all copies unhealthy at once and may cause a wave of replacements. Shared systems belong in monitoring.

Question: Users see 504 errors from the load balancer. How do you investigate?
Answer: 504 means that the target did not answer in time. Compare TargetResponseTime with the timeout, look for slow queries or outside calls, and check whether the security group of the target allows the load balancer. Access logs show which paths and targets are affected.

Question: How does your application learn the IP address of the client behind an ALB?
Answer: From the X-Forwarded-For header, since the TCP connection comes from the load balancer. Clients can send a false value, so only the entry that the load balancer appended at the end can be trusted.

## Auto Scaling groups and scaling policies
Your shop needs 3 servers at night and 20 on Friday evening. With a fixed number you either waste money or lose customers. An **Auto Scaling group** (ASG) keeps the right number of instances running, and it replaces broken ones even when you never scale at all.

### The parts

- A **launch template** describes a new instance: image, type, role, security groups, user data. It has versions.
- The **group** has a list of subnets in several zones, and three numbers: minimum, desired and maximum.
- **Policies** change the desired number.

```bash
aws autoscaling create-auto-scaling-group \
  --auto-scaling-group-name web \
  --launch-template "LaunchTemplateName=web,Version=\$Latest" \
  --min-size 2 --desired-capacity 3 --max-size 20 \
  --vpc-zone-identifier "$APP_SUBNET_A,$APP_SUBNET_B" \
  --target-group-arns "$TARGET_GROUP_ARN" \
  --health-check-type ELB --health-check-grace-period 90
```

The group spreads instances evenly over the zones. `--health-check-type ELB` matters. Without it, the group only replaces instances whose machine fails. If the app crashes and the machine is fine, nothing happens. The **grace period** gives new instances time to start before their health counts.

### Kinds of policies

| Policy | How it works | Good for |
|---|---|---|
| Target tracking | keeps a metric near a value, such as 50 percent CPU | almost always the first choice |
| Step scaling | adds more, the further the alarm is exceeded | sharp jumps |
| Scheduled | sets numbers at fixed times | known patterns, such as office hours |
| Predictive | learns daily and weekly patterns | slow starts with regular load |

Target tracking works like a thermostat. The new number is about the current number times the metric divided by the target.

```python
import math


def desired(current, metric, target, low, high):
    wanted = math.ceil(current * metric / target)
    return max(low, min(high, wanted))


for load in (50, 80, 20, 400):
    print(load, desired(current=4, metric=load, target=50, low=2, high=20))
```

Output:
```text
50 4
80 7
20 2
400 20
```

Growing happens quickly and shrinking slowly, so that the group does not swing up and down. This up and down is called **flapping**.

### Which metric?

CPU is a good start for work that computes. For an app that mostly waits for a database, CPU stays low while users wait. Then `ALBRequestCountPerTarget`, the number of requests per server, is better. For workers that read a queue, scale by the number of waiting messages **per worker**. A good metric falls when you add servers. If a metric does not get better with more servers, such as the CPU of the database, it is useless for scaling.

### Speed

Count the seconds from the jump in load to a server that works: the metric needs a minute or two, the machine starts, the software starts, the health check passes. Ways to be faster:

- Images with everything installed, instead of long user data.
- A **warm pool**: prepared instances that are stopped and start quickly.
- Scale at 50 percent and not at 85, so that there is room while new servers come.
- Scheduled scaling before a known event.

### Servers without a memory

Instances disappear at any time. So nothing important may exist only on them: sessions go to a cache, uploads to S3, logs to CloudWatch. **Lifecycle hooks** pause an instance before it ends, so that it can finish a job or send its last logs. For workers with long jobs, an instance can protect itself from being removed while it works.

### Updating the group

A new launch template version does not change running instances. An **instance refresh** replaces them step by step, and keeps a minimum healthy percentage. It can stop at checkpoints and go back when an alarm rises.

A group can mix instance types and combine On-Demand with Spot. For example, two On-Demand instances as the base and everything above on Spot, over six types.

### Exercise

Workers read videos from a queue. Each video takes 2 minutes, and one worker handles one video at a time. A video should be finished within 10 minutes after it arrives. Which metric and target do you use, and how many workers are needed for 60 waiting videos?

### Solution

A worker finishes 5 videos in 10 minutes. So at most 5 waiting videos per worker are acceptable, and starting a new worker also takes time, so choose a target of 4. The metric is the number of visible messages divided by the number of running workers, which you publish as a custom metric or build with metric math. For 60 videos, 60 / 4 = 15 workers. CPU would be a bad metric: it stays the same, whether 5 or 500 videos wait.

### Key points

- An ASG keeps the desired number of healthy instances in several zones.
- Turn on ELB health checks, otherwise a crashed app is never replaced.
- Start with target tracking, and choose a metric that falls when servers are added.
- Instances must keep nothing that you cannot lose.
- An instance refresh rolls out a new image.

### Questions

Question: The app on one instance has crashed, but the Auto Scaling group does not replace it. Why?
Answer: By default the group only checks the state of the machine, and the machine is running. Set the health check type to ELB, so that an instance which fails the load balancer's check is replaced after the grace period.

Question: What is target tracking?
Answer: You give a metric and a target value, for example 50 percent average CPU, and AWS adds or removes instances to stay near it. It scales out fast and in slowly. The metric must react to the number of instances, or the policy cannot reach its target.

Question: Why is CPU often the wrong metric for queue workers?
Answer: A worker that is busy has the same CPU use whether ten or ten thousand messages wait. The number of waiting messages per worker shows how far the group is behind. Set the target from the processing time and the delay that you accept.

Question: Scaling out works, but users still see errors in the first minutes of a peak. What can you do?
Answer: Shorten the start with a prepared image or a warm pool, scale earlier with a lower target, and use scheduled or predictive scaling for known peaks. Check too that the health check lets new instances in quickly, and that a queue or cache absorbs the first wave.

## Route 53 and DNS on AWS
Users type `shop.example.com`, and a machine needs an address. **DNS** translates between them. **Route 53** is the DNS service of AWS. It also registers domains and checks whether targets are alive.

### Zones and records

A **hosted zone** holds the records of a domain. A **public** zone answers the whole internet. A **private** zone answers only inside the VPCs that you connect to it, for example `db.internal.example.com`.

| Type | Points to |
|---|---|
| A / AAAA | an IPv4 / IPv6 address |
| CNAME | another name |
| Alias (special to Route 53) | an AWS resource |
| MX | mail servers |
| TXT | text, for example proof of ownership |
| NS | the name servers of the zone |
| CAA | who may issue certificates |

### Alias and CNAME

A CNAME is not allowed at the top of a domain, so `example.com` itself cannot be one. This is a rule of DNS. An **alias** record solves this. From outside it looks like an A record, and Route 53 fills in the current addresses of your load balancer, CloudFront distribution or S3 website. Queries to alias records for AWS resources are free. So for AWS targets, always use an alias.

```json
{
  "Changes": [
    {
      "Action": "UPSERT",
      "ResourceRecordSet": {
        "Name": "example.com",
        "Type": "A",
        "AliasTarget": {
          "HostedZoneId": "Z0EXAMPLEZONE",
          "DNSName": "web-123456.eu-west-1.elb.amazonaws.com",
          "EvaluateTargetHealth": true
        }
      }
    }
  ]
}
```

`HostedZoneId` here is the zone of the load balancer, which AWS publishes for each Region, and not the ID of your own zone.

### TTL

The **time to live** says how many seconds a resolver may keep an answer. With a TTL of 86,400, some users go to the old address for a day after a change. Before a move, lower the TTL to 60, wait until the old TTL has passed, then change the record. Some programs ignore the TTL and keep the address until they restart. Java with certain settings is known for this.

### Routing policies

| Policy | Answer depends on | Example |
|---|---|---|
| Simple | nothing | one target |
| Weighted | a percentage | send 5 percent to a new version |
| Latency | which Region answers this user fastest | an app in two Regions |
| Failover | health of the primary | a static "sorry" page as the secondary |
| Geolocation | the country or continent of the user | language or legal rules |
| Geoproximity | distance, with a bias that you set | move load between Regions |
| Multivalue | health, returns several addresses | simple spreading |
| IP-based | the network of the client | partners with known networks |

Two of them sound alike. **Latency** is measured delay and picks the fastest Region. **Geolocation** is where the user is, and picks what you decided for that place, even if it is slower. For geolocation always add a default record, otherwise users from unknown places get no answer.

### Health checks and failover

A **health check** calls an endpoint from several places in the world. When it fails, Route 53 stops giving out that record. DNS failover takes at least the time to notice (for example three failed checks at 30 seconds) plus the TTL. So it takes some minutes, never zero.

Health checks come from the internet, so they cannot reach a private address. For private targets, base the health check on a CloudWatch alarm.

DNS changes during a disaster have a trap. To change records, you need the control plane of Route 53, which is a separate system from the one that answers queries. A robust design prepares failover records and health checks **before** the disaster, so that nothing has to be edited.

### When the domain does not work

1. `dig NS example.com` must show the four name servers of your hosted zone. If the registrar still points to others, no record that you create has any effect. After deleting and creating a zone, the name servers are new.
2. `dig shop.example.com @ns-server` asks the zone directly, without any cache.
3. Compare with a normal `dig`. If they differ, you see an old cached answer, and the number in the second column shows how many seconds it still lives.
4. Inside a VPC, a private zone with the same name **hides** the public one completely. A record that exists only in the public zone is then not found.

### Exercise

You move a shop from an old server to a new load balancer on Saturday at 06:00. The record has a TTL of 24 hours. Plan the change with as little risk as possible.

### Solution

1. By Thursday evening, lower the TTL of the record to 60 seconds. By Saturday morning all caches have the short TTL.
2. Test the new system with a direct request that names the host, for example `curl --resolve shop.example.com:443:<address>`.
3. On Saturday, use weighted records: 5 percent to the new target, then 50, then 100, and watch the errors.
4. If something fails, set the weight of the new target to zero. Within minutes, nearly everybody is back on the old server.
5. Keep the old server running for some days, because some resolvers ignore the TTL. Then raise the TTL again.

### Key points

- Use alias records for AWS targets. They also work at the top of the domain.
- The TTL decides how long old answers live, so lower it before a move.
- Latency picks the fastest Region, and geolocation picks by the user's place.
- DNS failover takes minutes and must be prepared before it is needed.

### Questions

Question: What is the difference between an alias record and a CNAME?
Answer: A CNAME points one name to another name and is not allowed at the top of a domain. An alias is a feature of Route 53 that looks like an A or AAAA record and follows the addresses of an AWS resource. It works at the top of the domain, and queries for AWS targets are free.

Question: What is the difference between latency and geolocation routing?
Answer: Latency routing sends users to the Region with the lowest measured delay for them. Geolocation sends them to the target you chose for their country or continent, for example for language or legal reasons. Geolocation needs a default record for places without a match.

Question: How fast is failover with Route 53?
Answer: Detection time plus the TTL, plus clients that ignore the TTL. With checks every 30 seconds, a threshold of three and a TTL of 60, expect two to three minutes. For faster failover, use several targets behind one load balancer or Global Accelerator, which keeps the same addresses.

Question: You created a record, but nobody can resolve it. What do you check first?
Answer: Whether the domain is delegated to this hosted zone. The NS records at the registrar must match the name servers of the zone. Then query one of those servers directly to separate a missing record from a cached negative answer.

## CloudFront, TLS certificates and protection at the edge
Your servers are in Ireland, and a user in Sydney opens your shop. Every picture travels around the world. **CloudFront** is the content delivery network of AWS. It keeps copies of your files in hundreds of edge locations and accepts connections near the user.

### How a request flows

1. The user connects to the nearest edge location. TLS ends there.
2. The edge looks in its **cache**. If it has a fresh copy, it answers at once. This is a **hit**.
3. On a **miss**, it asks the **origin**: an S3 bucket, a load balancer, API Gateway or any web server. The answer is stored for the next user.

Even answers that cannot be cached get faster, because the long part of the way uses the network of AWS and connections that are already open.

### Behaviors and the cache key

A **distribution** has one or more origins and a list of **behaviors**, which are rules by path.

| Path | Origin | Cache |
|---|---|---|
| `/assets/*` | S3 bucket | one year |
| `/api/*` | load balancer | off |
| default | S3 bucket | one minute |

The **cache key** decides which requests share a copy. By default it is host and path. A **cache policy** adds query strings, headers or cookies. Each addition splits the cache, so more requests are misses. An **origin request policy** sends values to the origin **without** putting them into the key. If your app needs a header but its answer does not depend on it, use that.

> A dangerous mistake: caching a page that depends on the user, without the session in the key. Then one customer sees the account page of another. Turn caching off for such paths, and send `Cache-Control: private, no-store` from the app.

### Changing cached files

The best way is never to change a file. Build tools put a hash into the name, as in `app.4f9c1.js`. This file gets `Cache-Control: max-age=31536000, immutable`. The page `index.html` that names it gets a short time. Then each release appears at once and nothing must be cleared.

For the rest there is **invalidation**:

```bash
aws cloudfront create-invalidation \
  --distribution-id "$DISTRIBUTION_ID" --paths "/index.html"
```

It removes copies at the edges. It does not remove copies in the browsers of the users.

### A private bucket behind CloudFront

With **origin access control** (OAC), CloudFront signs its requests to S3. The bucket stays private and allows only this distribution:

```json
{
  "Effect": "Allow",
  "Principal": { "Service": "cloudfront.amazonaws.com" },
  "Action": "s3:GetObject",
  "Resource": "arn:aws:s3:::example-site/*",
  "Condition": {
    "StringEquals": {
      "AWS:SourceArn": "arn:aws:cloudfront::111122223333:distribution/EXAMPLEID"
    }
  }
}
```

A single-page app needs one more setting. A request for `/orders/17` finds no such file, and S3 answers 403. Let CloudFront return `/index.html` with status 200 for this error, or rewrite the path with a small function.

For paid content, use **signed URLs** or signed cookies. They work like presigned URLs in S3, but at the edge and with caching.

### Certificates

**AWS Certificate Manager** issues public certificates and renews them by itself, as long as the DNS record that proves your ownership stays in place. A certificate for CloudFront must be created in the Region `us-east-1`, whatever your own Region is. A certificate for a load balancer must be in the Region of the load balancer.

### Code at the edge

- **CloudFront Functions** are tiny JavaScript functions for each request: rewrite a path, add a header, redirect. They run in less than a millisecond and cannot call other systems.
- **Lambda@Edge** can do more, such as calling a service, and is slower.

### Protection

**AWS WAF** filters web requests at CloudFront, an ALB or API Gateway. It has ready rule sets against SQL injection and known bad clients, and **rate-based rules** that block an address with too many requests. Run new rules in *count* mode first, look at what they would block, and only then switch to *block*.

**AWS Shield Standard** protects everybody against common network floods without any setup. Shield Advanced adds more for large targets. For this protection to help, attackers must not reach your origin directly. Let the security group of the load balancer accept only the managed prefix list of CloudFront.

### Exercise

After a release, some users see a broken page: the new HTML asks for a JavaScript file and gets 404. Others see the old version for hours. The cache time for all files is one day. Explain both effects and set the right cache headers.

### Solution

The old version is seen because `index.html` is cached for a day. The broken page appears when the new HTML is there, but the upload deleted or did not yet contain the script. Rules that solve both:

1. Script files have a hash in the name and `max-age=31536000, immutable`.
2. `index.html` has `max-age=0, must-revalidate` or a few seconds.
3. Upload the scripts first and the HTML last. Keep the old scripts for some weeks, because open browser tabs still ask for them.
4. Invalidate only `/index.html` after the release.

### Key points

- CloudFront answers near the user from a cache and asks the origin only on a miss.
- Keep the cache key small, and never cache personal pages.
- Files with a hash in the name can be cached for a year, and HTML only briefly.
- Certificates for CloudFront must be in us-east-1.
- Close the direct way to the origin, or WAF can be bypassed.

### Questions

Question: How do you serve a static site from S3 without a public bucket?
Answer: Put CloudFront in front with origin access control and allow only that distribution in the bucket policy. Block Public Access stays on. CloudFront adds HTTPS with your own domain, caching and WAF, and the bucket cannot be read directly.

Question: What is a cache key, and what happens if you add all headers to it?
Answer: It is the set of request values that must be equal for two requests to share a cached answer. With all headers in the key, almost every request is unique, the hit rate falls towards zero, and the origin takes the full load. Include only values that change the answer.

Question: A user sees the account page of another user. CloudFront is in front. What went wrong?
Answer: A personalized page was cached without the session in the cache key, so the first user's page went to the next ones. Invalidate it at once, turn caching off for these paths, and send Cache-Control: private, no-store. Then check logs to see who was affected.

Question: Why must you stop users from calling the load balancer directly when you use CloudFront and WAF?
Answer: An attacker who knows the address of the load balancer can go around all rules at the edge. Allow only CloudFront's managed prefix list in the security group, and check a secret header that CloudFront adds, or use a private origin inside the VPC.
