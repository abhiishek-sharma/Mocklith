---
title: Worked incidents
level: advanced
---

## Incident: slow after a harmless release
In this chapter you go through incidents step by step, as they really happen: with wrong ideas and missing information. Stop at each question and answer it yourself before you read on.

### The start

It is Tuesday, 10:20. You are on call for a booking platform. The alert says: "Search: burn rate 16, 1.6 percent of requests are slower than 1 second or fail, for 20 minutes." The objective is 99.9 percent.

You open the dashboard:

```text
requests per second      420   (last week: 415)
errors                   0.2 %
p50                      85 ms (last week: 80)
p95                      610 ms (last week: 240)
p99                      4.8 s  (last week: 600 ms)
processor, web servers   38 %
last release             search 5.12 at 09:55, by Li
```

**Question: What do these numbers tell you, and what do you do first?**

The traffic is normal, so it is no overload from outside. p50 is nearly normal and p99 is terrible, so a small group of requests is very slow. The processor is quiet, so the slow ones are waiting for something. And there was a release 25 minutes ago, before the rise.

First you judge the size: about 7 of 420 requests per second are bad. Search is limited but works. That is severity 2. You write it in the channel, ask Li to join, and look at what is in release 5.12: "a new text on the filter page". It sounds harmless.

### Roll back or search?

**Question: The change sounds harmless. Do you roll back?**

Yes. The time fits, a rollback takes four minutes, and nothing speaks against it, since the release has no change of the database. "Harmless" is only an opinion.

At 10:31, version 5.11 runs everywhere. At 10:38, p99 is still at 4.7 seconds. The rollback did not help.

This is an important moment. You learned something: the release is not the cause, or the effect remains after the rollback. Write it down, and look at the time line again, now more exactly:

```text
09:40  p99 begins to rise slowly
09:55  release 5.12
10:00  alert limit passed for the first time
```

The rise began **before** the release. The first look was at the wrong period. Always widen the time range until you see the normal state.

### Splitting

You split the slow requests by the fields in the logs. By server: equal. By country: equal. By kind of request: 96 percent of the slow ones are searches with the filter "with pool". A trace of such a request:

```text
search request               4,730 ms
  check user                     4 ms
  database: hotels            4,690 ms
  render                         21 ms
```

**Question: One query is slow, but only for one filter. What are possible reasons?**

The plan of the query changed, an index is missing, a lock holds it, or the amount of data for this filter grew. You ask the database what it is doing at the moment. Many sessions run the same query, and none is waiting for a lock. `EXPLAIN` shows a sequential scan over 9 million rows. Yesterday, an index was used.

What changed at 09:40? The list of changes does not show anything for the database. You ask in the channel of the data team: "Did anyone do something with the table `hotel_features` this morning?" The answer: "Yes, we loaded the features of a new partner, 3 million rows, finished at 09:38."

### The cause and the repair

The database keeps statistics about each table, to choose a plan. After the big import, they no longer fitted the data, so the planner estimated the number of rows wrongly and chose a bad plan. The command `ANALYZE hotel_features` collects new statistics. It takes 20 seconds and does not lock the table for reading. At 10:52, p99 falls to 500 milliseconds. At 11:10, you close the incident.

### Afterwards

The review collects:

- **What went well**: the alert came early, and the rollback was quick, although it did not help.
- **What went badly**: 11 minutes were lost, because the time range was too short. Imports are not visible in the list of changes. The data team did not know that the search depends on this table.
- **Actions**: imports write an annotation into the dashboards. The import job ends with `ANALYZE`. An alert as a ticket reports queries whose average duration has grown by a factor of five.

The database would have updated the statistics by itself some time later. Then the problem would have disappeared without a reason, and would have come back with the next partner. "It went away" is not an end.

### Exercise

Change one fact: the rollback at 10:31 **does** help, and p99 is normal at 10:36. You still do not understand how a new text can make a search slow. Do you close the incident? What do you do next?

### Solution

