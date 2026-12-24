---
title: Assessments, debugging, SQL and machine coding
level: intermediate
---

## Online assessments
An online assessment is a test without a person: you get a link, a time limit and one to four problems, sometimes with multiple choice questions. A program runs your code against hidden test cases. The rules differ from those of a talk, so prepare for it separately.

### Before you start

- Read the mail completely: length, number of tasks, languages, until when, may you pause?
- Do the practice test of the platform, if there is one. You learn where the input comes from and where to see errors.
- Choose a quiet time, charge the laptop, close other programs. Some tests record the screen or the camera, and leaving the window can be reported.
- Have paper, water and, if it is allowed, your notes ready.

Stick to the rules about help. If outside help is forbidden, then help from other people, other windows or tools is cheating, and in the next round you would have to explain the code.

### The first five minutes

Read all tasks before you begin. Estimate for each: easy, medium, hard. Then begin with the easiest. The order on the page is not always the order of difficulty, and points are lost by people who spend 50 minutes on task 1.

A plan for 90 minutes and three tasks:

| Time | What |
|---|---|
| 0 to 5 | Read everything, sort |
| 5 to 25 | Easy task, completely, with edges |
| 25 to 55 | Medium task |
| 55 to 80 | Hard task, first the simple solution |
| 80 to 90 | Edges, borders, check what was submitted |

### Partial points

Most platforms count the number of test cases that pass. So a slow, correct solution often brings part of the points. Submit it first, then improve it. If the first half of the tests has small inputs, the quadratic version passes them.

### Reading results

| Message | Likely cause |
|---|---|
| Wrong answer | Edge case, misread rule, wrong output format |
| Time limit exceeded | Cost too high, slow input, endless loop |
| Runtime error | Index outside, empty input, division by zero, recursion too deep |
| Memory limit exceeded | Table too large, copies |
| Passes the samples, fails hidden tests | Edges, large values, duplicates |

Without seeing the hidden tests, you must guess them. Go through: empty, one element, all equal, negative, largest size, largest values. For "time limit", compare the size of the input with your cost before you change small things. Making a quadratic solution twice as fast does not help with n = 200,000.

### Input as text

Some tests give you a function to fill in. Others want a program that reads from the standard input and prints. Prepare the frame for your language:

```python
import io


def solve(stream):
    n, limit = map(int, stream.readline().split())
    values = list(map(int, stream.readline().split()))[:n]
    return sum(1 for value in values if value <= limit)


# in a real test: import sys; print(solve(sys.stdin))
print(solve(io.StringIO("5 10\n4 12 10 3 99\n")))
```

Output:
```text
3
```

With the reading inside a function you can test it with a text. Watch the format of the output exactly: spaces, line breaks, capital letters, number of decimals.

### Multiple choice

Questions about costs, output of small programs, SQL or networks are common. Read "not" and "all that apply" twice. If wrong answers cost points, leave out what you would only guess. If they do not, answer everything.

### Speed comes from typing less

Prepare what you need again and again so well that you can write it without thinking: binary search, breadth first search, sliding window, reading input. Practice with a clock and in the same kind of editor, without completion of names. An assessment is not the place for a new language.

### Afterwards

Write down the tasks in your own words and what stopped you, for your own practice. Do not publish them, because you usually agreed not to. Then solve the open task in peace. Very similar tasks may come back in the talk: "Tell me about your solution to the second task."

### Exercise

You have 70 minutes for two tasks. After 35 minutes, the first one passes 7 of 12 test cases, and the rest report "time limit exceeded". You have not read the second one. What do you do?

### Solution

Read the second task now, which takes three minutes. If it is easier, solve it first, because the 7 cases are safe. Then return with the rest of the time. For the first task, do not polish the code. Compare your cost with the size of n. If it is quadratic with n = 100,000, look for the repeated work, for example a search in a list, and replace it with a set or a prefix sum. If you find nothing, stay with the partial points and use the time to test the edges of the second task.

### Key points

- Read all tasks first, begin with the easiest, and plan a fixed time for each.
- Submit a correct slow solution first, because partial points count.
- Guess hidden tests by the list of edges, and with "time limit" change the cost and not the details.
- Prepare a frame for reading input, and match the output format exactly.
- Keep to the rules about help, because you will have to explain your code.

