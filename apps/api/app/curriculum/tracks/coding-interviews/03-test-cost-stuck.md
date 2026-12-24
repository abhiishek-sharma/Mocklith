---
title: Test, cost and getting unstuck
level: intermediate
---

## Test your code before the interviewer does
You have written the last line. The worst thing you can say now is "Done". The best is: "I will go through it with our example." An error that you find yourself costs almost nothing. The same error found by the interviewer costs a lot.

### Step 1: read it once

Read the code from the top as if someone else had written it, and look only for typical slips: a missing return, a wrong variable, `<` instead of `<=`, a variable that is never updated.

### Step 2: go through it by hand

Take your small example, and write a table with the variables. Follow what the code says and not what you meant. Here is a function for the largest sum of k neighbors, and it contains an error:

```python
def best_window(values, k):
    total = sum(values[:k])
    best = total
    for right in range(k, len(values) - 1):
        total += values[right] - values[right - k]
        best = max(best, total)
    return best


print(best_window([1, 2, 1, 5], 2))
```

Output:
```text
3
```

By hand, the last two numbers give 6. The table shows why:

| right | total | best |
|---|---|---|
| start | 3 | 3 |
| 2 | 3 + 1 - 1 = 3 | 3 |
| loop ends | | 3 |

`right` never becomes 3, because `range` already excludes its end and the code subtracts another 1. The repair is `range(k, len(values))`. In a list whose best window lies at the front, you would not have seen this error. So choose an example with the answer at the end.

### Step 3: the edges

Go through this list and take the cases that fit your task:

- Empty input
- One element
- Two elements
- All equal
- Already sorted, and sorted the other way round
- Negative numbers and zero
- The largest allowed value
- The answer at the very beginning, at the very end, or nowhere
- A parameter at its border, such as k = 0, k = n, k larger than n

For `best_window`: what happens with k larger than the list? `values[:k]` is then simply the whole list, and the function returns its sum, which is wrong without any error message. Say it: "For k greater than n, I would raise an error. Is that all right?"

### Step 4: where is the code thin?

Look at the places that made you hesitate while writing. That is where errors sit. Test exactly these.

### If you can run the code

Then do it early, not only at the end. After ten lines, call the function with a small value. If something fails, first read the message: what kind of error, in which line? Then think, and only then change. Do not change `<` into `<=` and back until it fits. If you do not know why it works now, you will not be able to explain it.

A few direct checks are quick to write and show good habits:

```python
def best_window(values, k):
    if not 1 <= k <= len(values):
        raise ValueError("k must lie between 1 and the length")
    total = best = sum(values[:k])
    for right in range(k, len(values)):
        total += values[right] - values[right - k]
        best = max(best, total)
    return best


assert best_window([1, 2, 1, 5], 2) == 6
assert best_window([-3, -1, -2], 1) == -1
assert best_window([4], 1) == 4
print("all checks passed")
```

Output:
```text
all checks passed
```

The second check finds a common error: someone who starts `best` with 0 returns 0 for a list of negative numbers, which is not in it at all.

### Compare with the simple solution

At home, or if there is time, let the slow and the fast version run on many small random inputs and compare. In the interview, one sentence about it is enough: "I would compare it with the simple version on random lists."

### When you find an error

Say it calmly: "The last element is missing here, because range already excludes the end. I will repair the border." Then go through the example again from the changed place on. Nobody thinks worse of you. Finding and repairing your own error is one of the best moments in an interview.

### Exercise

This function should return the second largest different value. Find an input for which it fails, and repair it. `second_largest([5, 9, 9, 7])` should give 7.

```python
def second_largest(values):
    first = second = 0
    for value in values:
        if value > first:
            second = first
            first = value
        elif value > second:
            second = value
    return second
```

### Solution

With `[5, 9, 9, 7]` the second 9 is not greater than `first`, but greater than `second`, so 9 is returned. With negative numbers, the start value 0 is wrong as well.

