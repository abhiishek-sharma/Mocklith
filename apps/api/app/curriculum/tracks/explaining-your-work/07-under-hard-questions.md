---
title: Under hard questions
level: advanced
---

## The edge of what you know
An experienced interviewer asks deeper and deeper until you no longer know the answer. That is the method. The edge comes for everyone, so reaching it is not a failure. What counts is what you do there.

### Three levels of knowing

Tell the interviewer which one you are on:

1. **I know it**: I did it, measured it or read the code. Say it plainly.
2. **I think so**: a conclusion from things that I know. "I would expect that..."
3. **I do not know**: say it, and say how you would find out.

The worst is level 3 in the voice of level 1. The interviewer often knows the answer, and if not, they look it up afterwards.

### The form of a good "I do not know"

What I know, where it ends, what I suspect, how I would check it.

**Weak example.** "The cache removes the old entries, I am sure, yes, after some time, that is standard."

**Stronger example to adapt.** "I set up the cache, but I did not choose the rule by which it removes entries. That was the default. I think it throws out those that have not been used for the longest time. I would look at the setting, and at how often we find something in the cache, because that tells us if it matters at all."

It takes 15 seconds, contains a real answer, and shows how this person would work on a problem in the team.

If you know nothing about a subject, one sentence is enough: "I have never worked with that. What I know is that it is about messages between programs. Could you give me one sentence about it? Then I will try to think along." Many interviewers do, and then a good talk begins.

### Find your edge before they do

Take each project and go through it with "why?" and "how does that work?":

- I used a library for login. What does it store in the browser?
- The database has an index. Why does it make the search faster?
- The page loads faster since the change. What exactly was slow before?
- We deploy with one command. What happens in these three minutes?

At some point you do not know the answer. Write it down, and look up the ones that belong to your own part. You do not have to know how a processor works to talk about your bakery page. But you should know one level below each thing that you use every day.

### Parts by other people

You should know three things about the parts of your colleagues: what it does, how your part talks to it, and what happens if it fails. "How it calculates the route inside, I cannot say. I send it two addresses, and I get back minutes, or an error, and then I show the last known time."

### Do not hide the gap in other words

Typical signs of a hidden gap are words that got bigger ("it is a highly optimized process"), a change of subject, or an answer to another question. If the interviewer asks a second time, this is your chance: "You are right, I did not answer that. I do not know it."

### Terms that you mix up

If you notice that you used a word wrongly, correct it. "I said encryption, and I meant a hash. It cannot be turned back." Nobody is surprised by a slip. An uncorrected one stays in the notes.

### Afterwards

Look up what you did not know on the same evening. If you are invited for a second round, you can say in one sentence: "You asked me about the rule of the cache. I looked it up, it is as I thought, but the default has no limit, and that surprised me." Few candidates do this.

### Exercise

You used a "message broker" in a team project (a program that takes messages and hands them on), but a colleague set it up. The interviewer asks: "What happens to messages if the broker restarts?" You do not know. Write an answer with the four parts.

### Solution

"My colleague set the broker up. I wrote the program that sends the messages. I know that my program waits for a confirmation from the broker, and that it sends again if none comes. What happens inside with messages that are already confirmed but not yet delivered, I do not know. I suspect that there is a setting that writes them to disk. I would look for it in the configuration and then try it: send ten messages, restart, count." It names the exact border, contains a real fact from your part, marks the suspicion and proposes an experiment that takes ten minutes.

### Key points

- Say on which level you are: I know, I think, I do not know.
- A good "I do not know" has what you know, the border, a suspicion and a way to check.
- Know one level below everything you use daily, and for other people's parts the purpose, the connection and the failure.
- Correct slips at once, and look up gaps the same evening.

### Questions

Question: You are asked something about your project that you do not know. What is a good answer?
Answer: I say what I do know about it, where my knowledge ends and what I suspect, marked as a suspicion. Then I name the quickest way to find out, such as a setting, a log or a small test. That is honest and shows how I work.

