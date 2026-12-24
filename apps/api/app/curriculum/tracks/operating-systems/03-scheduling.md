---
title: CPU scheduling
level: intermediate
---

## Scheduling goals, FCFS and shortest job first
When several threads are ready and one processor is free, somebody has to choose. The part of the kernel that chooses is the **scheduler**. A bad choice does not produce wrong results, but it can make a machine feel slow although it has enough power.

Programs alternate between two phases. In a **CPU burst** they calculate, and in an **I/O burst** they wait for a device. A program that mostly waits, such as an editor, is **I/O bound** and has short CPU bursts. A program that mostly calculates, such as a video encoder, is **CPU bound**.

### What to measure

| Measure | Meaning | Goal |
|---|---|---|
| CPU utilization | Share of time in which the processor works | High |
| Throughput | Finished jobs per second | High |
| **Turnaround time** | Finish time minus arrival time | Low |
| **Waiting time** | Turnaround time minus burst time | Low |
| **Response time** | First run minus arrival time | Low |

Waiting time counts all the time a job was ready but did not run. Response time ends when the job runs for the first time. A user at a screen cares about response time, and a nightly report about turnaround time.

A scheduler is **preemptive** if it can take the processor from a running job. It is **non-preemptive** if a job runs until it finishes or waits.

### First come, first served

The simplest method is a queue: **FCFS**. Jobs run in the order in which they arrive, without preemption. Take three jobs that arrive at time 0 in the order A, B, C with bursts of 20, 4 and 2 ms.

```text
| A                  | B  | C |
0                    20   24  26
```

The waiting times are 0, 20 and 24, so the average is 44 / 3 = 14.7 ms. If the order were C, B, A, the waiting times would be 0, 2 and 6, and the average only 2.7 ms. Short jobs stuck behind a long one is called the **convoy effect**. On a real system, many I/O bound programs wait behind one CPU bound program, and the disks have nothing to do in the meantime.

### Shortest job first

The example shows the improvement: run the shortest job first (**SJF**). For jobs that are all ready at the same time, no other order gives a lower average waiting time. The reason is simple. If a long job runs directly before a shorter one, swapping them makes the long one wait a little more and the short one wait less, by a larger amount.

The preemptive version is **shortest remaining time first** (SRTF). When a new job arrives with less time than the running job has left, it takes over.

This program calculates both. It moves the clock and always picks the right job.

```python
def simulate(jobs, preemptive):
    left = {name: burst for name, _, burst in jobs}
    arrival = {name: at for name, at, _ in jobs}
    clock, running, order, finish = 0, None, [], {}
    while left:
        ready = [n for n in left if arrival[n] <= clock]
        if not ready:
            clock += 1
            continue
        if preemptive or running not in left:
            running = min(ready, key=lambda n: (left[n], arrival[n]))
        if not order or order[-1] != running:
            order.append(running)
        left[running] -= 1
        clock += 1
        if left[running] == 0:
            finish[running] = clock
            del left[running]
    waits = [finish[n] - at - burst for n, at, burst in jobs]
    return "".join(order), waits, sum(waits) / len(waits)


jobs = [("A", 0, 7), ("B", 1, 3), ("C", 2, 8), ("D", 4, 4)]
print("SJF ", simulate(jobs, preemptive=False))
print("SRTF", simulate(jobs, preemptive=True))
```

Output:
```text
SJF  ('ABDC', [0, 6, 12, 6], 6.0)
SRTF ('ABDAC', [7, 0, 12, 0], 4.75)
```

Check the second line by hand. A runs from 0 to 1. B arrives with 3, less than the 6 that A has left, so B runs from 1 to 4. At 4, D arrives with 4 and runs until 8. Then A runs from 8 to 14, and C from 14 to 22. The waiting time of A is 14 - 0 - 7 = 7, of B 0, of C 22 - 2 - 8 = 12 and of D 0.

### Two problems with shortest job first

- **The kernel does not know the length of the next burst.** It can only guess from the past. The usual guess is an exponential average: next guess = a * last burst + (1 - a) * last guess, with a between 0 and 1. With a = 0.5, a last guess of 10 and a last burst of 6, the next guess is 8.
- **Starvation.** If short jobs keep arriving, a long job may never run. The common cure is **aging**: the longer a job waits, the higher its priority becomes.

> In exam and interview problems, always state how you treat a tie and whether the method is preemptive. Both change the answer.

### Exercise

Jobs P1, P2 and P3 arrive at times 0, 1 and 2 with bursts 5, 3 and 1. Calculate the average waiting time for FCFS and for SRTF.

### Solution

FCFS: P1 from 0 to 5, P2 from 5 to 8, P3 from 8 to 9. The waiting times are 0, 4 and 6, and the average is 10 / 3 = 3.33.

