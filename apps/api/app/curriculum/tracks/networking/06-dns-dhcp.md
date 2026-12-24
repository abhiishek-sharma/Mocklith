---
title: DNS and DHCP
level: intermediate
---

## How a name becomes an address
People remember names, and routers need addresses. In the first years of the internet, one file listed all hosts. It could not grow. The **Domain Name System** (DNS) replaced it with a database that is spread over the whole world. Nobody holds all of it, and everybody manages their own part.

### The tree of names

Read a name from right to left: `shop.example.com.` The last dot stands for the **root**. Below it are the **top-level domains** (TLD) such as `com` or `in`. Below them are domains such as `example.com`, and the owner can create any names below that.

```text
              . (root)
         /    |    \
       com   org    in
        |
     example
      /    \
    shop    www
```

A **zone** is a part of the tree that one owner manages. The servers with the official data of a zone are its **authoritative** servers. The parent zone knows only which servers these are. This handing over is a **delegation**.

### Who does what

- The **stub resolver** is a small library in your system. It only asks and waits.
- The **recursive resolver** does the work. Your provider, your company or a public service runs it. It keeps answers in a cache.
- The **authoritative servers** answer only for their own zones.

### The way of a question

1. The browser and the system look in their own caches and in the file `/etc/hosts`.
2. The stub resolver asks the recursive resolver: "What is the address of shop.example.com?" This question is **recursive**: do the whole job for me.
3. If the resolver does not know the answer, it asks a root server. The answer is: "Ask the servers of com."
4. It asks a server of com. The answer is: "Ask the servers of example.com, here are their names and addresses."
5. It asks a server of example.com and gets the address.
6. It stores everything in its cache and answers.

The questions in steps 3 to 5 are **iterative**: each server gives the best hint that it has. This program shows the idea.

```python
ROOT = {"com.": "tld-com"}
SERVERS = {
    "tld-com": {"example.com.": "ns-example"},
    "ns-example": {"shop.example.com.": "203.0.113.10",
                   "www.example.com.": "203.0.113.20"},
}


def resolve(name, cache):
    if name in cache:
        return cache[name], ["cache"]
    steps, zone, server = ["root"], ROOT, None
    while True:
        match = next((n for n in zone if name == n or name.endswith("." + n)), None)
        if match is None:
            return "NXDOMAIN", steps
        server = zone[match]
        if server not in SERVERS:
            cache[name] = server
            return server, steps
        steps.append(server)
        zone = SERVERS[server]


cache = {}
for name in ("shop.example.com.", "shop.example.com.", "nothing.example.com."):
    print(name, *resolve(name, cache))
```

Output:
```text
shop.example.com. 203.0.113.10 ['root', 'tld-com', 'ns-example']
shop.example.com. 203.0.113.10 ['cache']
nothing.example.com. NXDOMAIN ['root', 'tld-com', 'ns-example']
```

The first question needs three servers, and the second comes from the cache. In reality, the resolver also remembers the servers of `com` and `example.com`. So it rarely asks the root.

There are 13 names for root servers, `a` to `m`, but many hundreds of machines behind them, reached with anycast.

### Time to live

Each answer has a **TTL** in seconds. For that long, a resolver may use it without asking again. A long TTL means less load and faster answers. A short one means that changes arrive quickly. "Does not exist" (**NXDOMAIN**) is cached too, for a time that the zone sets. If you test a name before you create it, you may have to wait until the negative answer has expired.

People say that DNS changes "propagate". That is not quite right. Nothing is pushed out. Old answers simply expire in each cache at a different time.

### Transport

DNS uses UDP on port 53 for most questions, because one packet each way is enough. If an answer is too large, the server sets the flag "truncated", and the client asks again over TCP. So a firewall must allow both.

Normal DNS is not encrypted. Everyone on the way can see and change it. **DNS over TLS** (port 853) and **DNS over HTTPS** encrypt the way between your device and the resolver.

