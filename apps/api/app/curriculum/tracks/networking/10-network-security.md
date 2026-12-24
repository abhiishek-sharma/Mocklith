---
title: Network attacks and defenses
level: advanced
---

## Attacks on the path: spoofing, scanning and the middle
The protocols of the internet were built in a time when all participants trusted each other. ARP, DNS and IP believe what they are told. This lesson explains the main attacks on the way between two machines. The goal is to recognize and stop them. Test such things only in networks that belong to you or with written permission.

### What an attacker wants

Three goals help you to sort attacks, called the **CIA triad**:

- **Confidentiality**: reading what is not meant for them.
- **Integrity**: changing data without being noticed.
- **Availability**: stopping a service.

The position of the attacker matters. Somebody **outside** can only send packets. Somebody **on the path**, for example in the same Wi-Fi or on a router, can also read, change and drop them.

### Man in the middle

The attacker stands between two parties and passes the traffic on. Both think that they talk directly to each other. There are many ways to get there:

| Method | How it works | Main defense |
|---|---|---|
| ARP spoofing | False answers in the local network | ARP inspection, separate networks |
| False DHCP server | Gives itself as gateway or DNS server | DHCP snooping |
| False Wi-Fi | An access point with a known name | WPA enterprise, TLS |
| DNS spoofing | A false address for a name | DNSSEC, encrypted DNS, TLS |
| BGP hijack | False route announcements | RPKI, filters |

Look at the last column: **TLS** helps in all cases. The attacker can reach the position in the middle, but cannot show a valid certificate for the name. The user sees a warning, and programs stop. The attack works only if someone ignores the warning, if the check is off, or if the first connection is made without TLS. **HSTS** closes this last gap.

### DNS cache poisoning

An attacker asks a resolver for a name and at once sends many false answers. If one of them arrives before the real one and fits, the resolver stores the false address and gives it to all users. To fit, the answer must have the right transaction number (16 bits) and the right port. With a fixed port, 65,536 possibilities are too few. So resolvers use random source ports.

```python
def chance(tries, possibilities):
    return 1 - (1 - 1 / possibilities) ** tries


tries = 50_000
print(f"fixed port:  {chance(tries, 2**16):.1%}")
print(f"random port: {chance(tries, 2**16 * 60_000):.4%}")
```

Output:
```text
fixed port:  53.4%
random port: 0.0013%
```

This is for one race with 50,000 false answers. Random ports turn a likely success into a very rare one. DNSSEC goes further, because a false answer has no valid signature.

### False source addresses

With **IP spoofing**, the sender writes a false source address into the packet. The answers then go to somebody else. So a complete TCP connection is practically impossible this way, because the attacker does not see the random start number of the server. But for attacks with UDP and for floods, it is enough. Providers should drop packets from their customers that do not carry an address of the customer (**ingress filtering**). Not all do.

This is also why an access rule that trusts only an IP address is weak for UDP, and why it should never be the only protection for TCP either.

### Scanning

Before an attack, someone looks for open doors. A **port scan** tries many ports. An open port answers a SYN with SYN + ACK, a closed one with RST, and a filtered one not at all.

```bash
nmap -sT -p 1-1000 192.0.2.10       # only against your own machines
nmap -sV -p 22,80,443 192.0.2.10    # which programs and versions answer
ss -tlnp                            # the same question from inside
```

Every public address is scanned all the time, by good and by bad people. A new server is usually found within minutes to hours. So a database without a password is not safe "because nobody knows the address". Scan yourself regularly from outside and compare the result with what you expect.

### Listening and replay

On a shared medium, or after a successful attack in the middle, an attacker can record traffic. Encryption makes the content useless. But a recorded message can perhaps be sent **again**. If "transfer 100" is valid twice, encryption did not help. Protocols protect themselves with numbers that are used only once (**nonces**), with time stamps, and with fresh keys. TLS does this inside a connection.

### Hardening a server

1. Close everything that need not be open. Bind internal services to internal addresses.
2. SSH: keys and no passwords, no root login, access only from a VPN or a jump host.
3. Encrypt inside the network too, and check certificates.
4. Update the system and the devices. Routers and cameras are often forgotten and are popular targets.
5. Collect logs in another place, so that an attacker cannot delete them.
6. Divide the network, so that one taken-over device does not reach all.

