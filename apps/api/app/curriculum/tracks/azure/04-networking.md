---
title: Networks and traffic
level: intermediate
---

## Virtual networks, subnets, routes and NAT
Many Azure services have an address on the public internet when you create them. For a database this is not what you want. A **virtual network** (VNet) is your own private address space in one region. Things inside it reach each other by private addresses, and the way in and out is under your control.

### Address ranges

A VNet has one or more ranges in **CIDR** notation, such as `10.30.0.0/16`. The number after the slash says how many of the 32 bits are fixed. `/16` leaves 65,536 addresses, and `/24` leaves 256. You divide the range into **subnets**.

Azure keeps **five** addresses in every subnet: the first four and the last one. The smallest subnet is a `/29`, with three usable addresses.

```python
import ipaddress

vnet = ipaddress.ip_network("10.30.0.0/16")
plan = {"snet-app": 23, "snet-data": 24, "snet-endpoints": 24, "GatewaySubnet": 27}

start = int(vnet.network_address)
for name, size in plan.items():
    subnet = ipaddress.ip_network((start, size))
    assert subnet.subnet_of(vnet)
    print(f"{name:15} {str(subnet):16} {subnet.num_addresses - 5}")
    start += subnet.num_addresses
```

Output:
```text
snet-app        10.30.0.0/23     507
snet-data       10.30.2.0/24     251
snet-endpoints  10.30.3.0/24     251
GatewaySubnet   10.30.4.0/27     27
```

The biggest subnet comes first here, so every subnet starts at an address that fits its size.

Two rules for planning. Networks that will be connected one day must **not overlap**, so keep one list of ranges for the whole company. And leave room, since a subnet with resources in it is hard to change.

### Subnets in Azure

A subnet spans **all zones** of its region. This differs from AWS, where a subnet lives in one zone. So you do not need one subnet per zone.

You make separate subnets for other reasons:

- Different firewall rules for app and data.
- Some services want a subnet for themselves. This is called **delegation**. App Service integration, Container Apps and some databases need it.
- Some subnets must have an exact name: `GatewaySubnet` for VPN, `AzureBastionSubnet` for Bastion, `AzureFirewallSubnet` for the firewall.

```bash
az network vnet create --name vnet-prod --resource-group rg-network-prod \
  --address-prefixes 10.30.0.0/16 \
  --subnet-name snet-app --subnet-prefixes 10.30.0.0/23
az network vnet subnet create --name snet-data \
  --resource-group rg-network-prod --vnet-name vnet-prod \
  --address-prefixes 10.30.2.0/24 --private-endpoint-network-policies Enabled
```

### Routes

Azure creates **system routes** for you. Traffic inside the VNet stays inside, and `0.0.0.0/0`, which means "everything else", goes to the internet. To change this, attach a **route table** with your own routes, called **user-defined routes** (UDR).

The most frequent one sends all outgoing traffic to a firewall:

```bash
az network route-table route create --name to-firewall \
  --resource-group rg-network-prod --route-table-name rt-app \
  --address-prefix 0.0.0.0/0 --next-hop-type VirtualAppliance \
  --next-hop-ip-address 10.10.1.4
```

The **longest prefix wins**, so a route for `10.30.2.0/24` beats one for `10.30.0.0/16`. For equal prefixes, your own route beats one that was learned from a VPN gateway, and that beats a system route. The view **effective routes** of a network card shows what really counts:

```bash
az network nic show-effective-route-table --name nic-app-1 \
  --resource-group rg-orders-prod --output table
```

### The way out

A machine without a public address still needs updates and calls to outside APIs. In older networks, Azure gave such machines a hidden public address, **default outbound access**. It belongs to nobody, can change at any time, and new networks no longer get it by default. Give each subnet a clear way out:

| Way | Good for |
|---|---|
| **NAT gateway** | many outgoing connections from fixed addresses |
| Azure Firewall | rules by domain name, with a log |
| Public load balancer with an outbound rule | when it exists already |
| Public address on the machine | almost never |

```bash
az network public-ip create --name pip-nat --resource-group rg-network-prod \
  --sku Standard --allocation-method Static
az network nat gateway create --name nat-prod \
  --resource-group rg-network-prod --public-ip-addresses pip-nat
az network vnet subnet update --name snet-app \
  --resource-group rg-network-prod --vnet-name vnet-prod \
  --nat-gateway nat-prod
```

