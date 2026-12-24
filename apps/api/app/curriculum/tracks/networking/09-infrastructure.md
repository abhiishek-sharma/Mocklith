---
title: Load balancers, firewalls, VPN and cloud
level: advanced
---

## Proxies, load balancers and CDNs
One server is not enough for many users, and if it fails, everything is down. So requests usually pass through machines in the middle. They spread the work, hide the servers and answer some requests themselves.

### Forward and reverse proxy

A **forward proxy** stands in front of the **clients**. A company sends all web traffic of its employees through it, to filter or record it. The server sees the proxy and not the client.

A **reverse proxy** stands in front of the **servers**. The client thinks it is the server. It ends TLS, compresses, caches, limits requests and passes them on. nginx, HAProxy, Envoy and the load balancers of cloud providers are reverse proxies.

### Layer 4 or layer 7

| Property | Layer 4 | Layer 7 |
|---|---|---|
| Sees | Addresses and ports | The whole HTTP request |
| Decides by | Connection | Path, host, header, cookie |
| TLS | Passes it through, usually | Ends it |
| Speed | Very high | High, more work for each request |
| Good for | Databases, any TCP or UDP | Web sites and APIs |

A layer 4 balancer chooses a server once per **connection**. This leads to a known trap: with HTTP/2 or gRPC, a client keeps one connection open and sends all requests over it. All of them go to the same server, and the others have nothing to do. A layer 7 balancer spreads single requests and solves this.

### How to choose a server

- **Round robin**: one after the other. Good if the servers and requests are alike.
- **Weighted**: stronger servers get more.
- **Least connections**: the server with the fewest open requests. Good when requests take different times.
- **Two random choices**: pick two at random and take the less busy one. Nearly as good as the best, with little knowledge needed.
- **Hash**: the same client or key always goes to the same server. Good for caches.

A simple hash with "number modulo servers" has a weakness. When one server is added, nearly all keys move. **Consistent hashing** solves this. Servers and keys are placed on a ring of numbers, and each key belongs to the next server on the ring.

```python
import bisect
import hashlib


def position(text):
    return int(hashlib.md5(text.encode()).hexdigest(), 16)


def ring_choice(servers, points=100):
    ring = sorted((position(f"{s}#{n}"), s) for s in servers for n in range(points))
    places = [place for place, _ in ring]
    return lambda key: ring[bisect.bisect(places, position(key)) % len(ring)][1]


def modulo_choice(servers):
    return lambda key: servers[position(key) % len(servers)]


keys = [f"user{n}" for n in range(10_000)]
for make in (modulo_choice, ring_choice):
    before, after = make(["a", "b", "c", "d"]), make(["a", "b", "c", "d", "e"])
    moved = sum(before(key) != after(key) for key in keys)
    print(f"{make.__name__:14} {moved / len(keys):.0%} of the keys moved")
```

Output:
```text
modulo_choice  80% of the keys moved
ring_choice    20% of the keys moved
```

In the best case, one fifth of the keys must move to the fifth server. The ring comes close to that. The many points per server make the parts equal.

### Health checks

The balancer asks each server regularly, for example with `GET /health`. After some failures, the server gets no more requests. Two mistakes are common. If the check only says "the process runs", a server without a database connection still gets traffic. If the check tests the database, a short problem of the database removes **all** servers at once. Good balancers then send to all servers anyway, because trying is better than nothing.

### What the application must know

The server sees the address of the balancer and not the client. The proxy therefore adds headers: `X-Forwarded-For` with the client's address and `X-Forwarded-Proto` with `https`. A client can send these headers itself. So trust them only from your own proxy, and let the proxy overwrite them.

**Sticky sessions** send a user always to the same server. They help old applications that keep sessions in memory. But the load gets uneven, and a restart signs users out. Better keep the state in a shared store.

Timeouts must fit together. If the balancer closes idle connections after 60 seconds, the server must keep them a little **longer**. Otherwise the server closes at the moment when the balancer sends a request, and the user sees a 502.

### CDN

A **content delivery network** has servers in many cities. The user connects to a near one. Images, scripts and videos come from its cache. If it does not have a file, it loads it from your **origin** server and keeps it as long as your cache headers allow. Even for pages that cannot be cached, a CDN helps: TCP and TLS are set up with the near server, and the long way uses a warm connection.

