---
title: Interview preparation
level: advanced
---

## Quick review, tricky cases and scenarios on the mesh
A question about Istio often tests judgment: do you know when a mesh helps, and what it costs? The second focus is the search for errors, since the mesh adds a layer to every request. This lesson has the facts, the comparisons and some longer cases.

### The facts

| Term | Sentence |
|---|---|
| Data plane | the proxies that carry every request |
| Control plane | istiod: configures the proxies and signs certificates |
| VirtualService | where does a request go |
| DestinationRule | how is the target spoken to, and which subsets exist |
| Gateway | proxy at the edge of the mesh |
| PeerAuthentication | which traffic a workload accepts: STRICT or PERMISSIVE |
| RequestAuthentication | checks a token, if there is one |
| AuthorizationPolicy | who may do what |
| ServiceEntry | makes an external target known |
| Sidecar (object) | limits what a proxy must know |
| ztunnel, waypoint | the two layers of ambient mode |

### Cases that surprise people

- Without a `timeout`, a request waits without a limit from Istio, but some retries are on by default.
- `RequestAuthentication` alone lets requests without a token pass.
- `spec: {}` allows nothing, and `rules: [{}]` allows everything.
- Rules for routing are carried out by the caller, rules for access by the target.
- A new sidecar version needs a restart of the pod.
- All limits and counters exist separately in each proxy.
- Tracing needs programs that pass on headers.
- A short host name in a rule is completed with the namespace of the rule.
- `REGISTRY_ONLY` is not a barrier against an attacker in the pod.
- If `istiod` is down, traffic goes on, but no new pods with a sidecar can start.

### Comparisons

| Question | Answer in short |
|---|---|
| mesh or library | a library knows the program and needs no proxy, but each language needs its own; a mesh treats all in the same way |
| mesh or API gateway | the gateway stands at the edge and deals with clients, keys and plans; the mesh is for traffic between services |
| mTLS or NetworkPolicy | identity and encryption against addresses and ports; use both |
| Istio or Linkerd | more functions and more work, against fewer functions and an easier start |
| sidecar or ambient | fine settings for each pod, against fewer resources and no restarts |

### What interviewers listen for

- You name the caller's proxy and the target's proxy as two different places.
- You know the first commands: `istioctl analyze`, `proxy-status`, `proxy-config`.
- You separate identity (who), permission (may) and encryption (hidden).
- You mention the work for updates, since a mesh is not installed once and forgotten.

### How to answer "do you need a mesh?"

Do not say yes or no at once. Ask for the number of services, the languages, the demands on security and the experience of the team. Then name the smallest solution for the real need. A person who can say "not yet" sounds more experienced than one who installs everything.

### Exercise

Scenario: "We are a bank. An auditor demands that all internal traffic is encrypted and that it can be proved which service may call which. We have 80 services in 5 languages on Kubernetes. Make a plan."

### Solution

"This is a good case for a mesh: many languages, one rule for all, and a proof is needed. I would look at ambient mode first, because encryption and identity are the main points and we would not have to restart or enlarge 80 services. If we need functions that it lacks in our version, I take sidecars.

Step one is a test cluster and one unimportant namespace, only with metrics. Step two brings all namespaces into the mesh in permissive mode, and I measure which calls are still plain. Each service gets its own service account, because otherwise the identities are worth nothing. Step three is strict mode, namespace by namespace.

For the second demand, I derive the real calls from the metrics of some weeks. From these I write authorization rules as a proposal, and the teams confirm them. First they run as a dry run, then for real, with 'allow nothing' as the base. All rules are in Git with a review. This is the proof for the auditor: who approved which connection and when. A regular report shows that no plain traffic exists.

I also tell the auditor the limits. The mesh does not know which customer may see which account. This stays in the programs. As a second layer, I keep network policies, and the disk encryption is a separate subject.

Before the production, I need: several copies of the control plane, updates with revisions, an alert on the end of certificates, and people who can read a response flag."

This answer is good because it derives the technology from the demand, includes a proof, and names limits.

### Exercise

Scenario: "After the introduction of retries in the mesh, the database broke down during a short disturbance, although nothing else was changed." Explain it and propose a repair.

### Solution

A short disturbance made some requests fail. The proxies repeated them, and probably also the libraries in the programs. With three attempts in the proxy and three in the library, one request becomes nine, and with two layers of services 81. The database got many times its normal load in its weakest moment and could not recover. The repair: choose one layer for retries, only for requests that are safe to repeat, with one additional attempt. Set timeouts, so that waiting requests do not pile up. Limit the number of requests to the database service with `connectionPool`, so that too much is refused quickly. Then test it: inject 503 errors for a small share and watch how the number of requests to the database develops. It should grow only by this share.

### Key points

- Derive the mesh from a need, and name its price and its limits.
- Say which proxy carries out a rule: routing at the caller, access at the target.
- Start the search for errors with the question who answered.
- Retries, limits and timeouts belong together. One without the others does harm.

### Questions

Question: Describe the way of a request from one service to another in a sidecar mesh.
Answer: The program calls the service name. The kernel redirects the connection to its proxy. The proxy finds the route, chooses a pod, and opens an mTLS connection to the proxy there. This one checks the certificate and the authorization policies and passes the request to the program. The answer goes back the same way, and both proxies count it.

Question: Your team has eight services in one language and wants Istio for retries and metrics. What do you advise?
Answer: Not to begin with it. A common library or OpenTelemetry gives both with less operation. I would look again when there are more languages, strict rules for encryption between services, or canary releases for many teams.

Question: How would you find out in five minutes whether a slow request is slow in the program or in the mesh?
Answer: I compare the duration in the access logs of both proxies and the time that the target's proxy measured for the program itself. If the program takes nearly all of the time, the mesh is not the reason. A direct call inside the target pod confirms it.

Question: Which parts of security remain in the program when you have a mesh?
Answer: The decision whether this user may see this data, checking the input, protection of secrets and safe queries. The mesh knows services and perhaps a role from a token, but not the ownership of a record.

Question: What can go wrong when mTLS is switched to STRICT, and how do you prepare?
Answer: Callers without a proxy lose their connection: monitoring, old jobs, load balancers that go directly to pods. I look in the metrics for traffic without mutual TLS, bring these callers into the mesh or define exceptions for single ports, and switch one namespace after the other.
