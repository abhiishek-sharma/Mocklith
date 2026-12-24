---
title: Understand the round and the problem
level: basic
---

## How a coding round works
In a coding round, you solve a programming problem while somebody watches, or a program checks your answer. Usually it lasts 45 to 60 minutes. Many people believe that only the final code counts. In fact, the interviewer watches how you get there, because they want to know what it is like to work with you.

### The usual steps

| Step | When | Purpose |
|---|---|---|
| Online assessment | Often first, no person present | Does the basic skill exist? |
| Phone or video screen | 30 to 60 minutes, shared editor | Can you solve and explain a problem? |
| Main rounds | One to four, by video or on site | Depth, different topics, different people |
| Special rounds | Debugging, SQL, machine coding, pair work | Skills close to the job |

Not every company uses all of them. Ask the recruiter which rounds there are, how long they last, which language you may use, and if you can run the code. They answer such questions gladly.

### What is scored

Interviewers usually write down notes for a few areas, and give each a value:

- **Problem solving**: do you understand the task, find an approach and compare it with others?
- **Coding**: does your idea become correct, readable code?
- **Testing**: do you find your own errors?
- **Communication**: can one follow you, and do you use hints?

A candidate who finds the best solution in silence, with an error that they do not notice, can end up behind somebody who writes a slower solution, explains it clearly and tests it well. Of course, a full and fast solution with a good explanation is best.

### A clock for 45 minutes

Interviews often begin with a few minutes of introduction and end with your questions. About 35 minutes remain for a problem.

| Minutes | What you do |
|---|---|
| 0 to 5 | Read, repeat, ask |
| 5 to 8 | Example by hand |
| 8 to 13 | Simple solution, better idea, cost, agree on it |
| 13 to 28 | Write the code |
| 28 to 33 | Go through it, test, repair |
| 33 to 35 | Cost, possible improvements |

If two problems are planned, you have half of that for each. The common mistake is to skip the first 13 minutes. Someone who starts to type after one minute often has to begin again after twenty.

### One routine for all problems

The rest of this course goes through these steps in order. Learn them now as a list, because under stress a routine carries you:

1. Repeat the task and ask.
2. Work through an example.
3. Say the simple solution and its cost.
4. Improve it, and say the plan.
5. Write clean code while you speak.
6. Test it by hand.
7. Say time and memory.

### A tiny problem from start to end

Task: "Given a list of numbers, return the first one that appears twice." See how each step appears.

1. "So for 5, 3, 7, 3, 5 I return 3, because the second 3 comes before the second 5? Yes. What if there is none? Then nothing, so I return None."
2. By hand: 5 new, 3 new, 7 new, 3 already seen.
3. "I could compare each number with all before it. That is quadratic."
4. "Looking back is the slow part. A set remembers what I have seen. Then I need one pass."

```python
def first_repeated(numbers):
    seen = set()
    for number in numbers:
        if number in seen:
            return number
        seen.add(number)
    return None


print(first_repeated([5, 3, 7, 3, 5]))
print(first_repeated([1, 2]), first_repeated([]))
```

Output:
```text
3
None None
```

5. While writing: "I check before I add, otherwise each number would find itself."
6. The example, no repetition, and an empty list are tested.
7. "One pass, so linear time on average, and in the worst case the set holds all numbers, so linear memory."

It takes about five minutes, and each area of the score got something.

### What you may use

In most rounds you may choose your language. Take the one you know best, not the one that looks best for the job, unless they ask for a certain one. Looking up a name in the library is usually allowed if you ask: "I do not remember the name of the function that splits a text. May I look it up, or shall I assume that it is called split?" Do not use help that is not allowed, such as code from another window or another person. It is dishonest, and it is noticed when someone asks a question about a line.

### Exercise

A friend says: "I solved the problem completely, but I was rejected." Name three reasons that have to do with the scoring areas.

### Solution

