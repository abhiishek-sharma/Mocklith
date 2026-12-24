---
title: Production, fine-tuning and serving
level: advanced
---

## Cost, latency and caching
A prototype answers ten questions a day. Then ten thousand people use it, the bill grows, and users complain that it is slow. Cost and speed follow simple rules, and most applications can improve both a lot without a loss of quality.

### Where money and time go

You pay per token, and output tokens usually cost several times as much as input tokens. The waiting time has two parts:

- **Time to first token**: the queue and the reading of the input. It grows with the length of the prompt.
- **Time per output token**, multiplied by the length of the answer. For most answers this is the larger part.

So the two strongest levers are: write shorter answers, and send less useless input.

```python
def cost(tokens_in, tokens_out, cached=0, price_in=1.0, price_out=5.0):
    fresh = tokens_in - cached
    return fresh * price_in + cached * price_in * 0.1 + tokens_out * price_out


def seconds(tokens_in, tokens_out, read=5000, write=60):
    return tokens_in / read + tokens_out / write


print("before:", cost(8000, 600), round(seconds(8000, 600), 1), "s")
print("shorter:", cost(3000, 200), round(seconds(3000, 200), 1), "s")
print("and cached:", cost(3000, 200, cached=2000))
```

Output:
```text
before: 11000.0 11.6 s
shorter: 4000.0 3.9 s
and cached: 2200.0
```

The prices are only relative units, and the speeds are examples. Put in the numbers of your service. Then compute the cost for one **solved task**, not for one call: a cheap model that needs three tries can be the more expensive one.

### Prompt caching

The server must process the whole input before the first token. If the next request **starts** with exactly the same tokens, the work for this start can be reused. This is **prompt caching**, also called prefix caching. Some services do it on their own, and others want you to mark the end of the fixed part. Cached tokens are usually cheaper, and they are processed faster.

It works only from the start and only for identical tokens. One changed character makes everything after it new. So the order matters:

1. tool descriptions,
2. fixed instructions and examples,
3. long documents that stay the same during a conversation,
4. the history,
5. the newest question, the date, the user's name.

A classic mistake is a line such as "Current time: 10:42:07" at the top. It changes each second, and nothing after it is ever reused. Caches also expire after some minutes or hours without use.

### Caching whole answers

If the same question comes again, you can return the stored answer without any call. The key must contain everything that influences the answer.

```python
import hashlib
import json

store = {}


def key(model, prompt_version, user_group, index_version, question):
    parts = [model, prompt_version, user_group, index_version,
             " ".join(question.lower().split())]
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()


def answer(question, group, call):
    k = key("m1", "p7", group, "docs-12", question)
    if k not in store:
        store[k] = call(question)
        return store[k], "called"
    return store[k], "from cache"


call = lambda q: "Refunds take five days."
print(answer("How long do refunds take?", "customer", call))
print(answer("how long  do refunds take?", "customer", call))
print(answer("How long do refunds take?", "staff", call))
```

Output:
```text
('Refunds take five days.', 'called')
('Refunds take five days.', 'from cache')
('Refunds take five days.', 'called')
```

The group is part of the key, because staff may see other documents. The version of the index is in it too, so a changed document makes old answers invalid. Leaving out the rights is a real security hole: one user would get the answer made for another.

A **semantic cache** also returns a stored answer for a **similar** question, found by embeddings. It saves more, but "Can I return shoes?" and "Can I return worn shoes?" are similar and have different answers. Use it only with a strict limit, for general questions without personal data, and measure wrong hits.

### More ways to save

- **Route.** Send easy cases to a small model and hard ones to a large one. The decision can come from a rule, a classifier, or a check of the small model's answer.
- **Batch.** Work that can wait, such as nightly summaries, is often cheaper through a batch interface.
- **Run in parallel** what does not depend on each other, such as two searches.
- **Do less with the model.** If a rule or a database query is enough, use it.
- **Ask for less.** "Return only the changed lines" instead of the whole document.
- **Limit reasoning** to the tasks that need it.

After each saving, run your evaluation set. A cheaper system that gives wrong answers saves nothing.

