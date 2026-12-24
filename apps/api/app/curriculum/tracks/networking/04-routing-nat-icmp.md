---
title: Routing, NAT and ICMP
level: intermediate
---

## Forwarding and the longest prefix
A router has several interfaces, each in another network. For every packet, it must decide in a fraction of a microsecond where to send it. It does not know the whole path. It knows only the **next hop**, the next router or the last link. The packet reaches its target because each router on the way makes a good decision.

Keep two words apart. **Routing** is building the table of ways, often with the help of protocols. **Forwarding** is using the table for a single packet.

### The routing table

Each line has a network, a next hop or interface, and often a cost.

| Network | Next hop | Interface |
|---|---|---|
| 10.1.0.0/16 | 10.0.0.2 | eth1 |
| 10.1.5.0/24 | 10.0.0.3 | eth2 |
| 192.168.7.0/24 | directly connected | eth0 |
| 0.0.0.0/0 | 203.0.113.1 | eth3 |

The last line is the **default route**. It fits every address and is used if nothing better exists. A host has a table too, normally with two lines: its own network and the default route.

### Longest prefix match

The address 10.1.5.9 fits three lines: 10.1.0.0/16, 10.1.5.0/24 and 0.0.0.0/0. The rule is: the **most specific** line wins, which means the one with the longest prefix. So the packet goes to 10.0.0.3. The order of the lines does not matter.

```python
import ipaddress

table = {
    "0.0.0.0/0": "203.0.113.1",
    "10.1.0.0/16": "10.0.0.2",
    "10.1.5.0/24": "10.0.0.3",
    "192.168.7.0/24": "direct",
}


def next_hop(address):
    target = ipaddress.ip_address(address)
    fits = [ipaddress.ip_network(n) for n in table
            if target in ipaddress.ip_network(n)]
    if not fits:
        return "drop: no route"
    best = max(fits, key=lambda network: network.prefixlen)
    return f"{best} -> {table[str(best)]}"


for address in ("10.1.5.9", "10.1.6.9", "192.168.7.30", "198.51.100.4"):
    print(f"{address:13} {next_hop(address)}")
```

Output:
```text
10.1.5.9      10.1.5.0/24 -> 10.0.0.3
10.1.6.9      10.1.0.0/16 -> 10.0.0.2
192.168.7.30  192.168.7.0/24 -> direct
198.51.100.4  0.0.0.0/0 -> 203.0.113.1
```

This rule is powerful. A company can announce a large block and send one small part of it somewhere else with a more specific line. Real routers store the table in a tree of bits (a **trie**) or in special memory, so that a lookup takes only a few steps even with a million entries.

### What a router does with a packet

1. Check the frame, remove it, and check the header of the packet.
2. Is the packet for the router itself? Then handle it locally.
3. Lower the TTL. If it becomes 0, drop the packet and send an ICMP message "time exceeded" to the sender.
4. Find the best line in the table. Without one, drop the packet and send "destination unreachable".
5. If the packet is too large for the next link, split it or send an ICMP message.
6. Find the MAC address of the next hop with ARP, build a new frame, and put it into the queue of the interface.

The router keeps no memory of connections. Each packet is handled alone. So packets of one connection may take different ways, although routers normally keep them together with a hash of the addresses and ports.

### There and back

A connection needs a way in **both** directions. A frequent error is a missing return route. The request arrives at the server, but the server does not know the way back to the client. The client sees only a timeout. If ping fails, always ask: did the request not arrive, or did the answer not come back? A capture on the target tells you.

The way back may also be different from the way there. This **asymmetric routing** is normal on the internet, but a firewall that keeps track of connections drops packets if it sees only one direction.

### Routes on Linux

```bash
ip route                                     # the table
ip route get 198.51.100.4                    # which line is used for this address
sudo ip route add 10.8.0.0/16 via 10.0.0.9   # add a route
sudo sysctl -w net.ipv4.ip_forward=1         # let this machine forward packets
```

`ip route get` is the most useful of these. It shows the interface, the next hop and the source address that the kernel would choose. A Linux machine forwards packets between its interfaces only if `ip_forward` is on. Forgetting this is a classic mistake when you build a VPN or a router.

A typical answer:

```text
$ ip route
default via 192.168.1.1 dev wlan0 proto dhcp metric 600
10.8.0.0/16 via 10.0.0.9 dev tun0
192.168.1.0/24 dev wlan0 proto kernel scope link src 192.168.1.5
```