```python
def second_largest(values):
    first = second = None
    for value in values:
        if first is None or value > first:
            first, second = value, first
        elif value != first and (second is None or value > second):
            second = value
    return second


print(second_largest([5, 9, 9, 7]))
print(second_largest([-4, -2]), second_largest([3, 3]))
```

Output:
```text
7
-4 None
```

Two edges, equal values and negative numbers, were enough to find both errors.

### Key points

- After the last line: read, go through the example by hand, then the edges.
- Follow what the code says, with a table of the variables.
- Choose examples whose answer lies at the end, and use negative and equal values.
- Understand an error before you change something, and repair it calmly aloud.

### Questions

Question: You have finished your code. What do you do before you say that it is done?
Answer: I read it once for slips, go through the small example step by step with the values of the variables, and then test the edges that fit the task, such as empty input, one element, equal and negative values. I test the places where I was unsure with special care.

Question: What is wrong with starting the search for a maximum with 0?
Answer: If all values are negative, 0 is returned although it does not appear in the input. I start with the first element or with a value that means "nothing yet". A test with only negative numbers shows the error.

Question: Your code gives a wrong result, and you do not see why. How do you proceed?
Answer: I take the smallest input that fails and write down the variables after each step. At the first point where a value differs from what I expect, I look for the cause. I do not change signs at random, because then I would not know if it is really correct.

## Say the cost and what n means
You will be asked for the cost of your solution, so say it before they ask. The course on algorithms explains the growth of functions in depth. This lesson is about saying it correctly in an interview.

### Four steps

1. **Name the sizes.** "n is the number of words, k the length of the longest word."
2. **Count the work** in each part, from the inside to the outside.
3. **Add the parts one after the other, and keep the largest.** Multiply only what is nested.
4. **Say the memory**: what do I create that grows with the input?

**Example to adapt.** "Sorting costs n log n. After that, I walk through once, that is n. Together it is n log n. The result list can hold all n ranges, so linear memory."

### One loop is not always linear

Many operations look small and are not. This function has one visible loop:

```python
def common(first, second):
    return [value for value in first if value in second]


def common_fast(first, second):
    known = set(second)
    return [value for value in first if value in known]


print(common([1, 2, 3], [2, 3, 4]))
print(common_fast([1, 2, 3], [2, 3, 4]))
```

Output:
```text
[2, 3]
[2, 3]
```

`value in second` walks through the second list each time, so the cost of the first version is the product of both lengths. The second builds a set once and then needs constant time on average per question. The price is memory in the size of `second`.

Hidden work that interviewers like to ask about:

| Operation | Cost |
|---|---|
| Searching in a list or array | n |
| Inserting or removing at the front of an array | n |
| Copying a part of an array or text | Length of the part |
| Adding to a text in a loop, if texts cannot change | Together up to n squared |
| Sorting | n log n |
| Hash map: read, write | Constant on average, n in the worst case |
| Heap: add, take | log n |
| Comparing two texts | Length of the shorter one |

### Two nested loops are not always quadratic

In a sliding window, the inner loop moves the left border. It may run often in one round, but over the whole run it moves at most n steps. So say: "Each element enters the window once and leaves it at most once, so together it is linear." This way of counting over the whole run is also the right one for the stack of waiting elements.

### Recursion

Ask three questions: how many calls, how much work in each, how deep? Merge sort has log n levels with n work each. Trying each subset has 2^n calls. For memory, count the depth, because each open call takes place on the call stack. A recursion through a tree needs memory in the size of its height, and that can be n if the tree is a chain.

With stored results (dynamic programming), the cost is the number of different states times the work per state. "There are n times W states with constant work each."

### Two sizes

If there are two inputs, do not call both n. "n orders and m customers: n + m" is exact, and "2n" would be wrong as soon as one is much larger. For a grid, say rows times columns. For a network, nodes plus edges.

### Average, worst case, amortized