### Exercise

The system message has 2,000 tokens and starts with "Today is Tuesday, 09:14. User: Mina." After it come the fixed rules. The cache is never hit. What do you change, and what will still not be cached?

### Solution

Move the changing line behind the fixed rules, or into the newest user message, and give only the date if the time is not needed. Then the rules are an identical start for all users and are reused. The date, the name, the retrieved documents and the question remain new for each request. During one conversation, the earlier turns are also an identical start, as long as the history is only extended and not rewritten.

### Key points

- Output tokens cost most and take most of the time, so shorter answers help twice.
- Prompt caching needs an identical start: fixed parts first, changing parts last.
- The key of an answer cache must hold rights, versions and the model.
- Route easy cases to small models, and prove with your evaluation set that quality holds.

### Questions

Question: Why should fixed instructions come first in a prompt and changing data last?
Answer: Services can reuse the work for a start that is identical to an earlier request. The first difference ends the reuse. If a date or a name stands at the top, nothing is reused, and each request costs more and starts later.

Question: Your assistant takes nine seconds per answer. How do you make it faster?
Answer: I measure the parts first: search, tools, time to first token, and generation. Then I shorten answers and input, use prompt caching, run independent steps in parallel, and try a smaller model for easy cases. Streaming does not shorten the total, but users see something much sooner.

Question: What can go wrong with a semantic cache?
Answer: Two similar questions can need different answers, so a user gets a wrong one. It can also leak data if the key ignores the user's rights, and it can return outdated answers. I use a strict limit, only for general questions, and include group and index version in the key.

Question: Why is the cost per call a poor measure for comparing two models?
Answer: The cheaper model may need more tries, longer prompts or more help from people. What counts is the cost per task that was solved correctly, including failed calls and repairs.

## Streaming, failures and tracing
A model service is a remote computer that is sometimes slow, sometimes overloaded and sometimes down. Answers take seconds and not milliseconds. This lesson covers what a production application needs around the call: streaming, limits, retries, a second way, and records that let you find out what happened.

### Streaming

Without streaming, the user stares at an empty page until the last word is ready. With it, the server sends the answer in small pieces, usually as **server-sent events**: a long HTTP response in which each piece is a line that starts with `data:`.

```python
import json


def events():
    """Stands in for the lines that arrive from the network."""
    for piece in ("Refunds ", "take ", "five days."):
        yield "data: " + json.dumps({"text": piece})
        yield ""
    yield 'data: {"stop_reason": "complete"}'


answer, stop = "", None
for line in events():
    if not line.startswith("data: "):
        continue
    event = json.loads(line.removeprefix("data: "))
    if "text" in event:
        answer += event["text"]
        print("show:", repr(answer))
    stop = event.get("stop_reason", stop)
print("finished" if stop == "complete" else "broken off")
```

Output:
```text
show: 'Refunds '
show: 'Refunds take '
show: 'Refunds take five days.'
finished
```

Remember three things. The connection can break in the middle, so an answer without a stop reason is not complete. If the user closes the page, cancel the request to the model, or you pay for text that nobody reads. And a proxy between server and browser may collect the pieces before it sends them, so switch off its buffering for this path.

### Time limits and retries

Set a limit for the connection, for the time to the first token and for the whole answer. Then sort the errors:

| Error | Repeat? |
|---|---|
| 429 too many requests, 503 overloaded, broken connection | yes, after a pause |
| 500 inside the service | yes, a few times |
| 400 wrong request, 401 wrong key | no, it will fail again |
| Input too long | no, shorten it first |

The pause grows with each try, and a random part is added. This is **exponential backoff with jitter**. Without the random part, all clients come back at the same moment and overload the service again. If the response says how long to wait, follow it.

```python
import random


class Overloaded(Exception):
    pass


def with_retries(call, tries=4, base=1.0, sleep=print, rng=random.Random(3)):
    for attempt in range(tries):
        try:
            return call()
        except Overloaded:
            if attempt == tries - 1:
                raise
            sleep(f"wait {rng.uniform(0, base * 2**attempt):.2f} s")


results = iter([Overloaded(), Overloaded(), "answer"])


def call():
    result = next(results)
    if isinstance(result, Exception):
        raise result
    return result


print(with_retries(call))
```

