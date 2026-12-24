---
title: Private networks with VPC
level: intermediate
---

## VPCs, address ranges, subnets and routes
Your database should be reachable by your app and by nobody else. For this you need a network of your own. A **VPC** (Virtual Private Cloud) is a private network inside one Region. It covers all zones of the Region, and nothing enters or leaves it unless you build a way.

### Address ranges

A VPC gets a range of private addresses in **CIDR** notation, for example `10.20.0.0/16`. The number after the slash says how many of the 32 bits are fixed. The rest is free for your machines. So a `/16` has 2 to the power of 16 addresses, 65,536, and a `/24` has 256. A larger number means a smaller network.

A VPC and a subnet can have a size from `/16` to `/28`. In every subnet AWS keeps **five addresses** for itself: the first four and the last one.

```python
import ipaddress

vpc = ipaddress.ip_network("10.20.0.0/16")
blocks = list(vpc.subnets(new_prefix=20))
names = ["public-a", "public-b", "app-a", "app-b", "data-a", "data-b"]

for name, block in zip(names, blocks):
    print(f"{name:9} {str(block):15} usable {block.num_addresses - 5}")

print(ipaddress.ip_network("10.20.128.0/18").overlaps(blocks[8]))
```

Output:
```text
public-a  10.20.0.0/20    usable 4091
public-b  10.20.16.0/20   usable 4091
app-a     10.20.32.0/20   usable 4091
app-b     10.20.48.0/20   usable 4091
data-a    10.20.64.0/20   usable 4091
data-b    10.20.80.0/20   usable 4091
True
```

Plan the ranges for the whole company before the first VPC. Two networks with **overlapping** ranges cannot be connected later, and changing the range means moving everything. Do not make subnets for containers too small, since on EKS and Fargate each pod or task takes an address.

### Subnets

A **subnet** is a part of the range, and it lives in exactly **one zone**. To run in two zones, you need two subnets of each kind. A common layout has three kinds:

| Kind | Holds | Way to the internet |
|---|---|---|
| public | load balancers, NAT gateways | direct, in both directions |
| private (app) | servers, containers | outgoing only, through NAT |
| isolated (data) | databases | none |

### Route tables make the difference

Each subnet uses a **route table**. It says where traffic for a range goes, and the most specific range wins. Nothing else makes a subnet public or private.

```text
public route table               private route table (zone a)
10.20.0.0/16  local              10.20.0.0/16  local
0.0.0.0/0     internet gateway   0.0.0.0/0     NAT gateway in zone a
```

The `local` route is always there, so all subnets of a VPC can reach each other at the network level. `0.0.0.0/0` means every other address.

- An **internet gateway** connects the VPC to the internet. A machine behind it also needs a **public IPv4 address**, otherwise answers cannot find it.
- A **NAT gateway** sits in a public subnet with its own public address. It lets private machines open connections to the outside and lets nothing in that they did not ask for.

A classic NAT gateway belongs to one zone. If all private subnets use the one in zone a, the loss of zone a cuts the others off as well, and traffic between zones costs money. So production uses one per zone, or the newer regional type that covers several zones. A test system can live with one.

> NAT gateways charge for each hour and for each gigabyte. Traffic to S3 through a NAT gateway is a frequent waste, and a VPC endpoint, two lessons from here, avoids it.

### IPv6

IPv6 addresses in a VPC are public and enough for everything, so there is no address translation. To allow only outgoing connections, use an **egress-only internet gateway**. IPv6 also avoids charges for public IPv4 addresses, but check that all outside systems you call support it.

### DNS inside the VPC

The VPC has its own DNS server at the base address plus two, here `10.20.0.2`. With the settings `enableDnsSupport` and `enableDnsHostnames` on, instances get names, and private endpoints of AWS services resolve to private addresses. If a private endpoint "does not work", these two settings are a first check.

### Exercise

An instance in a public subnet cannot be reached from your laptop on port 443. The app is running. List what must be true for the request to arrive, in the order of the path.

### Solution

1. The instance has a public IPv4 address or an Elastic IP.
2. The route table of its subnet sends `0.0.0.0/0` to an internet gateway, and this gateway is attached to the VPC.
3. The network ACL of the subnet allows port 443 in and the answers out.
4. The security group allows port 443 from your address.
5. The app listens on `0.0.0.0:443` and not only on `127.0.0.1`.

The word "public" in the name of a subnet does nothing. Only the route table counts.

### Key points

