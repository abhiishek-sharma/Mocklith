---
title: Performance and troubleshooting
level: advanced
---

## Where the time goes: latency and throughput
A user clicks and waits two seconds. Is the network slow, the server or the page? You can only improve what you have measured. This lesson splits the time of a request into parts and shows what helps for each.

### The parts of a request

| Part | Needs | Can be avoided by |
|---|---|---|
| DNS | 0 to several round trips | Cache, longer TTL, fewer host names |
| TCP | 1 round trip | Open connections, HTTP/3 |
| TLS 1.3 | 1 round trip | Open connections, resumption |
| Request and first byte | 1 round trip + server time | Near servers, faster code, caches |
| Download | Size, bandwidth, slow start | Compression, smaller files |

`curl` measures them:

```bash
curl -so /dev/null https://example.com/ -w 'dns   %{time_namelookup}
tcp   %{time_connect}
tls   %{time_appconnect}
first %{time_starttransfer}
total %{time_total}
'
```

The values count from the start, so subtract neighbors. If tcp is 0.050 and tls is 0.110, TLS took 60 ms.

```python
marks = {"dns": 0.012, "tcp": 0.052, "tls": 0.094, "first": 0.434, "total": 0.446}


def split(marks):
    previous, parts = 0, {}
    for name, value in marks.items():
        parts[name] = round((value - previous) * 1000)
        previous = value
    return parts


parts = split(marks)
print(parts)
round_trip = parts["tcp"]
print("round trip about", round_trip, "ms")
print("server time about", parts["first"] - round_trip, "ms")
```

Output:
```text
{'dns': 12, 'tcp': 40, 'tls': 42, 'first': 340, 'total': 12}
round trip about 40 ms
server time about 300 ms
```

The time between SYN and SYN + ACK is one round trip, about 40 ms here. The first byte took 340 ms, of which one round trip is the network. So about 300 ms are spent in the server. A better network would hardly help. The application is slow.

### The speed of light

Light in fiber travels about 200,000 km per second, so 1000 km cost at least 5 ms in one direction and 10 ms there and back. Real paths are longer than the straight line, so a factor of 1.5 to 2 is normal. No money makes this faster. You can only have fewer round trips or shorter distances.

```python
def page_time(rtt_ms, server_ms, new_connection, trips_for_data):
    setup = 2 if new_connection else 0
    return (setup + 1 + trips_for_data) * rtt_ms + server_ms


for name, rtt in (("same city", 5), ("other continent", 200)):
    new = page_time(rtt, 50, True, 2)
    warm = page_time(rtt, 50, False, 0)
    print(f"{name:15} new connection {new:5} ms, warm connection {warm:4} ms")
```

Output:
```text
same city       new connection    75 ms, warm connection   55 ms
other continent new connection  1050 ms, warm connection  250 ms
```

For users far away, the number of round trips decides everything. A chain of requests, where each needs the answer of the one before, is the worst case. Ten such steps at 200 ms are two seconds. Combine them on the server, which is near to the data.

### Throughput

For large transfers, other limits count:

- the slowest link on the way,
- the window divided by the round trip time,
- packet loss, which keeps the congestion window small,
- the disk or the processor of one side, for example with encryption or compression.

`iperf3` measures the network alone, without disks and applications. If it reaches full speed and your copy does not, look at the programs.

```bash
iperf3 -s                      # on the server
iperf3 -c 10.0.5.10            # one connection
iperf3 -c 10.0.5.10 -P 8       # eight connections
iperf3 -c 10.0.5.10 -R         # the other direction
```

If eight connections together are much faster than one, the limit is per connection: the window or loss.

### Averages lie

Take 100 requests: 98 need 20 ms, and 2 need 3 seconds. The average is 79.6 ms, a value that no request had. Use **percentiles**. The p50 (median) is what a typical user sees, and the p99 is what the unlucky 1 percent see.

This matters even more when one page needs many requests. If a page makes 50 parallel calls and each is slow in 1 percent of cases, then 1 - 0.99^50 = 39.5 percent of the pages contain at least one slow call. This is called **tail latency amplification**.

