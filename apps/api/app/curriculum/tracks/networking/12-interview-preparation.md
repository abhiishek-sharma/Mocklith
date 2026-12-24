---
title: Interview preparation
level: advanced
---

## What happens when you open a web page
"You type `https://shop.example.com/lamps` and press Enter. What happens?" is the most common networking question of all. It has no end, because you can go deeper at every step. A good answer first gives the whole way in one minute and then offers details.

### The short version

"The browser finds the IP address with DNS. It opens a TCP connection to port 443 and does a TLS handshake that proves the identity of the server. Then it sends an HTTP request. A load balancer passes it to an application server, which uses a cache or a database and returns HTML. The browser reads it, loads the files that it names, and draws the page."

### The long version

**1. The browser prepares.** It checks whether the text is an address or a search. It reads the parts of the URL: scheme, host, path. If the site is on the HSTS list, it uses only HTTPS. It looks in its own cache. If a stored copy is still fresh, no network is needed at all. If there is an open connection to the host, steps 2 to 5 are skipped.

**2. Name resolution.** The browser asks its cache, then the system, which looks at the hosts file and its cache, then the recursive resolver. If that has no answer, it asks a root server, a server of `com` and the server of `example.com`. The result may be a CNAME to a CDN, whose DNS returns the address of a near location. The browser asks for A and AAAA records.

**3. The first hop.** The machine compares the target with its own subnet. It is not local, so the packet goes to the default gateway. If its MAC address is not known, ARP finds it. The home router replaces the private source address with its public one (NAT).

**4. TCP.** SYN, SYN + ACK, ACK: one round trip. On the way, each router chooses the next hop by the longest matching prefix, and BGP has brought the routes between the networks.

**5. TLS 1.3.** The client sends its key share and the host name. The server answers with its key share, the certificate and a signature. The browser checks the chain, the name and the dates. ALPN chooses HTTP/2. Another round trip. With HTTP/3, steps 4 and 5 are one round trip together.

**6. The request.** `GET /lamps` with the headers `Host`, `Accept`, `Accept-Encoding`, `Cookie` and others.

**7. The server side.** The CDN answers if it has a copy. Otherwise the request goes to the load balancer, which ends TLS and picks a healthy server. The application checks the session, asks a cache such as Redis, and if necessary the database. It builds the page and sends it with a status, `Content-Type`, `Cache-Control` and perhaps `Set-Cookie`, compressed.

**8. The answer travels.** TCP slow start sends about 14 KB in the first round trip and then more. Lost segments are sent again.

**9. The browser draws.** It reads the HTML and builds a tree of elements (the DOM). When it finds style files, scripts, fonts and images, it requests them, many at once over the same connection. CSS blocks the drawing, and a normal script blocks the reading of the HTML. Styles and elements together give the layout, and then the page is painted. Scripts may load more data.

**10. Afterwards.** The connection stays open for the next request. Files are stored according to their cache headers.

### How long does it take?

```python
def timeline(rtt, server, http3=False, warm=False):
    steps = [] if warm else [("dns", rtt)]
    if not warm:
        steps += [("quic", rtt)] if http3 else [("tcp", rtt), ("tls", rtt)]
    steps += [("request", rtt), ("server", server)]
    clock = 0
    for name, duration in steps:
        clock += duration
    return " + ".join(name for name, _ in steps), clock


for options in ({}, {"http3": True}, {"warm": True}):
    path, total = timeline(rtt=50, server=80, **options)
    print(f"{total:4} ms  {path}")
```

Output:
```text
 280 ms  dns + tcp + tls + request + server
 230 ms  dns + quic + request + server
 130 ms  request + server
```

The numbers assume that a DNS lookup costs one round trip. They show why warm connections and caches matter more than most code changes.

### How to use the question

The interviewer usually has a field in mind. Watch the reaction and offer choices: "I can go deeper into TLS, into the load balancing or into rendering. What interests you?" For a front-end job, step 9 matters most, for a platform job steps 2 to 7, for a back-end job step 7.