- A VPC covers a Region, and a subnet lives in one zone.
- A route to an internet gateway makes a subnet public.
- A NAT gateway allows outgoing connections only, and you want one path per zone.
- Plan address ranges so that no two networks overlap.
- AWS keeps five addresses in each subnet.

### Questions

Question: What makes a subnet public?
Answer: Its route table has a route for internet traffic to an internet gateway. Instances in it also need a public IP address to be reached. The name of the subnet or the setting for automatic public addresses alone does not make it public.

Question: How do servers in a private subnet download updates?
Answer: Their route table sends internet traffic to a NAT gateway in a public subnet. The NAT gateway opens the connection with its own public address and returns the answers. Connections that start from the internet are not possible.

Question: Why use one NAT gateway per zone?
Answer: A zonal NAT gateway fails with its zone, so private subnets in other zones would lose their way out. One per zone keeps the zones independent and avoids charges for traffic between zones. A regional NAT gateway that spans zones is the newer alternative.

Question: How many addresses can you use in a /24 subnet on AWS?
Answer: 251. A /24 has 256 addresses, and AWS reserves the first four and the last one for the network, the router, DNS, future use and broadcast.

## Security groups, network ACLs and flow logs
Routes decide where a packet can go. Firewalls decide whether it may. A VPC has two kinds, and an interviewer will almost surely ask you to compare them.

### Security groups

A **security group** is a firewall around a network interface, so around each instance, task, load balancer or database.

- It has only **allow** rules. What no rule allows is dropped.
- It is **stateful**: the answer to an allowed connection passes by itself, whatever the rules in the other direction say.
- One interface can have several groups. Their rules are added together.
- A new group allows nothing in and everything out.

A rule can name an address range or **another security group** as the source. The second is the most useful feature of all.

```bash
aws ec2 authorize-security-group-ingress --group-id "$ALB_SG" \
  --protocol tcp --port 443 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-id "$APP_SG" \
  --protocol tcp --port 8080 --source-group "$ALB_SG"
aws ec2 authorize-security-group-ingress --group-id "$DB_SG" \
  --protocol tcp --port 5432 --source-group "$APP_SG"
```

Now the world reaches only the load balancer, only the load balancer reaches the app, and only the app reaches the database. When the app grows from two servers to twenty, no rule changes.

### Network ACLs

A **network ACL** (NACL) is a firewall at the border of a subnet.

| Property | Security group | Network ACL |
|---|---|---|
| Works on | a network interface | a whole subnet |
| Rules | allow only | allow and deny |
| Remembers connections | yes, stateful | no, stateless |
| Order | all rules count together | lowest number first, first match wins |
| Source can be a group | yes | no, only ranges |
| Default | nothing in, all out | everything allowed (the default ACL) |

**Stateless** means that you must allow the answers too. A client that calls your port 443 receives the answer on a random high port, an **ephemeral port**. If you write your own ACL and allow only 443 in and 443 out, no visitor gets an answer. You need outgoing traffic to ports 1024 to 65535.

Most teams leave the ACLs open and work with security groups. Use an ACL for a rough second line: to block an address range that attacks you, or to separate a subnet with sensitive data.

### Following a request

A request to a database passes, in this order: the outgoing rules of the app's security group, the outgoing ACL of the app's subnet, the incoming ACL of the database subnet, and the incoming rules of the database's security group. On the way back only the two ACLs are checked again. Within one subnet the ACL is not used at all.

### The two symptoms

- **Timeout**: the packet was dropped somewhere without an answer. Think of security groups, ACLs and routes.
- **Connection refused**: the packet arrived, and the machine said no. The network is fine. The program does not run, or it listens on another port or address.

This difference saves hours. Test it with a tool that shows it:

```bash
nc -vz -w 3 db.internal.example.com 5432
```

### Flow logs

**VPC Flow Logs** record the connections of an interface, a subnet or a VPC. They have addresses, ports, sizes and the decision, but not the content.

```text
version account      interface    src        dst        srcport dstport proto
2       111122223333 eni-0a1b2c3d 10.20.32.7 10.20.64.9 49152   5432    6

packets bytes start      end        action log-status
4       240   1767225600 1767225660 REJECT OK
```

(The record is one line. It is split here to fit.) `6` is the number of TCP. `REJECT` says that a security group or an ACL dropped the packets. If you see `ACCEPT` in one direction and `REJECT` for the answer, the cause must be an ACL, because a stateful security group would have let the answer pass.

The **Reachability Analyzer** goes the other way. You name a source and a target, and it reads your configuration and tells you which part blocks the path, without sending a packet.

