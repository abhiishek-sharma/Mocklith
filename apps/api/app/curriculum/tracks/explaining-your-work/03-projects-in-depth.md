---
title: Projects at every depth
level: intermediate
---

## The same project at four depths
A manager asks about your project in the lift. An interviewer asks for five minutes. A senior engineer wants to talk about it for forty. The project is the same, but you need four versions of it. Prepare them as layers, so that each one contains the one before.

### The four layers

| Depth | Time | Content |
|---|---|---|
| 1. Line | 10 seconds | For whom, what |
| 2. Overview | 1 minute | Problem, solution, own part, outcome |
| 3. Tour | 5 minutes | Parts, how one request passes through, two decisions |
| 4. Depth | 15 to 40 minutes | Any part, with alternatives, errors and numbers |

You always start above the depth that is wanted and go down. If somebody wants depth 4 at once, still give the line and three sentences of overview, so that you both speak about the same thing.

### An example in layers

The project: a program with which a chain of bakeries orders its bread for the next day.

**Line, to adapt.** "Bakery shops use it to order their bread for tomorrow."

**Overview, to adapt.** "A chain with 20 shops sent its orders by phone until six in the evening, and each evening some were wrong. We built a page on which each shop enters its order, and the bakery gets one list. We were two developers. I built the server and the list for the bakery. After two months all shops used it. Hard was the moment at six o'clock when the list closes."

**Tour, to adapt.** "There are three parts. The page in the shop, the server with a database, and a job that writes the list at six. Let me follow one order. A shop enters 40 rolls. The server checks whether the shop is open tomorrow and if the number is unusual, for example ten times the normal one. Then it asks back. It saves the order with the time. At six the job closes the day, adds everything up and creates the list. Two decisions were important. We let shops change their order until six instead of sending corrections, because corrections had been the biggest source of errors. And we do not delete anything: each change is a new row, so that we can see who changed what."

**Depth.** Now the questions come. What happens if someone saves at six o'clock and one second? What if the job crashes halfway? How do you know that a number is unusual? Why a relational database? You need short answers to these, which you do not tell by yourself.

### One request as a thread

In the tour, the best thread is one real thing that passes through the system: an order, a photo, a payment, a row of data. The listener can follow it, and each part appears at the moment when it is needed. If you list the parts one by one instead, the listener must connect them alone.

For work without a request, choose another thread. For a data project, follow one record from the source to the chart. For a migration, follow one customer from the old system to the new one. For a model, follow one example from raw data to prediction.

### Go up again

After a detail, return to the level above: "...and that is why the list never contains half an order. That was one of the two hard moments, the other was the change at six." Without this sentence, a talk sinks into details, and the listener no longer knows why they matter.

### How to prepare

Take one sheet for each project and write:

- The line and the overview, in full.
- The parts as a drawing with at most seven boxes.
- The thread, step by step.
- Two or three decisions with the alternative.
- The worst error and its cause.
- Numbers: users, rows, requests, team size, time. With a source.
- What you do not know about it.

Read the code or your notes again before you write. After a year, you will be surprised at how much you remember wrongly.

### Usual mistakes

- Starting at depth 4, because it is the most interesting part for you.
- Staying at depth 2 when somebody wants more: "We used caching, it was fast."
- Explaining all parts with equal weight. Your own part deserves most of the time.
- No drawing. From the tour on, a drawing helps almost everyone.

### Exercise

You built a program that reads invoices as PDF files, takes out the amount and the date, and writes them into a table for the accountant. Write the line, and then the thread for the tour in five steps.

### Solution

Line: "It reads invoices and gives the accountant a table with date and amount." Thread: 1. A supplier's mail arrives, and the PDF is saved in a folder. 2. The program turns the PDF into text. 3. It looks for the date and the amount with rules for each supplier. 4. It checks: is the date in the last year, is the amount below a limit? If not, the invoice goes on a list for a person. 5. The accountant sees the table with a link to each original and confirms it. Step 4 shows judgment, so the first question will probably be there. Prepare it.

### Key points

- Prepare a line, an overview, a tour and the depth, each as an extension of the one before.
- Follow one real thing through the system instead of listing parts.
- Return to the level above after each detail and say why it mattered.
- Write one sheet per project with drawing, decisions, worst error, numbers and gaps.

### Questions

Question: How would you explain your project in five minutes to a developer who does not know it?
Answer: I start with one sentence and a short overview, then draw the few main parts and follow one real request through them. On the way I explain two decisions and their alternatives. I spend most of the time on the part I built and end with the outcome and an offer to go deeper.

