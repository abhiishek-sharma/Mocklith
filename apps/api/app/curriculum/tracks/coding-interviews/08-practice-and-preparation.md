---
title: Practice and interview preparation
level: advanced
---

## A study plan by weeks
Solving many problems without a plan is the most common way to waste months. You get better from the right order, from repetition, and from practice that resembles the interview. This plan is made for eight weeks with about eight hours a week. Below it you will find a short one for two weeks.

### Before you begin: where do you stand?

Take three easy and two medium problems of different kinds, 30 minutes each, without help. Note for each: understood, idea found, code correct, edges found. You will see whether you lack structures, ideas, or clean code, and you can shift the weeks accordingly.

### The eight weeks

| Week | Topics | Focus on the process |
|---|---|---|
| 1 | Costs, arrays, texts, hash maps | Ask questions, two examples |
| 2 | Two pointers, sliding window, prefix sums | Say the simple solution first |
| 3 | Stacks, queues, linked lists, binary search | Test by hand, borders |
| 4 | Trees, recursion, heaps | Talk while you code |
| 5 | Graphs: breadth and depth first search, order of tasks | Say cost and memory |
| 6 | Backtracking, intervals, greedy | Counterexamples |
| 7 | Dynamic programming, first simple forms | Getting unstuck |
| 8 | Mixed, full rounds with a clock | Everything together |

The courses on data structures and algorithms teach the content of each week. This course gives the process.

### A normal week

- **Two days new**: read the lesson, then solve two or three problems of this kind.
- **Two days practice**: two mixed problems a day, one of them from an earlier week.
- **One day repetition**: solve again what went wrong before, from an empty file.
- **One day interview**: 45 minutes with a clock, speaking aloud, best with a partner.
- **One day free.** Your head sorts things while you rest.

### One problem, 45 minutes

1. Up to 20 minutes alone, with the routine from this course.
2. If there is no idea: read only the first hint or the name of the method, then 10 more minutes.
3. If there still is none: read the solution, close it, and write it yourself from memory.
4. Write three lines into your log (next lesson).
5. Solve it again after two or three days, and once more after two weeks.

The most important rule is number 3. Reading a solution feels like understanding. Only writing it without looking shows if it is true.

### How many problems?

For most people, 80 to 120 well-chosen problems with repetition are enough for usual rounds. Someone who has seen 400 and repeated none often recognizes the task and still cannot write it. Begin with easy ones until they work without effort. Then stay with medium ones, because most rounds use those. Take hard ones only if the companies you want are known to ask them.

### Practice the way you will play

- In the language of the interview, in a simple editor, without completion.
- Aloud. Silent practice does not prepare you for talking.
- With a clock that you can see.
- Without running the code until you have tested it by hand.
- At least six full practice interviews with a person before the first important one. Friends from the course are fine. When you ask the questions yourself, you learn just as much.

### Two weeks

Days 1 to 3: hash maps, two pointers, windows. Days 4 to 6: trees, breadth and depth first search, stacks. Days 7 and 8: binary search, heaps, intervals. Days 9 and 10: simple dynamic programming and backtracking. Days 11 to 13: one full practice interview each day, and repetition of what failed. Day 14: only light repetition and sleep. Leave out rare topics completely.

### The last two days

No new topics. Read your log, write the four or five frames once from memory (binary search, window, breadth first search, backtracking, reading input). Test camera, editor and sound. Then rest. Tiredness costs more than one more problem brings.

### If you work or study full time

Four units of 45 minutes on weekdays and one longer one at the weekend are enough for steady progress, if you keep at it. A fixed time of day works better than "when I have time". If you miss a day, go on with the next one and do not double anything.

### Exercise

You have four weeks and five hours a week. Your test showed: ideas good, code often wrong at the borders, trees unknown. Plan the four weeks in one line each.

### Solution

