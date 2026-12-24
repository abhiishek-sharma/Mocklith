---
title: Going further
level: intermediate
---

## How DNS answers and caches
Your computer asks a resolver, and the resolver asks step by step: a root server, the server for `.com`, and then the server responsible for the domain. The answer has a type. `A` and `AAAA` give addresses, `CNAME` points to another name, and `MX` names mail servers. Each answer also has a TTL, the time it may be cached. Caches make DNS fast and changes slow. If a record has a TTL of one day, some users can go to the old address for a day after you change it. So lower the TTL well before a move, wait until the old one has passed, change the record, and keep the old server running for a while. Programs may also cache addresses on their own.

```bash
dig +noall +answer example.com A
dig +trace example.com
```

### Key points

- Lower the TTL to a few minutes at least a day before the move, so that old cached answers have ended.

### Questions

Question: You move a site to a new server next week, and the DNS record has a TTL of 24 hours. What do you do, and when?
Answer: Lower the TTL to a few minutes at least a day before the move, so that old cached answers have ended. Then change the record, and keep the old server running until its traffic stops.

## What TLS gives you
TLS does three things: it hides the content, it detects changes on the way, and it proves which server you talk to. The proof is a certificate, signed by an authority that your computer trusts, or by a chain that leads to one. The client also checks the name and the dates. Then both sides agree on fresh keys for this connection, so stealing the server's private key later does not open recorded traffic in modern TLS. TLS 1.3 needs one round trip for a new connection. A classic mistake is a server that does not send the intermediate certificate: many browsers still manage, but other programs fail. Never solve a certificate error by switching the check off, because then anyone in the middle can read and change the data.

```bash
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null |
  openssl x509 -noout -subject -issuer -dates
```

### Key points

- You no longer know who is on the other side.

### Questions

Question: A colleague fixes a certificate error by turning off certificate checks. The traffic is still encrypted, so what is the problem?
Answer: You no longer know who is on the other side. An attacker in the middle can show their own certificate, read everything and pass it on. Fix the certificate or the trust settings instead.

## HTTP versions and waiting
HTTP/1.1 keeps a connection open for several requests, but handles them one after another. A slow answer holds up the next one, so browsers open several connections. HTTP/2 sends many requests at the same time over one connection and compresses the headers. One weakness is left: TCP delivers bytes in order, so one lost packet stops all requests on that connection until it is sent again. HTTP/3 runs over QUIC, which uses UDP and treats each request as its own stream, so a loss stops only the stream it belongs to. It helps most on poor mobile networks. In every version, the meaning of methods and status codes stays the same, so your application code rarely changes.

```bash
curl --http2 --head https://example.com
curl --http3 --head https://example.com     # only if curl was built with it
```

### Key points

- With HTTP/2 all requests share one TCP connection, so one lost packet stops them all.

### Questions

Question: HTTP/2 already sends many requests in parallel. What problem does HTTP/3 solve in addition?
Answer: With HTTP/2 all requests share one TCP connection, so one lost packet stops them all. HTTP/3 uses QUIC with separate streams, so a lost packet delays only the streams whose data it carried.
