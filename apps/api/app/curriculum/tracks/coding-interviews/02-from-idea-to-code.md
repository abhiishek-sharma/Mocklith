---
title: From an idea to clean code
level: basic
---

## Begin with the simple solution
The most direct solution is called **brute force**: try everything, check each case. Many candidates are ashamed of it and say nothing while they search for a clever idea. That is a mistake. Say it first.

### What it gives you

- It proves that you understood the task.
- It gives you something that you can improve.
- It is a safety net: if you find nothing better, you can still write it.
- It is a test tool: at home you can compare the fast solution with it.

One or two sentences are enough. You do not write the code yet: "The simple way is to compare each pair. That is quadratic, and needs no additional memory. With 100,000 elements that would be too slow, so I look for something better."

### From slow to fast: where is the repeated work?

Take the task: "Find two numbers in a list that add up to a target, and return their positions." The simple version:

```python
def pair_slow(numbers, target):
    for i in range(len(numbers)):
        for j in range(i + 1, len(numbers)):
            if numbers[i] + numbers[j] == target:
                return i, j
    return None


print(pair_slow([8, 3, 11, 5], 14))
```

Output:
```text
(1, 2)
```

Now ask: what does the inner loop do? It searches for one particular number, `target - numbers[i]`. It searches again and again in the same list. A search that is repeated can be replaced by a structure that remembers:

```python
def pair_fast(numbers, target):
    position = {}
    for i, number in enumerate(numbers):
        missing = target - number
        if missing in position:
            return position[missing], i
        position[number] = i
    return None


print(pair_fast([8, 3, 11, 5], 14))
print(pair_fast([7, 1], 14), pair_fast([7, 7], 14))
```

Output:
```text
(1, 2)
None (0, 1)
```

One pass is enough, because each pair is found when we reach its second number. We look before we store, so 7 does not pair with itself, and two sevens still work.

### Typical repeated work and its cure

| Repeated work | Cure |
|---|---|
| Searching the same list | Hash map or set |
| Searching for the smallest or largest | Heap, or sort once |
| Adding the same range | Prefix sums |
| Solving the same smaller case | Remember results (dynamic programming) |
| Starting from zero for each start position | Sliding window |
| Comparing everything with everything | Sort and compare neighbors |

These structures are explained in the courses on data structures and algorithms. Here it is enough to see how one arrives there: name the repeated work, and then ask for the structure that saves it.

### When do you stop improving?

Compare with the least that is possible. If you must look at each element once, you cannot be faster than linear. Once you are there, say so: "I have to read each number at least once, so linear time cannot be beaten. I could only save memory." Then write the code.

Often there is a middle step. "Sort first, then two pointers" costs n log n and needs little additional memory. The interviewer is happy if you name both and choose one with a reason.

### If nothing better comes

Give yourself a limit, about five minutes in a round of 45. Then say: "I do not see a faster way at the moment. I would write the simple one now, and look afterwards at what can be improved. Is that all right?" Working simple code is worth much more than a clever idea that stops in the middle. While writing, the better idea often comes, because you see the repeated work in front of you.

Sometimes the simple solution is the right one. For 20 elements, or for a program that runs once a day, nobody needs more. Say this too.

### Exercise

Task: "Does a list contain the same value twice within k positions?" For `[4, 1, 7, 4]` and k = 3 the answer is yes, and for k = 2 it is no. Give the simple solution with its cost, name the repeated work, and write the better one.

### Solution

Simple: for each element look at the next k elements, which costs n times k steps. The repeated work is searching for the same value in the neighborhood. It is enough to remember for each value where it was last.

```python
def repeats_within(values, k):
    last_seen = {}
    for i, value in enumerate(values):
        if value in last_seen and i - last_seen[value] <= k:
            return True
        last_seen[value] = i
    return False


print(repeats_within([4, 1, 7, 4], 3))
print(repeats_within([4, 1, 7, 4], 2))
```

Output:
```text
True
False
```

