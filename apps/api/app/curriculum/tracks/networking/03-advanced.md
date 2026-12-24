---
title: In depth
level: advanced
---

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

### Key points

- The window: only a limited amount may be on the way before a confirmation returns, and the round trip is long.

### Questions

Question: A copy between continents runs at 3 Mbit/s although both sides have fast lines. What can limit it?
Answer: The window: only a limited amount may be on the way before a confirmation returns, and the round trip is long. A larger window or several parallel connections help. Packet loss is another possible cause.

## Reusing connections and running out of ports
A new connection costs a round trip for TCP and at least one more for TLS, plus processor time. Clients should therefore keep a pool of open connections. Without one, there is a second danger. The side that closes a TCP connection first keeps it for a while in the state `TIME_WAIT`, so that late packets do not confuse a new connection. Each one holds a local port for that target. A service that opens thousands of short connections per second to one address can use up its ports and then fails with "cannot assign requested address". Pools have their own trap. A firewall or server may close an idle connection without telling you, and the next request on it fails. Set the pool's idle time shorter than the other side's.

```bash
ss --summary
ss --tcp --all --numeric state time-wait | wc -l
sysctl net.ipv4.ip_local_port_range
```

### Key points

- The pool holds a connection that the server or a firewall has already closed for being idle.

### Questions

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

### Key points

- Refused means that a machine was reached but no program accepts connections on that port.

### Questions

Question: One client gets "connection refused" and another gets a timeout. What does each of them suggest?
Answer: Refused means that a machine was reached but no program accepts connections on that port. A timeout means that nothing came back, which suggests a firewall that drops packets, a routing problem or a machine that is down.