### Questions

Question: Your solution passes the samples but fails hidden tests. How do you search for the reason?
Answer: I go through the edges: empty input, one element, equal and negative values, largest sizes and values, and I read the output format again. Then I compare my solution with the simple one on small random inputs. The error message helps too, because a time limit has other causes than a wrong answer.

Question: How do you divide your time if an online test has three tasks?
Answer: I read all three first, begin with the easiest and set a limit for each. For the hard one I write the simple solution first, because it often brings partial points. I keep the last ten minutes for edges and for checking the submission.

Question: Your solution exceeds the time limit. What do you check first?
Answer: Whether the cost fits the size of the input at all. A quadratic solution with 200,000 elements needs a different approach. Only if the cost fits, I look at slow input, copies and hidden searches.

## Live rounds: shared editor, whiteboard and pair programming
The same problem feels different depending on where you write. Find out beforehand which form it will be, and practice in exactly this form at least three times.

### Shared editor

You both see a text document, often without running and without completion. Turn off help in your own editor while you practice, because otherwise you will miss it. Tips:

- Write the task, the example and the plan as comments at the top.
- Say when you scroll or jump: "I am going back to the function above."
- Use short, clear names, because you type everything yourself.
- If the code can run, run it early with a small call.
- Do not correct each typing error at once if you are in the middle of a thought.

### Whiteboard or paper

- Begin at the top left, write small, and leave two lines free between blocks.
- Draw the data next to it: list, pointers, tree. The interviewer reads your drawing before your code.
- Correct with a line and an arrow, and do not wipe everything away.
- Step aside when you explain, and speak toward the person.
- Test with your finger: point to a line and write the values next to it.

Missing semicolons are not important there. Missing borders and missing returns are.

### Pair programming

In a **pair programming** round, you work with someone from the team on a small project, often for 60 to 90 minutes. There is existing code, tests and a wish: "Orders should be able to get a discount." The task is usually not hard. They want to know what it is like to work with you on a Tuesday morning.

What counts:

1. **Understand the code before you change it.** Start the program or the tests. Look at the names of the files. Ask: "Where does an order come in?"
2. **Small steps.** One change, run it, next one.
3. **Follow the style of the project**, even if you would do it differently.
4. **Use the other person.** They are not an examiner who may not speak. "Is there already a function for dates here?" is a good question.
5. **Share the thinking.** "I would first write a test that shows the missing discount. Do you agree?"
6. **Accept suggestions** and say why if you do not.

**Weak example.** Someone reads for ten minutes in silence, says "I would write this new", and changes four files at once.

**Stronger example to adapt.** "I will start the tests first to see if all of them pass. Good, 14 pass. I am looking for the place where the total is calculated. Here, `total_price`. There is a test for it, so I will write a second one with a discount next to it. It must fail first."

### A small step as an example

The existing function and its test are given. The wish: 10 percent discount from 5,000 cents.

```python
def total_price(items):
    return sum(price * count for price, count in items)


def total_with_discount(items, threshold=5000, percent=10):
    total = total_price(items)
    if total >= threshold:
        total -= total * percent // 100
    return total


assert total_with_discount([(1000, 2)]) == 2000
assert total_with_discount([(1000, 5)]) == 4500
assert total_with_discount([(4999, 1)]) == 4999
print("ok")
```

Output:
```text
ok
```

The old function stays as it is, so existing callers do not change. The tests cover below, exactly at and just under the border. The question to the partner is: "Does the discount apply at exactly 5,000, or only above? And in whose favor do we round?" With `//`, the discount is rounded down.

### Driver and navigator

Sometimes roles are agreed: one types (driver), the other thinks ahead (navigator). As the driver, say what you do. As the navigator, speak about goals and not about keys: "We still need the case without a customer", not "Now type if". Give the other person time to finish a thought.

### If something is new to you

You do not have to know the framework. "I have not used this test library. How do I run a single test here?" is normal. How you learn something in front of them is part of what they want to see.

### Exercise