The last position is enough, because an earlier one would be even farther away. One pass, linear time on average, and memory for the different values.

### Key points

- Say the simple solution and its cost first, without writing it out.
- Ask which work is repeated, and choose the structure that saves it.
- Know the lower limit: if each element must be read, linear time is the best.
- After about five minutes without a better idea, write the simple solution.

### Questions

Question: Why do you mention a slow solution at all if you already suspect a better one?
Answer: It shows that I understood the task and gives a starting point with a known cost. From its repeated work I derive the better version. It also stays as a safety net if the better idea fails.

Question: You must find out whether a list contains duplicates. Name the simple way and two improvements with their costs.
Answer: Comparing each pair is quadratic time without extra memory. A set of seen values makes it linear on average, with linear memory. Sorting and comparing neighbors costs n log n and can do with little extra memory if I may change the list.

Question: How do you know when a solution cannot get faster?
Answer: I look for a lower limit. If the answer can depend on each element, I must read all n, so nothing is faster than linear. If my solution reaches that, I stop, and at most think about memory or readability.

## Choose an approach
You have a simple solution and want a better one. Good candidates do not guess at random. They use three sources: the size of the input, the clues in the text, and the shape of the output.

### The size tells you the budget

In a second, a program does very roughly ten million simple steps in a slower language such as Python, and a few hundred million in C++ or Java. From this you can read which cost is allowed.

| n up to about | Cost that is usually fine | Typical methods |
|---|---|---|
| 10 or 11 | n! | All orders |
| 20 to 25 | 2^n | All selections, bitmask |
| 300 to 500 | n^3 | Three loops, dynamic programming over ranges |
| 5,000 | n^2 | Pairs, tables with two dimensions |
| 200,000 to a million | n log n | Sorting, heap, binary search |
| 10 million and more | n | One pass, counting |
| 10^12 and more | log n or square root | Binary search, mathematics |

These are orders of magnitude, not promises. But they help in both directions. If n is 20, they do not expect a linear solution. If n is 200,000, two nested loops are ruled out, and you do not need to look at them.

In an interview, ask: "How large can the list become?" If the interviewer says "very large", assume that n log n or better is wanted.

### Clues in the text

| Clue | First idea to test |
|---|---|
| Sorted input | Binary search, two pointers |
| Longest or shortest contiguous part | Sliding window |
| Sum of a range, many questions | Prefix sums |
| Top k, k-th largest | Heap |
| Next larger element | Monotonic stack |
| Pairs, seen before, group by | Hash map |
| Prefix of words | Trie, or sort |
| All combinations | Backtracking |
| Number of ways, minimum cost | Dynamic programming |
| Fewest steps in a grid or network | Breadth first search |
| Must come before | Topological order |
| Connected groups | Depth first search or union-find |
| Intervals | Sort by start or end |
| Smallest value that still works | Binary search on the answer |

A clue is a suspicion. You still have to check why the method works here.

### The output

If only a number is wanted, you can often throw away a lot. If you need the elements themselves, you must remember where each came from. If all solutions are wanted, the cost is at least as large as the number of solutions.

### Check before you write

Before you decide, spend one minute on trying to break the idea:

1. Go through your normal example with it.
2. Go through the ugly example.
3. Ask why it is right. For greedy ideas ("always take the best") look especially for a counterexample.

Take coins 1, 3 and 4 and the amount 6. "Always take the largest coin" gives 4, 1, 1, which is three coins. Two coins of 3 are better. One minute, and you know that greedy is wrong here and that you need a table:

```python
def fewest_coins(coins, amount):
    best = [0] + [None] * amount
    for total in range(1, amount + 1):
        options = [
            best[total - coin] + 1
            for coin in coins
            if coin <= total and best[total - coin] is not None
        ]
        best[total] = min(options, default=None)
    return best[amount]


print(fewest_coins([1, 3, 4], 6), fewest_coins([5], 3))
```

Output:
```text
2 None
```