The first line came from DHCP. The second was added for a VPN. The third was created by the kernel when the interface got its address.

> A laptop with a cable and Wi-Fi has two default routes. Both have the same prefix length, so the lower **metric** wins. If the cable is connected to a network without internet access, everything fails, although Wi-Fi works.

### Exercise

A router has these lines: 10.0.0.0/8 to A, 10.64.0.0/10 to B, 10.64.32.0/19 to C, 0.0.0.0/0 to D. Where do packets to 10.64.40.1, 10.100.0.1, 10.200.0.1 and 11.0.0.1 go?

### Solution

10.64.40.1: the /19 covers 10.64.32.0 to 10.64.63.255, so C. 10.100.0.1: the /10 covers 10.64.0.0 to 10.127.255.255, so B. 10.200.0.1: only the /8 fits, apart from the default, so A. 11.0.0.1: only the default route, so D.

### Key points

- A router knows only the next hop and decides for each packet alone.
- The line with the longest matching prefix wins, whatever the order.
- Each router lowers the TTL and builds a new frame.
- Always check the way back too, because a missing return route looks like a timeout.

### Questions

Question: A routing table has 10.0.0.0/8 and 10.2.0.0/16. Which line is used for 10.2.3.4, and why?
Answer: The line 10.2.0.0/16, because it has the longest matching prefix and so is more specific. The other line is used for all other addresses that start with 10.

Question: What is the difference between routing and forwarding?
Answer: Routing builds the table with the best ways, by hand or with protocols, and takes seconds or longer. Forwarding looks up each packet in this table and sends it out, in less than a microsecond, often in hardware.

Question: A ping to a server fails, but a capture on the server shows the request arriving. What is wrong?
Answer: The way back does not work. The server may have no route to the client's network, a wrong gateway or a firewall that drops the answer. Check on the server which route it would use for the address of the client.

Question: What does a router do when it has no matching route?
Answer: It drops the packet and normally sends an ICMP message "destination unreachable" to the sender. With a default route, this case does not occur, because the default fits every address.

## Routing protocols: distance vector, link state and BGP
In a small network, you can write routes by hand. These **static routes** are simple and predictable, but they do not react when a line fails. With hundreds of routers, the routers must find the ways themselves and adapt. A **routing protocol** does this. When all routers agree again after a change, the network has **converged**.

### Distance vector

Each router tells its neighbors: "I can reach these networks at this cost." A neighbor adds the cost of the link and keeps the cheapest offer. The router knows distances and directions, but not the map. The math behind it is the **Bellman-Ford** method.

```python
INF = 16


def exchange(tables, links):
    changed = False
    for a, b in list(links) + [(b, a) for a, b in links]:
        cost = links.get((a, b)) or links[(b, a)]
        for target, (distance, _) in list(tables[b].items()):
            offer = min(distance + cost, INF)
            if offer < tables[a].get(target, (INF, None))[0]:
                tables[a][target] = (offer, b)
                changed = True
    return changed


links = {("A", "B"): 1, ("B", "C"): 1, ("A", "C"): 5, ("C", "D"): 1}
tables = {name: {name: (0, name)} for name in "ABCD"}
rounds = 1
while exchange(tables, links):
    rounds += 1
print("A:", dict(sorted(tables["A"].items())))
print("D:", dict(sorted(tables["D"].items())))
```

Output:
```text
A: {'A': (0, 'A'), 'B': (1, 'B'), 'C': (2, 'B'), 'D': (3, 'B')}
D: {'A': (3, 'C'), 'B': (2, 'C'), 'C': (1, 'C'), 'D': (0, 'D')}
```

A reaches C through B at cost 2 and not directly at cost 5.

The weak point is a failure. Say the link from C to D breaks. C asks around, and B says "I reach D at cost 2", although its way leads through C. C believes it and says 3, B then says 4, and so on. This is **count to infinity**. The old protocol **RIP** therefore treats 16 as infinite, so its networks can have at most 15 hops. Other cures are **split horizon** (do not tell a neighbor about routes that you learned from it) and announcing such routes to it as unreachable (**poison reverse**).

### Link state

Here every router tells **all** routers about its own links: "I am B, connected with A at cost 1 and with C at cost 1." Each router collects these messages, draws the same map, and calculates the shortest ways itself with **Dijkstra's algorithm**. **OSPF** and **IS-IS** work this way.