In a pair round you find that the existing code has an ugly function with 120 lines, and the new wish affects it. What do you say and do?

### Solution

Say what you see without judging whoever wrote it: "This function does several things. Before I add something, I would like to be sure that I break nothing. Are there tests for it?" If not, write one or two for the present behavior. Then suggest a small step: "I would take only the calculation of the price out into its own function, and put the new rule there. The rest stays for today. Is that all right?" You improve the place that you need, stay within the time, and involve your partner. Rewriting everything would be risky and was not asked for.

### Key points

- Practice in the form you will meet: shared editor, whiteboard or a real project.
- Write task, example and plan where both can see them, and leave space.
- In pair work: understand first, run the tests, small steps, follow the style, and ask your partner.
- Improve only the place that you need for the wish.

### Questions

Question: What does a company want to see in a pair programming round?
Answer: How I work with others on existing code: whether I understand before I change, take small tested steps, share my thoughts and accept suggestions. The task itself is often simple. Being the fastest alone does not help there.

Question: You start a pair programming round in a project that you do not know. What are your first steps?
Answer: I run the program or the tests to see that everything works, look at the structure and ask where the relevant part begins. Then I look for an existing test near the wished change and write a failing one next to it. After that I change as little as possible.

Question: How do you correct code on a whiteboard?
Answer: I leave space between the lines from the start, cross out the wrong part and add the new one with an arrow. I say what was wrong and then go through the example again from there. Wiping everything away costs time and the overview.

## Debugging rounds
In a debugging round, you get code that does not work and must find out why. Sometimes it is one function with three errors, sometimes a small project with failing tests. It is close to real work, and still few people prepare for it.

### What they watch

Not only if you find the error, but how. Whoever changes things until it is green looks weak, even if they are quick. A method looks good:

1. **Reproduce**: run it and see the error with your own eyes.
2. **Understand what should happen.** Read the test or the description.
3. **Read the message** from top to bottom: kind of error, line, values.
4. **Make a guess** and say it: "I believe that the last element is missing."
5. **Test the guess** with the smallest means: a print, a breakpoint, a small input.
6. **Repair the cause**, not the symptom.
7. **Check** the failing case and the others.
8. **Look for relatives**: does the same error exist in another place?

The course on debugging goes deeper into the tools. Here is the way it looks in an interview.

### An example

The description: "The function returns the average rating for each film, rounded to one decimal. Films with fewer than two ratings are left out." The code:

```python
def averages(ratings, result={}):
    for film, stars in ratings:
        result.setdefault(film, []).append(stars)
    for film in result:
        if len(result[film]) >= 2:
            result[film] = round(sum(result[film]) / len(result), 1)
    return result


print(averages([("Rain", 4), ("Rain", 5), ("Moon", 2)]))
```

Output:
```text
{'Rain': 4.5, 'Moon': [2]}
```

The result looks nearly right. **What you say:** "Expected is only Rain with 4.5. Moon is still there, with the list instead of a number. So films with too few ratings are not removed. The 4.5 is right. Let me check whether that is luck. It divides by `len(result)`, that is the number of films, here 2, and Rain has two ratings. So it is luck. With a third film it would be wrong."

A test for the guess: add `("Moon", 3)` and `("Sun", 1)`. Rain would then be 9 divided by 3, so 3.0. Then the third error: `result={}` as a default value is created once, so the second call would find the values of the first. Now the repair, in which collecting and calculating are separated:

```python
def averages(ratings):
    by_film = {}
    for film, stars in ratings:
        by_film.setdefault(film, []).append(stars)
    return {
        film: round(sum(stars) / len(stars), 1)
        for film, stars in by_film.items()
        if len(stars) >= 2
    }


ratings = [("Rain", 4), ("Rain", 5), ("Moon", 2), ("Sun", 1)]
print(averages(ratings))
print(averages(ratings))
```

Output:
```text
{'Rain': 4.5}
{'Rain': 4.5}
```

The second call proves that nothing is left over from the first.

### Where errors like to hide

