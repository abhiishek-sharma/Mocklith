---
title: Networks and traffic
level: intermediate
---

## A global VPC with regional subnets, routes and NAT
A database should be reachable by your app and by nobody else. For that you need a private network. In Google Cloud, a **VPC network** (Virtual Private Cloud) is **global**: it exists in all regions at once. Its **subnets** are **regional**, so each covers all zones of one region.

This is different from other large clouds, where a network belongs to one region. A machine in Belgium and one in Mumbai in the same VPC talk over private addresses, with no extra link.

### Address ranges

A subnet has a range in **CIDR** notation. The number after the slash says how many of the 32 bits are fixed, so `/20` leaves 4,096 addresses. The network itself has no range. You give ranges only to subnets. Google keeps **four** addresses in the main range of each subnet: the first two and the last two.

```python
import ipaddress

ranges = {
    "apps-eu": "10.10.0.0/20",
    "apps-asia": "10.20.0.0/20",
    "pods-eu": "10.64.0.0/14",
}
nets = {name: ipaddress.ip_network(text) for name, text in ranges.items()}
for name, net in nets.items():
    print(f"{name:10}{str(net):15}{net.num_addresses:>8}")

new = ipaddress.ip_network("10.66.0.0/16")
print([name for name, net in nets.items() if net.overlaps(new)])
```

Output:
```text
apps-eu   10.10.0.0/20       4096
apps-asia 10.20.0.0/20       4096
pods-eu   10.64.0.0/14     262144
['pods-eu']
```

The last line finds a new range that would collide. Networks with overlapping ranges cannot be connected, so keep one list for the whole company.

You can make a subnet **larger** later without an interruption, but never smaller. A subnet can also have **secondary ranges**. GKE takes the addresses of its pods from them, and they must be large.

```bash
gcloud compute networks create shop --subnet-mode=custom
gcloud compute networks subnets create apps-eu \
  --network=shop --region=europe-west1 --range=10.10.0.0/20 \
  --enable-private-ip-google-access --enable-flow-logs
```

Use `custom` mode. The mode `auto` creates a subnet in every region with ranges that are the same everywhere, so two such networks can never be connected. Each new project may also have a network called `default`, with rules that open SSH and RDP to the world. Delete it, and forbid it with the organization policy `compute.skipDefaultNetworkCreation`.

### Routes

- **Subnet routes** exist by themselves for each subnet. So everything in the VPC knows the way to everything else, across regions.
- The **default route** `0.0.0.0/0` leads to the internet.
- **Static routes** are written by you, for example to a firewall machine.
- **Dynamic routes** come from **Cloud Router**, which exchanges ranges with your office by the protocol BGP. With **global** dynamic routing, all regions of the VPC learn them, and with **regional** only the region of the router.

A route alone opens nothing. The firewall, the topic of the next lesson, decides as well.

There is no "public subnet" as in other clouds. Whether a machine can be reached depends on the machine: does it have an external address, and does a firewall rule allow it?

### Going out with Cloud NAT

A machine without an external address cannot reach the internet, not even for updates. **Cloud NAT** lets it start connections to the outside, and nothing from outside can start one to it.

```bash
gcloud compute routers create nat-eu --network=shop \
  --region=europe-west1
gcloud compute routers nats create nat-eu --router=nat-eu \
  --region=europe-west1 --nat-all-subnet-ip-ranges \
  --nat-external-ip-pool=nat-ip-1,nat-ip-2 \
  --enable-dynamic-port-allocation --enable-logging
```

Cloud NAT is no machine in the path. Each host does the translation itself, so there is no bottleneck and no single point of failure in one zone. It belongs to **one region**, so each region with private machines needs its own.

With `--nat-external-ip-pool` you use fixed addresses, which a partner can put on a list. Each address has about 64,000 ports, and each VM gets a share, at least 64 by default. A program that opens very many connections to the same target uses its share up, and the metric for dropped packets shows `OUT_OF_RESOURCES`. The remedies: reuse connections, allow more ports per VM, or let the share grow with **dynamic port allocation**.

