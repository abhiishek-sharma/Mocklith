---
title: Explaining your work
group: interview
summary: Describe one project clearly, show your own part and defend your decisions honestly.
aliases: project explanation, project walkthrough, resume deep dive
---

# Basic

## One project in one minute
"Tell me about a project" is an invitation to choose, so choose one project and give a short overview first. Use four sentences: who had which problem, what you built, what you did yourself, and what came out of it. Then stop and let the interviewer ask. This works because the listener knows nothing about your project, and a short map helps them follow every detail later. The usual mistake is to start with the tools: "we used React, Kafka and Postgres" says nothing until the listener knows what it was for. Practice aloud with a clock, because a written minute is often two minutes when spoken.

Question: Pick one project from your resume. Explain it in four sentences: the problem, what you built, your part and the outcome.
Answer: A good reply starts with a real user and their problem before any tool name. It says clearly what you did yourself, ends with an outcome you can support, and takes about one minute.

## Say what you did yourself
Interviewers hire you, not your team. If every sentence says "we", they cannot tell what you can do, and they will ask. Use "we" for the shared goal and "I" for your own work: "We had to replace the old export. I designed the file format and wrote the importer; a teammate built the screens." Naming the work of others does not make you look small. It makes your own part believable. Do not claim work that you only watched. A few questions about details will show it, and then the rest of your story is in doubt too.

Question: Think of a team project. Which part would not have been done, or done differently, without you?
Answer: A good reply names one or two concrete pieces you decided or built, using "I", and says fairly what others did. It avoids both hiding behind "we" and claiming the whole project.

## Start with the problem, not the tools
A list of technologies shows what you touched. A problem shows how you think. Say what was wrong or missing, who suffered from it, and what limits you had, such as time, money, old systems or few people. After that, each choice of tool makes sense as an answer to something. "Support staff copied orders by hand and made mistakes, and we had three weeks" prepares the listener much better than "it was a microservice in Go". Keep names inside the company out of it, and replace them with plain words: not "the Falcon service" but "the service that sends invoices".

Question: Describe the problem behind one of your projects to someone who has never worked in that field, without naming any technology.
Answer: A good reply says who had the problem, what it cost them and which limits you worked under, in plain words. The listener should understand why the work mattered before hearing how it was done.

# Intermediate

## Explain a decision with its trade-off
A strong answer about a decision has four parts: what you needed, which real options you had, what you chose, and what you gave up. The last part is the one people forget. Every choice costs something, and saying the cost shows that you understood it. "I chose a relational database, because orders must stay correct. We accepted that a change of the schema needs a planned migration." Reasons such as "it is modern" or "everyone uses it" are weak. If the real reason was that the team already knew the tool, say so. That is a sensible reason, as long as you can say what you would have lost with it.

Question: Name one technical decision you made or influenced. What was the other option, and what did you give up?
Answer: A good reply states the need, at least one real alternative, the reason for the choice and a cost you accepted. Saying that there was no disadvantage is a warning sign, because every choice has one.

## Results without invented numbers
Numbers help when they are true and you can say how they were measured. If you say "40 percent faster", expect the question: measured how, compared with what? If you did not measure, do not make up a figure. One invented number can cost you all trust. There are honest ways to show a result: what people could do afterwards that they could not do before, which manual step disappeared, which error stopped being reported, or that the system is still in use. You may give a rough size if you say that it is rough and how you got it. Say too when the project was for learning and had no users.

Question: What changed because of your work, and how do you know? Answer without a number if you never measured it.
Answer: A good reply names a before and an after, and where the knowledge comes from, such as a log, a test, user feedback or your own observation. It marks estimates as estimates and does not claim users or gains that cannot be shown.

## Telling a failure in a useful way
"What went wrong?" is not a trap to avoid. The interviewer wants to see whether you notice problems, take your share and learn. Choose a real failure with a real effect, but one that you handled. Say what happened, what you missed and why, what you did first to limit the harm, and what you changed so that it is less likely now. Keep most of the time for the last two. Two kinds of answer fail: a hidden compliment such as "I work too hard", and a story in which others made all the mistakes. You do not need to share private details or blame a named person.

Question: Describe something in one of your projects that failed or went badly. What did you change afterwards?
Answer: A good reply has a real problem with a real effect, your own part in it, the first step to reduce harm and a lasting change, such as a test, a check or a new habit. It does not blame others or pretend that nothing was wrong.

# Advanced

## Hold your design under follow-up questions
Follow-up questions go deeper until you reach the edge of what you know. That is normal and not an attack. Listen for what is being tested: load, failure, cost, safety or maintenance. Answer the exact question first, in one or two sentences, and then give the reason. If someone suggests another way, do not defend yours at any price and do not give in at once. Compare: "That would remove the delay. It would also need a second system to run, and for our traffic I would still choose the simple way." If they show you a real mistake, say so and fix it aloud. Changing your mind for a good reason looks strong.

Question: An interviewer says about your project: "Why did you not use a queue there?" How do you answer if you never considered it?
Answer: A good reply admits that it was not considered, then thinks aloud: what a queue would improve, what it would cost and whether it fits the size of the problem. It ends with a clear view instead of a defense or a quick surrender.

## What you would change today
"What would you do differently?" tests whether you can judge your own work. "Nothing" sounds as if you never looked back, and "everything" sounds as if you made poor choices. Pick one or two points with a reason that you know only now, and separate two cases. Some decisions were right for the situation then, and only the situation changed. Others were wrong with the knowledge you already had. Then connect the answer to size: "For ten times more users I would first move the reports to a separate database, because they already slowed the main one." Say what you would keep as well, since a good decision deserves a reason too.

Question: If your project had to serve ten times more users, what would break first, and what would you change?
Answer: A good reply names one likely first limit and why, such as a certain query or a single server, and one matching change. It is honest about what was measured and what is a guess, and does not rebuild everything.

## The edge of what you know
Sooner or later you get a question you cannot answer. Guessing with confidence is the worst choice, because the interviewer often knows the answer. Say what you know, where it ends and how you would find out: "I configured the cache but did not choose its removal rule. I think it removes the oldest entries. I would check the settings and the hit rate first." Mark a guess as a guess. The same goes for parts that a teammate built: explain what the part does and how yours talked to it. Before an interview, read your own project again and prepare the three questions you would least like to hear.

Question: Which part of your project do you understand least? Explain it as far as you can, and say how you would find out the rest.
Answer: A good reply names a real gap, explains the part's purpose and its connection to your own work, and separates facts from guesses. It ends with a concrete way to learn more, such as a setting, a log or a test.