Question: Why is it better to follow one request than to list the components?
Answer: The listener sees each part when it is needed and understands why it exists. A list of components has no order and leaves the connections to the listener. The thread also shows naturally where errors can happen.

Question: An interviewer immediately asks a detailed question about your database schema. Do you still give an overview?
Answer: Yes, but only two or three sentences, so that the tables make sense to them. Then I answer the question directly. Without the overview, I would have to explain the terms in the middle of the answer.

## Walk through your resume
"Walk me through your resume" sounds like "Tell me about yourself", but it wants something else: the way, with the reasons. The interviewer looks at the page while you speak, and marks where they want to ask.

### A thread, not a list

Take two or three minutes. For each station, give three things: why you went there, one thing you did or learned that matters today, and why you went on. Old stations get one sentence, the newest gets half of the time.

**Weak example.** "From 2019 to 2021 I was at company A, where I did testing, then from 2021 to 2023 I was at company B, where I did Java, and since 2023 I am at company C, also Java."

**Stronger example to adapt.** "I studied physics and wrote programs for my experiments, and in the end I liked the programs more. So I started as a tester at a company that makes measuring devices. There I learned to ask what can go wrong, and I began to repair small things myself. After two years I wanted to build and not only test, and I went to a small web agency. Many projects, short deadlines, and I learned Java there in real work. What I missed was staying with one thing. That is why I am now in a team that has had the same billing program for eight years. I look after the interface to the banks. Now I would like more responsibility for the design of a system, and that is the reason why I am here."

You can hear why each step follows from the one before. The same person could also be read as "changed jobs often".

### Find your thread

Look at your stations and ask what repeats. Closer to the user each time? From repair to design? Always where data was untidy? You do not have to have planned it. Looking back is allowed: "I did not plan it, but each time I went closer to the place where decisions are made." Do not invent a plan that did not exist.

### Know each line

Everything on the page can be asked, also the old summer job and the language in the last line. Go through your resume and answer for each line:

- What was the problem, in one sentence?
- What did I decide?
- What was hard?
- What would I do differently?
- What does this word mean? Every tool, every abbreviation.

If you cannot answer the first and the last question, remove the line or learn it again before the interview.

Interviewers like to pick something from the middle of the page, exactly because you have not prepared it. "You write that you introduced code reviews. How did you do that?" A good answer has the same form as every short project overview.

### Difficult places

Say them yourself, briefly, when you come to them. "After that I was not working for half a year, because I looked after my father. Then I started at..." If you jump over a gap, the interviewer will ask, and now it sounds as if you had hidden it. The same goes for a job that lasted three months: one sentence, no complaint.

### Older and longer careers

With fifteen years of work, do not begin at the beginning: "I will take the last three stations, the first years were in support and are not so important here. Ask me if you want to hear about them." Then go from old to new, or start with the present if it is by far the most relevant.

### Freshers

You have few stations, so talk about choices: why this subject, which course changed your direction, why this internship, why this project. "I took databases because I had to, and it became the subject for which I stayed late."

### Hand over at the end

End with the present and your wish, then offer: "Where would you like to go deeper?" Often the interviewer has already underlined something.

### Exercise

Take these stations: two years as a waiter during your studies, a degree in business, one year in the customer service of a phone company, a course in data analysis, and six months as a junior analyst. Find the thread and write three sentences.

### Solution

"In customer service I saw each day which problems came back, and nobody counted them, so I started a list. That list was the reason why I learned data analysis, and today, as a junior analyst, I do the same with better tools: I find out what customers complain about and how often. The years as a waiter are why I am not afraid to ask the people behind the numbers." The thread is "from the complaint to the number". The degree can be mentioned in half a sentence. It is on the page anyway. Only use such a thread if it is true.

### Key points

- Tell a way with reasons: why you went, what matters today, why you went on.
- Half of the time belongs to the newest station.
- Every line and every word on the page must survive a question.
- Mention gaps and short jobs yourself, in one calm sentence.

### Questions

Question: What is the difference between "Tell me about yourself" and "Walk me through your resume"?
Answer: The first wants a short picture that begins with today. The second wants the way in order, with the reasons for each change. In both I choose what matters for this job, but in the walk-through I also mention gaps and changes myself.

Question: The interviewer picks an old, unimportant line of your resume. How do you handle it?
Answer: I give a short overview as for any project: the problem, my part, what was hard. I have checked each line before the interview, so I can. If I have forgotten a detail after years, I say so.

