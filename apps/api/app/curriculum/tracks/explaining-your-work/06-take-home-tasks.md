---
title: Take-home tasks
level: intermediate
---

## Plan and build a take-home task
Some companies give you a small project to do at home: a page with a list and a filter, a program that reads a file, an analysis of a dataset. You get a few hours or days, and afterwards you often talk about it. It is a chance for people who do not like to code with someone watching, but it also has traps.

### Before you accept

Ask what is not clear: how much time do they expect, until when, what is judged, is there a talk afterwards, may you choose the language? Three to six hours are common. If the task would take a week, or looks like real work for their product, you may ask politely: "I can invest about five hours. Which part is most important to you?" That is a normal question, and how they react tells you something too.

### Read it three times

The most frequent reason for a rejection is not bad code. It is a missed requirement. Copy the task into a list and turn each sentence into a line that you can tick:

```text
[ ] reads the CSV file, path as an argument
[ ] shows the five customers with the highest total
[ ] rows with a missing amount must not stop the program
[ ] tests
[ ] README with instructions
( ) optional: output as JSON
```

"Must" comes before "optional". An extra function does not make up for a missing one.

### A plan for five hours

| Time | What |
|---|---|
| 0:00 to 0:30 | Read, list, write questions and assumptions |
| 0:30 to 1:00 | Structure, and an empty program that starts |
| 1:00 to 3:00 | The required functions, each with a test |
| 3:00 to 3:45 | Errors, edges, ugly input |
| 3:45 to 4:30 | README and cleaning up |
| 4:30 to 5:00 | Start it in an empty folder, read everything again |

Something should run after an hour, even if it is small. If you stop then, you have at least a program that works and not five half ones.

### What reviewers look at

A reviewer has perhaps 20 to 30 minutes. They usually do this: read the README, start the program, try something strange, open the main file, look at the tests. So spend your effort there:

1. It starts with the commands in your README, on the first try.
2. It does what the task says.
3. Wrong input gives a clear message.
4. The structure can be seen from the names of files and functions.
5. The tests check behavior that matters.
6. The size fits the task.

The last point is underestimated. A program with 15 classes for a task of 80 lines shows that you like patterns, not that you can judge. Write it as you would in a team, simple and with clean borders.

### A small example

The task: total for each customer, the best first, bad rows must not stop the program.

```python
import csv
import io
from collections import defaultdict


def top_customers(rows, limit):
    """Return (best customers with totals, numbers of bad rows)."""
    totals = defaultdict(int)
    bad_rows = []
    for number, row in enumerate(rows, start=2):  # row 1 is the header
        try:
            totals[row["customer"]] += int(row["cents"])
        except (KeyError, TypeError, ValueError):
            bad_rows.append(number)
    ranked = sorted(totals.items(), key=lambda pair: (-pair[1], pair[0]))
    return ranked[:limit], bad_rows


sample = io.StringIO("customer,cents\nada,500\nbo,\nada,250\ncy,750\n")
best, bad = top_customers(csv.DictReader(sample), limit=2)
print(best)
print("rows that could not be read:", bad)
```

Output:
```text
[('ada', 750), ('cy', 750)]
rows that could not be read: [3]
```

Look at the small decisions. The calculation is a function without files, so it can be tested easily. Bad rows are reported with their number and not swallowed. Customers with the same total are sorted by name, so that the result is always the same. Such points are what you talk about later.

### Assumptions

If something is open and nobody can answer in time, decide and write it down: "Amounts are whole cents. If two customers have the same total, the name decides." An assumption that is written down is a decision. An unwritten one is an error.

### Help and honesty

Read the rules. Searching for documentation is practically always allowed. If you used larger pieces from elsewhere, or a tool that writes code, name it if the rules ask for that, and leave it out if they forbid it. If the rules do not mention it, ask. Either way, you must be able to explain and change each line in the talk afterwards. Do not let another person do the task. In the discussion, it takes five minutes to notice.

### Exercise

The task says: "Build a small web service for notes. Create, list, delete. Store in memory or a database. We expect about 3 hours. Tests welcome." You have the idea to add users with login, tags and a nice page. What do you do?

### Solution

First the three required functions with clear answers for errors, for example deleting a note that does not exist, or an empty text. Storage in memory is allowed, so take it, and hide it behind a small border so that a database could follow. Then a few tests for these cases and a README. Login, tags and a page were not asked for. Write them into the README under "What I would do next", with one sentence each about the reason. In this way the reviewer sees that you had the ideas and that you respected the limits.

### Key points

- Clarify time, criteria and rules before you start.
- Turn the task into a list and finish all "must" points before anything else.
- Have something that runs after an hour, and keep a fixed part of the time for README and testing in an empty folder.
- Keep the size fitting to the task, and write down your assumptions.
- Everything you submit must be something you can explain.

### Questions

Question: What do you do first when you receive a take-home task?
Answer: I read it several times and turn each requirement into a line that I can tick, separated into required and optional. I ask about time, criteria and open points. Then I plan the hours, with time for tests, README and a last run in an empty folder.

Question: Why can too much code harm you in a take-home task?
Answer: The reviewer has little time and looks for judgment. Extra layers and functions hide the solution, bring more errors and show that I did not respect the size of the task. A simple solution with a list of possible next steps is stronger.

