---
title: The basics
level: basic
---

## Tokens and the context window
A large language model reads and writes text in tokens, which are short pieces of text: a common word may be one token, a rare one several. The model produces its answer one token at a time, each chosen from what came before. The context window is the most tokens it can handle in one request, counting instructions, documents, chat history and usually the answer too. The model keeps nothing between requests, so a chat app sends the history again every time. When the history grows too long, you must cut or summarize it. Even inside the limit, a long context costs more and important details can be missed.

```python
def trim(history, limit):
    kept, used = [], 0
    for tokens, text in reversed(history):
        if used + tokens > limit:
            break
        kept.append(text)
        used += tokens
    return list(reversed(kept)), used


history = [(40, "hello"), (120, "long question"), (60, "answer"), (30, "follow-up")]
print(trim(history, 100))
```

Output:
```text
(['answer', 'follow-up'], 90)
```

### Key points

- The model keeps nothing between requests and only sees the history the app sends.

### Questions

Question: A chat feature seems to forget what the user said long ago. Why might that happen?
Answer: The model keeps nothing between requests and only sees the history the app sends. If the app cuts old messages to fit the context window, those details are gone unless they were summarized or stored.

## Writing a clear prompt
A prompt is the text you send to the model. Good prompts read like a brief for a new colleague. Say what the task is, who the reader is, what the limits are and what the output should look like. Add a few examples when the format or judgment is hard to describe. Give the model a way out, such as "answer unknown if the text does not say", because otherwise it tends to produce something that sounds right. Keep fixed instructions apart from user data with clear markers. Store prompts in version control and test them, because a small change in wording can change results.

```python
PROMPT = """Classify the support message.
Use one label: billing, bug, other.
If you cannot tell, use other.

Example: "I was charged twice" -> billing
Example: "The page is blank" -> bug

<message>
{message}
</message>
Reply with the label only."""

print(PROMPT.format(message="My invoice is wrong").splitlines()[-3])
```

Output:
```text
My invoice is wrong
```

### Key points

- Without a way out, the model tends to give an answer that sounds right even when it has no basis.

### Questions

Question: Why should a prompt tell the model what to do when the answer is not in the text?
Answer: Without a way out, the model tends to give an answer that sounds right even when it has no basis. Allowing an answer such as unknown makes gaps visible, so your code can handle them.

## Structured output you can check
When code reads the answer, ask for a fixed shape such as JSON with named fields. Many model services can force the output to follow a schema, which is more reliable than asking politely in the prompt. But a valid shape does not mean true content: the amount can be a number and still be wrong. So parse the answer, check types and allowed values, and check facts against your own data where you can. Decide what happens on failure. Common choices are one retry that includes the error message, and then a person or a safe default.

```python
import json


def read_ticket(text):
    data = json.loads(text)
    if data.get("label") not in {"billing", "bug", "other"}:
        raise ValueError(f"unknown label {data.get('label')!r}")
    return data


for reply in ('{"label": "bug"}', '{"label": "angry"}', "Sure! It is a bug."):
    try:
        print("ok", read_ticket(reply)["label"])
    except json.JSONDecodeError:
        print("not JSON")
    except ValueError as error:
        print(error)
```

Output:
```text
ok bug
unknown label 'angry'
not JSON
```

### Key points

- The schema only guarantees the shape.

### Questions

Question: The model's output always matches your JSON schema. Why do you still need checks?
Answer: The schema only guarantees the shape. The values can still be wrong or invented, so compare them with your own data and rules before you act on them.
