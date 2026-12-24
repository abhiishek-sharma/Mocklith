---
title: Interview preparation
level: advanced
---

## Tricky cases and scenario questions
Elixir interviews are mostly about how you think. Can you see the data and its steps? Do you know which process runs a piece of code? And what happens when something fails? Practice saying these three things aloud for each example in this course.

### How each area is asked

| Area | First question | What follows |
|---|---|---|
| Language | what does `=` do? | when do you need the pin? |
| Collections | `Enum` or `Stream`? | what does it cost for a million rows? |
| Processes | how do they share data? | where is the state after a crash? |
| GenServer | `call` or `cast`? | what if it becomes a bottleneck? |
| Supervision | which strategy, and why? | what if the restart does not help? |
| Web | what is a changeset? | how do you stop duplicate rows? |

### Cases that surprise people

Guess each line before you look.

```elixir
total = 0
for n <- [1, 2, 3], do: total = total + n
IO.inspect(total)

IO.inspect(1 == 1.0)
IO.inspect(1 === 1.0)
IO.inspect([a: 1] == [{:a, 1}])
IO.inspect("" || "default")
IO.inspect(nil || "default")
IO.inspect(Enum.sort([3, :ok, "a", 1]))
IO.inspect(length([1, 2] ++ [3]) == 3 and hd([5, 6]) == 5)
```

Output:
```text
0
true
false
true
""
"default"
[1, 3, :ok, "a"]
true
```

- The `for` cannot change `total` outside. It returns a new list, and here nobody uses it. Use `Enum.sum` or `Enum.reduce`.
- `==` treats 1 and 1.0 as equal, `===` does not, and neither does a pattern match.
- A keyword list is a list of pairs.
- An empty text is not `nil`, so `||` keeps it.
- Values of different types can be compared. Numbers come before atoms, and atoms before strings. So `nil > 5` is true, because `nil` is an atom, and such a comparison can hide a missing value.

### A coding task

"Group words that have the same letters." Say the idea first: two such words are equal after their letters are sorted, so the sorted letters are the key.

```elixir
~w(tea ate pen eat nep)
|> Enum.group_by(fn word -> word |> String.graphemes() |> Enum.sort() end)
|> Map.values()
|> Enum.sort()
|> IO.inspect()
```

Output:
```text
[["pen", "nep"], ["tea", "ate", "eat"]]
```

`~w(...)` makes a list of words. `String.graphemes` splits a text into what a reader sees as letters. Then speak about the cost: each word is sorted once, and the grouping goes through the list once.

### A plan for design questions

1. List the things that live over time, such as users, rooms and devices. Each may become a process.
2. Say where the lasting data is. A process is not storage.
3. Draw the supervision tree and choose the strategies.
4. Find the single processes that every request must pass. They are your bottlenecks.
5. Say what happens when a node stops, and how the work goes on.

### Talk about failure without being asked

After you explain a design, add one sentence for each part: "If this process crashes, then ...". This is the habit that interviewers for Elixir look for most. Say what is lost, who starts it again, what the user sees meanwhile, and how you would notice it. If you do not know how a tool behaves, say so, and describe how you would try it in IEx with two processes and a forced crash. An honest test plan is a better answer than a guess.

Also be ready to compare. Many teams come from Ruby, Java or Node. Say what you would lose in Elixir, such as a larger choice of libraries, and what you would gain.

### Exercise

You are asked to design a live auction: many people follow an item, bids arrive quickly, and the highest bid wins. Describe the processes and where the bids are stored.

### Solution

One GenServer per open auction, started by a DynamicSupervisor and found through a Registry. It takes the bids one by one, so two bids cannot both win. Each accepted bid is written to the database before the answer goes out. Then the auction sends the new price through PubSub to all followers, whose pages run in their own LiveView processes. On start, the auction loads the highest bid from the database, so a crash loses nothing. The end is a timer in the same process. With several servers, only one may own an auction, so I would use a lock in the database or send all bids of one auction to the same node.

### Key points

- For each piece of code, say which process runs it.
- Say where the data is after a crash.
- `call` gives back pressure, and `cast` does not.
- A comparison between different types never fails, so check for `nil`.

### Questions

Question: Your service must send 50000 emails every evening through a provider that allows 100 per second. How do you build it?
Answer: I would store each mail as a job in the database, for example with Oban, and limit the rate of that queue. Each job has a unique key, so a retry does not send twice. A failed job waits longer after each attempt and is marked as failed in the end. If a server restarts, the jobs are still in the database. I would watch the length of the queue and the number of failures.

Question: One GenServer holds the sessions of all users, and the site gets slow in the evening. What do you do?
Answer: First I look at its message queue length, to be sure that it is the bottleneck. Then I let requests read directly from an ETS table that this server owns and writes. If writes are the problem too, I split the data over several processes by user, for example with a PartitionSupervisor. I also check that no slow call runs inside a callback.

Question: When would you not choose Elixir?
Answer: For heavy number work on one core, for small command-line tools where the start time matters, and for a team that has no time to learn functional code and OTP. It is a strong choice for many connections at the same time, live updates and systems that must keep running when parts fail.

Question: A supervisor restarts a worker again and again, and then the whole application stops. Explain what happened and how you would change it.
Answer: The worker failed more often than the limit allows, so the supervisor gave up, and the failure moved up to the top. Often the cause lasts, such as a database that is down, and the worker crashes in init. I would start the worker without the connection, try to connect in handle_continue, and wait longer between attempts. Then the rest of the system stays up and can report the problem.

Question: How do you find out why a running production system uses more and more memory?
Answer: I connect with a remote shell and look at :erlang.memory to see the type: processes, binaries, ETS or atoms. For processes I list the largest ones and their message queues. For binaries I look for processes that hold small parts of large ones. For ETS I check the table sizes. Then I fix the cause, such as a missing time limit in a cache, and add a metric for it.

Question: Compare a process in Elixir with an async function in JavaScript.
Answer: In JavaScript one thread runs all callbacks, so a long calculation blocks everything, and code must give up control with await. A BEAM process is interrupted by the scheduler, so a busy one cannot block others, and all cores are used. Processes have separate memory and can fail alone. The cost is that data is copied between them.