No machine in the subnet can now be reached from outside through the NAT gateway. It only passes answers to connections that began inside. It also solves a well-known fault: **SNAT port exhaustion**. Each outgoing connection to the same target needs its own source port on the public address. A program that opens a new connection for every request uses them up, and calls fail at random under load. A NAT gateway has about 64,000 ports for each public address, but reusing connections in the code is the real cure.

Check whether your kind of NAT gateway belongs to one zone or covers several, and plan for the loss of that zone.

### Exercise

All machines in `snet-app` must reach the internet through a firewall at `10.10.1.4`, except for calls to a partner network at `172.20.0.0/16`, which a VPN gateway knows. After you add the route for `0.0.0.0/0`, will the partner still be reached through the VPN? Why?

### Solution

Yes. The gateway has announced the route `172.20.0.0/16`, and it is more specific than `0.0.0.0/0`. The longest prefix wins before the source of a route is considered. If the partner traffic should pass the firewall as well, you add your own route for `172.20.0.0/16`. It has the same prefix as the learned one, and then your own route wins. The answers must come back the same way, so the gateway's subnet needs a route too.

### Key points

- A VNet belongs to one region, and its subnets span all zones.
- Azure keeps five addresses in each subnet.
- The longest prefix wins, and for equal prefixes your own route wins.
- Give private machines an explicit way out, usually a NAT gateway.

### Questions

Question: How do Azure subnets differ from AWS subnets?
Answer: An Azure subnet covers all availability zones of the region, while an AWS subnet lives in one zone. So in Azure you do not create a subnet per zone. You separate subnets by security rules and by services that need a subnet of their own.

Question: Which route is used when several match?
Answer: The one with the longest prefix, so the most specific range. If the prefixes are equal, a user-defined route wins over a route learned from a gateway by BGP, and that wins over a system route. I check the effective routes of the network interface when in doubt.

Question: Under load, calls to an outside API fail at random, but the API is healthy. What could it be?
Answer: SNAT port exhaustion. Each connection to the same target needs its own source port on the public address, and a program that does not reuse connections uses them up. Reuse one HTTP client with a pool first, and add a NAT gateway for more ports.

Question: Why should you not rely on default outbound access?
Answer: Its public address is not yours and can change, so partners cannot allow it, and it opens a way to the internet that nobody planned. New networks do not have it by default. A NAT gateway or a firewall gives a fixed, visible way out.

## Network security groups and finding blocked traffic
Routes say where a packet goes. A **network security group** (NSG) says whether it may pass. You attach it to a subnet or to a network card, and it holds a list of rules for incoming and outgoing traffic.

### How the rules work

Every rule has a priority from 100 to 4096, a direction, a source, a target, ports, a protocol, and the action allow or deny. Azure reads them from the **lowest number** up. The **first match decides**, and the rest is ignored.

Below your rules sit default rules that you cannot delete:

| Priority | Incoming | Outgoing |
|---|---|---|
| 65000 | allow from `VirtualNetwork` | allow to `VirtualNetwork` |
| 65001 | allow from `AzureLoadBalancer` | allow to `Internet` |
| 65500 | deny all | deny all |

Read the first line with care. **Everything inside the network may talk to everything**, and `VirtualNetwork` also includes connected networks. So an NSG without your own rules does not protect the database from the web server, or from a server in a connected network. You must add a deny rule.

```python
RULES = [
    (100, "app", 5432, "allow"),
    (4000, "vnet", "*", "deny"),
    (65000, "vnet", "*", "allow"),
    (65500, "any", "*", "deny"),
]


def groups(source):
    inside = {"app", "web", "peered"}
    return {source, "any"} | ({"vnet"} if source in inside else set())


def decide(source, port):
    for priority, match, rule_port, action in sorted(RULES):
        if match in groups(source) and rule_port in ("*", port):
            return f"{action} by {priority}"


print(decide("app", 5432))
print(decide("web", 5432))
print(decide("internet", 5432))
```

Output:
```text
allow by 100
deny by 4000
deny by 65500
```

Without rule 4000, the web server would be allowed by 65000.

An NSG is **stateful**: the answer to an allowed connection passes without a rule. And a changed rule counts for new connections, while existing ones may continue.

### Names in place of addresses

