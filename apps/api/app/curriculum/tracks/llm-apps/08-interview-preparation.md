---
title: Interview preparation
level: advanced
---

## System design cases for LLM features
In a design interview you get an open task such as "design an assistant for our support team". There is no single right answer. The interviewer watches how you ask, how you choose, and whether you think of failures. This lesson gives you an order to follow and two worked cases.

### An order that always works

1. **Ask.** Who uses it, how often, in which languages? What happens when it is wrong? Which data, with which rights? How fast, and at what cost?
2. **Define success** as a number, and name what the system must never do.
3. **Draw the simplest version** that could work, and follow one request through it.
4. **Go deep** where the risk is: the search, the tools, or the checks.
5. **Evaluate**: the test set, the gates, the signals in production.
6. **Failures, safety, cost**, then the next steps.

Say your numbers aloud. "20,000 questions per day are about one every four seconds on average, perhaps five times more at the peak" shows that you can plan.

```python
questions, tokens_in, tokens_out = 20_000, 3000, 250
peak = questions / 86_400 * 5
print(f"peak requests per second: {peak:.1f}")
print(f"running at once with 6 s each: {peak * 6:.0f}")
print(f"tokens per day: {questions * (tokens_in + tokens_out) / 1e6:.0f} million")
```

Output:
```text
peak requests per second: 1.2
running at once with 6 s each: 7
tokens per day: 65 million
```

The second line uses a simple law: requests at once are arrivals per second times seconds per request.

### Case 1: an assistant for customer support

**Task**: "Customers should get answers about orders and rules in the chat of our shop."

**Questions I ask**: Which share of the requests is about one order, and which about general rules? May the bot change something, such as an address? What does a wrong answer cost? Is there a team that takes over?

**Design**: The server knows the signed-in customer. A small model sorts the message into order question, rule question, complaint or other. Order questions use reading tools with the customer's id from the session. Rule questions use hybrid search over the help pages, with a reranker and quotes. Complaints and unclear cases go to a person, with a summary. The answer passes the checks: quotes, codes, promises. Changes need a click on a button that shows the exact action.

**Evaluation**: 300 real old cases with known results, by kind. Main number: solved without a person, and the customer does not write again within three days. Never allowed: data of another customer, an invented refund.

**Release**: first as a draft for the support staff, who correct it. This gives data and trust. Then for simple kinds only, then for more.

**Failures**: If the model service is down, the chat shows the found help pages and a contact form. If the order database is slow, the bot says so and does not guess.

### Case 2: fields from 100,000 letters a day

**Task**: "Letters and invoices arrive as scans. We need sender, date, amount and account number in our system."

**Questions I ask**: Which fields are essential? What does an error cost for each? Are there known senders? How fast must it be? What do people do today, and what is their error rate?

**Design**: This is not a chat but a queue with workers. Text recognition with positions, then a sort by document type, then extraction with an enforced schema that allows `null` and asks for the exact words from the page. Then code checks: the amount occurs in the text, the sums fit, the check digits of the account are right, the sender is known. If all checks pass, the document goes on. Otherwise a person gets it, with the doubtful field marked on the picture.

**Points that show experience**:

- The work can wait for minutes, so use the batch interface or your own machines at full load.
- Each document has an id, and a repeated message must not create a second entry.
- For frequent senders with a fixed layout, a simple rule or a small model is cheaper than a large one.
- An account number that differs from the known one of this sender is a sign of fraud and always goes to a person.

**Evaluation**: 1,000 letters read by two people. Report for each field: the share of right values among those accepted automatically, and the share that is accepted automatically. The threshold moves between the two. The business decides which error rate is acceptable for the amount, and which for the sender's street.

### How candidates lose points

- They name products instead of explaining the parts.
- They begin with several agents, although one call would do.
- They say "we evaluate it" without a set, a number or a limit.
- They forget rights, or put them into the prompt.
- They have no plan for a wrong answer.

### Exercise

You are asked to design a search assistant for the internal documents of a company with 5,000 employees. Name your first five questions and the greatest risk.

### Solution

Questions: Where are the documents, and do these systems offer an interface with rights? How often do they change, and how fast must a change be visible? Which questions do people ask today, and can I see real ones? Which languages and file types are there? Who owns wrong or outdated content?

The greatest risk is rights. The assistant can read everything and would show a salary list to anyone who asks well. So each chunk carries its groups, the search filters by the groups of the signed-in user, and changes of rights must reach the index quickly. The second risk is old content, so answers show source and date.

### Key points

- Ask first, define success as a number, then design the simplest version.
- Follow one request through the system and say what happens at each failure.
- Use code for exact things, and the model only for language.
- Name the test set, the gate and the signals in production.
- Rights belong in the data access and never in the prompt.

### Questions

Question: Design an assistant that answers staff questions from internal documents. What is your outline?
Answer: Documents are loaded with their rights, split by structure and indexed for keyword and vector search. A question is rewritten with the history, searched with a filter for the user's groups, reranked, and answered with quotes that code checks. I measure recall and faithfulness on real questions, release to a pilot group and log traces. The main risks are rights and outdated content.

Question: How would you estimate the capacity you need?
Answer: From questions per day I get the average per second and multiply by a peak factor. Requests at once are the peak rate times the seconds per request. With tokens per request I get tokens per second and compare them with the limits of the service or the measured throughput of a machine, plus some reserve.

Question: When would you put a person in the loop?
Answer: When an action cannot be undone, moves money, affects health or rights, or when the system is unsure. The person sees the source and the doubtful part. I measure how often they correct something, to widen or narrow the automatic part.