```python
def percentile(values, share):
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(len(ordered) * share))]


times = [20] * 98 + [3000] * 2
print("average", sum(times) / len(times))
print("p50", percentile(times, 0.50), "p99", percentile(times, 0.99))
print("pages with a slow call:", f"{1 - 0.99**50:.1%}")
```

Output:
```text
average 79.6
p50 20 p99 3000
pages with a slow call: 39.5%
```

### What usually helps, in this order

1. Do not send the request at all: caching.
2. Reuse connections everywhere, also between your own services.
3. Send less: compression, smaller images, only the needed fields.
4. Remove chains of requests.
5. Go nearer to the user: CDN, several regions.
6. Only then tune TCP settings.

> Measure from where your users are and with their devices. A fast laptop in the office next to the server shows you nothing about a phone on a train.

### Exercise

A page takes 1.9 seconds for users with 180 ms RTT and 0.4 seconds for users with 10 ms. The server time is the same. Estimate the number of round trips and the server time.

### Solution

The difference is 1500 ms for 170 ms more RTT, so 1500 / 170 is about 8.8, roughly 9 round trips. With 10 ms, 9 round trips need 90 ms, so about 310 ms are server time and other fixed work. For distant users, fewer round trips bring the most: with 3 instead of 9, they would save about 1.1 seconds.

### Key points

- Split the time into DNS, TCP, TLS, server and download before you change anything.
- The time for the TCP connection is about one round trip.
- Distance sets a lower limit, so reduce the number of round trips.
- Look at percentiles and not at averages.

### Questions

Question: How can you find out whether the network or the server is slow for a request?
Answer: Measure the phases with curl. The connect time shows about one round trip. If the time to the first byte is much longer than that, the difference is mostly server time. If the time after the first byte is long, the size or the bandwidth is the limit.

Question: More bandwidth did not make a page faster. Why?
Answer: Small resources spend most of their time on round trips for DNS, TCP, TLS and requests, and that time depends on distance. Bandwidth only shortens the transfer of large data. Reuse connections, avoid chains of requests and move content nearer to the user.

Question: Why is the p99 more useful than the average?
Answer: A few very slow requests hardly change the average, or they move it to a value that nobody experiences. The p99 shows what the slowest 1 percent get. Since one page often needs many requests, a large share of users meets at least one of them.

Question: iperf3 shows 9 Gbit/s between two hosts, but a file copy reaches 200 MB per second. What does it mean?
Answer: The network can carry about 1.1 GB per second, so it is not the limit. The copy is limited by a disk, by the processor for encryption, or by a program that waits for each block. Look at the disks and at the processor use of the copy program.

## The tools: ping, dig, ss, curl and tcpdump
Each tool answers one question on one layer. If you know which question you have, you need only a few options. This lesson puts the tools in order and shows how to read their output.

### Which tool for which question

| Question | Tool | Layer |
|---|---|---|
| Is the link up, which address do I have? | `ip -br addr`, `ethtool` | 1 to 3 |
| Is the neighbor there? | `ip neigh`, `arping` | 2 |
| Which way does a packet take from here? | `ip route get` | 3 |
| Does the host answer, how fast? | `ping` | 3 |
| Where on the path is loss or delay? | `mtr`, `traceroute` | 3 |
| Which address has the name? | `dig` | 7 |
| Is the port open? | `nc -vz` | 4 |
| What listens, which connections exist? | `ss` | 4 |
| What does the web server answer? | `curl -v` | 7 |
| Is the certificate right? | `openssl s_client` | TLS |
| What is really on the wire? | `tcpdump`, Wireshark | All |

On Windows, the matching commands are `ipconfig /all`, `arp -a`, `tracert`, `nslookup` or `Resolve-DnsName`, `netstat -ano` and `Test-NetConnection -Port`.

### ss: sockets on this machine

```bash
ss -tlnp                     # TCP, listening, numbers, programs
ss -tn state established     # open connections
ss -tn dst 10.0.5.10         # only to one target
ss -ti dst 10.0.5.10         # with cwnd, rtt and repeats
ss -s                        # summary
```