Question: Which part of your project do you understand least? Why would an interviewer ask that?
Answer: They want to see if I know my limits and if I can speak about them calmly. I name a real part, explain its purpose and how mine is connected to it, and say what I would look at first. Answering "none" would invite a search for the gap.

Question: Why is a confident wrong answer worse than "I do not know"?
Answer: The interviewer cannot tell any more which of my other statements are true. In daily work, somebody could build on the wrong information. A clear "I do not know, I would check it like this" keeps the trust.

## Follow-up chains for an application project
Interviewers do not ask ten separate questions. They ask one and then follow your answer. This lesson shows a complete chain for a web project, with comments. The project and the answers are invented. Use them to see the depth, and then go through your own project in the same way.

### The project

Mira built a booking page for a sports club: members book one of four tennis courts by the hour. Two people worked on it. Mira wrote the server and the database.

### The chain

- **Interviewer:** You write that no court can be booked twice. How do you make sure of that?
- **Mira:** The server checks if the hour is free and then saves the booking. And the database has a rule that a court and an hour may exist only once.
- **Interviewer:** Why both?
- **Mira:** The check alone is not enough. Two people can check at the same moment, both see "free", and both save. We had that in a test with two browsers. The rule in the database makes the second one fail for certain. I keep the check because it gives a friendly message in the normal case.

*Comment:* The first answer already contained the solution. "Why both?" tests whether it was understood or copied. Mira explains the gap in time and tells how it was noticed.

- **Interviewer:** What does the second person see?
- **Mira:** The database reports an error, the server recognizes that it is this rule, and answers with "just taken" and the free hours next to it.
- **Interviewer:** How does the server recognize it?
- **Mira:** By the kind of the error. The library has its own class for broken rules. At first I caught all errors and wrote "just taken". Then a typing error in my code looked like a taken court for a whole evening.

*Comment:* An own error, told in passing, is the best proof that somebody was there.

- **Interviewer:** Somebody books and then closes the browser before the answer arrives. What is stored?
- **Mira:** The booking is stored, because the server has finished. The person does not see that, so they try again and read "just taken", although they are the one who took it. That is confusing. I would check if the same member already has this hour and then answer with "you have it".
- **Interviewer:** Did you build that?
- **Mira:** No. I notice it now.

*Comment:* A new hole is found, thought through and repaired in words, and nothing is claimed that does not exist.

- **Interviewer:** How do members log in?
- **Mira:** With mail and password. The framework does the login. The passwords are not stored, only a hash with a salt. So somebody who steals the table cannot read them.
- **Interviewer:** What is the salt for?
- **Mira:** Two people with the same password get different values, so an attacker cannot use one finished table of values for all of them.

*Comment:* This is one level below what the framework offers. Two sentences are enough.

- **Interviewer:** Is there something a member could see that they should not?
- **Mira:** At first, yes. The address of a booking contains its number, and I had only checked that somebody is logged in. So one could change the number and see who plays when. A friend found it. Now each request checks that the booking belongs to this member, or that it is the caretaker.

*Comment:* This is the most common security error in student projects. Go through your own project and look for it now.

- **Interviewer:** The club now has 30 courts and 5,000 members. What do you do?
- **Mira:** First I would look at when they book. If the week opens on Sunday at eight, everyone comes at once. The rule in the database still holds. The page with the overview is loaded most often, so I would look at that query first, because at the moment it reads the whole week. I have not measured it with so much data.

*Comment:* She names what grows, a first suspect with a reason, and an honest border.

### What to learn from the chain

Nearly each web project meets the same stations: two at once, an answer that gets lost, login, rights, wrong input, growth, and how one notices an error. Prepare two or three sentences for each. For a mobile app, add: no network, an old version of the app, a full storage. For a frontend project, add: the state of the page, slow devices, use with the keyboard, what the user sees while waiting.

### Exercise

Take the station "wrong input" for Mira's page. Which three wrong inputs would you expect, where should they be checked, and which follow-up question would come next?

### Solution