### Tools

```bash
dig shop.example.com A                 # full answer of your resolver
dig +short shop.example.com            # only the result
dig @ns1.example.net shop.example.com  # ask one server directly
dig +trace shop.example.com            # follow the way from the root
getent hosts shop.example.com          # as programs see it, with /etc/hosts
```

In the output of `dig`, look at `status` (NOERROR, NXDOMAIN, SERVFAIL), at the number before `IN`, which is the remaining TTL, and at the flag `aa`, which marks an answer from an authoritative server.

> `dig` asks DNS directly and does not read `/etc/hosts`. If `dig` and your program get different results, look into that file, at the local cache and at the search domains in `/etc/resolv.conf`.

### Exercise

A resolver with an empty cache is asked for `api.example.com` and right after that for `blog.example.com`. How many servers does it ask for each? (One question per server is enough.)

### Solution

For the first: root, com, example.com, so three. For the second, it already knows the servers of example.com from the cache, so it asks only one.

### Key points

- DNS is a tree of zones. Each parent delegates to the servers of the child.
- The recursive resolver does the work and caches. Authoritative servers know only their zones.
- The TTL says how long an answer may be cached, and negative answers are cached too.
- DNS uses UDP, and TCP for large answers.

### Questions

Question: Describe what happens when the name shop.example.com is resolved for the first time.
Answer: The system asks its recursive resolver. The resolver asks a root server and is sent to the servers of com. They send it to the authoritative servers of example.com, which return the address. The resolver caches all of it for the given TTL and returns the answer.

Question: What is the difference between a recursive and an iterative query?
Answer: With a recursive query, the server must return the final answer and does all further steps itself. With an iterative query, the server returns the best it knows, often only a hint to other servers. Clients ask resolvers recursively, and resolvers ask authoritative servers iteratively.

Question: Why does DNS mostly use UDP, and when does it use TCP?
Answer: One small question and one small answer do not justify a connection, and a lost packet can simply be asked again. TCP is used when an answer does not fit, for copying whole zones, and for encrypted variants.

Question: You created a new record, but your computer still says that the name does not exist. Why?
Answer: You probably asked for the name before it existed. The resolver cached the negative answer for the time that the zone allows. Ask the authoritative server directly to check the record, and wait or clear the cache.

## DNS records, moves and typical errors
DNS stores more than addresses. Each entry, a **resource record**, has a name, a type, a TTL and data. As a developer, you will create some of them, and you will have to move a service without an outage.

### The record types

| Type | Content | Example |
|---|---|---|
| A | IPv4 address | 203.0.113.10 |
| AAAA | IPv6 address | 2001:db8::10 |
| **CNAME** | Another name | shop.example.com is an alias for lb.example.net |
| MX | Mail server with priority | 10 mail.example.com |
| TXT | Free text | Proofs of ownership, mail rules |
| NS | Name servers of a zone | ns1.example.net |
| SOA | Main facts of the zone | Serial number, negative TTL |
| SRV | Host and port of a service | Used by some protocols |
| PTR | From address to name | Reverse lookup |
| CAA | Who may issue certificates | "example-ca" |

A zone file looks like this:

```text
$TTL 3600
@       IN  SOA ns1.example.net. admin.example.com. 26010501 7200 900 1209600 300
@       IN  NS    ns1.example.net.
@       IN  NS    ns2.example.net.
@       IN  A     203.0.113.10
www     IN  CNAME @
shop    300 IN  A 203.0.113.20
@       IN  MX    10 mail.example.com.
@       IN  TXT   "v=spf1 mx -all"
```

`@` stands for the domain itself. `shop` has its own short TTL of 300 seconds. A name without a dot at the end gets the domain added. A forgotten dot is a common error: `mail.example.com` without it becomes `mail.example.com.example.com`.

### Rules for CNAME