- **Service tags** are lists of addresses that Microsoft keeps up to date, such as `Storage.WestEurope`, `AzureMonitor` or `AzureFrontDoor.Backend`.
- **Application security groups** (ASG) are labels for network cards. You write "from `asg-app` to `asg-db`", and a new server only needs the label.

```bash
az network nsg rule create --nsg-name nsg-data --name app-to-db \
  --resource-group rg-network-prod --priority 100 \
  --direction Inbound --access Allow --protocol Tcp \
  --source-asgs asg-app --destination-asgs asg-db \
  --destination-port-ranges 5432
az network nsg rule create --nsg-name nsg-data --name deny-vnet \
  --resource-group rg-network-prod --priority 4000 \
  --direction Inbound --access Deny --protocol "*" \
  --source-address-prefixes VirtualNetwork \
  --destination-address-prefixes "*" --destination-port-ranges "*"
```

### Subnet and card

If both the subnet and the card have an NSG, both must allow the packet. For incoming traffic the subnet is asked first, and for outgoing traffic the card. Most teams put rules only on subnets, because two places double the search for errors.

An NSG on a subnet also filters traffic **between machines of the same subnet**. This surprises people who know other clouds.

### When an NSG is not enough

An NSG knows addresses and ports, no domain names and no content. **Azure Firewall** is a managed firewall for a whole network. It allows by name (`*.example.com`), logs each decision, and can compare traffic with lists of known attacks. **DDoS protection** guards public addresses against floods. **Web application firewall** (WAF) checks HTTP requests and sits on Application Gateway or Front Door.

Large companies add **Azure Virtual Network Manager**. Its security admin rules are read **before** all NSGs, so a central team can forbid SSH from the internet everywhere.

### Finding the fault

First look at the symptom.

- **Timeout**: something dropped the packet. Think of NSG, firewall and routes.
- **Connection refused**: the packet arrived, but no program listens on this port.
- **Name does not resolve**: DNS, the topic of the next lesson.

Then use **Network Watcher**:

```bash
az network watcher test-ip-flow --vm vm-app-1 \
  --resource-group rg-orders-prod --direction Outbound \
  --protocol TCP --local 10.30.0.5:50000 --remote 10.30.2.4:5432
az network nic list-effective-nsg --name nic-app-1 \
  --resource-group rg-orders-prod
```

**IP flow verify** (the first command) says "allow" or "deny" and names the rule. **Connection troubleshoot** tests the whole way. **Virtual network flow logs** write down who spoke to whom. They replace the older NSG flow logs.

### Exercise

A web server must take HTTPS only from Azure Front Door. A colleague adds: priority 200, allow port 443 from `Internet`; priority 300, deny port 443 from everywhere except Front Door. What happens, and what is right?

### Solution

Rule 200 matches first and allows everybody, so 300 is never reached for these packets. Correct: priority 200, allow TCP 443 from the service tag `AzureFrontDoor.Backend`. The default rule 65500 denies the rest from the internet. That is not complete, since the tag covers the Front Door of **every** customer. The server must also check the header `X-Azure-FDID` for the ID of your own Front Door, or you use a private link between Front Door and the server.

### Key points

- The lowest priority number is read first, and the first match decides.
- By default, everything in the network and in connected networks may talk to each other.
- NSGs are stateful, so answers need no rule.
- A timeout points to filters or routes, and "refused" points to the program.

### Questions

Question: How does Azure evaluate the rules of a network security group?
Answer: In the order of priority, from the lowest number up, and the first matching rule decides. The default rules come last: traffic inside the virtual network and from the load balancer is allowed, and all other incoming traffic is denied. It is stateful, so answers pass by themselves.

Question: You add an NSG with one rule, allow 5432 from the app subnet, to the database subnet. Can the web subnet still connect?
Answer: Yes. The default rule 65000 allows everything from the virtual network. You need a deny rule with a priority between your allow rule and 65000 that blocks the rest of the VirtualNetwork tag.

Question: What is the difference between an NSG and Azure Firewall?
Answer: An NSG is a free, simple filter by address and port at a subnet or card. Azure Firewall is a central managed service that filters by domain name too, has threat intelligence and logs, and also hides addresses with NAT. They work together: NSGs separate subnets, and the firewall controls what leaves the network.

Question: An app cannot reach a database, and the connection times out. How do you search?
Answer: I resolve the name first and check that the address is the expected one. Then I use IP flow verify from the source to see whether an NSG blocks it, look at the effective routes for a detour through a firewall, and check the firewall settings of the database. "Refused" in place of a timeout would send me to the program itself.

