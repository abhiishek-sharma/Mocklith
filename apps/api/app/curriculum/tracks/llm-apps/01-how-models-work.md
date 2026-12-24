---
title: How language models work
level: basic
---

## What a language model does
A **language model** has one job. It gets a piece of text and says which pieces of text are likely to come next. A chat answer, a summary and a program are all made this way: the model picks a likely next piece, adds it to the text, and starts again with the longer text. If you keep this picture in mind, most of the strange behavior of these systems makes sense.

### Predicting the next word

You can build a tiny language model by counting. For each word in some training text, count which words follow it.

```python
from collections import Counter, defaultdict

text = (
    "the order was sent today . the order was lost . "
    "the refund was sent today . the order was sent late ."
)
words = text.split()
following = defaultdict(Counter)
for word, after in zip(words, words[1:]):
    following[word][after] += 1

for word in ("the", "was", "sent"):
    counts = following[word]
    total = sum(counts.values())
    print(word, {w: round(n / total, 2) for w, n in counts.most_common()})

word, answer = "the", ["the"]
while word != ".":
    word = following[word].most_common(1)[0][0]
    answer.append(word)
print(" ".join(answer))
```

Output:
```text
the {'order': 0.75, 'refund': 0.25}
was {'sent': 0.75, 'lost': 0.25}
sent {'today': 0.67, 'late': 0.33}
the order was sent today .
```

The model has no list of facts. It has probabilities. It "knows" that orders are usually sent, because its text said so more often. The last line was never planned as a sentence. It is the result of one choice after another.

A **large language model**, or LLM, does the same with two big differences. It looks at thousands of earlier words and not only at the last one. And the probabilities come from a neural network with billions of adjustable numbers, called **parameters** or **weights**, instead of from a table of counts.

### How a large model is made

1. **Pretraining.** The network reads a huge amount of text and is corrected each time its guess for the next piece is poor. This takes many computers and weeks or months. The result continues text well, but it does not reliably answer questions. Given a question, it may just write more questions.
2. **Instruction tuning.** The model is trained further on examples of a request with a good answer. Now it behaves like an assistant.
3. **Preference tuning.** People, or other models, compare answers, and the model is adjusted toward the preferred ones. This shapes tone, helpfulness and what it refuses.

After that the weights are fixed. When you use the model, which is called **inference**, it does not learn from your messages. A provider may collect chats to train a later model, but the one you call today does not change.

### Why it states things that are false

A wrong statement that sounds right is called a **hallucination**. It is not a rare fault in the program. The model was trained to produce likely text, and a false sentence can be very likely text. Ask for the opening hours of a small shop, and "9 am to 6 pm" is a likely continuation whether or not it is true.

Three limits follow from the way it is made:

- **Old knowledge.** It saw nothing that was written after its training data was collected.
- **No private knowledge.** It has not seen your orders, your handbook or your customers.
- **No source.** It usually cannot tell you where a statement came from. If you ask, it can invent a source.

The cure is not to hope for a better model. You put the needed facts into the text that the model reads, and you check what comes out. Most of this course is about these two things.

### When to use one, and when not

| Task | Good fit? | Why |
|---|---|---|
| Sort messages by topic, summarize, translate, rewrite | yes | language in, language out |
| Pull fields out of messy letters | yes, with checks | rules break on free text |
| Answer from your own documents | yes, with retrieval | the facts are in the prompt |
| Add up an invoice | no | ordinary code is exact and cheap |
| Look up a customer's balance | no | a database query is right every time |
| Decide alone about a loan or a diagnosis | no | errors are costly and hard to explain |

A good rule: use ordinary code for everything that has an exact rule, and the model for the part that needs language. In a real product, the model call is often a small part, and the code around it does most of the work.

> Start with the simplest version that could work: one prompt and one call. Add search, tools or several steps only when tests show that you need them.

### The parts of an LLM application

A feature on a language model usually has these parts: your interface, code that builds the text for the model (the **prompt**), perhaps a search that finds facts for it, the call to the model, checks on the answer, and logs to see what happened. The model itself is either a service that you call over the network or a model with public weights that you run on your own machines.

### Key points

- A language model predicts the next piece of text, again and again.
- It is made by pretraining, then instruction tuning, then preference tuning, and its weights do not change while you use it.
- It can state false things in a confident tone, because it was trained for likely text and not for truth.
- Give it the facts in the prompt, check its output, and use ordinary code where an exact rule exists.

### Questions

Question: Explain in simple words how a large language model produces an answer.
Answer: It takes the text so far, computes a probability for each possible next piece, picks one, adds it to the text and repeats until it picks a stop signal. There is no separate step where it looks up facts or plans the full answer, unless the application adds one.