Users are fine, so the incident can be closed after some time of watching. The search for the cause goes on as normal work, and version 5.12 must not be released again before it is understood. Compare the two versions exactly: the complete list of changes, also libraries and configuration that came with the build. "A new text" is often only the description, while the build also contained a newer library or another setting. Repeat the release in the test system with real amounts of data and look at the queries. It is also possible that the restart helped, and not the older version. A restart of 5.11 in the test, or one server with 5.12 in production, shows the difference.

### Key points

- Widen the time range until you see the normal state before the start.
- A normal p50 with a bad p99 means a small group of slow requests, so split by fields.
- A quick, safe rollback is right even if the release looks harmless, and its failure is information.
- Data imports are changes too.
- A problem that disappears without a reason comes back.

### Questions

Question: You rolled back the last release, and the problem is still there. What now?
Answer: I note that the release is probably not the cause and check the time line again with a wider range, to find the real start. Then I look for other changes, such as data imports, configuration or providers, and split the bad requests by fields until a pattern appears.

Question: Why can a query become slow without any change in the code?
Answer: The data changed: the table grew, the spread of values is different, or statistics are old, so the planner chooses another plan. Also locks, a full cache or a missing index after a migration are possible. I compare the plan with an earlier one.

Question: The median latency is normal and the p99 is ten times higher. What does that suggest?
Answer: Most requests are healthy, and a small group is slow. So it is not a general overload. I look for what the slow ones have in common, such as one server, one customer, one kind of query or one dependency.

## Incident: the storm after a short interruption
Friday, 18:02, the busiest hour of a food delivery service. The network team replaces a switch, and for 40 seconds the services cannot reach the database. "Everything is back", they write at 18:03. At 18:15, nothing works.

### The picture

```text
orders per minute              0     (normal: 900)
requests at the gateway        6 times the normal value
order service                  100 % busy, 97 % timeouts after 5 s
database connections           500 of 500 in use
database processor             100 %
database, queries per second   5 times the normal value
```

**Question: The original fault lasted 40 seconds. Why is everything still down 12 minutes later?**

During the 40 seconds, requests failed. The apps on the phones tried again, three times each. The gateway tried twice. The order service tried each query three times. When the database came back, it did not get the normal load but a wave of repeated requests. It became slow, so new requests ran into timeouts, so they were repeated too. The cause is gone, and the load holds itself up. You know the name from the lesson on overload: a metastable failure.

Waiting does not help. Restarting the order service does not help either, because the wave hits it again after the start.

### Wrong ideas

In the channel, there are three proposals:

1. "Let us double the number of order servers."
2. "Let us raise the connections of the database from 500 to 2000."
3. "Let us raise the timeout from 5 to 30 seconds, then the requests will get through."

**Question: What happens with each?**

(1) More servers send more queries to a database that is already full. It gets worse. (2) 2000 connections share the same processor. Each query gets even slower, and memory may run out. (3) Requests stay in the system six times longer, so far more are waiting at once, and users leave long before 30 seconds.

All three increase the work in the system. The solution must do the opposite.

### The way out

You are the commander. You say: "We cut the traffic to 10 percent at the gateway. Nobody restarts anything."

```text
18:21  gateway lets 10 % through, all others get at once:
       "We are very busy, please try again in a few minutes."
18:22  retries in the gateway switched off with a flag
18:23  waiting queries in the database fall from 480 to 12
18:25  queries per second normal for this load, no timeouts
18:26  25 %
18:29  50 %, database at 70 %, short rise of latency
18:34  75 %
18:40  100 %
18:55  incident closed
```

After each step, you wait until the latency is calm. At 50 percent, the caches are still filling, so the database has more work than usual. If you go up too fast there, the storm starts again.

**Question: Who are the 10 percent?**

If possible, not at random. Let users with an order in progress through first, so that the food that is being cooked is delivered. If the gateway cannot distinguish, a random share is still far better than nothing for anyone.

### Communication

18:20: "Since 18:02, orders are not possible. We know the reason and are bringing the service back step by step. Orders that were accepted before 18:02 are being delivered. Next message at 18:40." The third sentence is what most callers want to know. It takes the pressure off the support.

