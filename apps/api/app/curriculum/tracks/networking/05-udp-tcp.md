---
title: UDP and TCP in depth
level: intermediate
---

## UDP, checksums and when to use it
IP brings a packet to a host. But which program should get it? And what if the content was damaged on the way? The transport layer answers these questions. **UDP** (User Datagram Protocol) does only this minimum. **TCP** does much more.

### The header

The UDP header has 8 bytes.

| Field | Size |
|---|---|
| Source port | 2 bytes |
| Target port | 2 bytes |
| Length of header and data | 2 bytes |
| Checksum | 2 bytes |

That is all. There is no connection, no confirmation, no order and no control of speed. A program sends a **datagram**, and it arrives once, or not at all, or in rare cases twice, or after a later one. If it arrives, it is complete: one send is one receive. That is different from TCP, which has no message borders.

```python
import socket

receiver = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
receiver.bind(("127.0.0.1", 0))
receiver.settimeout(1)
sender = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

for text in (b"temperature 21", b"temperature 22"):
    sender.sendto(text, receiver.getsockname())

for _ in range(2):
    data, address = receiver.recvfrom(1024)
    print(data, "from", address[0])
sender.close()
receiver.close()
```

Output:
```text
b'temperature 21' from 127.0.0.1
b'temperature 22' from 127.0.0.1
```

The sender needs no `connect`. Two sends lead to two separate receives, although nothing was read in between. If you receive with a buffer that is too small, the rest of the datagram is thrown away.

### The checksum

UDP, TCP and the IPv4 header all use the same **internet checksum**. It adds the data as 16-bit numbers. If a sum needs more than 16 bits, the extra bit is added at the right end. At last, all bits are flipped. The receiver adds everything including the checksum, and the result must be all ones.

```python
def ones_sum(data):
    if len(data) % 2:
        data += b"\x00"
    total = 0
    for i in range(0, len(data), 2):
        total += data[i] << 8 | data[i + 1]
        total = (total & 0xFFFF) + (total >> 16)
    return total


def checksum(data):
    return ~ones_sum(data) & 0xFFFF


data = bytes.fromhex("e34f 0100 f203 f4f5")
check = checksum(data)
print(f"checksum {check:04x}")
print("intact: ", ones_sum(data + check.to_bytes(2, "big")) == 0xFFFF)
damaged = b"\xe3\x4e" + data[2:]
print("damaged:", ones_sum(damaged + check.to_bytes(2, "big")) == 0xFFFF)
swapped = data[2:4] + data[:2] + data[4:]
print("swapped:", ones_sum(swapped + check.to_bytes(2, "big")) == 0xFFFF)
```

Output:
```text
checksum 34b6
intact:  True
damaged: False
swapped: True
```

The last line shows a weakness: if two 16-bit words change places, the sum is the same, and the error is not found. So the checksum catches most errors on the way but is no protection against attackers. Programs that need certainty use a stronger hash or TLS.

For TCP and UDP, the sum also covers the IP addresses (a **pseudo header**), so that a packet at the wrong host is noticed.

### Where UDP fits

| Use | Why UDP |
|---|---|
| DNS | One small question, one small answer. No time for a connection |
| Voice and video calls | A late packet is worthless, so repeating it makes no sense |
| Online games | Only the newest position matters |
| DHCP | The client has no address yet and must send a broadcast |
| Sending to many receivers | TCP has exactly two ends |
| QUIC (HTTP/3) | The protocol brings its own reliability |

UDP is not "faster" in itself: the packets travel at the same speed. It saves the start of the connection and never waits for lost data.

### What you must do yourself

If you use UDP directly, your program is responsible for the following:

- **Loss**: number the messages, confirm them, and repeat them after a time limit if necessary.
- **Order and doubles**: the numbers help here too.
- **Size**: keep a datagram below about 1200 bytes, so that no link has to split it.
- **Speed**: do not send without a limit. UDP does not notice a full line and would push others out of it.
- **Source**: the sender's address can be false, because there is no handshake. A server that sends a large answer to a small question can be misused for attacks.

If your list needs all of these points, use TCP or QUIC.

