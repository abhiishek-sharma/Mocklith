---
title: In depth
level: advanced
---

## Story points, velocity and forecasts
Story points estimate the size of work compared with other work, not hours. Their best use is the conversation. If one person says 2 and another says 8, they see different work, and that is worth finding out early. Velocity is the number of points a team finishes per sprint. It helps that team to plan its next sprint. It is not a measure of how good a team is, and you cannot compare teams, because each has its own scale. If managers set velocity as a target, estimates grow and nothing else does.

For a longer forecast, look at how many items the team finished in past weeks and give a range with a level of confidence, such as "likely by the end of May, almost surely by mid June". One exact date hides the risk. Update the forecast when the scope changes, and say so openly. Counting finished items often forecasts about as well as points when stories are of similar size.

### Key points

- Points are a private scale of each team, so the numbers cannot be compared.

### Questions

Question: A manager wants to compare two teams by their velocity. What do you answer?
Answer: Points are a private scale of each team, so the numbers cannot be compared. As a target, velocity also pushes people to raise their estimates. Compare results such as delivered value, time to deliver or quality instead.

## Cycle time and limits on open work
Cycle time is how long an item takes from start to finish. For most items, much of that time is waiting: for a review, a decision or a test system. The number of open items has a direct effect. In a steady system, average cycle time equals the average number of items in progress divided by the average number finished per day. So a team that starts more work does not finish sooner. It makes everything take longer. A limit per column forces people to help finish items before they start new ones, and it shows where work piles up.

Keep the workflow in Jira close to how work really moves. A status for each small step, with required fields and approvals, makes people move cards only when someone asks, and then the numbers are wrong. Look at percentiles, not only the average, since a few very old items hide in it. Use the data to improve the system, not to judge individuals.

```python
def cycle_time(in_progress, finished_per_day):
    return in_progress / finished_per_day


print("12 open items:", cycle_time(12, 2), "days")
print("6 open items:", cycle_time(6, 2), "days")
```

Output:
```text
12 open items: 6.0 days
6 open items: 3.0 days
```

### Key points

- If the team finishes work at the same rate, fewer open items means each one waits less.

### Questions

Question: Why can a team deliver each item sooner by starting fewer items at once?
Answer: If the team finishes work at the same rate, fewer open items means each one waits less. Average time per item is the items in progress divided by the items finished per day, so halving the open work halves the time.