SRTF: P1 runs from 0 to 1 and has 4 left. P2 with 3 takes over at 1. At 2, P2 has 2 left and P3 needs 1, so P3 runs from 2 to 3. P2 runs from 3 to 5 and P1 from 5 to 9. The waiting times are P1: 9 - 0 - 5 = 4, P2: 5 - 1 - 3 = 1, P3: 0. The average is 5 / 3 = 1.67.

### Key points

- Turnaround = finish - arrival. Waiting = turnaround - burst. Response = first run - arrival.
- FCFS is simple but suffers from the convoy effect.
- SJF gives the lowest average waiting time for jobs that are ready together, but burst lengths must be guessed.
- Aging prevents starvation.

### Questions

Question: What is the convoy effect?
Answer: With first come, first served, one long CPU burst makes many short jobs wait behind it. The average waiting time rises, and devices stand idle because the short, I/O bound jobs cannot start their next request. Preemption or running short jobs first avoids it.

Question: Shortest job first is optimal for average waiting time. Why do real systems not simply use it?
Answer: The length of the next CPU burst is not known in advance and can only be estimated from earlier bursts. Long jobs can also starve when short ones keep arriving. Real schedulers use the idea indirectly by favoring threads that use little processor time.

Question: What is the difference between waiting time and response time?
Answer: Waiting time is all the time a job spends ready but not running. Response time is only the time until it runs for the first time. With a time-sliced scheduler, a job can have a very good response time and still a long waiting time.

## Round robin, priorities and feedback queues
Shortest job first is good for averages but not for people. If you type in an editor while a long calculation runs, you want an answer at once, whatever the calculation needs. The solution is to let everyone run a little and often.

### Round robin

With **round robin** (RR), each ready thread runs for at most one **time quantum** (time slice). Then the timer interrupts it, it goes to the end of the queue, and the next one runs.

```python
from collections import deque


def round_robin(jobs, quantum):
    jobs = sorted(jobs, key=lambda job: job[1])
    left = {name: burst for name, _, burst in jobs}
    queue, chart, clock, finish, nxt = deque(), [], 0, {}, 0
    while len(finish) < len(jobs):
        while nxt < len(jobs) and jobs[nxt][1] <= clock:
            queue.append(jobs[nxt][0])
            nxt += 1
        if not queue:
            clock = jobs[nxt][1]
            continue
        name = queue.popleft()
        run = min(quantum, left[name])
        clock += run
        left[name] -= run
        chart.append(f"{name}:{clock}")
        while nxt < len(jobs) and jobs[nxt][1] <= clock:
            queue.append(jobs[nxt][0])
            nxt += 1
        if left[name]:
            queue.append(name)
        else:
            finish[name] = clock
    waits = {n: finish[n] - at - burst for n, at, burst in jobs}
    return " ".join(chart), waits


jobs = [("A", 0, 5), ("B", 1, 3), ("C", 2, 1)]
for quantum in (2, 100):
    chart, waits = round_robin(jobs, quantum)
    print(quantum, "|", chart, "|", waits)
```

Output:
```text
2 | A:2 B:4 C:5 A:7 B:8 A:9 | {'A': 4, 'B': 4, 'C': 2}
100 | A:5 B:8 C:9 | {'A': 0, 'B': 4, 'C': 6}
```

`A:2` means that A ran until time 2. Look at time 2: A's slice ends, and B and C have arrived. The usual rule is that new arrivals enter the queue before the job that was interrupted, so the queue is B, C, A. With a quantum of 100, no job is ever interrupted, and round robin behaves like FCFS.

The choice of the quantum is a compromise. If it is very long, response gets bad. If it is very short, the machine spends much of its time on context switches. A common rule of thumb is that most CPU bursts should fit into one quantum. With n ready threads and a quantum q, nobody waits more than (n - 1) * q for the next turn, plus the switches.

Round robin usually has a worse average turnaround time than SJF, but a better response time. Its worst case is a set of jobs of equal length: they all finish near the end.

### Priorities

With **priority scheduling**, each thread has a number, and the ready thread with the highest priority runs. Threads with equal priority share by round robin. Be careful with the direction: on Linux, a lower nice value means a higher priority, and textbooks differ too.

The danger is again starvation. A thread with low priority may never run. Aging raises its priority while it waits.

### Multilevel feedback queues

How can a scheduler favor interactive programs without knowing which ones they are? It can watch them. A **multilevel feedback queue** (MLFQ) has several queues with different priorities and learns from behavior. Typical rules are:

1. A new thread starts in the highest queue.
2. A queue is served only when all higher queues are empty. Inside a queue, round robin applies.
3. A thread that uses up its time allowance in a queue moves one queue down.
4. A thread that gives up the processor early stays where it is.
5. From time to time, all threads move back to the top.

