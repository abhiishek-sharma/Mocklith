---
title: The local network
level: basic
---

## Ethernet frames, MAC addresses and switches
Before a packet can travel around the world, it must reach the first router in your own room or data center. On this first step, IP addresses do not help the hardware. Devices on one link find each other with **MAC addresses**, and the usual technology is **Ethernet**.

### The MAC address

A MAC address has 48 bits, written as six hexadecimal bytes: `3c:52:82:10:00:7f`. The first half often names the maker of the network card. It is unique enough for one local network, but it says nothing about the place of the device. So it cannot be used to find a way through the world. That is why IP addresses exist.

Special values:

- `ff:ff:ff:ff:ff:ff` is the **broadcast** address. Every device on the local network receives such a frame.
- If the lowest bit of the first byte is 1, the address is for a group (**multicast**).
- If the second lowest bit is 1, the address was set by software. Phones use changing random addresses of this kind, so that shops cannot follow them.

### The frame

| Field | Size | Content |
|---|---|---|
| Target MAC | 6 bytes | Who should receive it |
| Source MAC | 6 bytes | Who sent it |
| Type | 2 bytes | 0x0800 is IPv4, 0x86DD is IPv6, 0x0806 is ARP |
| Data | 46 to 1500 bytes | The packet |
| Checksum (FCS) | 4 bytes | Finds damaged frames |

This program reads the first bytes of a captured frame.

```python
import struct

frame = bytes.fromhex("3c528210007f" "021a4b00000c" "0800" "4500003c")


def mac(raw):
    return ":".join(f"{byte:02x}" for byte in raw)


target, source, kind = struct.unpack("!6s6sH", frame[:14])
names = {0x0800: "IPv4", 0x0806: "ARP", 0x86DD: "IPv6"}
print("target", mac(target))
print("source", mac(source))
print("type  ", names[kind], "- data starts with", frame[14:].hex())
print("source set by software:", bool(source[0] & 2))
```

Output:
```text
target 3c:52:82:10:00:7f
source 02:1a:4b:00:00:0c
type   IPv4 - data starts with 4500003c
source set by software: True
```

If the checksum is wrong, the receiver drops the frame without a word. Ethernet does not repeat it. A higher layer, usually TCP, must notice the loss.

### From hub to switch

In early networks, all devices shared one cable, or were connected to a **hub**, which repeats every signal on all ports. Only one device could send at a time. If two did, the signals mixed. This is a **collision**. The rule for this case was CSMA/CD: listen first, stop if you notice a collision, and try again after a random time.

A **switch** changed this. It reads the target MAC of each frame and sends it only to the port where the target is. Each device has its own link and can send and receive at the same time (**full duplex**). So there are no collisions in a modern network.

### How a switch learns

A switch starts with an empty table and learns from the **source** address of every frame. For the target there are three cases: known (send to one port), unknown (send to all other ports, called **flooding**), or broadcast (always to all other ports).

```python
class Switch:
    def __init__(self, ports):
        self.ports, self.table = ports, {}

    def receive(self, port, source, target):
        self.table[source] = port
        if target in self.table:
            out = self.table[target]
            return [] if out == port else [out]
        return [p for p in self.ports if p != port]


switch = Switch([1, 2, 3, 4])
print("A to B:", switch.receive(1, "A", "B"))
print("B to A:", switch.receive(2, "B", "A"))
print("A to B:", switch.receive(1, "A", "B"))
print("C to all:", switch.receive(3, "C", "ff:ff"))
print(switch.table)
```

Output:
```text
A to B: [2, 3, 4]
B to A: [1]
A to B: [2]
C to all: [1, 2, 4]
{'A': 1, 'B': 2, 'C': 3}
```

The first frame is flooded, because the switch does not know B yet. The answer from B teaches it. From then on, frames between A and B stay on their two ports. Entries that are not used are removed after some minutes, so a device can move to another port.

### Collision domain and broadcast domain

- A **collision domain** is the part of a network in which signals can disturb each other. Each port of a switch is one of its own.
- A **broadcast domain** is the part that a broadcast reaches. A switch passes broadcasts on, and a router does not. So routers separate broadcast domains.