> The balancer itself must not be the single point of failure. Run at least two, with a shared address that moves (VRRP), several DNS entries or anycast. Managed cloud balancers do this for you.

### Exercise

Three servers behind a round robin balancer have the same power. Server B is always at 90 percent load, the others at 40. The service uses gRPC. Give the likely reason and the solution.

### Solution

The balancer works on layer 4 and counts connections. Each gRPC client opens one long connection, and a few very active clients happen to be on B. Use a balancer that understands HTTP/2 and spreads each request, or balance in the client. As a small help, the servers can close connections after some minutes, so that the clients are spread again.

### Key points

- A reverse proxy stands in front of servers, and a forward proxy in front of clients.
- Layer 4 spreads connections, and layer 7 spreads requests.
- Consistent hashing moves only few keys when a server is added.
- Trust forwarded headers only from your own proxy, and match the idle timeouts.

### Questions

Question: What is the difference between a layer 4 and a layer 7 load balancer?
Answer: A layer 4 balancer sees addresses and ports, chooses a server per connection and passes the bytes on. A layer 7 balancer reads the HTTP request, so it can route by path or header, end TLS and spread single requests. It needs more processing.

Question: Why is consistent hashing better than modulo for a group of cache servers?
Answer: With modulo, adding or removing a server changes the place of nearly every key, so almost the whole cache becomes useless at once. With consistent hashing, only the keys next to the changed server move, about one part in n.

Question: Users sometimes see a 502, although the application has no errors in its log. What could be the cause?
Answer: The application closes idle connections earlier than the balancer. The balancer sends a request at that very moment and gets a reset. Set the keepalive time of the application a bit longer than that of the balancer. Restarts without an orderly end cause the same picture.

Question: How does a CDN make a site faster for content that cannot be cached?
Answer: The user sets up TCP and TLS with a server nearby, so these round trips are short. The CDN uses existing connections with large windows to the origin and often better paths. Only one long round trip remains.

## Firewalls: rules, state and mistakes
A **firewall** decides which packets may pass. It stands at the border of a network, on each host, and in every cloud network. The idea is simple, but wrong rules are among the most common reasons for "it does not work" and for break-ins.

### From packets to connections

A **stateless** filter looks at each packet alone: addresses, ports, protocol. If you allow outgoing connections to port 443, you must also allow the answers, which come from port 443 to a random high port. So you must open thousands of ports.

A **stateful** firewall remembers connections. If a connection was allowed at its start, all later packets in both directions pass. This is the normal kind today. Its table has a limited size. When it is full, new connections fail while old ones work.

A **layer 7** firewall reads the content. A **web application firewall** (WAF) looks for attack patterns in HTTP requests. It helps against simple attacks and gives time during an emergency, but it does not replace repairing the application.

### Rules and their order

A rule set is a list. For most firewalls, the **first** rule that fits decides, and at the end stands a default. The safe default is: deny everything that is not allowed.

```python
import ipaddress

RULES = [
    ("allow", "10.0.0.0/8", 22),
    ("deny", "203.0.113.0/24", None),
    ("allow", "0.0.0.0/0", 443),
]


def decide(source, port, rules=RULES, default="deny"):
    address = ipaddress.ip_address(source)
    for number, (action, network, rule_port) in enumerate(rules, start=1):
        fits = address in ipaddress.ip_network(network)
        if fits and rule_port in (None, port):
            return f"{action} (rule {number})"
    return f"{default} (default)"


for source, port in (("10.1.2.3", 22), ("198.51.100.7", 443),
                     ("203.0.113.9", 443), ("198.51.100.7", 22)):
    print(f"{source:13} port {port:3}: {decide(source, port)}")

wrong_order = [RULES[2], RULES[1]]
print("wrong order:", decide("203.0.113.9", 443, wrong_order))
```

Output:
```text
10.1.2.3      port  22: allow (rule 1)
198.51.100.7  port 443: allow (rule 3)
203.0.113.9   port 443: deny (rule 2)
198.51.100.7  port  22: deny (default)
wrong order: allow (rule 1)
```

The last line shows the classic mistake: a general rule stands before a special one, so the special one never works.

