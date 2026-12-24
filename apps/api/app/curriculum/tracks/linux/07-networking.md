---
title: Networking and remote access
level: intermediate
---

## Addresses, interfaces and routes
A server that cannot reach the network is of little use. Three pieces decide whether a packet leaves the machine and finds its way back: an address on an interface, a route, and a neighbor that answers.

### Interfaces and addresses

An **interface** is a connection to a network: a real card such as `eth0` or `enp3s0`, or a virtual one. `lo` is the **loopback** interface, over which the machine talks to itself, with the address `127.0.0.1`.

The command `ip` shows and changes all of this. It replaces the older `ifconfig` and `route`.

```bash
ip -br address
ip -br link
ip route
ip neigh
```

```text
$ ip -br address
lo      UNKNOWN  127.0.0.1/8 ::1/128
eth0    UP       10.0.5.21/24 fe80::5054:ff:fe12:3456/64
$ ip route
default via 10.0.5.1 dev eth0 proto dhcp metric 100
10.0.5.0/24 dev eth0 proto kernel scope link src 10.0.5.21
```

`/24` says how many bits of the address name the **network**. Here the first 24 bits, `10.0.5`, are the network, and the last 8 bits name the machine. So this machine can reach `10.0.5.1` to `10.0.5.254` directly. Each step smaller doubles the size: `/23` has 512 addresses, `/24` has 256 and `/25` has 128. Two addresses in each network are not for machines: the first names the network, and the last is the broadcast address.

Three ranges are **private**: `10.0.0.0/8`, `172.16.0.0/12` and `192.168.0.0/16`. They are not routed on the internet, so machines with such an address need a router that translates.

### Routes

The **routing table** answers one question: where do I send a packet for this destination? The kernel takes the most specific route that fits, the one with the longest prefix. If nothing else fits, the **default route** sends it to the **gateway**, the router of the network.

`ip route get` asks the kernel for its decision. It is the quickest check on a machine with several interfaces:

```text
$ ip route get 192.0.2.10
192.0.2.10 via 10.0.5.1 dev eth0 src 10.0.5.21 uid 1000
```

### Neighbors

Inside one network, packets are delivered by the hardware address of the card, the **MAC address**. To find it, the machine asks "who has 10.0.5.1?". That is **ARP**, and `ip neigh` shows the answers. `REACHABLE` or `STALE` is normal. `FAILED` or `INCOMPLETE` means that nobody answered: the other machine is off, the address is wrong, or a cable or virtual network is in the way.

### Temporary and permanent

Changes with `ip` are gone after a reboot. That is good for a test:

```bash
sudo ip address add 10.0.5.50/24 dev eth0
sudo ip route add 10.8.0.0/16 via 10.0.5.254
sudo ip link set eth0 up
```

The permanent settings belong to a network service, and which one depends on the system.

| System | Where |
|---|---|
| Red Hat family, desktops | NetworkManager, with `nmcli` or `nmtui` |
| Ubuntu Server | Netplan files in `/etc/netplan`, for systemd-networkd |
| Debian | often `/etc/network/interfaces` |

```yaml
# /etc/netplan/60-static.yaml
network:
  version: 2
  ethernets:
    eth0:
      addresses: [10.0.5.21/24]
      routes:
        - to: default
          via: 10.0.5.1
      nameservers:
        addresses: [10.0.5.2, 10.0.5.3]
```

`sudo netplan try` applies this and goes back after two minutes if you do not confirm. That saves you when a mistake cuts your own connection. With NetworkManager, the same is `nmcli connection modify eth0 ipv4.method manual ipv4.addresses 10.0.5.21/24 ipv4.gateway 10.0.5.1`, then `nmcli connection up eth0`.

Without fixed settings, the machine asks a **DHCP** server for its address, gateway and name servers. An address that starts with `169.254.` means that nobody answered.

### The machine as a router

A Linux machine drops packets that are not for itself, unless forwarding is on: `sudo sysctl -w net.ipv4.ip_forward=1`. Container hosts and VPN servers need this. When containers lose the network after a change of kernel settings, check it.