Question: Why do language models hallucinate, and can you switch it off?
Answer: They are trained to produce likely text, and false text can be likely. You cannot switch it off, but you can reduce it by giving the facts in the prompt, allowing the answer "I do not know", asking for sources that your code can check, and testing on real cases.

Question: What is the difference between a pretrained base model and an instruction-tuned model?
Answer: A base model only continues text, so a question may be followed by more questions. An instruction-tuned model was trained further on requests with good answers, and usually on preferences, so it follows instructions. Applications almost always use the second kind.

Question: A colleague wants to use a language model to compute the total of each invoice. What do you say?
Answer: Let the model read the free text and return the line items as data, and let ordinary code do the sum. Arithmetic has an exact rule, so code is right every time, faster and cheaper, and it can also check the total that is printed on the invoice.

## Tokens and how text is split
A neural network works with numbers, not letters. So text is first cut into pieces from a fixed list, and each piece has a number. These pieces are called **tokens**. You meet them everywhere: limits, bills and speed are all counted in tokens. They also explain odd failures, such as a model that miscounts the letters in a word.

### Why not words or letters

With whole words, the list would need every name, typing error and word form in every language, and a new word would have no number. With single letters, the list is small, but each text becomes very long, and long input costs time. Tokens are the middle way: common words are one token, and rare words are built from several parts.

### How the list is made

The usual method is called **byte pair encoding**, or BPE. You start with single characters, find the pair of neighbors that occurs most often in the training text, and join it into a new token. Then you repeat until the list has the size you want, often between 30,000 and a few hundred thousand tokens.

```python
from collections import Counter


def merge(parts, pair):
    joined, i = [], 0
    while i < len(parts):
        if tuple(parts[i : i + 2]) == pair:
            joined.append(parts[i] + parts[i + 1])
            i += 2
        else:
            joined.append(parts[i])
            i += 1
    return joined


words = {"low": 5, "lower": 2, "newest": 6, "widest": 3}
split = {word: list(word) for word in words}
rules = []
for _ in range(5):
    pairs = Counter()
    for word, parts in split.items():
        for pair in zip(parts, parts[1:]):
            pairs[pair] += words[word]
    best = max(pairs, key=pairs.get)
    rules.append(best)
    split = {word: merge(parts, best) for word, parts in split.items()}

print(rules)
print(split["newest"], split["lower"])
parts = list("lowest")
for rule in rules:
    parts = merge(parts, rule)
print("new word:", parts)
```

Output:
```text
[('e', 's'), ('es', 't'), ('l', 'o'), ('lo', 'w'), ('n', 'e')]
['ne', 'w', 'est'] ['low', 'e', 'r']
new word: ['low', 'est']
```

The number after each word says how often it occurs. The word "lowest" was not in the training text, but it can still be written with known parts. Nothing is ever unknown, because in the worst case the method falls back to single characters. Real systems start from bytes, so any text in any script can be written.

### Counting tokens

For English, a token is about four characters on average, or three quarters of a word. This is only a rough guide. Other languages, program code, long numbers and rare names need more tokens for the same length. Two different models usually have different token lists, so the same text has different counts.

For a rough plan, the guess is enough. When you must stay under a limit, count with the tokenizer that belongs to your model, or use the token counts that the service returns with each answer.

```python
def rough_tokens(text):
    return max(1, round(len(text) / 4))


page = "word " * 500
print(rough_tokens(page), "tokens for one page of 500 short words")
print(rough_tokens(page) * 40, "tokens for a report of 40 pages")
```

Output:
```text
625 tokens for one page of 500 short words
25000 tokens for a report of 40 pages
```

### What tokens explain

- **Letters are hidden.** The model sees the number of a token, not its spelling. Questions such as "how many r are in this word" or "write it backwards" are hard for it, although they are easy for a one-line program.
- **Numbers are cut in odd places.** A number with eight digits may become three tokens. This is one reason why long arithmetic goes wrong.
- **Spaces count.** In most lists, "word" and " word" with a space in front are different tokens. So a prompt that ends with a space can give worse results.
- **Languages differ in cost.** If a language needs twice as many tokens for the same meaning, each request costs more and less text fits.
- **Structure costs too.** Deeply nested JSON with long field names uses many tokens for brackets, quotes and names.

### Special tokens

Some tokens do not stand for text. One marks the end of the answer, and when the model produces it, the generation stops. Others mark where a system message, a user message or an answer begins. The chat format that you send is turned into one long row of tokens with these marks, following the model's **chat template**. If you run a model yourself, use its own template. A wrong one gives poor answers without any error message.