Week 1: arrays, windows and binary search, with a table by hand for each problem, because borders are the weak point. Week 2: trees and recursion, starting with a simple walk and height, then breadth first search. Week 3: mixed problems from both weeks, plus stacks and heaps, and two practice interviews. Week 4: repetition from the log, three practice interviews with a clock, and one short look at simple dynamic programming. Good ideas are already there, so the time goes into testing and into the one large gap, and not into even more clever methods.

### Key points

- Find out first what you lack: structures, ideas or clean code.
- One topic per week, mixed with repetition of old problems and one spoken round.
- Struggle for up to 20 or 30 minutes, then learn from the solution and write it from memory.
- About a hundred well repeated problems are better than hundreds seen once.
- Practice aloud, with a clock, in a simple editor, and rest before the interview.

### Questions

Question: You read the solution of a problem and understood it. Why is this not enough?
Answer: Recognizing something is easier than producing it. I close the solution and write it from memory, and solve the problem again after some days. Only then do I know whether I can use the idea in an interview.

Question: How do you prepare if you have only two weeks?
Answer: I concentrate on the topics that come most often: hash maps, windows, trees, graph search, binary search, heaps, and the simplest dynamic programming. I practice a few problems for each and do full spoken rounds in the last days. I leave out rare topics on purpose.

Question: How long should you try to solve a practice problem before you look at the solution?
Answer: About 20 minutes with an active routine, then perhaps 10 more after a small hint. Giving up earlier trains nothing, and hours of searching take the time for other problems. What counts is what I do after reading: write it myself and repeat it.

## Learn from your mistakes
Two people solve the same 100 problems. One gets much better, the other hardly at all. The difference is usually what happens after the problem. A log of mistakes takes five minutes for each problem and shows you what to practice.

### Three lines per problem

```text
12 May  Longest quiet stretch (window)            35 min, with hint
Missed:  did not see that no negative numbers -> window possible
Kind:    did not use the limits
Next:    for each task, write down first what the limits allow
Again:   15 May ok (18 min) | 29 May
```

Write what stopped you, not what the solution was. "I should have used a window" does not help with the next task. "I did not notice that all numbers are positive" does.

### Kinds of mistakes

Give each mistake one kind. After 20 problems, count them.

| Kind | How it looks | What helps |
|---|---|---|
| Read | Solved another task | Four boxes, repeat aloud |
| Question | Assumption was wrong | List of areas |
| Idea | No approach, or a wrong one | More of this topic, table of clues |
| Border | One too many or too few | Table by hand, half-open ranges |
| Edge | Empty, equal, negative | Fixed list of edges |
| Language | Wrong function, hidden copy | Practice the tools |
| Cost | Too slow, wrongly calculated | Name the sizes first |
| Time | Idea right, not finished | Clock, simple solution earlier |
| Speaking | Silent, unclear | Practice aloud |

A small program can count for you. You could just as well make strokes on paper:

```python
from collections import Counter

log = [
    ("ranges", "border"), ("window", "question"),
    ("tree height", "ok"), ("two sums", "language"),
    ("binary search", "border"), ("queue", "edge"),
    ("merge lists", "border"), ("coins", "idea"),
]
kinds = Counter(kind for _, kind in log if kind != "ok")
for kind, times in kinds.most_common(2):
    print(kind, times)
```

Output:
```text
border 3
question 1
```

Three of seven mistakes are borders. So this week you do not need new topics. You need a table by hand for each loop. It is the kind of decision that a log makes possible.

### Repetition with growing gaps

Something that you solved with help should come back after about three days, two weeks and six weeks. If it works without help twice, take it out. If not, begin again. Solve it from an empty file and do not read your old solution first.

### Compare solutions

After you solved a problem, look at one other solution and ask three questions: is it simpler, is it faster, is there a trick in the language that I want to know? Take at most one thing from each problem. If your own is as good, go on.

Then change the task yourself: what if negative, what if as a stream, what if all solutions are wanted? So you practice follow-ups for free.

