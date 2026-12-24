---
title: Tools, agents and memory
level: intermediate
---

## Tool calling
A model cannot look up an order, send a mail or read the clock. It can only write text. With **tool calling**, also called function calling, it writes a request such as "run `order_status` with order A17", your code runs the function, and the model gets the result as new text. This gives it fresh data, exact calculation and the power to act.

### The steps

1. You send the messages together with a list of tools. Each has a name, a description and a schema for its arguments.
2. The model answers with text, or with one or more **tool calls**: a name and arguments. The stop reason tells you which.
3. Your code checks the call and runs it.
4. You add the model's call and the result to the messages and send everything again.
5. The model answers the user, or calls the next tool.

The model never runs anything. It proposes, and your code decides. That is the most important sentence of this lesson.

```json
{
  "name": "order_status",
  "description": "Where is an order of this user? Not for payments.",
  "parameters": {
    "type": "object",
    "properties": {
      "order_id": {
        "type": "string",
        "description": "Letter and two digits, for example A17"
      }
    },
    "required": ["order_id"]
  }
}
```

### A complete round

```python
import json

ORDERS = {"A17": {"owner": "mina", "status": "sent on Monday"}}


def order_status(user, order_id):
    order = ORDERS.get(order_id)
    if order is None or order["owner"] != user:
        return {"error": "No such order. Ask the user for the number."}
    return {"status": order["status"]}


TOOLS = {"order_status": order_status}


def model(messages):
    """Stand-in: calls the tool once, then answers from its result."""
    last = messages[-1]
    if last["role"] == "tool":
        data = json.loads(last["content"])
        return {"text": data.get("status") or data["error"]}
    return {"call": {"name": "order_status", "arguments": {"order_id": "A17"}}}


def run_tool(user, call):
    if call["name"] not in TOOLS:
        return {"error": f"Unknown tool {call['name']}"}
    return TOOLS[call["name"]](user, **call["arguments"])


for user in ("mina", "omar"):
    messages = [{"role": "user", "content": "Where is A17?"}]
    reply = model(messages)
    result = run_tool(user, reply["call"])
    messages.append({"role": "assistant", "content": json.dumps(reply["call"])})
    messages.append({"role": "tool", "content": json.dumps(result)})
    print(user, "->", model(messages)["text"])
```

Output:
```text
mina -> sent on Monday
omar -> No such order. Ask the user for the number.
```

Look at where `user` comes from. It is passed by your code from the signed-in session. It is not an argument that the model fills in. If the model could choose the user, any visitor could ask for the orders of another person.

Errors are returned as text, and they say what to do next. The model can then correct itself. A raised exception would only end the program.

### Describe tools well

The model chooses only by name and description. Write them for somebody who has never seen your system:

- Say what the tool does, when to use it, and when **not**.
- Explain the format of each argument with an example.
- Offer few tools. With 5 clear ones the choice is easy. With 60 similar ones it goes wrong, and all descriptions cost tokens on each call.
- Build tools for a task, not one per database table. `find_open_invoices(customer)` is better than three small calls that the model must combine.
- Return only what is needed. A result with 10,000 rows fills the context. Return the first 20 with the total number, and offer a filter.

### Rules for safety

Treat every argument like the input of an unknown person. The model may be wrong, or a hostile text may have led it.

- **Check values** against the schema and your rules.
- **Check rights** of the real user in the tool itself.
- **Separate reading from writing.** Reading may run freely. Paying, deleting and sending should wait for the person's yes, with the exact values shown.
- **Make writing safe to repeat.** Give each action a unique key, so that a second try does not pay twice.
- **Never offer a tool that runs any command or any query**, unless it runs in an isolated place with minimal rights.

### Several calls at once

A model may ask for several tools in one answer, for example the weather in two cities. Run them in parallel if they only read, and return one result for each call, matched by the call's id. Every call needs a result, also when it failed. Otherwise most services reject the next request.

You can usually also force a certain tool, forbid all tools, or leave the choice to the model. Forcing a tool is useful for structured output.

### Shared tools

Many tools are useful for many applications. The **Model Context Protocol**, or MCP, is an open standard for this: a server offers tools and data, and any application that speaks the protocol can use them without its own connector. The rules above still hold. A foreign server's descriptions and results are untrusted text, so connect only servers that you trust, with the smallest rights.

### Exercise

Write the rule part of a tool `refund(user, order_id, cents, confirmed)`: the order must belong to the user, the amount must be positive and at most the price, and nothing is paid before the user has confirmed.

### Solution