```python
import heapq


def shortest(graph, start):
    best, heap = {}, [(0, start, start)]
    while heap:
        cost, node, first = heapq.heappop(heap)
        if node in best:
            continue
        best[node] = (cost, first)
        for neighbor, weight in graph[node].items():
            hop = neighbor if node == start else first
            heapq.heappush(heap, (cost + weight, neighbor, hop))
    return best


graph = {"A": {"B": 1, "C": 5}, "B": {"A": 1, "C": 1},
         "C": {"A": 5, "B": 1, "D": 1}, "D": {"C": 1}}
print(shortest(graph, "A"))
```

Output:
```text
{'A': (0, 'A'), 'B': (1, 'B'), 'C': (2, 'B'), 'D': (3, 'B')}
```

The result is the same: cost and first hop. But when a link fails, all routers learn it directly and calculate again. So link state converges fast and has no count to infinity. The price is more memory and calculation. OSPF divides large networks into **areas**, so that a change in one area does not cause work everywhere.

| Property | Distance vector (RIP) | Link state (OSPF) |
|---|---|---|
| Knows | Distances from neighbors | The whole map of its area |
| Tells | Its table, to neighbors | Its links, to all |
| Algorithm | Bellman-Ford | Dijkstra |
| Speed after a failure | Slow | Fast |
| Size | Small networks | Large networks |

### Between organizations: BGP

The internet consists of tens of thousands of **autonomous systems** (AS), each run by one organization with its own number. Inside, an AS uses OSPF or IS-IS (an **interior** protocol). Between them, there is only **BGP**, the Border Gateway Protocol.

BGP does not look for the shortest way in the technical sense. It carries out **policy**: contracts and money. A network prefers to send traffic through a customer who pays, then through partners who exchange traffic for free, and last through a provider that it must pay.

BGP is a **path vector** protocol. Each announcement contains the list of all AS numbers on the way. A router that finds its own number in the list ignores the announcement, so there are no loops. Among several offers, a router compares, in simplified order: its own preference, the shorter AS path, and then further details. BGP runs over TCP port 179.

### When BGP goes wrong

BGP was built on trust. If a network announces addresses that do not belong to it, others may believe it. Because of the longest prefix rule, a false /24 wins against a correct /16. This is a **BGP hijack**, and it can also happen by a typing error. **RPKI** is a defense: owners sign which AS may announce their addresses, and routers reject announcements that contradict this.

If a company withdraws its own routes by mistake, its servers run perfectly, but nobody can reach them. If its DNS servers are in the same addresses, even the names stop working.

### Anycast

The same address can be announced from many places. BGP then leads each user to a place that is near in the sense of the network. This is **anycast**. Public DNS resolvers and content networks use it. If one place fails, its announcement disappears, and users reach the next one.

> In interviews, say clearly which protocol works where: OSPF inside an organization, BGP between organizations. BGP is also used inside large data centers today, because it is stable and simple to control.

### Exercise

Routers R1, R2 and R3 are in a row with cost 1 each. A network N is directly behind R3. With distance vector and without protections, the link to N fails. Describe the first three messages and name two cures.

### Solution

Before the failure, the costs to N are 1 for R3, 2 for R2 and 3 for R1. After it: (1) R2 tells R3 that it reaches N at cost 2. R3 does not know that this way leads through itself, and enters cost 3 through R2. (2) R3 tells R2 about cost 3, so R2 raises its own to 4. (3) R2 tells R3 about cost 4, so R3 enters 5, and so on. The cures are split horizon, so that R2 never tells R3 about N, and a maximum such as 16 that ends the counting.

### Key points

- Distance vector tells neighbors about distances. Link state gives all routers the map.
- RIP counts to infinity slowly. OSPF converges fast with Dijkstra.
- BGP connects autonomous systems and follows policy, not the shortest path.
- A more specific false announcement attracts traffic. RPKI helps against it.

### Questions

Question: Compare distance vector and link state routing.
Answer: In distance vector, a router knows only the distances that its neighbors report, and it converges slowly and can count to infinity. In link state, every router gets the state of all links, builds a map and calculates shortest paths itself, so it reacts fast but needs more memory and processing.

Question: Why is OSPF not used between internet providers?
Answer: OSPF would require everybody to share the full map and use the same cost. Providers want to hide their networks and decide by contracts. BGP exchanges only which addresses are reachable through which path and lets each network apply its own policy. It also scales to about a million routes.