A CNAME says: "Look at that other name for everything." So a name with a CNAME cannot have other records. The top of a domain (`example.com` itself) must have NS and SOA records. So it cannot be a CNAME. Many DNS providers offer a special type for this, called ALIAS or ANAME. Their servers look up the other name and return its address as an A record.

### Mail records

Three TXT records decide whether your mail is trusted:

- **SPF** lists the servers that may send mail for the domain.
- **DKIM** holds a public key. Your mail server signs each message.
- **DMARC** says what a receiver should do if both checks fail.

### Moving a service without an outage

A shop must move from an old server to a new one. The record has a TTL of 24 hours.

1. Two days before: lower the TTL to 300 seconds. Wait until the **old** TTL of 24 hours is over, so that no cache still holds the long value.
2. Test the new server with its address, before the name points there: `curl --resolve shop.example.com:443:198.51.100.20 https://shop.example.com/`.
3. Change the record.
4. Keep the old server running until its traffic stops. Some clients ignore the TTL or keep connections open.
5. Raise the TTL again.

How long can a wrong answer survive? This model shows the worst case.

```python
def last_old_answer(ttl_changed_at, change_at, old_ttl, new_ttl):
    with_old_ttl = ttl_changed_at + old_ttl
    with_new_ttl = change_at + new_ttl
    return max(with_old_ttl, with_new_ttl) - change_at


DAY = 86_400
print("no preparation:   ", last_old_answer(0, 0, DAY, DAY), "s")
print("lowered 1 h before:", last_old_answer(0, 3600, DAY, 300), "s")
print("lowered 2 d before:", last_old_answer(0, 2 * DAY, DAY, 300), "s")
```

Output:
```text
no preparation:    86400 s
lowered 1 h before: 82800 s
lowered 2 d before: 300 s
```

Lowering the TTL one hour before the move helps little, because caches may still hold the answer with the old TTL.

### DNS for load and failure

If a name has several A records, the resolver returns all of them, often in changing order. Clients spread over the servers. This is **DNS round robin**. It is simple, but DNS does not know whether a server works, and the spread is rough. Better services check the servers and return only healthy ones, or choose by the place or the delay of the user.

### Typical errors

| Result | Meaning | Look at |
|---|---|---|
| NXDOMAIN | The name does not exist | Spelling, missing record, search domain |
| NOERROR without answer | The name exists, but not this type | For example, an AAAA record is missing |
| SERVFAIL | The resolver could not finish | Broken delegation, DNSSEC error, dead servers |
| REFUSED | The server does not answer you | Wrong server, access rules |
| Timeout | No answer | Firewall, wrong resolver address |

### DNSSEC

A resolver cannot see whether an answer was forged. **DNSSEC** adds signatures. Each zone signs its records, and the parent signs the key of the child, up to the root. So a resolver can check that an answer is real. DNSSEC does not encrypt anything. If you change the servers of a domain and forget the old keys in the parent zone, checking resolvers answer SERVFAIL, and the site is gone for their users.

### DNS inside clusters

Container platforms run their own DNS, so that services find each other by name. The short name `orders` works because the system adds search domains. A side effect: for an outside name such as `api.example.com`, the resolver may first try several names with the added domains. Each request then causes several useless questions. A dot at the end (`api.example.com.`) avoids it.

> Programs may cache addresses on their own. Some runtimes keep a resolved address much longer than the TTL, and a connection pool keeps old connections anyway. After a move, restart or refresh such clients.

### Exercise

`dig www.example.com` returns a CNAME to `site.example.net` and nothing more. The browser says that the site cannot be found. What is wrong, and how do you check it?

### Solution

The alias exists, but its target has no address. Ask for it directly: `dig site.example.net A`. If the status is NXDOMAIN or there is no answer, the service behind the alias was removed or the name is misspelled. Create the A record or correct the CNAME. This state is also a risk: if somebody else can register the target name, they control your site (**subdomain takeover**).

### Key points

