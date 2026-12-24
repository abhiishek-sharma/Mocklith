---
title: IP addresses and subnets
level: basic
---

## IPv4 addresses, masks and the IP header
An IP address must do two things: name one host, and help routers find it without a list of all hosts in the world. The solution is to split the address into two parts, like a phone number with an area code. The front part names the network, and the rest names the host.

### 32 bits in four numbers

An IPv4 address has 32 bits. We write them as four numbers from 0 to 255, one for each byte. The **prefix length**, such as `/24`, says how many bits from the left belong to the network. The older way to write the same thing is a **subnet mask**: ones for the network part and zeros for the host part. `/24` is 255.255.255.0.

```text
 address   192.168.10.77    11000000.10101000.00001010.01001101
 mask /24  255.255.255.0    11111111.11111111.11111111.00000000
 network   192.168.10.0     11000000.10101000.00001010.00000000
 host part            77                               01001101
```

The computer finds the network with the bit operation AND between the address and the mask. Two hosts are in the same network if the result is the same for both.

```python
def to_number(address):
    a, b, c, d = map(int, address.split("."))
    return a << 24 | b << 16 | c << 8 | d


def to_text(number):
    return ".".join(str(number >> shift & 255) for shift in (24, 16, 8, 0))


def mask(prefix):
    return (0xFFFFFFFF << (32 - prefix)) & 0xFFFFFFFF


def network(address, prefix):
    return to_text(to_number(address) & mask(prefix))


print(to_text(mask(24)), to_text(mask(20)), to_text(mask(26)))
print(network("192.168.10.77", 24), network("172.16.45.200", 20))
print(network("10.0.1.9", 23) == network("10.0.0.200", 23))
```

Output:
```text
255.255.255.0 255.255.240.0 255.255.255.192
192.168.10.0 172.16.32.0
True
```

The last line shows that 10.0.1.9/23 and 10.0.0.200/23 are neighbors, although the third number differs. Do not judge by the look of an address. Use the prefix.

### Special addresses in each network

In every normal subnet, two addresses cannot be used for hosts:

- The **network address** has only zeros in the host part. It names the network itself.
- The **broadcast address** has only ones in the host part. It reaches all hosts of the subnet.

So a `/24` has 256 addresses and 254 usable ones. The router usually gets the first usable address, but that is only a habit.

### Special ranges

| Range | Use |
|---|---|
| 10.0.0.0/8 | Private |
| 172.16.0.0/12 | Private, from 172.16.0.0 to 172.31.255.255 |
| 192.168.0.0/16 | Private |
| 127.0.0.0/8 | Loopback: this machine itself, usually 127.0.0.1 |
| 169.254.0.0/16 | Link local: the host chose it because DHCP failed |
| 100.64.0.0/10 | Shared by providers for large NAT |
| 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 | Only for examples in documents |
| 224.0.0.0/4 | Multicast |
| 0.0.0.0/0 | "All addresses", used for the default route |

**Private** addresses can be used by everybody inside their own network. Routers on the internet do not forward them. A later lesson shows how NAT connects such networks to the internet.

A server that listens on 127.0.0.1 can be reached only from the same machine. If it listens on 0.0.0.0, it accepts connections on all its addresses. A very common problem in containers and on servers is a program that listens only on 127.0.0.1.

### Classes, only as history

Before 1993, the first bits of the address fixed the size: class A (/8), class B (/16) and class C (/24). A company with 300 hosts needed a class B and wasted 65,000 addresses. **CIDR** (classless inter-domain routing) replaced this with any prefix length. People still say "a class C" when they mean a /24.

### The IPv4 header

The header has 20 bytes, or more if options are used.

