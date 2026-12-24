---
title: How networks work
level: basic
---

## Packets, links and delay
A computer alone can store and calculate. As soon as it needs data from another machine, it needs a **network**: a set of devices that are connected and follow common rules. The devices at the edge, such as laptops, phones and servers, are called **hosts**. Between them are devices that pass data on: **switches** inside a local network and **routers** between networks.

The rules are called **protocols**. A protocol says how messages look, in which order they are sent, and what to do if something goes wrong. Both sides must follow the same protocol, or they do not understand each other.

### Local and wide networks

A **LAN** (local area network) covers a home, an office or a data center. The owner controls all of it, and it is fast. A **WAN** (wide area network) connects places that are far apart, usually over lines of a provider. The **internet** is a network of networks: tens of thousands of independent networks that agreed to pass on each other's data with the same protocol, IP.

### Packets instead of a reserved line

The old telephone network reserved a line for each call. This is **circuit switching**. The line is yours, even during silence, and nobody else can use it.

Computers send data in bursts: a page now, nothing for a minute, then a video. So networks use **packet switching**. The sender cuts the data into **packets** of at most about 1500 bytes. Each packet carries the address of the target, and all packets share the lines.

```python
def to_packets(data, size, source, target):
    parts = [data[i:i + size] for i in range(0, len(data), size)]
    return [{"from": source, "to": target, "number": n, "of": len(parts),
             "data": part} for n, part in enumerate(parts, start=1)]


packets = to_packets("the report is ready", 8, "10.0.0.5", "10.0.9.7")
for packet in packets:
    print(packet)

arrived = [packets[2], packets[0], packets[1]]
print("".join(p["data"] for p in sorted(arrived, key=lambda p: p["number"])))
```

Output:
```text
{'from': '10.0.0.5', 'to': '10.0.9.7', 'number': 1, 'of': 3, 'data': 'the repo'}
{'from': '10.0.0.5', 'to': '10.0.9.7', 'number': 2, 'of': 3, 'data': 'rt is re'}
{'from': '10.0.0.5', 'to': '10.0.9.7', 'number': 3, 'of': 3, 'data': 'ady'}
the report is ready
```

The packets may arrive in another order, so each needs a number. Real protocols do the same, with more details.

Packet switching uses the lines well, and if a line fails, packets can take another path. The price is that there is no guarantee. If too many packets arrive at a router at once, they wait in a queue. If the queue is full, packets are dropped. The internet promises only **best effort**. If you need more, the hosts must add it, as TCP does.

### Four kinds of delay

The time for a packet from one machine to the next has four parts.

| Delay | Caused by | Formula or size |
|---|---|---|
| Processing | The router reads the address and decides | Microseconds or less |
| Queueing | Other packets are in front | From zero to many ms |
| Transmission | Pushing all bits onto the line | packet size / bandwidth |
| Propagation | The signal travels | distance / speed, about 200,000 km/s in fiber |

Do not mix up the last two. Transmission depends on the size of the packet and the speed of the line. Propagation depends only on the distance.

```python
def delays_ms(size_bytes, mbit_per_s, km):
    transmission = size_bytes * 8 / (mbit_per_s * 1e6) * 1000
    propagation = km / 200_000 * 1000
    return round(transmission, 4), round(propagation, 4)


print("office, 1 Gbit/s, 100 m:   ", delays_ms(1500, 1000, 0.1))
print("home, 20 Mbit/s, 30 km:    ", delays_ms(1500, 20, 30))
print("ocean, 100 Gbit/s, 6000 km:", delays_ms(1500, 100_000, 6000))
```

Output:
```text
office, 1 Gbit/s, 100 m:    (0.012, 0.0005)
home, 20 Mbit/s, 30 km:     (0.6, 0.15)
ocean, 100 Gbit/s, 6000 km: (0.0001, 30.0)
```

On the ocean line, the packet is on its way for 30 ms, whatever you pay for bandwidth. The answer needs another 30 ms. The time there and back is the **round trip time** (RTT).

### Bandwidth, throughput, latency

- **Bandwidth** is how many bits per second a line can carry at most.
- **Throughput** is how many really arrive. The slowest link on the path, the **bottleneck**, limits it, together with losses and protocol overhead.
- **Latency** is how long a packet takes.
- **Jitter** is how much the latency changes from packet to packet. Calls and games suffer from it.