Question: What is a BGP hijack?
Answer: A network announces addresses that belong to someone else, on purpose or by mistake. If its prefix is more specific, other routers prefer it and send the traffic there. Signed route origins with RPKI and filters at the providers reduce the risk.

Question: What is anycast, and where is it used?
Answer: Several places announce the same IP address, and routing leads each client to a near one. It is used for DNS servers and content networks. It gives low latency, spreads the load of attacks, and works around the failure of a place.

## NAT, private addresses and port forwarding
Your home has one public IPv4 address, but ten devices use the internet at the same time. All of them have private addresses such as 192.168.1.23, which nobody outside can answer. **NAT** (network address translation) in the router makes this possible.

### How it works

When a packet leaves, the router replaces the private source address with its own public one. To know later where the answer belongs, it also changes the source port and writes a line into its **NAT table**. This kind is often called **PAT** or NAT overload.

```python
class Nat:
    def __init__(self, public):
        self.public, self.out, self.back, self.next_port = public, {}, {}, 40001

    def outgoing(self, source, target):
        key = (source, target)
        if key not in self.out:
            self.out[key] = self.next_port
            self.back[(self.next_port, target)] = source
            self.next_port += 1
        return f"{self.public}:{self.out[key]} -> {target}"

    def incoming(self, sender, port):
        inside = self.back.get((port, sender))
        return f"deliver to {inside}" if inside else "drop: nobody asked for this"


nat = Nat("203.0.113.5")
web = "198.51.100.10:443"
print(nat.outgoing("192.168.1.23:50000", web))
print(nat.outgoing("192.168.1.42:50000", web))
print(nat.incoming(web, 40002))
print(nat.incoming("192.0.2.66:9999", 40001))
```

Output:
```text
203.0.113.5:40001 -> 198.51.100.10:443
203.0.113.5:40002 -> 198.51.100.10:443
deliver to 192.168.1.42:50000
drop: nobody asked for this
```

Two devices used the same source port 50000. The NAT gives them the ports 40001 and 40002, so the answers do not mix. The last packet comes from a stranger, and there is no line for it, so it is dropped. (Some routers are less strict and accept packets from other senders to an open port.)

A line is removed when the connection ends or after some time without traffic: some minutes to hours for TCP, often only 30 seconds to a few minutes for UDP.

### Kinds of NAT

- **Source NAT** (SNAT) changes the source of outgoing connections. Homes, offices and private cloud networks use it. On Linux, the version for a changing public address is called masquerade.
- **Destination NAT** (DNAT) changes the target of incoming connections. **Port forwarding** is an example: a connection to port 8443 of the router goes to 192.168.1.50, port 443.
- **Static NAT** connects one private and one public address permanently.

Load balancers and container tools use DNAT too. When you publish a port of a container, a rule on the host sends the traffic to the address of the container.

```bash
# internet access for a private network behind this Linux router
sudo nft add table ip nat
sudo nft 'add chain ip nat post { type nat hook postrouting priority 100 ; }'
sudo nft add rule ip nat post ip saddr 192.168.1.0/24 oifname "eth0" masquerade
sudo conntrack -L | head          # the table of known connections
```

### What NAT breaks

- **Connections from outside.** Without a rule or a line in the table, they do not work. Two devices behind different NATs cannot reach each other directly. Calls and games need tricks. With **STUN**, a device asks a public server which address and port it has from outside. Both sides then send packets to each other at the same time, which opens lines in both tables (**hole punching**). If this fails, a relay server passes on the data (**TURN**).
- **Protocols that carry addresses in their content**, such as old FTP. The router would have to change the content too.
- **Silent connections.** If a line expires, the next packet is lost without an error. Send something regularly (keepalive) if a connection must stay open without traffic.
- **Logs and limits.** A server sees one address for a whole office. A limit per address can block a hundred innocent people.

### Running out of ports

A public address has about 64,000 ports. NAT must use a different port for each connection to the **same** target address and port. If hundreds of servers behind one NAT gateway open many short connections to one service, the ports run out. New connections then fail or hang now and then. The cures are: reuse connections, use several public addresses, or reach the service over a private way that needs no NAT.

### NAT twice

Many providers have no public address left for each customer. They put their customers behind a second NAT, **carrier-grade NAT**. You notice it when the outside address of your router is from 100.64.0.0/10 or differs from the address that web pages show. Port forwarding at home then does not work.

### Is NAT a protection?

NAT drops connections that nobody inside asked for. That looks like a firewall, but it is a side effect. It does not check what leaves the network, and it does not protect against a program inside that opens a connection to an attacker. Use a real firewall, and treat NAT as address management only.