### DROP or REJECT

- **REJECT** answers with an error. The client knows at once: "connection refused" or "prohibited".
- **DROP** says nothing. The client waits until its timeout.

Inside your own network, REJECT saves time when you look for errors. Toward the internet, many use DROP to give little information. When you see a timeout, think of a DROP rule first.

### Rules on Linux

Linux filters packets in the kernel. The tool today is `nft`, and the older `iptables` is still common. `ufw` and `firewalld` are simpler front ends.

```text
table inet filter {
  chain input {
    type filter hook input priority 0; policy drop;
    ct state established,related accept
    ct state invalid drop
    iif "lo" accept
    meta l4proto { icmp, ipv6-icmp } accept
    ip saddr 10.0.0.0/8 tcp dport 22 accept
    tcp dport { 80, 443 } accept
  }
}
```

Read it line by line. The policy is drop. Packets of known connections pass. Local traffic passes. ICMP passes, so that the path MTU works. SSH is allowed only from the internal network, and web traffic from everywhere. The table type `inet` covers IPv4 and IPv6 together, so IPv6 is not forgotten.

Container tools write their own rules. A published container port is often reachable from outside although `ufw` seems to block it, because the packets pass through a different chain. Bind the port to `127.0.0.1` if only the local proxy should reach it.

### Zones

Divide a network by trust. Servers that face the internet are in a separate zone, the **DMZ**. The database is in an inner zone. From the internet, only the DMZ can be reached, and only the application servers may talk to the database. If the web server is taken over, the attacker still does not have the database port of everything.

Outgoing traffic deserves rules too. A server that needs only one payment service should not be able to reach every address in the world. This stops much of the damage after a break-in, because stolen data must leave somehow.

### Changing rules safely

1. Look at the present rules and save them.
2. When you work over SSH, plan a way back: a job that restores the old rules in five minutes unless you stop it.
3. Allow first, then deny. Test from outside with a second connection before you close the first.
4. Write down who needs each rule and why. Remove rules that nobody needs.

> Rules without an owner grow into hundreds, and nobody dares to delete one. Give each rule a comment and check them regularly. An open port "for a test" from three years ago is a gift for attackers.

### Exercise

A database at 10.0.5.10 should accept connections on port 5432 only from the application servers in 10.0.3.0/24. The administrator also needs SSH from 10.0.9.4. Write the rules in order with a default.

### Solution

1. Allow packets of known connections. 2. Allow source 10.0.3.0/24 to port 5432. 3. Allow source 10.0.9.4 to port 22. 4. Allow ICMP errors and local traffic. 5. Default: deny. With a stateful firewall, no rule for the answers is needed.

### Key points

- A stateful firewall remembers connections, so answers pass without an own rule.
- The first matching rule usually wins, so special rules come before general ones.
- Deny by default, and also limit outgoing traffic.
- DROP causes timeouts, and REJECT gives a quick error.

### Questions

Question: What is the difference between a stateful and a stateless firewall?
Answer: A stateless one judges each packet alone, so you must allow both directions by hand. A stateful one records connections and lets all packets of an allowed connection pass. It is easier and safer to configure but needs memory for its table.

Question: A connection to a server ends in a timeout, although the service runs and listens on all addresses. Where do you look?
Answer: A timeout without an answer suggests that packets are dropped. I check the firewall on the host, the cloud security rules, the network rules and the route back. A capture on the server shows whether the SYN arrives.

Question: Why should a server not have free access to the internet, although it only sends?
Answer: After a break-in, the attacker needs an outgoing connection to load tools and to send data away. If only the necessary targets are allowed, many attacks fail or become visible in the logs.

Question: What does a web application firewall do, and what does it not do?
Answer: It reads HTTP requests and blocks known attack patterns such as simple SQL injection. It can be passed by unusual forms and knows nothing about the logic of your application. So it is an extra layer and not a replacement for safe code.

## VPNs, tunnels and private access
A **tunnel** puts complete packets into other packets. The network between sees only the outer packet. A **VPN** (virtual private network) is a tunnel with encryption and a check of who is on the other side. It connects private networks or single computers over the public internet, as if they had a cable between them.

### How a packet travels