Traffic to Google's own services does not have to go through NAT. The third lesson of this chapter shows how.

### External addresses

An external address is **ephemeral** (it changes when the machine stops) or **static**. A static address that nobody uses costs money too. With the organization policy `compute.vmExternalIpAccess`, you forbid external addresses except for a few machines.

### Exercise

A VM in the subnet `apps-asia` has no external address. In `europe-west1`, Cloud NAT is set up for all subnets, and machines there can download packages. The VM in Asia cannot. A colleague says "but the network is global". What is the mistake?

### Solution

The network is global, and Cloud NAT is not. It works for one region. The VM in Asia needs a Cloud Router and a NAT configuration in its own region. Private connections between the two regions work without it, because subnet routes are global.

### Key points

- The VPC is global, and subnets are regional and cover all zones.
- A subnet can grow but not shrink, and Google keeps four addresses.
- An external address and a firewall rule make a machine reachable, not a kind of subnet.
- Cloud NAT is regional and allows only connections from inside.

### Questions

Question: Two servers in different regions are in the same VPC network. What do you need so that they can talk privately?
Answer: Only a firewall rule that allows the traffic. The network is global and has routes between its regional subnets. No peering or VPN is needed inside one network. Traffic between regions costs money, though, and has the delay of the distance.

Question: How does a Google Cloud VPC differ from one in AWS?
Answer: It is global with regional subnets, while in AWS the VPC is regional and each subnet belongs to one zone. Google Cloud has no subnets that are public by their route table. A machine is reachable through its external address and firewall rules, and firewall rules are set for the network.

Question: Why should you not use the default network?
Answer: Its ranges are the same in every project, so two of them cannot be connected, it has subnets in every region, and its rules allow SSH and RDP from everywhere. I create a network in custom mode with planned ranges and block the default one by policy.

Question: Machines behind Cloud NAT lose some connections to one partner address under load. What do you check?
Answer: The NAT logs and the metric for dropped packets with the reason OUT_OF_RESOURCES. Then the VMs have used up their ports for this target. I would reuse connections in the program, raise the ports per VM or turn on dynamic allocation, and add another NAT address.

## Firewall rules, policies and finding blocked traffic
Routes give a packet its way. The firewall decides whether it may go. In Google Cloud, the firewall is not a machine at the border. It works at **each single VM**, also between two machines of the same subnet.

### Rules

Each rule has a direction (ingress for incoming, egress for outgoing), a priority from 0 to 65535, an action, a source or target, and protocols with ports. The **lowest number** wins. If an allow rule and a deny rule have the same number, **deny** wins.

Every network has two rules that you do not see, with the last priority 65535: **all incoming traffic is denied**, and **all outgoing traffic is allowed**. The firewall is **stateful**, so answers to an allowed connection pass by themselves.

This means a new network of your own is closed. Machines of the same subnet cannot reach each other either, until a rule allows it. This surprises people who come from other clouds.

### Choosing the machines

A rule applies to all machines of the network, or only to some:

- **Network tags**: a word on the machine, such as `web`. Simple, but whoever may edit the machine can add a tag and thus open it.
- **Service accounts**: the rule is for machines that run as this account. Better, since attaching an account needs its own right.
- **Secure tags**: tags that are managed through IAM, for the newer firewall policies. Best for large companies.

```bash
gcloud compute firewall-rules create db-from-api \
  --network=shop --direction=INGRESS --priority=1000 \
  --action=ALLOW --rules=tcp:5432 \
  --source-service-accounts=api@shop-prod-4821.iam.gserviceaccount.com \
  --target-service-accounts=db@shop-prod-4821.iam.gserviceaccount.com
gcloud compute firewall-rules create health-checks \
  --network=shop --action=ALLOW --rules=tcp:8080 \
  --source-ranges=130.211.0.0/22,35.191.0.0/16 --target-tags=web
gcloud compute firewall-rules create ssh-from-iap \
  --network=shop --action=ALLOW --rules=tcp:22 \
  --source-ranges=35.235.240.0/20
```