### Controlling what goes out

Many teams care only about incoming traffic. But a hacked server first calls home. Limit outgoing rules for sensitive systems, use VPC endpoints for AWS services, and for rules by domain name add **AWS Network Firewall** or a proxy. Security groups know addresses, not names.

### Exercise

An app server in one subnet gets a timeout to its database in another. The database's security group allows port 5432 from the app's security group. Flow logs of the database interface show `ACCEPT` for port 5432 coming in and `REJECT` for packets going out to port 49152. What is wrong, and how do you fix it?

### Solution

The request reaches the database, but its answer is dropped. Security groups are stateful, so they cannot be the reason. The network ACL of the database subnet does not allow outgoing traffic to the ephemeral ports. Add an outgoing rule that allows TCP 1024 to 65535 to the range of the app subnets. Also check the incoming rules of the ACL on the app subnet, because the answer must pass there as well.

### Key points

- Security groups are stateful, allow only, and belong to an interface.
- Network ACLs are stateless, have an order, can deny, and belong to a subnet.
- Name security groups as sources and not addresses.
- A timeout points to the network, and "connection refused" points to the program.

### Questions

Question: Compare security groups and network ACLs.
Answer: A security group protects an interface, has only allow rules and is stateful, so answers pass by themselves. A network ACL protects a subnet, has numbered allow and deny rules where the first match wins, and is stateless, so answers need their own rule. Most access control belongs in security groups.

Question: You must block one attacking IP address. Can a security group do it?
Answer: No, because security groups have no deny rules. Use a network ACL with a deny rule and a low number, or better AWS WAF on the load balancer or CloudFront for web traffic, since attackers change addresses often.

Question: Why reference a security group instead of a CIDR range as the source?
Answer: Servers and containers come and go, and their addresses change. A group reference covers exactly the members of the group at any time, so rules stay correct during scaling. A range would also allow unrelated machines in the same subnet.

Question: A connection attempt fails with "connection refused". Is it the security group?
Answer: No. A security group drops packets silently, which gives a timeout. Refused means that the target machine answered, so check whether the process runs and on which address and port it listens.

## VPC endpoints and private access to services
Your servers in a private subnet read files from S3. By default this traffic leaves through the NAT gateway to the public address of S3. It works, but you pay for each gigabyte at the NAT gateway, and a system without any route to the internet cannot use S3 at all. **VPC endpoints** give private access to AWS services.

### Two kinds

| Property | Gateway endpoint | Interface endpoint |
|---|---|---|
| Services | S3 and DynamoDB | most services, S3 and DynamoDB too |
| How it works | a route in the route table | a private IP address in your subnets |
| Charge | none for the endpoint | per hour, zone and gigabyte |
| Security group | no | yes |
| Reachable from your office by VPN | no | yes |

A **gateway endpoint** adds a route for the addresses of S3 to the tables that you name. Always create it for S3 when you use private subnets. There is no reason against it.

An **interface endpoint** is built on a technology called **PrivateLink**. It places a network interface with a private address in your subnets.

```bash
aws ec2 create-vpc-endpoint --vpc-id "$VPC_ID" \
  --vpc-endpoint-type Gateway \
  --service-name com.amazonaws.eu-west-1.s3 \
  --route-table-ids "$PRIVATE_RT_A" "$PRIVATE_RT_B"

aws ec2 create-vpc-endpoint --vpc-id "$VPC_ID" \
  --vpc-endpoint-type Interface \
  --service-name com.amazonaws.eu-west-1.secretsmanager \
  --subnet-ids "$APP_SUBNET_A" "$APP_SUBNET_B" \
  --security-group-ids "$ENDPOINT_SG" --private-dns-enabled
```

With **private DNS** on, the normal name `secretsmanager.eu-west-1.amazonaws.com` resolves to the private address inside the VPC. Your code does not change.

### When an endpoint does not work

1. The security group of the endpoint must allow port 443 **from your app**. This is the most common omission.
2. The VPC needs both DNS settings switched on.
3. The endpoint must exist for the Region that you call. A client that is set to another Region goes to the public address.
4. The endpoint policy may forbid the action.

### What a task without internet needs

A container on Fargate in a subnet without NAT must fetch its image, its secrets and write its logs. That takes more endpoints than people expect:

| Need | Endpoint |
|---|---|
| Sign in to the registry and read the image list | `ecr.api` and `ecr.dkr` (interface) |
| Download the layers of the image | S3 (gateway) |
| Write logs | `logs` (interface) |
| Read secrets | `secretsmanager` or `ssm` (interface) |