- A hash map is constant **on average**. In the worst case all keys land in one place.
- Adding at the end of a growing array is **amortized** constant: a few additions are expensive, spread over all of them it is constant.
- Quicksort is n log n on average and quadratic in the worst case.

One half sentence about this is enough, and it shows that you know the difference.

### Turn it into a judgment

A cost is only useful with a size: "With 100,000 entries that is about 1.7 million steps, clearly under a second. The quadratic version would need ten billion, and that would take minutes." Then the last thought: "I cannot get below linear time, because each entry must be read."

### Exercise

Give time and memory for this function, with a name for each size.

```python
def groups(words):
    result = {}
    for word in words:
        key = "".join(sorted(word))
        result.setdefault(key, []).append(word)
    return result
```

### Solution

n is the number of words, k the length of the longest one. Sorting the letters of one word costs k log k, joining them costs k. That happens n times, so n times k log k. Access to the hash map also has to read the key, which costs k and disappears next to the sorting. The memory is n times k, since each word gets a key and the lists hold all words. "Linear, because there is only one loop" would be wrong, since the length of the words is missing. If the words are short, for example at most 20 letters, one can say that it is practically linear in n, and should name this assumption.

### Key points

- Name the sizes first, and use different names for different inputs.
- Add steps that follow each other, multiply nested ones, and look for hidden work.
- Count over the whole run for windows and stacks, and count calls, work and depth for recursion.
- Say memory too, including the call stack.
- End with a judgment: is it fast enough for the given size?

### Questions

Question: A function has only one visible loop, but in it stands `if x in some_list`. What does it cost?
Answer: The search in the list walks through it in the worst case, so the cost is the product of both lengths. With a set, each question is constant on average, and the whole is linear, at the price of memory for the set.

Question: Why is a sliding window linear, although a while loop stands inside a for loop?
Answer: The inner loop moves the left border, and it can only move forward. Over the whole run it moves at most n times, no matter how the steps are spread over the rounds. So both borders together make at most 2n steps.

Question: What memory does a recursive walk through a binary tree need?
Answer: As much as the height of the tree, because at most one path of calls is open at the same time. For a balanced tree that is log n, and for a tree that is only a chain it is n. The result itself comes on top if I collect all values.

Question: How do you state the cost if a function gets two lists of different lengths?
Answer: With two names, for example n and m, and then n + m if I walk through both one after the other or n times m if they are nested. If I called both n, important information would be lost, for example that it pays to put the shorter list into the set.

## Get unstuck and use hints
Everybody gets stuck in an interview at some point. The interviewer has often chosen the task so that it is not solved at once. They want to see what you do then. Whoever has a routine keeps on thinking. Whoever has none stares at the screen.

### A routine for getting stuck

Go through these questions, aloud and in this order. Two minutes for all of them are enough.

1. **Smaller**: how would I solve it for one element, for two? What does the next one change?
2. **By hand**: what do I do myself with the example, step by step?
3. **Sort**: would it help if the input were sorted?
4. **Wish**: what would I like to look up at once? That is the structure I must build.
5. **Backwards**: what does the last step look like? What must be known before it?
6. **Limits**: what does the size of the input say?
7. **Drop a rule**: how would it be without the most annoying condition? Can I add it again later?
8. **Similar**: which solved task has the same core?

Write down what you reject: "Sorting does not work, because I need the positions." So you do not go round in circles, and the interviewer sees that you are working.

### An example of question 4

Task: "How many contiguous parts of a list have the sum k?" You have the simple solution: all starts and ends, quadratic. You are stuck. What would you like to know at once? "When I stand at position i with the sum so far s, I would like to know how many earlier positions had the sum s - k." So remember how often each sum has appeared.

```python
def count_parts(values, k):
    seen = {0: 1}  # the empty start
    total = count = 0
    for value in values:
        total += value
        count += seen.get(total - k, 0)
        seen[total] = seen.get(total, 0) + 1
    return count


print(count_parts([1, 2, 1, 3], 3))
```

