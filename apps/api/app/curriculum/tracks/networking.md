---
title: Computer networks
group: foundations
summary: Follow a request from name to answer, and find out which part is slow or broken.
aliases: TCP/IP, computer networking, DNS, HTTP, TLS
---

# Basic

## What happens when you open a page
Opening `https://example.com` involves several parts, each with one job. First DNS turns the name into an IP address. Then your computer opens a TCP connection to that address on port 443. TLS checks who the server is and sets up encryption. Only then does the browser send an HTTP request, and the server returns HTML, which names more files to fetch. Networks are built in layers so that each can change without the others: HTTP does not care whether you use Wi-Fi or a cable. This order is also a plan for finding problems. Check the name first, then the connection, then the certificate, then the answer.

```bash
curl --silent --output /dev/null https://example.com \
  --write-out 'dns %{time_namelookup}\ntcp %{time_connect}\ntls %{time_appconnect}\nfirst byte %{time_starttransfer}\n'
```

Question: Name the steps between typing an https address and the first byte of the page.
Answer: DNS finds the IP address, TCP opens a connection, TLS checks the certificate and sets up encryption, and then the HTTP request is sent and answered. Cached results can skip some steps.

## Addresses and subnets
An IP address names a device's place in a network. An IPv4 address has 32 bits, and a prefix such as `/24` says how many of them name the network. The rest name the device. So `10.0.1.0/24` has 256 addresses, and each step down in the number doubles the size: `/23` has 512. If the target is in the same subnet, a computer sends to it directly. Otherwise it sends to a router. Ranges such as `10.0.0.0/8` and `192.168.0.0/16` are private and do not work on the public internet, so a router replaces them with a public address. This is called NAT. Plan ranges early: two networks with overlapping ranges are hard to connect later.

```python
import ipaddress

network = ipaddress.ip_network("10.0.1.0/24")
print(network.num_addresses)
print(ipaddress.ip_address("10.0.1.77") in network)
print(ipaddress.ip_address("10.0.2.5") in network)
print(network.overlaps(ipaddress.ip_network("10.0.0.0/16")))
```

Output:
```text
256
True
False
True
```

Question: Your company network uses 10.0.0.0/16, and you create a cloud network with 10.0.1.0/24. What goes wrong when you connect them?
Answer: The ranges overlap, so an address such as 10.0.1.5 could mean a machine on either side, and routers cannot decide where to send the data. Choose a range that is not used anywhere else.

## TCP and UDP
Both carry data between programs, and a port number says which program on the machine is meant. TCP first opens a connection with three messages. It then numbers the bytes, repeats lost ones, puts them in order and slows down when the network is busy. The program gets a reliable stream. UDP only sends single packets. They can be lost, doubled or arrive in another order, but there is no setup and no waiting. Use TCP for web pages, files and databases. UDP fits voice, games and DNS, where a late packet is worthless or the exchange is tiny. One common mistake with TCP: it is a stream without message borders, so two sends can arrive as one read, and you must mark where a message ends.

```python
import socket

left, right = socket.socketpair()  # a local stream, behaves like TCP here
left.sendall(b"first\n")
left.sendall(b"second\n")
left.close()
print(right.recv(1000))
right.close()
```

Output:
```text
b'first\nsecond\n'
```

Question: The program sends two messages, but the other side reads them as one. Why, and how do you solve it?
Answer: A stream carries bytes, not messages, so the borders between sends are not kept. Mark them yourself, for example with a line end or by sending the length first.

# Intermediate

## How DNS answers and caches
Your computer asks a resolver, and the resolver asks step by step: a root server, the server for `.com`, and then the server responsible for the domain. The answer has a type. `A` and `AAAA` give addresses, `CNAME` points to another name, and `MX` names mail servers. Each answer also has a TTL, the time it may be cached. Caches make DNS fast and changes slow. If a record has a TTL of one day, some users can go to the old address for a day after you change it. So lower the TTL well before a move, wait until the old one has passed, change the record, and keep the old server running for a while. Programs may also cache addresses on their own.

```bash
dig +noall +answer example.com A
dig +trace example.com
```

Question: You move a site to a new server next week, and the DNS record has a TTL of 24 hours. What do you do, and when?
Answer: Lower the TTL to a few minutes at least a day before the move, so that old cached answers have ended. Then change the record, and keep the old server running until its traffic stops.

## What TLS gives you
TLS does three things: it hides the content, it detects changes on the way, and it proves which server you talk to. The proof is a certificate, signed by an authority that your computer trusts, or by a chain that leads to one. The client also checks the name and the dates. Then both sides agree on fresh keys for this connection, so stealing the server's private key later does not open recorded traffic in modern TLS. TLS 1.3 needs one round trip for a new connection. A classic mistake is a server that does not send the intermediate certificate: many browsers still manage, but other programs fail. Never solve a certificate error by switching the check off, because then anyone in the middle can read and change the data.

