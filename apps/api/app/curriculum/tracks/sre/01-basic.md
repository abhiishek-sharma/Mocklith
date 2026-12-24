---
title: The basics
level: basic
---

## Indicators, objectives and agreements
A service level indicator, or SLI, is a measurement of what users get, such as the share of requests that succeed. A service level objective, or SLO, is the target you set for it, for example 99.9 percent over 30 days. A service level agreement, or SLA, is a promise to customers with a consequence if you miss it, so it is usually looser than your own SLO. Measure as close to the user as you can. A server can report full health while users see errors from a broken load balancer in front of it.

### Key points

- It gives you warning and time to act.

### Questions

Question: Why should the internal objective usually be stricter than the promise in the customer agreement?
Answer: It gives you warning and time to act. You notice that you missed your own target while you are still inside the promise, before customers are owed anything.

## Error budgets
No service is perfect, and each extra nine costs much more than the last. An error budget is the failure that your objective allows. A 99.9 percent objective allows 0.1 percent of requests to fail. While budget is left, the team can take risks and ship often. When it is spent, the team slows risky changes and works on reliability. This turns an argument between "ship faster" and "be careful" into a number that both sides agreed on earlier. The trap is a budget with no agreed result: if nothing changes when it runs out, it is only a chart.

```python
minutes = 30 * 24 * 60
for target in (0.99, 0.999, 0.9999):
    print(f"{target:.2%} allows {minutes * (1 - target):.1f} minutes of full outage")
```

Output:
```text
99.00% allows 432.0 minutes of full outage
99.90% allows 43.2 minutes of full outage
99.99% allows 4.3 minutes of full outage
```

### Key points

- It gives both a shared rule that they agreed on before.

### Questions

Question: How does an error budget help when one team wants to release faster and another wants more stability?
Answer: It gives both a shared rule that they agreed on before. If budget is left, releasing is fine; if it is spent, reliability work comes first. The decision rests on user impact, not on who argues better.

## Being on call
On call means that one person is responsible for urgent problems during a set period. Their first job is to reduce harm to users, not to find the deepest cause. They need three things: alerts that matter, access to the systems, and short instructions called runbooks. They also need a second person to call when they are stuck. After each shift, the team should fix what woke people for no reason. Too many pages make people tired, and tired people start to ignore alerts. Repeated manual work, called toil, should be automated or removed instead of being accepted as normal.

### Key points

- Roll back first if it is safe, because the first job is to stop the harm to users.

### Questions

Question: You are on call and errors rise just after a release. Do you look for the bug first or roll back first, and why?
Answer: Roll back first if it is safe, because the first job is to stop the harm to users. You can search for the cause afterwards, with logs and the old version running.