He may have been silent, so that nobody could follow his thoughts, and communication got a low value. He may have said "done" without a test, and the interviewer found an error with an empty list. He may have needed three strong hints, which counts for problem solving. Reasons outside the round are also possible, for example another candidate for a single position. You cannot always find out, so work on the parts that you can influence.

### Key points

- Interviewers score problem solving, coding, testing and communication, not only the result.
- Spend about a third of the time before the first line of code.
- Follow the same routine each time: ask, example, simple solution, plan, code, test, cost.
- Ask beforehand about rounds, length, language and tools.

### Questions

Question: What are the first things you do when you get a coding problem?
Answer: I repeat the task in my own words, ask about what is unclear, and work through a small example with its expected result. Then I name a simple solution with its cost before I look for a better one. I start to write only when the plan is clear and the interviewer agrees.

Question: Why can a slower but well explained solution score better than a perfect one written in silence?
Answer: The interviewer scores several areas, among them communication and testing. In silence they cannot see how I decided or whether I understood my own solution. A clear, tested, simple solution gives evidence in every area.

Question: You have 35 minutes for a problem. How do you divide them?
Answer: About a third for questions, example and plan, a bit less than half for the code, and the rest for testing and cost. If I still have no good idea after about 13 minutes, I begin with the simple solution.

Question: Which language should you choose in a coding interview?
Answer: The one in which I make the fewest mistakes and know the standard library best, unless the company asks for a certain one. The interviewer looks at my thinking, and fighting with a language I rarely use costs time.

## Read a problem without missing anything
Many failed interviews begin with a reading error. Someone solves "the longest group" when "the number of groups" was asked. Under stress, the brain reads what it expects. So read with a method.

### Four boxes

Whether the task is long or short, sort it into four boxes:

1. **Input**: what do I get, in which form?
2. **Output**: what exactly do I return? A number, a list, positions, yes or no?
3. **Rules**: what is allowed, what is forbidden?
4. **Limits**: how large, which values?

Write them in a few words at the top of your editor. Here is a typical task:

> A delivery service has a list of parcels with their weights, in the order in which they arrive. A van can carry at most W kilograms. Parcels are loaded in the given order, and a van leaves as soon as the next parcel does not fit. Return the number of vans needed. Up to 100,000 parcels.

```text
in:     weights in order, limit W
out:    number of vans (a count, not the loading)
rules:  keep the order; new van when the next does not fit
limits: n up to 100,000 -> about n or n log n steps
open:   can one parcel be heavier than W? empty list -> 0?
```

The fifth line, **open**, collects what the task does not say. These are your questions.

### The words that change everything

| Word | What it decides |
|---|---|
| Contiguous, in a row | A window, not any selection |
| Subsequence | Order stays, gaps are allowed |
| Distinct, unique | Duplicates matter |
| Any, one of | You need not find all |
| At most, exactly, at least | Three different conditions |
| Sorted | Binary search or two pointers are possible |
| In place | No second large structure |
| Return the index | Sorting would destroy the positions |
| Order does not matter | You may sort |

In the example, "in the given order" is the most important phrase. Without it, the task would be to pack parcels into the fewest vans, and that is one of the hard problems for which no fast exact method is known. With it, one pass is enough. A reader who misses these words works on the wrong problem.

### Translate the story

Tasks wear costumes: vans, meetings, elevators. Take the costume off, and say the core in one sentence: "Go through the numbers in order, add them up, and start again whenever the sum would be over W. Count the starts." Now it is easy:

```python
def vans_needed(weights, limit):
    vans = 0
    load = limit  # pretend a full van, so the first parcel opens one
    for weight in weights:
        if weight > limit:
            raise ValueError("a parcel is heavier than the limit")
        if load + weight > limit:
            vans += 1
            load = 0
        load += weight
    return vans


print(vans_needed([4, 3, 5, 2, 6], 8))
print(vans_needed([], 8), vans_needed([8, 8], 8))
```

Output:
```text
3
0 2
```