> With UDP, "sent successfully" means only that the packet left your program. If no program listens on the target port, the host may answer with an ICMP message, and your next call reports "connection refused". Often there is no sign at all.

### Exercise

A sensor sends its value every second with UDP. The server shows the latest value. About 1 percent of the packets are lost, and sometimes an old one arrives late. Is UDP a good choice, and what must the message contain?

### Solution

Yes. One second later, a newer value comes, so repeating is not needed. The message needs a sequence number or a time stamp. The server ignores a message that is older than the last one it has seen. It should also show a warning if nothing arrives for some seconds, because UDP does not report a dead sensor.

### Key points

- UDP adds ports, a length and a checksum to IP, and nothing else.
- Datagrams keep their borders but can be lost, doubled or out of order.
- The internet checksum finds most accidental errors and does not stop an attacker.
- UDP fits when late data is useless, when messages are tiny, or when a protocol brings its own control.

### Questions

Question: What are the differences between TCP and UDP?
Answer: TCP opens a connection, delivers a reliable, ordered stream of bytes and adapts its speed to the network. UDP sends single datagrams without connection, confirmation or speed control. TCP fits files, web pages and databases, and UDP fits calls, games and short questions such as DNS.

Question: Why do video calls use UDP although packets get lost?
Answer: A picture or sound that arrives late cannot be used any more. TCP would hold back all newer data until the lost packet is repeated, so the call would stand still. With UDP, the program hides a small gap and goes on.

Question: Does UDP guarantee anything?
Answer: If a datagram is delivered, it is complete, with its borders kept, and the checksum has found no error. There is no guarantee that it arrives, that it arrives once or that the order is right.

Question: Why must a UDP protocol be careful with large answers to small requests?
Answer: The address of the sender can be forged, since there is no handshake. An attacker can send small questions with the address of a victim, and the server floods the victim with large answers. Such amplification is avoided by small answers or by checking the address first.

## The TCP handshake, sequence numbers and states
**TCP** gives two programs a reliable stream of bytes over a network that loses packets and mixes their order. Before data flows, both sides must agree on where the numbering starts. They do this with the **three-way handshake**.

### The TCP header

| Field | Purpose |
|---|---|
| Source and target port | The programs |
| **Sequence number** | Position of the first data byte of this segment in the stream |
| **Acknowledgment number** | The next byte that the receiver expects |
| Flags | SYN, ACK, FIN, RST, PSH, URG |
| **Window** | How many bytes the sender of this segment can still take |
| Checksum | Header, data and addresses |
| Options | Maximum segment size, window scale, selective ACK, time stamps |

The header has 20 bytes without options. TCP counts **bytes** and not segments. Each side has its own sequence of numbers.

### Three steps

```text
 client                                   server (listening)
   | ---- SYN, seq = 1000 ----------------> |
   | <--- SYN + ACK, seq = 5000, ack = 1001 |
   | ---- ACK, seq = 1001, ack = 5001 ----> |
   |            both sides are connected    |
   | ---- 300 bytes, seq = 1001 ----------> |
   | <--- ACK, ack = 1301 ----------------- |
```

1. The client sends a segment with the flag **SYN** and its start number.
2. The server answers with its own SYN and confirms the number of the client.
3. The client confirms the number of the server.

A SYN counts like one byte, so the acknowledgment is the start number plus 1. The same is true for FIN.

**Why three and not two?** Both sides must learn that the other one has received their start number. After two steps, the server would not know whether its own number arrived. A very old, late SYN would also open a useless connection on the server.

**Why random start numbers?** If they were predictable, an attacker could guess valid numbers and put false data into a connection of others. Random numbers also keep late packets of an old connection from fitting into a new one.

The handshake costs one round trip before the client can send its data. At an RTT of 150 ms, every new connection begins with 150 ms of waiting. That is why programs keep connections open.

### Follow the numbers

This small model calculates the numbers for a conversation.

