---
title: Decisions and trade-offs
level: intermediate
---

## Explain a decision with its trade-off
"Why did you use that?" is the most common technical question about your own work. It is not about the tool. The interviewer wants to see how you choose, because you will choose for them.

A **trade-off** is a choice in which you gain one thing and give up another. Every real decision has one. If you cannot name what you gave up, you have not finished thinking about it.

### Four parts

1. **Need**: what did the solution have to do, and under which limits?
2. **Options**: at least one other way that would really have worked.
3. **Choice**: what you took, and the one or two reasons that decided it.
4. **Price**: what you gave up, and how you lived with it.

**Weak example.** "I used MongoDB because it is modern, fast and scalable."

None of the three words belongs to this project. The next questions, "Fast compared with what?" and "How much data did you have?", end the talk.

**Stronger example to adapt.** "The orders must be right, and an order belongs to a shop, a day and many products. We compared a relational database with a document database. In a document, one order would be easy to read, but the list for the bakery adds up all shops, and that is easy in SQL. So we took a relational one. The price was that each change of the tables needs a planned step, and we did that about once a month."

### Reasons that count

| Reason | When it is good | What is missing if you say only this |
|---|---|---|
| The team knew it | Often the best one | What did you lose with it? |
| It was already in the company | One thing less to look after | Did it fit the task? |
| It is popular | Help and people are easy to find | Why does it fit here? |
| I wanted to learn it | Fine for your own project | Did it cost others anything? |
| It is faster | With a measurement for your case | Did speed matter? |
| A senior decided it | Honest | What do you think about it? |

"I wanted to learn it" is a true reason in most student projects. Say it, and then judge: "I took it to learn it. For this size, a simple file would have been enough."

### Decisions that others made

In most jobs, the large decisions were made before you came. You can still explain them: "It was decided before my time. As far as I know, the reason was that two teams wanted to release without waiting for each other. Today we are one team, and I think that we would not separate it again." Knowing the reason shows interest. Having an own opinion shows judgment. Marking "as far as I know" shows honesty.

### Small decisions are good material

You do not need to have chosen a database. Good decisions are often close to the code: whether an error stops the program or is written to a list, whether you check data at the door or later, if you store a price as a number with decimals or as whole cents, whether you write a function or take a library. Take one that you made yourself.

**Example to adapt.** "When a row in the file was wrong, I could stop or skip it. I skipped it and wrote it to a list, because one wrong row out of 3,000 should not stop the other shops. The price is that somebody must read the list. So the program sends it at seven in the morning to the person who can repair it."

### Prepare your decisions

For each project, write three decisions with the four parts. Then ask for each: which fact would have to be different for me to choose the other option? "With more than a hundred shops at once I would think again" shows that you know why your choice was right for that time. You can also keep such notes at work: a short page with need, options, choice and price at the moment of the decision. Many teams call it a **decision record**. It is the best preparation for later interviews, because it was written when you still knew the reasons.

### Exercise

In your project, users could upload pictures. You saved them as files in a folder on the server and wrote only the path into the database. Explain the decision with four parts. Then name the fact that would change it.

### Solution

"Users upload around ten pictures a day, and we had one server. I could have put the pictures into the database, into a folder, or into a storage service of a cloud provider. I took the folder, because it needs no additional service, and the web server can deliver files quickly. The price is that the backup must include two places, and a picture can remain when its row is deleted. I wrote a small weekly check for that." What would change it: a second server. Then one of them would not have the files of the other, and I would move them to a shared storage service.

### Key points

- Need, options, choice, price. The price is the part that is most often missing.
- "The team knew it" and "I wanted to learn it" are honest reasons, if you also say what you gave up.
- Explain decisions of others with "as far as I know" and add your own opinion.
- For each decision, know the fact that would make you choose differently.

### Questions

Question: Why did you choose this database for your project? What does a strong answer contain?
Answer: The need of the project, at least one real alternative, the reason that decided it, and what I accepted as a disadvantage. It refers to my data and my size. Words such as "modern" or "scalable" without a connection to the project are not enough.

Question: The technology in your project was chosen before you joined. What do you say when you are asked why?
Answer: I say that it was before my time, give the reason as far as I know it, and add what I think about it today with its good and bad sides. I do not present the decision as mine.

Question: What does it mean if someone says that their solution had no disadvantages?
Answer: Usually that they have not looked for them. Every choice costs something, such as speed, simplicity, money or flexibility. In an interview it is a warning sign, and the next question will search for the disadvantage.