| Field | Meaning |
|---|---|
| Version, header length | 4, and the length in units of 4 bytes |
| DSCP and ECN | Priority class, and a mark for congestion |
| Total length | Header and data, at most 65,535 bytes |
| Identification, flags, offset | For splitting packets into fragments |
| **TTL** (time to live) | Lowered by each router. At 0, the packet is dropped |
| Protocol | 1 is ICMP, 6 is TCP, 17 is UDP |
| Header checksum | Protects only the header |
| Source and target address | 4 bytes each |

The TTL stops packets from circling forever when routes are wrong. Usual start values are 64 and 128.

```python
import socket
import struct

raw = bytes.fromhex("450000341c464000400600000a000005cb00710a")
fields = struct.unpack("!BBHHHBBH4s4s", raw)
print("version", fields[0] >> 4, "header bytes", (fields[0] & 15) * 4)
print("total length", fields[2], "ttl", fields[5], "protocol", fields[6])
print("do not fragment:", bool(fields[4] & 0x4000))
print(socket.inet_ntoa(fields[8]), "->", socket.inet_ntoa(fields[9]))
```

Output:
```text
version 4 header bytes 20
total length 52 ttl 64 protocol 6
do not fragment: True
10.0.0.5 -> 203.0.113.10
```

> An address such as 169.254.17.3 on a laptop is a clue. The device asked for an address with DHCP and got no answer, so it chose one by itself. Look at the DHCP server, the cable or the VLAN.

### Exercise

Are 172.20.14.5 and 172.20.17.9 in the same network with the mask 255.255.240.0? What is the prefix length?

### Solution

240 is 11110000 in binary, so the mask has 8 + 8 + 4 = 20 ones: /20. In the third byte, the blocks have a size of 256 - 240 = 16. 14 lies in the block 0 to 15, and 17 in the block 16 to 31. So the networks are 172.20.0.0 and 172.20.16.0, and the hosts are not in the same network. They need a router.

### Key points

- The prefix length says how many bits name the network. The rest names the host.
- Address AND mask gives the network.
- The first address of a subnet names the network, and the last one is the broadcast address.
- 10/8, 172.16/12 and 192.168/16 are private and are not routed on the internet.

### Questions

Question: How does a host decide whether a target is in its own network?
Answer: It combines the target address and its own mask with AND and compares the result with its own network. If both are equal, it sends directly and uses ARP for the target. If not, it sends the packet to its default gateway.

Question: What does it mean if a computer has an address that starts with 169.254?
Answer: It did not get an answer from a DHCP server and chose a link-local address itself. It can talk only to neighbors on the same link. The cause is usually the DHCP server, the cable, Wi-Fi or a wrong VLAN.

Question: A service listens on 127.0.0.1:8080. Why can other machines not reach it, and what do you change?
Answer: The loopback address exists only inside the machine, so packets from outside never arrive there. Let the service listen on the address of the network card or on 0.0.0.0, and protect it with a firewall if needed.

Question: What is the time to live field for?
Answer: Each router lowers it by one and drops the packet at zero. So a packet cannot circle forever if the routes contain a loop. traceroute uses the same field to find the routers on a path.

## Subnetting by hand
You get a block of addresses and must divide it, or you see an address and must find its network. Interviewers like this task, because it shows whether you understand the binary part. With one trick, you can do it in your head.

### The table to remember

| Prefix | Last byte of the mask | Addresses | Usable hosts |
|---|---|---|---|
| /24 | 0 | 256 | 254 |
| /25 | 128 | 128 | 126 |
| /26 | 192 | 64 | 62 |
| /27 | 224 | 32 | 30 |
| /28 | 240 | 16 | 14 |
| /29 | 248 | 8 | 6 |
| /30 | 252 | 4 | 2 |
| /31 | 254 | 2 | 2 (special rule for links between two routers) |
| /32 | 255 | 1 | One single host |

The number of addresses is 2^(32 - prefix). Each step to a shorter prefix doubles it: /23 has 512, /22 has 1024, /16 has 65,536.

### The block size method

