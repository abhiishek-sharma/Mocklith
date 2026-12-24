---
title: Going further
level: intermediate
---

## Alert on symptoms, not causes
A symptom is what users feel, such as failed checkouts or slow pages. A cause is something inside, such as high CPU. Page people for symptoms. High CPU may be harmless, and a failure you never imagined will still show up as a symptom. Put causes on dashboards, where they help you find the reason. An alert that wakes someone should be urgent, need a person and have an action. If it can wait until morning, make it a ticket. A few cause alerts are worth a page when they predict certain harm, such as a disk that will be full in a few hours.

```yaml
- alert: CheckoutFailing
  expr: job:checkout_errors:ratio5m > 0.02
  for: 5m
  labels:
    severity: page
  annotations:
    summary: Customers cannot finish checkout
    runbook: https://runbooks.example.com/checkout
```

### Key points

- Page on what users feel, such as error rate or response time, and move the CPU number to a dashboard.

### Questions

Question: Your team gets paged every time CPU passes 90 percent, and usually nothing is wrong. What would you change?
Answer: Page on what users feel, such as error rate or response time, and move the CPU number to a dashboard. Then every page means real harm, and people keep trusting the alerts.

## Roles during an incident
Large incidents go wrong when everybody debugs and nobody leads. Name an incident lead who decides priorities and does not type commands. Others investigate, and one person writes updates for support and customers. In a small team one person may hold two roles, but say so aloud. Keep one channel and write down each action with its time, because this record helps the next person and the later review. Give updates at a fixed rhythm even when there is no news. The trap is several people changing things at once: when it improves, nobody knows why, and one change can hide another.

### Key points

- Debugging takes full attention, so they would lose sight of priorities, other people's work and communication.

### Questions

Question: Why should the person who leads a big incident avoid debugging it themselves?
Answer: Debugging takes full attention, so they would lose sight of priorities, other people's work and communication. The lead keeps the overall picture and coordinates changes, so that two people do not work against each other.

## Blameless postmortems
A postmortem is a written review after an incident. It says what users felt, a timeline, what made the failure possible, what went well and what will change. Blameless means that you assume people acted reasonably with what they knew. If you punish the person who ran the command, the next person hides a mistake and you learn nothing. Ask why the system let one command do so much damage. Serious failures usually have several causes, so do not stop at the first. End with a few actions, each with an owner and a date. "Be more careful" is not an action.

### Key points

- It asks why the mistake was easy and why the damage was large, for example unclear names, wide access rights, no confirmation step or slow restore.

### Questions

Question: An engineer deleted the wrong database during maintenance. What does a useful postmortem ask, instead of who did it?
Answer: It asks why the mistake was easy and why the damage was large, for example unclear names, wide access rights, no confirmation step or slow restore. The actions change those things, each with an owner and a date.
