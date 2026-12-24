---
title: Interview preparation
level: advanced
---

## What interviewers ask about your IDE
No one gives you a job for knowing shortcuts. But the IDE is present in many technical interviews: you share your screen, you refactor a small piece of code, or you are asked how you work. Then the question is whether the tool makes you better, or whether you depend on it.

### Typical questions and what is behind them

| Question | What they want to know |
|---|---|
| "Which IDE do you use, and why?" | reasons in place of habits |
| "How would you clean up this code?" | do you know refactorings, and do you test? |
| "How do you find a bug in code you do not know?" | method and use of the debugger |
| "What happens when you press the run button?" | do you know the build behind it? |
| "Could you work without it?" | do you understand the language and the build? |

### The run button

The fourth question is a favorite, and many people have no answer. A good one for Java: "The IDE looks at the run configuration. It first compiles the changed files, or lets Gradle or Maven do it. Then it starts `java` with the class path, the options and the main class. I can see the full command as the first line in the run window. On the build server, the same thing is done by the build tool." For Python: "It starts the selected interpreter with the script, the parameters, the working directory and the environment from the configuration."

If you can do these steps by hand, say so. Practice once: compile and run a small project from the terminal, without any IDE.

```bash
javac -d out src/com/example/Main.java
java -cp out com.example.Main
```

### A shared screen

- Close other projects, and make the font large with "Presentation Mode" or "Presentation Assistant". The second also shows the names of the shortcuts that you use.
- Know the path: Shift twice, Ctrl+B, back, Alt+F7, Shift+F6, Ctrl+Alt+M, run a test.
- Say what you are going to do before you press the keys. For viewers, the code changes by magic otherwise: "This block computes the price. I extract it as `priceOf`."
- Watch the indexing. Open the project ten minutes before.

If the interview is in a plain online editor, there is no completion. Practice writing twenty lines without help: imports, a loop, a map, a sort. People who always use the IDE are surprised by how much they do not know by heart.

### Good answers to "why this IDE?"

> For Java I use IntelliJ IDEA, because most of my work is changing existing code, and its refactorings and inspections are very reliable. For small scripts and for reading logs I use a light editor. In a team I would first use what is documented there.

It names a task, a reason and a limit. Do not speak badly about other tools.

### A comparison you should be able to make

| Topic | JetBrains IDE | Light editor with extensions |
|---|---|---|
| start and memory | slower, more | fast, less |
| refactoring in Java, Kotlin, C# | very strong | basic |
| setup | mostly included | choose extensions |
| many languages in one window | possible, sometimes with several IDEs | easy |
| remote work and containers | possible, needs a strong server | light and widespread |

This is a rule of thumb, and both sides improve each year. The honest conclusion: it depends on the language and the task.

### Exercise

Answer aloud in one minute: "What are the limits of automatic refactoring?" Then compare.

### Solution

"The IDE changes what it can understand: names and calls in the code of this project. It does not see names in strings, reflection, templates, stored data and other repositories, and in dynamic languages it has to guess. It also does not know whether a new structure is a good one. So I look at the preview, search for the old name as text, run the tests, and read the diff. For interfaces that others use, I add the new form first and remove the old one later." This answer has limits, reasons and a way to deal with them.

### Key points

- Explain what the run button does, and be able to do it in a terminal.
- Give a reason for your IDE that comes from your kind of work, and name a limit.
- On a shared screen, announce each step before the keys.
- Practice short programs without completion.

### Questions

Question: What happens when you press "Run" in your IDE?
Answer: It takes the run configuration, builds what has changed, either itself or through the build tool, and starts the program with its arguments, environment, working directory and class path or interpreter. The first line in the run window shows the command. Knowing it helps me when the same program fails on a server.

Question: Do you think that an IDE makes developers lazy?
Answer: It takes away mechanical work, and that is good. It becomes a problem when somebody cannot build or debug without it. I make sure that I can do the basic steps in a terminal, because servers and build pipelines have no IDE.

Question: Which feature of your IDE has helped you most?
Answer: I would tell one real case. For example, an exception breakpoint showed me in one minute a `catch` block that had hidden an error for months. Or Local History brought back a file. A concrete story says more than a list.

## Practical tasks and scenarios with full answers
These are cases as they come in interviews and in the first weeks of a job. Answer each one aloud first: which feature, in which order, and why.

### Case 1: find your way in 400,000 lines

"You start on Monday. On Friday you should repair a bug in the invoices."

Start from something that a user sees. Search in all files for a text from the invoice page or for the address of the request. From there, Ctrl+B and Ctrl+Alt+B down to the class that computes, and Ctrl+Alt+H upward to see who calls it. Set a breakpoint in this class and run an existing test or the application, because the frames list then shows the **real** path, with all layers. Set bookmarks on the five important places. Look at the annotations for the last changes in the area, since a bug that is new often comes from a new commit.