```text
State   Recv-Q  Send-Q  Local Address:Port   Peer Address:Port
LISTEN  0       128         127.0.0.1:8080        0.0.0.0:*
LISTEN  0       511           0.0.0.0:443         0.0.0.0:*
ESTAB   0       84320        10.0.3.7:443     198.51.100.9:51322
```

Three findings: the program on 8080 is reachable only from this machine. The one on 443 accepts connections from everywhere. The last line has 84 KB in the send queue: the data waits, because the client reads slowly or the way to it is slow.

### curl beyond the browser

```bash
curl -v https://shop.example.com/            # connection, TLS, headers
curl -sI https://shop.example.com/           # only headers (HEAD)
curl -sS -m 5 --connect-timeout 2 URL        # with time limits
curl --resolve shop.example.com:443:198.51.100.20 https://shop.example.com/
curl -sL -o /dev/null -w '%{http_code} %{url_effective}\n' URL
```

`--resolve` sends the request to a chosen server without changing DNS, with the right name for TLS and the `Host` header. It is the best way to test one of several servers.

### tcpdump: the truth

When every program tells a different story, look at the packets.

```bash
sudo tcpdump -ni any host 198.51.100.9 and port 443
sudo tcpdump -ni eth0 -c 200 -w /tmp/case.pcap port 5432   # to a file, 200 packets
sudo tcpdump -nr /tmp/case.pcap | head                     # read it again
sudo tcpdump -ni any 'tcp[tcpflags] & (tcp-syn|tcp-rst) != 0'
```

`-n` switches off name lookups. Always use it, because otherwise the tool causes DNS traffic itself. Always use a filter on busy machines. A capture can contain passwords and personal data, so treat the file with care.

A healthy start looks like this:

```text
10:00:00.000 IP 10.0.3.7.40112 > 10.0.5.10.5432: Flags [S], seq 1200, win 64240
10:00:00.001 IP 10.0.5.10.5432 > 10.0.3.7.40112: Flags [S.], seq 88, ack 1201
10:00:00.001 IP 10.0.3.7.40112 > 10.0.5.10.5432: Flags [.], ack 1
10:00:00.002 IP 10.0.3.7.40112 > 10.0.5.10.5432: Flags [P.], seq 1:9, ack 1
```

The flags: `S` is SYN, `.` is ACK, `P` is push (data), `F` is FIN, `R` is RST. After the handshake, tcpdump shows numbers relative to the start.

Four pictures cover most problems:

| Picture | Meaning |
|---|---|
| `[S]`, `[S]`, `[S]` with growing pauses | No answer: dropped by a firewall or a wrong route |
| `[S]`, then `[R.]` | Nobody listens on the port |
| Data, then the same `seq` again | Loss, the sender repeats |
| Request, ACK at once, answer after 5 s | The network is fine, the application is slow |

This small reader finds the picture in a list of lines.

```python
def diagnose(lines):
    flags = [(line.split()[0], line.split("[")[1].split("]")[0]) for line in lines]
    kinds = [flag for _, flag in flags]
    if kinds.count("S") > 1 and "S." not in kinds:
        return "no answer to SYN: firewall or route"
    if "S" in kinds and "R." in kinds and "S." not in kinds:
        return "refused: nothing listens"
    data = [line.split("seq ")[1].split(",")[0] for line in lines
            if "[P.]" in line]
    if len(data) != len(set(data)):
        return "data was sent again: packet loss"
    return "nothing unusual"


print(diagnose(["client [S], seq 5", "client [S], seq 5", "client [S], seq 5"]))
print(diagnose(["client [S], seq 5", "server [R.], seq 0, ack 6"]))
print(diagnose(["client [S], seq 5", "server [S.], seq 9, ack 6",
                "client [P.], seq 1:90, ack 1", "client [P.], seq 1:90, ack 1"]))
```

Output:
```text
no answer to SYN: firewall or route
refused: nothing listens
data was sent again: packet loss
```

### Where to capture

If possible, capture on **both** ends at the same time. A packet that leaves A and does not arrive at B was lost between them. A packet that arrives at B but gets no answer is B's problem. This one method ends most discussions about "it is the network" and "it is the application".