An hour in the past, a court that does not exist, and a member who books ten hours at once. All must be checked on the server, because a check in the page can be skipped by anyone who sends a request directly. The page may check too, for a quick and friendly message. The follow-up question is probably: "How do you test that?" A good answer: tests that send these three requests directly to the server and expect an error with a clear text, plus one for the hour that begins right now, because the border is always the interesting case.

### Key points

- Chains follow your answers, so each statement should have a "why" and a "what if" behind it.
- Stations of nearly every application: two at once, lost answers, login, rights, wrong input, growth, noticing errors.
- Tell your own errors in passing, and say clearly what you did not build.
- Two or three sentences per answer are enough. The interviewer asks further.

### Questions

Question: Two users book the same seat at the same moment. How do you prevent a double booking?
Answer: With a rule in the database that a seat and a time may exist only once, so that the second save fails for certain. A check in the code before that is only for a friendly message, because two requests can pass it at the same time. The server turns the error into a clear answer.

Question: Why must input be checked on the server if the page already checks it?
Answer: Anyone can send a request directly and skip the page. The check in the page helps honest users quickly, and the check on the server protects the data. So rules that matter belong on the server and, where possible, in the database.

Question: A user can read other people's orders by changing the number in the address. What went wrong, and how do you repair it?
Answer: The server checks only that someone is logged in and not whether this order belongs to them. I add a check of ownership to each request, best in one central place, and a test in which one user asks for the order of another. Numbers that are hard to guess make it harder but do not replace the check.

Question: The client sends a booking, and the connection breaks before the answer. How should the system behave?
Answer: The booking may already be stored, so a second try must not create a second one or confuse the user. The client can send an own number with the request, and the server answers a repeated number with the first result. At least it should recognize that this user already has the hour.

## Follow-up chains for data, model and operations work
The previous chain was about an application. In data, machine learning and operations, the stations are different. Here are two shorter chains and a list for each field. All persons and projects are invented examples.

### Chain 1: an analysis with a model

Jon wanted to find out for a library which books will be returned late.

- **Interviewer:** How good was your model?
- **Jon:** Of 100 books that it marked as late, 62 were late. Without the model it is 18 out of 100. It found about half of all late books.
- **Interviewer:** On which data did you measure that?
- **Jon:** I trained with the loans up to June and tested with July and August. At first I had mixed all of them at random, and the result was much better, but wrong. Then the model saw loans of the same person from the same week in both parts.
- **Interviewer:** Why is that wrong?
- **Jon:** In real use it only knows the past. With the random mix, it could learn from the future.
- **Interviewer:** Which feature was the most important?
- **Jon:** If the person had been late before. I compared it with a rule that uses only this one fact, and the rule was nearly as good, 55 instead of 62.
- **Interviewer:** So was the model worth it?
- **Jon:** For the library, probably not. I recommended the rule, because they can explain it at the desk. The model was right for me, to learn it.
- **Interviewer:** Was it fair?
- **Jon:** I had no age or origin in the data. But the part of the city was in it, and that can stand for other things. I took it out, and the result hardly changed.

*Comment:* The most convincing moment is the recommendation against the own model. Look also at the numbers: each has a comparison.

### Stations for data and models

| Station | Prepare |
|---|---|
| Origin | Where the data comes from, who is missing in it |
| Quality | Empty, double and impossible values, and what you did |
| Splitting | Training and test, by time or by person |
| Comparison | The simplest rule, and how much better you are |
| Measure | Why this one, and what the errors cost |
| Use | Who acts on it, and how it is checked later |
| Drift | What happens if the world changes |

### Chain 2: operations

Sara moved the programs of a small company from one server to containers.