### Case 2: a safe rename in a public interface

"The method `getUsr` should be called `getUser`. Twelve services use it."

Shift+F6 repairs only this project. So I add `getUser`, let `getUsr` call it, and mark the old one as deprecated. I publish this version, the services move over in their own time, and I remove the old one when no one uses it. If the name is also part of a JSON answer, this is a separate change with its own transition. The point: a refactoring is safe only inside the area that the tool can see.

### Case 3: the test that is green alone and red with others

Run the whole class, and then the package, to find out where it starts to fail. Another test probably leaves something: a static variable, a file, a row in the database, a changed time zone. Set a field watchpoint on the suspicious variable, or a breakpoint in the clean-up code. The repair is that each test creates its own state, and not a fixed order of the tests.

### Case 4: "it runs in my IDE"

A colleague's program works with the run button, and the build server says `ClassNotFoundException`. Compare the two starts. In the IDE, the class path may contain a library that was added by hand in the project settings and not in the build file. Such additions are the reason why the build tool must be the only source for dependencies. Remove the manual library, reload the project, and the IDE shows the same error. Now add it to the build file.

### Case 5: read this debugger state

```text
Frames                          Variables
Cart.total:41                   sum = 0
Cart.checkout:18                items = size 3
CartTest.sumsPrices:12          item = null
```

What do you know? The program is in line 41 of `total`, called from line 18 of `checkout`, which a test has called. The list has three elements, and the current one is null, so the next access to `item` will throw an exception. Nothing has been added yet, so it is probably the first element. The question is who put a null into the list. So I go to the frame `CartTest`, and look at how the list was made. Reading from the top to the first place where a value **becomes** wrong is the method.

### Case 6: a slow list page

The debugger is the wrong tool here, because it changes the time. Start with a measurement: the profiler of the IDE, or the log of the SQL statements. With one query for the list and one more for each row, the page is slow because of 200 small queries. "Run with Profiler" shows a **flame graph**, in which wide bars mean much time. Look for the widest bar that belongs to your own code.

### Which feature for which question

| Question | Feature |
|---|---|
| Where does this value come from? | Find Usages, writing access; field watchpoint |
| Why is this line here? | annotations, history for selection |
| Who calls this? | call hierarchy |
| Why is it wrong only for one record? | conditional breakpoint |
| Where does the error disappear? | exception breakpoint for caught exceptions |
| Why is it slow? | profiler, SQL log |
| What did I have yesterday? | Local History, Git |

### Exercise

An interviewer shows you this program and says: "It should print 3, but it prints 2. You may use your IDE. What do you do?"

```java
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Main {
    static int countNames(List<String> names) {
        Set<String> seen = new HashSet<>();
        for (String name : names) {
            seen.add(name.trim().toLowerCase());
        }
        return seen.size();
    }

    public static void main(String[] args) {
        System.out.println(countNames(List.of("Ana", "ana ", "Ben")));
    }
}
```

Output:
```text
2
```

### Solution

First I ask what "right" means: should `Ana` and `ana ` count as one person or as two? The code trims and changes to lower case on purpose, so 2 may be the correct answer, and the expectation is wrong. If every entry should count, `names.size()` is enough, and the set is not needed. If only the exact text matters, the line should be `seen.add(name)`, and the result is 3. In the debugger, a breakpoint in the loop shows how `seen` keeps its size in the second round. The point of this task is not the key. It is to ask for the requirement before you change code.

### Key points

- Name the feature, the order and the reason, and not only the shortcut.
- Refactorings are safe inside the visible project, and public interfaces need a transition.
- The build file must be the only source of dependencies, or "it runs in my IDE" will come.
- Read a debugger state from the top frame to the place where the value becomes wrong.

### Questions

Question: You are new in a large project and must repair a bug. How do you find the right place?
Answer: I search for a visible text or the address of the request, and follow the code to the class that does the work. A breakpoint in it shows me the real call path in the frames list. The annotations tell me what changed there recently, and a test with the failing data makes the bug repeatable.

Question: A program runs in the IDE but fails on the build server with a missing class. What is the usual reason?
Answer: The library was added in the project settings of the IDE and not in the build file, or generated code exists only locally. I remove manual settings, reload the project from the build tool, and add the dependency there. Then both see the same.

Question: When is the debugger the wrong tool?
Answer: For questions about speed, because stopping changes the time, so I use a profiler. For races that disappear when something stops, logging breakpoints or logs are better. And in production I must not stop a process, so I work with logs, metrics and thread dumps.

Question: What do you do if the interviewer's expected result seems wrong to you?
Answer: I say what the code does and ask what is wanted, with a concrete example, such as whether two spellings of a name are one person. Then I change the code or keep it. Clarifying the requirement first is part of the work, and it avoids a repair that breaks the intention.
