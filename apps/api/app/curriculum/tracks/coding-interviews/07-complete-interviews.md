---
title: Complete interviews to read along
level: advanced
---

## Interview transcript: a stretch of quiet rides
This is a complete invented interview with comments. Cover the answers and say your own first. The aim is to see how the steps flow into each other, and not to learn the sentences.

### Understand and ask

**Interviewer:** You get the delays of a bus, in minutes, one number for each ride of a day. Find the longest stretch of rides in a row whose delays add up to at most T minutes.

**Candidate:** So for the delays 3, 1, 2, 0, 6 and T = 4, I look for neighbors. 1, 2, 0 add up to 3, that is three rides. 3, 1 is only two. So the answer would be 3. Do I return the length or the rides?

**Interviewer:** The length is enough.

**Candidate:** Can a delay be negative, if a bus is early?

**Interviewer:** Good question. Assume that early counts as zero.

**Candidate:** Then all numbers are zero or larger. That helps, because the sum can only grow when I add a ride. How many rides are there at most?

**Interviewer:** Let us say up to a million, over a whole year.

*Comment:* Under two minutes. The question about negative numbers decides the method, and the candidate says why.

### Example and first idea

**Candidate:** I write down the example, and an ugly one: a single ride of 9 with T = 4 gives 0, because no ride fits. The simple way is to begin at each ride and add until it is too much. In the worst case that is quadratic, with a million rides about 10^12 steps. Too slow.

What is repeated? If I begin at ride 0 and get to ride 5, and then begin at ride 1, I add rides 1 to 5 again. Instead I can take away ride 0 from the sum. So a window: extend it on the right, and if the sum is over T, move the left border until it fits again. Shall I write that?

**Interviewer:** Yes, please.

*Comment:* The better idea is derived from the repeated work. The question at the end gets the agreement.

### Code while speaking

```python
def longest_quiet_stretch(delays, limit):
    longest = 0
    total = 0
    left = 0
    for right, delay in enumerate(delays):
        total += delay
        while total > limit:
            total -= delays[left]
            left += 1
        longest = max(longest, right - left + 1)
    return longest


print(longest_quiet_stretch([3, 1, 2, 0, 6], 4))
print(longest_quiet_stretch([9], 4), longest_quiet_stretch([], 4))
```

Output:
```text
3
0 0
```

**Candidate:** After the inner loop, the window from left to right always fits. So I may measure there. If a single ride is too large, left goes one beyond right, and the length is 0.

**Interviewer:** Can the inner loop run beyond the end?

**Candidate:** Let me check. For the ride 9: the total is 9, over 4. I take away 9, the total is 0, left is 1. 0 is not over 4, so the loop stops. If the window is empty, the total is 0, and the limit is not negative. If the limit could be negative, it would run on and leave the list. Shall I catch that?

**Interviewer:** Say it, that is enough.

*Comment:* The question was a hint. The candidate does not say "no, it is fine", but goes through the case and finds the hidden assumption.

### Test and cost

**Candidate:** I will go through the example. Right 0: total 3, length 1. Right 1: total 4, still allowed, length 2. Right 2: total 6, too much, minus 3 is 3, left 1, length 2. Right 3: total 3, length 3. Right 4: total 9, I remove 1, 2, 0, total 6, still too much, remove 6, total 0, length 0. The longest is 3. That is right.

It looks like two nested loops, but left only moves forward, at most n times over the whole run. So linear time and constant memory. Each ride must be read once, so it cannot be faster.

### The change

**Interviewer:** Now early buses do count as negative. What happens?

**Candidate:** Then the sum no longer only grows. Take 5, -3 with T = 2. After 5 I would shrink to nothing, although both together are 2. So the window is wrong. I would work with sums from the beginning: a stretch is the difference between two such sums, and for each end I look for the earliest start whose sum is at least the current sum minus T.

**Interviewer:** How do you find it quickly?