Output:
```text
wait 0.24 s
wait 1.09 s
answer
```

In real code, `sleep` is `time.sleep`. Passing it in makes the function testable without waiting. Never repeat a step that already sent a mail or moved money, unless the action has a unique key that prevents doing it twice.

### When the service stays down

Plan the second way before you need it: another model or region with a tested prompt, a stored answer, a search result without a generated text, or an honest message. A **circuit breaker** stops calling a failing service for a while, so that users do not wait for the time limit each time. Test the second model with your evaluation set, since a prompt made for one model can work badly with another.

### Traces

When a user reports a bad answer, you must be able to see the whole path. A **trace** is the record of one request, and it consists of **spans**, one for each step.

```text
request 7f3a  2.9 s
  rewrite question    0.4 s   210 in    18 out   model small
  search              0.1 s   8 chunks: c12 c40 c7 ...
  rerank              0.2 s   kept c40 c12 c3
  answer              2.1 s  2400 in   160 out   prompt v31  stop complete
  check quotes        0.0 s   2 of 2 found
```

Record for each model call: model, prompt version, settings, tokens, times, stop reason, the full input and output, and the result of checks. For the search, record the chunk ids. OpenTelemetry is a widely used open standard for traces, so you can use the tools that you already have.

Prompts and answers contain personal data. So limit who can read them, remove what is not needed, and delete them after a fixed time.

### What to watch

- **Service**: error rate, time to first token, slowest five percent of requests, tokens and cost per task.
- **Quality**: failed checks, share of "not found", repeats after invalid output, share handed to a person.
- **Users**: thumbs, questions asked twice, abandoned conversations.

Set alarms for sudden changes. A jump in output tokens may mean a loop in an agent, and a jump in "not found" may mean that the index is broken.

### Releases

A prompt, a model, a tool description and an index are all parts of the version. Name them together, so that each trace shows which combination ran. Release a change to a small share of users first, compare, and keep the old version ready. If a service offers both a fixed model name and a moving one such as "latest", use the fixed one, or your application changes without your release.

### Exercise

A user writes: "Yesterday at about 15:00 the bot told me refunds take 30 days. That is wrong." List in order what you look at in the trace.

### Solution

First the final prompt and the retrieved chunks. If a chunk says 30 days, the content is old or belongs to another product, so I fix the document or the filter. If the right chunk is missing, I look at the rewritten question and the ranks in the search. If the right chunk was there, the model misread it, so I look at the prompt version and at how much other text there was. Then I add the question to the evaluation set, so that this error cannot return unnoticed.

### Key points

- Streaming shows progress early. An answer without a stop reason is incomplete.
- Retry only errors that can pass, with growing random pauses and a limit.
- Prepare and test a second way for when the service is down.
- Record each step with versions, tokens and chunk ids, and protect these records.
- Version prompt, model, tools and index together.

### Questions

Question: Which errors of a model service do you retry, and how?
Answer: Rate limits, overload, server errors and broken connections, with a growing pause, a random part and a small number of tries. I do not retry wrong requests or wrong keys, because they fail again. Steps with side effects need a unique key before they may be repeated.

Question: Does streaming make an answer faster?
Answer: The total time stays the same, but the first words appear much sooner, so it feels faster and users can stop early. The drawback is that checks of the full answer come after the user has read parts of it.

Question: What do you log for each model call, and what about privacy?
Answer: Model, prompt version, settings, tokens, times, stop reason, input, output and the chunks used. Since texts can hold personal data, I restrict access, mask what is not needed and delete the logs after a fixed time.

Question: Without any release of yours, answers changed on Tuesday. What could have happened?
Answer: The model behind a moving name may have been updated, the index may have been rebuilt with other content, or a data source changed. I compare traces before and after, check the model name and index version, and pin the model to a fixed version.

## Fine-tuning: when and how
**Fine-tuning** means training an existing model further on your own examples, so that its weights change. It is powerful, and it is asked about in many interviews, mostly to see if you know when **not** to use it.