Question: Your honest reason for a tool was that you wanted to learn it. Can you say that?
Answer: Yes, for a learning project it is a good reason. I add whether it fitted the task and what I would use in a real project of that size. For work in a team, I would also have to say that learning time was agreed.

## Defend a decision without a fight
After your explanation comes the counterattack: "Why not a queue?" "Would that not be too slow?" "I would have done it differently." This is part of the interview. They want to see what you do in a discussion with a colleague who has another opinion.

### The two bad reactions

- **The wall**: you defend your choice at any price. "No, that would never work."
- **The flag in the wind**: you give in at once. "Oh yes, you are right, a queue would have been better."

Both show the same thing: you are not looking at the argument. The good reaction is to examine the idea aloud.

### Four steps

1. Say the idea in your own words, so that you both mean the same thing.
2. Say what it would improve.
3. Say what it would cost here.
4. Decide, and name what would change the decision.

**Example to adapt.** The question is: "Why did you not use a queue between the page and the bakery list?"

"You mean that each order goes into a list first and is then saved by another program. That would help if many shops save in the same second, or if the database is down for a moment, because the order would wait. For us, it would have been one more program to run and watch, with 20 shops and maybe 200 orders a day. The page can save them directly in a few milliseconds. I would still do it without a queue. With another system that also needs the orders and is sometimes not reachable, I would think again."

It takes about 30 seconds. The candidate could give this answer even if they had never thought of a queue before.

### When you never considered it

Say so: "I did not think about that at the time. Let me think now." Then go through the four steps. Making up a reason afterwards is a mistake, because the next question asks for its details.

### When they are right

Sometimes the interviewer shows you a real error. "What happens if the job crashes after writing the list, but before it marks the day as closed?" You notice: then the list is created twice. Say it and repair it aloud: "Then the list would be written again, and the bakery would bake double. That is a real gap. I would mark the day and store the list in one transaction, so both happen or neither. And printing would have to check whether it has been printed." You lose nothing, because no interviewer expects a perfect system. You win, because they saw how you repair.

### When you are right

It also happens that an objection is based on a misunderstanding. Stay calm and give the missing fact: "I think I left something out. The number cannot change after six o'clock, so an old value in the cache is not a problem here." No triumph. The mistake was in your explanation.

### What is being tested?

Behind most objections stands one of these subjects. If you recognize it, you can answer it directly.

| Question | Subject |
|---|---|
| What if a thousand people do it at once? | Load |
| What if this part stops? | Failure |
| What if it is sent twice? | Repeated requests |
| Who may see this? | Security |
| How do you notice that it is broken? | Monitoring |
| What does it cost each month? | Money |
| How does a new colleague find their way? | Maintenance |

Go through your project with this table and answer each line in two sentences. For small projects, "we did not need that, because..." is a full answer, if the reason is right.

### Tone

Thank them once at most, and then talk about the matter. Avoid "but" at the beginning. "That would remove the delay, and it would need a second system" keeps the talk open. "Yes, but" closes it. Draw if the discussion turns around in circles.

### Exercise

Your project keeps all data in one file on the disk (a small embedded database). The interviewer says: "That is not professional. Why not a real database server?" Write an answer with the four steps.

### Solution

"You mean a separate server program that many clients can use at the same time. That would be better if several servers or many people wrote at once, and it has better tools for users and rights. My program runs on one machine, and one person at a time writes into it. A server would have to be installed, updated and secured by a florist who uses the program. So I would still take the file. As soon as a second shop works with the same data, I would change." The word "professional" is not attacked and not accepted. It is replaced by the question of what fits this case.

### Key points

- Examine an objection aloud: understand, gain, cost here, decide.
- Do not defend at any price, and do not give in at once.
- If you never considered an idea, say so and think now.
- If they find a real error, admit it and repair it aloud.
- Recognize the subject behind the question: load, failure, repetition, security, monitoring, cost, maintenance.

### Questions

Question: "Why did you not use a queue there?" You never thought about it. How do you answer?
Answer: I say openly that I had not considered it, and then think aloud: what a queue would improve, what it would cost and whether it fits the size of the project. I end with a decision. An invented reason would fall apart at the next question.

Question: The interviewer points out a serious error in your design. What is the best reaction?
Answer: I confirm the error by going through the case, say what the effect would be, and propose a repair aloud. I do not play it down. They now see how I would react to a colleague's review.