| Place | Look for |
|---|---|
| Loops | First and last round, wrong end |
| Conditions | `<` or `<=`, and or or, wrong order |
| State | Values that survive a call, shared lists |
| Types | Text instead of number, integer division |
| Copies | Two names for the same object |
| Time | Order of steps, missing waiting, time zones |
| Empty | None, null, empty list |
| Names | Two similar variables mixed up |

Interviewers often hide several errors, and one covers another. After the first repair, do not stop. Run everything again.

### Larger projects

If you get a project with ten files, do not read everything. Start at the failing test and follow the call. Search for the text of the error message in the code. Halve the way: is the value still right in the middle? Then the error lies after that. In a project with history, also look at what changed last, if you may.

### Talk about it

**Example to adapt.** "The test expects 3 and gets 4. I suspect that a duplicate is counted. I will print the list before the counting. Yes, Ada is in it twice, once with a space. So the counting is right, and the error is in the reading. I will cut spaces there and then look if other fields need it as well."

### When you cannot find it

Say what you have ruled out: "The input is right, the filter too. So it must be between here and here." It is a real result. Then check the assumption that you never questioned: is it really this file that runs? Is the test itself right? Sometimes the error is in the test, and noticing it is a plus.

### Exercise

This function should return the number of days on which the temperature was above the average. For `[10, 20, 30]` that is 1. A colleague reports: "It gives me 2." Reproduce it by hand, say your guess, how you test it, and repair it.

```python
def warm_days(temps):
    total = 0
    count = 0
    for temp in temps:
        total += temp
        if temp > total / len(temps):
            count += 1
    return count
```

### Solution

Guess: the comparison happens while the sum is still growing, so it compares with an unfinished average. Test by hand: for 10 the sum is 10, and 10 / 3 is about 3.3, so the first day counts. That proves it. The next, 20 against 10, counts too, and 30 against 20 as well, so this gives 3 and not 2.

The report says 2, and the code gives 3. So the description of the error is not exact, and running it yourself shows that. The repair needs two passes:

```python
def warm_days(temps):
    if not temps:
        return 0
    average = sum(temps) / len(temps)
    return sum(1 for temp in temps if temp > average)


print(warm_days([10, 20, 30]), warm_days([]), warm_days([5, 5]))
```

Output:
```text
1 0 0
```

That is why "reproduce" is the first step: people who report errors often remember a number wrongly.

### Key points

- Reproduce, understand, read the message, guess, test, repair the cause, check, look for relatives.
- Say each guess and how you test it, and never change at random.
- An answer that is right by accident is still an error, so test with a second input.
- Expect several errors, and question the test and the report too.

### Questions

Question: You get a function with an unknown error. What do you do in the first two minutes?
Answer: I run it with the failing input and see the result myself, and I read what is expected. Then I look at the message and the values and say a first guess. I change nothing until I have tested this guess.

Question: What is the difference between repairing a symptom and a cause?
Answer: A symptom repair hides the wrong result at the place where it is seen, for example by catching an error or subtracting one. A cause repair corrects the place where the wrong value arises. I can tell the difference by whether I can explain why the error happened.

Question: A test fails, but the code seems right to you. What do you consider?
Answer: That the test could be wrong or could test an old rule. I compare both with the description and ask if it is unclear. I do not simply change the expected value to make it green, but say what I found.

Question: Why is it dangerous when a function gives the right result for only one test?
Answer: It can be right by accident, for example because two numbers happen to be equal in this input. I choose a second input with other sizes and values. Only when I can explain the calculation do I trust it.

## SQL rounds
For data jobs, and often for backend jobs, there is a round with SQL. You get two or three tables and questions such as "Which customers ordered in March but not in April?" The SQL course teaches the language. This lesson shows how to work through such a round.

### The steps

1. **Read the tables.** What is one row? What is the key? Which column leads to the other table?
2. **Repeat the question** and name the shape of the result: which columns, one row per what?
3. **Ask**: duplicates? Missing values? Ties? Customers without orders, too?
4. **Build in layers**, from the inside out, and say each layer.
5. **Check** with a few rows by hand.

"One row per what?" is the most important question. It decides about GROUP BY and shows whether a join multiplies rows.

### An example

Tables: `customers(id, name)` and `orders(id, customer_id, cents, day)`. Question: "For each customer, the total and the number of orders, also for customers without orders. The largest total first."