Typical follow-up questions are: What changes on the second visit? What if the DNS server is down? Where could an attacker stand? Which steps does a CDN make shorter? How would you find out which step is slow?

> Do not try to say everything. Five correct minutes with a clear order are better than fifteen minutes of details without one.

### Exercise

Which steps are different when the user (a) opens a second page of the same site, (b) opens the same page the next day, and the HTML has `no-cache`, while images have `max-age=31536000`?

### Solution

(a) DNS, TCP and TLS are skipped, because the connection is still open. Only request and answer remain, and most files come from the cache. (b) A new connection is needed, perhaps with TLS resumption, and DNS if the TTL is over. The browser asks for the HTML with `If-None-Match` and gets a short 304 if nothing has changed. The images come from the cache without any request.

### Key points

- Give the short version first: DNS, TCP, TLS, HTTP, server, drawing.
- Name what can be skipped: caches and open connections.
- A cold start costs about four round trips with HTTP/2 and three with HTTP/3, plus server time.
- Offer the interviewer a choice of where to go deeper.

### Questions

Question: Which steps between Enter and the first byte can be skipped on a repeated visit?
Answer: DNS, if the answer is still cached. TCP and TLS, if the connection is still open. TLS can be shortened by resumption. If the page itself is fresh in the browser cache, the whole request is skipped.

Question: What happens if the DNS resolver does not answer?
Answer: The system waits some seconds and tries again or asks the next configured resolver. If none answers and the name is not cached, the browser reports that it cannot find the server. Existing connections and direct access by address still work.

Question: Where in this process does a CDN help?
Answer: DNS or anycast leads the user to a near location, so TCP and TLS have short round trips. Stored files are delivered from there. For other requests, the CDN uses open, fast connections to the origin. It also absorbs attacks.

Question: The first byte takes 2 seconds. How do you find out why?
Answer: I split the time with curl or the network view of the browser. If DNS, connect and TLS are short and the wait for the first byte is long, the server side is slow. Then I look at the load balancer log, the application trace and the database queries.

## Comparisons and traps that interviewers like
Many questions ask for a difference. A strong answer names the main point first, then the consequence, then when to use which. This lesson collects the most frequent pairs and the statements that sound right but are not.

### Pairs

| Pair | The main difference |
|---|---|
| TCP, UDP | Reliable stream with a connection, or single datagrams |
| Flow control, congestion control | Protects the receiver, or the network |
| Switch, router | Frames by MAC in one network, or packets by IP between networks |
| MAC address, IP address | Local delivery, or place in the whole network |
| Public, private address | Reachable worldwide, or only inside |
| Collision, broadcast domain | Ended by each switch port, or by each router |
| Recursive, iterative query | "Give me the answer", or "give me a hint" |
| A record, CNAME | An address, or another name |
| HTTP/2, HTTP/3 | Streams over one TCP, or over QUIC |
| 401, 403 | Unknown user, or known and not allowed |
| 502, 504 | Broken answer from behind, or none in time |
| Session cookie, JWT | State on the server, or signed in the token |
| Forward, reverse proxy | For clients, or for servers |
| Layer 4, layer 7 balancer | Per connection, or per request |
| Stateful, stateless filter | Knows connections, or judges each packet |
| Encryption, signature | Hides the content, or proves the origin |
| Latency, bandwidth | Time for one trip, or amount per second |

### Wrong statements

**"A port is a hardware thing on the machine."** The word has two meanings. In TCP and UDP, it is only a number in the header that leads to a program.

**"TCP guarantees that the message arrives."** It guarantees that the data arrives in order, or that you get an error at some time. If the cable is cut, nothing arrives. And it says nothing about the program on the other side.

**"One port can hold only 65,535 connections."** The limit counts per combination of addresses and ports. A server port can have millions of connections from different clients. The limit is relevant for one client address that connects to one target port.

**"UDP is unreliable, so it is bad."** It is the right base for calls, games, DNS and QUIC, which adds its own reliability.

**"HTTPS hides which site I visit."** The addresses are visible, and usually the name in the handshake too. The path and content are hidden.