### The review

One line of arithmetic explains the storm: 3 attempts in the app, 2 in the gateway, 3 in the service give up to 18 queries for each request. The actions follow from this:

| Weakness | Action |
|---|---|
| retries on three layers | only the app tries again, with backoff and jitter, and the gateway has a budget of 10 percent |
| no limit in the order service | at most 200 requests at once, the rest gets 503 at once |
| 40 seconds bring everything down | a circuit breaker in front of the database |
| cutting the traffic took 6 minutes to find | a ready switch in the gateway, with a runbook, practiced every three months |
| work on the network at the busiest hour | a calendar of busy hours that is binding for all teams |

The interruption of 40 seconds will happen again, in some form. With these changes it costs one minute instead of forty.

### Exercise

After the incident, somebody proposes: "Each app should wait exactly 60 seconds before it tries again. Then the database has time to recover." Judge this proposal.

### Solution

The pause is long enough, but it is the same for everyone. All apps that failed at 18:02:10 come back at 18:03:10 in the same second, and the wave repeats every minute. A random part is needed, for example between 10 and 90 seconds. Also, 60 seconds is long for a person after a single lost packet. Better is a first quick attempt after about a second with jitter, then growing pauses, and a message with a button instead of endless automatic attempts. And the server should be able to say "please wait longer" with `Retry-After`, so that the pause can be steered without a new version of the app.

### Key points

- After an interruption, retries can keep a system down although the cause is gone.
- More servers, more connections and longer timeouts make an overload of a shared database worse.
- Cut the traffic, let the system calm down, and raise the traffic in steps.
- Multiply the attempts of all layers to see the size of the storm.
- Prepare and practice the switch that limits the traffic.

### Questions

Question: The database is overloaded. Why is it wrong to add more application servers or connections?
Answer: Both send more parallel work to the part that is already the bottleneck. Queries then compete for the same processor and get slower, so more time out and are repeated. I reduce the load first, with limits or load shedding, and look for expensive queries.

Question: How do you bring a system back after a retry storm?
Answer: I block most of the traffic at the entrance with a quick, friendly answer and turn off retries where possible. When the queues are empty and latency is normal, I raise the share in steps such as 10, 25, 50 and 100 percent, waiting at each step, because caches must fill.

Question: Which changes prevent the next storm?
Answer: Retry in one layer only, with exponential backoff, jitter and a budget. Limits for parallel requests, circuit breakers, and quick refusal under overload. And a tested switch that limits the traffic at the gateway.

## Incidents: certificates, full disks, slow leaks and a failed zone
Four shorter cases. Each has a typical picture that you should recognize, and each teaches another kind of prevention.

### Case 1: everything stops at midnight

00:00:00 UTC, all calls from the shop to the payment service fail. No release, no load. The log of the shop says `certificate has expired`.

An exact round time and a complete stop point to something with a date: a certificate, a token, a license, a password with a time limit. The public certificates were renewed automatically. This one is internal, was made by hand three years ago for 1095 days, and nobody remembered it.

**Repair**: issue a new certificate, install it, reload the service. It took 70 minutes, because the only person with access to the internal certificate authority was asleep. In the meantime, somebody suggested switching off the check of certificates. Do not do this for payments. It would open the connection to an attacker, and such a "temporary" setting stays for years.

**Prevention**: every certificate is renewed by a program, long before its end. A probe checks the end date of **all** addresses, also internal ones, with a ticket at 21 days and a page at 2. Two people can issue certificates, and the runbook was tested.

### Case 2: the disk that is not full

A server reports `No space left on device`. But `df -h` shows 40 percent free. Three possible reasons:

```bash
df -h /var
df -i /var
lsof +L1
```

`df -i` shows the **inodes**, the entries for files. Millions of tiny files can use them all while space is left. `lsof +L1` shows deleted files that a program still holds open: the space is used until the program closes them. And quotas or a limit of the container can stop the writing as well.

Here, a program wrote one small file per request into `/var/cache/shop` and never deleted any: 6.5 million files. The first help is to delete old ones in portions. The lasting one is a limit in the program.