The second and third rule are in nearly every project. The first of the two lets health checks and the global load balancer in, and the other lets administrators in through Identity-Aware Proxy.

### Policies above the rules

Classic rules belong to one network. **Firewall policies** collect many rules in one object, and they can be attached higher:

1. **Hierarchical policies** on the organization or a folder are read first.
2. Then come the classic VPC firewall rules.
3. Then come global and regional **network firewall policies**.
4. At the end stand the implied rules.

(You can move step 3 before step 2 with a setting of the network.) A rule in a policy can also say `goto_next`, which means "I do not decide, ask the next level". So a security team can forbid SSH from the internet for the whole company, and leave the rest to the projects.

Network firewall policies can do more than classic rules: filter by domain name, by country, by lists of known bad addresses, and with a paid level look into the traffic for attacks.

### Closing the way out

By default, each machine may call the whole world. A program that was hacked uses this first. For sensitive networks:

1. An egress rule with priority 65000 that denies `0.0.0.0/0`.
2. Rules with lower numbers for what is needed: the database, the private addresses of Google's APIs, a partner.

### Finding the fault

First the symptom: a **timeout** means that the packet disappeared (firewall, route, no machine). **Connection refused** means that the machine answered, and no program listens on the port.

```bash
gcloud network-management connectivity-tests create api-to-db \
  --source-instance=projects/shop-prod-4821/zones/europe-west1-b/\
instances/api-1 \
  --destination-instance=projects/shop-prod-4821/zones/europe-west1-c/\
instances/db-1 \
  --destination-port=5432 --protocol=TCP
gcloud network-management connectivity-tests describe api-to-db \
  --format="yaml(reachabilityDetails)"
```

**Connectivity Tests** reads your configuration, goes through the path step by step and names the rule that blocks it. No packet is needed for that, though for many targets it also sends real ones.

**Firewall Rules Logging** is turned on per rule. The implied deny does not log. So for a search, add your own deny rule with priority 65534 and logging. **VPC Flow Logs** show who spoke with whom, as a sample and not as every packet.

> A rule can be right and not apply. Check that the machine really has the tag or the account, and that the rule belongs to the right network. Both mistakes are more common than a wrong port.

### Exercise

A new network has two rules: priority 1000, allow `tcp:443` from `0.0.0.0/0` for the tag `web`; priority 1000, deny `tcp:443` from `203.0.113.0/24` for all machines. Can a client at `203.0.113.9` reach a web server? Can the web server reach the API machine on port 8080 in the same subnet?

### Solution

The client cannot. Both rules match with the same priority, and then deny wins. The web server cannot reach the API either, because no rule allows incoming 8080, and the implied rule denies it, also inside one subnet. Add an ingress rule for `tcp:8080` with the account of the web servers as the source and that of the API as the target.

### Key points

- Incoming traffic is denied by default, also inside a subnet, and outgoing traffic is allowed.
- The lowest priority number wins, and deny wins for equal numbers.
- Select machines by service account or secure tag and not by a plain network tag.
- Allow the ranges of health checks and of IAP explicitly.

### Questions

Question: What are the implied firewall rules of a VPC network?
Answer: Two rules with the last priority: deny all ingress and allow all egress. They cannot be removed, but any rule with a lower number overrides them. The firewall is stateful, so replies need no rule.

Question: Why prefer service accounts over network tags in firewall rules?
Answer: Anyone who may edit a VM can change its network tags and thereby open ports to it. Changing the service account needs the right to act as that account. Secure tags, which are controlled by IAM, solve the same problem in firewall policies.