1. Find the byte in which the prefix ends. /1 to /8 end in the first byte, /9 to /16 in the second, /17 to /24 in the third, /25 to /32 in the fourth.
2. Block size = 2^(8 - bits used in this byte). It is also 256 minus the mask byte.
3. Networks start at multiples of the block size. Find the largest multiple that is not above your number.
4. Everything after this byte is 0 for the network and 255 for the broadcast address.

**Example 1: 192.168.5.130/26.** The prefix ends in the fourth byte. 26 - 24 = 2 bits, so the block size is 2^6 = 64. The networks start at 0, 64, 128, 192. 130 is in the block that starts at 128. Network: 192.168.5.128. The next network is 192, so the broadcast address is 192.168.5.191. Hosts: .129 to .190.

**Example 2: 10.50.77.9/20.** The prefix ends in the third byte. 20 - 16 = 4 bits, block size 2^4 = 16. The multiples of 16 are 64 and 80. 77 is in the block that starts at 64. Network: 10.50.64.0. Broadcast: 10.50.79.255. Hosts: 10.50.64.1 to 10.50.79.254, which are 4094.

**Example 3: 172.31.200.1/13.** The prefix ends in the second byte. 13 - 8 = 5 bits, block size 8. 31 is in the block 24 to 31. Network: 172.24.0.0. Broadcast: 172.31.255.255.

**Example 4: 203.0.113.77/29.** Block size 8. 77 is in the block 72 to 79. Network .72, broadcast .79, hosts .73 to .78.

Check the results with a small program. It uses the same method.

```python
import ipaddress


def describe(text):
    prefix = int(text.split("/")[1])
    parts = [int(p) for p in text.split("/")[0].split(".")]
    index = (prefix - 1) // 8
    block = 2 ** (8 * (index + 1) - prefix)
    start = parts[index] // block * block
    first = parts[:index] + [start] + [0] * (3 - index)
    last = parts[:index] + [start + block - 1] + [255] * (3 - index)
    return block, ".".join(map(str, first)), ".".join(map(str, last))


for text in ("192.168.5.130/26", "10.50.77.9/20", "172.31.200.1/13",
             "203.0.113.77/29"):
    block, first, last = describe(text)
    network = ipaddress.ip_interface(text).network
    assert (first, last) == (str(network[0]), str(network[-1]))
    print(f"{text:17} block {block:2}  {first} to {last}")
```

Output:
```text
192.168.5.130/26  block 64  192.168.5.128 to 192.168.5.191
10.50.77.9/20     block 16  10.50.64.0 to 10.50.79.255
172.31.200.1/13   block  8  172.24.0.0 to 172.31.255.255
203.0.113.77/29   block  8  203.0.113.72 to 203.0.113.79
```

### From the number of hosts to the prefix

You need a subnet for 100 hosts. Find the smallest power of two that is at least 100 + 2: 128 = 2^7. So 7 host bits, and 32 - 7 = 25: a /25. For 126 hosts, /25 is still enough. For 127 hosts, you need a /24.

### From the number of subnets to the prefix

A /24 must be split into 6 equal parts. The next power of two is 8 = 2^3, so take 3 bits: /27. You get 8 subnets with 30 hosts each: .0, .32, .64, .96, .128, .160, .192, .224.

### Common mistakes

- Forgetting the two reserved addresses.
- Using the block size in the wrong byte.
- Thinking that an address that ends in .0 or .255 can never be a host. In 10.0.0.0/23, both 10.0.0.255 and 10.0.1.0 are normal hosts.
- Starting a network at a place that is not a multiple of its size. 192.168.1.32/26 is not a valid network, because 32 is not a multiple of 64.

> Cloud providers reserve more than two addresses in each subnet, often five in total. So a /28 there gives fewer hosts than the 14 of the table. Check this before you plan very small subnets.

### Exercise

Find the network, the broadcast address and the number of usable hosts: (a) 192.168.44.200/28, (b) 10.9.130.4/18, (c) 172.16.99.250/22. Then: which prefix do you need for 500 hosts?