If a broadcast domain grows to thousands of devices, broadcasts alone use much of the capacity, and one error disturbs everybody. That is one reason to divide networks.

> A switch is not a protection against listening. An attacker can fill the table with false addresses, so that the switch floods everything, or can lie with ARP. Use encryption, even inside your own network.

### Exercise

A switch with 5 ports has this table: A on port 1, B on port 2. What happens with (a) a frame from C on port 3 to A, (b) a frame from A to D, (c) a frame with the source address A that arrives on port 5?

### Solution

(a) The switch learns C on port 3 and sends the frame only to port 1. (b) D is unknown, so the frame goes to all ports except 1. (c) The switch changes the entry, and A is now on port 5. This is normal if the device moved. If the entry jumps back and forth, there is a loop or a double address.

### Key points

- MAC addresses work only on the local link. IP addresses work across networks.
- A switch learns from source addresses and floods frames for unknown targets.
- Ethernet drops damaged frames and does not repeat them.
- A router ends a broadcast domain, and a switch does not.

### Questions

Question: How does a switch know to which port it must send a frame?
Answer: It notes the source address and the port of every frame it receives. When a frame arrives for a known address, it goes only to that port. If the address is unknown, the frame goes to all other ports, and the answer teaches the switch the place.

Question: Why do we need both MAC and IP addresses?
Answer: A MAC address identifies a card but says nothing about where it is, so routers could not group addresses. An IP address has a network part, so routers need only one entry for a whole network. On the last link, the MAC address delivers the frame to the right device.

Question: What is the difference between a hub, a switch and a router?
Answer: A hub repeats signals on all ports. A switch works on layer 2 and sends frames by MAC address inside one network. A router works on layer 3, connects different networks and chooses the path by IP address.

Question: What happens to a frame with a wrong checksum?
Answer: The receiver drops it silently. Ethernet does not ask for it again. TCP on the sending host notices that no confirmation comes and sends the data again.

## VLANs, loops and link aggregation
One company has an office network, telephones, cameras and guests. They should be separate, but nobody wants to buy a switch for each group. Also, a single cable between two switches is a risk. This lesson covers the features of switches that solve these problems.

### VLANs

A **VLAN** (virtual LAN) divides one switch into several logical ones. Each port belongs to a VLAN, and frames never leave their VLAN on layer 2. A broadcast from a guest reaches only the guests.

| Port type | Belongs to | Frames on the cable |
|---|---|---|
| **Access port** | One VLAN | Normal frames, the device knows nothing about VLANs |
| **Trunk port** | Several VLANs | Each frame carries a tag with the VLAN number |

The tag (standard 802.1Q) has 4 bytes and stands after the source address. 12 bits of it are the VLAN number, so 4094 numbers can be used. Trunks connect switches with each other or with a router or a server that runs many virtual machines.

```python
import struct


def add_tag(frame, vlan, priority=0):
    tag = struct.pack("!HH", 0x8100, priority << 13 | vlan)
    return frame[:12] + tag + frame[12:]


def read_tag(frame):
    kind, control = struct.unpack("!HH", frame[12:16])
    if kind != 0x8100:
        return None, frame
    return control & 0x0FFF, frame[:12] + frame[16:]


plain = bytes(12) + b"\x08\x00" + b"data"
tagged = add_tag(plain, vlan=30, priority=5)
vlan, restored = read_tag(tagged)
print(len(plain), len(tagged), vlan, restored == plain)
print(read_tag(plain)[0])
```

Output:
```text
18 22 30 True
None
```

To get from one VLAN to another, a packet needs a router or a **layer 3 switch**, a switch that can also route. There you can place rules: the guests may reach the internet but not the office. Each VLAN normally has its own IP subnet.

### The danger of loops

Two cables between two switches seem like a good idea. But a frame has no counter that limits its life. A broadcast goes from switch 1 to switch 2 over the first cable, comes back over the second, goes out again, and so on. Each round makes more copies. Within seconds, the network is full. This is a **broadcast storm**. A loop can also be made by accident, when somebody puts both ends of a cable into the same switch.

The **Spanning Tree Protocol** (STP) prevents this. The switches talk to each other and turn off extra links until no loop is left.