Output:
```text
3
```

The parts are `1, 2`, then `2, 1`, then `3`. The wish became the structure.

### What a hint is

Hints are part of the game and not a defeat. How much one costs depends on what you do with it. Take it up, say what you understand by it, and go on by yourself:

**Weak example.** Interviewer: "What if you knew the sum up to each position?" Candidate: "Okay." Silence. "And then?"

**Stronger example to adapt.** Interviewer: "What if you knew the sum up to each position?" Candidate: "Then the sum of a part is the difference of two such sums. So for each end I look for a start whose sum is exactly k smaller. And I can keep these in a hash map. Let me try it with the example."

If you do not understand the hint, ask: "Do you mean the sum from the beginning up to position i?" Do not ignore a hint because you want to finish your own idea. If you have a reason to stay with yours, say it.

### Ask for help well

If two or three minutes have brought nothing, ask precisely. Show what you know, and where it stops:

"I know that I have to check each end. What I am missing is a way to find the fitting start without looking through all of them. Am I on the right track with the sums?"

That is quite different from "Can you give me a hint?" You receive a more exact help, and it is noted that you had found the core of the problem.

### When time runs out

Look at the clock. If a third of the time is left and there is no better idea, write the simple solution. Say it: "I will now write the quadratic version, so that something works. If time is left, I will improve it." If time does not even suffice for that, write the frame of the function and describe the rest in words. An explained plan is worth more than half a function without a comment.

### When you have gone the wrong way

After 15 minutes, you see that the approach is wrong. Say so, with the reason, and keep what can be used: "With negative numbers, the window does not work, because the sum does not have to grow. The loop stays, but I need the sums from before." It hurts for a moment and leaves a good impression.

### Your head

If nothing works any more, breathe out slowly, take a sip of water and read the task again from the first word. Remarkably often you have overlooked a word such as "sorted" or "positive". Then begin with question 1. A bad minute decides nothing.

### Exercise

You are stuck with this task: "A frog can jump 1 or 2 steps up a staircase. In how many ways can it reach step n?" Go through questions 1 and 5 and write down what you would say.

### Solution

Question 1: "One step: one way. Two steps: 1 and 1, or 2, so two ways. Three steps: 1-1-1, 1-2, 2-1, so three." Question 5: "The last jump was either 1 or 2 wide. Before it, the frog stood on n-1 or on n-2. So the number for n is the number for n-1 plus the number for n-2." With 1 and 2, that gives 3 for three steps, which fits my list. For four it must be 5. I check this quickly by hand, and then I keep only the last two numbers in a loop. Looking backward gave the rule, and the small cases gave the start and the test.

### Key points

- Have a fixed routine: smaller, by hand, sort, wish, backwards, limits, drop a rule, similar.
- Say what you reject and why, so that you can be helped.
- Take up a hint, say what follows from it and go on by yourself.
- Ask precisely: what I know, and where it stops.
- With a third of the time left, write the simple solution.

### Questions

Question: You have 15 minutes left and no efficient idea. What do you do?
Answer: I say the simple solution with its cost, and search aloud for a short time with a smaller case and the question of what I would like to look up. If nothing comes after two or three minutes, I write the simple solution, so that something works. Meanwhile I name the place that would have to be faster.

Question: How should you react to a hint?
Answer: I say in my own words what follows from it, connect it with my idea and continue alone. If I do not understand it, I ask back exactly. Ignoring it or waiting for the next one makes it cost much more.

Question: What is a good way to ask for help in a coding interview?
Answer: I describe what I already know and at which point I am stuck, for example that I need a fast way to find the right start position. Then I ask whether my direction is right. That gets me a precise hint and shows that I have understood the core.

Question: After 15 minutes you see that your approach is wrong. What do you say?
Answer: I say openly why it fails, best with a small counterexample, and what I can keep. Then I describe the new way briefly before I write again. Trying to save a wrong approach with special cases usually costs more time.