Question: Two VMs in the same subnet cannot reach each other. Is that a fault?
Answer: Not necessarily. The firewall works at each VM, and without an allow rule all ingress is denied, even within one subnet. I would add a rule for exactly the ports and machines needed, and confirm with Connectivity Tests.

Question: How can a central team make sure that no project opens SSH to the internet?
Answer: With a hierarchical firewall policy on the organization or folder that denies port 22 from the internet. It is evaluated before the rules of the networks, so projects cannot override it. An allow rule for the IAP range stands before it.

## Private access to Google services and Cloud DNS
A machine without an external address wants to read a bucket. Cloud Storage has a public name, `storage.googleapis.com`. Must the traffic leave through NAT? And how does your app reach a Cloud SQL database that lives in a network of Google? There are three mechanisms with similar names, and interviewers like to ask for the difference.

### Private Google Access

This is a switch **on a subnet**. With it, machines without an external address reach the Google APIs, for example Cloud Storage and BigQuery. The traffic stays in Google's network. It costs nothing extra and belongs on every subnet.

```bash
gcloud compute networks subnets update apps-eu \
  --region=europe-west1 --enable-private-ip-google-access
```

The names still resolve to public addresses, and the network needs its default route to them. If you do not want such a route, use special ranges:

| Name | Range | For |
|---|---|---|
| `private.googleapis.com` | `199.36.153.8/30` | nearly all APIs |
| `restricted.googleapis.com` | `199.36.153.4/30` | only APIs that VPC Service Controls supports |

You point `*.googleapis.com` in a private DNS zone to one of them, and add a route for this range. For machines in your office that come over a VPN, this is the way too.

### Private services access

Managed products such as Cloud SQL, Memorystore or AlloyDB run in a network that belongs to Google. With **private services access**, this network is **peered** with yours. You first set aside a range:

```bash
gcloud compute addresses create google-services --global \
  --purpose=VPC_PEERING --prefix-length=16 --network=shop
gcloud services vpc-peerings connect --network=shop \
  --service=servicenetworking.googleapis.com \
  --ranges=google-services
```

The database then gets a private address from this range. Two consequences:

- The range must be large enough and must not overlap with others. A `/16` is comfortable, and a `/24` is often used up quickly.
- Peering is **not transitive**. A second network that is peered with `shop` does **not** reach the database. This is a frequent surprise.

### Private Service Connect

**Private Service Connect** (PSC) is the newer way. You create an **endpoint** in your network, one private address that leads to **one service**: the Google APIs, a Cloud SQL instance, or a service of another company.

| Question | Private Google Access | Private services access | Private Service Connect |
|---|---|---|---|
| Leads to | Google APIs | managed products in a peered network | one service each |
| What you see | public names | addresses from a range set aside | one address per service |
| Address planning | none | large range | very little |
| From the office or other networks | with extra DNS | limited | yes, reachable like your own address |

PSC also goes in the other direction. You can **publish** your own service behind an internal load balancer, and another company connects to it with an endpoint. The networks stay separate, and overlapping ranges do not matter. It leads in one direction only.

### From Cloud Run into your network

Cloud Run does not live in your VPC. To reach a private address, it needs **Direct VPC egress**: each copy takes an address from a subnet that you name.

```bash
gcloud run services update api --region=europe-west1 \
  --network=shop --subnet=run-eu --vpc-egress=private-ranges-only
```

`private-ranges-only` sends only private targets through your network. With `all-traffic`, everything goes through it, and then the internet needs Cloud NAT. The older way is a **Serverless VPC Access connector**, a few small machines in between. Give the subnet enough room, since each copy uses addresses, and during a new release there are old and new copies together.

### Cloud DNS

**Cloud DNS** answers for names. A **public zone** is for the world. A **private zone** is visible only in the networks that you name.