```text
 laptop 10.8.0.2                                        server 10.0.5.10
   original:   [IP 10.8.0.2 -> 10.0.5.10 | TCP | data]
   on the way: [IP 192.0.2.7 -> 203.0.113.1 | UDP | encrypted original]
 VPN client                VPN gateway 203.0.113.1, decrypts and forwards
```

The operating system has a virtual network card, for example `wg0`. The route for the private network points to this card. The VPN program takes each packet from it, encrypts it, and sends it to the gateway.

### Two kinds of use

- **Site to site**: two gateways connect whole networks, for example an office with a cloud network. The computers behind them know nothing about it.
- **Remote access**: a single laptop connects to a company.

### Protocols

| Protocol | Works on | Notes |
|---|---|---|
| **IPsec** | Layer 3 | Standard between gateways of different makers, many settings |
| **WireGuard** | Layer 3, UDP | Small, fast, few settings, keys like SSH |
| **OpenVPN** | UDP or TCP | Flexible, slower, passes many firewalls |
| **GRE, VXLAN** | Tunnel only | **No** encryption, used inside data centers |
| **SSH** | One port or a proxy | Quick help for single connections |

WireGuard shows the idea well. Each side has a pair of keys. The configuration of a laptop:

```ini
[Interface]
PrivateKey = <private key of the laptop>
Address = 10.8.0.2/32
DNS = 10.0.0.53
MTU = 1420

[Peer]
PublicKey = <public key of the gateway>
Endpoint = vpn.example.com:51820
AllowedIPs = 10.0.0.0/16, 10.8.0.0/24
PersistentKeepalive = 25
```

`AllowedIPs` does two jobs. For outgoing packets, it is the route: these addresses go into the tunnel. For incoming packets, it is a filter: only these source addresses are accepted from this peer. `PersistentKeepalive` keeps the line in the NAT table open.

### Full or split tunnel

With a **full tunnel** (`AllowedIPs = 0.0.0.0/0, ::/0`), all traffic goes through the company. It can be checked there, but video calls take a detour. With a **split tunnel**, only the private ranges go into the tunnel. This is faster, but the laptop is in two networks at once.

DNS needs care with a split tunnel. Internal names must go to the internal DNS server, and others may go to the normal one. "The VPN is connected, but `intranet.example.com` is not found" is nearly always this.

### Tunnels cost space

The outer headers need room, so less remains for the content. For WireGuard over IPv4, the overhead is 20 (IP) + 8 (UDP) + 32 = 60 bytes, over IPv6 80. That is why the MTU is usually set to 1420.

```python
def inner_mtu(outer, *overheads):
    return outer - sum(overheads)


plans = {
    "WireGuard over IPv4": (20, 8, 32),
    "WireGuard over IPv6": (40, 8, 32),
    "VXLAN over IPv4": (20, 8, 8, 14),
    "VXLAN inside WireGuard": (40, 8, 32, 20, 8, 8, 14),
}
for name, parts in plans.items():
    mtu = inner_mtu(1500, *parts)
    print(f"{name:23} MTU {mtu}, TCP data per packet {mtu - 40}")
```

Output:
```text
WireGuard over IPv4     MTU 1440, TCP data per packet 1400
WireGuard over IPv6     MTU 1420, TCP data per packet 1380
VXLAN over IPv4         MTU 1450, TCP data per packet 1410
VXLAN inside WireGuard  MTU 1370, TCP data per packet 1330
```

If the MTU is wrong and ICMP is blocked, small requests work and large ones hang, as in the lesson about ICMP.

Never put TCP into TCP if you can avoid it. If the outer connection loses a packet, both levels repeat data and slow down at the same time. So VPNs prefer UDP.

### SSH as a small tunnel

```bash
# a local port that leads to a database behind a jump host
ssh -L 5433:db.internal:5432 user@jump.example.com

# go through a jump host to an inner machine
ssh -J user@jump.example.com user@10.0.5.10

# a SOCKS proxy on local port 1080
ssh -D 1080 user@jump.example.com
```

With the first command, your program connects to `localhost:5433`, and the jump host opens the connection to the database. The name `db.internal` is resolved on the jump host, not on your laptop.

### Zero trust