### Solution

(a) Block size 16. 200 is in 192 to 207. Network 192.168.44.192, broadcast .207, 14 hosts.

(b) 18 - 16 = 2 bits in the third byte, block size 64. 130 is in 128 to 191. Network 10.9.128.0, broadcast 10.9.191.255. 2^14 - 2 = 16,382 hosts.

(c) 22 - 16 = 6 bits, block size 4. 99 is in 96 to 99. Network 172.16.96.0, broadcast 172.16.99.255. 2^10 - 2 = 1022 hosts.

For 500 hosts, 512 - 2 = 510 is enough, so 9 host bits and a /23.

### Key points

- Number of addresses = 2^(32 - prefix), and usable hosts are two fewer.
- Block size = 256 - mask byte, and networks start at its multiples.
- For n hosts, find the smallest power of two that is at least n + 2.
- An address that ends in .0 or .255 can be a normal host in networks larger than /24.

### Questions

Question: Find the network, first host, last host and broadcast address of 192.168.1.100/27.
Answer: The block size is 32, and 100 lies between 96 and 127. The network is 192.168.1.96, the hosts go from .97 to .126, and the broadcast address is .127.

Question: How many usable hosts does a /22 have?
Answer: 32 - 22 = 10 host bits, so 1024 addresses. Without the network and broadcast addresses, 1022 are usable.

Question: Is 10.0.1.255 always a broadcast address?
Answer: No. It depends on the prefix. In 10.0.1.0/24 it is, but in 10.0.0.0/22 it is a normal host address, because the broadcast address there is 10.0.3.255.

Question: Which mask do you need for a link between two routers, and why?
Answer: A /30 has four addresses, of which two are usable, exactly enough for both ends. On point-to-point links, a /31 also works by a special rule without network and broadcast addresses, so it wastes none.

## Planning networks with different sizes
Real groups have different sizes: 400 phones, 90 office computers, 25 servers and links with two routers. If each got a block of equal size, most addresses would be wasted. **VLSM** (variable length subnet mask) means that you give each group a block that fits.

### The method

1. Sort the groups by size, the largest first.
2. For each group, find the smallest prefix with enough hosts.
3. Give it the next free block.

Large blocks first is important. Every block must start at a multiple of its own size. If you begin with the largest, the next free address always fits. If you begin with small ones, you get gaps.

**Example.** The block is 10.20.0.0/22, so 1024 addresses. Groups: phones 400, office 90, servers 25, two links with 2 each.

| Group | Needs | Prefix | Block | Range |
|---|---|---|---|---|
| Phones | 402 | /23 (512) | 10.20.0.0/23 | 10.20.0.0 to 10.20.1.255 |
| Office | 92 | /25 (128) | 10.20.2.0/25 | 10.20.2.0 to 10.20.2.127 |
| Servers | 27 | /27 (32) | 10.20.2.128/27 | .128 to .159 |
| Link 1 | 4 | /30 (4) | 10.20.2.160/30 | .160 to .163 |
| Link 2 | 4 | /30 (4) | 10.20.2.164/30 | .164 to .167 |

The rest, from 10.20.2.168 to 10.20.3.255, is free for later.

```python
import ipaddress


def plan(block, groups):
    free = int(ipaddress.ip_network(block)[0])
    end = int(ipaddress.ip_network(block)[-1])
    result = {}
    for name, hosts in sorted(groups.items(), key=lambda g: -g[1]):
        bits = (hosts + 1).bit_length()
        if free + 2**bits - 1 > end:
            raise ValueError(f"no space left for {name}")
        result[name] = ipaddress.ip_network((free, 32 - bits))
        free += 2**bits
    return result


groups = {"servers": 25, "phones": 400, "office": 90, "link1": 2, "link2": 2}
for name, network in plan("10.20.0.0/22", groups).items():
    print(f"{name:8} {network}  {network.num_addresses - 2} hosts")
```