```bash
gcloud dns managed-zones create internal --visibility=private \
  --networks=shop --dns-name=internal.example.com. \
  --description="internal names"
gcloud dns record-sets create db.internal.example.com. \
  --zone=internal --type=A --ttl=60 --rrdatas=10.10.2.5
```

- Machines get names by themselves, such as `api-1.europe-west1-b.c.shop-prod-4821.internal`.
- A **forwarding zone** sends questions about names of your office to its DNS servers.
- An **inbound server policy** gives Cloud DNS an address in your network, so that the office can ask it.
- A **peering zone** lets one network use the zones of another.

Records have a **TTL**, the time for which others may remember the answer. Before a move, lower it to a minute, wait until the old time has passed, and then change the address.

### When a private connection does not work

1. Which address does the name give, **asked from the place where the program runs**?
2. Is there a route to it, also from the other side back?
3. Does an egress rule of your firewall block it?
4. Is it a peered network behind another peered one? Then it cannot work.

### Exercise

`shop` has a Cloud SQL database with private services access. The network `analytics` is peered with `shop`. A tool in `analytics` gets a timeout to the database. The firewall allows everything. Explain it and give two solutions.

### Solution

The database is not in `shop`. It lives in a network of Google that is peered with `shop`. `analytics` would have to pass through two peerings, and peering is not transitive. Solution one: a **Private Service Connect** endpoint for the database in `analytics`, if the instance is enabled for it. Solution two: put both teams into one network with **Shared VPC**, which the last lesson of this chapter explains. A copy of the data in BigQuery may be the best answer of all, since an analysis tool should not press on the production database.

### Key points

- Private Google Access is a switch on a subnet for Google's APIs.
- Private services access is a peering with a range set aside, and it is not transitive.
- Private Service Connect gives one private address per service.
- Cloud Run reaches private addresses with Direct VPC egress.

### Questions

Question: What is the difference between Private Google Access and private services access?
Answer: Private Google Access lets VMs without external addresses call Google APIs such as Cloud Storage, and it is a setting of a subnet. Private services access connects my network by peering with a Google network in which managed products such as Cloud SQL run, and it needs a reserved address range.

Question: Why would you choose Private Service Connect for a database?
Answer: It gives one private address in my network for exactly this instance. It needs no large range, avoids the limits of peering, and can be reached from connected networks and from the office. Access is per service and goes in one direction only.

Question: A Cloud Run service cannot reach a private Cloud SQL address. What do you check?
Answer: Whether the service has Direct VPC egress or a connector to the right network and region, whether the subnet has free addresses, and whether egress firewall rules allow the port. As an alternative, Cloud Run can connect through the built-in Cloud SQL connection with the Auth Proxy.

Question: Machines in the office should reach Cloud Storage over the VPN and not over the internet. What is needed?
Answer: The office DNS must resolve the googleapis names to the range of private.googleapis.com or to a Private Service Connect endpoint. The Cloud Router must announce this range to the office, and the office firewall must allow it. Then the traffic takes the VPN.

## Cloud Load Balancing, Cloud CDN and Cloud Armor
Users should reach one name, whatever happens behind it. **Cloud Load Balancing** spreads requests over machines, containers and regions. It is not a machine that you size. It is a service of Google's network that grows by itself.

### Choosing

Ask three questions. Is it HTTP or another protocol? Does the traffic come from outside or from inside? One region or worldwide?

| Load balancer | Use |
|---|---|
| Global external Application Load Balancer | websites and APIs for the world |
| Regional external Application Load Balancer | HTTP that must stay in one region, for example by law |
| Internal Application Load Balancer | HTTP between your own services |
| Proxy Network Load Balancer | TCP or TLS without looking into HTTP |
| Passthrough Network Load Balancer | TCP, UDP and others, the server sees the real client address |

An **Application Load Balancer** understands HTTP. It ends the TLS connection and chooses by host and path. A **passthrough** one only forwards packets.