```python
class Side:
    def __init__(self, name, start):
        self.name, self.seq, self.expected = name, start, 0

    def send(self, other, flags="ACK", data=0):
        ack = f" ack={self.expected}" if self.expected else ""
        line = f"{self.name}: {flags} seq={self.seq}{ack} len={data}"
        self.seq += data + ("SYN" in flags) + ("FIN" in flags)
        other.expected = self.seq
        return line


client, server = Side("client", 1000), Side("server", 5000)
print(client.send(server, "SYN"))
print(server.send(client, "SYN,ACK"))
print(client.send(server))
print(client.send(server, "PSH,ACK", 300))
print(server.send(client))
print(server.send(client, "PSH,ACK", 1200))
print(client.send(server, "FIN,ACK"))
print(server.send(client))
```

Output:
```text
client: SYN seq=1000 len=0
server: SYN,ACK seq=5000 ack=1001 len=0
client: ACK seq=1001 ack=5001 len=0
client: PSH,ACK seq=1001 ack=5001 len=300
server: ACK seq=5001 ack=1301 len=0
server: PSH,ACK seq=5001 ack=1301 len=1200
client: FIN,ACK seq=1301 ack=6201 len=0
server: ACK seq=6201 ack=1302 len=0
```

### The queue of a server

A server calls `listen`. The kernel does the handshake alone, without the program. It uses two queues: one for connections that are not complete, and one for complete connections that wait for `accept`. If the program is too slow, the second queue is full, and new clients see timeouts, although the server runs. The size is the `backlog` argument of `listen`, limited by a system setting. `ss -ltn` shows the current length (Recv-Q) and the limit (Send-Q) for listening sockets.

### What clients see

| Reaction | Meaning |
|---|---|
| SYN, then SYN + ACK | The port is open |
| SYN, then **RST** | "Connection refused": the host was reached, but no program listens |
| SYN, then nothing | Timeout: the packet or the answer was lost, or a firewall drops it |

If nothing comes back, the kernel sends the SYN again after 1 second and then with growing pauses. With default settings, Linux gives up only after one to two minutes. So set your own, shorter connection timeout.

### The states

| State | Meaning |
|---|---|
| LISTEN | A server waits for connections |
| SYN-SENT | The client has sent its SYN |
| SYN-RECEIVED | The server has answered |
| ESTABLISHED | Data can flow |
| FIN-WAIT-1, FIN-WAIT-2 | This side has closed first |
| CLOSE-WAIT | The other side has closed, and our program has not yet |
| LAST-ACK | We have closed too and wait for the last confirmation |
| TIME-WAIT | Closed, waiting for late packets |

> In a production problem, count the states: `ss -tan | awk '{print $1}' | sort | uniq -c`. Many SYN-SENT mean that a target does not answer. Many CLOSE-WAIT mean that your program does not close its sockets.

### MSS and options

Both sides announce in the SYN how much data they accept in one segment, the **MSS**. With an MTU of 1500, it is 1460 for IPv4 and 1440 for IPv6. Options can be agreed only in the SYN, so a capture without the start of the connection lacks important information.

### Exercise

A client starts with sequence number 7000 and the server with 300. After the handshake, the client sends 500 bytes, and then the server sends 1000 bytes. Which sequence and acknowledgment numbers does the client use for its next segment?

### Solution

The SYN uses number 7000, so the data begins at 7001 and ends at 7500. The next sequence number is 7501. The server's SYN uses 300, its data goes from 301 to 1300, so the client expects 1301. The next segment has seq = 7501 and ack = 1301.

### Key points

- The handshake SYN, SYN + ACK, ACK exchanges start numbers and costs one round trip.
- Sequence numbers count bytes, and the acknowledgment names the next expected byte.
- RST means refused, and silence means a timeout.
- A full accept queue looks like a network problem, although the program is too slow.

### Questions

Question: Explain the TCP three-way handshake and why two messages are not enough.
Answer: The client sends SYN with its start number, the server answers with SYN and ACK, and the client confirms with ACK. With only two messages, the server would not know whether the client received its start number, and an old SYN could open connections that nobody wants.

Question: What is the difference between "connection refused" and a connection timeout?
Answer: Refused means that the host answered with a reset, so the network works, but no program listens on that port. A timeout means that no answer came at all, which suggests a firewall that drops packets, a wrong address, a routing problem or a dead host.