**What you say:** "One row per customer, including those without orders. So I start from customers and use a left join. For those without orders, the sum is NULL, and I turn it into 0. I count the column of the orders, not the rows, because otherwise a customer without orders would get a 1."

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer_id INTEGER,
  cents INTEGER, day TEXT);
INSERT INTO customers VALUES (1, 'Ada'), (2, 'Bo'), (3, 'Cy');
INSERT INTO orders VALUES
  (1, 1, 500, '2026-03-02'), (2, 1, 700, '2026-04-10'),
  (3, 2, 900, '2026-03-20');

SELECT c.name,
       COALESCE(SUM(o.cents), 0) AS total,
       COUNT(o.id) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY total DESC, c.name;
```

Output:
```text
name | total | orders
Ada | 1200 | 2
Bo | 900 | 1
Cy | 0 | 0
```

### The types of questions

| Question | Tool |
|---|---|
| Customers without orders | LEFT JOIN with IS NULL, or NOT EXISTS |
| Groups with more than n | GROUP BY with HAVING |
| The newest order of each customer | ROW_NUMBER with PARTITION BY |
| The second highest price | DENSE_RANK, or LIMIT with OFFSET on distinct values |
| Compare with the month before | LAG |
| Running total | SUM with OVER and ORDER BY |
| In March but not in April | EXISTS and NOT EXISTS |
| Several counts in one row | SUM with CASE |

"The newest per group" comes so often that you should be able to write it in your sleep:

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer TEXT, cents INTEGER, day TEXT);
INSERT INTO orders VALUES
  (1, 'Ada', 500, '2026-03-02'), (2, 'Ada', 700, '2026-04-10'),
  (3, 'Bo', 900, '2026-03-20');

WITH ranked AS (
  SELECT customer, cents, day,
         ROW_NUMBER() OVER (
           PARTITION BY customer ORDER BY day DESC, id DESC) AS place
  FROM orders
)
SELECT customer, cents, day
FROM ranked
WHERE place = 1
ORDER BY customer;
```

Output:
```text
customer | cents | day
Ada | 700 | 2026-04-10
Bo | 900 | 2026-03-20
```

`id DESC` decides if there are two orders on the same day. Saying this without being asked shows that you think of ties.

### Traps that interviewers watch for

- **NOT IN with NULL.** If the inner list contains a NULL, the result is empty. NOT EXISTS is safe.
- **A condition on the right table in WHERE** turns a LEFT JOIN into an inner one. It belongs in ON.
- **A join with two "many" sides** multiplies rows, and sums become too large. Sum up each side first.
- **COUNT(*) and COUNT(column)** differ with NULL.
- **WHERE and HAVING**: rows before grouping, groups after it.
- **Dates**: `day >= '2026-03-01' AND day < '2026-04-01'` is safer than BETWEEN, if times are included.
- **Integer division**: `1 / 2` is 0 in several databases.

### Say something about speed

After the solution, you are often asked: "What if the table has a hundred million rows?" Answer: an index on the columns of the join and the filter, here `orders(customer_id, day)`, reading only the columns that you need, filtering early, and looking at the query plan to see what the database really does.

### If you do not know the function

Names of date functions differ between systems. Say it: "In this database I would have to look up how to cut a date to its month. I will call it month_of." The logic counts.

### Exercise

With the table `orders(id, customer, cents, day)`: which customers ordered in March 2026, but not in April 2026? Write the query and name one question that you would ask before.

### Solution

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer TEXT, cents INTEGER, day TEXT);
INSERT INTO orders VALUES
  (1, 'Ada', 500, '2026-03-02'), (2, 'Ada', 700, '2026-04-10'),
  (3, 'Bo', 900, '2026-03-20'), (4, 'Bo', 100, '2026-03-21');

SELECT DISTINCT o.customer
FROM orders o
WHERE o.day >= '2026-03-01' AND o.day < '2026-04-01'
  AND NOT EXISTS (
    SELECT 1 FROM orders later
    WHERE later.customer = o.customer
      AND later.day >= '2026-04-01' AND later.day < '2026-05-01');