## Private endpoints, service endpoints and DNS
Your database in Azure SQL has a name such as `sql-orders-prod.database.windows.net`, and by default this name leads to a public address. You can restrict who may connect, but the door is on the street. A **private endpoint** moves the door inside.

### What a private endpoint is

It is a network card in your subnet with a private address, for example `10.30.3.5`, that leads to **one** resource. The technology behind it is called **Private Link**. After you create it, you switch off public access of the resource. Machines in connected networks and in your office can use the address too.

```bash
az network private-endpoint create --name pe-sql-orders \
  --resource-group rg-orders-prod \
  --subnet "$ENDPOINT_SUBNET_ID" \
  --private-connection-resource-id "$SQL_SERVER_ID" \
  --group-id sqlServer --connection-name sql-orders
az network private-dns zone create \
  --resource-group rg-network-prod \
  --name privatelink.database.windows.net
az network private-dns link vnet create --name link-prod \
  --resource-group rg-network-prod \
  --zone-name privatelink.database.windows.net \
  --virtual-network "$VNET_ID" --registration-enabled false
az network private-endpoint dns-zone-group create --name default \
  --resource-group rg-orders-prod --endpoint-name pe-sql-orders \
  --private-dns-zone "$DNS_ZONE_ID" --zone-name sql
az sql server update --name sql-orders-prod \
  --resource-group rg-orders-prod --enable-public-network false
```

The `group-id` names the part of the service. A storage account has several: `blob`, `file`, `queue`, `dfs`. **Each needs its own endpoint.** Data Lake tools need both `blob` and `dfs`.

### Why DNS is the hard part

Your code still uses the public name, and it must, because the certificate is made for this name. So the public name has to lead to the private address, but only inside your network. Azure does it with a chain:

```text
sql-orders-prod.database.windows.net
   -> alias of sql-orders-prod.privatelink.database.windows.net
      inside, with a linked private zone:   10.30.3.5
      outside, or without the zone:         the public address
```

After you add an endpoint, the public name becomes an alias for a name with `privatelink` in it. A **private DNS zone** with that name holds the private address. It works only for networks that are **linked** to the zone.

The endless error is this: the endpoint exists, the zone exists, but nobody linked the zone to the network of the app. Then the app gets the public address and is refused, because public access is off.

```bash
nslookup sql-orders-prod.database.windows.net
```

Run it **from the place where the app runs**, not from your laptop. A private address in the answer means that DNS is right.

### DNS from the office

The office has its own DNS servers. They cannot ask private zones directly, since the DNS service of Azure at `168.63.129.16` answers only inside a virtual network. **Azure DNS Private Resolver** solves it. Its **inbound endpoint** has an address in your network, and the office servers forward names such as `database.windows.net` to it. Its **outbound endpoint** does the opposite for the names of the office.

In a company with many networks, keep each `privatelink` zone **once**, in a central place, and link it to the networks that resolve names. If two teams create the same zone, each sees only its own records, and the endpoints of the other seem to be missing.

### Service endpoints

An older and simpler way is the **service endpoint**. It keeps the public address of the service but lets it recognize your subnet.

| Property | Service endpoint | Private endpoint |
|---|---|---|
| Address of the service | public | private, in your subnet |
| Reaches | the service in general | one resource |
| From the office | no | yes |
| Work with DNS | none | yes |
| Charge | none | per hour and per gigabyte |

A service endpoint for storage lets a hacked server also reach the storage of a stranger, unless you add a policy. A private endpoint leads to your resource only. For important data, companies take private endpoints. For a small system where the cost matters, a service endpoint with a firewall rule is a fair choice.

### PaaS inside the network

Some services do not use an endpoint but place themselves in your subnet. This is **VNet injection**, and Azure SQL Managed Instance and one mode of the PostgreSQL service work this way. The choice is made at creation and often cannot be changed.

> The rule "Allow Azure services and resources to access this server" on a database opens it for **every** Azure customer's resources, not only yours. Leave it off.

### Exercise

An app in App Service must reach a storage account that has a private endpoint and no public access. The app gets `403`, and the text says that the request is not authorized to come from this network. The endpoint is healthy. Name three possible causes, in the order in which you check them.

### Solution