Question: Why are the initial sequence numbers random?
Answer: An attacker who does not see the traffic cannot guess them, so it is hard to inject false segments or to fake a connection. They also avoid confusion with late packets of an earlier connection between the same ports.

Question: Many sockets of your service are in the state CLOSE-WAIT. What is wrong?
Answer: The other sides have closed their connections, and the kernel waits for our program to do the same. The program forgets to close sockets, often after an error. They pile up until the limit for open files is reached.

## Reliability, flow control and small packets
IP can lose, double and mix packets. TCP turns this into a stream without gaps. And it must not send faster than the receiver can read. Both jobs use the same numbers in the header.

### Confirm and repeat

The receiver confirms with a **cumulative** acknowledgment: "I have everything up to byte 5000, next I expect 5001." The sender keeps all bytes until they are confirmed. There are two ways to notice a loss.

**Timeout.** The sender measures the round trip time all the time and calculates a **retransmission timeout** (RTO). It uses the smoothed average plus four times the smoothed variation. If no confirmation comes in time, it sends again and doubles the timeout.

**Fast retransmit.** If segment 3 is lost, the receiver confirms the end of segment 2 again for each of the segments 4, 5 and 6. After three **duplicate ACKs**, the sender repeats segment 3 at once, without waiting for the timeout. This is much faster.

With **selective acknowledgment** (SACK), the receiver also says which later blocks it has. So the sender repeats only what is really missing.

```python
def receive(segments):
    expected, waiting, acks = 1, {}, []
    for start, size in segments:
        waiting[start] = size
        while expected in waiting:
            expected += waiting.pop(expected)
        blocks = sorted((s, s + n - 1) for s, n in waiting.items())
        acks.append((expected, blocks))
    return acks


arrivals = [(1, 100), (101, 100), (301, 100), (401, 100), (501, 100), (201, 100)]
for (start, _), (ack, blocks) in zip(arrivals, receive(arrivals)):
    print(f"got {start:3}  ack={ack}  held back: {blocks}")
```

Output:
```text
got   1  ack=101  held back: []
got 101  ack=201  held back: []
got 301  ack=201  held back: [(301, 400)]
got 401  ack=201  held back: [(301, 400), (401, 500)]
got 501  ack=201  held back: [(301, 400), (401, 500), (501, 600)]
got 201  ack=601  held back: []
```

The segment that starts at 201 comes late. Until then, the acknowledgment stays at 201. When it arrives, the confirmation jumps to 601. The program cannot read the bytes behind the gap before that. This waiting is called **head-of-line blocking**.

### Flow control: the window of the receiver

The receiver has a limited buffer. In each segment, it tells how much space is left: the **receive window** (rwnd). The sender may have at most this many unconfirmed bytes on the way. If the program at the receiver reads slowly, the window shrinks. At 0, the sender stops. It then asks from time to time with a tiny segment (**window probe**) whether there is space again, because the message about new space could be lost.

The window field has 16 bits, so at most 65,535 bytes. That is too little for long, fast lines. The option **window scale** multiplies the value by up to 2^14, which gives about 1 GB.

### Window and speed

The sender can send one window per round trip and must then wait. So:

highest speed = window / round trip time

```python
def mbit(window_bytes, rtt_ms):
    return window_bytes * 8 / (rtt_ms / 1000) / 1e6


for place, rtt in (("same city", 4), ("same continent", 30), ("far away", 180)):
    print(f"{place:15} 64 KiB window: {mbit(65536, rtt):7.1f} Mbit/s")

needed = 1e9 / 8 * 0.180
print(f"window for 1 Gbit/s at 180 ms: {needed / 2**20:.1f} MiB")
```

Output:
```text
same city       64 KiB window:   131.1 Mbit/s
same continent  64 KiB window:    17.5 Mbit/s
far away        64 KiB window:     2.9 Mbit/s
window for 1 Gbit/s at 180 ms: 21.5 MiB
```

The amount "bandwidth times round trip time" is the **bandwidth-delay product**. It says how many bytes must be on the way to fill the line. Modern systems grow their buffers automatically up to a limit. For very long lines, you may have to raise this limit.

Flow control protects the **receiver**. Congestion control, the subject of the next lesson, protects the **network**. The sender always uses the smaller of the two windows.