### Exercise

A server has the address `10.0.5.21/24`, but its gateway is set to `10.0.6.1`. What works, what does not, and why?

### Solution

It reaches all machines in `10.0.5.0/24`, since those are delivered directly. Everything else fails. The gateway lies outside its own network, so the machine has no direct way to it. `ip route add default via 10.0.6.1` even refuses with "Nexthop has invalid gateway". Either the gateway should be `10.0.5.1`, or the prefix is wrong: with `/22`, the network would reach from `10.0.4.0` to `10.0.7.255` and contain both.

### Key points

- `ip address`, `ip route` and `ip neigh` show address, way and neighbors, and `ip route get` shows the decision for one destination.
- The most specific route wins, and the default route is used when nothing else fits.
- The gateway must lie in a network that is directly reachable.
- Changes made with `ip` are lost at reboot, so write permanent ones in Netplan, NetworkManager or the interfaces file.

### Questions

Question: What does /24 mean in 10.0.5.21/24?
Answer: The first 24 bits are the network and the remaining 8 name the host. So the machine can reach 10.0.5.0 to 10.0.5.255 without a router, and 254 of these addresses can be used for machines.

Question: How does Linux choose a route when several match?
Answer: It takes the one with the longest prefix, because it is the most specific. If two have the same prefix, the lower metric wins. The default route has length zero, so it is used only when nothing else fits.

Question: A server can ping machines in its own network but nothing outside. Where do you look?
Answer: At the default route with `ip route`, then whether the gateway answers and shows a valid entry in `ip neigh`. After that come the firewall and address translation on the router. If addresses work and only names fail, it is DNS and not routing.

## How names are resolved
People use names and packets use addresses. When name resolution is slow or wrong, everything looks broken: logins hang, programs time out and databases cannot be found. So learn the path a name takes on your machine.

### The path of a question

A program such as `curl` calls a function of the C library, which reads `/etc/nsswitch.conf`. The line `hosts:` there gives the order of sources.

```text
hosts: files dns
```

1. `files` means `/etc/hosts`, a simple list of addresses and names.
2. `dns` means: ask the servers in `/etc/resolv.conf`.

```text
# /etc/resolv.conf
nameserver 10.0.5.2
nameserver 10.0.5.3
search corp.example.com
options timeout:2 attempts:2
```

`search` is added to short names, so `db1` becomes `db1.corp.example.com`. The servers are asked in this order. The second is used only when the first does not answer, and that waiting time, five seconds by default, is the reason why everything feels slow when the first server is dead.

On many systems `/etc/resolv.conf` is created by another service, and your changes disappear. `ls -l /etc/resolv.conf` shows whether it is a link. With `systemd-resolved` it points to `127.0.0.53`, a small local service that keeps answers for a while. `resolvectl status` then shows the real servers, and `resolvectl flush-caches` empties its memory.

### Records

DNS holds several kinds of answers for a name.

| Type | Holds |
|---|---|
| `A` | an IPv4 address |
| `AAAA` | an IPv6 address |
| `CNAME` | another name that this one stands for |
| `MX` | the mail servers of a domain |
| `NS` | the name servers that are responsible |
| `TXT` | text, for example for mail security |
| `PTR` | the name for an address, the reverse direction |
| `SRV` | host and port of a service |

Each answer has a **TTL**, the number of seconds it may be kept. Before you move a server to a new address, lower the TTL to a few minutes, one old TTL before the move. After the move, some clients still go to the old address until their copy has expired.

### The right tool

```bash
getent ahosts shop.example.com
dig shop.example.com A
dig +short shop.example.com
dig @10.0.5.3 shop.example.com
dig +trace shop.example.com
dig -x 192.0.2.10
```

`getent` asks in the same way as programs do, with `/etc/hosts` first. `dig` asks a DNS server directly and does not read `/etc/hosts` or the search list. If the two disagree, you have found the fault: usually a forgotten line in `/etc/hosts`.