### After a real interview

Within an hour, write down: the task, where you hesitated, which hints came, how the time was divided. Then solve the problem in peace, completely. If you see the solution on the way home, that is normal. Ten minutes later without pressure, almost everyone sees more. The question that helps is not "Why was I so stupid?" but "Which step of the routine did I skip?"

Look for patterns over several interviews. If you always fail in the first call, the basics or the talking are missing. If you always fail in the last round, it may be depth, or the other rounds.

### Practice interviews with useful feedback

Ask your partner to write down three things while you work: the moment at which they no longer knew what you were doing, the first question you did not ask, and one good moment. "Was it good?" gives a polite yes. Give the same feedback in return.

### When you do not get further

A period without progress is normal, often after four to six weeks. Usually the reason is one of these: the problems are too hard, there is no repetition, or you read solutions too early. Go back one level for a week. Solve ten easy ones quickly and cleanly, aloud. Compare your time with the one of the first week. Often you have become better and only the problems have grown with you.

### Exercise

Here are three entries: "Did not see the solution." "Used `<=` instead of `<`." "Too slow." Rewrite each one so that it leads to a next step. Invent the details.

### Solution

"No approach for 20 minutes. I never asked what I would like to look up at once. Next: say question 4 of the routine aloud in each problem." "The loop ran one too far, because I mixed the length and the last position. Next: write 'right is excluded' next to each loop, and check the last round by hand." "Quadratic, because `in list` stood inside the loop. Next: underline each search inside a loop and ask if a set is possible." Each entry now names the situation, the cause and an action that you can do in the next problem.

### Key points

- Write three lines for each problem: what stopped me, which kind, what I do next time.
- Count the kinds and let the most frequent one decide what you practice.
- Repeat after about three days, two weeks and six weeks from an empty file.
- After an interview, write everything down and solve the task completely.
- Ask practice partners for moments, not for a verdict.

### Questions

Question: What do you write down after a practice problem that you did not solve?
Answer: What exactly stopped me, which kind of mistake it was, and what I will do differently in the next problem. The solution itself is less important. I also note when I will solve it again from an empty file.

Question: Your log shows that most mistakes happen at the borders of loops. What do you change?
Answer: I do not take new topics but practice borders: half-open ranges, a table by hand for the first and last round, and examples whose answer lies at the end. After ten problems I count again. The log shows whether it helps.

Question: You failed an interview. How do you use it?
Answer: I write down the task, my hesitations and the hints within an hour, and later solve the problem completely. Then I ask which step of the routine I skipped and make that the focus of the next week. One interview says little, but several show a pattern.

## Tricky cases and scenarios with full answers
Read each case, cover the answer and say your own aloud. In most of them, there is a second way that is also good. What matters is that you have a reason.

### Scenario 1: the wrong expectation

"You are sure that your result is right, but the interviewer says that they expect 4 and not 5."

Do not insist, and do not change the code at once. "Let me go through the example so that we find the difference. I count these five: ... Which one would you not count?" Either you misread the rule, or the interviewer has counted wrongly. Both happen. The example decides, not the louder voice.

### Scenario 2: the interviewer is silent

"You explain, and nothing comes back, not even a nod."

Go on speaking in blocks and ask specific questions at the fixed points: "I would now write the version with the heap. Do you agree?" They may be taking notes, or have been told to give no help. Do not take silence as criticism.

### Scenario 3: the interviewer interrupts constantly

Answer briefly and return: "Yes, that would work with duplicates too. I am here, at the inner loop." If you lose the thread, ask for two minutes: "May I finish this block? Then I will gladly go into it."

### Scenario 4: you do not know the structure they name

"Would a trie not be better here?" You only know the word. "I know that a trie stores words by common beginnings, but I have never written one. If I understand it correctly, we would only have to walk through the first three letters. Is that the idea?" You show what you know, and make a conversation out of it. "Yes, sure" would lead to "Then please write it".