By hand: 4 and 3 are 7, and 5 does not fit. The second van takes 5 and 2, and 6 does not fit. The third takes 6. So 3 is right. Starting with a "full" van is a small trick: the first parcel opens van number one, and an empty list gives 0 without a special case. If tricks make you nervous, start with a plain `if not weights: return 0`.

### Say it back

After reading, say the task aloud in one or two sentences, and end with the output: "...and I return only the count, right?" It takes 20 seconds, and it is the cheapest protection against a wrong solution. If the interviewer corrects you, that is a success and not an embarrassment.

### Tasks that are only spoken

Sometimes you hear the task and see nothing. Write along: input, output, an example. Ask for a repetition of numbers. Then show what you wrote: "Is that how you mean it?"

### Exercise

Fill the four boxes and the open points for this task: "Given a text and a number k, find the longest contiguous part that contains at most k different letters. Return its length."

### Solution

```text
in:     text, number k
out:    a length (not the part itself)
rules:  contiguous part; at most k different letters
limits: not given -> ask for the length of the text
open:   capital and small letters equal? spaces count as letters?
        k = 0 -> 0? empty text -> 0?
```

The words that decide are "contiguous", "at most" and "length". "Contiguous" points to a window that moves over the text. "At most" makes it easier than "exactly", because a shorter part of an allowed part is also allowed. If you returned the part itself, the solution would be right and the answer wrong.

### Key points

- Sort each task into input, output, rules, limits and open points.
- Mark the deciding words, such as contiguous, distinct, exactly, sorted, index.
- Remove the story and say the core in one sentence.
- Repeat the task aloud with the exact output before you go on.

### Questions

Question: What is the difference between a contiguous part and a subsequence, and why does it matter?
Answer: A contiguous part has no gaps, and a subsequence keeps the order but may leave out elements. For contiguous parts, windows and prefix sums often work. For subsequences one usually needs dynamic programming or a greedy idea. Reading it wrongly leads to a solution for another problem.

Question: The task asks for the indexes of two numbers in a list. Why is sorting the list a problem?
Answer: Sorting moves the numbers, so the original positions are lost. I would have to sort pairs of value and index, or use a hash map that stores the position of each value. The word "index" in the output therefore influences the approach.

Question: Why do you repeat the problem to the interviewer, although they wrote it?
Answer: It shows in seconds whether we mean the same thing. A misunderstanding found now costs nothing, and found after 20 minutes it costs the round. It also gives me a moment to sort my thoughts.

## Ask questions that change the solution
Interview tasks are often unclear on purpose. "Return the most frequent word" sounds complete, and has at least four gaps. The interviewer wants to see if you notice them, because real tasks look the same.

### Which questions are worth asking

A question is good if different answers would lead to different code. Test each one: "If they say yes, what do I do differently?" If the answer is "nothing", do not ask.

| Area | Question | What changes |
|---|---|---|
| Size | How many elements at most? | Which costs are acceptable |
| Values | Can they be negative, zero, very large? | Windows, start values, overflow |
| Duplicates | Can values repeat? | Sets, borders |
| Order | Is it sorted? | Binary search, two pointers |
| Empty | Can the input be empty? | Return value, first access |
| No answer | What do I return if there is none? | Special value or error |
| Several answers | Which one if there is a tie? | Order of the comparisons |
| Text | Case, spaces, other alphabets? | Preparation of the input |
| Changes | May I change the input? | Copy or work in place |
| Use | One call or many on the same data? | Prepare an index or not |

Learn this table as a list of areas: size, values, duplicates, order, empty, none, ties, text, changes, use. Then you never sit there without an idea for a question.

### Two to four are enough

If you ask ten questions, it feels like delay. Choose those that matter for this task, and combine them with a suggestion: "If the list is empty, I would return 0. Is that all right?" A suggestion is quicker to answer, and shows that you have already thought about it.

**Weak example.** "Is the input valid?" It is too general, and the usual answer is "yes" or "what do you mean?".

**Stronger example to adapt.** "May two people have the same score? If so, I would return the one who comes first in the list."