> Never build that row by hand from user input. A user could type the text of a special mark. Good libraries treat such text as plain characters.

### Exercise

A support app sends a fixed instruction of 1,200 characters, the last 10 messages with about 300 characters each, and a help article of 8,000 characters. Estimate the tokens per request with the rule of four characters. Which part would you shorten first?

### Solution

```python
parts = {"instruction": 1200, "messages": 10 * 300, "article": 8000}
for name, characters in parts.items():
    print(name, characters // 4)
print("total", sum(parts.values()) // 4)
```

Output:
```text
instruction 300
messages 750
article 2000
total 3050
```

The article is two thirds of the request. It is better to send only the paragraphs that matter for the question than to cut the messages, which are smaller and hold the user's own words.

### Key points

- Tokens are pieces from a fixed list. Common words are one token, and rare words are several.
- Byte pair encoding builds the list by joining the most frequent neighbors again and again.
- Four characters per token is a rough guess for English, and other languages and code need more.
- Limits, cost and speed are counted in tokens, so count with the tokenizer of your model.

### Questions

Question: What is a token, and why do models not simply use words?
Answer: A token is a piece of text from a fixed list, often a word or a part of a word. Whole words would need an endless list, and new words would have no entry. Parts of words keep the list limited and can still write any text.

Question: Why is a language model bad at counting the letters in a word?
Answer: It does not see letters. It sees the numbers of the tokens, and one token can cover several letters. For letter tasks, let the model call a small function instead.

Question: Your app works in English, but in another language requests are more expensive and cut off earlier. Why?
Answer: The tokenizer probably needs more tokens for the same text in that language. So the bill is higher, less fits in the context window, and a limit on output tokens is reached earlier. I would measure token counts per language and set limits accordingly.

Question: How does byte pair encoding handle a word it has never seen?
Answer: It applies its joining rules to the characters or bytes of the word, so the word becomes several known parts. In the worst case each byte is one token, so nothing is unknown.

## Attention and the transformer
The word "it" in "The box did not fit in the bag because it was too big" means the box. To continue such a text well, the model must connect words that stand far apart. The mechanism for this is called **attention**, and the network built on it is the **transformer**. You will not write one at work, but interviews ask about it, and it explains the speed and cost of these models.

### From tokens to vectors

Each token number is replaced by a list of numbers, a **vector**, that was learned in training. At first, the vector for "it" is the same in every sentence. The transformer then changes it step by step, so that it holds what "it" means here.

### Query, key and value

For each token, the network computes three vectors:

- the **query**: what am I looking for?
- the **key**: what do I offer?
- the **value**: what do I pass on if I am chosen?

A token compares its query with the keys of all tokens by the **dot product**: multiply number by number and add up. A large result means a good match. The results are turned into weights that add up to 1, by a function called **softmax**. The new vector is the sum of all values, each multiplied by its weight.

```python
import numpy as np


def softmax(x):
    e = np.exp(x - x.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)


tokens = ["box", "bag", "it"]
query = np.array([[1.0, 0.0], [0.0, 1.0], [2.0, 0.5]])
key = np.array([[2.0, 0.0], [0.0, 2.0], [0.5, 0.5]])
value = np.array([[10.0, 0.0], [0.0, 10.0], [1.0, 1.0]])

scores = query @ key.T / np.sqrt(key.shape[1])
later = np.triu(np.ones((3, 3), dtype=bool), k=1)
scores[later] = -np.inf
weights = softmax(scores)
for name, row in zip(tokens, weights.round(2)):
    print(f"{name:4}", row)
print("new vector for it:", (weights @ value)[2].round(2))
```

Output:
```text
box  [1. 0. 0.]
bag  [0.2 0.8 0. ]
it   [0.79 0.09 0.11]
new vector for it: [8.03 1.06]
```

Read the last row: "it" takes most of its new meaning from "box". The numbers here were chosen by hand. In a real model they come from learned weights.

Two details in the code matter:

- **Division by the root of the size.** Long vectors give large dot products, and then softmax puts nearly all weight on one token, which makes training hard. The division keeps the scores in a useful range.
- **The mask.** `np.triu` marks the places above the diagonal, and they are set to minus infinity, so their weight becomes 0. A token may look only at itself and at earlier tokens. This is **causal** attention. It is needed because the model learns to predict the next token, and it must not see the answer.

### The whole block

One attention step can follow only one kind of relation. So a layer has many of them side by side, each with its own learned numbers. This is **multi-head attention**. After it comes a small ordinary network that treats each token alone. Each of the two parts adds its result to its input, which is called a **residual connection**, and the numbers are scaled by a **normalization** step. Both keep training stable. A model stacks dozens of such blocks. At the end, the vector of the last token is turned into one score for each token of the list, and these scores decide the next token.

