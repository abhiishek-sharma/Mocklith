---
title: Interview preparation
level: advanced
---

## Prepare your projects in one week
You know your projects, and still you will be surprised by how much you have forgotten. This plan needs about an hour a day. At the end you have one sheet for each project, and you have said everything aloud at least twice.

### Day 1: choose

Write down all projects of the last three years. Choose three: a main one, a different one, and one that did not go well. Check the main one with the table from the lesson on one-minute overviews: own decisions, close to the job, explainable, something difficult, not too old.

### Day 2: read again

Open the code, the tickets that you may still see, the report, your notes. Look for the things that you no longer know: what is the main table called, how many users were there, what did that strange function do? Write down numbers together with their source.

### Day 3: write the sheet

```text
PROJECT      bread orders for a bakery chain
Line         shops order their bread for tomorrow
Overview     (five sentences)
Parts        tablet page, server, database, list job, bakery
Thread       one order: 40 rolls, saved, changed, on the list at 18:00
My part      server, list job. Page: colleague
Decisions    1. relational database / documents / price: planned changes
             2. never delete, new row / overwrite / price: more rows
             3. change until 18:00 / corrections by phone
Worst error  two people, one form: 2nd overwrote the 1st, 3 evenings
Numbers      20 shops, about 200 orders a day (from the database)
Today        tests for dates first, show it to a shop after 2 weeks
Growth       the last ten minutes before 18:00, reminders
Gaps         how the tablet page stores data without a network
3 worst Qs   (write them here)
```

### Day 4: go down with "why"

For each decision and each part, ask five times "why?" or "what happens if?". Stop where you no longer know. Look up what belongs to your part. Go through the stations from the lessons about follow-up chains and write two sentences for each.

### Day 5: say it

Say the line, the overview and the tour for the main project aloud, with a clock. Draw it from memory. Record yourself and listen for four things: does it start with a person and a problem, is "I" clear, are there words that outsiders do not know, does it stop?

### Day 6: be asked

Ask a friend to put questions to you for 30 minutes. They do not need to know the field. Give them this list:

- What exactly did you do?
- Why like that and not differently?
- What was the hardest part?
- How do you know that it worked?
- What went wrong?
- What would you do differently?
- What happens if ten times more people use it?
- Explain it to me as if I had no idea.

Alone, draw the questions from a pile of cards and answer at once.

### Day 7: connect with the job

Read the job text. For each of the main tasks, note a place in your projects that comes close. Change your introduction accordingly. Compare the resume with your sheets: do the numbers and dates agree? Then stop.

### If you have only one evening

Main project only: sheet, overview aloud three times, drawing once, the three worst questions. Then read your resume line by line and ask for each word: could I explain it?

### After each interview

Write down which questions about your projects came up and where you hesitated. Add it to the sheet. After three interviews, you know most of the questions, because interviewers follow the same stations.

> Keep such a sheet for your present work from now on, one page for each larger task, with nothing confidential in it. Ten minutes a month save you a week later.

### Exercise

Write the three worst questions for a project of your own. If you have none at hand, take the bakery project from the sheet above.

### Solution

For the bakery project: "Orders were wrong for three evenings and nobody noticed. Why was there no check?" "Why did you build this yourselves instead of buying a ready program?" "What happens if the server is down at six o'clock?" Good worst questions aim at a real weakness: missing control, the existence of the whole project, and the single point on which all depends. For each one, prepare two honest sentences, for example: "There was no check. Since then the bakery gets the total next to the total of last week, and a large difference is marked."

### Key points

- Choose three projects, read them again, and write one sheet for each.
- Go down with "why" and "what if" to your edge, and close the gaps in your own part.
- Say it aloud, draw from memory, and let somebody ask.
- With only one evening: one project, the overview aloud, one drawing, the three worst questions and the resume line by line.

### Questions

Question: How do you prepare for detailed questions about a project from two years ago?
Answer: I read the code or my notes again and write a sheet with parts, decisions, worst error, numbers and gaps. Then I explain it aloud and let someone ask questions. In the interview I say openly if I no longer remember a detail.

Question: Which numbers about your project should you know?
Answer: Users, amount of data, requests or orders per day, team size and duration, and for each claimed improvement the value before and after. For each number I know the source. Rough values are fine if I call them rough.

Question: Why is it useful to prepare a project that did not go well?
Answer: The question about failures comes nearly always, and without preparation people take a weak or harmful example. I choose one with a clear cause, my own part and a lasting change. It also gives me a second topic if the first project is used up.

## Tricky questions about your work
Some questions are uncomfortable because the honest answer seems to be bad for you. In most cases it is not, if you say it calmly and add what belongs to it. The answers here are examples of form. Your facts must take their place.

### "Why are there no tests?"

**Weak example.** "There was no time."

**Example to adapt.** "I tested it by hand and wrote no automatic tests. It was my first project of that size, and I did not know how much they would save me. When I changed the date rules, I broke something twice. In my next project I began with tests for exactly such rules. If I went on with this one, I would start with the booking function."