### Small packets: Nagle and delayed ACK

A program that sends single bytes creates packets with 40 bytes of header for 1 byte of data. **Nagle's algorithm** helps: as long as small data is unconfirmed, further small data is collected and sent together.

The receiver has its own idea, the **delayed ACK**. It waits a moment, up to about 40 to 200 ms, because perhaps it can send the confirmation together with an answer.

Together they can produce a strange delay. The program sends a header in one small write and the body in a second one. Nagle holds the second back until the first is confirmed. The receiver delays the confirmation, because it waits for the rest of the request. Both wait, and each request takes 40 ms longer.

The best solution is to write the whole message with one call. The second is to switch Nagle off with the option `TCP_NODELAY`. Most HTTP libraries and databases do this.

```python
import socket

connection = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
print(connection.getsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY) != 0)
connection.close()
```

Output:
```text
True
```

### What TCP reliability does not mean

TCP confirms that the data reached the **kernel** of the other side. It does not say that the program has read it, understood it or stored it. If the server crashes after the confirmation, your data is lost. If the connection breaks after a request, you do not know whether the request was carried out. So applications need their own answers, and requests that can be repeated without harm (**idempotent** requests).

> A connection without traffic looks healthy even if the other machine has lost its power. Nothing is sent, so nothing fails. Use timeouts in your program, or keepalive messages.

### Exercise

A database copy to another continent runs at 3 Mbit/s, although both sides have 1 Gbit/s. The RTT is 170 ms, and there is no loss. What is the likely limit? Calculate the window in use.

### Solution

Window = speed * RTT = 3,000,000 / 8 * 0.17 = 63,750 bytes, about 64 KB. This is the largest window without scaling. So window scaling is off, or a buffer is fixed to 64 KB in the settings of the program. Remove the fixed buffer size, or raise the limit. Several parallel connections also help.

### Key points

- Acknowledgments are cumulative, and three duplicates cause a fast repeat.
- A gap holds back all later data. This is head-of-line blocking.
- The receive window protects the receiver, and speed is at most window / RTT.
- TCP confirms delivery to the other kernel, not processing by the program.

### Questions

Question: How does TCP detect a lost segment?
Answer: Either the retransmission timer runs out without a confirmation, or three duplicate acknowledgments arrive, which show that later segments were received. The second way is faster. With selective acknowledgment, the sender also knows exactly which parts are missing.

Question: What is the difference between flow control and congestion control?
Answer: Flow control protects the receiver: it announces how much buffer is free. Congestion control protects the network: the sender estimates how much the path can carry. The sender obeys the smaller of the two limits.

Question: Requests to a service always take 40 ms longer than expected. The client writes the header and the body with two calls. What could be the reason?
Answer: Nagle's algorithm holds back the second small write until the first is confirmed, and the receiver delays its confirmation. Send both parts with one write or set TCP_NODELAY.

Question: The client received no error from send. Can it be sure that the server has processed the data?
Answer: No. send only copies the data into the buffer of the local kernel. Even a TCP acknowledgment only shows that it reached the other kernel. Only an answer of the application proves that it was processed.

## Congestion control
In the late 1980s, the young internet nearly stopped working several times. Routers were full, packets were lost, and all senders repeated them, which made it worse. The answer was a rule for every sender: find out how much the network can carry, and slow down when it is full. This is **congestion control**.

### The congestion window

The network does not tell the sender how much is allowed. So the sender keeps its own estimate, the **congestion window** (cwnd). The amount on the way is at most the smaller of cwnd and the receive window. The classic method, known as **Reno**, has these phases:

1. **Slow start.** Begin with a small window, today normally 10 segments. For every confirmation, grow by one segment. That doubles the window each round trip. The name is misleading, because the growth is exponential.
2. **Congestion avoidance.** Above a threshold (ssthresh), grow by only one segment per round trip.
3. **Loss.** With three duplicate ACKs, cut the window in half and go on from there (**fast recovery**). With a timeout, the situation is worse: set the threshold to half and start again with one segment.

Slow growth and fast cuts are called **AIMD**: additive increase, multiplicative decrease. If several connections share a line, this rule leads them to roughly equal shares.