A classic VPN gives access to a whole network. If an attacker takes over one laptop, they are inside. The idea of **zero trust** is: being in the network proves nothing. Each request is checked by itself: who is it, is the device in order, is this person allowed to use this application? A proxy in front of each application does this with the company's login. Many companies replace the general VPN with it.

> A VPN from a public provider hides your traffic from the local network and hides your address from web sites. But the provider then sees which servers you contact. You move your trust and do not remove it.

### Exercise

A WireGuard tunnel is up: `wg show` reports a recent handshake. The laptop reaches the gateway 10.8.0.1, but not the server 10.0.5.10. Name three things to check.

### Solution

(1) `AllowedIPs` on the laptop must contain 10.0.0.0/16, or the packet does not enter the tunnel (`ip route get 10.0.5.10` shows it). (2) The gateway must forward packets: `net.ipv4.ip_forward = 1`, and its firewall must allow the way. (3) The server needs a way back to 10.8.0.0/24 through the gateway, or the gateway must use source NAT. A capture on the gateway shows how far the packet gets.

### Key points

- A VPN wraps packets in encrypted packets and checks both ends.
- Site to site connects networks, and remote access connects single computers.
- The tunnel makes the MTU smaller, and a wrong MTU makes large transfers hang.
- Forwarding, return routes and DNS are the usual problems when the tunnel itself is up.

### Questions

Question: What does a VPN do on the level of packets?
Answer: A virtual network card receives the packet for the private network. The VPN program encrypts it and puts it into a new packet to the gateway. The gateway checks and decrypts it and forwards the inner packet. The network between sees only traffic between the two outer addresses.

Question: What is the difference between a full and a split tunnel?
Answer: A full tunnel sends all traffic through the VPN, so the company can check it, but it takes a detour. A split tunnel sends only private addresses into the VPN, and the rest goes directly to the internet. It is faster but gives less control.

Question: Why do VPNs prefer UDP over TCP?
Answer: The traffic inside is often TCP already. With TCP outside too, a lost packet causes repeats and slowdowns on both levels, which makes the speed collapse. UDP leaves the reliability to the inner connection.

Question: What does zero trust change compared with a classic VPN?
Answer: The place in the network no longer gives any right. Each access to each application is checked for the user, the device and the permission. So a stolen laptop or a taken-over server does not open the whole network.

## Cloud and container networks
In the cloud, nobody plugs in cables. You describe a network in a form or a file, and it exists a minute later. The ideas are the same as before, but the names are new, and some habits from real networks do not work.

### The building blocks

| Block | What it is |
|---|---|
| **Virtual network** (VPC or VNet) | Your own private address range, separate from other customers |
| **Subnet** | A part of the range, usually in one zone (data center) |
| **Route table** | Where packets of a subnet go |
| **Internet gateway** | The door to the internet for machines with a public address |
| **NAT gateway** | Lets private machines open outgoing connections |
| **Security group** | A stateful firewall at each machine |
| **Network ACL** | A stateless filter at the subnet, in some clouds |
| **Peering, transit** | Connections between virtual networks |
| **Private endpoint** | A way to a cloud service without the internet |

There is no switch in the usual sense. The provider's software routes each packet. Broadcasts normally do not work, so tricks with ARP or a moving address need the interface of the cloud.

### Public and private subnets

A subnet is **public** if its route table sends 0.0.0.0/0 to the internet gateway. It is **private** if it does not. A typical design for a web application:

```text
 internet
    |
 load balancer           public subnets,  zone a and zone b
    |
 application servers     private subnets, zone a and zone b --> NAT gateway --> out
    |
 database                private subnets without a way to the internet
```

Use at least two zones, so that the failure of one data center does not stop you. Plan the ranges large enough and without overlaps with your offices.

```python
import ipaddress

vpc = ipaddress.ip_network("10.40.0.0/16")
blocks = vpc.subnets(new_prefix=20)
plan = {}
for tier in ("public", "application", "database"):
    for zone in "ab":
        plan[f"{tier}-{zone}"] = next(blocks)
for name, network in plan.items():
    print(f"{name:14} {network}")
print("free blocks of this size:", len(list(blocks)))
```