> A server behind the same router can often not be reached with the public address from inside the network, although it works from outside. The router would have to translate both directions (**hairpin NAT**). A DNS answer with the private address for internal clients solves it more cleanly.

### Exercise

A game server runs at 192.168.1.60, UDP port 27000. Friends on the internet should connect. Which steps are necessary, and which address do you give them?

### Solution

Give the server a fixed private address (a DHCP reservation). Add a port forwarding rule on the router: UDP 27000 of the public address goes to 192.168.1.60:27000. Allow the port in the firewall of the server. Your friends get the public address of the router. If that address changes, use dynamic DNS. If the provider uses carrier-grade NAT, none of this works, and you need a public address, IPv6 or a relay.

### Key points

- NAT replaces private addresses with a public one and uses ports to tell connections apart.
- Source NAT is for outgoing connections, and destination NAT or port forwarding for incoming ones.
- NAT breaks direct connections between clients and drops idle ones silently.
- NAT is not a firewall, although it blocks unexpected packets.

### Questions

Question: How can many devices share one public IP address?
Answer: The router replaces the source address and port of each outgoing connection with its own address and a free port, and stores the pair in a table. When the answer comes back to that port, it looks up the line and sends the packet to the right device.

Question: Why does a long idle connection through a NAT sometimes fail on the next message?
Answer: The router removed the line from its table after a time without traffic. The next packet finds no line and is dropped, often without an error, so the program waits until a timeout. A keepalive message at a shorter interval prevents it.

Question: Servers in a private subnet sometimes cannot open connections to one external service under high load. What could be the reason?
Answer: All of them share the public address of one NAT gateway, and each connection to the same target needs its own port. With tens of thousands of short connections, the ports are used up. Reuse connections with a pool, add public addresses or use a private connection to the service.

Question: Is NAT a security feature?
Answer: Not by design. It hides internal addresses and drops packets without a table line, which helps a little. But it does not filter outgoing traffic or content, so a real firewall is still needed.

## ICMP, traceroute and packet size
IP itself reports no errors to the sender in its data packets. **ICMP** (Internet Control Message Protocol) is its messenger. Routers and hosts use it to say that something went wrong, and tools use it for tests.

### The important messages

| Type | Name | Meaning |
|---|---|---|
| 0 and 8 | Echo reply, echo request | Ping |
| 3 | Destination unreachable | Codes: network, host, port, "fragmentation needed" and others |
| 5 | Redirect | There is a better router |
| 11 | Time exceeded | The TTL reached 0 |

An ICMP message about an error contains the start of the packet that caused it. So the sender knows which connection is meant. ICMP has no ports. It lies directly on IP with the protocol number 1.

### Ping

`ping` sends echo requests and measures the time until the reply.

```text
$ ping -c 3 192.0.2.10
64 bytes from 192.0.2.10: icmp_seq=1 ttl=57 time=12.1 ms
64 bytes from 192.0.2.10: icmp_seq=2 ttl=57 time=11.8 ms
64 bytes from 192.0.2.10: icmp_seq=3 ttl=57 time=35.4 ms
3 packets transmitted, 3 received, 0% packet loss
```

A TTL of 57 probably started at 64, so the answer passed 7 routers. The third time is higher: some queue on the way was longer.

No answer does **not** prove that a host is down. Many firewalls drop ICMP echo. Test the port of the real service instead: `nc -vz 192.0.2.10 443`.

### Traceroute

`traceroute` finds the routers on the way with a clever use of the TTL. It sends a packet with TTL 1. The first router lowers it to 0, drops the packet and reports "time exceeded", and so shows its address. Then it sends TTL 2, and so on, until the target answers.

```python
def send(path, ttl):
    for hop, router in enumerate(path, start=1):
        if hop == len(path):
            return router, "reached"
        if hop == ttl:
            return router, "time exceeded"


def traceroute(path, silent=()):
    for ttl in range(1, 30):
        router, answer = send(path, ttl)
        print(ttl, "*" if router in silent else router)
        if answer == "reached":
            return


traceroute(["192.168.1.1", "100.64.0.1", "198.51.100.9", "203.0.113.10"],
           silent={"100.64.0.1"})
```

Output:
```text
1 192.168.1.1
2 *
3 198.51.100.9
4 203.0.113.10
```