Question: How do you react when the interviewer suggests something that you believe is wrong for your case?
Answer: I repeat the idea to be sure that I understood it, say what it would improve, and then name the fact in my case that speaks against it. I stay open: with another size or need, I would choose it. That shows judgment without a fight.

## What you would do differently today
"What would you change if you started again?" and "What happens with ten times more users?" sound alike but test two things. The first asks if you can judge your own work. The second asks if you know its limits.

### Looking back

"Nothing" sounds as if you never looked back. "Everything" sounds as if you had decided badly. Pick one or two points and separate two kinds:

- **Right then, different now.** The decision fitted the situation, and the situation changed. "With one customer, a fixed price list was right. With the third one it was not."
- **Wrong already then.** You could have known better. "I should have asked the drivers. They would have told me on the first day that they wear gloves and cannot type."

A strong answer has one of each. Add one thing that you would keep, because a good decision deserves a reason too.

**Weak example.** "I would use microservices and Kubernetes and write it in Go."

It is a shopping list. Nothing connects it with a problem of the project.

**Stronger example to adapt.** "I would keep the simple database, it never caused trouble. I would write tests for the date rules from the beginning. We found four errors there, one after the other, and each time I had believed that it was the last. And I would show it to one shop after two weeks and not after two months, because the first thing they wanted was to copy the order of last week, and we had not thought of that."

### Ten times more

Do not begin to rebuild. Begin with a sentence about where you stand, and then find the first thing that breaks.

1. **What grows?** Users, data, requests at the same moment, or size of each file? They break different things.
2. **What is the first limit, and how do I know?** A query that is already slow, a job that needs 40 of 60 minutes, one server.
3. **What is the smallest change that moves this limit?**
4. **What becomes the next limit?**

**Example to adapt.** "Ten times more shops would be 200. The saving would still work, that is about 2,000 orders in a day. The first thing would be the moment just before six, because half of them save in the last ten minutes. I would first measure how long one save takes under this load. The list at six reads all orders and adds them up. It takes about two seconds today, so perhaps twenty then, and that is still all right. What would break is the support: with 200 shops I cannot call each one that has forgotten its order. So a reminder at half past five would come first, and new hardware much later."

The numbers are small and rough, and are marked as such. The best point is that the first limit is not technical at all. It often is not.

### A quick calculation

You should be able to do such an estimate with a pencil. For example, 2,000 orders a day, and half of them in ten minutes:

```python
orders_per_day = 2000
in_last_minutes = orders_per_day * 0.5
seconds = 10 * 60
print(f"{in_last_minutes / seconds:.1f} orders per second")
```

Output:
```text
1.7 orders per second
```

Less than two saves per second is little for a normal database. Now you know that you do not need a new architecture for this, and you can say why.

### A hundred times and more

If the interviewer goes on, name what changes in kind: "With 2,000 shops in several countries, 'six o'clock' is no longer one moment. Then the closing time belongs to each shop, and one job for all no longer fits." Then say honestly where your experience ends: "I have never run something of that size. I would expect..., and I would test it."

### Exercise

You built a page on which 30 members of a club book the tennis court. The interviewer asks: "What happens with 3,000 members?" Name the first limit, the smallest change, and one thing that would stay as it is.

### Solution

A hundred times more members probably does not mean a hundred times more courts. So the first limit is fairness: many people want the same hour when the booking opens. I would first make sure that two bookings for the same hour are impossible, with a rule in the database, and not only with a check in the page. The smallest change after that would be a limit of open bookings per person. The simple page with one database can stay, because even if all 3,000 look at it in the same ten minutes, that is about five visits per second. If I had data on the real use, I would check that first.

### Key points

- Name one decision that was right then and one that was wrong, and one thing you would keep.
- Connect each change with a problem that really occurred.
- For growth: what grows, what breaks first and how you know, smallest change, next limit.
- Do a small estimate before you propose something new, and mark guesses as guesses.

### Questions

Question: What would you do differently if you started your project again?
Answer: I name one or two changes, each with a problem that we really had, for example tests for the date rules after four errors there. I also say what I would keep and why. I separate decisions that were wrong from those that only no longer fit.

Question: If your project had ten times more users, what would break first?
Answer: I first ask what grows, then look for the tightest place, such as a slow query or a job that nearly fills its time. I say whether I measured it or am guessing, and I name the smallest change that helps. I do not rebuild everything.

Question: Why is "I would use microservices next time" a weak answer?
Answer: It names a technology without a problem it would solve in this project. The interviewer will ask what was wrong with the present form. Unless I can point to a real difficulty, such as teams waiting for each other, the simpler form was probably right.