`dig @server` asks one certain server, so you can compare them. `+trace` starts at the root servers and follows each step, which shows whether the responsible servers give the right answer.

### Reading the answer

The status line of `dig` matters:

- `NOERROR` with an answer: all is well. `NOERROR` **without** an answer: the name exists, but not with this type.
- `NXDOMAIN`: the name does not exist. Check the spelling and the domain.
- `SERVFAIL`: the server failed to find out. Often the responsible servers cannot be reached or the signatures are wrong.
- `REFUSED`: this server does not answer you.
- No answer, timeout: a firewall, a wrong address or a dead server. DNS uses UDP port 53, and TCP port 53 for large answers. Both must be open.

> `NXDOMAIN` is also kept for some time. If you ask for a name before you create it, you may get "does not exist" for some minutes afterwards.

### Several addresses

A name can have several addresses. The program gets a list and tries one after another. With `A` and `AAAA` records, IPv6 is usually tried first. If a server has an `AAAA` record but IPv6 is broken on the way, connections are slow or fail for some users only. `curl -4` and `curl -6` test each one alone.

### Exercise

`curl https://shop.example.com` reaches an old server, but `dig +short shop.example.com` shows the right new address. Name two places to look, with commands.

### Solution

```bash
getent hosts shop.example.com
grep shop /etc/hosts
resolvectl query shop.example.com
```

If `getent` shows the old address, the local path is the cause: a line in `/etc/hosts` or an old answer in the local cache. If `getent` is right, the program itself may keep the address. Long-running programs, Java programs for example, sometimes hold an answer much longer than its TTL, and a restart helps. An HTTP proxy set in the environment is a third candidate.

### Key points

- Programs follow `/etc/nsswitch.conf`, usually `/etc/hosts` first and then DNS.
- `getent` shows what programs see, and `dig` shows what a DNS server says.
- `NXDOMAIN` means that the name does not exist, and `SERVFAIL` means that the server could not find out.
- Lower the TTL before you move a service to a new address.

### Questions

Question: `dig` gives the right address, but the application connects to the wrong one. Why?
Answer: `dig` asks DNS directly, while the application uses the system's resolver, which reads `/etc/hosts` first and may use a local cache. `getent hosts name` shows what the application gets. The application may also keep an old answer itself.

Question: What is the difference between NXDOMAIN and SERVFAIL?
Answer: NXDOMAIN is a definite answer: the name does not exist. SERVFAIL means the server tried and could not get a valid answer, for example because the responsible servers are down or DNSSEC checks fail.

Question: How do you prepare a move of a website to a new address without long problems?
Answer: Lower the TTL of the record to a few minutes, and wait at least the length of the old TTL. Then change the record and keep the old server running until traffic there has stopped. Afterwards raise the TTL again.

Question: Logins over SSH take ten seconds, then work normally. What could be the cause?
Answer: Name resolution that times out, for example a reverse lookup of the client's address with a dead first name server. I would check `/etc/resolv.conf`, time a `dig -x` for the address, and look at the `UseDNS` setting of the SSH server.

## Ports, connections and testing tools
"The site is down" is not a diagnosis. Between a click and an answer lie a name, a route, a port, a program and its reply. This lesson gives you a tool for each step, so that you can say exactly which one fails.

### Ports and sockets

An address finds the machine, and a **port**, a number from 1 to 65535, finds the program on it. A program that waits for connections **listens** on a port. Ports below 1024 need root or a special right.

| Port | Service |
|---|---|
| 22 | SSH |
| 25, 587 | mail |
| 53 | DNS |
| 80, 443 | HTTP, HTTPS |
| 123 | time (NTP) |
| 3306, 5432 | MySQL, PostgreSQL |
| 6379 | Redis |

`ss` shows sockets, the ends of connections. It replaces `netstat`.

```text
$ sudo ss -ltnp
State   Recv-Q  Send-Q  Local Address:Port  Peer Address:Port  Process
LISTEN  0       511     0.0.0.0:80          0.0.0.0:*          nginx,pid=801
LISTEN  0       244     127.0.0.1:5432      0.0.0.0:*          postgres,pid=640
```