1. The app has **no VNet integration**. Then it leaves from public addresses and never enters the network. Without it, nothing else matters.
2. The name resolves to the public address, because the zone `privatelink.blob.core.windows.net` is not linked to the network of the app. Check with `nslookup` in the console of the app.
3. The app calls another part of the account, for example `file` or `dfs`, and only `blob` has an endpoint.

A missing role gives a different message, `AuthorizationPermissionMismatch`.

### Key points

- A private endpoint is a private address in your subnet for one resource.
- The public name must resolve to that address through a linked private DNS zone.
- Test DNS from the place where the app runs.
- Service endpoints keep the public address and do not work from your office.

### Questions

Question: You made a private endpoint for a database and turned off public access, and now the app cannot connect. What do you check first?
Answer: Which address the database name resolves to from inside the app's network. If it is the public one, the privatelink DNS zone is missing, has no record, or is not linked to that network. After that, I check the NSG on the endpoint subnet and whether the app itself is integrated into the network.

Question: What is the difference between a service endpoint and a private endpoint?
Answer: A service endpoint keeps the service on its public address and lets it accept a subnet as the source. A private endpoint gives one resource a private address in my network, which also works from connected networks and the office. The second is stricter, but it needs DNS work and has a charge.

Question: Why must the app keep using the public host name with a private endpoint?
Answer: The TLS certificate of the service is issued for that name, so a connection by address or by the privatelink name would fail the check. The private DNS zone makes the normal name lead to the private address.

Question: A machine in the head office cannot resolve the private address of a storage account in Azure. What is missing?
Answer: The office DNS servers must forward the Azure zones to something inside the network, normally the inbound endpoint of Azure DNS Private Resolver. The Azure DNS address 168.63.129.16 cannot be reached from outside a virtual network. The office must also have a VPN or ExpressRoute to the endpoint.

## Load Balancer, Application Gateway, Front Door and Traffic Manager
Azure has four services that spread traffic, and interviewers like to ask which one you would take. Two questions lead to the answer. Does it need to understand HTTP? And does it work in one region or around the world?

| Traffic | One region | Global |
|---|---|---|
| Any TCP or UDP | Load Balancer | Load Balancer (global tier) |
| HTTP and HTTPS | Application Gateway | Front Door |
| Only DNS answers | none | Traffic Manager |

### Load Balancer

**Azure Load Balancer** passes TCP and UDP connections to machines. It does not look inside, so it is very fast and knows nothing of paths or cookies. It has a public or an **internal** address. The machines see the real address of the client.

The **Standard** kind is closed by default: an NSG must allow the traffic. A **health probe** asks each machine at intervals. It comes from the address `168.63.129.16`, and an NSG or a firewall inside the machine that blocks it makes all machines "unhealthy".

### Application Gateway

**Application Gateway** speaks HTTP. It ends the TLS connection, reads the request, and chooses a pool by **host name and path**: `/api` goes to one pool, `/images` to another. It can keep a user on one server with a cookie, rewrite headers and run a **web application firewall**.

Its parts are a **listener** (port, name, certificate), a **rule**, a **backend pool**, **backend settings** (port, protocol, timeout) and a **probe**. It needs a subnet for itself. The size `/24` is a good choice, because it grows by adding copies.

A **502** from Application Gateway means that it has no healthy backend, or that the backend did not answer in time. Look at "backend health" first. The usual causes:

- The probe uses the wrong host name. App Service answers only to names it knows.
- The probe path returns a redirect or 401 in place of 200.
- An NSG or a route blocks the way.
- The certificate of the backend is not trusted or has another name.

### Front Door

**Azure Front Door** sits at the edge of Microsoft's network, in many cities. A user connects to the nearest one, and TLS ends there. The request then travels over the private network to your region. It offers caching, WAF, rules and a fast switch between regions.

```text
user -> Front Door (nearest edge)
          |-- origin group "shop"
                |-- priority 1: app in westeurope
                |-- priority 2: app in northeurope
```

It picks the origin by health, then by **priority**, then by measured delay, then by **weight**. Since Front Door handles each request itself, a failed region is left within a short time, without waiting for DNS.

**Close the back door.** If your app can still be reached directly, attackers go around the WAF. Allow only the service tag `AzureFrontDoor.Backend` and check the header `X-Azure-FDID`, or use the Premium tier with a private link to the origin.

### Traffic Manager