Output:
```text
public-a       10.40.0.0/20
public-b       10.40.16.0/20
application-a  10.40.32.0/20
application-b  10.40.48.0/20
database-a     10.40.64.0/20
database-b     10.40.80.0/20
free blocks of this size: 10
```

### Security groups

A security group belongs to a machine and not to a place in the network. The best feature: a rule can name another **group** and not an address. "Port 5432 from the group `app`" stays right when servers come and go. The groups are stateful, so answers pass. In the common model, there are only allow rules, and everything else is denied.

A typical chain: group `lb` allows 443 from everywhere, group `app` allows 8080 only from `lb`, and group `db` allows 5432 only from `app`.

### When a machine cannot reach something

Go through the way in order:

1. Does the security group of the **source** allow the outgoing connection?
2. Does the route table of its subnet have a line for the target?
3. For the internet: has the machine a public address and an internet gateway, or is there a NAT gateway in a **public** subnet?
4. Do the network ACLs allow both directions, including the high ports for the answers?
5. Does the security group of the **target** allow the source and the port?
6. Does the program listen on the right address?

Clouds record accepted and rejected connections in **flow logs**. They answer most of these questions.

### Costs and limits

Traffic inside a zone is usually free or cheap. Between zones, between regions and to the internet, it costs money. A service that talks a lot to a database in another zone pays twice: with latency and with money. A NAT gateway often charges for each gigabyte, so large downloads from cloud storage should use a private endpoint.

Peering is usually not **transitive**: if A is connected to B and B to C, A still cannot reach C through B. For many networks, use a central transit service.

### Containers on one host

A container has its own network namespace, a **virtual cable** (veth pair) to the host, and an address in a private range. On the host, a software switch (bridge) connects all containers. Traffic to the outside gets the address of the host by NAT. A published port is a forwarding rule.

Containers in the same user-defined network find each other by name. `localhost` inside a container is the container itself. So an application that looks for its database at `localhost` fails, although the database container runs on the same machine.

### Kubernetes in short

- Every **pod** has its own address. All pods can reach each other without NAT. A network plugin (CNI) builds this, with tunnels such as VXLAN or with real routes.
- Pods come and go, so their addresses change. A **service** has a fixed virtual address and a DNS name, such as `orders.shop.svc.cluster.local`. Rules on each node spread the connections over the healthy pods.
- An **ingress** or gateway brings HTTP traffic from outside to services.
- A **network policy** is the firewall between pods. Without one, every pod may talk to every other pod. Not all plugins enforce policies, so test them.

> A service address is virtual. In many setups, nothing answers a ping there, because the rules exist only for the ports of the service. Test with the real port.

### Exercise

A server in a private subnet cannot install updates from the internet. It has a route 0.0.0.0/0 to a NAT gateway. The NAT gateway is in the same private subnet. What is wrong?

### Solution

The NAT gateway itself needs a way to the internet. In a private subnet, its own packets follow the same route, back to itself, and never reach the internet gateway. Put it into a public subnet whose route table has 0.0.0.0/0 to the internet gateway, and let the private subnet point to it.

### Key points

- A subnet is public because its route leads to an internet gateway, not because of its name.
- Security groups are stateful and can name other groups as the source.
- For a failing connection, check source rules, routes, gateways, ACLs, target rules and the program, in this order.
- In containers, localhost is the container itself, and services give stable names to changing pods.

### Questions

Question: What makes a subnet public in the cloud?
Answer: Its route table has a default route to an internet gateway, and its machines have public addresses. A private subnet has no such route. Its machines can reach the internet only through a NAT gateway and cannot be reached from outside.

Question: What is the difference between a security group and a network ACL?
Answer: A security group belongs to a machine, is stateful and normally has only allow rules. A network ACL belongs to a subnet, is stateless, and has ordered allow and deny rules, so the answers must be allowed too. Most designs use security groups and leave the ACL open.

Question: An application in a container cannot connect to a database on `localhost:5432`, although the database container runs on the same host. Why?
Answer: Each container has its own network namespace, so localhost is the container itself. Put both into the same container network and use the name of the database container, or use the address of the host with a published port.

Question: Why do pods use a service and not the addresses of other pods?
Answer: Pods are replaced at any time and get new addresses. A service has a stable name and virtual address and forwards to the pods that are ready. So clients need no knowledge about single pods.