Question: A requirement is unclear and nobody answers before the deadline. How do you handle it?
Answer: I choose a sensible meaning, write the assumption into the README, and build the code so that it could be changed in one place. In the talk I explain why I chose it. I do not leave the point out in silence.

## Hand in and discuss a take-home task
The code is ready. Now two things decide: what the reviewer sees in the first five minutes, and how you speak about it afterwards.

### The last half hour

1. Copy the project into an empty folder and follow your README word by word.
2. Run the tests there.
3. Read each file from top to bottom as if somebody else had written it. Remove old attempts, prints and comments such as "TODO fix".
4. Go through the list from the task one last time.
5. Check that no passwords, no private paths and no huge folders with installed packages are included.
6. Send it in the form that they asked for, with a short message.

**Message, an example to adapt.** "Hello Ms. Ortiz, here is my solution: (link). It covers all required points. I worked on it for about five hours. The README says how to start it, which assumptions I made and what I would do next. I look forward to the talk."

Tell the true time. If you needed ten hours, say so. An invented three hours raises the expectation and makes gaps in the code harder to understand.

### The README for a task

It is shorter than for your own project, with these parts: start, tests, structure in three lines, decisions, assumptions, what is missing. A reviewer who reads "I did not build paging, because the task speaks of a small list. I would add it at about 1,000 notes" no longer has to write "no paging" on the list of faults.

### Prepare the discussion

You will meet people who have read your code in the last hour. Read it yourself on the same day. Expect these questions:

| Question | What to prepare |
|---|---|
| Give us a short overview | One minute, with the path of one request |
| Why this structure? | Need, alternative, price |
| What would you do with more time? | Two or three points in order, with reasons |
| What are you not happy with? | One honest place |
| How would you test X? | A case that is missing today |
| What if there were a million notes? | The first limit |
| Now please change it | Practice small changes |

### Changing it live

Often they ask for an extension: "Notes should now have a due date." This tests whether you know your code, and if it can be changed. Work as in a team:

1. Repeat the wish and ask what is open: "May the date be empty? What does the list do with it?"
2. Say which places will be touched.
3. Write a test first or the smallest step.
4. Speak while you do it, and run it often.

If the change is hard because of your structure, say so: "Here it takes its revenge that the rules and the storage are in one function. I would separate them first." It is not a defeat. Everybody knows that three hours lead to compromises.

### Sample dialogue

- **Interviewer:** You load all notes into memory for each request. Why?
- **Candidate:** The task spoke of a small personal list. Then it is the simplest way, and the code has one place less where something can go wrong.
- **Interviewer:** And with a million?
- **Candidate:** Then this line would be the first to break, both time and memory. I would put the filter and the limit into the database and add an index on the date. The function that the page calls would stay the same.
- **Interviewer:** There is no test for deleting.
- **Candidate:** That is true, I forgot it. The case that matters most would be deleting a note that does not exist. I think it returns 404, but without a test, that is only what I think. Shall I write it now?

The last answer is the best one of the three. It admits, names the important case, separates thinking from knowing, and offers to act.

### If you do not hear anything

After the time that they named, ask once in a friendly way. If you are rejected, ask for one or two points about the code. You invested hours, so the question is fair. Some companies answer in detail. Keep the task in your folder, but do not publish it if they asked you to keep it private.

### When you could not finish it

Hand in what works, on time, and say what is missing: "The import works and is tested. The page exists only as a sketch. I had planned the time badly and spent too long on the import." A clean part with a clear statement is better than a complete ruin, and it is much better than silence.

### Exercise

You get this feedback question in the talk: "Your code has a function `process` with 90 lines. What do you think about it?" Write an answer in three or four sentences that is neither a defense nor a collapse.

### Solution

"It is too long, and I noticed that when I read it again this morning. It does three things: reading, checking and adding up. I would take out the checking first, because these rules are the part that changes most, and I would like to test them alone. I left it at the end because I wanted to use the last half hour for the README." It names the problem precisely, gives an order with a reason, and explains the compromise without hiding behind it.

### Key points

- Test the hand-in in an empty folder and read all of it as a stranger.
- The README names decisions, assumptions and what is missing, before the reviewer does.
- Read your code on the day of the talk, and prepare overview, reasons, next steps and an honest weak place.
- For a live change: ask, name the places, take small steps, speak.
- Unfinished but clean, on time and openly described is better than late or broken.

### Questions

Question: You are asked in the discussion what you are not happy with in your solution. What do you say?
Answer: I name one real place, why it is a problem and how I would change it first. I add why I left it, for example because required points came first. "Nothing" would sound as if I had not read it again.

Question: The interviewer asks you to add a function to your solution live. How do you proceed?
Answer: I repeat the wish and clarify the open points, then I say which places I will change. I take a small step, preferably with a test, run it, and go on. If my structure is in the way, I say so and propose a small change to it first.

Question: You could not finish the take-home task in time. What do you do?
Answer: I hand in what works on time and describe clearly what is missing and why. The finished part should be clean and tested. If I know earlier that I need more time, I ask for it before the deadline and not after it.