```text
 queue 1   quantum  5 ms    editor, shell          (short bursts)
 queue 2   quantum 20 ms    compiler
 queue 3   quantum 80 ms    video encoder          (long bursts)
```

An editor uses a millisecond and waits, so it stays at the top and reacts fast. An encoder uses every slice completely, sinks to the bottom and gets long slices, which means few switches. Rule 5 prevents starvation and helps a program that changes its behavior. Counting the total time used in a queue, and not only single slices, stops a program from cheating by giving up the processor just before each slice ends.

A **multilevel queue** without feedback is simpler: each thread belongs to one queue forever, for example system, interactive and batch. It is easy to build, but a wrong assignment is never corrected.

### Comparison

| Method | Preemptive | Starvation | Strength | Weakness |
|---|---|---|---|---|
| FCFS | No | No | Simple | Convoy effect |
| SJF | No | Yes | Best average wait | Needs burst length |
| SRTF | Yes | Yes | Better with arrivals | Same, more switches |
| Round robin | Yes | No | Good response | Turnaround, switches |
| Priority | Both exist | Yes | Clear importance | Needs aging |
| MLFQ | Yes | Not with a boost | Learns the behavior | Many settings |

### Exercise

Four jobs of 10 ms each arrive at time 0. Calculate the average turnaround time with FCFS and with round robin and a quantum of 1 ms. Ignore the cost of switches.

### Solution

With FCFS, the jobs finish at 10, 20, 30 and 40, so the average is 25 ms. With round robin, they finish at 37, 38, 39 and 40, so the average is 38.5 ms. The response time is much better, though: every job has started by 3 ms, compared with 30 ms for the last job with FCFS.

### Key points

- Round robin gives everyone a time slice in turn. A very long slice turns it into FCFS, and a very short one wastes time on switches.
- Priority scheduling needs aging against starvation.
- A multilevel feedback queue learns from behavior which threads are interactive.
- Round robin improves response time and often makes average turnaround worse.

### Questions

Question: How do you choose the time quantum for round robin?
Answer: It must be much longer than a context switch, so that little time is lost, and short enough for a good response. A common rule is that most CPU bursts should finish within one quantum. If it is too long, the method becomes FCFS.

Question: How does a multilevel feedback queue find out which programs are interactive?
Answer: It watches how they use their time. A thread that gives up the processor before its allowance ends stays at a high priority. A thread that uses all of its time moves down. So programs with short bursts remain on top without any configuration.

Question: What is starvation in scheduling, and how do you prevent it?
Answer: A thread that is ready never runs, because others are always preferred. It can happen with priorities and with shortest job first. Aging, which raises the priority with the waiting time, or a regular move of all threads to the top queue prevents it.

Question: Is a preemptive scheduler enough to guarantee that every thread makes progress?
Answer: No. Preemption only means that a running thread can be interrupted. With strict priorities, high-priority threads can still take the processor again and again. Progress also needs a rule for fairness, such as round robin or aging.

## Scheduling on Linux and on many cores
Textbook methods explain the ideas. A real kernel must handle thousands of threads, many cores, and tasks with hard deadlines at the same time. This lesson shows how Linux does it.

### A fair share for everyone

The normal class of Linux threads is `SCHED_OTHER`. For many years, it was served by the **Completely Fair Scheduler** (CFS). The idea is this: if n equal threads are ready, each should get 1/n of the processor. CFS counts for each thread its **virtual runtime**, the time that it has already run, divided by its weight. It always picks the thread with the smallest value. The threads are kept in a balanced tree sorted by this value, so finding the next one is fast.

A thread that slept for a while has a small virtual runtime, so it runs soon after it wakes up. Interactive programs profit without a special rule. Newer kernels, from version 6.6 on, use **EEVDF** (earliest eligible virtual deadline first). It keeps the fair shares and adds a virtual deadline to each thread, so that a thread that asks for short slices is served sooner.

### Weights and nice values

The **nice** value goes from -20 (most important) to 19 (least important). The default is 0. It is not a strict priority. It changes the weight, and so the share of the processor. One step changes the weight by about 25 percent.

```python
import heapq

WEIGHT = {0: 1024, 5: 335, 10: 110}


def fair_schedule(threads, ticks):
    ran = {name: 0 for name, _ in threads}
    heap = [(0.0, name, WEIGHT[nice]) for name, nice in threads]
    heapq.heapify(heap)
    for _ in range(ticks):
        virtual, name, weight = heapq.heappop(heap)
        ran[name] += 1
        heapq.heappush(heap, (virtual + 1024 / weight, name, weight))
    return ran


print(fair_schedule([("web", 0), ("backup", 0)], 1000))
print(fair_schedule([("web", 0), ("backup", 5)], 1000))
print(fair_schedule([("web", 0), ("backup", 10)], 1000))
```