Question: Why release first as a tool for the staff and not directly for customers?
Answer: Staff notice errors and correct them before they do harm. Their corrections are labeled data for the test set, and we learn which kinds of questions work. Then we open the safe kinds to customers first.

## Tricky questions and short scenarios
Interviewers like questions that sound simple and have a trap. The trap is usually a word such as "always", or a cure that treats the wrong part. This lesson collects them with the reasoning that a strong candidate shows aloud.

### Say how you would find out

The best general answer has three parts: what I would look at first, what I expect to see, and what I would do in each case. It is better than one confident guess. Compare: "I would raise the temperature" with "I would look at the retrieved chunks. If the right one is missing, it is a search problem."

### Pairs that people mix up

| Pair | The difference in one sentence |
|---|---|
| Context window and memory | the first is a limit per request, the second is built by the application |
| Temperature 0 and determinism | one sets the choice, the other would also need identical computing |
| Valid JSON and correct data | form against content |
| Faithful and correct | agrees with the source against agrees with reality |
| Embedding model and chat model | one returns a vector, the other text |
| Fine-tuning and few-shot | one changes weights, the other changes the prompt |
| Streaming and speed | earlier first words, same total time |
| Prompt cache and answer cache | reuses the reading of the input against reuses the whole answer |
| Jailbreak and prompt injection | user against the model's rules, foreign text against the user |

### Short scenarios with full answers

**"The bot answers well in tests and badly on Monday mornings."** Look at what is different on Mondays: load, so perhaps time limits and a fallback model. Longer questions, or another kind of question. A job on Sunday that rebuilds the index. Compare traces of a good and a bad hour: model name, chunk ids, stop reasons.

**"We doubled the number of chunks from 5 to 10, and quality fell."** More chunks raise recall but also noise, and the right passage may now stand in the middle of a long input. Measure recall at 5 and at 10. If it hardly rises, go back to 5 or add a reranker.

**"The model ignores one rule of the system message."** Print the final prompt. Is the rule there? Does another rule or an example contradict it? Examples are often stronger than rules. Is it buried in the middle of a long text? If the rule matters, check it in code as well.

**"Our costs doubled without more users."** Compare tokens per request over time. Usual causes are a longer history, a new tool description, a broken prompt cache because something changing moved to the top, repeats after invalid output, or an agent that loops.

**"Should we wait for the next, better model?"** No. The test set, the data, the search and the checks keep their value with every model. A better one is then a small change that you can judge in an hour.

### Numbers to know by heart

Check them for your own case, but have an idea:

- about 4 characters per token in English, fewer in many other languages,
- weights: parameters times bytes, so 8 billion parameters need 16 GB with 16 bits and 4 GB with 4 bits,
- vectors: count times size times 4 bytes, so a million vectors with 1,000 numbers need 4 GB,
- five steps with 95 percent each succeed together in 77 percent.

```python
print("steps together:", round(0.95**5, 2))
print("weights in GB:", 8e9 * 2 / 1e9, "and", 8e9 * 0.5 / 1e9)
print("vectors in GB:", 1_000_000 * 1000 * 4 / 1e9)
```

Output:
```text
steps together: 0.77
weights in GB: 16.0 and 4.0
vectors in GB: 4.0
```

### Talk about your own project

You will be asked: "Tell me about something you built." Prepare two minutes: the problem and the users, the simplest version, what failed, how you measured it, what you changed, and the number before and after. The failure is the interesting part. "Recall was 0.6 because our splitter cut the tables" is stronger than a list of tools. The project of the last chapter gives you such a story if you extend it with a real model and your own documents.

### Be honest about limits

If you do not know something, say what you know and how you would find out. This field changes quickly, and nobody knows every new method. Interviewers trust a candidate who separates what they measured from what they read.

### Exercise

Answer in three sentences: "Our summaries are sometimes wrong. Can you fix this with a better prompt?"

### Solution

"Perhaps, but first I want to know what wrong means, so I would read 50 summaries next to their sources and group the errors. If facts are invented, I would ask for quotes and check them. If parts are missing, I would summarize long texts section by section. If the source was cut, no prompt helps. Then I would keep these 50 cases as a test set, so that we can see whether the change works." The answer treats the prompt as one possible cure and not as the first one.

### Key points

- Name the first thing you would look at and what you would do in each case.
- Learn the pairs that are often mixed up, and explain each in one sentence.
- Know a few rough numbers and how to compute them.
- Prepare one project story with a failure, a measurement and a result.

### Questions

Question: Will a larger context window make retrieval unnecessary?
Answer: Not in general. Every question would pay for all documents, answers would start later, and the model uses facts in a mass of text less reliably. Rights per user and sources also need a search. For a small and fixed set of documents, putting everything in the prompt is fine.

Question: Is a hallucination a bug that a better model will remove?
Answer: Better models do it less, but the cause is the way they work: they produce likely text. So the application must expect it, give the facts in the prompt, allow "I do not know", check quotes and values, and involve a person where errors are costly.

Question: Your agent succeeds in 80 percent of the test tasks. Is it ready?
Answer: That depends on the other 20 percent. If it notices failure and hands over cleanly, it may be useful already. If it reports success with a wrong result or damages data, it is not ready at 95 percent either. I look at the kinds of failure and at who checks the result.

Question: Which would you improve first in a new RAG system: model, prompt or search?
Answer: The search, after looking at the data. I measure whether the right passage is among the retrieved chunks. If it is missing, neither the model nor the prompt can help. Only when recall is high do I work on the prompt, and then I try other models.

Question: A stakeholder shows one bad answer and wants the project stopped. How do you respond?
Answer: I take the case seriously, look at its trace and explain the cause. Then I show the error rate on the test set and what an error costs compared with today's process. I add the case to the tests, and I propose a limit such as human review for this kind of question.