If the interviewer says "You decide", decide for the simple version, say it, and write it down as a comment. Then keep to it.

### How an answer changes the code

Take "Return the most frequent word". You asked: does the case matter? No. Punctuation? Ignore it. A tie? The word that comes first in the alphabet. An empty text? Return None. Each answer becomes a line:

```python
import re
from collections import Counter


def most_frequent(text):
    words = re.findall(r"[a-z']+", text.lower())
    if not words:
        return None
    counts = Counter(words)
    return min(counts, key=lambda word: (-counts[word], word))


print(most_frequent("Tea, please. No, TEA! please"))
print(most_frequent("..."))
```

Output:
```text
please
None
```

Both "tea" and "please" appear twice. The key `(-counts[word], word)` puts the higher count first, and for equal counts the earlier word in the alphabet. If you had not asked about ties, you might have returned "tea", and the interviewer's test would have failed.

### Assumptions during the work

Sometimes a gap appears only while you write. Say it at once: "I notice that I assume the names are unique. Is that right?" It is not a sign of weakness. Late questions are better than hidden assumptions.

### In a test without a person

In an online assessment nobody answers. There, the limits and the examples are the answers. Read the limits as carefully as the text: "1 <= n" says that it is never empty, "-10^9 <= value" says that negatives exist, and "the answer fits in 64 bits" says that 32 are not enough.

### Exercise

The task is: "Given the start and end times of meetings, find out how many rooms are needed." Write the three questions that matter most, and for each say how the answer changes the solution.

### Solution

1. "If one meeting ends at 10 and another begins at 10, can they use the same room?" If yes, ends must be handled before starts at the same time. If no, starts come first. 2. "Do I get the times as numbers, such as minutes, or as text?" Text must be converted first. 3. "Do you want only the number, or also which meeting is in which room?" For the number, counting starts and ends is enough. For the assignment I need a structure that says which room becomes free next. A question about empty input is fine too, but its answer, 0, can be offered as a suggestion.

### Key points

- Ask only what would change your code.
- Areas: size, values, duplicates, order, empty, none, ties, text, changes, use.
- Combine a question with a suggestion, and stop after two to four.
- "You decide" means: choose the simple way, say it, write it down.
- Without a person, the limits and the examples answer your questions.

### Questions

Question: You are asked to return the two most frequent words in a text. Which questions do you ask?
Answer: Whether capital letters and punctuation count, what happens with a tie, what to return if there are fewer than two different words, and roughly how long the text is. Each of these changes the code. I would suggest answers myself, for example that ties are decided by the alphabet.

Question: How do you recognize a clarifying question that is not worth asking?
Answer: I ask myself what I would do differently for each possible answer. If nothing changes, I leave it out. Questions that the task already answers also cost trust, because they show that I did not read well.

Question: The interviewer answers your question with "What would you suggest?" What do you do?
Answer: I choose a sensible, simple rule, say why, and write it down as a comment. Then I keep to it in the code and in the tests. They want to see that I can decide when something is open.

Question: In an online test, how do you find out whether the input can be empty?
Answer: From the limits in the task. If the smallest size is 1, it cannot be empty, and if it is 0 or not stated, I handle the empty case. The limits also show whether negative or very large values are possible.

## Work through an example by hand
A small example does three jobs. It checks that you understood the task, it often shows the method, and later it is your first test. It takes about two minutes, and no other two minutes in the interview bring more.

### What a good example looks like

- Four to seven elements. Two are too few to see a pattern, twelve too many to keep in mind.
- Not a special case. A list such as 1, 2, 3, 4 hides errors, because it is sorted and has no duplicates.
- At least one feature that makes the task difficult: a duplicate, an overlap, a negative number.
- The expected result, written next to it, before you think about code.

For "merge overlapping time ranges", `(1,4) (8,9) (3,6)` is good: it is not sorted, two overlap, and one stands alone. The result is `(1,6) (8,9)`.

### Watch yourself