```

Output:
```text
customer
Bo
```

Bo ordered twice in March, so without DISTINCT the name would appear twice. A useful question before: "Do canceled orders count?" In real tables there is nearly always a status, and it changes the answer.

### Key points

- First ask what one row of the tables is, and what one row of the result should be.
- Build the query in layers and explain each one.
- Know newest per group, missing partner, conditional sums and comparison with the row before.
- Name the traps yourself: NULL with NOT IN, multiplied rows, conditions in WHERE after a left join.

### Questions

Question: A sum in your query is suddenly twice as large as expected after you joined another table. What happened?
Answer: The new table has several rows per key, so each row of the first table appears several times and is added several times. I sum up each side in its own subquery first and then join. I check by comparing the number of rows before and after the join.

Question: Why does `COUNT(o.id)` give 0 for a customer without orders, but `COUNT(*)` gives 1?
Answer: The left join creates one row for this customer, with NULL in all columns of orders. `COUNT(*)` counts rows, so it is 1. `COUNT(o.id)` counts only values that are not NULL.

Question: How do you find the newest order for each customer?
Answer: I number the orders for each customer with ROW_NUMBER, partitioned by customer and ordered by date descending, with the id as a tie breaker. In the outer query I keep number 1. With MAX(date) and GROUP BY alone I would not get the other columns of that order reliably.

## Machine coding rounds: plan before you type
In a **machine coding** round, you build a small working program in 60 to 120 minutes: a parking garage, a splitting of bills, a game, a small shop, or in the frontend a component such as a list with search. It is popular where companies want to see how you organize code. Afterwards, somebody reads it with you and asks for a change.

### What counts

1. It runs, and the required functions work.
2. The code is divided into sensible parts.
3. Errors are handled with clear messages.
4. A new requirement can be added without rebuilding everything.
5. Names, tests, order.

The order is important. Beautiful classes that do not run lose against a simple program that works. The course on object-oriented design explains how to find good classes. This lesson is about the plan and the clock.

### A clock for 90 minutes

| Minutes | What |
|---|---|
| 0 to 10 | Read, list functions, ask questions |
| 10 to 20 | Name the things, their data and who does what |
| 20 to 30 | Frame: empty classes, a main program that starts |
| 30 to 65 | Function by function, each one tried at once |
| 65 to 80 | Errors, edges, a few tests |
| 80 to 90 | Clean up, prepare the demonstration |

After 40 minutes, at the latest, something must run. If you notice at minute 60 that not everything fits, drop a whole function and not the quality of each. Say which one you leave out.

### From text to parts

We take this task: "Build a program for parcel lockers. A station has compartments in the sizes S, M and L. A courier puts in a parcel and gets a code for the customer. With the code, the customer opens the compartment and takes out the parcel. A parcel uses the smallest free compartment into which it fits. Parcels that were not collected after three days must be listed for return. In memory, no page."

Mark nouns and verbs. Nouns: station, compartment, size, parcel, code. Verbs: put in, collect, list for return. Then the questions:

- "May a small parcel go into L if S and M are full?" Yes.
- "Where does the time come from?" You suggest passing it as a parameter, because then it can be tested.
- "What happens with a wrong code?" An error with a message.
- "Must several couriers work at once?" No, but you mention it.

### Who knows what?

For each thing, write down what it knows and what it does. A few lines are enough:

```text
Size          S < M < L
Compartment   number, size, parcel or empty
Parcel        id, size
Deposit       parcel, compartment, code, day it was put in
Station       compartments, open deposits by code
              drop(parcel, day) -> code
              collect(code)     -> parcel
              overdue(day)      -> parcels