The global one has **one address for the whole world**. A user in Tokyo and one in Paris use the same address and reach the nearest entrance of Google's network. From there, the request goes to the nearest region with free, healthy machines. If a region fails, the traffic moves without any change in DNS.

### The parts

```text
forwarding rule      address and port 443
   |
target HTTPS proxy   certificate
   |
URL map              /api/* -> api,  everything else -> web
   |
backend service      health check, timeout, Cloud Armor, CDN
   |
backends             instance groups or network endpoint groups
```

A **network endpoint group** (NEG) is a list of targets: pods in GKE, a Cloud Run service (a **serverless NEG**), an address in the internet.

```bash
gcloud compute network-endpoint-groups create api-eu \
  --region=europe-west1 --network-endpoint-type=serverless \
  --cloud-run-service=api
gcloud compute backend-services create api --global \
  --load-balancing-scheme=EXTERNAL_MANAGED
gcloud compute backend-services add-backend api --global \
  --network-endpoint-group=api-eu \
  --network-endpoint-group-region=europe-west1
gcloud compute url-maps create shop --default-service=web
gcloud compute url-maps add-path-matcher shop \
  --path-matcher-name=paths --default-service=web \
  --path-rules="/api/*=api" --new-hosts=shop.example.com
```

Then the same Cloud Run service in a second region can be added as a second backend, and users get the nearer one.

### Certificates

Google can create and renew certificates for you. The domain must point to the load balancer, or you prove it by a DNS record with **Certificate Manager**. A certificate that stays in the state `PROVISIONING` for hours almost always has a DNS record that does not point here, or a leftover IPv6 record that points elsewhere.

### Cloud CDN

**Cloud CDN** keeps answers at the edge of Google's network, close to the user. It is a switch on the backend service. It keeps what your headers allow, for example `Cache-Control: public, max-age=3600`.

- Put a version into file names, such as `app.4f1c.js`, and keep them for a year.
- Pages that differ per user need `private` or `no-store`. A page with personal data in a shared cache is a data leak.
- Query parameters are part of the key. `?utm=1` and `?utm=2` are two entries. Leave out parameters that do not matter.

### Cloud Armor

**Cloud Armor** stands before the backends. It blocks by address, country or patterns of known attacks, and it limits requests per client:

```bash
gcloud compute security-policies create edge
gcloud compute security-policies rules create 1000 \
  --security-policy=edge --action=throttle \
  --src-ip-ranges="*" --rate-limit-threshold-count=300 \
  --rate-limit-threshold-interval-sec=60 \
  --conform-action=allow --exceed-action=deny-429 \
  --enforce-on-key=IP
gcloud compute security-policies rules create 2000 \
  --security-policy=edge --action=deny-403 --preview \
  --expression="evaluatePreconfiguredWaf('sqli-v33-stable')"
```

`--preview` only writes to the log. Look at it for a week, then switch it on.

And close the side door. If Cloud Run can still be called at its own address, attackers go around Cloud Armor. Set its ingress to `internal-and-cloud-load-balancing`.

### Errors from the load balancer

| Log text | Meaning |
|---|---|
| `failed_to_pick_backend` (503) | no healthy backend |
| `failed_to_connect_to_backend` (502) | port or firewall |
| `backend_timeout` (504) | slower than the timeout, 30 seconds by default |
| `backend_connection_closed_before_data_sent_to_client` (502) | the server closed the connection |

The last one is a classic. The load balancer keeps connections to the backend open for up to 600 seconds. If your web server closes idle ones after 60 seconds, from time to time a request meets a closed connection. Set the keepalive time of the server **above** 600 seconds, for example 620.

Your server sees the address of the proxy. The client's address is in `X-Forwarded-For`, where the load balancer adds two values at the end: the client and its own address. Everything before them was sent by the client and can be false.

### Exercise

You turn on a new backend with an instance group. Every request returns 502 or 503, but `curl` on the machine itself works. List the checks in the best order.