A truck full of disks has a very high throughput and a terrible latency. For a small web page, latency matters most. For a large backup, throughput matters most.

> Network speeds are in **bits** per second and file sizes in **bytes**. One byte has 8 bits. A line with 100 Mbit/s carries at most 12.5 MB per second.

### Shapes of networks

In a **star**, all devices are connected to one central device, as in an office with a switch. If the center fails, all lose the connection. In a **ring** or a **mesh**, there is more than one path. The core of the internet is a mesh. In a data center, two layers of switches are often connected so that each switch of one layer has a link to each of the other (**leaf and spine**).

### Exercise

A file of 25 MB goes over a path with three links: 1 Gbit/s, 50 Mbit/s and 200 Mbit/s. How long does the transfer take at best? What changes if the first link gets ten times faster?

### Solution

The bottleneck is 50 Mbit/s, which is 6.25 MB per second. 25 / 6.25 = 4 seconds, plus the latency. A faster first link changes nothing, because the slowest link limits the throughput.

### Key points

- Data travels in packets that share the lines, and the internet promises only best effort.
- Transmission delay depends on size and bandwidth, and propagation delay only on distance.
- The slowest link limits the throughput.
- Bandwidth is measured in bits per second and files in bytes.

### Questions

Question: What is the difference between bandwidth and latency?
Answer: Bandwidth is the amount of data that a line can carry per second. Latency is the time that one packet needs to arrive. A long line can have a high bandwidth and still a high latency, because the distance does not change.

Question: Why does the internet use packet switching and not circuit switching?
Answer: Computers send data in bursts, so a reserved line would stand idle most of the time. Packets of many users share the lines, and they can take another path after a failure. The price is queues and losses, which the hosts must handle.

Question: You double the bandwidth of a line, but small requests to a server on another continent are not faster. Why?
Answer: For small requests, nearly all of the time is propagation delay, which depends on the distance and not on the bandwidth. Only fewer round trips or a server that is nearer would help.

Question: What are the four parts of the delay at a router and its link?
Answer: Processing, while the router reads the header. Queueing, while other packets are sent first. Transmission, while the bits are put on the line. Propagation, while the signal travels. Queueing is the part that changes most with the load.

## Layers, ports and encapsulation
A network must solve many different problems: turning bits into signals, finding a path, repeating lost data, giving a meaning to the content. One large program for all of it could never be changed. So the work is split into **layers**. Each layer uses the service of the layer below and offers a better one to the layer above. HTTP does not care whether you use a cable or Wi-Fi.

### Two models

The **OSI model** has seven layers. It is used as a common language in books and interviews. The **TCP/IP model** has four and describes what is really used.

| OSI layer | Job | Examples | TCP/IP layer |
|---|---|---|---|
| 7 Application | Meaning of messages | HTTP, DNS, SMTP, SSH | Application |
| 6 Presentation | Format, encryption, compression | JSON, TLS (often placed here) | Application |
| 5 Session | Opening and keeping conversations | Sessions inside protocols | Application |
| 4 Transport | From program to program | TCP, UDP | Transport |
| 3 Network | From host to host across networks | IP, ICMP | Internet |
| 2 Data link | From device to device on one link | Ethernet, Wi-Fi | Link |
| 1 Physical | Bits as signals | Cable, fiber, radio | Link |

People use the numbers in daily work. "A layer 4 load balancer" works with TCP and ports. "A layer 7 load balancer" understands HTTP. "This is a layer 2 problem" means that something is wrong in the local network.

Some protocols do not fit exactly. TLS lies between TCP and the application. Do not fight about such cases in an interview. Say where it sits and why.

### Addresses on each layer

| Layer | Address | Example | Who uses it |
|---|---|---|---|
| Application | Name | shop.example.com | People and programs |
| Transport | Port, 16 bits | 443 | The host, to find the program |
| Network | IP address | 203.0.113.10 | Routers, to find the network and host |
| Data link | MAC address | 02:1a:4b:00:00:0c | Switches, inside the local network |

An IP address finds the machine. A **port** finds the program on it. A server listens on a known port, and the client gets a free one from its own system, the **ephemeral port**.