> Moving SSH to another port reduces the noise in the log. It is not a protection, because a scan finds the port in seconds. Do it if you like, but do not count on it.

### Exercise

In a cafe, a user opens `http://shop.example.com` by typing `shop.example.com`. The site redirects to HTTPS. An attacker controls the Wi-Fi. What can the attacker do, and which header protects the next visit?

### Solution

The first request goes without encryption, so the attacker can answer it. They can keep the user on HTTP and pass the requests to the real site over HTTPS (**SSL stripping**). The user sees the right content without a lock and types in the password. The header `Strict-Transport-Security` makes the browser use only HTTPS on later visits. For the very first visit, the site must be on the preload list of the browsers.

### Key points

- ARP, DHCP, DNS and BGP trust what they hear, so an attacker can get into the middle.
- TLS with a strict certificate check makes this position nearly worthless.
- Random ports and DNSSEC protect resolvers against false answers.
- Every public address is scanned, so an unknown address protects nothing.

### Questions

Question: What is a man-in-the-middle attack, and how does TLS stop it?
Answer: The attacker passes on the traffic between two parties and can read or change it. With TLS, the server must prove with a certificate and a signature that it owns the name. The attacker cannot do that, so the client reports an error and does not send data.

Question: Why do DNS resolvers use random source ports?
Answer: An attacker who sends false answers must guess the transaction number and the port. With only 16 bits of number, this succeeds quickly. A random port adds about 16 more bits, so guessing in the short time before the real answer is hardly possible.

Question: Can an attacker open a TCP connection with a forged source address?
Answer: Practically not. The SYN + ACK goes to the forged address, so the attacker does not see the server's random sequence number and cannot confirm it. Forged addresses are used for floods and for UDP, where no handshake exists.

Question: Is it safe to run an internal tool without a password, because its address is secret?
Answer: No. The whole IPv4 space is scanned within hours, and names appear in certificate logs. Put it behind a VPN or a login, and let it listen only on an internal address.

## Denial of service and how to survive it
A **denial-of-service** attack (DoS) does not steal anything. It makes a service unusable. If the traffic comes from many thousands of taken-over devices (a **botnet**), it is a **distributed** attack (DDoS). Sometimes there is no attacker at all: a mistake in your own app that repeats requests without a pause has the same effect.

### Three kinds

| Kind | Uses up | Example | Measured in |
|---|---|---|---|
| **Volume** | The line | UDP amplification | Bits per second |
| **Protocol** | Tables and state | SYN flood | Packets per second |
| **Application** | Processor, database | Many expensive searches | Requests per second |

The third kind is the hardest to recognize, because each request looks normal, and the numbers can be small.

### SYN flood

The attacker sends many SYN packets with false addresses. For each, the server stores a half-open connection and waits for the last step, which never comes. When the queue is full, real clients are rejected.

The answer is **SYN cookies**. When the queue is full, the server stores nothing. It calculates its start number from the addresses, the ports, the time and a secret, and sends it in the SYN + ACK. If a real client answers, the acknowledgment contains this number plus 1. The server calculates it again and sees that it is genuine.

```python
import hashlib

SECRET = b"changes at every start"


def cookie(client, port, minute):
    data = f"{client}|{port}|{minute}".encode()
    return int.from_bytes(hashlib.sha256(SECRET + data).digest()[:4], "big")


def finish(client, port, minute, ack):
    recent = (minute, minute - 1)
    return any(ack == (cookie(client, port, m) + 1) % 2**32 for m in recent)


sent = cookie("198.51.100.7", 50000, minute=12)
print("real client: ", finish("198.51.100.7", 50000, 12, (sent + 1) % 2**32))
print("one min later:", finish("198.51.100.7", 50000, 13, (sent + 1) % 2**32))
print("guessed ack: ", finish("198.51.100.7", 50000, 12, 123456789))
```

Output:
```text
real client:  True
one min later: True
guessed ack:  False
```

The server needs no memory for the unfinished connection. On Linux, this is on by default (`net.ipv4.tcp_syncookies`). Real cookies also have to store the segment size in the number, and some options are lost.

### Amplification

The attacker sends a small UDP question to an open server and writes the address of the **victim** as the source. The server sends its much larger answer to the victim. With a factor of 50, a line of 1 Gbit/s becomes an attack of 50 Gbit/s. Open DNS resolvers, old time servers and memory caches without protection have been misused this way.

