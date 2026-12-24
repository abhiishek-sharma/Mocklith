---
title: Coding interviews
group: interview
summary: Work through a coding problem aloud, from the first question to tested code and its cost.
aliases: coding interview, technical interview, whiteboard interview, live coding
---

# Basic

## Ask before you write
Many tasks are unclear on purpose. Before you write code, say the task again in your own words and ask about what is missing. Useful points are the size of the input, whether it can be empty, whether values can repeat or be negative, whether it is sorted, and what to return when there is no answer. Two or three questions are enough, and each should be able to change your solution. If the interviewer says "you decide", choose something sensible, say it aloud and write it down. Starting to code at once feels fast, but a correct solution to the wrong task is worth little.

Question: The task is: "Return the two most frequent words in a text." Which questions do you ask before you start?
Answer: Good questions could change the result: do capital letters and punctuation count, what happens when words are equally frequent, what if there are fewer than two words, and how large is the text. Asking everything you can think of is not the aim.

## Work through an example by hand
A small example shows whether you understood the task, and it often shows you the method. Choose one with four to six items, not a special case, and write down the expected result. Solve it by hand and watch what you do. If you catch yourself remembering what you saw earlier, that is a hash map. If you always look at the largest of what is left, that may be a heap or sorting. Then add one difficult case, such as an empty list or equal values. Check the example with the interviewer, because a wrong expectation found now costs seconds. You will use the same example again to test your code.

Question: You must merge overlapping time ranges. Give one normal example and one difficult example, each with its expected result.
Answer: A good reply has a small normal case, for example 1 to 4 and 3 to 6 become 1 to 6 while 8 to 9 stays. The difficult case is one with a real question in it, such as ranges that only touch, one inside another or an empty list.

## Begin with the simple solution
Say the most direct solution first, even if it is slow, together with its cost. It proves that you understand the task and gives you something to improve. Then ask where the work is repeated. Checking all pairs repeats the search for a partner, so a hash map can remember earlier values. Usually you do not need to write the slow version in full. Describe it in one or two sentences, name a better way, and ask whether you should go on with that. If you find nothing better in time, write the simple one properly. Working simple code is better than a clever idea that is half written.

Question: You must find out whether a list contains the same value twice. Give the simple solution, its cost and one improvement.
Answer: Compare every pair, which is quadratic time and needs no extra memory. An improvement is to keep the values you have seen in a set, which is linear time with linear memory, or to sort first and compare neighbors.

# Intermediate

## Think aloud with purpose
The interviewer can only judge what they see and hear. Say your plan before you code: "I will sort by start time, then walk once and join ranges that overlap." While you write, talk about decisions, not about each key you press. "I use a set here, because I only need to know whether it exists" helps, and "now I write a for loop" does not. If you need quiet to think, say it: "Give me a moment to check this idea." Silence for five minutes is the problem, not a short pause. Listen as well. When the interviewer asks "are you sure about this line?", it is usually a hint, so stop and check it.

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

Question: The first function has only one visible loop. Why is it not linear, and what does the second version pay for its speed?
Answer: The test "x in second" walks through the second list each time, so the time is the product of both lengths. The second version builds a set, which costs extra memory in the size of the second list but makes each lookup constant on average.

# Advanced

## Getting unstuck
Everybody gets stuck, and the interviewer watches what you do then. Have a routine. Go back to a smaller case: how would you solve it for one item, or for two? Ask what sorting would give you. Ask what you wish you could look up at once, because that tells you which structure to build. Try to work backwards from the answer. Look at the limits: 20 items allow you to try every combination, while a million need roughly linear work. Say which ideas you reject and why, since a hint is easier to give when your thinking is visible. If you need help, ask a precise question, not "can you give me a hint?".

Question: You have 15 minutes left and no efficient idea. What do you say and do?
Answer: A good reply names the simple solution with its cost, tries a smaller case or a useful structure aloud for a short time, and then writes the simple solution so that something works. It asks a precise question instead of staying silent.

## When the task changes
After a solution works, the interviewer often changes something: the data no longer fits in memory, it arrives as a stream, there are many equal queries, or a value can now be negative. They want to see whether you know which part of your solution depends on which assumption. So do not begin again. Say first what still holds and what breaks. "Sorting needs all data at once. For a stream I can keep only the k largest in a heap." Name the price of the new way too, such as a result that is approximate or slower updates. Often you only need to explain the change. Ask whether you should write code or describe it.

Question: You solved "find the 10 largest numbers" by sorting. Now the numbers arrive without end and do not fit in memory. What do you keep and what do you change?
Answer: Sorting everything is no longer possible, because it needs all numbers at once. Keep a small heap with the ten largest so far and compare each new number with its smallest. Memory stays constant, and the current answer is always ready.

## Choosing between two good solutions
Senior candidates are judged on how they choose, not only on whether they find an answer. When two solutions work, compare them for this case: time, memory, how easy they are to read, how they fail, and what will probably change. A version that is twice as fast but that nobody can repair may be the worse one. Say what you would do in a real project: use the library's sort and not your own, add tests for the edges, and measure before making something faster. Then decide. "It depends" is a start, not an answer. Finish the sentence: it depends on the number of lookups, and for a single one I would not build an index.

```python
from bisect import bisect_left


def count_below(sorted_values, limit):
    return bisect_left(sorted_values, limit)


values = [7, 1, 9, 4, 4]
print(sum(v < 5 for v in values))  # one question: just walk once
ordered = sorted(values)  # many questions: sort once first
print([count_below(ordered, limit) for limit in (2, 5, 8)])
```

Output:
```text
3
[1, 3, 4]
```

Question: You need to know how many values are below a limit. When do you walk through the list, and when do you sort it first?
Answer: For one or a few questions, walking through is simpler and cheaper than sorting. For many questions on the same data, sort once and use binary search for each. If the data changes often, that must be considered too.