### "Is this your own code?"

**Example to adapt.** "The structure comes from a tutorial, and the login from the framework. The rules for the bookings and the tests are mine. I used a tool that proposes code for some of the page, and I have gone through that with care, because in one place it had forgotten the empty list. Shall I show you the booking rules?" State the sources, state your part, and offer the proof. If the work was to be done without such tools, you must not have used them, and there is nothing to explain.

### "That already exists. Why did you build it?"

"I wanted to understand how it works" is a full answer for a learning project. For work, name the reason: price, data that may not leave the house, a missing function. If you did not look for existing solutions, say so: "Today I would first spend half a day looking."

### "How many lines or hours was that?"

Do not try to impress. "About 2,000 lines, over three months, on weekends." If it was longer than you would like, add why: "I started again once, because I had put everything into one file."

### "Your colleague told us that he did it"

It happens when several people from one team apply. Stay with the facts: "He designed the tables. I wrote the import and the tests. We did the search together, in pairs." If you have always spoken like this, the question cannot harm you.

### "Can you show us code from your work?"

"No, that belongs to my employer. I can draw the idea, or show you my own project that solves a similar problem." It is the right answer, and some ask it for exactly this reason.

### "Tell me something about X" and X is on your resume

You read about it two years ago. "I put it there too early. I did one course and nothing after that, so I know the idea but not the practice. I will take it out." Then take it out. An honest correction costs you one point, bluffing costs the whole interview.

### "What was your contribution? It sounds like the others did everything"

Do not become louder. Name one thing with details: "The import. 3,000 rows a night, from eleven shops, each with its own mistakes. That was only me for four months." A specific detail is stronger than an assurance.

### "Why did you use such an old technology?"

"It was there, and it has been running for eight years. The team knows it, and the errors are known. A change would have to bring us something that we need. I know its limits: it is getting difficult to find people for it." Someone who treats old systems with respect and with open eyes is worth a lot.

### "How would you rate your project?"

Choose measures: "For its purpose, good, the shops use it each day. For its inside, average. The date rules are clean, the import is not."

### Silence

Sometimes the interviewer says nothing after your answer. Do not fill the silence with weaker sentences. Wait two seconds, and then ask: "Would you like more detail on that?"

### Exercise

The interviewer says: "You worked on this for a year, and it has 60 users. That is not much." Write an answer that is neither offended nor apologetic.

### Solution

"It is a tool for the 60 people in our warehouse, and all of them use it on every shift. More users are not possible there. The difficulty was not the number: it has to work with gloves, without a network, and an error stops a truck. I have no experience with many users at once, and that is one reason why your job interests me." It puts the number into relation, moves the attention to what was hard, admits the real gap, and connects it to the job.

### Key points

- Uncomfortable questions want a calm fact, the reason, and what you would do or did afterwards.
- Name sources of code yourself, together with your own part.
- Never show an employer's code, and never bluff about a word on your resume.
- Specific details are stronger than assurances, and silence does not need to be filled.

### Questions

Question: Why does your project have no tests?
Answer: I give the true reason, for example that I tested by hand and did not yet know the value of tests, and what it cost me. Then I say where I would begin, usually with the rules that change often or cause the most harm. "No time" alone sounds as if I would do it again.

Question: You are asked about a technology on your resume that you hardly know. What do you do?
Answer: I say at once at which level I really know it, for example one course and no practice. I explain the basic idea if I can. Afterwards I correct the resume. Bluffing would be discovered with the next question and harm everything else.

Question: Someone says that your project already exists as a finished product. How do you react?
Answer: I agree if that is so and give my reason for building it, such as learning, cost, or a missing function. If I had not looked at the time, I admit it and say that I would do so first today. Then I name what I learned by building it.

Question: An interviewer asks you to send code from your present employer. What is your answer?
Answer: I decline politely, because the code belongs to my employer. I offer a drawing of the idea, a description in general terms, or code from my own project. A serious company expects this answer, since I would protect its code in the same way.

## Two complete project talks with comments
Here are two talks from beginning to end, one with a graduate, one with an experienced developer. They are invented. Read them aloud, then put your own project in their place. Copying their words would not help you, because the next question goes to details that only you know.

### Talk 1: a graduate

**Interviewer:** Pick one project and tell me about it.

**Aylin:** "In our dormitory there are six washing machines for 180 people, and you go down with your laundry and all are full. I built a small device that notices if a machine is running, and a page that shows it. I did all of it alone, over about four months. It has been running for two machines since April, and I look at it myself each time before I go down."

*Comment:* Problem first, own part clear, small honest size. Three hooks: device, page, only two machines.

**Interviewer:** How does the device know that it is running?

**Aylin:** "It measures the shaking. A small sensor sticks to the side. If it shakes for more than a minute, the machine is running. If it is quiet for five minutes, it is finished."

**Interviewer:** Why five minutes?