If the S3 endpoint is missing, the task fails with a timeout while pulling the image, although "ECR has an endpoint". The layers are stored in S3.

Count before you decide. Many interface endpoints in three zones can cost more than one NAT gateway. The reason for them is then security and not savings.

### Endpoint policies stop data from leaving

A hacked server in your network can use its own stolen credentials to copy your data into the attacker's bucket. IAM in your account cannot see this, since the attacker uses their own account. The endpoint can.

```json
{
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": "*",
      "Condition": {
        "StringEquals": { "aws:ResourceOrgID": "o-exampleorgid" }
      }
    }
  ]
}
```

Through this endpoint only buckets of your own organization are reachable. In the other direction, a bucket policy can deny every request that does not come through your endpoint, with the condition key `aws:SourceVpce`. Be careful with it: such a policy also locks out the console and your build system.

> Some AWS tools download packages from buckets that belong to AWS, for example the update servers of Amazon Linux. A strict endpoint policy must allow these too.

### Offering your own service

PrivateLink is not only for AWS services. Suppose that another company wants to call your API without the internet and without joining the networks. You put a Network Load Balancer in front of the API and create an **endpoint service**. The customer creates an interface endpoint in their VPC and sees one private address. Only this one service is reachable, only in one direction, and it does not matter if the address ranges of the two networks overlap.

### Exercise

A data team moves 40 TB per month from S3 to servers in private subnets. The bill shows a large item "NAT gateway data processing". The team has 12 route tables. What do you do, and how do you check that it worked?

### Solution

Create one gateway endpoint for S3 in the VPC and connect it to every route table of the private subnets, also to those that are created later, so put it in the network code. Check in two ways. The route tables now have an entry whose target begins with `vpce-`. And the metric `BytesOutToDestination` of the NAT gateways falls. If it does not, look at whether the servers read a bucket in **another Region**, because the gateway endpoint covers only the same Region.

### Key points

- Gateway endpoints for S3 and DynamoDB are routes and have no charge of their own.
- Interface endpoints put a private address for a service into your subnets.
- The endpoint's security group must allow port 443 from your clients.
- ECR needs the S3 endpoint too, because image layers live in S3.
- Endpoint policies help to keep data from leaving.

### Questions

Question: What is the difference between a gateway endpoint and an interface endpoint?
Answer: A gateway endpoint exists for S3 and DynamoDB, works as a route in route tables, and costs nothing extra. An interface endpoint is a network interface with a private IP address, protected by a security group, charged by hour and data, and available for most services. It can also be reached from connected networks.

Question: A Fargate task in a subnet without internet access cannot start and reports that pulling the image timed out. There are endpoints for ECR. What is missing?
Answer: Probably the gateway endpoint for S3, since ECR stores image layers there. Also check that the endpoint security group allows 443 from the task, that private DNS works, and that an endpoint for CloudWatch Logs exists if the task writes logs there.

Question: How do you prevent servers in your VPC from copying data to a foreign S3 bucket?
Answer: Send S3 traffic through a VPC endpoint whose policy allows only buckets of your organization, for example with aws:ResourceOrgID, and remove other ways to the internet or filter them. IAM alone is not enough, because an attacker can bring credentials of another account.

Question: When would you choose PrivateLink over connecting two VPCs?
Answer: When one side only needs one service of the other. PrivateLink exposes a single endpoint in one direction, works with overlapping address ranges and needs no routes. Peering or a transit gateway connects whole networks, which needs unique ranges and more firewall rules.

## Connecting VPCs, offices and data centers
A company soon has ten VPCs in several accounts, two offices and an old data center. They must talk to each other, but not everybody with everybody.

### VPC peering

**Peering** joins two VPCs by a direct private connection, also across accounts and Regions. Both sides add routes to the range of the other, and both sides adjust their security groups.

It has two limits. The address ranges must not overlap. And peering is **not transitive**: if A is joined with B and B with C, A still cannot reach C. With 10 VPCs you would need 45 connections for a full mesh.

```python
def peerings(vpcs):
    return vpcs * (vpcs - 1) // 2


print([(n, peerings(n)) for n in (3, 10, 40)])
```

Output:
```text
[(3, 3), (10, 45), (40, 780)]
```

### Transit Gateway

A **Transit Gateway** is a router in the middle of a Region. Each VPC, VPN or data center gets one **attachment** to it. It has route tables of its own, and these decide who can reach whom.