**Candidate:** The earliest start with a sum that is large enough. If a later start does not have a larger sum than one before it, it is never better. So I only have to keep the starts at which the sum reaches a new maximum. Their sums grow, so I can use binary search among them. That gives n log n in total. Shall I write it?

**Interviewer:** No, the idea is enough. Thank you.

*Comment:* First a counterexample, then the broken assumption, then a way. The last idea is difficult, and it is fine to reach only half of it. "I need the earliest start with a sum that is large enough" would already have been a good result.

### Exercise

Write down which of the four areas (problem solving, coding, testing, communication) got evidence at which moment. Then find one thing that the candidate could have done better.

### Solution

Problem solving: the question about negative numbers, the step from repeated work to the window, the counterexample. Coding: short, clear names, no special cases. Testing: the ugly example, the check of the inner loop, the walk through the example. Communication: asked for agreement, reacted to the hint, named the cost without being asked. Better: the candidate could have suggested what to do with a negative limit already at the beginning, for example "I assume that T is not negative". The question about the number of rides could also have come first, since it rules out the quadratic way at once.

### Key points

- The questions at the beginning choose the method, and you should say why.
- Derive the better solution aloud from the repeated work of the simple one.
- Answer a doubt from the interviewer by going through a case.
- For a change, first show with a small counterexample what breaks.

### Questions

Question: Why may the left border of the window only move forward in this problem?
Answer: All delays are zero or larger. If a window that starts at left is too large, it stays too large when I extend it on the right, so no later end can use this start. Therefore I never have to go back, and the whole run is linear.

Question: The interviewer asks if your inner loop can leave the list. How do you find the answer?
Answer: I take the most extreme case, a single element that is too large, and go through it. After removing it, the sum is 0, and the condition no longer holds as long as the limit is not negative. So I also find the assumption that I have to state.

Question: How do you show quickly that a sliding window fails with negative numbers?
Answer: With a small counterexample such as 5, -3 and the limit 2. The window throws away the 5 because it is too large on its own, although both numbers together are allowed. So shrinking early can lose the right answer.

## Interview transcript: stuck, a hint and a second task
In this second invented interview, not everything goes well, and it still ends well. The task is built on the vans from the lesson about reading a problem.

### The task

**Interviewer:** Parcels are loaded into vans in a given order. You have D vans, and all of them have the same capacity. What is the smallest capacity with which all parcels can be transported?

**Candidate:** The order stays, so each van gets a contiguous part. For the weights 4, 3, 5, 2, 6 and three vans... with capacity 8: 4 and 3, then 5 and 2, then 6. That works. With 7: 4 and 3 are 7, 5 and 2 are 7, 6. That works too. With 6: 4, then 3, then 5, then... no, 3 and 5 are 8. 4, 3, 5, 2 would need four vans already. So 7.

**Interviewer:** Right.

**Candidate:** Is there at least one van? And how many parcels?

**Interviewer:** Yes. Up to 100,000 parcels, each up to 1,000 kilograms.

### The wrong way

**Candidate:** The simple way: try all places where I can cut the row into D parts. That is far too many. My first thought is to divide the total by D. 20 divided by 3 is about 6.7, so I fill each van up to roughly 7. *(Tries it.)* Let me test that with 1, 1, 10 and two vans. The total is 12, that would be 6 for each van. But the 10 does not fit into 6. So the average is only a lower limit, and not the answer. That does not work.

*Comment:* The idea was wrong, and the candidate found it out alone with a counterexample. That costs one minute and no points.

### The hint

**Candidate:** I am thinking of dynamic programming: the best capacity for the first i parcels with j vans. That is n times D states, and for each one I look for the last cut. With 100,000 parcels this is too much. *(Pause.)* I know that the answer lies between the heaviest parcel and the total. I do not yet see how I find it quickly in between.

**Interviewer:** If I told you a capacity, could you say whether it is enough?