**Traffic Manager** is only a DNS service that gives different answers. Methods are priority, weighted, performance (nearest by delay), geographic and a few more. The traffic never passes through it, so it works with every protocol, but it cannot see errors of single requests. After a failure, clients keep the old address until their DNS copy expires. Set the time to live to 30 or 60 seconds, and expect some clients to ignore it.

### Combining them

A usual web system has Front Door in front (global, WAF, cache), and behind it in each region either App Service directly or Application Gateway with private machines. For a system in one region, Application Gateway or the entrance of App Service alone is enough. Each step adds cost, delay and one more place to search for faults.

### Timeouts and addresses

Each step closes quiet connections after some time. Load Balancer does it after 4 minutes by default. For long silent connections, turn on keepalive messages.

Behind an HTTP proxy, your app sees the address of the proxy. The real one is in the header `X-Forwarded-For`. Trust this header only from your own proxy, because every client can send it with any content.

### Exercise

Choose for each case: (a) a game server with UDP for players in one region; (b) a shop with customers on three continents and apps in two regions; (c) an internal HTTP app for employees with `/hr` and `/sales` on different servers; (d) a mail relay (SMTP) in two regions, where a switch within minutes is enough.

### Solution

- (a) A public Standard Load Balancer. It passes UDP and is fast.
- (b) Front Door with WAF and an origin group with both regions.
- (c) An Application Gateway with a private address and path rules. It understands paths and stays inside the network.
- (d) Traffic Manager with priority routing, since Front Door speaks only HTTP. The switch waits for DNS.

### Key points

- Load Balancer passes connections, and Application Gateway and Front Door understand HTTP.
- Front Door is global and switches regions without DNS changes.
- Traffic Manager only answers DNS queries.
- Block direct access to the app when a WAF stands in front.

### Questions

Question: You use Traffic Manager to switch regions, but some users still reach the failed region for a while. Why, and how does Front Door differ?
Answer: Traffic Manager only answers DNS queries, so clients keep the old address until the cached answer expires. Front Door receives the HTTP requests itself, so it can send the next request to a healthy region with no DNS change.

Question: When do you take Application Gateway and when Front Door?
Answer: Application Gateway works in one region and inside my network, so it fits internal apps and regional HTTP routing. Front Door is global, with entry points near users, caching and failover between regions. They can also be combined, with Front Door outside and Application Gateway in each region.

Question: Application Gateway returns 502. What do you check?
Answer: First the backend health view. Common causes are a probe with the wrong path or host name, a backend that answers with a redirect or 401, an NSG or route that blocks the subnet of the gateway, a certificate that does not match, or an app that is slower than the timeout.

Question: Your WAF on Front Door blocks attacks, but attacks still reach the app. How is that possible?
Answer: The attackers call the app's own address directly. I restrict the origin so that only my Front Door is accepted, with the AzureFrontDoor.Backend service tag plus a check of the X-Azure-FDID header, or with a private link origin and public access switched off.

## Connecting networks: peering, hub and spoke, VPN and ExpressRoute
One network is easy. A company has twenty, in several subscriptions and regions, plus offices and an old data center. They must reach what they need, and nothing else.

### Peering

**VNet peering** joins two networks directly over Microsoft's own network, also between regions (**global peering**) and between tenants. It must be created on **both** sides. The state is `Connected` only then, and `Initiated` until the second side exists.

Two limits decide most designs:

- The address ranges must not overlap.
- Peering is **not transitive**. If A is joined with B, and B with C, then A does not reach C.

### Hub and spoke

So companies build a **hub** network in the middle with the shared things: a firewall, a VPN gateway, Bastion and DNS. Each app gets its own **spoke** network and is peered with the hub.

```text
         office
           |  VPN or ExpressRoute
      +----+-----------------+
      | hub 10.10.0.0/16     |
      | firewall 10.10.1.4   |
      +--+--------+-------+--+
         |        |       |
      shop     billing   test      (spokes)
```

For a packet from `shop` to `billing`, three things are needed, because peering does not pass traffic on by itself:

1. A route in each spoke that sends the other ranges to the firewall `10.10.1.4`.
2. The peering setting **allow forwarded traffic**, or packets that did not start in the hub are dropped.
3. A rule in the firewall that allows this pair.

For the office, the peering on the hub side has **allow gateway transit**, and the one on the spoke side has **use remote gateways**. Then all spokes share one VPN gateway.