> Note that your own machine can show wrong checksums and very large packets in a capture. The network card calculates checksums and splits packets later. This is normal and not an error.

### Exercise

A client gets a timeout for `10.0.5.10:5432`. On the server, `tcpdump` shows the SYN arriving and a SYN + ACK leaving, again and again. What does it mean, and what do you check next?

### Solution

The way there works, and the server answers. The answer does not reach the client, or the client's firewall drops it. So check the route back on the server (`ip route get CLIENT`), firewalls between them that see only one direction, and capture on the client to see whether the SYN + ACK arrives.

### Key points

- Choose the tool by the question: ip, ping, mtr, dig, nc, ss, curl, openssl, tcpdump.
- `ss -tlnp` shows what listens and on which address.
- `curl --resolve` tests one server with the right name.
- A capture on both ends shows on which side a packet disappears.

### Questions

Question: How do you find out which program uses port 8080?
Answer: On Linux, `sudo ss -tlnp` lists the listening sockets with program and process number. `lsof -i :8080` does the same. The local address in the output also shows whether the port is open to others or only to this machine.

Question: How do you test a new server before the DNS record points to it?
Answer: With `curl --resolve name:443:address https://name/`. The request goes to the given address, but the name for TLS and the Host header are the real ones. So you also test the certificate and the right site.

Question: In a capture, the request is confirmed after 1 ms, but the response data comes after 4 seconds. Who is slow?
Answer: The application on the server. The quick acknowledgment shows that the network and the server's kernel work. The four seconds pass before the program writes its answer.

Question: Why should you use `-n` with tcpdump?
Answer: Without it, tcpdump looks up names for addresses. This slows down the output and creates DNS packets that can appear in the capture. The numbers are also clearer when you compare them with rules.

## Troubleshooting walk-throughs
Good troubleshooting is a method and not a talent. You divide the way in half, test the middle, and so remove half of the possible causes each time. This lesson shows the method on four typical cases.

### The method

1. **Describe it exactly.** Who, from where, to what, since when, always or sometimes? What is the exact message?
2. **Compare.** Does it work from another place, for another user, for another service?
3. **Go through the layers.** Name, address, route, port, TLS, HTTP, application.
4. **Change one thing at a time**, and note what you did.

The message alone tells you a lot:

| Message | The problem is probably |
|---|---|
| Could not resolve host | DNS |
| Network is unreachable | No route on this machine |
| No route to host | No answer to ARP, or a firewall that rejects |
| Connection timed out | Dropped packets, a dead host, a missing way back |
| Connection refused | Nothing listens, or it listens on another address |
| Connection reset by peer | The other side or a device between ended it |
| Certificate problem | Name, date, chain or clock |
| 502, 503, 504 | A proxy and the server behind it |

```python
def next_step(checks):
    order = [
        ("resolves", "DNS: dig the name, compare with the authoritative server"),
        ("has_route", "Route: ip route get, gateway, VPN"),
        ("port_open", "Port: ss on the server, firewall, security group"),
        ("tls_ok", "TLS: openssl s_client, names, dates, chain"),
        ("http_ok", "HTTP: status, logs of the proxy and the application"),
    ]
    for name, advice in order:
        if not checks.get(name, False):
            return advice
    return "All layers work: measure times and compare clients"


print(next_step({"resolves": True, "has_route": True}))
print(next_step({"resolves": True, "has_route": True, "port_open": True,
                 "tls_ok": True, "http_ok": True}))
```

Output:
```text
Port: ss on the server, firewall, security group
All layers work: measure times and compare clients
```

### Case 1: "The website does not work" for one user

- `ping 203.0.113.10` works, `curl https://shop.example.com` says "could not resolve host". So the network is fine and the name is the problem.
- `dig shop.example.com` gives a timeout. `dig @198.51.100.53 shop.example.com`, another resolver, answers. So the user's resolver is broken.
- `cat /etc/resolv.conf` shows an address from a VPN that is not connected any more. The VPN program ended badly and left its setting behind.
- Repair: connect and disconnect the VPN properly, or renew the DHCP lease.

### Case 2: the service is up, but nobody reaches it