Attention alone does not know the order of tokens, so "dog bites man" and "man bites dog" would look alike. The model therefore adds **position information**. Many current models rotate the query and key vectors by an angle that depends on the position (rotary embeddings), so that the match depends on the distance between two tokens.

### What this means for cost

Each token looks at all earlier tokens. For twice as many tokens, the attention work is about four times as large. This is why long inputs are slow, and why much research tries to make attention cheaper.

An answer is produced token by token, and each new token needs the keys and values of all earlier ones. Computing them again every time would be a waste, so servers store them. This store is the **KV cache**. It needs a lot of memory, and it is why generation has two phases:

| Phase | What happens | Limited by |
|---|---|---|
| Reading the input (prefill) | all input tokens at once | computing power |
| Writing the answer (decode) | one token after another | memory speed |

So the time until the first token depends on the length of the input, and the time after that depends on the length of the answer.

### Other forms of transformer

Models for chat use only the part shown here, the **decoder**. An **encoder** has no causal mask, so each token sees the whole text in both directions. It cannot write text well, but it is good at understanding it. Many embedding and classification models are encoders. Some models are a **mixture of experts**: each token passes through only a few of many small networks, so the model can have many weights without using all of them for each token.

### Key points

- Attention lets each token take information from other tokens, weighted by how well its query fits their keys.
- The causal mask hides later tokens, because the model learns to predict them.
- Several heads follow several relations, and position information adds the order.
- Attention work grows with the square of the length, and the KV cache saves repeated work at the price of memory.

### Questions

Question: Explain query, key and value in attention.
Answer: Each token gets three vectors. The query says what the token looks for, the key says what a token offers, and the value is what it passes on. The dot products of a query with all keys become weights through softmax, and the result is the weighted sum of the values.

Question: Why are the scores divided by the square root of the key size?
Answer: Dot products of long vectors get large, and softmax would then give almost all weight to one token, with tiny gradients in training. The division keeps the scores in a range where learning works.

Question: What is the difference between an encoder and a decoder model?
Answer: In an encoder, each token sees the whole text in both directions, which suits embeddings and classification. A decoder uses a causal mask, so each token sees only earlier ones, which allows it to generate text step by step.

Question: What is the KV cache, and what does it cost?
Answer: It stores the keys and values of earlier tokens, so that each new token needs only its own computation. It costs memory that grows with the length of the text and the number of parallel requests, and this memory often limits how many users one machine can serve.

Question: Why does the time to the first token grow with the prompt, but the speed afterwards much less?
Answer: Before the first token, the model must process the whole input. After that, the cache holds this work, and each step handles one new token. The later steps do get somewhat slower with a long text, because the new token still attends to everything before it.

## Sampling: temperature, top-k and top-p
The network does not return a word. It returns a score for each token in its list. Something must then choose one. This choice is called **sampling**, and you control it with a few settings. They decide whether the answer is steady or varied, and wrong values are a common cause of strange output.

### From scores to probabilities

The raw scores are called **logits**. Softmax turns them into probabilities. Before that, they are divided by a number called the **temperature**.

```python
from math import exp


def probabilities(logits, temperature):
    scaled = [value / temperature for value in logits.values()]
    top = max(scaled)
    powers = [exp(value - top) for value in scaled]
    return {t: p / sum(powers) for t, p in zip(logits, powers)}


logits = {"sent": 4.0, "shipped": 3.5, "lost": 2.0, "purple": -1.0}
for temperature in (0.2, 1.0, 2.0):
    result = probabilities(logits, temperature)
    print(temperature, {t: round(p, 3) for t, p in result.items()})
```

Output:
```text
0.2 {'sent': 0.924, 'shipped': 0.076, 'lost': 0.0, 'purple': 0.0}
1.0 {'sent': 0.572, 'shipped': 0.347, 'lost': 0.077, 'purple': 0.004}
2.0 {'sent': 0.449, 'shipped': 0.349, 'lost': 0.165, 'purple': 0.037}
```

A low temperature makes large differences larger, so the best token nearly always wins. A high one makes the choices more equal, and even "purple" gets a chance. At temperature 0, division is not possible, so services treat it as "always take the most likely token". This is **greedy** decoding.

### Cutting off the tail

A list has perhaps 100,000 tokens. Each unlikely one has a tiny probability, but together they have a real share. If one of them is chosen, the sentence goes wrong, and the model then continues from the wrong word. Two settings remove the tail:

- **Top-k** keeps the `k` most likely tokens.
- **Top-p**, also called nucleus sampling, keeps the smallest group of top tokens whose probabilities add up to at least `p`. When the model is sure, this may be one token. When many continuations are fine, it may be hundreds. This is why top-p fits better than a fixed number.

```python
import random


def keep_top_p(probs, p):
    kept, total = {}, 0.0
    for token, value in sorted(probs.items(), key=lambda x: -x[1]):
        kept[token] = value
        total += value
        if total >= p:
            break
    return {token: value / total for token, value in kept.items()}


sure = {"Paris": 0.95, "Lyon": 0.03, "Rome": 0.02}
open_end = {"red": 0.3, "blue": 0.3, "green": 0.25, "grey": 0.1, "seven": 0.05}
print(keep_top_p(sure, 0.9))
print({t: round(v, 2) for t, v in keep_top_p(open_end, 0.9).items()})

rng = random.Random(1)
kept = keep_top_p(open_end, 0.9)
print(rng.choices(list(kept), weights=list(kept.values()), k=6))
```

Output:
```text
{'Paris': 1.0}
{'red': 0.32, 'blue': 0.32, 'green': 0.26, 'grey': 0.11}
['red', 'green', 'green', 'red', 'blue', 'blue']
```

After the cut, the rest is scaled so that it adds up to 1 again, and then one token is drawn by chance.

### Which values to use

| Task | Setting | Reason |
|---|---|---|
| Classify, extract, call tools | temperature 0 or near it | there is one right answer |
| Answer from documents | low, for example 0 to 0.3 | stay close to the source |
| Write marketing text, find ideas | 0.7 to 1 | variety is wanted |

Change temperature or top-p, not both, or you will not know which one had the effect. Some models, above all those that reason before they answer, ignore these settings or accept only fixed values, so check the documentation of the one you use.

### Other settings

- **Maximum output tokens** is a hard cut. The answer stops in the middle of a sentence or of a JSON object when the limit is reached. It does not make the model write shorter. Ask for a short answer in the prompt, and use the limit as a safety net.
- **Stop sequences** end the answer when a given text appears, for example a line with three dashes.
- **Repetition penalties** lower the scores of tokens that were already used. They help against loops, but they also punish words that must repeat, for example in code.
- A **seed** makes the random choice repeatable where the service offers it.

### Temperature 0 is not a guarantee

People expect the same answer for the same prompt at temperature 0. Often it is the same, but not always. Computers add small rounding errors that depend on the order of the additions, and the order can change with the other requests that are processed in the same batch. If two tokens are almost equally likely, a tiny difference flips the choice, and everything after it changes. The provider may also change the system behind the name.

So do not write tests that compare full sentences. Check the properties that matter: the label, the number, the fields, the source. And if you need the same answer for the same input, store the answer.

> A low temperature makes answers steadier, not more correct. If the most likely answer is false, you get the false answer every time.

### Exercise

A model extracts invoice numbers with temperature 1. In 3 of 100 runs on the same invoice the number is wrong. What do you change, and what do you add?

### Solution

Set the temperature to 0, since there is one right answer and variety has no value here. Then add checks in code, because a steady model can be steadily wrong: the number must match the known pattern, and it must occur in the text of the invoice. If a check fails, send the case to a person.

### Key points

- Temperature divides the scores: low means steady, high means varied.
- Top-p keeps the smallest group of tokens that reaches a given share, so it adapts to how sure the model is.
- The output limit cuts the text. It does not make the model brief.
- Temperature 0 is steady but not a promise of identical answers, and it does not make answers true.

### Questions

Question: What does temperature do, technically?
Answer: The logits are divided by the temperature before softmax. A value below 1 sharpens the distribution, so the most likely token wins more often, and a value above 1 flattens it. Zero is treated as always taking the most likely token.

Question: What is the difference between top-k and top-p?
Answer: Top-k keeps a fixed number of tokens. Top-p keeps as many as are needed to reach a share such as 0.9, so it keeps few when the model is sure and many when it is not. Both cut the long tail of unlikely tokens.

Question: Your extraction service returns broken JSON now and then, always for long documents. What do you suspect first?
Answer: The answer probably hit the limit for output tokens and was cut. I check the stop reason that the service returns, raise the limit or split the document, and treat a cut answer as an error instead of parsing it.

Question: You set the temperature to 0, and a test that compares the full answer still fails sometimes. Why?
Answer: Temperature 0 does not guarantee identical output, because rounding in parallel hardware can flip a close choice, and the service can change. The test should check properties, such as the label or the fields, and not the whole text.