### Scenario 5: the solution is right, but ugly

"Five minutes left, everything works, and one function has 40 lines." Say it and use the time: "It works. I would now take this block out as a function and rename `x`. Would you prefer that, or would you like to talk about the cost?" You leave the choice to the interviewer, and the problem has been named.

### Scenario 6: two problems, one clock

"Minute 25 of 45, the first problem has an error that you cannot find, and a second one is still waiting." Name the options: "I think that the error is in the update of the border. I can take three more minutes for it or go on. What do you prefer?" Usually the interviewer decides. If it is up to you, take the three minutes and then move on.

### Small predictions

Interviewers like short pieces of code. What does this print?

```python
def add_all(numbers, target=None):
    target = target or []
    for number in numbers:
        target.append(number)
    return target


mine = []
print(add_all([1, 2], mine), mine)
mine = [0]
print(add_all([1, 2], mine), mine)
```

Output:
```text
[1, 2] []
[0, 1, 2] [0, 1, 2]
```

An empty list counts as false, so `target or []` creates a new list in the first call, and `mine` stays empty. In the second call, `mine` is not empty and is changed. The repair is `if target is None: target = []`. Say your thoughts in this order: what is passed, what does the condition do, which object is changed?

### Questions about the way you work

At the end there are often questions such as: "How would you test this in a project?" Tests for the normal case, the edges and an error, as well as a comparison with a simple version on random inputs. "Would you put this into production?" Name what is missing: checks of the input, limits, logging, a measurement with real sizes.

### What to do with a bad feeling

After the round you will remember the errors. Interviewers have seen them too, but next to everything else. Many people with a bad feeling go on to the next round. Write your notes, solve the task, and let it go.

### A last checklist

- Before: language, rounds and length known, editor tested, frames repeated.
- First minutes: repeat, limits, two or three questions, two examples.
- Middle: simple solution, better idea with a reason, agreement, clean code while you speak.
- End: go through it by hand, edges, cost, what you would do in a project.
- Always: hints are help, silence is announced, errors are repaired calmly.

### Exercise

Answer aloud, in under a minute: "You had 45 minutes and only finished the simple solution. How do you close the interview?"

### Solution

"The simple version is correct and tested with our examples. It is quadratic, and with 100,000 entries it would take minutes. The slow part is the search in the inner loop. With a hash map from the value to its position, this would become one constant step on average, and the whole would be linear with linear memory. I would replace these two lines here. Then I would compare both versions on random lists." In less than a minute you have stated what works, what it costs, where the problem lies and how it would go on. It turns an unfinished task into a round with a good end.

### Key points

- If results differ, go through the example together. The example decides.
- Handle silence, interruptions and unknown terms with short, specific questions.
- When time is short, name the options and let the interviewer choose.
- Close an unfinished solution with what works, its cost, the slow place and the next step.

### Questions

Question: The interviewer says that your result is wrong, but you believe it is right. What do you do?
Answer: I go through the example step by step and ask at which point we differ. If I misread the rule, I see it now and repair it. If the expectation was wrong, the example shows that without an argument.

Question: The interviewer mentions a data structure that you know only by name. How do you react?
Answer: I say what I know about it and that I have never written it, and check whether I understood the idea correctly. Then I try to use it for the task at least in words. Pretending to know it would be exposed by the next question.

Question: You finished only the simple solution before the time ran out. What do you say in the last minute?
Answer: I say that it is correct and tested, name its cost and the slow place, and describe the change that would make it faster with its new cost. So the interviewer sees that only time was missing. I do not apologize at length.

Question: How would you make sure that your interview solution is right before using it in a real project?
Answer: I would write tests for the normal case, for the edges and for wrong input, and compare it with a simple version on many random inputs. Then I would measure it with realistic sizes and let a colleague review it. I would also check if the library already offers something suitable.