### Try these first

1. A better prompt with a few good examples.
2. Retrieval, if facts are missing.
3. A chain, tools or checks in code.

Fine-tuning helps when the behavior is wrong and not the knowledge: a special style or format that examples cannot fix, a narrow task with thousands of labeled cases, or a small and fast model that should do one job as well as a large one. It is the wrong tool for facts that change.

| Problem | Tool |
|---|---|
| Does not know our prices | retrieval or a database tool |
| Writes too long, wrong format | prompt, examples, schema |
| Still inconsistent with 30 examples in the prompt | fine-tuning |
| Large model is good but too slow and expensive | fine-tune a small one |

### The kinds

- **Supervised fine-tuning**: pairs of input and right output. The most common kind.
- **Preference tuning**: for one input, a better and a worse answer. The model learns to prefer the first. A well-known method is **DPO**, direct preference optimization.
- **Reinforcement learning with a grader**: the model tries, and a program or a model gives points. It fits tasks with a result that can be checked, such as code with tests.
- **Continued pretraining**: much plain text from a field, for example law. Rarely needed.
- **Distillation**: a large model produces the answers, and a small one learns from them. Check the terms of the large model, since some forbid this use.

### LoRA: train a little, not everything

Training all weights of a large model needs much memory. **LoRA**, low-rank adaptation, keeps the weights fixed and learns a small correction next to them. A weight table with `d` rows and `d` columns gets two thin tables, `d` by `r` and `r` by `d`, whose product is added.

```python
import numpy as np

d, r = 1000, 8
rng = np.random.default_rng(0)
weights = rng.normal(size=(d, d))
down = rng.normal(size=(r, d)) * 0.01
up = np.zeros((d, r))
x = rng.normal(size=d)

before = weights @ x
print("same at the start:", np.allclose(weights @ x + up @ (down @ x), before))
full, small = weights.size, down.size + up.size
print(f"numbers to train: {small} instead of {full} ({small / full:.1%})")

up += 0.1
merged = weights + up @ down
print("merged gives the same:",
      np.allclose(merged @ x, weights @ x + up @ (down @ x)))
```

Output:
```text
same at the start: True
numbers to train: 16000 instead of 1000000 (1.6%)
merged gives the same: True
```

One of the two tables starts with zeros, so the model behaves as before at the first step. After training, you can merge the correction into the weights, or keep it apart as a small file, an **adapter**, and serve many adapters on one base model. **QLoRA** also stores the fixed weights in 4 bits, so that larger models can be trained on one graphics card.

### Data decides

- Quality counts more than number. A few hundred careful examples can be enough for style and format. Harder tasks need thousands.
- The examples must look like real use, with the same system message and format as later in production.
- Include hard cases, refusals and "not found". A model trained only on answered questions learns to always answer.
- Remove duplicates, wrong answers and private data. What is in the training data can come out later.
- Hold back a test set **before** you start, and make sure that no near copy of a test case is in the training data.

A record is usually stored as one line of JSON. It is spread over several lines here to make it easier to read:

```json
{"messages": [
  {"role": "system", "content": "Label the message."},
  {"role": "user", "content": "The pay button does nothing"},
  {"role": "assistant", "content": "bug"}
]}
```

### Train and judge

Only the assistant's part is learned. The loss on the training data normally keeps falling, so it proves little. Watch the loss on held-back data: when it rises again, the model starts to memorize, so stop there. Few passes through the data, often one to three, are common. If the learning rate is too high, the model can lose abilities that it had before, which is called **catastrophic forgetting**.

Then compare on your evaluation set: the base model with your best prompt, and the tuned model. Also test general abilities and safety, because tuning can weaken refusals even with harmless data.

### The price that comes later

A tuned model belongs to one base model. When a better base model appears, you must tune again. You also need a pipeline for data, training, tests and serving. Often a new base model with a plain prompt beats your tuned old one. So keep the data and the evaluation set in good order. They keep their value, and the weights do not.

### Exercise

A team wants to fine-tune a model on 400 pages of product manuals so that support staff can ask questions. What do you recommend, and when could fine-tuning still be useful here?