Output:
```text
phones   10.20.0.0/23  510 hosts
office   10.20.2.0/25  126 hosts
servers  10.20.2.128/27  30 hosts
link1    10.20.2.160/30  2 hosts
link2    10.20.2.164/30  2 hosts
```

`(hosts + 1).bit_length()` is the number of host bits: for 25 hosts, 26 needs 5 bits, and 2^5 = 32 is at least 27.

### Joining networks: route summaries

The opposite direction is just as useful. A router with 10.20.0.0/24, 10.20.1.0/24, 10.20.2.0/24 and 10.20.3.0/24 behind it can announce one entry: 10.20.0.0/22. This is a **summary** or supernet. Tables get smaller, and a failure of one small network does not have to be announced to the world.

To find the summary by hand, write the bytes that differ in binary and count the common bits from the left:

```text
 10.20.4.0    third byte 00000100
 10.20.5.0               00000101
 10.20.6.0               00000110
 10.20.7.0               00000111
              common     000001..   16 + 6 = 22 bits -> 10.20.4.0/22
```

Four networks give a /22 only if the first is a multiple of 4. The networks 10.20.3.0/24 to 10.20.6.0/24 cannot be joined into one /22 exactly.

```python
import ipaddress

ranges = {
    "4 to 7": range(4, 8),
    "3 to 6": range(3, 7),
}
for name, numbers in ranges.items():
    parts = [ipaddress.ip_network(f"10.20.{n}.0/24") for n in numbers]
    joined = ipaddress.collapse_addresses(parts)
    print(name, "->", [str(network) for network in joined])
```

Output:
```text
4 to 7 -> ['10.20.4.0/22']
3 to 6 -> ['10.20.3.0/24', '10.20.4.0/23', '10.20.6.0/24']
```

### Checking for overlaps

Two networks are either separate, or one contains the other. They can never overlap only in part, because both begin at a multiple of their size. An overlap is a serious planning error. If your company uses 10.0.0.0/16 and you create a cloud network with 10.0.1.0/24, the address 10.0.1.5 exists twice. As soon as you connect the two with a VPN, routers cannot know which one is meant. The usual rescue is to renumber one side, which is a lot of work, or to translate addresses with NAT.

```python
import ipaddress

used = [ipaddress.ip_network(n) for n in ("10.0.0.0/16", "192.168.0.0/24")]
for wanted in ("10.0.1.0/24", "10.1.0.0/16", "10.0.0.0/8"):
    clash = [str(n) for n in used if n.overlaps(ipaddress.ip_network(wanted))]
    print(wanted, "clashes with" if clash else "is free", *clash)
```

Output:
```text
10.0.1.0/24 clashes with 10.0.0.0/16
10.1.0.0/16 is free
10.0.0.0/8 clashes with 10.0.0.0/16
```

### Rules for a good plan

- Keep one list of all ranges in use: offices, cloud networks, VPNs, container networks, partners.
- Leave room. A subnet cannot simply grow if its neighbor is taken.
- Give each place a large block, for example a /16 for each region, and divide it there. Then you can summarize.
- Avoid 192.168.0.0/24 and 192.168.1.0/24 for company networks. Most home routers use them, so VPN users from home get conflicts.
- Container platforms need many addresses, often one for each pod. A /24 is used up fast.

> Changing a subnet later means changing servers, firewalls, DNS and routes at the same time. An hour of planning at the start saves weeks.

### Exercise

You get 192.168.100.0/24. Plan subnets for 60 hosts, 28 hosts, 12 hosts and 5 hosts. Give the range of each and the first free address.

### Solution

60 + 2 = 62 needs a /26 (64): 192.168.100.0 to .63. 28 + 2 = 30 needs a /27 (32): .64 to .95. 12 + 2 = 14 needs a /28 (16): .96 to .111. 5 + 2 = 7 needs a /29 (8): .112 to .119. The first free address is .120. Every block starts at a multiple of its size, because the largest came first.