`best[total]` is the smallest number of coins for that total. It is one more than the best of a smaller total, for each possible last coin.

### Say it as a comparison

**Example to adapt.** "I see two ways. Sorting first makes it n log n and needs little memory. With a hash map it is linear on average, but needs memory for all values. You said that the list has at most 100,000 numbers, so both are fast enough. I would take the hash map, because we need the original positions. Is that all right?"

The last question matters. If the interviewer has another plan, you hear it before you write 30 lines.

### Exercise

For each task, name the budget and a first approach. (a) 200,000 temperatures, find the longest stretch in which the difference between two neighbors is never above 2. (b) 18 people, divide them into two groups with weights as equal as possible. (c) One million visits a day, show the ten most visited pages.

### Solution

(a) n log n at most, better linear: one pass that extends the current stretch or starts a new one. The condition is only about neighbors, so not even a window with two pointers is needed. (b) 2^18 is about 262,000, so trying all selections is fine. A clever method is not necessary. (c) Linear counting with a hash map, then a heap of size ten or sorting the different pages. The number of different pages is probably much smaller than a million.

### Key points

- The input size gives the budget: small n allows trying everything, large n needs n log n or better.
- Clues in the text suggest a method, and you still have to say why it works here.
- Try to break the idea with an ugly example for one minute, above all for greedy ideas.
- Present the choice as a comparison and get agreement before you write.

### Questions

Question: The input has at most 20 elements. What does that tell you?
Answer: That an exponential solution is probably fine, because 2 to the power of 20 is about a million. I would consider trying all subsets or a bitmask. Searching for a linear method would waste time and may not be possible.

Question: You suspect that a greedy method solves the problem. How do you test this quickly?
Answer: I look for a small counterexample, with values in which the best first step leads to a bad rest, such as coins 1, 3, 4 and the amount 6. If I find none, I try to explain why the greedy step can never hurt. Without this reason I say that it is only a suspicion.

Question: Which approach comes to mind for "the shortest contiguous part with a sum of at least S", with positive numbers, and what does the word positive change?
Answer: A sliding window: extend on the right until the sum is reached, then shrink from the left. This works because with positive numbers the sum only grows when I extend and only falls when I shrink. With negative numbers that is no longer true, and I would need another method, for example prefix sums with a monotonic queue.

## Talk while you code
The interviewer sees your hands and hears your words, nothing else. If you are silent for five minutes, they do not know whether you are stuck or just before the solution, and they cannot help you either.

### What to say

Talk about decisions, not about keys.

| Not useful | Useful |
|---|---|
| "Now I write a for loop" | "I walk from the right, because I need the later values first" |
| "Here is an if" | "Here I skip duplicates, because the input is sorted" |
| "I create a variable" | "This holds the best sum that ends exactly here" |
| "Hmm, hmm" | "I am thinking about whether the border belongs to it" |

One sentence for each block of code is enough. You do not have to talk without a break.

### Say the plan before the code

Before the first line, give the plan in two or three sentences, best also as comments in the editor:

```python
def first_unique_letter(text):
    # 1. count each letter
    # 2. walk through the text again, return the first with count 1
    # 3. none: return None
    counts = {}
    for letter in text:
        counts[letter] = counts.get(letter, 0) + 1
    for letter in text:
        if counts[letter] == 1:
            return letter
    return None


print(first_unique_letter("level up"))
```

Output:
```text
v
```

Such comments keep you on the way when you are interrupted, and the interviewer can object before you write. At the end, delete those that only repeat the code.

### Allowed silence

Nobody can think hard and talk at the same time for long. Announce the pause: "Give me a moment, I want to go through this case for myself." Then take 30 to 60 seconds. After that, say what came out, even if it is "That does not work, because the list is not sorted". An idea that you rejected with a reason counts as progress.

### Sentences to have ready