```python
def reno(events, threshold=16, window=1):
    history = []
    for event in events:
        history.append(window)
        if event == "timeout":
            threshold, window = max(window // 2, 2), 1
        elif event == "dup":
            threshold = max(window // 2, 2)
            window = threshold
        elif window < threshold:
            window = min(window * 2, threshold)
        else:
            window += 1
    return history


events = ["ok"] * 7 + ["dup"] + ["ok"] * 4 + ["timeout"] + ["ok"] * 5
for number, size in enumerate(reno(events), start=1):
    print(f"{number:2} {'#' * size} {size}")
```

Output:
```text
 1 # 1
 2 ## 2
 3 #### 4
 4 ######## 8
 5 ################ 16
 6 ################# 17
 7 ################## 18
 8 ################### 19
 9 ######### 9
10 ########## 10
11 ########### 11
12 ############ 12
13 ############# 13
14 # 1
15 ## 2
16 #### 4
17 ###### 6
18 ####### 7
```

You see the doubling up to the threshold, the slow growth, the cut to half at the first loss, and the fall to 1 at the timeout. (The example starts with 1 to show the shape.)

### Why short transfers are slow

A new connection begins with about 10 segments, roughly 14 KB. The next round trip carries 28 KB, then 56 KB. So a page of 100 KB needs about three round trips after the handshake, even on a line of 10 Gbit/s.

```python
def round_trips(size, segment=1460, window=10):
    sent = trips = 0
    while sent < size:
        sent += window * segment
        window *= 2
        trips += 1
    return trips


for kilobytes in (10, 100, 1000, 10_000):
    trips = round_trips(kilobytes * 1000)
    print(f"{kilobytes:>6} KB: {trips} round trips, {trips * 100} ms at 100 ms RTT")
```

Output:
```text
    10 KB: 1 round trips, 100 ms at 100 ms RTT
   100 KB: 3 round trips, 300 ms at 100 ms RTT
  1000 KB: 7 round trips, 700 ms at 100 ms RTT
 10000 KB: 10 round trips, 1000 ms at 100 ms RTT
```

This is a strong reason to reuse connections: an old connection already has a large window. It is also a reason for small pages.

### Newer methods

**CUBIC** is the default in Linux and most other systems. After a loss, it remembers the window at which the loss happened. It grows quickly back toward this point, waits near it, and then carefully tries more. The growth depends on time and not on the round trip, which helps long lines.

**BBR** does not wait for losses. It measures the highest delivery rate and the lowest round trip time and tries to send exactly as much as the path can carry. It is much better on lines with random losses, such as radio. It needs care when it shares a line with others.

| Method | Signal | Strength |
|---|---|---|
| Reno | Loss | Simple, the base of all explanations |
| CUBIC | Loss | Good on fast, long lines |
| BBR | Rate and delay | Good with random loss, keeps queues short |

### Loss is expensive

For loss-based methods, a simple formula estimates the possible speed: rate = 1.22 * MSS / (RTT * sqrt(loss)). With an RTT of 100 ms and a loss of 0.1 percent, that is about 1.22 * 1460 * 8 / (0.1 * 0.0316) = 4.5 Mbit/s, whatever the line can do. So even one lost packet in a thousand is much on a long path.

### Bufferbloat

If a router has very large queues, packets are not dropped but wait. The sender sees no loss and sends more. The queue grows to seconds, and every call and every click becomes slow. This is **bufferbloat**. It is typical for home routers during an upload. The cures are smart queues that drop or mark early (**active queue management** such as CoDel or FQ-CoDel). With **ECN**, a router marks packets when a queue begins to grow, and the sender slows down without any loss.

### Looking at a real connection

```bash
ss -ti dst 203.0.113.10
sysctl net.ipv4.tcp_congestion_control
```

`ss -ti` shows, among other values, `cwnd`, `rtt`, `retrans` and the algorithm. If cwnd is small and retrans grows, the path loses packets. If the data waits in the send queue while cwnd is large, look at the receiver.

> A test with a single short download measures slow start and not the line. Use a transfer of at least ten seconds or several parallel streams.

### Exercise

