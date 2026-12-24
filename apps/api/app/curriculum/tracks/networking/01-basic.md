---
title: The basics
level: basic
---

## What happens when you open a page
Opening `https://example.com` involves several parts, each with one job. First DNS turns the name into an IP address. Then your computer opens a TCP connection to that address on port 443. TLS checks who the server is and sets up encryption. Only then does the browser send an HTTP request, and the server returns HTML, which names more files to fetch. Networks are built in layers so that each can change without the others: HTTP does not care whether you use Wi-Fi or a cable. This order is also a plan for finding problems. Check the name first, then the connection, then the certificate, then the answer.

```bash
curl --silent --output /dev/null https://example.com \
  --write-out 'dns %{time_namelookup}\ntcp %{time_connect}\ntls %{time_appconnect}\nfirst byte %{time_starttransfer}\n'
```

### Key points

- DNS finds the IP address, TCP opens a connection, TLS checks the certificate and sets up encryption, and then the HTTP request is sent and answered.

### Questions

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

### Key points

- The ranges overlap, so an address such as 10.0.1.5 could mean a machine on either side, and routers cannot decide where to send the data.

### Questions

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

### Key points

- A stream carries bytes, not messages, so the borders between sends are not kept.

### Questions

Question: The program sends two messages, but the other side reads them as one. Why, and how do you solve it?
Answer: A stream carries bytes, not messages, so the borders between sends are not kept. Mark them yourself, for example with a line end or by sending the length first.
