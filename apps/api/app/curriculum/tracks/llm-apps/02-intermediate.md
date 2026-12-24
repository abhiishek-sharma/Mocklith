---
title: Going further
level: intermediate
---

## Embeddings turn meaning into numbers
An embedding model turns a piece of text into a list of numbers, called a vector. Texts with similar meaning get vectors that point in similar directions, so you can find related text even when no words match. Cosine similarity is a common way to compare: 1 means the same direction, and a value near 0 means little relation. Embeddings power search, grouping and duplicate detection. Vectors from two different models cannot be compared, so changing the model means embedding everything again. They are weak at exact things such as product codes and rare names, and often place a sentence close to its opposite.

```python
from math import sqrt


def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (sqrt(sum(x * x for x in a)) * sqrt(sum(y * y for y in b)))


refund = [0.9, 0.1, 0.0]
money_back = [0.8, 0.2, 0.1]
weather = [0.0, 0.1, 0.9]
print(round(cosine(refund, money_back), 2))
print(round(cosine(refund, weather), 2))
```

Output:
```text
0.98
0.01
```

### Key points

- Embeddings capture general meaning, not exact strings, so a code has no strong match.

### Questions

Question: Your search uses only embeddings, and users who type an exact order code get poor results. Why, and what helps?
Answer: Embeddings capture general meaning, not exact strings, so a code has no strong match. Add keyword search and combine both result lists.

## Retrieval before generation
A model knows only its training data and what you put in the prompt. Retrieval augmented generation finds relevant text first and adds it to the prompt, so answers can use private or recent facts and point to a source. You split documents into chunks, index them, fetch the best few for a question and ask the model to answer from them. Small chunks lose context, and large ones bring in noise. Splitting along headings and overlapping a little usually helps. When an answer is wrong, check first whether the right chunk was retrieved. If it was not, no change to the prompt can fix it.

```python
def chunk(words, size, overlap):
    step = size - overlap
    return [words[i : i + size] for i in range(0, max(len(words) - overlap, 1), step)]


text = "refunds take five days after we receive the returned item".split()
for part in chunk(text, size=5, overlap=2):
    print(" ".join(part))
```

Output:
```text
refunds take five days after
days after we receive the
receive the returned item
```

### Key points

- Check whether the retrieved chunks contained the correct fact.

### Questions

Question: A question answering system gives a wrong answer. What do you check first, and why?
Answer: Check whether the retrieved chunks contained the correct fact. If not, the problem is in chunking or search, and prompt changes will not help. If they did, look at the prompt or the model.

## Letting the model use tools
With tool use, you describe functions to the model: a name, a purpose and the arguments. The model does not run anything. It replies with the name of a tool and arguments, your code runs the function, and you send back the result so the model can continue. This gives it fresh data, exact arithmetic and the power to act. Clear descriptions matter, because the model chooses from them. Treat the arguments as untrusted input: validate them, check that this user may do the action, and ask a person before anything that spends money or deletes data. Also limit the number of rounds, or a confused model can loop.

```python
ORDERS = {"A17": {"owner": "mina", "status": "shipped"}}


def order_status(user, order_id):
    order = ORDERS.get(order_id)
    if order is None or order["owner"] != user:
        return {"error": "order not found"}
    return {"status": order["status"]}


call = {"tool": "order_status", "arguments": {"order_id": "A17"}}
print(order_status("mina", **call["arguments"]))
print(order_status("omar", **call["arguments"]))
```

Output:
```text
{'status': 'shipped'}
{'error': 'order not found'}
```

### Key points

- The model only proposes a call, and its arguments can be wrong or shaped by a hostile user or document.

### Questions

Question: Why must your code check permissions when the model asks to call a tool?
Answer: The model only proposes a call, and its arguments can be wrong or shaped by a hostile user or document. Your code runs the action, so it must check who the real user is and what that user may do.