The window is 24 segments and the threshold is 32. Four round trips pass without a loss, then three duplicate ACKs arrive. Give the window after each round trip and after the loss (Reno).

### Solution

Slow start continues, because 24 is below 32: after the first round trip, 48 would exceed the threshold, so the window becomes 32. Then it grows by one: 33, 34, 35. At the loss, the threshold is 35 // 2 = 17, and the window continues at 17 with slow growth.

### Key points

- The sender estimates the capacity of the network with the congestion window.
- Slow start doubles each round trip. After the threshold, growth is one segment per round trip.
- Duplicate ACKs halve the window, and a timeout starts again from the bottom.
- Reused connections are faster, because their window has already grown.

### Questions

Question: Explain slow start and congestion avoidance.
Answer: In slow start, the congestion window begins small and doubles each round trip, until it reaches a threshold or a loss occurs. In congestion avoidance, it grows by only one segment per round trip. After a loss, the window is reduced and the threshold is set to half of the last window.

Question: Why does TCP react more strongly to a timeout than to three duplicate ACKs?
Answer: Duplicate ACKs show that later segments still arrive, so the network works and only one packet is missing. A timeout means that nothing comes back, which suggests heavy congestion. So the window falls to one segment and not to half.

Question: Why is the second download over the same connection faster than the first?
Answer: The handshakes for TCP and TLS are done, and the congestion window has grown during the first download. A new connection would have to begin again with a small window and needs several round trips to reach full speed.

Question: What is bufferbloat?
Answer: Routers with very large queues keep packets instead of dropping them, so senders get no signal and fill the queue. The bandwidth looks fine, but the delay rises to hundreds of milliseconds or more. Queue management that drops or marks packets early solves it.

## Closing connections, TIME-WAIT and keepalive
Opening a connection takes three messages. Closing it is more complicated, because each direction ends separately. Most problems with sockets in production come from this part.

### Four steps

```text
 side A (closes first)                    side B
   | ---- FIN --------------------------> |   A: FIN-WAIT-1
   | <--- ACK --------------------------- |   A: FIN-WAIT-2, B: CLOSE-WAIT
   |      (B may still send data)         |
   | <--- FIN --------------------------- |   B: LAST-ACK
   | ---- ACK --------------------------> |   A: TIME-WAIT, B: closed
   |      A waits, then it is closed      |
```

A FIN says: "I will send no more." The other direction stays open, so B can finish its answer. This is a **half-closed** connection. Often B has nothing more to send, and its ACK and FIN travel together.

In a program, `close` gives up the socket completely, and `shutdown(SHUT_WR)` closes only the sending direction. The receiver sees the end as a read of zero bytes.

```python
import socket
import threading


def server(listener):
    connection, _ = listener.accept()
    with connection:
        total = 0
        while data := connection.recv(1024):
            total += len(data)
        connection.sendall(f"received {total} bytes".encode())


with socket.create_server(("127.0.0.1", 0)) as listener:
    thread = threading.Thread(target=server, args=(listener,))
    thread.start()
    with socket.create_connection(listener.getsockname()) as client:
        client.sendall(b"x" * 5000)
        client.shutdown(socket.SHUT_WR)
        print(client.recv(1024).decode())
        print("next read:", client.recv(1024))
    thread.join()
```

Output:
```text
received 5000 bytes
next read: b''
```

The server knows that all data has arrived only because the client closed its direction. The client can still read the answer.

### RST: the hard end

A segment with the flag **RST** ends a connection at once. All data that was not read is lost. It appears when

- a SYN reaches a port on which nobody listens,
- data arrives for a connection that the host does not know, for example after a restart,
- a program closes a socket while there is unread data in it,
- a firewall or load balancer ends a connection.

The program sees "connection reset by peer". If it writes to a connection that the other side has closed, the first write often works, and the second one gives "broken pipe".

### TIME-WAIT

The side that closes **first** stays in the state TIME-WAIT for some time, on Linux 60 seconds. There are two reasons:

1. The last ACK can be lost. Then B sends its FIN again, and A must be able to answer.
2. Late packets of the old connection must die out before the same pair of addresses and ports is used again. Otherwise they could land in a new connection.