### Key points

- VLSM gives each group the smallest prefix that fits, the largest groups first.
- A block must start at a multiple of its size.
- Networks next to each other can be announced as one summary if the first one is aligned.
- Overlapping ranges cannot be connected without renumbering or NAT.

### Questions

Question: What is VLSM, and why do you start with the largest subnet?
Answer: Variable length subnet masks allow different prefix lengths inside one block, so each group gets a fitting size. If the largest is placed first, every following smaller block starts automatically at a valid multiple of its size, and no gaps appear.

Question: Summarize 172.16.8.0/24, 172.16.9.0/24, 172.16.10.0/24 and 172.16.11.0/24.
Answer: The third bytes 8 to 11 have the first six bits 000010 in common, so 16 + 6 = 22 bits are equal. The summary is 172.16.8.0/22. It is exact, because 8 is a multiple of 4.

Question: Your company network uses 10.0.0.0/16, and a new cloud network uses 10.0.1.0/24. What goes wrong when you connect them?
Answer: The ranges overlap, so an address such as 10.0.1.5 could mean a machine on either side, and routers cannot decide where to send the packets. Choose a range for the cloud network that nobody uses, or renumber before the connection.

## IPv6: more addresses and other habits
IPv4 has about 4.3 billion addresses, fewer than there are devices. The free blocks were given out years ago. NAT stretches the supply but makes direct connections hard. **IPv6** has addresses with 128 bits, which is enough to give each network more than it will ever need. Both versions run side by side today, and you meet IPv6 on phones, in clouds and in log files.

### Writing an address

An IPv6 address is written as eight groups of four hexadecimal digits:

```text
 2001:0db8:0000:0000:0000:00c4:0051:9e07
```

Two rules make it shorter:

1. Leave out zeros at the start of a group: `2001:db8:0:0:0:c4:51:9e07`.
2. Replace **one** run of groups that are all zero with `::`, so `2001:db8::c4:51:9e07`. It is allowed only once, because otherwise nobody would know how many groups are missing.

```python
import ipaddress

for text in ("2001:0db8:0000:0000:0000:00c4:0051:9e07",
             "2001:db8:0:0:1:0:0:1", "0:0:0:0:0:0:0:1"):
    address = ipaddress.ip_address(text)
    print(address, "=", address.exploded)

network = ipaddress.ip_network("2001:db8:7::/48")
print("subnets of /64 in a /48:", 2 ** (64 - network.prefixlen))
print(list(network.subnets(new_prefix=64))[258])
```

Output:
```text
2001:db8::c4:51:9e07 = 2001:0db8:0000:0000:0000:00c4:0051:9e07
2001:db8::1:0:0:1 = 2001:0db8:0000:0000:0001:0000:0000:0001
::1 = 0000:0000:0000:0000:0000:0000:0000:0001
subnets of /64 in a /48: 65536
2001:db8:7:102::/64
```

Always write a port outside of brackets: `http://[2001:db8::5]:8080/`. Without them, nobody could tell the port from the address.

### Kinds of addresses

| Prefix | Name | Use |
|---|---|---|
| 2000::/3 | Global unicast | Public addresses |
| fe80::/10 | **Link local** | On every interface, only for the own link |
| fd00::/8 | Unique local | Private networks, like 10.0.0.0/8 |
| ff00::/8 | Multicast | Groups. There is **no broadcast** in IPv6 |
| ::1 | Loopback | This machine |
| 2001:db8::/32 | Documentation | Examples only |

An interface normally has several addresses at once: a link-local one and one or more global ones. A link-local address needs the name of the interface, because the same network exists on each link: `ping fe80::1%eth0`.

### The structure

A subnet is nearly always a **/64**: 64 bits for the network and 64 for the host. A site usually gets a /48 or /56 from its provider, so it can have 65,536 or 256 subnets. You no longer calculate how many hosts fit. The question is only how many subnets you need.