Question: Your career has several changes of direction. How do you present them?
Answer: I look for what truly connects them, such as coming closer to users, and I give the reason for each step. I say honestly if I found the thread only later. I do not apologize for the changes, and I do not invent a plan.

## Explain technical work to anyone
You will often speak to people who do not share your knowledge: HR, a manager from sales, a customer, a judge at a fair, a new colleague. Many companies test this directly: "Explain your project to me as if I had no idea of computers." It is not a childish question. In your daily work, decisions about your time and money are often made by such people.

### Start from what they know

A good explanation links the new to something familiar. Find out what the person knows. If you cannot ask, choose something from daily life: a kitchen, a post office, a library, a queue at a counter.

**Example to adapt, a cache.** "Imagine a cook who runs to the cellar for each onion. After the third time he puts some onions next to the stove. That is a cache: things that are often needed lie close by. The price is that an onion near the stove can be old. So we had to decide when to throw them away."

The comparison explains the use and also the cost. A comparison that shows only the use is advertising.

### Three rules for comparisons

1. Use one, and stay with it. A cook who is suddenly a librarian confuses people.
2. Say where it ends: "With real data it is different in one point: we can check in a moment if it is still fresh."
3. Then return to the real thing: "In our case, the onions are prices."

### Effects, not mechanisms

People outside the field want to know: what does it do, for whom, what does it cost, what can go wrong? They rarely want to know how.

**Weak example.** "We migrated from a monolith to an event-driven architecture to decouple the services."

**Stronger example to adapt.** "Before, a mistake in the newsletter could stop the shop. We separated the parts. If the newsletter breaks today, people can still buy. The price is that we now have to look after several small programs instead of one."

### Words

Take each technical word out, or explain it when it first appears. Abbreviations are worst, because they sound as if everybody should know them. Look out for ordinary words with a special meaning, such as "memory", "client", "model", "deploy" and "library". Say "bring the new version to the users" instead of "deploy".

Use small, round numbers with a comparison: "about as many photos as you would take in ten years" is easier than "40 gigabytes".

### Check without testing people

"Do you understand?" gets a polite yes. Better: "Was that the part you wanted to know, or shall I start elsewhere?" or "What would this mean for your team?" The answer shows what has arrived. If it is wrong, it was your explanation, so try a different way instead of repeating the same words more slowly.

### Do not talk down

The person in front of you is an expert too, in another field. Do not say "it is very simple", because if they do not understand it, you have told them that they are slow. Do not leave out bad news because it is "too technical". Say it in plain words: "If we do not repair this now, there is a real chance that one weekend nobody can order."

### Translate a risk into a decision

Your listener often has to decide something. Give them the choice, the effect of each option and your advice: "We can release on Friday without the export, or in two weeks with it. On Friday, five customers get it who are waiting. Without the export, they have to type numbers for two weeks. I would release on Friday." Such a sentence is worth more than ten minutes of technology.

### Exercise

Explain to a florist what a backup is, why you test it, and why it costs money. Use one comparison and at most five sentences.

### Solution

"A backup is a second set of your books, kept in another house. If your shop burns down, you still know who ordered what. But a second set helps only if somebody has written into it every day, and if you can read it, so once a month we open it and check three orders. That needs a place and an hour of work, and that is what you pay for. If you do without it, you save this money until the day on which you need it." One picture is used to the end. It explains the use, the test and the price, and the decision stays with the florist.

### Key points

- Link the new thing to something the person knows, and use one comparison to the end.
- A good comparison shows the cost as well as the use, and you say where it ends.
- Speak about effects, costs and risks, and explain or avoid each term.
- Ask what it would mean for them, and present decisions as options with your advice.

### Questions

Question: Explain what an API is to a person without technical knowledge.
Answer: It is like the counter of a workshop: you say what you need in a fixed form, and you get the result without walking into the hall. Programs use such a counter to ask other programs for something, for example the weather. The fixed form matters, because both sides can change their own rooms as long as the counter stays the same.

Question: How do you find out whether a person without technical knowledge has understood you?
Answer: I ask what it means for their work or which part they need more of, not whether they understood. Their answer shows what arrived. If something is wrong, I look for another way of saying it.

Question: A manager asks why a small change takes two weeks. How do you answer?
Answer: I name the effect behind the change in plain words, for example that three other programs read this number and must be checked too. Then I offer options: a smaller version in three days with a known limit, or the full one in two weeks. I say which I recommend and why.

## Failures, unfinished and old projects
Not all projects have a good end. Many are cancelled, some never worked, and most student projects stop on the day of the grade. You can talk about all of them well. Interviewers often learn more from them than from successes.