code maker    gives the next code; can be replaced in tests
```

The rules belong into the station. The input and the output (a menu, a page, prints) stay outside. Then you can test the rules without a keyboard, and a web page could be added later.

### Where will the change come?

Think for a minute about which wish will come after the presentation: another size, another rule for choosing a compartment, another time limit, a price. Prepare the border there, but do not build it. For our program: the time limit as a parameter, and the choice of the compartment in a function of its own. More is not necessary. An interface for each class would only cost time.

### Decide small

Take the simplest storage: dictionaries and lists. Do not write a database access, no login, no colors, unless the task asks for it. If you may choose the language, take the one with which you need the fewest lines.

### For frontend tasks

The same clock applies. First the static page with fixed data, then the behavior, then loading and errors, then the look. Say early where the state lives, and think about empty, loading, error and too much data.

### Exercise

You get the task: "Splitting costs in a flat: add an expense, show who owes how much." You have 60 minutes. Write the list of functions with priorities, and name two questions and one border for later changes.

### Solution

Must: add persons, add an expense with payer and people involved, show the balance of each person. Should: suggest who pays whom. Could: delete an expense, unequal parts. Questions: "Is each expense shared equally?" and "What happens with the cent that is left over, for example 10.00 for three?" A border for changes: a function that divides an amount into parts per person. Today it divides equally, tomorrow by percent, and the rest of the program stays as it is. After 30 minutes, "add an expense and show balances" should run.

### Key points

- Working functions first, structure second, everything else after that.
- Make a list with must, should and could, and have something that runs after 40 minutes at the latest.
- Write for each thing what it knows and what it does, and keep input and output outside of the rules.
- Prepare one border for the most likely change, and build nothing in advance.

### Questions

Question: You have 90 minutes for a machine coding task. How do you use the first 20?
Answer: I list the required functions with priorities, ask about open rules, and write down the things with their data and tasks. I decide where the rules live and how I will show the program. Then I build a frame that starts before I add the first function.

Question: How do you prepare your code for a change that you do not know yet?
Answer: I consider which rule is most likely to change and put it into one function or class with a clear input and output. Everything else stays simple. Building many interfaces in advance costs time and rarely fits the change that actually comes.

Question: It is minute 60 of 90 and you will not finish everything. What do you do?
Answer: I leave out the least important function completely and finish the others properly. I say so in the presentation and describe how I would add it. Half finished code in all places is worth less.

## Machine coding example: a parcel locker
Now we build the program from the last lesson, step by step, as you would in the round. Language: Python, with only the standard library. Try it yourself first, with a clock.

### Step 1: the data

Small things come first, because everything else uses them. An `IntEnum` gives the sizes an order, so `S < M` works.

```python
from dataclasses import dataclass
from enum import IntEnum


class Size(IntEnum):
    S = 1
    M = 2
    L = 3


@dataclass(frozen=True)
class Parcel:
    id: str
    size: Size


@dataclass(frozen=True)
class Compartment:
    number: int
    size: Size


print(Size.S < Size.L, Parcel("P1", Size.M))
```

Output:
```text
True Parcel(id='P1', size=<Size.M: 2>)
```

You say: "The compartment does not know whether it is full. The station knows that through its list of deposits, so the same fact does not stand in two places." It is a decision that you can defend.

### Step 2: put in and collect

Now the core. After this step the program works for the normal case, and that is about minute 40.

```python
@dataclass(frozen=True)
class Deposit:
    parcel: Parcel
    compartment: Compartment
    day: int


class LockerError(Exception):
    """A wish that the station cannot fulfil."""


class Station:
    def __init__(self, compartments, next_code, max_days=3):
        self._free = list(compartments)
        self._next_code = next_code
        self._max_days = max_days
        self._deposits = {}

    def drop(self, parcel, day):
        compartment = self._smallest_fitting(parcel.size)
        code = self._next_code()
        self._free.remove(compartment)
        self._deposits[code] = Deposit(parcel, compartment, day)
        return code
```

`next_code` is a function that the station calls whenever it needs a new code.

### Step 3: errors and the list

These methods complete the class `Station`:

```python
    def collect(self, code):
        deposit = self._deposits.pop(code, None)
        if deposit is None:
            raise LockerError("unknown code")
        self._free.append(deposit.compartment)
        return deposit.parcel

    def overdue(self, today):
        return [
            deposit.parcel.id
            for deposit in self._deposits.values()
            if today - deposit.day > self._max_days
        ]

    def _smallest_fitting(self, size):
        fitting = [c for c in self._free if c.size >= size]
        if not fitting:
            raise LockerError(f"no free compartment for size {size.name}")
        return min(fitting, key=lambda c: (c.size, c.number))