### Solution

1. The health state: `gcloud compute backend-services get-health web --global`. If it says `UNHEALTHY`, go on with 2.
2. The firewall must allow `130.211.0.0/22` and `35.191.0.0/16` to the port.
3. The check must use the right port and path, and the answer must be 200, not a redirect to HTTPS.
4. The **named port** of the instance group must be the port on which the program listens.
5. The program must listen on `0.0.0.0` and not only on localhost, which explains why the local `curl` works.

### Key points

- The global Application Load Balancer has one address for the world and changes regions without DNS.
- Forwarding rule, proxy, URL map, backend service and backends form the chain.
- Cloud Armor and CDN work at the backend service, so close direct access.
- The keepalive time of the server must be longer than that of the load balancer.

### Questions

Question: What is special about the global external Application Load Balancer?
Answer: It has one anycast address, so users enter Google's network at the nearest place and are sent to the nearest healthy region with free capacity. If a region fails, traffic moves without a DNS change. TLS, URL routing, CDN and Cloud Armor are part of it.

Question: Users see 502 errors now and then, and your servers show no errors. What could it be?
Answer: The server closes idle keepalive connections earlier than the load balancer, which keeps them for up to 600 seconds. A request that is sent at this moment fails. I set the server's keepalive to about 620 seconds and check the statusDetails field in the load balancer logs.

Question: How do you protect a Cloud Run service with Cloud Armor?
Answer: I put it behind an external Application Load Balancer with a serverless network endpoint group and attach the security policy to the backend service. Then I set the ingress of the service to internal and load balancing only, so that nobody can call its own address directly.

Question: A managed certificate stays in the state PROVISIONING. What do you check?
Answer: Whether the A and AAAA records of the domain point to the address of the load balancer, whether the HTTPS proxy with this certificate has a forwarding rule on port 443, and whether a CAA record forbids the issuer. After the DNS is right, it can take up to about an hour or more.

## Connecting networks: Shared VPC, peering, VPN and Interconnect
A company has twenty projects, an office and a data center. If every project builds its own network, twenty people decide on addresses and firewalls. There are better ways.

### Shared VPC

With **Shared VPC**, one **host project** owns the network, and other **service projects** use its subnets. The machines, databases and bills belong to the teams. Subnets, routes and firewalls belong to the network team.

```bash
gcloud compute shared-vpc enable network-host-4821
gcloud compute shared-vpc associated-projects add shop-prod-4821 \
  --host-project=network-host-4821
gcloud compute networks subnets add-iam-policy-binding apps-eu \
  --project=network-host-4821 --region=europe-west1 \
  --member="group:shop-developers@example.com" \
  --role="roles/compute.networkUser"
```

The last command gives a team the right to **use one subnet**. For GKE and some other products, the service agents of the service project need this right too. If this is forgotten, creating the cluster fails with a permission error that names an unknown account.

Shared VPC is the normal choice in one organization. Everything is one network, so everything has a private way to everything, and the firewall decides what is allowed.

### Peering

**VPC peering** connects two networks, also of different organizations. Both sides must create it.

- Ranges must not overlap.
- It is **not transitive**. A to B and B to C does not give A to C.
- Each network keeps its own firewall and administrators.
- Tags and service accounts of the other side cannot be used in your rules, only address ranges.

### Network Connectivity Center

With many networks, single peerings become a tangle. **Network Connectivity Center** has a **hub**, and networks, VPNs and lines are **spokes**. Networks as spokes reach each other through the hub, and you add only one connection for each new one.

### To the office: Cloud VPN

**HA VPN** builds encrypted tunnels over the internet. The gateway has two interfaces, and you should build a tunnel from each. Only then does Google promise 99.99 percent. **Cloud Router** exchanges the ranges with the office by **BGP**, so new subnets become known on both sides without manual work.