**"The lock means that the site is honest."** It means that the connection is private and the name is right. Frauds have certificates too.

**"Ping does not work, so the host is down."** ICMP may be blocked. And a working ping does not prove that the service works.

**"NAT is a firewall."** It drops unexpected packets as a side effect and checks nothing else.

**"DNS changes need 48 hours to spread."** They need as long as the old TTL. Only a change of the name servers can take longer, because the parent zone has long TTLs.

**"A /24 has 256 hosts."** It has 256 addresses and 254 hosts, and in clouds even fewer.

**"POST is safer than GET, because the data is not in the address."** The body is not in logs and not in the history, but without TLS, both can be read on the way.

### A test for yourself

This program asks whether two hosts talk directly or through a router. Answer first, then compare.

```python
import ipaddress


def path(a, b):
    first, second = ipaddress.ip_interface(a), ipaddress.ip_interface(b)
    there = second.ip in first.network
    back = first.ip in second.network
    if there and back:
        return "direct"
    if there != back:
        return "broken: the two sides disagree"
    return "through a router"


print(path("10.0.0.10/24", "10.0.1.10/24"))
print(path("10.0.0.10/23", "10.0.1.10/23"))
print(path("10.0.0.10/16", "10.0.1.10/24"))
```

Output:
```text
through a router
direct
broken: the two sides disagree
```

The third case is a real error in practice: one host has a wrong mask. It thinks that the other is a neighbor and asks with ARP, while the other one answers through the router. Sometimes it works through luck, sometimes it does not.

### Short answers under pressure

If you are asked for something you know only a little, build it from principles. "Why does QUIC run in the application?" You may not know the history, but you know that TCP is in the kernel and in many devices, so it is hard to change. That is already the main part of the answer.

> Use the exact words: frame, packet, segment, datagram. Say "the certificate is signed by an intermediate CA" and not "it is verified somehow". Exact words show practice.

### Exercise

Explain in three sentences each: (a) why a server can have a million connections on port 443, (b) why a CNAME at the top of a domain is not allowed.

### Solution

(a) A connection is identified by the protocol, both addresses and both ports. The server's address and port are the same for all, but each client brings its own address and source port. So the number is limited by memory and file descriptors and not by the port numbers.

(b) A CNAME says that all records of this name are found at another name, so no other record may stand next to it. The top of a domain must have NS and SOA records. So both rules contradict each other, and providers offer ALIAS records instead.

### Key points

- Name the main difference first, then the consequence and the use.
- TCP promises order or an error, not that the application has handled the data.
- Connection limits count per address and port pair, not per server port.
- A lock or a working ping proves less than many people think.

### Questions

Question: What is the difference between a segment, a packet and a frame?
Answer: They are the units of three layers. A segment is TCP data with its header. A packet is the segment inside an IP header. A frame is the packet inside an Ethernet or Wi-Fi header and exists only on one link.

Question: Can two processes on one machine listen on the same port?
Answer: Normally not for the same address and protocol, because the kernel would not know whom to give a connection. Different addresses or protocols are possible. With the option SO_REUSEPORT, several sockets can share a port on purpose, and the kernel spreads the connections.

Question: Two hosts with the masks /16 and /24 have trouble talking to each other. Why?
Answer: The host with /16 believes that the other is in its own network and asks with ARP. The other one sees a foreign network and answers through the router. The paths differ, and if there is a router or firewall between them, it may fail. Both must use the right mask.

Question: Is GET less secure than POST?
Answer: With HTTPS, both are encrypted on the way. But the address of a GET is stored in logs, in the history and in referrer headers, so secrets do not belong there. And GET must not change data, because it is called automatically and can be started by foreign pages.

## Numbers: subnets, windows and delays with solutions
Calculation tasks appear in tests for graduates and in interviews for network and platform jobs. Practice them with pen and paper. Each task here has the full way to the result.

### Task 1: find the subnet

Address 172.18.93.200/21. The prefix ends in the third byte: 21 - 16 = 5 bits, block size 8. 93 / 8 = 11 rest 5, so the block starts at 88. Network 172.18.88.0, broadcast 172.18.95.255, hosts from 172.18.88.1 to 172.18.95.254, 2^11 - 2 = 2046.