- **Interviewer:** Why did you do this?
- **Sara:** Setting up a new server took two days, and only one colleague could do it. He was going to leave.
- **Interviewer:** How did you move without a long interruption?
- **Sara:** One program at a time, the least important first. For each one, the old and the new version ran next to each other for a week. Then I turned the address to the new one, and the old one stayed switched on for some days.
- **Interviewer:** And the database?
- **Sara:** That one stayed where it was. I did not have enough experience to move it into containers, and nobody had asked for it.
- **Interviewer:** What went wrong?
- **Sara:** A program wrote files into its own folder. After the first restart they were gone, two days of reports. The backup had them. I then searched all other programs for places where they write.
- **Interviewer:** How do you notice today that something is broken?
- **Sara:** A check calls each program once a minute from outside. For the first month I had only the memory and the processor in view. Everything was green, and the page still showed an error.

*Comment:* The reason is a real risk, not a fashion. "The database stayed" is a decision with a limit. The error is typical, and the lesson was applied to everything else.

### Stations for operations

- The way back: how do you return to the old version, and did you try it?
- One copy: which part exists only once?
- Secrets: where do passwords live, and who can see them?
- Signals: what wakes somebody at night, and what should not?
- Backup: when was the last test of restoring?
- Cost: what is it per month, and what would you switch off?
- Knowledge: who can do it if you are ill?

### Other fields in short

- **Testing**: what do you not test, and why? Which error got through? How do you deal with tests that fail by chance?
- **Mobile**: what works without a network? How long do old versions live?
- **Design**: whom did you ask, and what did you change because of them?
- **Leading a project**: how did you decide what comes first? What did you cut?

### Exercise

Your project cleaned a dataset with 10,000 rows of addresses. The interviewer asks: "What did you do with the rows with a missing postcode?" The facts: there were 400, and you deleted them. Write an answer that is honest and shows judgment, together with what you would check today.

### Solution

"There were 400 of 10,000, four percent, and I deleted them, because I needed the postcode for the map. I did not check if they were spread evenly. If most of them come from one region or from old records, this region looks smaller on my map than it is. Today I would first count them by region and year, and I would write the number under the map." You do not claim that it was harmless. You name what may be distorted, and the check that would show it. The last half sentence is what careful people do: they show how much is missing.

### Key points

- For data and models: origin, quality, split, comparison, measure, use, drift.
- For operations: way back, single copies, secrets, signals, backup test, cost, knowledge.
- A result needs the simplest rule as a comparison, and you may recommend against your own model.
- Tell the typical error and how you applied its lesson everywhere else.

### Questions

Question: Your model is much better in the test than in real use. What do you suspect first?
Answer: That information from the test part has leaked into the training, for example because I split at random although the same person or the same week appears in both. I split by time or by person and measure again. I also check if the real data differs from the training data.

Question: How do you justify a machine learning model to a skeptical manager?
Answer: I compare it with the simplest rule that they could use tomorrow, in numbers that mean something to them, such as how many late books we would find. I name the errors and what they cost, and the effort to keep it running. If the rule is nearly as good, I recommend the rule.

Question: You moved a system to a new platform. Which questions about risk will come?
Answer: How I could go back and whether I had tried it, how users noticed the change, what happened to stored data, and how I recognized errors. I prepare one thing that went wrong and what I changed for the remaining parts.

Question: What do you say about rows that you removed from a dataset?
Answer: How many there were, why I removed them, and whether they differ from the rest. If I did not check that, I say so and name the possible distortion. The number belongs in the report.

## Senior talks: scope, influence and long projects
For senior roles, the interviewer asks about the same project but listens for other things. Technical depth is expected. The difference lies in the size of the problem that you picked up, the people you had to bring along, and what you decided not to do.

### What changes with the level

| Level | The story shows |
|---|---|
| Junior | I solved a given task well |
| Experienced | I turned a goal into a solution and looked after it |
| Senior | I found the right problem, brought several people to one solution, and it lasted |

You do not need a huge project for the third line. "We had been repairing the same import for a year. I found out that nobody needed half of it" is a senior story.

### Begin with the situation of the business

**Weak example.** "I introduced an event-driven architecture with five services."

**Stronger example to adapt.** "Each new branch took us six weeks, and the company wanted to open eight a year. The reason was that prices, taxes and stock were mixed in one program, and each branch needed changes in all three. I proposed to separate only the taxes, because all delays of the last year came from there. The other two are still together today. The last branch took nine days."