The parts for one connection: an HA VPN gateway, a description of the device in the office, a Cloud Router, two tunnels, and two BGP sessions. One tunnel carries a few gigabits per second. If you need more, add tunnels.

### To the data center: Cloud Interconnect

- **Dedicated Interconnect** is your own cable to Google in a shared building, with 10 or 100 Gbps per line or more.
- **Partner Interconnect** goes through a provider and begins with small speeds.
- **Cross-Cloud Interconnect** leads to another cloud provider.

Interconnect gives steady delay and high throughput, and traffic out through it costs less than over the internet. It takes weeks. It is **not encrypted** by default. Use MACsec, or HA VPN on top of it. For 99.99 percent, you need lines in two metropolitan areas.

| Need | Choose |
|---|---|
| Many projects of one company | Shared VPC |
| Two independent networks | peering |
| Many networks and places | Network Connectivity Center |
| One service of another company | Private Service Connect |
| An office, quickly | HA VPN |
| Terabytes each day, steady delay | Interconnect, with VPN as the reserve |

### Building it right

A design that works for most companies has two host projects, one for production and one for test, each with a Shared VPC. No connection exists between them, so test can never reach production. The office connects to both with separate rules. Common tools such as the build system stand in a third network and are reached through Private Service Connect.

### When two networks do not talk

1. Does the source know a **route** to the target? For VPN: is the BGP session up, and which ranges does each side announce?
2. Does the target know the way **back**? This is the most forgotten part.
3. Do firewalls on both sides allow it, with **ranges** as the source?
4. Do two ranges overlap? Then packets stay in the own network.
5. Is a peering in the middle? Routes to the office are passed on over a peering only if one side **exports** custom routes and the other side **imports** them.
6. Is the dynamic routing mode only `regional`? Then machines in other regions do not know the office.

```bash
gcloud compute routers get-status router-eu --region=europe-west1 \
  --format="yaml(result.bgpPeerStatus, result.bestRoutes)"
```

### Exercise

The office is connected with `europe-west1` by HA VPN. Machines in this region reach the office. New machines in `asia-south1`, in the same VPC, do not. The firewall allows the ranges on both sides. What is the likely reason, and what is the second thing to check?

### Solution

The dynamic routing mode of the VPC is `regional`, so only the region of the Cloud Router learns the ranges of the office. Change it with `gcloud compute networks update shop --bgp-routing-mode=global`. The second thing: the office must know the way back to the subnet in Asia. With global mode, the Cloud Router announces the subnets of all regions. If custom announcements are configured, the new subnet must be added there, and the office's firewall must allow the range.

### Key points

- Shared VPC gives many projects one network that a central team manages.
- Peering is not transitive and needs unique ranges.
- HA VPN needs two tunnels, and Interconnect needs lines in different places.
- Dynamic routing must be global if all regions should know the office.

### Questions

Question: What is Shared VPC, and why use it rather than one network per project?
Answer: A host project owns the network, and service projects place their resources in its subnets. The network team controls addresses and firewalls in one place, while app teams keep their own projects, permissions and bills. With one network per project, I would need many peerings with their limits.

Question: When is VPC peering the wrong tool?
Answer: When more than a few networks must all reach each other, since it is not transitive, when ranges overlap, or when only one service is needed. Then Shared VPC, Network Connectivity Center or Private Service Connect fits better.

Question: Cloud VPN or Interconnect?
Answer: HA VPN is encrypted, runs over the internet and is ready in hours. Interconnect is a private line with steady delay and high throughput, takes weeks and is not encrypted by default. With small traffic I take the VPN, and with large steady traffic I take Interconnect with a VPN as the reserve.

Question: A service project cannot create a GKE cluster in a Shared VPC, and the error names an account that you do not know. What is it?
Answer: It is the service agent of GKE or of Google APIs in the service project. It needs the role Compute Network User on the subnet in the host project, and the GKE agent also needs the host service agent role. The network team must grant both.