1. They elect a **root bridge**: the switch with the lowest ID (a priority, then the MAC address).
2. Each other switch finds its cheapest way to the root. This port is its root port.
3. On each link, one switch is responsible. Its port is the designated port.
4. All other ports are blocked. They carry no data but keep listening.

If a link fails, a blocked port is opened. The classic protocol needs 30 to 50 seconds for that, and the newer **Rapid STP** often less than a second.

This program finds the blocked links for a small network. It uses the number of links as the cost.

```python
from collections import deque


def spanning_tree(links):
    switches = sorted({name for link in links for name in link})
    root, seen, used = switches[0], {switches[0]}, []
    queue = deque([root])
    while queue:
        switch = queue.popleft()
        for a, b in links:
            other = b if a == switch else a if b == switch else None
            if other and other not in seen:
                seen.add(other)
                used.append((a, b))
                queue.append(other)
    return root, used, [link for link in links if link not in used]


links = [("S1", "S2"), ("S1", "S3"), ("S2", "S3"), ("S3", "S4")]
root, used, blocked = spanning_tree(links)
print("root", root)
print("used", used)
print("blocked", blocked)
```

Output:
```text
root S1
used [('S1', 'S2'), ('S1', 'S3'), ('S3', 'S4')]
blocked [('S2', 'S3')]
```

The administrator should set the priority of a strong, central switch. Otherwise the oldest switch with the lowest address may become the root, and traffic takes strange ways.

### Link aggregation

A blocked cable is wasted capacity. With **link aggregation** (LACP), several cables between two devices act as one logical link. There is no loop, the speeds add up, and if a cable fails, the others go on. A detail matters: all frames of one connection use the same cable, so that their order is kept. The cable is chosen by a hash of the addresses and ports. So a single transfer over four 10 Gbit/s cables still gets at most 10 Gbit/s.

Large data centers often avoid this layer 2 magic. They route between the switches and use all paths at the same time.

> If a whole office loses its network at the same moment and the lights of all switch ports flash wildly, think of a loop. Unplug the cables that were added last. Switches have a protection for access ports (BPDU guard) that turns off a port when another switch appears there.

### Useful commands

```bash
ip link show                              # state and MAC of each card
ip link add link eth0 name eth0.30 type vlan id 30   # a tagged interface
bridge link                               # ports of a software switch
ethtool eth0                              # speed, duplex, link detected
ethtool -S eth0 | grep -i err             # error counters
```

If one side of a cable uses full duplex and the other half duplex, the link works but is very slow and shows errors. This **duplex mismatch** is rare with automatic settings but appears when somebody sets one side by hand.

### Exercise

A printer is in VLAN 10 and a laptop in VLAN 20, on the same switch. The laptop cannot print. The cables are fine. What is missing, and what must you check?

### Solution

Different VLANs are different networks, so there must be a router or a layer 3 switch between them. Check that it has an address in both VLANs, that both devices use it as their gateway, and that its rules allow the port of the printer from VLAN 20.

### Key points

- A VLAN separates groups on one switch, and a trunk carries several VLANs with tags.
- Traffic between VLANs must go through a router, where rules can be applied.
- A loop on layer 2 causes a broadcast storm. Spanning tree blocks extra links.
- Link aggregation joins cables, but one connection still uses only one of them.

### Questions

Question: What is the difference between an access port and a trunk port?
Answer: An access port belongs to one VLAN, and the connected device sends normal frames. A trunk port carries several VLANs, so each frame has a tag with its VLAN number. Trunks connect switches, routers and hosts with virtual machines.

Question: Why is a loop between switches so dangerous, while a loop between routers is less so?
Answer: An Ethernet frame has no time to live, so a broadcast circulates and multiplies forever. An IP packet loses one from its time to live at every router and is dropped at zero. Spanning tree prevents loops on layer 2.

Question: You connect a server with two aggregated 10 Gbit/s cables, but one large copy runs at only 10 Gbit/s. Is something broken?
Answer: No. All frames of one connection take the same cable, so that they stay in order. Several connections are spread over both cables and together can reach 20 Gbit/s.