`-l` shows listening sockets, `-t` TCP, `-u` UDP, `-n` numbers and not names, and `-p` the process. The **local address** is the most important column. `0.0.0.0` means every IPv4 address of the machine, `[::]` all IPv6 addresses, and `127.0.0.1` only this machine itself. A database on `127.0.0.1` cannot be reached from another server, whatever the firewall says. That is one of the most frequent faults, above all in containers.

`ss -tn state established '( dport = :5432 )'` shows open connections to a database, and `ss -s` gives a summary.

### TCP in short

A TCP connection starts with three packets: SYN, SYN-ACK, ACK. The states you see in `ss` follow from this.

- `SYN-SENT` for a long time: you asked, and nobody answers. Think of a firewall.
- `ESTABLISHED`: the connection is open.
- `TIME-WAIT`: this side closed first and waits a minute for late packets. Thousands are normal on a busy client.
- `CLOSE-WAIT`: the other side closed, and the local **program** has not. If the number grows, the program has a bug.

UDP has no connection. A packet is sent, and no error does not mean that it arrived.

### Testing step by step

```bash
getent hosts shop.example.com
ping -c 3 192.0.2.10
nc -vz -w 3 192.0.2.10 443
curl -v --connect-timeout 5 https://shop.example.com/health
mtr -rwc 20 192.0.2.10
openssl s_client -connect shop.example.com:443 -servername shop.example.com
```

`ping` tests whether the machine answers. Many networks block it, so silence proves nothing. `nc -vz` only opens the port. `curl -v` shows every step of HTTP: name, connection, certificate, request and answer. `mtr` shows the way with loss at each station. `openssl s_client` shows the certificate.

What the failure looks like tells you where to search:

| Message | Meaning |
|---|---|
| Could not resolve host | DNS |
| No route to host | routing or neighbor, or a firewall that rejects |
| Connection refused | the machine answered, and nothing listens on that port |
| Connection timed out | no answer at all: usually a firewall that drops, or a wrong address |
| Connection reset by peer | the other side ended an open connection hard |
| HTTP 502, 503, 504 | the proxy works, and the program behind it does not |

`curl` can also measure where the time goes:

```bash
curl -o /dev/null -s -w '%{time_namelookup} %{time_connect} %{time_total}\n' \
  https://shop.example.com/
```

A high first number is DNS, a large step to the second is the network, and the rest is TLS and the server.

### Looking at packets

When both sides blame each other, `tcpdump` shows the truth.

```bash
sudo tcpdump -ni eth0 host 192.0.2.10 and port 443
sudo tcpdump -ni any port 53 -c 20
sudo tcpdump -i eth0 -w /tmp/case.pcap port 443
```

If you see SYN packets go out and nothing come back, the fault is on the way or on the other side. If you see nothing go out, it is on your machine. `-w` writes a file that Wireshark can open. Packets can hold passwords and personal data, so delete such files after use.

### Exercise

From a web server, `nc -vz db1 5432` says "Connection refused". On `db1`, `ss -ltn` shows `127.0.0.1:5432`. Explain it and name two changes that are needed.

### Solution

The name and the route work, because `db1` answered. PostgreSQL listens only on the loopback address, so for a connection from outside nothing is there. First set `listen_addresses` to the private address and restart it. Then allow the web server in `pg_hba.conf` and in the firewall, and nobody else. Listening on `0.0.0.0` without a firewall would open the database to everyone who can reach the machine.

### Key points

- `ss -ltnp` shows who listens on which address, and `127.0.0.1` can be reached only from the machine itself.
- "Refused" means that the host answered and nothing listens, and a timeout means that no answer came.
- A growing number of `CLOSE-WAIT` sockets points to a bug in the local program.
- Test in order: name, route, port, protocol, and use `tcpdump` when the sides disagree.

### Questions

Question: What is the difference between "connection refused" and "connection timed out"?
Answer: Refused means that a packet came back which said that nothing listens on the port, so the host can be reached. A timeout means that nothing came back, which points to a firewall that drops packets, a wrong address or a host that is down.