### Task 2: divide a block

Divide 10.60.0.0/22 into subnets for 300, 120, 60 and 60 hosts.

- 300 needs /23: 10.60.0.0/23 (to 10.60.1.255)
- 120 needs /25: 10.60.2.0/25 (to .127)
- 60 needs /26: 10.60.2.128/26 (to .191)
- 60 needs /26: 10.60.2.192/26 (to .255)

10.60.3.0/24 is free.

### Task 3: summarize

192.168.32.0/24 to 192.168.47.0/24. These are 16 networks, 2^4, so the prefix is 24 - 4 = 20. 32 is a multiple of 16, so 192.168.32.0/20 is exact.

### Task 4: transmission and propagation

A file of 10 MB goes over 100 Mbit/s and 4000 km of fiber. When does the last bit arrive?

Transmission: 80,000,000 bits / 100,000,000 = 0.8 s. Propagation: 4000 / 200,000 = 0.02 s. Together 0.82 s, without headers and slow start.

### Task 5: store and forward

A packet of 1500 bytes passes 3 links with 10 Mbit/s each and two routers between them. Each router receives the whole packet before it sends it on.

One transmission takes 12,000 bits / 10,000,000 = 1.2 ms. Three links need 3.6 ms, plus propagation. For 10 packets in a row: the last one leaves after 10 * 1.2 = 12 ms and then needs two more links, 2.4 ms. In total 14.4 ms. The formula is (packets + links - 1) * time for one packet.

### Task 6: efficiency of stop and wait

A sender waits for the confirmation of each packet. 1500 bytes, 1 Gbit/s, RTT 20 ms.

Sending takes 12 microseconds. Then the sender waits 20 ms. The use of the line is 0.012 / 20.012 = 0.06 percent. To fill it, 20.012 / 0.012, so about 1668 packets, must be on the way. That is the reason for windows.

### Task 7: slow start

Window 10 segments of 1460 bytes, no loss. How many round trips for 200 KB?

The sums are 14.6, 43.8, 102.2 and 219 KB. So after 4 round trips.

### Check with a program

```python
import ipaddress


def subnet(text):
    network = ipaddress.ip_interface(text).network
    return f"{network[0]} to {network[-1]}, {network.num_addresses - 2} hosts"


def store_and_forward(packets, links, size, bits_per_s):
    return (packets + links - 1) * size * 8 / bits_per_s * 1000


def line_use(size, bits_per_s, rtt_ms):
    sending = size * 8 / bits_per_s * 1000
    return sending / (sending + rtt_ms), (sending + rtt_ms) / sending


print(subnet("172.18.93.200/21"))
print(round(store_and_forward(10, 3, 1500, 10e6), 2), "ms")
use, packets = line_use(1500, 1e9, 20)
print(f"{use:.2%} used, {packets:.0f} packets needed")
total, window, trips = 0, 10, 0
while total < 200_000:
    total, window, trips = total + window * 1460, window * 2, trips + 1
print(trips, "round trips")
```

Output:
```text
172.18.88.0 to 172.18.95.255, 2046 hosts
14.4 ms
0.06% used, 1668 packets needed
4 round trips
```

### Formulas

| Question | Formula |
|---|---|
| Hosts in a subnet | 2^(32 - prefix) - 2 |
| Block size | 256 - mask byte |
| Transmission delay | bits / bandwidth |
| Propagation delay | distance / 200,000 km per s |
| Speed with a window | window / RTT |
| Window to fill a line | bandwidth * RTT |
| Availability in a chain | product of all parts |
| Availability of n copies | 1 - (1 - a)^n |

The last two often appear together: a request needs a load balancer (99.99 percent), an application (99.9) and a database (99.9). Together: 0.9999 * 0.999 * 0.999 = 99.79 percent, about 18 hours of outage per year. Two independent application servers give 1 - 0.001^2 = 99.9999 percent for this part.