## ARP: from IP address to MAC address
Your laptop wants to send a packet to the printer at 192.168.1.20. It knows the IP address, but the Ethernet frame needs a MAC address. Somebody must translate between the two. That is the job of **ARP**, the Address Resolution Protocol.

### How it works

1. The laptop looks in its **ARP cache**, a table of known pairs. If the entry exists, it is done.
2. Otherwise it sends a broadcast frame: "Who has 192.168.1.20? Tell 192.168.1.5."
3. All devices in the local network receive it. Only the printer answers, directly to the laptop: "192.168.1.20 is at 3c:52:82:10:00:7f."
4. The laptop stores the pair for some time and sends the packet. The printer has learned the pair of the laptop from the question too.

### The first decision: local or far?

ARP works only inside the local network. So before it asks, the host compares the target with its own network.

- The target is in the same subnet: ask for the MAC address of the **target**.
- The target is somewhere else: ask for the MAC address of the **default gateway**, the router.

In the second case, the IP packet carries the address of the far target, while the frame carries the MAC address of the router. This is one of the most frequent interview questions.

```python
import ipaddress


class Host:
    def __init__(self, interface, gateway, neighbors):
        self.interface = ipaddress.ip_interface(interface)
        self.gateway = ipaddress.ip_address(gateway)
        self.neighbors, self.cache = neighbors, {}

    def next_hop(self, target):
        local = target in self.interface.network
        return target if local else self.gateway

    def send(self, address):
        target = ipaddress.ip_address(address)
        hop = str(self.next_hop(target))
        asked = hop not in self.cache
        if asked:
            if hop not in self.neighbors:
                return f"{address}: no answer to ARP for {hop}"
            self.cache[hop] = self.neighbors[hop]
        source = "ARP request" if asked else "cache"
        return f"{address}: frame to {self.cache[hop]} ({source} for {hop})"


neighbors = {"192.168.1.1": "aa:01", "192.168.1.20": "aa:20"}
laptop = Host("192.168.1.5/24", "192.168.1.1", neighbors)
for address in ("192.168.1.20", "203.0.113.10", "198.51.100.7", "192.168.1.99"):
    print(laptop.send(address))
```

Output:
```text
192.168.1.20: frame to aa:20 (ARP request for 192.168.1.20)
203.0.113.10: frame to aa:01 (ARP request for 192.168.1.1)
198.51.100.7: frame to aa:01 (cache for 192.168.1.1)
192.168.1.99: no answer to ARP for 192.168.1.99
```

The two far targets use the same MAC address, the one of the router. The second time it comes from the cache. For 192.168.1.99, nobody answers, and the program gets an error such as "no route to host" or "host unreachable" after a few tries.

### Looking at the table

```bash
ip neigh                         # the table on Linux
arp -a                           # Windows, macOS, older Linux tools
sudo ip neigh flush dev eth0     # forget all entries
sudo tcpdump -ni eth0 arp        # watch questions and answers
sudo arping -I eth0 192.168.1.20 # ask by hand
```

On Linux, an entry has a state. `REACHABLE` was confirmed recently. `STALE` is older and will be checked when it is used. `FAILED` got no answer.

Even if a host blocks ping, it must answer ARP, or it could not communicate at all. So `arping` tells you whether a machine on the local network is alive.

### Gratuitous ARP and failover

A host can also announce its own pair without a question. This is **gratuitous ARP**. It has two uses.

- **Finding double addresses**: a host asks for its own new address. If somebody answers, the address is taken.
- **Failover**: two servers share a service address. When the first one fails, the second takes the address and announces it. All neighbors and switches update their tables and send to the new machine. Protocols such as VRRP do this for routers.

If you move an address to another server and it is unreachable for some minutes, old ARP entries in the router are a likely cause.

### ARP spoofing

ARP has no protection. Everyone can answer, and hosts believe the answer. An attacker in the same network can claim: "192.168.1.1 is at my MAC address." Then all traffic to the router goes through the attacker, who can read it or change it and pass it on. This is **ARP spoofing**, a way to become a **man in the middle**.

Defenses are: managed switches that check ARP answers against the known DHCP leases (dynamic ARP inspection), separate VLANs, and above all encryption with TLS, which makes the traffic useless for the attacker.