**Prevention**: alerts on space **and** inodes, with a forecast instead of a fixed limit. Give logs and temporary files their own disk, so that they cannot stop the database.

### Case 3: the leak

Every two to three days, a service gets slow for ten minutes and then recovers. Nobody has found anything. The memory over two weeks looks like the teeth of a saw: it rises slowly, then falls suddenly.

The service leaks memory. Shortly before the limit, it spends most of its time cleaning up memory, which is the slow phase. Then the system stops it, and it is restarted, which is the "recovery". The restarts were visible in a metric that nobody watched.

**First help**: more servers restarted at different times, before the limit, so that users notice nothing. **Cause**: compare two memory profiles, taken two hours apart, and see which objects grow. Here it was a cache without a limit, with one entry per customer. **Prevention**: a limit for each cache, a soak test of 12 hours before big releases, and a ticket if a service restarts more often than it is released.

### Case 4: one zone is missing

03:40. A third of the servers does not answer. The provider reports a power failure in one zone. Your service runs in three zones, so this should be harmless. But 20 percent of the requests fail.

You split the errors: only requests that need the session store fail. Its primary node was in the failed zone. The two others wait, because the automatic switch had been turned off two months ago during maintenance, and was never turned on again.

**Repair**: start the switch by hand with the runbook. It takes 4 minutes, after 25 minutes of searching. Then you check the capacity: the two remaining zones are at 85 percent, and in the morning the traffic will double. So you order more servers in these zones **now**. You are not alone: all customers of the provider want to do the same, and in the most wanted sizes there is nothing left at 06:00.

**Prevention**: a regular test that checks whether the switch is active, not just whether it exists. A test every quarter that takes a zone out of service. Enough capacity that is already running, because in the emergency you cannot count on getting more.

### The common thread

| Case | What was known, but not seen |
|---|---|
| certificate | the end date was in the file for three years |
| inodes | the number grew every day |
| leak | the restarts were in the metrics |
| zone | the switch was off for two months |

In all four, the information existed weeks before. Good reliability work often means to make such quiet facts loud, at a time when nobody is in a hurry.

### Exercise

Write a list of five things in a system that have a date or a limit and stop everything when it is reached. For each, name a check that warns early.

### Solution

- **Certificates and tokens**: a probe with the remaining days for each address, and a list of all tokens with their end.
- **Disks and inodes**: a forecast for the next days from the trend.
- **Numbers in a database**: an ID column with 32 bits ends at about 2.1 billion. A weekly check of the highest value, with a ticket at 50 percent.
- **Quotas at the cloud provider**: compare use and quota every day, ticket at 70 percent.
- **Domains**: a check of the end of the registration, automatic renewal, and a payment method that is not the card of a former colleague.

Others are licenses, the number of connections, the maximum size of a message, and accounts of people who leave.

### Key points

- A stop at an exact round time points to something with an end date.
- "No space left" can mean inodes, deleted open files or a quota.
- A saw blade in the memory chart is a leak with restarts.
- A protection that is not checked regularly may have been off for months.
- In an outage of a zone, extra capacity may not be available, so it must already run.

### Questions

Question: A server says "No space left on device", but df shows free space. What do you check?
Answer: The inodes with `df -i`, because many small files can use them up. Then deleted files that are still open, with `lsof +L1`, since their space is free only after the program closes them. Then quotas and limits of the container, and whether I look at the right mount point.

Question: A certificate expired and payments fail. A colleague suggests turning off certificate checks for an hour. What do you say?
Answer: No, because then anyone in the path could read or change payment data, and such settings tend to stay. I issue a new certificate as quickly as possible, and meanwhile offer another way, such as keeping orders for a later payment. Afterwards we automate the renewal and monitor the end dates.

Question: You run in three zones and one fails, but users still see errors. Why might that be?
Answer: Some part was not really redundant: a primary database or session store in that zone, a failover that does not work, or too little capacity in the others. Clients may also still send requests to dead addresses. Only a regular test of a zone failure shows such gaps.