> Round early and check the size of the result. 1 Gbit/s is about 125 MB per second, a round trip around half the world is about 200 ms, and a day has 86,400 seconds. These three numbers find most mistakes.

### Exercise

A backup of 500 GB must be copied each night in at most 6 hours. Which bandwidth is needed? The RTT is 80 ms. Which window does a single connection need for this?

### Solution

500 GB = 4 * 10^12 bits. 6 hours = 21,600 s. That gives 185 Mbit/s of pure data, so plan at least 250 Mbit/s for overhead and reserve. Window = 185,000,000 / 8 * 0.08 = 1.85 MB. The buffers of both sides must allow this, or you use several connections.

### Key points

- For subnets, find the byte in which the prefix ends, and use the block size.
- Transmission and propagation are different and are added.
- Without a window, a long line is nearly unused.
- Multiply availabilities in a chain, and multiply the failure rates of copies.

### Questions

Question: How many /28 networks fit into a /24, and how many hosts does each have?
Answer: 28 - 24 = 4 bits, so 16 networks. Each has 2^4 = 16 addresses and 14 usable hosts.

Question: A line has 500 Mbit/s and an RTT of 60 ms. How much data must be on the way to fill it?
Answer: 500,000,000 / 8 * 0.06 = 3,750,000 bytes, so about 3.75 MB. The window of a single connection must be at least that large.

Question: Three services with 99.9 percent availability each are needed for one request. What is the total?
Answer: 0.999^3 = 0.997, so about 99.7 percent. That is roughly 26 hours of outage per year, three times as much as for a single service.

Question: What is the first usable address in 192.168.77.48/28?
Answer: The block size is 16, and 48 is a multiple of 16, so the network address is 192.168.77.48. The first usable address is .49, the last is .62, and .63 is the broadcast address.

## Scenario questions with full answers
In these questions, the interviewer describes a situation and watches your way of thinking. Say aloud what you check and what each result would mean. The scenarios here use everything from this course.

### Scenario 1: one country is slow

**The situation.** Since this morning, users in one country need 8 seconds for a page. Everywhere else, it takes 1 second. Nothing was released.

1. I confirm it with data: monitoring by country, provider and time. Is it one provider or all?
2. The server side is the same for all, so I look at the path. I measure DNS, TCP, TLS and the first byte from that country, with a test service or with the help of a user.
3. If the TCP connection alone takes 400 ms instead of 80, the route has become longer. A traceroute shows it, for example a detour over another continent after a broken sea cable.
4. If the connection time is normal and the transfer is slow, I look for packet loss with `mtr` and `ss -ti` on the server.
5. If DNS sends these users to a wrong, distant location, I correct the location rules.
6. Quick help: send the traffic of this country through another CDN location or provider. Then I inform the provider with my measurements.

### Scenario 2: errors after moving to the cloud

**The situation.** A service moved to the cloud. Calls to an old system in the office over a VPN fail in about 1 of 50 cases with a reset, always after quiet periods.

1. "After quiet periods" suggests that something between closes idle connections: a firewall, the NAT gateway or the VPN device.
2. I compare the idle times: the client's pool keeps connections for 10 minutes, and the cloud NAT removes them after about 6.
3. I prove it with a test: open a connection, wait 7 minutes, send. If it fails and works after 5 minutes, the case is clear.
4. Repair: an idle time of 4 minutes in the pool or TCP keepalive every minute. In addition, one repeat for idempotent calls.

### Scenario 3: design

**The situation.** Design the network for a web shop with 2 million visitors per day, in one region, with a database.

- One virtual network, for example 10.50.0.0/16, that does not overlap with the office. At least two zones.
- Three tiers: public subnets with the load balancer, private subnets with the application, isolated subnets with the database.
- Security groups in a chain: internet to load balancer on 443, load balancer to application, application to database.
- A CDN in front for images and protection against floods. DNS with health checks.
- Outgoing traffic through NAT, one per zone, and private endpoints for storage.
- TLS at the CDN and load balancer, with automatic certificates, and TLS inside for the database too.
- Access for administrators only over a VPN or an access proxy. Flow logs and alarms.