### Solution

Use retrieval. The manuals change, staff need the page as a source, and training would store the facts only in a blurred way. Fine-tuning could be useful for another part: if the answers must follow a strict style that prompts do not reach, or to train a small, fast model for rewriting questions, or to tune the embedding model or the reranker on real pairs of questions and pages.

### Key points

- Fine-tuning changes behavior. For changing facts use retrieval.
- LoRA trains a small correction and leaves the original weights untouched.
- A few hundred to some thousand clean examples that look like production matter more than volume.
- Compare with a good prompt on a test set that was held back.
- A tuned model must be maintained and trained again for each new base model.

### Questions

Question: When would you fine-tune instead of using retrieval?
Answer: When the behavior is wrong and not the knowledge: a strict style or format, a narrow task with many labeled cases, or when a small model should replace a large one for cost and speed. For facts that change or need a source I use retrieval, and both can be combined.

Question: How does LoRA work, and why is it popular?
Answer: The original weights stay fixed, and for chosen weight tables two thin tables are trained whose product is added. This is often around one percent of the numbers, so it needs far less memory. The adapter is a small file that can be merged or swapped per task.

Question: The training loss falls, but answers on new inputs get worse. What is happening?
Answer: The model overfits and memorizes the training examples, or it forgets general abilities. I stop earlier, use fewer passes or a lower learning rate, add more varied examples and check with held-back data and general tests.

Question: What do you need before you start a fine-tuning project?
Answer: A baseline with the best prompt, an evaluation set that was held back, and clean examples in the exact production format, including refusals. Without the baseline I could not tell whether the training was worth its cost.

## Serving your own model and quantization
A model with public weights can run on your own machines. Reasons are private data, a fixed version, special adapters, or steady heavy use. The price is work: you now own memory, speed and failures. This lesson shows the arithmetic behind it.

### Does it fit in memory?

The weights need parameters times bytes per number. With 16-bit numbers, a model with 8 billion parameters needs 16 GB. Then comes the **KV cache**, which holds the keys and values of all tokens of all running requests.

```python
def kv_bytes_per_token(layers, heads, head_size, bytes_per_number=2):
    return 2 * layers * heads * head_size * bytes_per_number


weights = 8e9 * 2
per_token = kv_bytes_per_token(layers=32, heads=8, head_size=128)
card = 24e9
free = card * 0.92 - weights
tokens = free / per_token
print(f"weights {weights / 1e9:.0f} GB, cache {per_token / 1024:.0f} KB per token")
print(f"room for {tokens / 1000:.0f} thousand tokens")
print(f"that is {tokens / 4000:.0f} requests with 4,000 tokens each")
```

Output:
```text
weights 16 GB, cache 128 KB per token
room for 46 thousand tokens
that is 12 requests with 4,000 tokens each
```

The first 2 stands for keys and values. `heads` is the number of key and value heads, which is often smaller than the number of query heads, because several query heads share one (grouped-query attention). The 8 percent that is left out is for the program itself. So on this card the cache, and not the computing power, limits how many users you can serve at once.

### Quantization

**Quantization** stores numbers with fewer bits. Instead of 16 bits, a weight gets 8 or 4. A group of weights shares a scale, and each weight becomes a small whole number times this scale.

```python
import numpy as np


def quantize(weights, bits):
    top = 2 ** (bits - 1) - 1
    scale = np.abs(weights).max(axis=1, keepdims=True) / top
    whole = np.round(weights / scale).astype(np.int8)
    return whole, scale


rng = np.random.default_rng(0)
weights = rng.normal(0, 0.02, size=(256, 1024)).astype(np.float32)
for bits in (8, 4, 2):
    whole, scale = quantize(weights, bits)
    error = np.abs(whole * scale - weights).mean() / np.abs(weights).mean()
    size = 8e9 * bits / 8 / 1e9
    print(f"{bits} bits: error {error:5.1%}, 8 billion weights = {size:.0f} GB")
```

Output:
```text
8 bits: error  0.9%, 8 billion weights = 8 GB
4 bits: error 15.4%, 8 billion weights = 4 GB
2 bits: error 90.8%, 8 billion weights = 2 GB
```