So your own duty is: do not run open UDP services, limit answers per client, and never expose a cache to the internet.

### Slow attacks

**Slowloris** opens many connections and sends the headers one byte at a time. A server with a fixed number of threads is soon busy with waiting. Limits for the time of the whole request and a proxy with an event loop in front stop this.

### Limiting requests

Against the third kind, and against mistakes of honest clients, **rate limits** help. The usual method is the **token bucket**. A bucket holds up to n tokens and is refilled at a steady rate. Each request takes one. If the bucket is empty, the request is rejected with 429. So short bursts are allowed, but the average is limited.

```python
class TokenBucket:
    def __init__(self, rate, size):
        self.rate, self.size, self.tokens, self.last = rate, size, size, 0.0

    def allow(self, now):
        refill = (now - self.last) * self.rate
        self.tokens = min(self.size, self.tokens + refill)
        self.last = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True


bucket = TokenBucket(rate=2, size=5)
burst = [bucket.allow(0.0) for _ in range(8)]
later = [bucket.allow(1.0) for _ in range(4)]
print("burst:", burst.count(True), "of 8 allowed")
print("one second later:", later.count(True), "of 4 allowed")
```

Output:
```text
burst: 5 of 8 allowed
one second later: 2 of 4 allowed
```

Count by user or key where possible, and by address only for unknown clients. A whole office can share one address.

### Defense in layers

1. **Capacity and distance.** A large attack fills your line before it reaches your firewall. Only somebody with a larger network can absorb it: your provider or a CDN with protection, spread by anycast. Hide the real address of your origin, or the attacker goes around the CDN.
2. **Drop early and cheaply.** Throw packets away as near to the source and as low in the layers as possible.
3. **Make requests cheap.** Caches, limits on page size and search length, time limits in the database.
4. **Shed load.** When you are overloaded, reject some requests quickly with 503 and serve the rest well. A server that accepts everything serves nobody.
5. **Protect the core.** Separate resources for important functions, so that a flood on the search does not stop the payment.

### During an attack

First find out which kind it is: is the line full, is the connection table full, or is the application busy? Then switch on the prepared measures of your provider, block patterns that are clear, and turn off expensive functions for a while. Tell your users what is going on. Keep records for later. All of this works only if you have practiced it and know whom to call.

> A flood can cover another attack. While everyone looks at the traffic, check whether logins, exports or changes in the administration look strange.

### Exercise

Your API gets 30 times more requests than usual. The line is at 20 percent, but the database is at 100 percent. All requests go to `/search?q=...` with random words, from 4,000 addresses. Which kind is this, and what are your first three measures?

### Solution

It is an attack on the application. Caching does not help, because every word is different. (1) Limit `/search` per address and for unknown users in total, and answer with 429. (2) Give searches a short time limit and a small, separate pool of database connections, so that the other functions work again. (3) Demand a sign-in or a check for people for searches until it is over, and block the pattern at the CDN if the requests have something in common, such as the same strange header.

### Key points

- Attacks use up the line, the connection state or the application.
- SYN cookies avoid storing half-open connections.
- UDP services with large answers can be misused as amplifiers.
- Rate limits, cheap requests, load shedding and a strong provider work together.

### Questions

Question: What is a SYN flood, and how do SYN cookies help?
Answer: The attacker sends many SYN packets and never finishes the handshake, so the queue for half-open connections fills up. With SYN cookies, the server stores nothing and puts a calculated check value into its sequence number. Only a real client can return it, and then the connection is created.

Question: What is an amplification attack?
Answer: The attacker sends small UDP requests with the forged address of the victim to servers that give large answers. The answers flood the victim. Servers must not answer everybody with large data, and providers should block forged source addresses.

Question: Why can a firewall in your own data center not stop a very large volume attack?
Answer: The packets have already used up the line before they reach the firewall. They must be stopped earlier, at the provider or in a large distributed network with more capacity than the attack.

Question: Explain the token bucket and why it is better than a fixed limit per second.
Answer: Tokens are added at a constant rate up to a maximum, and each request takes one. A client that was quiet can send a short burst, which real pages do, while the long-term average stays limited. A fixed counter rejects harmless bursts and allows double the amount at the border of two seconds.