- A and AAAA give addresses, CNAME an alias, MX mail servers, TXT proofs and mail rules.
- A name with a CNAME cannot have other records, so the top of a domain cannot be one.
- Lower the TTL at least one old TTL before a move.
- NXDOMAIN, an empty answer and SERVFAIL have different causes.

### Questions

Question: Why can the top of a domain not be a CNAME?
Answer: A CNAME stands alone at its name, but the top of a zone must have NS and SOA records. Many providers solve this with an ALIAS type, for which the server looks up the target itself and returns normal address records.

Question: You move a website next week, and its record has a TTL of 24 hours. What do you do, and when?
Answer: Lower the TTL to a few minutes at least 24 hours before the move, so that all old cached answers have expired by then. Test the new server, change the record, and keep the old server running until its traffic has ended. Then raise the TTL again.

Question: What is the difference between NXDOMAIN and SERVFAIL?
Answer: NXDOMAIN is a clear answer: this name does not exist. SERVFAIL means that the resolver could not get a valid answer, for example because the authoritative servers do not respond or a DNSSEC check failed. The first points to a missing record, the second to a broken zone.

Question: What are the limits of DNS round robin as a load balancer?
Answer: DNS does not notice when a server fails, so clients still get its address. Caches make the distribution uneven, and changes take as long as the TTL. It is fine for spreading load over several real load balancers but does not replace them.

## DHCP: getting an address
A phone joins a Wi-Fi network and works a second later. Nobody typed in an address. The device needs at least four things: an IP address, the mask, the default gateway and a DNS server. **DHCP** (Dynamic Host Configuration Protocol) provides them.

### Four messages

The client has no address yet and does not know the server. So it begins with a broadcast. The usual memory aid is **DORA**.

| Step | Message | Sender | Content |
|---|---|---|---|
| 1 | **Discover** | Client, broadcast from 0.0.0.0 | Is there a DHCP server? |
| 2 | **Offer** | Server | You could have 192.168.1.50 |
| 3 | **Request** | Client, broadcast | I take 192.168.1.50 from server X |
| 4 | **Acknowledge** | Server | It is yours for 24 hours, here is the rest |

Why is step 3 a broadcast too? There may be several servers. All of them hear which offer the client took, and the others can give their offered address to someone else. DHCP uses UDP, port 67 on the server and 68 on the client.

### The lease

The address is only lent, for the **lease time**. After half of the time, the client asks its server directly to extend it. If there is no answer, it asks all servers by broadcast after 87.5 percent. If the lease ends without an answer, the client must give up the address.

```python
class DhcpServer:
    def __init__(self, first, last, lease, reserved=()):
        self.pool = [f"192.168.1.{n}" for n in range(first, last + 1)]
        self.lease, self.reserved, self.leases = lease, dict(reserved), {}

    def request(self, mac, now):
        self.leases = {m: (ip, end) for m, (ip, end) in self.leases.items()
                       if end > now}
        if mac in self.reserved:
            address = self.reserved[mac]
        elif mac in self.leases:
            address = self.leases[mac][0]
        else:
            used = {ip for ip, _ in self.leases.values()}
            used |= set(self.reserved.values())
            address = next((ip for ip in self.pool if ip not in used), None)
        if address:
            self.leases[mac] = (address, now + self.lease)
        return address


server = DhcpServer(50, 52, lease=100, reserved={"printer": "192.168.1.50"})
print(server.request("laptop", now=0), server.request("phone", now=10))
print("pool full:", server.request("tablet", now=20))
print("printer:", server.request("printer", now=30))
print("laptop again:", server.request("laptop", now=50))
print("tablet, phone gone:", server.request("tablet", now=120))
```

Output:
```text
192.168.1.51 192.168.1.52
pool full: None
printer: 192.168.1.50
laptop again: 192.168.1.51
tablet, phone gone: 192.168.1.52
```

The laptop extended its lease and kept its address. The phone did not, so the tablet got its address after the lease ended.

