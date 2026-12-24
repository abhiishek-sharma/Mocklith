---
title: Going further
level: intermediate
---

## Think aloud with purpose
The interviewer can only judge what they see and hear. Say your plan before you code: "I will sort by start time, then walk once and join ranges that overlap." While you write, talk about decisions, not about each key you press. "I use a set here, because I only need to know whether it exists" helps, and "now I write a for loop" does not. If you need quiet to think, say it: "Give me a moment to check this idea." Silence for five minutes is the problem, not a short pause. Listen as well. When the interviewer asks "are you sure about this line?", it is usually a hint, so stop and check it.

### Key points

- A good plan names the steps and the reason: count each letter in a first pass, then walk again and return the first with count one.

### Questions

Question: You are about to write a function that finds the first letter that does not repeat in a text. Say your plan in two or three sentences before any code.
Answer: A good plan names the steps and the reason: count each letter in a first pass, then walk again and return the first with count one. It also says the cost and what is returned when no such letter exists.

## Test your code before they do
When the code is finished, do not say "done". Go through it with your small example, line by line, and write down the values of the variables. Follow what the code really says and not what you meant. After that, try the edges: empty input, one item, all items equal, the largest value, and no result. Most mistakes sit at borders, such as a loop that ends one step too early, or a value that is updated in the wrong order. If you find a mistake, say it calmly and fix it. Finding your own error makes a good impression. The example below fails for a list with only negative numbers.

```python
def largest(numbers):
    best = 0  # wrong start value
    for n in numbers:
        if n > best:
            best = n
    return best


print(largest([3, 9, 4]))
print(largest([-5, -2]))
```

Output:
```text
9
0
```

### Key points

- It starts with 0, so a list with only negative numbers returns 0, a value that is not in it.

### Questions

Question: What is wrong with this function, how do you repair it, and which input shows the mistake?
Answer: It starts with 0, so a list with only negative numbers returns 0, a value that is not in it. Start with the first item and decide what happens for an empty list. A test with only negative values shows it.

## Say the cost and what n means
You will be asked about time and memory, so say it before they ask. First name the size: "n is the number of words and k is the longest word." Then count the work: one pass over n items is linear, a loop inside a loop is often quadratic, and sorting is n log n. Look at hidden work too. In many languages, joining strings in a loop, searching in a list, or cutting out a part of a list takes time that grows with the length. For memory, count what you create, and include the call stack in recursion. Then say in one sentence whether that is good enough for the size you were told.

```python
def common(first, second):
    return [x for x in first if x in second]  # searches the list each time


def common_fast(first, second):
    known = set(second)
    return [x for x in first if x in known]


print(common([1, 2, 3], [2, 3, 4]), common_fast([1, 2, 3], [2, 3, 4]))
```

Output:
```text
[2, 3] [2, 3]
```

### Key points

- The test "x in second" walks through the second list each time, so the time is the product of both lengths.

### Questions

Question: The first function has only one visible loop. Why is it not linear, and what does the second version pay for its speed?
Answer: The test "x in second" walks through the second list each time, so the time is the product of both lengths. The second version builds a set, which costs extra memory in the size of the second list but makes each lookup constant on average.