- Start: "I would like to repeat the task to see if I understood it."
- Choice: "I see two ways. The difference is memory."
- Agreement: "Shall I write that?"
- Doubt: "I am not sure about this border. I will check it with the example afterwards."
- Shortcut: "I assume a function that reads the date. I can write it later if you want to see it."
- Error: "This is wrong. The set must be filled after the check."
- Lost: "I have lost the thread. Let me go through what I have so far."

They are ordinary sentences. Change them until they sound like you.

### Listen

An interview is a conversation. If the interviewer speaks, stop typing and look at them. Questions such as "Are you sure about this line?", "What happens at the end of the loop?" or "Can the list be empty?" are nearly always hints. Do not answer with "yes" too quickly. Look at the place, go through it with a small value, and answer then.

If you do not understand a remark, ask back: "Do you mean the case where both are equal?"

### If talking makes it harder

For many people it does, above all in a foreign language. Then make a rhythm: talk, write a block in silence, summarize. "I will now write the counting and then explain it." It is agreed, so nobody wonders about the silence. Practice it: solve one easy problem a day aloud, alone in your room, and record it. The first recordings feel strange, and after two weeks it is normal.

> Do not present a solution that you know by heart as if you were discovering it. If you know the problem, say so: "I have seen a similar task." Most interviewers will then give you a change or another problem, and value the honesty.

### Exercise

You are writing the solution for merging time ranges (sort by start, then join). Write four sentences that you would say at four moments: before the code, at the sorting, at the comparison, and after the last line.

### Solution

Before: "I sort by start time, and then I only need to compare each range with the last one I have kept." At the sorting: "Sorting costs n log n, and that will be the most expensive part." At the comparison: "I use less than or equal here, because we said that touching ranges belong together. And I take the larger end, since one range can lie inside another." After: "Before I say that I am finished, I will go through it with our two examples." Each sentence contains a reason or a decision, and none describes the typing.

### Key points

- Say decisions and reasons, one sentence for each block.
- Give the plan in two or three sentences before the first line.
- Announce silence, and say afterwards what came out.
- Treat questions from the interviewer as hints, and check the place before you answer.
- If you already know the problem, say so.

### Questions

Question: What do you talk about while you write code in an interview?
Answer: About decisions and their reasons, such as why I walk from the right or why a border is included. I give the plan before I start and one sentence per block. I do not describe each keystroke, and I announce it when I need quiet to think.

Question: The interviewer asks "Are you sure about this line?" How do you react?
Answer: I take it as a hint, stop, and go through the line with a small example. If it is wrong, I say why and repair it. If it is right, I explain with the example why it works.

Question: You are given a problem that you solved last week. What do you do?
Answer: I say that I know a similar problem and offer to solve it or to take another one. Pretending is dishonest and usually noticeable, because the search for the idea is missing. The interviewer will respect it.

## Write clean code under pressure
Interview code is short, and still it is read. The interviewer must understand it at once, and you must find errors in it ten minutes later. Clean code helps you both.

### Names

Good names replace comments. `left`, `right`, `count`, `longest`, `seen` are short and clear. `a`, `tmp2` and `data1` cost you time as soon as you look for an error. Single letters are fine for positions (`i`, `j`) and in very short expressions.

Name a variable after what it holds at each moment: `longest_so_far`, `sum_until_here`. If you cannot find a name, you probably do not yet know what the variable is for.

### Structure

- Give the function a clear input and one return value. Print nothing inside, unless it is asked for.
- Handle special cases at the top and leave: `if not items: return 0`. After that, the rest can assume that something is there.
- Move a separate step into a function of its own, and name it after what it does. You may write its name first and its body later.
- Do not repeat blocks. If you copy four lines and change one sign, a parameter is missing.

### Before and after

Task: for each day, how many days until a warmer one? The first version works, and it is hard to follow:

```python
def f(t):
    r = []
    for i in range(len(t)):
        x = 0
        for j in range(len(t)):
            if j > i and t[j] > t[i] and x == 0:
                x = j - i
        r.append(x)
    return r


print(f([20, 22, 19, 21, 25]))
```

