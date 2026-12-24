---
title: Interview preparation
level: advanced
---

## What interviewers ask about the command line
Few jobs have an interview about the command line alone. The topic comes in through a side door: "The site is down, you have a shell on the server, what do you do?", "How would you find this in the logs?", or a shared screen where people watch how you move. They want to know whether you can help yourself when the graphical tool ends.

### How it is asked

| Form | What they look at |
|---|---|
| short questions | whether you know the ideas: streams, PATH, exit status, permissions |
| a task on a shared screen | whether you work in small steps and check your result |
| a story from work | whether you use the tools for real problems |
| "what does this line do?" | whether you can read a pipeline from left to right |

### Talk while you type

On a shared screen, the way matters more than the speed. Say what you want to know, run the smallest command that tells you, and say what you read in the answer. When you forget an option, say "I will look at the help" and open it. That is normal work and nobody minds. What makes a bad impression is guessing with `rm` or `sudo`, or pasting a long line that you cannot explain.

### Read this line

```bash
printf '%s\n' "10.0.0.7 200" "10.0.0.9 500" "10.0.0.7 500" "10.0.0.7 500" \
  > access.log
grep ' 500$' access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn |
  head -n 1 | awk '{print $2, $1}'
```

Output:
```text
10.0.0.7 2
```

A good explanation goes from left to right: keep the lines that end in status 500, take the first field, which is the address, bring equal addresses together, count them, put the largest count first, keep one line, and print the address before the count. So the line answers "which client got the most server errors?" End with the question it answers, not only with the parts.

### Facts to have ready

| Topic | The short answer |
|---|---|
| terminal and shell | the window, and the program that reads the line |
| PATH | the folders that are searched, left to right |
| `>` and `>>` | replace, and add |
| `2>&1` | send errors where the output goes |
| exit status | 0 is success |
| `&&` and `;` | only after success, and always |
| single and double quotes | no replacement, and variables are replaced |
| TERM and KILL | asks, and ends at once |
| relative path | read from the working directory |

### A longer case: "the report was empty this morning"

A script writes a report every night. Today the file is empty. The interviewer gives you a shell. A strong answer is a sequence:

1. **Look before you touch.** `ls -l` on the report: when was it written, and how large is it? An empty file with the right time says that the script ran and failed after opening the file.
2. **Find the evidence.** Is there a log? If the script's errors went to `/dev/null`, that is the first thing to improve.
3. **Repeat it safely.** Read the script, then run its first step alone, with the output to the screen and not over the real report.
4. **Compare the environments.** It works for me but not at night: other user, other working directory, other `PATH`, no variables from my startup file.
5. **Repair the cause.** For example, use absolute paths, add `set -euo pipefail`, write to a temporary file and rename it only when all went well, and keep the errors in a log.

The last point is what separates answers. `report > new.tmp && mv new.tmp report.csv` means that a failed run leaves yesterday's report in place and not an empty file.

### How to describe your level

Do not say "I know the command line well". Say what you do with it: "I use it all day for Git, searching in code and logs, and small scripts. Last month I wrote a script that compared two exports, because the graphical tool could not open them." If you mostly work with a graphical tool, say so, and name the tasks for which you switch. Honest and concrete is better than broad.

### Practice before the interview

Do these ten times, without looking anything up:

- Find all files that contain a word, and only the names.
- Count the most common value in a column of a CSV file.
- Find what holds port 3000 and end it.
- Follow a log while you repeat a request.
- Show the five largest files below a folder.

### Exercise

You get a file `app.log` with lines such as `12:01 ERROR payment timeout`. The interviewer asks: "How many errors were there for each hour, busiest first?" Write the pipeline and test it with a small file.

### Solution

```bash
cat > app.log <<'END'
11:59 INFO started
12:01 ERROR payment timeout
12:07 ERROR payment timeout
12:30 INFO ok
13:02 ERROR disk full
END
grep ' ERROR ' app.log | cut -d: -f1 | sort | uniq -c | sort -rn
```

Output:
```text
      2 12
      1 13
```

The colon cuts off the minutes, so the first field is the hour. The spaces around `ERROR` keep out lines that have the word in another place, such as `NO_ERRORS`. Say this aloud, and also what you would do if the file covered several days: use the date and the hour as the key.

### Key points

- Work in small steps and say what you read in each answer.
- Explain a pipeline from left to right, and finish with the question that it answers.
- Look at evidence first, change things later, and never guess with `rm` or `sudo`.
- Describe your level with tasks you have done, not with adjectives.

### Questions

Question: You are given a server where "something is wrong". What are your first five commands?
Answer: `uptime` for load and time since the last start, `df -h` for full disks, `free -h` for memory on Linux, `ps aux` or `top` for the busiest processes, and `tail` on the application's log. They only read, and together they show which of the usual causes to follow.

Question: A script works for you but not for a colleague. What do you compare?
Answer: The shell that runs it, the versions of the tools, `PATH` and other environment variables, the working directory, line endings, and permissions. The options of `sed`, `date` and other tools differ between macOS and Linux, which is a common reason.

Question: Explain what `command > out.txt 2>&1` does, and why the order matters.
Answer: The shell works from left to right. First the output goes to the file, and then the errors go where the output now points, so both land in the file. In the other order, `2>&1 > out.txt`, the errors are joined to the screen first, and only the output goes to the file.

Question: How would you replace a word in many files from the command line, without causing damage?
Answer: First I commit, so that I can go back. I list the matches with `grep -rnw`, look at them, and then run `sed -i` or a small script on exactly those files. Then I read `git diff` and run the tests. `sed -i` needs an extra argument on macOS, so I check which version I have.

Question: Tell me about a time when the command line saved you.
Answer: A good answer has a problem, the reason why the usual tool failed, what you ran and the result. For example: an export was too large for a spreadsheet, so I split the question into `cut`, `sort` and `uniq -c`, found that one customer number appeared twice, and wrote the check into a script that the team now runs before each import.