### Choosing the lease time

- A **long** lease (days) means less traffic, and devices keep working for a while if the server fails. It fits offices with fixed devices.
- A **short** lease (an hour) fits guest networks, where many devices come and go. With long leases, the pool would be full of devices that left long ago.

### Reservations and fixed addresses

Servers and printers need addresses that do not change. You can type them in on the device, or better make a **reservation**: the DHCP server always gives the same address to a certain MAC address. Then all addresses are managed in one place. If you do type in addresses, choose them outside of the pool. Otherwise two devices can get the same one.

### Across routers: the relay

Broadcasts end at a router. You do not want a DHCP server in each subnet, so the router works as a **relay**. It receives the broadcast, adds the address of its own interface, and sends the message directly to the central server. The server sees from this address which subnet the client is in and chooses the right pool.

### Options

Besides the address, DHCP can deliver many options: the mask, the gateway, DNS servers, the domain name, time servers, and for machines that start over the network, the name of a boot file.

### When it does not work

1. The device has an address from 169.254.0.0/16. So no server answered. Check the cable, Wi-Fi, the VLAN, the relay and whether the pool is full.
2. The device has an address from a strange range or a wrong gateway. Then a second DHCP server is probably in the network, often a home router that someone plugged in. This is a **rogue DHCP server**. An attacker can do the same on purpose, name itself as the gateway and read the traffic. Good switches allow server messages only from known ports (**DHCP snooping**).
3. Everything is right except DNS. Look at the resolver in the options.

```bash
ip addr show eth0                      # address and remaining lifetime
sudo dhclient -v -r eth0               # give the address back
sudo dhclient -v eth0                  # ask again and show the messages
sudo tcpdump -ni eth0 port 67 or port 68
```

Many Linux systems use NetworkManager or systemd-networkd instead of dhclient. Then `nmcli device show eth0` or `networkctl status eth0` shows the lease.

In the cloud, DHCP works in the background too. The virtual network answers each machine with the address that you gave it in the configuration. So never set such an address by hand inside the machine.

> If two devices report "address conflict", one of them usually has a typed-in address from the DHCP pool. Move it out of the pool or make a reservation.

### Exercise

A cafe has a /24 network and a lease time of 7 days. About 150 guests come each day. After two days, new guests get no address. Explain it and give two solutions.

### Solution

Each guest blocks an address for 7 days, although they leave after an hour. After two days, 300 addresses would be needed, but fewer than 254 exist. Phones with random MAC addresses make it worse, since they can appear as new devices. Lower the lease time to one or two hours, or use a larger network such as a /22 with 1022 hosts. The first solution alone is enough here.

### Key points

- DHCP gives a device its address, mask, gateway and DNS servers.
- The steps are discover, offer, request and acknowledge.
- Addresses are lent for the lease time, and clients extend it after half of the time.
- A relay forwards DHCP across routers, and snooping blocks false servers.

### Questions

Question: Explain the DHCP process.
Answer: The client sends a discover broadcast. Servers answer with an offer. The client requests one offer, again by broadcast, so that other servers know its choice. The chosen server confirms with an acknowledge message that contains the lease time, the mask, the gateway and the DNS servers.

Question: How can one DHCP server serve clients in twenty different subnets?
Answer: The router of each subnet works as a relay. It receives the broadcast and sends it as a normal packet to the server, with the address of its interface in that subnet. The server uses this address to choose the right pool.

Question: Some users suddenly get addresses from a strange range and no internet access. What do you suspect?
Answer: A second DHCP server in the network, often a private router that someone connected. Its offers arrive first for some clients. Find its MAC address in a capture, trace it on the switch and unplug it. DHCP snooping on the switches prevents it.

Question: What happens to a device if the DHCP server fails?
Answer: Nothing at first. It keeps its address until the lease ends and tries to extend it from half of the time on. New devices get no address at once. A second server with a shared or split pool removes this risk.