- From outside: "connection timed out" on port 8443.
- On the server, `curl https://localhost:8443/health` works. `ss -tlnp` shows `0.0.0.0:8443`. So the program is fine and listens on all addresses.
- `sudo tcpdump -ni any port 8443` during a test from outside shows nothing. So the packets do not arrive at the server.
- The security group allows 443 but not 8443. After a new rule, it works.

If the capture had shown the SYN, the firewall on the host or the way back would have been next. If `ss` had shown `127.0.0.1:8443`, the address would have been the cause.

### Case 3: sometimes slow, always at the same step

- The application calls another service. 95 percent of the calls take 20 ms, and some take exactly a little more than 5 seconds.
- Such round numbers are nearly always a **timeout** followed by a second try. Five seconds is the default time of many DNS resolvers before they ask again.
- A capture on port 53 shows the question, 5 seconds of silence, the same question again, and then an answer. So one of two resolvers does not answer.
- Repair: remove or fix the broken resolver. In addition, reuse connections, so that a name is not needed for each call.

Other typical values: 1, 3 and 7 seconds point to repeated SYN packets. 40 ms point to delayed ACK together with Nagle. 60 seconds point to a proxy timeout.

### Case 4: works with small data, hangs with large data

- Login works, short lists load. A report of 2 MB never arrives. It happens only over the VPN.
- `ping -M do -s 1372` works, `-s 1472` does not, and no ICMP message arrives. It is an MTU problem.
- `ip link show wg0` shows an MTU of 1500 on the tunnel. Somebody forgot to lower it.
- Repair: MTU 1420 on the tunnel, and allow ICMP "fragmentation needed" in the firewall.

### Intermittent errors

Errors that come and go are the hardest. Look for a pattern:

- **One of n servers is bad**: 25 percent errors with four servers is a strong sign. Test each one directly with `--resolve`.
- **After a quiet time**: a closed idle connection in a pool.
- **Under load**: ports, a full connection table, a full accept queue or a rate limit.
- **At fixed times**: a job, a backup, a renewal of certificates or leases.
- **After a release**: connections that were cut, or DNS entries of servers that no longer exist.

Collect data before the next time: a small script that tests every few seconds with a time stamp shows the pattern better than any memory.

> Say what you **know** and what you only **assume**. "The database is down" is an assumption. "From server A, port 5432 at 10.0.5.10 gives a timeout since 14:02, from server B it works" is knowledge, and it already contains half of the answer.

### Exercise

Users report errors for about one of three page views. Behind the load balancer are three servers. How do you find the reason in a few minutes?

### Solution

One of three suggests that a single server is broken. Send ten requests to each server directly with `curl --resolve` and count the errors. When one fails, take it out of the load balancer at once, so that the users are helped. Then compare it with a healthy one: version, configuration, certificates, disk space, connections. At last, ask why the health check did not notice the fault, and improve it.

### Key points

- Describe the problem exactly, compare with a working case, and go through the layers.
- The error message already names the layer in most cases.
- Round numbers such as 1, 3, 5 or 60 seconds are timeouts.
- An error share of 1/n with n servers points to one bad server.

### Questions

Question: A colleague says "the API is down". Which questions do you ask first?
Answer: What exactly is the error message, from which machine and since when? Does it happen always or sometimes, for all users or some? What changed at that time? Then I test the name, the port, TLS and HTTP from the affected place and from another one.

Question: Some calls take just over 5 seconds, all others 20 ms. What do you suspect?
Answer: A timeout with a second try, because the value is so constant. Five seconds is typical for a DNS resolver that does not answer. A capture on port 53 shows it. Fix the resolver, and reuse connections to need fewer lookups.

Question: What is the difference between "no route to host" and "connection timed out"?
Answer: The first is an active message: the neighbor did not answer ARP, or a router or firewall rejected the packet with ICMP. The second means silence: the packets or their answers disappear. So the first often points to the local network or a rejecting rule, the second to a dropping firewall or a missing way back.

Question: How do you prove whether the network or the application is at fault?
Answer: Capture on both sides. If a request arrives and is acknowledged but the answer comes late or not at all, it is the application. If packets leave one side and do not arrive at the other, it is the network between them.