**Candidate:** Yes, that is easy. I load one after the other and count the vans, one pass. And... if 7 is enough, then 8 is enough too. Everything below a certain border fails, everything from there on works. So I can do a binary search for the border.

*Comment:* Here is the reason to say what one knows. "It lies between the heaviest and the total" gave the interviewer the place for a fitting hint. The candidate did not only answer it but went two steps further alone.

### The code

**Candidate:** Lower limit is the heaviest parcel, because it must fit. Upper limit is the total, since one van would then be enough. In each step I check the middle. If it is enough, the answer is there or to the left. If not, to the right.

```python
def vans_needed(weights, capacity):
    vans = 1
    load = 0
    for weight in weights:
        if load + weight > capacity:
            vans += 1
            load = 0
        load += weight
    return vans


def smallest_capacity(weights, vans):
    low, high = max(weights), sum(weights)
    while low < high:
        middle = (low + high) // 2
        if vans_needed(weights, middle) <= vans:
            high = middle
        else:
            low = middle + 1
    return low


print(smallest_capacity([4, 3, 5, 2, 6], 3))
print(smallest_capacity([1, 1, 10], 2), smallest_capacity([5], 4))
```

Output:
```text
7
10 5
```

**Candidate:** I check the border: `low = middle + 1`, because the middle was not enough. `high = middle`, without minus one, because the middle could be the answer itself. The interval gets smaller each time, so it ends. For two vans and 1, 1, 10 I expect 10, and that is right.

**Interviewer:** What about an empty list?

**Candidate:** `max` would fail. I would return 0 for no parcels, one line at the top. I had forgotten that.

### Cost

**Candidate:** One check is n. The number of steps is the logarithm of the range, and the total is at most 100,000 times 1,000, so 100 million, about 27 steps. Together about 2.7 million, in an instant.

### Five more minutes

**Interviewer:** And if the order did not matter?

**Candidate:** Then I could distribute the parcels freely, so that each van gets about the same. That sounds like the task of dividing numbers into equal groups, and for that no fast exact method is known. For few parcels I would try things out with backtracking. For many, I would sort them from heavy to light and put each into the emptiest van. That is not always the best, but usually close.

*Comment:* The candidate recognizes a hard problem, says so and offers a practical way. "I will find a fast exact solution" would have been worse.

### Exercise

Compare the hint in this interview with the following reaction: Interviewer: "If I told you a capacity, could you say whether it is enough?" Candidate: "Yes." Silence. What is missing, and which two sentences would you add?

### Solution

The conclusion is missing. Yes is correct but gives the ball back, and the interviewer must give a second, stronger hint. Better: "Yes, with one pass. And because a larger capacity is never worse, I can search for the border between too small and enough with a binary search." The first sentence answers with the cost. The second takes the property "larger is never worse", and turns it into a method. If you do not see the second step yet, at least say the property and think aloud: "What does it help me that 8 works if 7 works?"

### Key points

- Test your own ideas with a counterexample, and discard them openly.
- Say what you know and where you are stuck, so the hint fits.
- Go further than the hint: answer, conclusion, next step.
- "If I had the answer, could I check it?" plus "larger is never worse" leads to binary search on the answer.
- If a change makes the problem hard, say so and offer an approximation.

### Questions

Question: When can you use binary search on the answer?
Answer: If I can check a given value quickly and the answers have a border: everything on one side fails, everything on the other works. Then I look for this border. The cost is the check times the logarithm of the range of values.

Question: Why is it `high = middle` and not `high = middle - 1` here?
Answer: If the middle is enough, it can itself be the smallest sufficient value, so it must stay in the interval. If the middle is not enough, it is ruled out, so low becomes middle plus one. This way the loop ends at exactly one value.

Question: What do you do when a follow-up turns the task into a problem for which no fast exact solution is known?
Answer: I name this suspicion and the reason, for example that it contains the division into equal groups. Then I offer an exact way for small inputs and an approximation for large ones, and say how far from the best it may be or that I would have to look that up. I do not promise something that does not exist.