A typical setup has two tables. Production networks may reach the shared services, and test networks may reach the shared services, but production and test never see each other. You can also send all traffic to the internet through one central VPC with a firewall.

It costs per attachment and per gigabyte. For two or three networks with much traffic, peering is simpler and cheaper.

### Choosing between ways

| Need | Choose |
|---|---|
| Two VPCs, much traffic | peering |
| Many VPCs, offices, central rules | Transit Gateway |
| Access to one service only | PrivateLink |
| Several accounts in one network | shared subnets |
| Networks around the world with one policy | Cloud WAN |

**Shared subnets** are easy to miss. With AWS Resource Access Manager, a network account shares its subnets with other accounts. These accounts start servers in them, but cannot change routes. So ten accounts can live in one VPC, with one set of NAT gateways.

### To the office and the data center

A **Site-to-Site VPN** builds encrypted tunnels over the internet. Each connection has two tunnels that end in different zones, and you should configure both. It is ready in an hour, and its speed depends on the internet.

**Direct Connect** is a private line from your data center to AWS. It has steady delay and high throughput, and it takes weeks to install. The line itself is **not encrypted** by default. Add a VPN on top, or MACsec where the line supports it. One line is a single point of failure, so use two at different locations, or a VPN as the reserve.

For single people, **Client VPN** gives laptops access to the VPC. For a few admins, Session Manager is often enough.

### DNS across networks

Names are the part that people forget. Servers in the data center cannot ask the DNS server of the VPC directly. **Route 53 Resolver endpoints** solve it:

- An **inbound endpoint** answers questions that come from the data center about names in AWS.
- An **outbound endpoint** with rules sends questions about `corp.example.com` from AWS to the DNS servers of the company.

If a ping by address works and the name does not resolve, this is where to look.

### Building the routes

A connection needs routes on **both** sides, and firewalls on both sides too. When something does not work between two networks, go through this list.

1. Do the ranges overlap?
2. Has the subnet of the source a route to the target range?
3. Does the connection itself have a route, for example in the Transit Gateway table?
4. Has the target subnet a route **back**?
5. Do security groups and ACLs on both sides allow it?
6. Is there a firewall in the data center?

A missing way back is the classic mistake. The request arrives, the answer goes to the NAT gateway or nowhere, and you see a timeout.

### Exercise

A company has 14 VPCs in 9 accounts, one data center with a Direct Connect line, and a rule that test systems must never reach production. The data center reaches production only. Two of the 14 VPCs have the same range, `10.0.0.0/16`. Propose a design.

### Solution

- A Transit Gateway in a network account, shared with the other accounts.
- Three route tables on it: production (routes to shared services and the data center), test (routes to shared services only), and shared (routes to both).
- The Direct Connect line attached through a Direct Connect gateway, with a Site-to-Site VPN as the reserve.
- The two VPCs with equal ranges cannot both be attached. If one needs only a single service of the others, use PrivateLink. Otherwise, move the smaller one into a new VPC with a unique range.
- Resolver endpoints, so that names work in both directions.
- From now on, one plan of address ranges, for example with VPC IPAM, so that this does not happen again.

### Key points

- Peering joins two VPCs and is not transitive.
- A Transit Gateway joins many networks and separates them by route tables.
- Direct Connect is steady but not encrypted by default, and it needs a second way.
- Check the route back whenever two networks cannot talk.

### Questions

Question: VPC A is peered with B, and B with C. Can A reach C?
Answer: No, peering is not transitive. A and C need their own peering, or all three connect to a Transit Gateway that routes between them. The address ranges must not overlap in any case.

Question: When do you prefer a Transit Gateway over peering?
Answer: When there are more than a few VPCs, or when VPNs and data centers join in. Each network needs one attachment instead of many peerings, and central route tables can separate environments. For two VPCs with heavy traffic, peering is simpler and has no gateway charge.

Question: Direct Connect or VPN: how do you decide?
Answer: A VPN is ready quickly, encrypted, and runs over the internet with varying speed. Direct Connect gives steady delay and high throughput but takes weeks and is not encrypted by default. Many companies use Direct Connect for the main traffic and a VPN as the reserve or for the first weeks.

Question: Servers in your data center can ping an instance in AWS by address, but not by name. What is missing?
Answer: DNS between the networks. The DNS server of a VPC does not answer from outside, so you create a Route 53 Resolver inbound endpoint and let the company's DNS servers forward the AWS names to it. For the other direction, use an outbound endpoint with forwarding rules.