It is about time and growth first, then the cause, then a limited cut, then what was deliberately left. The result has a comparison.

### Structure for a long project

Two years do not fit into five minutes in the order of time. Use this order:

1. The goal and why it mattered then.
2. The hardest uncertainty at the beginning.
3. Two turning points, each with a decision.
4. The people: who had to agree, and who was against it.
5. The state today, and what you handed over.

### Influence

Expect: "Who did not want that?" "How did you convince them?" "What did you change because of them?" If your story has no resistance, the interviewer thinks that you did not notice it. Tell the strongest objection fairly: "The team for stock was afraid of having to be on call for one more thing. They were right. We therefore took over the first half year."

### What you did not do

Cutting is a senior skill. Prepare one example each: a function that you talked someone out of, a rewrite that you prevented, a technology that you did not introduce. "Two people wanted to write it new. I asked them to write down which errors of the last half year this would have prevented. It was one out of eleven."

### An incident

"Tell me about a serious failure in operation" is a common senior question. Structure it by time: how it was noticed, what you did first for the users, how you found the cause, and what was changed afterwards.

**Example to adapt.** "On a Friday at four, customers wrote that they could not pay. Our own monitoring was green, and that is the first thing that annoys me. I took over the coordination, one person looked for the cause, one wrote to customers. At ten past four we went back to the version of the morning, although we did not know yet whether that was the reason. Payments came again at a quarter past. The cause was a certificate that had expired and that only the new version checked. Afterwards we changed three things: a test payment each minute, a list of all certificates with their dates, and no release on Friday after noon without a reason. The third one we gave up again after two months, because it only moved the risk to Monday."

Users first, then the cause. Nobody is blamed. A measure that did not work is mentioned. This is how somebody speaks who has really done it.

### Estimates and planning

"How did you know how long it would take?" Tell how you made the uncertain smaller: a trial in the first two weeks for the riskiest part, dates as a range, and a fixed day on which you decide if you go on.

### Teaching and leaving something behind

Seniors make others better. "Two colleagues can now do that without me" is a result that you may name next to each technical one. Say how: you worked in pairs, wrote a page, gave the second case to them.

### Exercise

Turn this into a senior version: "I improved our tests. We now have 900 instead of 200." The facts: releases happened once a month because everybody was afraid; most errors came from the price calculation; you wrote tests for that first; now there is a release each week.

### Solution

"We released only once a month, because each release was followed by days of repairs. I went through the errors of the last half year, and most of them came from the price calculation. So we did not write tests everywhere. We first wrote them there, together with the person who knows the rules best. After some weeks people trusted it, and we went to one release a week. That there are 900 tests today is a side effect. In other places we still have few, on purpose." The number of tests moves to the edge. In the middle are the problem of the team, a decision on where to begin, and a change in how people work.

### Key points

- Senior stories start with the situation of the business and the cause, and only then come to the solution.
- Tell long projects by goal, uncertainty, turning points and people, not by calendar.
- Name the resistance, what you changed because of it, and what you decided not to do.
- An incident is told by time: noticed, users first, cause, lasting changes, also the ones that did not work.

### Questions

Question: What distinguishes a senior answer about a project from a junior one?
Answer: The choice of the problem, the people involved and the limits are part of it, not only the solution. I explain why this problem was worth solving, who was against it and what I left out. The effect on the business or the team comes before the technology.

Question: Tell me about a production incident. In which order do you tell it?
Answer: How we noticed it, what we did first so that users could work again, how we then found the cause, and what we changed for good. I name my own role and what the monitoring missed. I do not blame a person.

Question: Somebody on the team wants to rewrite an old system completely. How would you deal with that as a senior engineer?
Answer: I ask which concrete problems it would solve and look at recent errors and delays to see if they come from there. Then I look for the smallest part whose replacement would help most and suggest starting with that. A full rewrite needs a strong reason, because during it nothing new reaches the users.