```bash
az network vnet peering create --name hub-to-shop \
  --resource-group rg-hub --vnet-name vnet-hub \
  --remote-vnet "$SHOP_VNET_ID" --allow-vnet-access \
  --allow-forwarded-traffic --allow-gateway-transit
az network vnet peering create --name shop-to-hub \
  --resource-group rg-shop --vnet-name vnet-shop \
  --remote-vnet "$HUB_VNET_ID" --allow-vnet-access \
  --allow-forwarded-traffic --use-remote-gateways
```

The second command fails if the hub has no gateway yet.

**Azure Virtual WAN** is a hub that Microsoft runs for you. It routes between networks, offices and regions without route tables of your own. It is worth its cost with many offices and regions. For a few networks, a hub of your own is easier to understand.

### Ways to the office

| Property | Site-to-site VPN | ExpressRoute |
|---|---|---|
| Path | encrypted, over the internet | private line of a provider |
| Setup time | hours | weeks |
| Delay | varies | steady |
| Encryption | yes (IPsec) | not by default |

- Run the VPN gateway **active-active**, so with two addresses, and in zones. Creating one takes about half an hour or more.
- ExpressRoute consists of a **circuit** with two connections. For a serious system, use circuits in two places, or a VPN as the reserve.
- **Point-to-site VPN** is for single laptops and signs in with Entra ID.
- Routes are exchanged with **BGP**, a protocol by which both sides tell each other their ranges, so nobody has to keep lists by hand.

If ExpressRoute and VPN announce the same range, Azure prefers ExpressRoute.

### The classic faults

**One direction works.** The way there exists, but not the way back. Routes are needed on both sides.

**The asymmetric path.** The packet goes there through the firewall, and the answer comes back directly. The firewall sees only half of the conversation and drops it. It happens when a route table is missing on one of the subnets, very often on `GatewaySubnet`.

**A new network cannot be connected.** Its range overlaps with another. You would have to use NAT or build it again. This is why you plan ranges first.

### One subscription for the network

In larger companies, the hub lives in its own subscription and belongs to a network team. App teams get a spoke with fixed ranges. They manage their app, but not the peering to the hub. This is part of the "landing zone" in a later lesson.

### Exercise

`vnet-shop` and `vnet-billing` are both peered with the hub, which has a firewall. A server in the shop cannot reach an API in billing on port 443. The peerings show `Connected`. List your checks in order.

### Solution

1. Effective routes on the server's card in the shop: does `billing`'s range point to `10.10.1.4`? If not, the route table is missing or not attached to the subnet.
2. The same on the API's subnet for the way back.
3. Both peerings: is forwarded traffic allowed?
4. The firewall log: is there a deny for this pair? No entry at all means that the packet never arrived, so go back to 1.
5. The NSG in billing: does it allow 443 from the range of the shop? What the tag `VirtualNetwork` covers depends on peerings and on your own routes, so it is hard to predict. Name the range.

### Key points

- Peering must exist on both sides and is not transitive.
- In a hub and spoke design, traffic between spokes needs routes, forwarded traffic and a firewall rule.
- ExpressRoute is steady but not encrypted by default.
- Always check the way back as well.

### Questions

Question: Network A is peered with B, and B with C. Can A reach C?
Answer: Not by itself, because peering is not transitive. Either peer A with C, or send the traffic through a firewall or router in B with user-defined routes and allowed forwarded traffic. Virtual WAN does this routing as a service.

Question: What is a hub and spoke network, and why do companies use it?
Answer: A central network holds shared services such as firewall, VPN gateway and DNS, and each app has its own network that is peered with it. Controls and costs are shared, apps stay separate, and a new app needs only one connection.

Question: VPN or ExpressRoute?
Answer: A VPN is ready within hours, encrypted and cheaper, but its speed depends on the internet. ExpressRoute is a private line with steady delay and high throughput, takes weeks and is not encrypted by default. Many companies use ExpressRoute and keep a VPN as the reserve.

Question: Traffic from the office to a spoke reaches the server, but the connection is never established, and a firewall sits in the hub. What do you suspect?
Answer: An asymmetric path. One direction passes the firewall and the other does not, so the firewall drops packets of a connection it does not know. I would check the route table on the GatewaySubnet and on the spoke subnet, so that both directions go through the firewall.