**Aylin:** "Because between washing and spinning, the machine stands still, at most three and a half minutes in our case. I recorded ten washes and looked at the pauses. At first I had one minute, and the page said 'free' in the middle of the wash."

*Comment:* A number with a reason and a source. The first wrong value makes it believable.

**Interviewer:** What if the device loses the network?

**Aylin:** "Then the page shows the last state, and that was wrong for a whole weekend. Now each message has a time, and if the last one is older than ten minutes, the page shows a gray 'unknown'. I would rather say nothing than something wrong."

*Comment:* Failure, effect, repair, and a principle that she can apply anywhere.

**Interviewer:** Could you do this for a thousand machines?

**Aylin:** "The server would be no problem, I think. One message a minute from each is about 17 in a second. The difficulty would be to change a thousand batteries and to update the devices. Mine I update by going down with a cable. I have no idea yet how one does that from a distance, that would be the first thing to learn."

*Comment:* A quick calculation (1,000 divided by 60), the real limit found, and a clear border.

### Talk 2: an experienced developer

**Interviewer:** What are you working on at the moment?

**Tomas:** "I am responsible for the part of a shop system that sends invoices. We are four people, and around 40 shops use it. In the last half year I have mainly worked on one thing: no invoice may be sent twice."

**Interviewer:** That sounds simple.

**Tomas:** "That is what I thought. An invoice is created and then handed to a mail service. If the service does not answer, we do not know if it was sent. Sending again can mean twice, and not sending again can mean never. We had both."

**Interviewer:** How did you solve it?

**Tomas:** "Each invoice gets a number for its sending, and we save it before we send. The mail service accepts such a number and ignores a second message with the same one. After an error we may therefore simply send again."

**Interviewer:** And if the service did not support that?

**Tomas:** "Then I could not exclude it completely. I would save 'started' before and 'finished' after, and for everything that stays at 'started', ask the service or let a person decide. For invoices, I would rather have somebody look at three cases a week than annoy customers with two demands."

*Comment:* He knows what depends on the outside and gives an honest second-best way, chosen from the effect on people.

**Interviewer:** Was everyone in agreement?

**Tomas:** "No. A colleague wanted a message broker (a program that passes messages on) for everything. He was right that we have the same problem in three other places. I wanted to solve the invoices first, because customers complained about them. We wrote both down with effort and effect, and our lead decided for the small way. Two of the other places we have since changed in the same manner, and the broker is still being discussed."

**Interviewer:** How do you know that it works?

**Tomas:** "A query counts invoices with more than one confirmation each night. Before, there were a few every week. Since the change in May, there was one, and that was a person who had clicked by hand."

**Interviewer:** What do you not like about your solution?

**Tomas:** "It depends on one property of the mail service. If we change it, somebody has to remember. I have written a test that fails if the second message is accepted, but I would like to have it in a place where one cannot overlook it."

*Comment:* A tension in a simple-looking problem, a fair disagreement, a measured effect with an exception, and an open weakness. Nothing is made larger than it is.

### What both have in common

Short answers. Problem before technology. At least one own error. Numbers with a source. A clear border. And no sentence that could not be asked about.

### Exercise

Take the question "That sounds simple." and answer it for your own project or for Aylin's. The answer must show the hidden difficulty in three sentences or fewer, without sounding offended.

### Solution

For Aylin: "The idea is simple, yes. The difficult part was that a washing machine stands still in the middle of a wash, so 'quiet' and 'finished' are not the same. It took ten recorded washes until I knew how long I have to wait." She agrees with the harmless part, names the one point where it becomes difficult, and gives evidence that she worked it out. If you cannot find such a point in your project, look for the moment that cost you the most time. It is there.

### Key points

- Let the interviewer lead, and give two to five sentences per answer.
- Show at least one number with its source, one own error and one border of your knowledge.
- For "that sounds simple", agree and name the one point where it becomes hard.
- Read both talks as patterns for the form only. The content must be your own work.

### Questions

Question: An interviewer comments "That sounds simple" about your project. What do you answer?
Answer: I agree with what is simple and name the one point at which it became difficult, with a short example. For instance, that a program cannot know if a message arrived when no answer comes. I do not become defensive and do not list more functions.

Question: How do you make sure that a message is not sent twice when you do not know whether the first try arrived?
Answer: I give each message its own number, save it before sending, and use a service that ignores a repeated number, so that trying again is safe. If the service does not support that, I mark started and finished sending and clarify the open cases separately. Without help from the receiver it cannot be excluded completely.

Question: How can you show that a change worked, without claiming too much?
Answer: I name what was counted before and after, over which period, and by whom or what. I also mention exceptions and other causes that could have had an influence. One honest exception makes the rest more believable.

Question: What do strong project talks have in common, independent of experience?
Answer: The problem comes before the technology, the own part is clear, answers are short, and numbers have a source. They contain a real error with its lesson and a clear statement of what the person does not know. And each sentence can stand a follow-up question.