### "What went wrong?"

This question comes in nearly every deep talk about a project. The answer has five parts: what happened, what the effect was, what you missed, what you did first, and what is different now. Keep most of the time for the last two.

**Weak example.** "Actually, everything went well. Maybe the time was a bit short."

It says that you did not look closely, or that you are hiding something.

**Stronger example to adapt.** "The first version of the bakery program lost orders. It was three evenings before we noticed, because nobody misses an order until the bread is not there. The cause was my code: if two people of one shop saved at the same time, the second one won. We called the shops each evening for a week and compared by phone. Then I changed it so that the second person sees that something has changed. What I took from it: I now ask about each form what happens when two people use it at once."

This is a technical failure with a technical lesson. The behavioral side, how you told people and how you felt, is another question. Here the interviewer wants cause and repair.

### Projects that were stopped

Say when and why, and what remained: "After four months the company decided to buy a product. It was the right decision, because we would have needed another year. My part had been the import, and it was used to move the data into the new product." If you do not know why it was stopped, say that. Do not present it as if it were in use.

### Projects without users

For learning projects, one sentence is enough: "It is a learning project, and nobody uses it except me." After that, talk about what you wanted to learn and what surprised you. Technical depth can be large in a project without users. What does not work is to give it users that never existed.

If you have time before the interviews, get some. Ask three people to use it while you watch, and do not help them. After an hour you will have a true story about real use.

### Old projects

After three years nobody knows each detail. Read what you still have, and be open in the talk: "It was three years ago. I remember the idea and the big decisions, but not the name of each setting." Then add what you would do today. That shows how you have grown: "At that time I put everything into one file. Today I would first separate reading from calculating, because the reading changed all the time."

### Projects that others finished

"I built the first version and then left. I heard that they have changed the storage since then." Say what you know first hand, and what you only heard.

### Code you are ashamed of

If an interviewer opens your repository and finds something ugly, do not defend it. "Yes, this function does four things. I wrote it in the last night. I would separate the reading from the checking, and I would start with a test for it, because I do not remember all cases." You have now shown more skill than a clean function would have shown.

### Do not turn it into an attack

Failures often have many causes, and some of them have names. Speak about conditions: "The requirements came late, and I did not ask early enough" is fair. "The manager was incompetent" is about you as much as about the manager. One rule helps: for each cause outside of your control, name one inside.

### A failure as a result

In research and data work, "it does not work" can be a full result. "We wanted to predict which customers leave. After six weeks we were hardly better than a simple rule, somebody who has not bought for three months. So we recommended the rule." It saved the company a complicated system. Say it with confidence.

### Exercise

Your final project was a program that should recognize street signs. In the end it recognized them well in your test photos, but almost never on a real walk with a phone. Write an answer to "Was the project successful?" in four or five sentences.

### Solution

"Not for its purpose. On our test photos it was right most of the time, but when we walked through the city, it recognized almost nothing. The reason was our data: all photos were taken in daylight, from the front, in high quality. We noticed it two weeks before the end, which was too late to collect new ones, so we described it openly in the report. Today I would take twenty photos with the phone on the first day and test with these from the start." The first two words are an honest answer. After that come cause, reaction and a specific lesson that applies to every project with data.

### Key points

- For "what went wrong", give the event, effect, cause, repair and the lasting change.
- Say openly when a project was stopped, never had users, or is known to you only from hearsay.
- For old or ugly code, say what you would do today instead of defending it.
- For each outside cause, name one of your own, and treat a clear "it does not work" as a real result.

### Questions

Question: Your project was cancelled before release. Is it still worth talking about?
Answer: Yes. I say when and why it was stopped, what was working by then, and what remained of it. The decisions and difficulties are the same as in a finished project. I do not suggest that it was in use.

Question: The interviewer finds a very long, confusing function in your public code. What do you say?
Answer: I agree that it is hard to read, explain briefly how it came about, and say how I would change it, step by step and with a test first. I do not blame the time alone. Seeing the problem clearly is what they want to find out.

Question: "What went wrong in this project?" Why is "nothing" a poor answer?
Answer: Every real project has problems, so it sounds as if I did not notice them or do not want to say. A specific problem with cause, repair and lesson shows understanding. It can even be the strongest part of the talk.

Question: How do you talk about a project in which the main cause of failure was another person?
Answer: I describe the conditions and not the person, for example that decisions came late. I add what I could have done, such as asking earlier or writing down the open points. A story in which I had no part in anything gives the interviewer nothing to learn about me.