```bash
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null |
  openssl x509 -noout -subject -issuer -dates
```

Question: A colleague fixes a certificate error by turning off certificate checks. The traffic is still encrypted, so what is the problem?
Answer: You no longer know who is on the other side. An attacker in the middle can show their own certificate, read everything and pass it on. Fix the certificate or the trust settings instead.

## HTTP versions and waiting
HTTP/1.1 keeps a connection open for several requests, but handles them one after another. A slow answer holds up the next one, so browsers open several connections. HTTP/2 sends many requests at the same time over one connection and compresses the headers. One weakness is left: TCP delivers bytes in order, so one lost packet stops all requests on that connection until it is sent again. HTTP/3 runs over QUIC, which uses UDP and treats each request as its own stream, so a loss stops only the stream it belongs to. It helps most on poor mobile networks. In every version, the meaning of methods and status codes stays the same, so your application code rarely changes.

```bash
curl --http2 --head https://example.com
curl --http3 --head https://example.com     # only if curl was built with it
```

Question: HTTP/2 already sends many requests in parallel. What problem does HTTP/3 solve in addition?
Answer: With HTTP/2 all requests share one TCP connection, so one lost packet stops them all. HTTP/3 uses QUIC with separate streams, so a lost packet delays only the streams whose data it carried.

# Advanced

## Latency can matter more than bandwidth
Bandwidth is how much data fits through per second. Latency is how long one trip takes. More bandwidth does not shorten the trip, because distance and the speed of light in fiber set a floor. TCP adds an effect: it may only have a limited amount of data on the way without confirmation. This amount, the window, starts small and grows with each round trip. So a short transfer over a long distance never reaches full speed. The highest speed of one connection is the window divided by the round trip time. To make distant users faster, reduce the number of round trips, keep connections open, or move the data closer to them with a content network. Packet loss hurts too, because TCP then slows down.

```python
window_bits = 64 * 1024 * 8
for place, round_trip in (("same city", 0.005), ("other continent", 0.150)):
    print(place, round(window_bits / round_trip / 1e6, 1), "Mbit/s at most")

print("bytes needed on the way for 1 Gbit/s at 150 ms:", int(1e9 / 8 * 0.150))
```

Output:
```text
same city 104.9 Mbit/s at most
other continent 3.5 Mbit/s at most
bytes needed on the way for 1 Gbit/s at 150 ms: 18750000
```

Question: A copy between continents runs at 3 Mbit/s although both sides have fast lines. What can limit it?
Answer: The window: only a limited amount may be on the way before a confirmation returns, and the round trip is long. A larger window or several parallel connections help. Packet loss is another possible cause.

## Reusing connections and running out of ports
A new connection costs a round trip for TCP and at least one more for TLS, plus processor time. Clients should therefore keep a pool of open connections. Without one, there is a second danger. The side that closes a TCP connection first keeps it for a while in the state `TIME_WAIT`, so that late packets do not confuse a new connection. Each one holds a local port for that target. A service that opens thousands of short connections per second to one address can use up its ports and then fails with "cannot assign requested address". Pools have their own trap. A firewall or server may close an idle connection without telling you, and the next request on it fails. Set the pool's idle time shorter than the other side's.

```bash
ss --summary
ss --tcp --all --numeric state time-wait | wc -l
sysctl net.ipv4.ip_local_port_range
```

Question: A service gets random connection errors, but only on the first request after a quiet period. What is a likely cause?
Answer: The pool holds a connection that the server or a firewall has already closed for being idle. Make the pool's idle limit shorter than theirs, or test and replace old connections before use.

## Finding where a connection fails
"The service is not reachable" can mean many things, and the way it fails is a clue. If the name does not resolve, look at DNS. "Connection refused" means the machine answered, but nothing listens on that port, or something rejected it actively. A timeout means that no answer came at all, which often points to a firewall that drops packets, a wrong route or a dead machine. A certificate error means that the network is fine up to TLS. A 502 or 504 comes from a proxy that has trouble with the server behind it. Test from the place where the problem is, not from your laptop, since rules differ. Check whether the program listens on all addresses or only on `127.0.0.1`. Capture packets when guesses run out.

```bash
dig +short api.example.com
nc -vz api.example.com 443
curl --verbose https://api.example.com/health
ss --tcp --listening --numeric --processes
sudo tcpdump -ni any host 203.0.113.10 and port 443
```

Question: One client gets "connection refused" and another gets a timeout. What does each of them suggest?
Answer: Refused means that a machine was reached but no program accepts connections on that port. A timeout means that nothing came back, which suggests a firewall that drops packets, a routing problem or a machine that is down.