```python
ORDERS = {"A17": {"owner": "mina", "price": 2500}}


def refund(user, order_id, cents, confirmed):
    order = ORDERS.get(order_id)
    if order is None or order["owner"] != user:
        return "error: no such order"
    if not 0 < cents <= order["price"]:
        return f"error: amount must be 1 to {order['price']} cents"
    if not confirmed:
        return f"ask the user: refund {cents} cents for {order_id}?"
    return "refunded"


print(refund("omar", "A17", 500, True))
print(refund("mina", "A17", 9900, True))
print(refund("mina", "A17", 500, False))
print(refund("mina", "A17", 500, True))
```

Output:
```text
error: no such order
error: amount must be 1 to 2500 cents
ask the user: refund 500 cents for A17?
refunded
```

`user` and `confirmed` must come from your application, for example from the session and a button. If the model could set `confirmed`, the check would be worthless.

### Key points

- The model only proposes a call. Your code checks it, runs it and sends back the result.
- Take the user and any confirmation from your application, never from the model's arguments.
- Clear descriptions, few tools and short results make the choice reliable.
- Return errors as text that says what to do next.

### Questions

Question: How does tool calling work?
Answer: The application sends the messages with descriptions of the tools. The model may answer with a tool name and arguments. The application checks and runs the call, adds the result to the messages and calls the model again. The model itself runs nothing.

Question: Why must the tool check permissions when the model already has instructions about them?
Answer: Instructions can be misread or overruled by hostile text, so they are no barrier. The arguments are only a proposal. The tool knows the real user from the session, so it is the right place to check what this user may see or do.

Question: The model often picks the wrong tool out of 40. What do you change?
Answer: I reduce the choice: join tools that belong together, remove unused ones, and offer only the group that fits the current task. Then I sharpen names and descriptions, above all when not to use a tool, and I measure the choice on test cases.

Question: What should a tool return when it fails?
Answer: A short text that names the problem and the next step, such as "date must be YYYY-MM-DD". The model can then repair its call. Internal details such as stack traces do not belong in it, because they cost tokens and can leak information.

## Agents and workflows
An **agent** is a model that works in a loop: it chooses a tool, looks at the result and decides what to do next, until the task is done. This is powerful and also hard to control. Often a fixed order of steps, a **workflow**, does the same job with fewer surprises. This lesson shows both, and how to choose.

### The loop

```python
def agent(model, tools, task, max_steps=5):
    notes = [f"task: {task}"]
    for step in range(1, max_steps + 1):
        move = model(notes)
        if "answer" in move:
            return move["answer"], step
        name, args = move["tool"], move.get("args", {})
        try:
            result = tools[name](**args)
        except Exception as error:
            result = f"error: {type(error).__name__}: {error}"
        notes.append(f"{name}({args}) -> {result}")
    return "stopped: too many steps", max_steps


STOCK = {"lamp": 0, "desk lamp": 4}
tools = {
    "stock": lambda item: STOCK[item],
    "names": lambda text: [n for n in STOCK if text in n],
}


def careful(notes):
    last = notes[-1]
    if last.startswith("task"):
        return {"tool": "stock", "args": {"item": "lamps"}}
    if "KeyError" in last:
        return {"tool": "names", "args": {"text": "lamp"}}
    if last.startswith("names"):
        return {"tool": "stock", "args": {"item": "desk lamp"}}
    return {"answer": "We have " + last.split("-> ")[1] + " desk lamps."}


print(agent(careful, tools, "Do we have lamps?"))
stuck = lambda notes: {"tool": "stock", "args": {"item": "lamps"}}
print(agent(stuck, tools, "Do we have lamps?"))
```

Output:
```text
('We have 4 desk lamps.', 4)
('stopped: too many steps', 5)
```

`careful` stands in for a model that reads the last result before it acts. This first agent made an error, read the message and found another way. No fixed program could have planned this in advance. The second one repeats the same failing call. Without `max_steps` it would run and cost money forever.

This loop of thinking, acting and looking at the result is often called **ReAct**, for reasoning and acting.

### What every loop needs

- A **limit** for steps, time and money, and a clear message when it is reached.
- **Detection of repeats**: the same call with the same arguments twice means that something is wrong.
- **Checks of the result** by code. For a program, run the tests. "Done" is a claim of the model and not a fact.
- **Questions to a person** before actions that cannot be undone, and when the agent is not sure.
- A **log** of each step with arguments and results. Without it you cannot explain a failure.

### Workflows

In a workflow, your code decides the steps, and the model fills in the parts that need language. Five patterns cover most needs:

| Pattern | How it works | Example |
|---|---|---|
| Chain | step after step, with checks between | draft, check, translate |
| Routing | a first call sorts, then special prompts | billing or technical question |
| Parallel | parts at the same time, then join | check a contract for ten risks |
| Orchestrator | one call plans, others do the parts | research with several sources |
| Judge and improve | one call writes, another criticizes, repeat | a translation of a poem |