Question: A service runs and listens, works on the server itself, but not from outside. What do you check?
Answer: First the address it is bound to with `ss -ltnp`, because `127.0.0.1` is only local. Then the firewall on the host, then rules in the network or cloud. `tcpdump` on the server shows whether packets arrive at all.

Question: What does a large number of connections in CLOSE-WAIT mean?
Answer: The other side has closed the connection, and the local program has not called close. It leaks sockets and will reach its limit of open files. That is a fault in the program and not in the network.

Question: How do you find out which process uses port 8080?
Answer: `sudo ss -ltnp 'sport = :8080'` or `sudo lsof -i :8080`. Without root, the process name is missing for processes of other users.

## SSH keys, configuration and tunnels
**SSH** gives you a shell on a remote machine over an encrypted connection. It also copies files and carries other connections. It is the door to your servers, so it must be comfortable for you and closed for everyone else.

### Two identities

At the first contact, the **server** shows its **host key**, and SSH asks whether you trust it. The answer is kept in `~/.ssh/known_hosts`. If the key changes later, SSH refuses with a large warning. Either the server was built anew, or someone stands between you and it. Find out which. If the change is real, `ssh-keygen -R name` removes the old entry.

Then **you** prove who you are, best with a **key pair**. The private key stays on your computer. The public key goes to the server, into `~/.ssh/authorized_keys`. The server sends a challenge that only the private key can sign, so no secret travels over the network.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_work -C "sam laptop"
ssh-copy-id -i ~/.ssh/id_work.pub sam@server.example.com
ssh -i ~/.ssh/id_work sam@server.example.com
```

Protect the private key with a **passphrase**. `ssh-agent` holds the opened key in memory, so you type it once a day: `ssh-add ~/.ssh/id_work`. Use one key per person and device, never a shared one. Then you can remove a single one when a laptop is lost.

SSH is strict about modes. `~/.ssh` should be `700`, and `authorized_keys` and private keys `600`. If the home directory is writable for others, the server ignores the keys and asks for a password, without saying why. The reason is in the log of the server.

### The client's settings

```text
# ~/.ssh/config
Host shop
    HostName server.example.com
    User sam
    IdentityFile ~/.ssh/id_work

Host db1
    HostName 10.0.5.31
    User sam
    ProxyJump shop

Host *
    ServerAliveInterval 30