```

### Step 4: the demonstration

A short run shows the rules, also the refusals. `itertools.count` gives numbers in a row, which is handy for a demonstration.

```python
numbers = count(1001)  # from itertools import count
station = Station(
    [Compartment(1, Size.S), Compartment(2, Size.L)],
    next_code=lambda: str(next(numbers)),
)
first = station.drop(Parcel("book", Size.S), day=1)
second = station.drop(Parcel("mug", Size.S), day=4)
print(first, second)
try:
    station.drop(Parcel("lamp", Size.M), day=4)
except LockerError as error:
    print("refused:", error)
print("overdue:", station.overdue(today=5))
print(station.collect(second).id)
print(station.drop(Parcel("lamp", Size.M), day=5))
```

It prints:

```text
1001 1002
refused: no free compartment for size M
overdue: ['book']
mug
1003
```

### What to point out in the talk

- **The order in `drop`.** First find a place, then create a code, then change the state. If no place is free, nothing has changed.
- **The mug lies in L**, because S was full. That is why the lamp is refused until the mug is collected. The program demonstrates this rule.
- **Code maker and day come from outside.** So the output is the same each time and tests need no waiting. In real use, the codes must be random and hard to guess, for example from Python's `secrets` module, and not numbers in a row.
- **`overdue` only reports.** Who takes the parcels out is a rule that nobody has named, so you ask.

### Cost

Finding a compartment walks through all free ones. With 200 compartments that is nothing. For very many, one heap per size would make it faster. Say that, but do not build it.

### The change after the presentation

"Large customers want a longer time limit: ten days instead of three." Your answer: "Then the limit belongs to the deposit and not to the station. `drop` gets an additional parameter with 3 as its default, the deposit stores it, and `overdue` compares with it. Three places, nothing else changes." That you can name the places at once is the proof that the structure is right.

If two couriers used the station at once, both could find the same free compartment. In one process, a lock around `drop` and `collect` solves it. With several servers, the database must make sure that each compartment is assigned only once.

### Exercise

Add `free_places()`. It returns how many compartments of each size are free, also for sizes with zero, as a dictionary such as `{'S': 1, 'M': 0, 'L': 2}`. Write it as a function that gets the free compartments, so that you can test it alone.

### Solution

```python
from enum import IntEnum


class Size(IntEnum):
    S = 1
    M = 2
    L = 3


def free_places(free_sizes):
    result = {size.name: 0 for size in Size}
    for size in free_sizes:
        result[size.name] += 1
    return result


print(free_places([Size.L, Size.S, Size.L]))
print(free_places([]))
```

Output:
```text
{'S': 1, 'M': 0, 'L': 2}
{'S': 0, 'M': 0, 'L': 0}
```

In the station, the method would be `return free_places(c.size for c in self._free)`. Starting with zeros for all sizes prevents a missing key, and if somebody adds a size XL, this function needs no change.

### Key points

- Build in steps that each run: data, normal case, errors and lists, demonstration.
- Check everything first and only then change the state.
- Pass time and codes in from outside, so that the program can be tested.
- Be able to say for a new wish which places would change.
- Name limits such as simultaneous use and guessable codes yourself.

### Questions

Question: Why does the station receive the day and the code maker as parameters instead of asking the clock and a random generator itself?
Answer: So that the rules can be tested with fixed values and without waiting. In real use, the caller passes the current day and a secure random code. It also separates the rules of the station from the outside world.

Question: Why should a method check everything before it changes the state?
Answer: If an error comes after half of the changes, the data contradict each other, for example a removed compartment without a deposit. If all checks come first, a refused wish leaves everything as it was.

Question: In the discussion, the interviewer wants a different time limit for some customers. How do you answer?
Answer: I say which places change: the limit moves into the deposit, `drop` receives it with the old value as default, and `overdue` compares with it. Then I make the change in small steps and run the demonstration again. I also ask who decides which customer gets which limit.

Question: What must change if two couriers use the station at the same moment?
Answer: Finding and occupying a compartment must become one step that cannot be divided, otherwise both get the same one. In one process I use a lock. With several servers, a rule or a locked row in the database has to ensure it.