Output:
```text
[1, 3, 1, 1, 0]
```

The same idea, written so that one can see it:

```python
def days_until_warmer(temperatures):
    return [
        distance_to_warmer(temperatures, day)
        for day in range(len(temperatures))
    ]


def distance_to_warmer(temperatures, day):
    for later in range(day + 1, len(temperatures)):
        if temperatures[later] > temperatures[day]:
            return later - day
    return 0


print(days_until_warmer([20, 22, 19, 21, 25]))
```

Output:
```text
[1, 3, 1, 1, 0]
```

The inner loop begins where it should, stops at the first match, and has a name. In this form one also sees better what is repeated, namely searching to the right. The next step to a stack that holds days still waiting for a warmer one is now easier to explain.

### Small habits that prevent errors

1. **Loops over elements, not over positions**, if you do not need the position.
2. **Half-open ranges**: include the left border, exclude the right. The length is then `right - left`, and most languages work like this.
3. **Write both borders of a loop deliberately.** Say "up to and without the last one, because I look at i + 1".
4. **Update in a fixed order**, for example check first, then store.
5. **Do not change a list while you walk through it.**
6. **No clever tricks.** A line that needs a minute to explain should be three lines.

### How much is enough?

You do not write production code. You can say what is missing: "In a real project I would check the input here and write tests. Shall I do that now?" Usually they say no, and you got the point for it anyway. Types and short descriptions are welcome if they come easily to you. Do not spend five minutes on them.

### On a whiteboard or without running it

Leave space between the lines, because you will insert something. Write a little smaller than you want to. Small errors in spelling do not matter there. Wrong borders do.

### Repair calmly

If you see an error, repair the smallest place, and check whether the repair fits with the rest. Do not write everything new because of one error. If the structure is wrong, say it: "I will turn the loop around. The rest stays."

### Exercise

Improve the names and the structure of this function without changing what it does: it returns the longest run of equal neighbors.

```python
def g(a):
    m = 0
    c = 0
    for i in range(len(a)):
        if i == 0:
            c = 1
        else:
            if a[i] == a[i - 1]:
                c = c + 1
            else:
                c = 1
        if c > m:
            m = c
    return m
```

### Solution

```python
def longest_run(values):
    longest = 0
    current = 0
    previous = object()  # equal to nothing in the list
    for value in values:
        current = current + 1 if value == previous else 1
        longest = max(longest, current)
        previous = value
    return longest


print(longest_run([4, 4, 7, 7, 7, 4]), longest_run([]))
```

Output:
```text
3 0
```

The names say what is counted. The special case for the first element is gone, because `previous` starts with an object that is equal to nothing else. If that is too clever for you, begin with `if not values: return 0` and start the loop at the second element. That is just as good, as long as you can explain it.

### Key points

- Names say what a variable holds, and functions say what they do.
- Handle special cases first and leave the function early.
- Choose half-open ranges, a fixed order of steps and simple lines.
- Say what you would add in a real project instead of building it.

### Questions

Question: Why do names matter in code that is deleted after an hour?
Answer: The interviewer reads it at first sight, and I have to find errors in it myself a few minutes later. Names such as `longest_so_far` say what must be true at this point and make testing easier. They also show how I would write in a team.

Question: What is the advantage of half-open ranges, with the left border included and the right one excluded?
Answer: The length is simply right minus left, an empty range has equal borders, and neighboring ranges fit together without adding or subtracting one. Most libraries use this form. That avoids many errors by one.

Question: How far should error handling go in an interview?
Answer: I handle the cases that the task allows, such as empty input, and name the others: in a real project I would check types and write tests. I ask if they want to see it. Spending ten minutes on checks nobody asked for costs the solution.

Question: You notice in the middle that your structure does not work. What do you do?
Answer: I stop, say what is wrong and what I will change, and keep the parts that are still right. A short correction with a reason is better than patches in several places. If only little time is left, I decide openly what I will finish.