> Attackers must be in the same broadcast domain for this trick. That is why open Wi-Fi is more dangerous than the wide internet for this kind of attack, and why unknown devices belong in their own network.

### IPv6 does it differently

IPv6 has no ARP. It uses **Neighbor Discovery**, a part of ICMPv6. Questions go to a multicast group that usually only the target belongs to, so other devices are not disturbed. The weakness is similar: without extra protection, answers can be false.

### Exercise

Host A (10.1.1.5/24, gateway 10.1.1.1) sends a packet to host B (10.1.2.8). Give the source and target of the IP packet and of the frame on the first link, and then on the second link between the router and B.

### Solution

The IP addresses are the same on both links: from 10.1.1.5 to 10.1.2.8. First link: the frame goes from the MAC of A to the MAC of the router's interface in 10.1.1.0/24. Second link: from the MAC of the router's other interface to the MAC of B. For each link, one ARP request may be necessary.

### Key points

- ARP finds the MAC address for an IP address in the local network, with a broadcast question and a direct answer.
- For a far target, the host asks for the MAC address of the gateway.
- Gratuitous ARP announces a new owner of an address and is used for failover.
- ARP has no protection, so an attacker in the same network can redirect traffic.

### Questions

Question: A host sends a packet to a server on another continent. Which MAC address is in the frame?
Answer: The MAC address of the default gateway. The target is not in the local network, so the host sends the frame to its router. The IP packet inside carries the address of the server. Each router on the way builds a new frame.

Question: Why is the ARP question a broadcast and the answer not?
Answer: The host does not know the MAC address of the target yet, so all must hear the question. The question contains the address of the asking host, so the target can answer directly without disturbing others.

Question: You moved a service address to a new server in the same subnet, and for some minutes clients still reach the old one. Why?
Answer: Neighbors, mainly the router, still have the old MAC address in their ARP cache. The new server should send a gratuitous ARP to update them. Otherwise you wait until the entries expire or clear them.

Question: What is ARP spoofing, and what protects against it?
Answer: An attacker sends false ARP answers and claims to be the gateway or another host, so the traffic goes through the attacker. Switches can check ARP against known leases, and network segments limit who can try. Encryption makes sure that the attacker cannot read or change the content.

## Wi-Fi in short
Wi-Fi replaces the cable with radio. For the layers above, it looks almost like Ethernet, with the same kind of MAC addresses. But air is a shared and noisy medium, and that explains most of what users complain about.

### The parts

An **access point** (AP) connects radio clients to the wired network. The name of the network is the **SSID**. Several access points can use the same SSID, and a device moves between them. This is **roaming**, and the device decides when to change.

To join, a device listens for the regular announcements (beacons) of access points or asks for them, authenticates, and is associated. Then it gets an IP address with DHCP, as with a cable.

### Bands and channels

| Band | Range | Speed | Problems |
|---|---|---|---|
| 2.4 GHz | Long, passes walls better | Lower | Crowded, only 3 channels without overlap (1, 6, 11) |
| 5 GHz | Shorter | Higher | Some channels are shared with radar |
| 6 GHz | Shortest | Highest | Needs Wi-Fi 6E or newer devices |

Two networks on the same channel share the air, and all devices take turns. Overlapping channels are worse, because the devices only hear noise. Wider channels (80 or 160 MHz) are faster, but fewer of them fit next to each other. In an office with many access points, narrower channels are often better.

The generations have simple names: Wi-Fi 4 (802.11n), Wi-Fi 5 (802.11ac), Wi-Fi 6 (802.11ax) and Wi-Fi 7 (802.11be). Newer ones bring higher speed and, more important in practice, better sharing when there are many devices.

### Why Wi-Fi is slower than the number on the box

Only one device can send on a channel at a time. A radio cannot listen for collisions while it sends, because its own signal is much louder. So Wi-Fi tries to **avoid** collisions (CSMA/CA):

1. Listen. If the channel is busy, wait.
2. When it is free, wait a random short time.
3. Send the frame.
4. Wait for a confirmation. If none comes, double the range of the random time and try again.

Unlike Ethernet, every normal frame is confirmed and repeated on layer 2. The waiting and confirming cost time, so often only half to two thirds of the nominal rate remains for data.