### How a host gets its address

1. It creates a link-local address by itself and checks with neighbors that nobody else has it.
2. It asks for routers. A router answers with a **router advertisement**, which contains the prefix of the network.
3. With **SLAAC** (stateless address autoconfiguration), the host adds its own 64 bits to the prefix. No server has to give out addresses. Today these bits are random and change from time to time, so that a device cannot be followed by its address.
4. DHCPv6 is an alternative if an administrator wants to control the addresses.

The default gateway comes from the router advertisement and not from DHCPv6. That is a common surprise.

### What else is different

- The header has a fixed size of 40 bytes and no checksum, so routers have less work.
- Routers never split packets. The sender must find the right size (path MTU discovery). So **ICMPv6 must not be blocked** completely, or connections hang.
- Neighbor Discovery replaces ARP.
- NAT is not needed. This does not mean that every device is open: a firewall still decides who may connect. NAT was never meant as a protection.

### Living with both

- **Dual stack**: hosts have both kinds of addresses. A name can have an A record (IPv4) and an AAAA record (IPv6). Clients try IPv6 first and start an IPv4 attempt a moment later if nothing happens. This method is called **Happy Eyeballs**.
- **NAT64 with DNS64**: clients with only IPv6 reach old IPv4 servers through a translator. Mobile networks use this.
- **Tunnels** carry IPv6 packets inside IPv4 where the network between does not know IPv6.

> Many people protect a server with IPv4 firewall rules and forget IPv6. The server then is open on its IPv6 address. Check both: `ss -tln` shows `[::]:port` for IPv6, and the firewall needs rules for it.

### Practical notes

```bash
ip -6 addr                       # addresses, scope global or link
ip -6 route                      # routes, default via fe80::...
ping -6 -c 3 example.com
curl -6 https://example.com/     # force IPv6
dig AAAA example.com +short
```

In your own programs, do not store addresses in text fields of 15 characters. An IPv6 address needs up to 39, or 16 bytes in binary. For rate limits, count per /64 and not per single address, because one client can use any address of its /64.

### Exercise

Shorten `2001:0db8:0a00:0000:0000:0000:0000:00c1`. Write `2001:db8:0:5::9` in full. How many /64 subnets does a /56 contain?

### Solution

Shortened: `2001:db8:a00::c1`. In full: `2001:0db8:0000:0005:0000:0000:0000:0009`. A /56 has 64 - 56 = 8 bits for subnets, so 2^8 = 256.

### Key points

- IPv6 addresses have 128 bits. Leave out leading zeros, and use `::` only once.
- A subnet is normally a /64, and hosts can create their own address with SLAAC.
- There is no broadcast, and Neighbor Discovery replaces ARP.
- Do not block ICMPv6, and write firewall rules for IPv6 too.

### Questions

Question: What are the most important differences between IPv4 and IPv6?
Answer: IPv6 has 128-bit addresses instead of 32, no broadcast, a simpler header without a checksum, and hosts that can configure themselves. Routers do not fragment packets, and Neighbor Discovery replaces ARP. NAT is usually not needed.

Question: Does IPv6 make a network less safe, because there is no NAT?
Answer: No, if there is a firewall. NAT hides addresses as a side effect, but the protection comes from not accepting connections from outside, and a stateful firewall does this for IPv6 as well. The real danger is forgetting the IPv6 rules.

Question: What is a link-local address, and where do you see it?
Answer: Each IPv6 interface has an address from fe80::/10 that is valid only on its own link. It is used for Neighbor Discovery and as the next hop to the router. It is never routed, so you must name the interface when you use it.

Question: Why should a rate limit for IPv6 clients count by /64 prefix?
Answer: One customer usually gets at least a whole /64 and can use a new address for each request. A limit per single address would never be reached. The /64 is roughly what one IPv4 address of a home was.