TIME-WAIT is normal and costs little memory. It becomes a problem for a **client** that opens many short connections to the same target. Each one blocks a local port for 60 seconds.

```python
first, last = 32768, 60999
ports = last - first + 1
print("ports:", ports)
print("new connections per second to one target:", ports // 60)
```

Output:
```text
ports: 28232
new connections per second to one target: 470
```

With the default range of Linux, about 470 new connections per second to one address and port are the limit. Above it, the program gets "cannot assign requested address". The right cure is a **connection pool** that keeps connections open. Other ways are more target addresses, a larger port range, or the setting `net.ipv4.tcp_tw_reuse`, which allows safe reuse for outgoing connections with time stamps.

A **server** has a different problem. After a restart, it cannot bind its port, because old connections are in TIME-WAIT: "address already in use". The option `SO_REUSEADDR` solves this. Nearly all servers set it.

### CLOSE-WAIT is your bug

| Many sockets in | Who is responsible | What to do |
|---|---|---|
| TIME-WAIT | Normal, our side closed first | Reuse connections |
| CLOSE-WAIT | Our program does not close | Fix the program |
| FIN-WAIT-2 | The other side does not close | Usually ends by a timeout |
| SYN-RECEIVED | Clients do not finish the handshake | Slow network or an attack |

TIME-WAIT disappears by itself. CLOSE-WAIT stays until the program closes the socket or ends.

### Dead connections and keepalive

If the other machine loses its power or a NAT forgets the connection, no packet tells you. A read can wait forever. Three protections exist:

- **Timeouts in the application**: for connecting, for reading, and for the whole request. Always set them.
- **TCP keepalive**: after a time without traffic, the kernel sends empty test segments. The default on Linux is two hours, which is too long for most purposes. You can set it for each socket.
- **Heartbeats in the protocol**: small messages of the application, such as ping frames in WebSockets. They prove that the program works, not only the kernel.

### The pool and the closed connection

A typical error: requests fail now and then, but only the first one after a quiet period. The server or a load balancer closes connections after, say, 60 seconds without traffic. The client's pool keeps them for 5 minutes and uses one that is already closed. Set the idle time of the pool **shorter** than that of the other side, and repeat idempotent requests once.

> The side that decides to close first gets the TIME-WAIT. In a system with many short requests, let the clients close, or better, let nobody close and reuse the connection.

### Exercise

A proxy opens a new connection to one backend for each of 900 requests per second. After about 30 seconds, errors appear. Explain the number and give the best solution.

### Solution

The proxy closes first, so each connection blocks one of its 28,232 local ports for 60 seconds. At 900 per second, they are used up after 28,232 / 900 = 31 seconds. The best solution is a pool: with 20 ms per request, 900 * 0.02 = 18 connections are busy on average, so a pool of about 50 is plenty.

### Key points

- Each direction is closed separately with FIN and ACK.
- The side that closes first waits in TIME-WAIT, 60 seconds on Linux.
- Many CLOSE-WAIT sockets mean that your own program forgets to close them.
- Use pools, timeouts and heartbeats, and set the pool's idle time shorter than the server's.

### Questions

Question: What is TIME-WAIT for, and which side has it?
Answer: The side that closes the connection first. It waits so that it can answer if its last acknowledgment is lost, and so that late packets of the old connection cannot appear in a new one with the same addresses and ports. On Linux, it takes 60 seconds.

Question: A client fails with "cannot assign requested address" under load. What is happening?
Answer: It opens many short connections to the same target, and each used local port stays blocked in TIME-WAIT. When all ephemeral ports are used, no new connection is possible. Reuse connections with a pool.

Question: What is the difference between a FIN and a RST?
Answer: A FIN is an orderly end of one direction, and all data sent before is still delivered. A RST ends the connection at once in both directions, and unread data is lost. The program sees the first as the end of the data and the second as an error.

Question: Your service gets random connection errors, but only on the first request after a quiet time. What do you suspect?
Answer: The pool uses a connection that the server, a load balancer or a NAT has already closed for being idle. Make the idle limit of the pool shorter than theirs, send heartbeats, and repeat safe requests once.