The simulation shows how the random waiting works. In each round, the station with the lowest number sends. If two have the same lowest number, they collide.

```python
import random


def share_air(stations, window, rounds, seed=1):
    generator = random.Random(seed)
    good = collisions = 0
    for _ in range(rounds):
        waits = [generator.randrange(window) for _ in range(stations)]
        if waits.count(min(waits)) == 1:
            good += 1
        else:
            collisions += 1
    return round(100 * collisions / rounds)


for stations in (2, 10, 50):
    print(stations, "stations:",
          [share_air(stations, window, 5000) for window in (16, 256)])
```

Output:
```text
2 stations: [7, 0]
10 stations: [29, 2]
50 stations: [87, 10]
```

The numbers are the percentage of rounds with a collision, for a small and a large window. More stations collide more often. That is why the window grows after a collision.

A slow device far away needs much more air time for the same data. It slows down everybody on the channel, also the fast devices.

### The hidden station

A and C both hear the access point, but not each other, because a wall is between them. Both think that the air is free and send at the same time. With **RTS/CTS**, a station first asks the access point for permission, and its answer is heard by all.

### Security

| Method | State |
|---|---|
| Open | No encryption. Everybody nearby can listen |
| WEP | Broken for many years, never use it |
| WPA2 personal | One password for all, acceptable with a long password |
| WPA3 personal | Better key exchange, protects against offline guessing |
| WPA2 or WPA3 enterprise | Each user has an own login (802.1X), used in companies |

With WPA2 personal, an attacker can record the start of a connection and then try passwords offline at high speed. A long password stops this. WPA3 lets an attacker test only one guess for each contact with the network.

Hiding the SSID or filtering MAC addresses is no real protection, because both can be read from the air.

> Wi-Fi encryption protects only the way to the access point. After that, your data travels as on every network. TLS is still necessary.

### When Wi-Fi is bad

1. Compare with a cable. If the cable is slow too, Wi-Fi is not the reason.
2. Look at the **signal**. Around -50 dBm is very good, and below about -75 dBm it gets difficult.
3. Look at the channel use with a scanner app, and change to a freer channel or band.
4. Compare the loss and the delay with `ping` to the **router**, not to a far server. Values that jump from 2 to 200 ms point to the radio.
5. Move the access point, or add one that is connected by cable. A repeater that uses the same channel halves the speed.

```bash
iw dev wlan0 link        # signal, rate and access point on Linux
nmcli dev wifi list      # networks nearby with channel and signal
ping -c 20 192.168.1.1   # the way to the router only
```

### Exercise

In a flat, the 2.4 GHz network is slow every evening, but fast in the morning. The internet line is fine. Give the likely reason and two solutions.

### Solution

In the evening, the neighbors use their networks on the same or overlapping channels, so all share the air. Use the 5 GHz or 6 GHz band, which has more channels and passes walls less well, so neighbors disturb less. Or choose the channel among 1, 6 and 11 that is used least, and connect devices that do not move with a cable.

### Key points

- Wi-Fi is a shared medium. One device sends at a time, and slow devices cost everyone time.
- It avoids collisions with random waiting and confirms every normal frame.
- 2.4 GHz reaches farther. 5 and 6 GHz are faster and less crowded.
- Use WPA2 with a long password or WPA3, and still use TLS.

### Questions

Question: Why does Wi-Fi use collision avoidance and not collision detection as old Ethernet did?
Answer: A radio cannot hear others while it sends, because its own signal is far stronger, and a station may not hear another one at all. So it waits a random time before it sends and relies on a confirmation. If none arrives, it assumes a collision and tries again later.

Question: Your Wi-Fi card reports 600 Mbit/s, but a copy reaches only 300. Is that normal?
Answer: Yes. The number is the raw rate on the radio. Waiting times, confirmations, headers and other devices on the channel take their share, so half to two thirds is a normal value.

Question: Is it safe to use an open Wi-Fi network?
Answer: Others nearby can see unencrypted traffic, and a false access point can take over the connection. TLS protects the content of web pages and apps, as long as you never accept certificate warnings. A VPN additionally hides which services you use from the local network.