### Which one to choose

Use the simplest thing that works:

1. One call with a good prompt.
2. One call with retrieval or a few tools.
3. A workflow with fixed steps, when the steps are known.
4. An agent, when the steps depend on what is found on the way, when the result can be checked, and when an error is not a disaster.

Finding a bug in a large program fits an agent: nobody knows the steps in advance, and the tests show success. Paying invoices fits a workflow: the steps are fixed, and an error is expensive.

Reliability is the main argument. If each step is right in 95 percent of the cases and errors are not repaired, 20 steps succeed together in only 36 percent. An agent works well only when it can notice and repair its errors.

### Several agents

One agent with a clear task is easier to build than a team. Several make sense when parts are independent and can run at the same time, when each needs other tools or rights, or when one context would get too full. The usual form is a leader that gives out tasks and gets back short results. A helper sees only what the leader tells it, so the task must say the goal, the limits and the form of the result. The costs are more tokens and more ways to misunderstand each other. Agents that write to the same file or make connected decisions at the same time get in each other's way.

### Long tasks

A task of many steps needs a state outside the conversation: a plan with done and open points, results in files, and saved checkpoints. Then the work can go on after a crash or a pause for a person's yes. The next lesson is about this kind of memory.

> Give an agent an isolated place to work, such as a container without access to the network and to production data, and rights that end when the task ends. Assume that sooner or later it will do something you did not expect.

### Exercise

For each task, choose one call, workflow or agent: (a) turn a product description into three languages, (b) find out why last night's import failed, using logs and code, (c) sort incoming mail and draft an answer for each kind.

### Solution

(a) One call per language, run in parallel. Nothing depends on what is found. (b) An agent with tools that only read: logs, code, database. The next step depends on what each log shows. A person decides about the repair. (c) A workflow with routing: the first call sorts, and each kind has its own prompt and its own data. A person sends the drafts.

### Key points

- An agent chooses its own next step in a loop. In a workflow, your code fixes the steps.
- Start with the simplest design, and use agents only for open tasks with a result that can be checked.
- Every loop needs limits, a log, detection of repeats and a person's yes for risky actions.
- Several agents help with independent parts and cost more tokens and coordination.

### Questions

Question: What is the difference between a workflow and an agent?
Answer: In a workflow the program fixes the order of the steps, and the model fills in single parts. An agent decides itself which tool to use next and when it is done. Workflows are easier to test and predict, and agents are more flexible.

Question: How do you keep an agent from running forever?
Answer: I set limits for steps, time and cost, detect repeated identical calls, and return errors that show a way forward. When a limit is reached, the agent stops with a clear message and its state is saved, so that a person can look at it.

Question: A manager wants an agent that pays supplier invoices. What do you recommend?
Answer: A workflow. The steps are known: read the invoice, compare it with the order, check the amount, ask for approval, pay. The model only reads the document. Code checks the values, and a person approves, because a wrong payment is hard to undo.

Question: When are several agents better than one?
Answer: When the work has independent parts that can run at the same time, needs separate rights or tools, or would overfill one context. For connected decisions one agent is better, because each helper sees only a part and the results may contradict each other.

## Memory and managing the context
A model remembers nothing between calls, and the context window is limited. Still, users expect an assistant to know what was said an hour ago and which language they prefer. **Memory** is what your application builds around the model for this. The art is to put the right things into the prompt, not all things. People call this **context engineering**.

### Two kinds of memory

- **Short-term memory** is the current conversation: messages and tool results.
- **Long-term memory** lasts longer than one conversation: preferences, facts about a project, earlier decisions. It lives in a database, and your code loads the useful part.

### Keep a conversation inside the window

You already know the first method: drop the oldest turns. Two others keep more.

**Clear old tool results.** A search result with 5,000 tokens was needed for one step. Later it is enough to know that the search was done and what it showed. Replace it by a short line. This often saves the most, because tool results are larger than messages.

**Summarize.** When the history passes a limit, let the model write a summary of the older part and keep the newest turns word for word. Say in the prompt what must survive: names, numbers, decisions, open questions.

```python
def compact(messages, summarize, limit, keep=2):
    size = sum(len(m.split()) for m in messages)
    if size <= limit:
        return messages
    old, new = messages[:-keep], messages[-keep:]
    return ["summary: " + summarize(old), *new]


def summarize(messages):
    """Stand-in: keeps only the sentences with facts."""
    facts = [m for m in messages if any(c.isdigit() for c in m)]
    return " / ".join(facts)


chat = [
    "user: hello there, nice to meet you",
    "user: my order is A17 and it is broken",
    "bot: I am sorry to hear that",
    "user: I want a new one, not the money",
    "user: what happens next?",
    "bot: we send a label by mail",
    "user: which address do you have?",
]
for line in compact(chat, summarize, limit=25):
    print(line)
```