Real methods are better than this simple one. They use small groups, treat outliers apart, and use sample text to see which weights matter most. As a rule, 8 bits cost almost no quality, good 4-bit methods cost a little, and below that the loss becomes clear, more so for small models. "A little" can still hurt your task, so run your evaluation set on the quantized model.

Fewer bits also make generation faster, because each new token must read all weights, and memory speed is the limit there.

### Many requests at once

A graphics card is wasted on one request. Servers process many together:

- **Continuous batching.** Requests join and leave the running batch at each token. Without it, short answers would wait for the longest one in their group.
- **Paged cache.** The KV cache is given out in small blocks, like memory pages in an operating system, so that little is lost to gaps.
- **Prefix sharing.** Requests with the same start share its blocks. This is prompt caching on your own machine.
- **Speculative decoding.** A small model guesses several tokens, and the large one checks them in one step. With a correct method the output distribution stays the same, and it is faster when the guesses are often right.
- **Splitting.** If a model does not fit on one card, its tables are spread over several (tensor parallelism), or its layers are (pipeline parallelism).

Use a ready inference server that has these features. Many offer the same HTTP interface as common cloud services, so your application hardly changes. For a laptop or tests, small programs that run quantized models on a normal processor are enough.

### Throughput against delay

A larger batch gives more tokens per second for all together, but each user waits a bit longer. So decide on goals first, for example "first token within one second for 95 percent of the requests, at least 20 tokens per second for each user". Then test with realistic lengths and raise the load until a goal is broken. This is the capacity of one machine. Plan spare room for peaks and for one failed machine. Starting a new one takes minutes, because many gigabytes of weights must be loaded.

### Own server or a service?

| Point | Service | Own machines |
|---|---|---|
| Start | in minutes | days to weeks |
| Cost | per token | per hour, also when idle |
| Best models | often only here | public weights |
| Data | leaves your network, by contract | stays |
| Version | can be retired by the provider | yours as long as you want |
| Work | little | updates, scaling, failures |

A machine that is busy 5 percent of the time is expensive per token. Compute the cost with your real load, and include the people. Also read the licence of the weights, because "public" does not always mean free for every use.

### Exercise

You have a card with 24 GB and a model with 14 billion parameters. Does it fit with 16, 8 or 4 bits, and what else needs room?

### Solution

16 bits need 28 GB, so it does not fit. 8 bits need 14 GB and leave about 8 GB for the cache and the program, which serves a moderate number of requests. 4 bits need 7 GB and leave about 15 GB, so many more or much longer requests fit. I would start with 8 bits, test quality for both, and take 4 bits if the loss on my cases is acceptable and I need the capacity.

### Key points

- Memory for weights is parameters times bytes, and the KV cache comes on top for each token of each request.
- Quantization saves memory and speeds up generation. 8 bits are nearly free, and 4 bits must be tested.
- Continuous batching, a paged cache and shared prefixes make a server efficient.
- Larger batches raise throughput and also delay, so set goals before you measure.
- Own machines pay off with steady load, strict data rules or special models.

### Questions

Question: How do you estimate whether a model fits on a graphics card?
Answer: Parameters times bytes per weight gives the weights, for example 8 billion times 2 bytes is 16 GB. Then I add the KV cache: two times layers, key-value heads, head size and bytes, for each token of all parallel requests. Some room is needed for the program as well.

Question: What is quantization, and what does it cost?
Answer: Weights are stored with fewer bits and a shared scale, for example 4 instead of 16. This saves memory and speeds up generation, because less memory is read per token. It adds rounding errors, so quality can fall slightly, and I check it on my own cases.

Question: What is continuous batching?
Answer: The server adds new requests to the running batch and removes finished ones after each token. Short answers do not wait for long ones, and the card stays busy. Throughput rises a lot compared with fixed batches.

Question: When does it make sense to host a model yourself?
Answer: When data must not leave the network, when I need a fixed version or own adapters, or when the load is high and steady enough to keep the machines busy. For small or uneven load a service is cheaper and much less work.