A quick estimate for the size: 2 million visitors with 20 requests each are 40 million per day, 460 per second on average, and perhaps 2,500 at the peak.

```python
def load(visitors, requests_each, peak_factor, kilobytes):
    average = visitors * requests_each / 86_400
    peak = average * peak_factor
    return round(average), round(peak), round(peak * kilobytes * 8 / 1000)


average, peak, mbit = load(2_000_000, 20, 5.4, 60)
print(f"average {average}/s, peak {peak}/s, {mbit} Mbit/s at the peak")
for cached in (0, 0.8, 0.95):
    rest = round(peak * (1 - cached))
    print(f"CDN answers {cached:.0%}: {rest}/s reach the servers")
```

Output:
```text
average 463/s, peak 2500/s, 1200 Mbit/s at the peak
CDN answers 0%: 2500/s reach the servers
CDN answers 80%: 500/s reach the servers
CDN answers 95%: 125/s reach the servers
```

The numbers show the value of the CDN: with 80 percent from the cache, two or three medium servers are enough.

### Scenario 4: a wrong rule

**The situation.** You changed a firewall rule on a remote server, and now your SSH session is dead.

1. I stay calm and do not close the window: perhaps the connection comes back if a rollback job runs.
2. I try another way in: the console of the cloud provider, a serial console, or another server in the same network.
3. There I load the saved rules, test SSH from outside, and only then look for the error.
4. Afterwards, I describe how to avoid it: save rules first, use a timed rollback, change with a second open session, and manage rules as code with a review.

### Scenario 5: what do you say to the customer?

**The situation.** A customer claims that your API lost an order. Your log shows no request.

I ask for the time, the address and the exact error. Then I look at the load balancer log and not only at the application log. If there is a 502 or a reset at that time, the request reached us but not the application. If there is nothing, it failed before us. The customer's program probably got a timeout and did not repeat. I suggest an idempotency key, so that they can repeat safely, and a request number in each answer, so that both sides can find a request in the logs next time.

> In a scenario, do not jump to the repair. "I would restart it" is the weakest answer. Name the observation that would prove or disprove your guess.

### Exercise

**The situation.** A mobile app works on Wi-Fi, but for users of one mobile provider the login never ends. Other requests work. Think of two causes and a test for each.

### Solution

(1) A packet size problem: the login sends or receives larger data than the other requests, and the mobile network has a smaller MTU with blocked ICMP. Test: lower the MSS on the server for a short time, or compare a capture on the server: do large segments repeat again and again?

(2) IPv6: the provider uses IPv6, and the login host has an AAAA record that leads to a server without a working IPv6 service. Test: `curl -6` to the login host from a network with IPv6, and compare the DNS records of both hosts.

### Key points

- Use what is different: one country, one provider, after quiet times, only large data.
- State a guess, a test and what each result means.
- In designs, name zones, tiers, rules, protection, access and an estimate of the load.
- Separate the quick help for users from the final repair.

### Questions

Question: How do you begin when you get a vague report such as "the network is slow"?
Answer: I turn it into something measurable: which action, for whom, from where, since when and how slow. Then I compare with a case that works and measure the phases of one request. The first difference shows the direction.

Question: How would you move a service from one data center to another without an outage?
Answer: Build and test the new side in parallel, copy the data and keep it in sync. Lower the TTL days before. Move a small share of the traffic first, watch errors and times, and increase it step by step. Keep the old side running as a way back until its traffic has ended.

Question: A single client address sends 40 percent of all requests. Do you block it?
Answer: First I find out who it is. It may be a large customer, an office behind NAT or our own proxy whose forwarded header we ignore. If it is harmful or faulty, I limit it with 429 and contact the owner if possible. Blocking blindly can hit many innocent users.

Question: Which measures would you plan so that one failed data center does not stop your site?
Answer: Servers and load balancers in at least two zones, a database with a synchronized copy and automatic failover, no state on single servers, and health checks that remove a zone. Each zone must have enough capacity for the whole load. I would test it regularly by switching a zone off on purpose.