Output:
```text
summary: user: my order is A17 and it is broken
bot: we send a label by mail
user: which address do you have?
```

Look closely at the result. The order number survived, but "I want a new one, not the money" is gone. Every summary loses something, and the assistant would now perhaps offer a refund. So test summaries with exactly such cases, and keep the original in your database, where a tool can find it again.

### Long-term memory

A good design has three steps:

1. **Write.** After a conversation, or when the user says "remember", pull out facts that will be useful later. "Prefers invoices as PDF" is one. "Is in a hurry today" is not.
2. **Store.** One entry per fact, with the user, the date and the source. If a new fact contradicts an old one, replace it. Otherwise the memory holds both "lives in Oslo" and "lives in Rome".
3. **Read.** Load a few basic facts each time, and search the rest by the current question, as in retrieval.

```python
class Memory:
    def __init__(self):
        self.facts = {}

    def save(self, user, key, value, day):
        self.facts[(user, key)] = (value, day)

    def forget(self, user):
        self.facts = {k: v for k, v in self.facts.items() if k[0] != user}

    def about(self, user):
        return {key: v for (name, key), (v, _) in self.facts.items()
                if name == user}


memory = Memory()
memory.save("mina", "city", "Oslo", day=1)
memory.save("mina", "language", "English", day=1)
memory.save("omar", "city", "Cairo", day=2)
memory.save("mina", "city", "Rome", day=9)
print(memory.about("mina"))
memory.forget("mina")
print(memory.about("mina"), memory.about("omar"))
```

Output:
```text
{'city': 'Rome', 'language': 'English'}
{} {'city': 'Cairo'}
```

A key such as `city` makes the new value replace the old one. The user is part of each key, so facts can never move from one person to another. `forget` is needed because people have a right to deletion in many countries.

### Risks of memory

- **Wrong facts stay.** If a mistake is saved, it returns in every conversation. Let users see and correct what is stored.
- **Hostile text can be saved.** If a web page can make the assistant "remember" an instruction, it works again next week. Save facts only from the user's own messages, and check them.
- **Private data.** Store little, never passwords or health details without need, and set an end date.

### Notes for long tasks

An agent that works for an hour should write its plan and results into a file or a table, not keep them only in the conversation. After a summary or a restart, it reads the file and continues. Helpers with their own context are another way: they read a lot and return a short report, so the main conversation stays small.

### What belongs in the context

Before each call, ask for each piece: does the model need this for the **next** step? A useful order is: fixed instructions, facts about the user, retrieved documents, summary, latest messages. Print the finished prompt from time to time and read it. You will find doubled documents, old errors and rules that no longer apply.

### Exercise

A travel assistant should remember things across conversations. Decide for each whether to store it: (a) "I am vegetarian", (b) "book the 9 o'clock train tomorrow", (c) the card number that the user typed, (d) "I hate window seats".

### Solution

Store (d), because it is useful for every later trip. Store (a) if the user agrees, because it helps with meals, but food habits can point to health or religion, so the user should see it and be able to delete it. (b) belongs to the current task and is useless next week. (c) must not be stored, and the app should remove it from logs too. Payment belongs in a payment service.

### Key points

- Memory is built by the application. The model only sees what is put in the prompt.
- Clear old tool results first, then summarize, and keep the newest turns word for word.
- Summaries lose details, so keep the original and test which facts survive.
- Long-term memory needs an owner for each fact, replacement of old values, deletion and a user who can see it.

### Questions

Question: How would you give a chat assistant memory?
Answer: Within a conversation I send the latest turns and a summary of older ones. Across conversations I store single facts per user in a database, replace them when they change, and load the ones that fit the current question. Users can see and delete what is stored.

Question: What are the risks of summarizing a long conversation?
Answer: The summary can drop or change something important, such as a condition the user set, and nobody notices. I tell the model what must be kept, test with such cases, keep the newest turns unchanged and leave the full history where a tool can search it.

Question: Your agent gets slower and worse the longer it runs. Why?
Answer: The context fills with old tool results and failed attempts, so each call costs more and the useful facts are hard to find. I clear old results, keep a plan and findings in a file, and give large reading tasks to a helper that returns a short report.

Question: Why is writing to memory a security topic?
Answer: Text from outside can contain instructions. If the assistant saves them as facts, the attack works in all later conversations. So I store only facts from the user's own messages, check their form, and treat stored text as data.