Now solve it with your eyes and watch what you do. Your hand often finds the algorithm before your head has a name for it.

| What you catch yourself doing | What it may be |
|---|---|
| Looking back to see if something was there | A hash map or a set |
| Always taking the smallest or largest of the rest | Sorting or a heap |
| Moving a frame from left to right | A sliding window |
| Undoing the last step | A stack |
| Adding up the same part again and again | Prefix sums |
| Trying a way, going back, trying another | Backtracking |
| Asking neighbors, then their neighbors | Breadth first search |
| Halving the possible area | Binary search |

With the time ranges, you will probably look first for the range that starts earliest. So sort by start. Then you compare each next one only with the last one you have. That is already the algorithm.

```python
def merge_ranges(ranges):
    merged = []
    for start, end in sorted(ranges):
        if merged and start <= merged[-1][1]:
            last_start, last_end = merged[-1]
            merged[-1] = (last_start, max(last_end, end))
        else:
            merged.append((start, end))
    return merged


print(merge_ranges([(1, 4), (8, 9), (3, 6)]))
print(merge_ranges([(1, 10), (2, 3), (10, 12)]))
```

Output:
```text
[(1, 6), (8, 9)]
[(1, 12)]
```

### The second example is an ugly one

After the normal example, choose one that hurts. In the second call, `(2,3)` lies inside `(1,10)`, and `(10,12)` only touches it. The first is the reason for `max`: without it, the end would shrink from 10 to 3. The second needs a decision: do touching ranges belong together? Ask it now: "I would join 1 to 10 and 10 to 12. Is that right?"

Good ugly examples are: empty, one element, all equal, already sorted the wrong way round, one thing inside another, the answer at the very beginning or end, no answer at all.

### Let the interviewer confirm it

"For this input I expect this result. Do you agree?" If your expectation is wrong, you find out now for free. If the interviewer gave an example, go through it first and explain why its result is right. If you cannot, you have not understood the task yet.

### Write it so that you can use it later

Put both examples as comments under your function name, or write the calls directly. When the code is finished, the tests are already there.

### When the example does not help

If you see no method, change the example. Make it smaller: what if there were only one range? Two? Then add one more and watch what must change. Or make it larger and look for what you would no longer want to do by hand. That is the repeated work that a better structure should take away.

### Exercise

Task: "Given a text with brackets such as `(`, `)`, `[` and `]`, find out if each bracket is closed correctly." Write one normal and one ugly example, solve the normal one by hand, and name the method that your hand found.

### Solution

Normal: `( [ ] )` gives yes. By hand: open round, open square, now a square closes, does it fit the last open one? Yes, cross it out. A round one closes, and the last open one is round. Yes, and nothing is left. Ugly: `( [ ) ]` gives no, although each kind appears as often open as closed. `(` alone also gives no, because something is left at the end. Your hand always looked at the last open bracket and removed it. "Last in, first out" is a stack. Only counting the brackets would have failed with the ugly example, and that is exactly why you need it.

### Key points

- One normal example with four to seven elements, and one ugly one, both with the expected result.
- Watch what your hand does, because it often shows the structure you need.
- Let the interviewer confirm your expectation.
- The examples become your first tests.

### Questions

Question: Why do you work through an example before you write code?
Answer: It shows whether I understood the task, and a wrong expectation is found at once. While I solve it by hand, I often see the method, for example that I always look back for earlier values. Afterwards I use the same example to test my code.

Question: What makes a poor example, and what makes a good one?
Answer: A poor one is too small or too regular, such as 1, 2, 3, and hides duplicates, wrong order and overlaps. A good one has four to seven elements with the feature that makes the task difficult. A second one covers an ugly case such as empty input or one element inside another.

Question: While solving an example by hand, you notice that you always compare with the last open element and remove it. Which structure fits?
Answer: A stack, because the element that was added last is removed first. It fits brackets, undoing steps and nested structures. Putting on and taking off cost constant time each, so the whole solution is linear.