A star means that this router did not answer. If later hops answer, there is no problem at the star: the router passes packets on but does not report. Loss at one hop that does **not** continue at later hops is also harmless, because many routers answer such messages with low priority. Loss that begins at a hop and stays until the end is real.

The tool shows only the way there. The way back can be different. `mtr` combines ping and traceroute and measures every hop for some time. `traceroute -T -p 443` uses TCP packets, which pass firewalls more often.

### MTU and fragmentation

Each link has a largest packet size, the **MTU** (maximum transmission unit). For Ethernet, it is 1500 bytes. What if a packet of 1500 bytes meets a link with an MTU of 1400, for example a VPN tunnel?

An IPv4 router may split it into **fragments**. The target puts them together. If a single fragment is lost, the whole packet is lost. So today, hosts avoid fragments. They set the flag **do not fragment** (DF). A router that cannot pass such a packet drops it and sends the ICMP message "fragmentation needed" with the MTU of the next link. The sender then uses smaller packets. This is **path MTU discovery**.

```python
def fragment(total, mtu, header=20):
    data, offset, parts = total - header, 0, []
    room = (mtu - header) // 8 * 8
    while data > 0:
        size = min(room, data)
        data -= size
        parts.append((size + header, offset // 8, int(data > 0)))
        offset += size
    return parts


for length, offset, more in fragment(3500, 1400):
    print(f"length {length}, offset {offset}, more fragments {more}")
```

Output:
```text
length 1396, offset 0, more fragments 1
length 1396, offset 172, more fragments 1
length 748, offset 344, more fragments 0
```

The offset is counted in units of 8 bytes, so the data of every fragment except the last must be a multiple of 8.

### The black hole

Now the famous problem: a firewall on the way blocks **all** ICMP. The router's message never reaches the sender. The sender repeats the large packet again and again, and it disappears each time. Small packets work. So the connection opens, a short request works, but a large answer hangs. This is a **path MTU black hole**.

The signs are typical: ping works, SSH connects but freezes with long output, a web page starts and never finishes, and often a VPN is involved. Test with packets that must not be split:

```bash
ping -M do -s 1472 192.0.2.10      # 1472 + 28 bytes of headers = 1500
ping -M do -s 1372 192.0.2.10      # if this works, the MTU is between them
```

The solutions: allow ICMP type 3, set a smaller MTU on the tunnel, or let the router lower the segment size that TCP agrees on (**MSS clamping**).

Data centers often use **jumbo frames** with an MTU of 9000. This helps with large transfers, but every device in the same layer 2 network must support it.

> "Block ICMP for security" is old advice that does harm. You can limit echo requests. But let the error messages pass, above all "fragmentation needed" in IPv4 and "packet too big" in IPv6.

### Exercise

A user with a VPN can open a remote shell and type short commands, but `cat` of a long file freezes the session. Without the VPN, it works. Explain the cause and name a test.

### Solution

The tunnel adds its own headers, so its MTU is smaller, for example 1420. Short commands fit. Long output fills packets up to 1500 bytes with the DF flag, and they do not fit. The ICMP message about it is blocked somewhere, so the sender never learns of it. Test with `ping -M do` and different sizes. Then lower the MTU of the tunnel or allow the ICMP message.

### Key points

- ICMP reports errors and is used by ping and traceroute.
- traceroute sends packets with a growing TTL, and each router on the way reports itself.
- Packets larger than the MTU must be split or made smaller by the sender.
- Blocking all ICMP can make large transfers hang while small ones work.

### Questions

Question: How does traceroute work?
Answer: It sends packets with a TTL of 1, 2, 3 and so on. The router at which the TTL reaches zero drops the packet and returns an ICMP "time exceeded" message, which shows its address. When the target itself answers, the list is complete.

Question: A ping to a server gets no answer. Is the server down?
Answer: Not necessarily. Many servers and firewalls drop echo requests. Test the port of the service itself, for example with nc or curl, and check from another place.

Question: Connections to a service open, but large responses hang, while small ones work. What do you suspect?
Answer: A path MTU problem. Large packets do not fit through a link, often a tunnel, and the ICMP message that would tell the sender is blocked. Test with pings of different sizes and the do-not-fragment flag, then allow ICMP or lower the MTU or MSS.

Question: In a traceroute, hop 4 shows 60 percent loss, and hops 5 to 9 show none. What does it mean?
Answer: Nothing is wrong with the path. The router at hop 4 only limits how many ICMP answers it sends. If it really dropped traffic, all later hops would show the loss too.