```

Now `ssh shop` is enough, and `scp`, `rsync` and `git` use the same names. `ProxyJump` goes through the first server to a machine that cannot be reached directly. The private key stays on your computer all the time. For each option the first match counts, so put special hosts first and `Host *` last.

### Tunnels

SSH can carry other connections.

```bash
ssh -L 8000:localhost:5432 db1
ssh -R 9000:localhost:3000 shop
ssh -N -D 1080 shop
```

`-L` opens port 8000 on **your** computer, and everything sent there comes out on `db1` and goes to its port 5432. So you can use a database that listens only on `127.0.0.1`, without opening it to the network. `-R` is the other direction: port 9000 on the server leads to your computer. `-D` offers a proxy. `-N` means no shell.

> `ssh -A` lends your agent to the server. Root on that server can then use your keys as long as you are connected. Use `ProxyJump` and not `-A`.

### Closing the door

```text
# /etc/ssh/sshd_config.d/10-hardening.conf
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
AllowGroups ssh-users
MaxAuthTries 3
X11Forwarding no
```

On the server, turn off passwords, so that guessing is pointless, and turn off direct logins as root, so that every login has a name. In `sshd_config` the first value found for an option wins, too. `sudo sshd -T` prints the settings that are really in effect.

Change such things in this order. Test the login with a key. Write the file. Run `sudo sshd -t`. Reload with `sudo systemctl reload ssh` (Debian) or `sshd` (Red Hat). **Keep the open session**, and try a new login in a second terminal. If that fails, the first one can repair it.

Another port only makes the log quieter. A firewall that allows SSH from known addresses or a VPN helps much more. `fail2ban` blocks addresses after several failed attempts.

In `authorized_keys` you can limit a key. This line lets a backup key run only one command:

```text
restrict,command="/srv/backup/receive.sh" ssh-ed25519 AAAA... backup@web1
```

### Exercise

A login with a key fails and the server asks for a password. Write down four checks in a sensible order.

### Solution

1. `ssh -v sam@server.example.com` shows which keys the client offers and what the server accepts. Often the wrong key is offered.
2. On the server, look into `~sam/.ssh/authorized_keys`: is the public key there, on one line?
3. Check modes and owners: home not writable for others, `.ssh` with `700`, the file with `600`, all owned by `sam`.
4. Read the log: `journalctl -u ssh` or `-u sshd`. It says for example "bad ownership or modes" or that the user is not in `AllowGroups`.

### Key points

- The host key proves the server to you, and your key pair proves you to the server.
- `~/.ssh/config` gives short names, and `ProxyJump` reaches machines behind another one.
- `ssh -L` brings a remote port to your computer without opening it to the network.
- Test with `sshd -t`, keep a session open, and try a new login before you close it.

### Questions

Question: How does login with a key work?
Answer: The server knows the public key. The client signs data that belongs to this connection with the private key, and the server checks the signature. The private key never leaves the client, so nothing that could be stolen passes over the network.

Question: SSH warns that the host key has changed. What do you do?
Answer: I do not accept it blindly, because it can mean that someone intercepts the connection. I check whether the server was rebuilt or got a new address, and compare the key's fingerprint over another channel. Only then do I remove the old entry with `ssh-keygen -R`.

Question: How do you reach a database that listens only on localhost of a remote server?
Answer: With a local tunnel: `ssh -L 8000:localhost:5432 server`, then connect the client to port 8000 on my computer. The database stays closed to the network, and the traffic is encrypted.

Question: What is the danger of agent forwarding?
Answer: While I am connected, root on the remote machine can use my agent to log in elsewhere as me, although they cannot read the key itself. `ProxyJump` avoids it, because the second login is done from my own computer.

## Firewalls with nftables, ufw and firewalld
Every open port is an offer to the whole network. A **firewall** decides which packets may enter or leave. The kernel does the filtering, in a part called **netfilter**, and several tools write the rules for it.

### Tools and layers

| Tool | Role |
|---|---|
| `nft` | the current tool for the kernel's rules (nftables) |
| `iptables` | the older tool, today often a translator to nftables |
| `ufw` | simple commands, common on Ubuntu |
| `firewalld` | zones and services, common in the Red Hat family |

Use **one** of them on a machine. Rules from several tools mix, and nobody understands the result. Docker writes its own rules too: a port published with `-p` can be open to the world although `ufw` says that it is closed. Publish on `127.0.0.1:8080:80` when only the local machine needs it.

### The idea

A good firewall follows one principle: **deny everything that comes in, and allow what you need**. Outgoing connections are usually allowed. The most important piece is the state of connections. The kernel remembers which connections exist, so the answers to your own requests can come in without a rule of their own.

### ufw

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 10.0.0.0/8 to any port 22 proto tcp
sudo ufw allow 80,443/tcp
sudo ufw enable
sudo ufw status numbered
sudo ufw delete 3
```

Allow SSH **before** `enable`, or you lock yourself out. `sudo ufw limit 22/tcp` allows SSH and slows down addresses that try too often.

### firewalld

```bash
sudo firewall-cmd --get-active-zones
sudo firewall-cmd --zone=public --add-service=https
sudo firewall-cmd --zone=public --add-service=https --permanent
sudo firewall-cmd --zone=public --remove-service=ssh --permanent
sudo firewall-cmd --reload
sudo firewall-cmd --list-all
```

A **zone** is a set of rules for a network, and each interface belongs to one. A change without `--permanent` acts now and is gone after a reload. With it, the change is only stored and acts after the next reload. Forgetting one of the two is the classic mistake here.

### nftables

The same policy, written directly:

```text
#!/usr/sbin/nft -f
flush ruleset

table inet filter {
    chain input {
        type filter hook input priority 0; policy drop;
        ct state established,related accept
        ct state invalid drop
        iif "lo" accept
        meta l4proto { icmp, ipv6-icmp } accept
        ip saddr 10.0.0.0/8 tcp dport 22 accept
        tcp dport { 80, 443 } accept
        limit rate 5/minute log prefix "dropped: "
    }
    chain forward {
        type filter hook forward priority 0; policy drop;
    }
}
```

Read it from top to bottom. A **table** holds chains. The table family `inet` covers IPv4 and IPv6 together. The chain `input` is attached to the point where packets for this machine arrive, and its **policy** says what happens when no rule fits: drop.

- `ct state established,related accept` lets answers in. It stands first, because most packets match it.
- `iif "lo"` allows the machine to talk to itself. Many programs break without it.
- ICMP reports errors, for example that a packet is too large. IPv6 does not work without it.
- The last rule logs some of what is dropped.

`sudo nft -c -f /etc/nftables.conf` checks the file, `sudo nft -f` loads it, and `sudo nft list ruleset` shows everything that is active, from all tools. Enable `nftables.service` so that it is loaded at boot.

### drop or reject

`drop` throws a packet away without a word, so the other side waits until its timeout. `reject` sends an answer, so it fails at once. Towards the internet, drop is common. Inside your own network, reject saves hours of searching, because a wrong rule shows up immediately.

### Not locking yourself out

When you change rules over SSH, arrange the way back first:

```bash
sudo systemd-run --on-active=5m nft flush ruleset
sudo nft -f /etc/nftables.conf
```

If your connection dies, all rules are removed after five minutes. If all is well, cancel the timer: `systemctl list-timers` shows its name, and `systemctl stop` on it ends it.

And there may be a second firewall in front: security groups in the cloud, or a device in the network. When your rules look right and the packets never arrive, `tcpdump` on the server tells you that they were stopped earlier. `tcpdump` sees incoming packets **before** the firewall of the host.

### Exercise

Write the `ufw` commands for a database server: PostgreSQL only from the two web servers `10.0.5.21` and `10.0.5.22`, SSH only from the administration network `10.0.9.0/24`, nothing else.

### Solution

```bash
sudo ufw default deny incoming
sudo ufw allow from 10.0.9.0/24 to any port 22 proto tcp
sudo ufw allow from 10.0.5.21 to any port 5432 proto tcp
sudo ufw allow from 10.0.5.22 to any port 5432 proto tcp
sudo ufw enable
sudo ufw status verbose
```

Test from an allowed and from a forbidden machine. A test only from the allowed one does not show whether the rest is really closed.

### Key points

- Deny all incoming traffic by default, and allow only what is needed, from where it is needed.
- Accept established connections first, and do not block loopback and ICMP.
- With `firewalld`, changes need `--permanent` to survive and a reload to act.
- Allow SSH before you turn the firewall on, and plan a way back.

### Questions

Question: Why does a firewall rule set begin with "accept established and related"?
Answer: The kernel tracks connections, so this one rule lets in all answers to connections that are already allowed. Without it, replies to the server's own requests would be dropped. It stands first because most packets match it, which is also fast.

Question: What is the difference between drop and reject?
Answer: Drop discards the packet silently, so the client waits for a timeout. Reject sends an error back, so the client fails at once. Reject makes faults easier to find inside a network, and drop tells a stranger a little less.

Question: Port 8080 is closed in ufw, but a Docker container is reachable on it from outside. Why?
Answer: Docker adds its own rules for published ports, and these packets are forwarded to the container and do not pass the input rules that ufw manages. Publish the port only on 127.0.0.1, or put rules into the chain that Docker reserves for the user.

Question: How do you change firewall rules on a remote server without the risk of losing access?
Answer: Keep a session open, check the syntax first, and schedule a job that removes the rules after some minutes. Apply the rules, test a new login, and only then cancel the job. Console access through the provider is the last way back.