Output:
```text
{'web': 500, 'backup': 500}
{'web': 753, 'backup': 247}
{'web': 903, 'backup': 97}
```

With nice 5, the backup gets about a quarter of the time: 335 / (335 + 1024). If the web thread sleeps, the backup gets everything, because weights matter only when threads compete.

```bash
nice -n 10 tar -czf backup.tgz /srv/data    # start with low priority
renice -n 5 -p 4321                         # change a running process
chrt -p 4321                                # show the scheduling class
```

A normal user can only make their own programs nicer, not more important.

### Real-time classes

`SCHED_FIFO` and `SCHED_RR` have priorities from 1 to 99 and always run before normal threads. A FIFO thread runs until it waits or a higher one comes. RR adds time slices among equal priorities. An endless loop in such a thread can block a core, so Linux by default leaves a small part of the time to normal threads.

`SCHED_DEADLINE` uses **earliest deadline first** (EDF): the job whose deadline is nearest runs. For periodic tasks on one core, EDF meets all deadlines if the sum of run time / period is at most 1. The older **rate monotonic** method gives fixed priorities, and the task with the shortest period gets the highest. For n tasks, it is safe if the sum is at most n * (2^(1/n) - 1). For two tasks that is about 0.83.

Example: task 1 needs 2 ms every 5 ms, and task 2 needs 4 ms every 8 ms. The sum is 0.4 + 0.5 = 0.9. EDF works. The simple test for rate monotonic gives no guarantee, because 0.9 is above 0.83.

### Many cores

If all cores shared one queue, they would fight over its lock. So each core has its own **run queue**. That creates new questions.

- **Load balancing**: when one queue is long and another is empty, the kernel moves threads.
- **Affinity**: a thread that returns to the same core may still find its data in the cache. So the kernel moves threads only if it is worth it. This preference is soft affinity. With hard affinity, you fix a program to certain cores.
- **Topology**: two logical cores of one physical core share its units, and on large servers, memory is nearer to some cores than to others. The kernel tries to spread threads well.

```bash
taskset -c 0-3 ./server           # allow only cores 0 to 3
taskset -p 4321                   # show the allowed cores
```

### Load average

`uptime` shows three numbers, the average over 1, 5 and 15 minutes of threads that run, are ready to run, or, on Linux, are in an uninterruptible wait, usually for a disk. A load of 8 on 8 cores can mean full use without a queue. A load of 30 on 8 cores means that threads wait. If the processor is mostly idle at the same time, the load comes from threads that wait for storage.

> Compare the load average with the number of cores before you worry. And look at the processor use: high load with an idle processor is a storage problem, not a processor problem.

### Limits for groups

Containers use **control groups**. With the `cpu.max` setting, a group may use, for example, 50 ms of processor time in every 100 ms. When the time is used up, all of its threads stop until the next period. This is called throttling. A service with many threads can use its quota in the first few milliseconds and then stand still, which shows up as strange delays although the average use looks low.

### Exercise

Two threads compete on one core: one with nice 0 (weight 1024) and one with nice 10 (weight 110). Which share does each get? What if there are two threads with nice 0 and one with nice 10?

### Solution

With two threads: 1024 / 1134 = 90.3 percent and 9.7 percent. With three threads, the sum is 2158, so each nice 0 thread gets 47.5 percent and the nice 10 thread 5.1 percent. The share depends on all threads that compete at the moment.

### Key points

- Linux gives normal threads fair shares by virtual runtime. The nice value changes the weight.
- Real-time classes always run before normal threads. EDF picks the nearest deadline.
- Each core has its own run queue, with load balancing and affinity.
- The Linux load average includes threads that wait for storage.

### Questions

Question: How does the Linux scheduler decide which normal thread runs next?
Answer: It tracks for each thread how much weighted processor time it has received, the virtual runtime, and prefers threads that got less than their fair share. Newer kernels also give each a virtual deadline and pick the earliest among the threads that are owed time. A nice value changes the weight, so it changes the share.

Question: A server has a load average of 40, but the processors are 90 percent idle. What does that suggest?
Answer: On Linux, the load average also counts threads in uninterruptible sleep, which usually wait for storage. So many threads are stuck on a slow disk or network file system. Check with ps for state D and with iostat for the device.

Question: What is processor affinity, and why does the scheduler care about it?
Answer: It is the preference to run a thread on the same core as before. The caches of that core may still hold its data, so it starts faster there. Moving it is useful only if the imbalance costs more than cold caches.

Question: A container has a CPU limit of half a core and shows latency peaks, while its average use is only 30 percent. What can be the reason?
Answer: The limit works per period. Many threads can use the whole quota at the start of a period, and then all of them are stopped until the next one begins. The average hides this. Look at the throttling counters of the group, raise the limit or use fewer threads.