| Port | Service | Port | Service |
|---|---|---|---|
| 22 | SSH | 443 | HTTPS |
| 25 | SMTP between mail servers | 587 | Sending mail with login |
| 53 | DNS | 3306 | MySQL |
| 67, 68 | DHCP | 5432 | PostgreSQL |
| 80 | HTTP | 6379 | Redis |

Ports below 1024 are called well-known. On most Unix-like systems, a normal user cannot listen on them.

### The five values of a connection

A TCP connection is identified by five values: protocol, source address, source port, target address and target port. So thousands of clients can be connected to port 443 of one server at the same time, because each has a different source. Even two tabs of one browser can be told apart by their source ports.

### Encapsulation

On its way down, each layer puts its own **header** in front of the data. The layers above are just content for it. This is **encapsulation**. The receiver removes the headers in the opposite order.

```python
def wrap(header, content):
    return f"[{header}|{content}]"


message = "GET / HTTP/1.1"
segment = wrap("TCP 50312->443", message)
packet = wrap("IP 10.0.0.5->203.0.113.10", segment)
frame = wrap("Ethernet host->router", packet)
print(frame)


def unwrap(unit):
    header, _, content = unit[1:-1].partition("|")
    return header, content


unit = frame
while unit.startswith("["):
    header, unit = unwrap(unit)
    print("read and remove:", header)
print("for the program:", unit)
```

Output:
```text
[Ethernet host->router|[IP 10.0.0.5->203.0.113.10|[TCP 50312->443|GET / HTTP/1.1]]]
read and remove: Ethernet host->router
read and remove: IP 10.0.0.5->203.0.113.10
read and remove: TCP 50312->443
for the program: GET / HTTP/1.1
```

The units have names: a **segment** at TCP, a **datagram** at UDP, a **packet** at IP, a **frame** at Ethernet.

Headers cost space. With an Ethernet frame that carries 1500 bytes, IP takes 20 and TCP at least 20, so at most 1460 bytes of data remain. Together with the Ethernet header, checksum and gaps on the wire (38 bytes), about 95 percent of the line is left for your data.

### Who looks at what

- A **switch** reads the frame header (layer 2).
- A **router** removes the frame, reads the IP header (layer 3), and puts the packet into a new frame for the next link. So MAC addresses change at every hop, but the IP addresses normally stay the same from end to end.
- The **target host** reads all of them.

This is the **end-to-end principle**: the network in the middle stays simple, and the hosts do the difficult work.

### Seeing the layers

```bash
ip addr                         # layer 2 and 3 addresses of this machine
ip route                        # where packets go
ss -tn                          # open TCP connections with ports
curl -v http://example.com/     # layer 7, plus the connection below
```

> The layers are also a plan for finding errors. Go from the bottom to the top: is the cable or Wi-Fi connected, is there an address, does the route work, does the port answer, is the content right?

### Exercise

Put each item on its layer: (a) an IP address, (b) port 53, (c) a broken fiber, (d) status code 404, (e) a MAC address table. Then say which header changes at every router.

### Solution

(a) layer 3, (b) layer 4, (c) layer 1, (d) layer 7, (e) layer 2. The layer 2 header changes at every router, because each link has its own sender and receiver. In the IP header, the router also lowers the time to live, but the addresses stay the same.

### Key points

- Each layer uses the one below, so one can change without the others.
- An IP address finds the host, a port finds the program, and a MAC address finds the device on the local link.
- Each layer adds its header on the way down, and the receiver removes them in the opposite order.
- A TCP connection is identified by protocol, both addresses and both ports.

### Questions

Question: Why are networks built in layers?
Answer: Each layer solves one problem and hides the details from the layer above. So Wi-Fi can replace a cable, or HTTP/3 can replace HTTP/2, without a change of the other layers. Layers also give a clear order for finding errors.

Question: How can a server with one address and one port 443 serve thousands of clients at once?
Answer: A connection is identified by five values: the protocol and the address and port of both sides. The server side is always the same, but each client has its own address or source port. So every connection is different.

Question: Which addresses change when a packet passes a router?
Answer: The router removes the old frame and builds a new one, so the source and target MAC addresses change on every link. The IP addresses stay the same, unless the router also does NAT. The time to live is lowered by one.

Question: Name the layers of the TCP/IP model and one protocol in each.
Answer: Application with HTTP, transport with TCP, internet with IP, and link with Ethernet. The seven layers of OSI split the application part into three and the link part into two.
