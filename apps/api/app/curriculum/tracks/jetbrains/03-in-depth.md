---
title: Hard cases, other systems and teams
level: advanced
---

## Breakpoints with conditions, exceptions and threads
Some bugs do not stand still: one order of ten thousand is wrong, an exception is swallowed, two threads disturb each other, or the program runs on another machine. For each of them the debugger has a tool.

### Breakpoints with a mind of their own

Right-click a breakpoint, and "More" shows all options.

| Option | Use |
|---|---|
| Condition: `order.getTotal() < 0` | stop only for the bad item |
| Suspend off, with "Evaluate and log" | print values without stopping |
| Pass count | stop at the n-th pass |
| Remove once hit | stop only one time |
| Disable until another breakpoint is hit | watch a general method only in one special case |

With Shift+click beside a line you get a breakpoint that logs and does not stop. It replaces a print line, and you cannot forget it in the code.

### Exception breakpoints

"The report is empty, and there is no error." Somewhere there may be this code:

```java
public class Main {
    static int parse(String text) {
        try {
            return Integer.parseInt(text);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    public static void main(String[] args) {
        int sum = parse("12") + parse("7 ") + parse("5");
        System.out.println(sum);
    }
}
```

Output:
```text
17
```

The expected sum is 24. The space in `"7 "` causes an exception, and the `catch` hides it. In the breakpoints window (Ctrl+Shift+F8), add a **Java Exception Breakpoint** for `NumberFormatException`, and choose "Caught exception" as well. The program stops at the place where the exception is **thrown**, with all variables, before anybody can hide it.

A breakpoint for all exceptions stops very often, because libraries use them internally. Limit it with a class filter such as `com.example.*`.

### Field and method breakpoints

A breakpoint on a **field**, a watchpoint, stops when it is read or changed. It answers "who sets this to null?"

A breakpoint on a method **head**, a method breakpoint, stops at the entry and exit, even for all implementations of an interface. It can make the program many times slower. If a program crawls in debug mode, look into the list for a forgotten method breakpoint first. A normal breakpoint on the first line of the body does nearly the same without the cost.

### Threads

The frames list has a selection for threads. By default a breakpoint suspends **all** threads. For problems between two threads, set "Suspend" to "Thread". Then you hold one at an important line, let the other run, and so force the unlucky order that normally happens once a day. "Get Thread Dump" shows what every thread is doing. In a deadlock, you see there who waits for whom.

### Remote debugging in Java

A program on another machine or in a container can be debugged, if it was started with this option:

```bash
java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005 \
  -jar shop.jar
```

- `server=y`: the program waits for a debugger to connect.
- `suspend=n`: it starts at once. With `y`, it waits, which is what you need to look at the start itself.
- `address=*:5005`: the port, open on all addresses. Without the `*`, only the same machine can connect, which is too little for a container.

In the IDE, make a "Remote JVM Debug" configuration with host and port, and start it with the debug button. The source in your IDE must be the **same version** as the running code, or the lines will not match.

> Whoever reaches a debug port can run code in your program. Never open it to a network. Connect through SSH: `ssh -L 5005:localhost:5005 server`.

A stop in a shared environment stops it for everybody. There, use breakpoints that only log.

### Streams

For Java streams, "Trace Current Stream Chain" in the debugger shows how the elements go through `filter`, `map` and `sorted`, step by step in a picture. So you see at which step an element was lost.

### Exercise

In a loop over 10,000 orders, one of them gets a negative total in the method `applyDiscount`. The field is `total` in the class `Order`. Name two ways to find the moment, and say which one you would take first.

### Solution

The first way: a breakpoint at the end of `applyDiscount` with the condition `order.total < 0`. The second: a field watchpoint on `total` with the condition that the new value is negative, or simply a stop at each change for this one order. I take the first, because I already know the method, and a simple condition is cheap. The watchpoint is right when I do not know **who** changes the field. In both cases I look at the frames below to see where the bad input came from.

### Key points

- Conditions, pass counts and logging breakpoints find one case among thousands.
- An exception breakpoint for caught exceptions shows errors that somebody swallowed.
- Method breakpoints make a program very slow, so remove them.
- For remote debugging, start the JVM with the `jdwp` option, use the same source version and never expose the port.

### Questions

Question: Code catches an exception and ignores it, and you do not know where. How can the debugger help?
Answer: I add an exception breakpoint for the type and let it stop on caught exceptions too, with a filter for our own packages. The program stops at the place where the exception is thrown, with the full stack, before the `catch` hides it.

Question: Your application is extremely slow, but only when you debug it. What do you check?
Answer: The list of breakpoints. A method breakpoint, a watch with an expensive expression, or a condition in a line that runs millions of times slows everything down. I remove or disable them. A normal line breakpoint costs very little.

Question: How do you debug a Java service in a container?
Answer: I start the JVM with the `jdwp` option on port 5005, publish that port for my machine only, and connect with a remote debug configuration. My source must be the same version as the running build. This is for test environments, not for production.

## Databases, web requests and other machines
A change in a service touches more than code: a table, a request, a container. In many of these IDEs you can do this without leaving the window. What is included depends on the IDE and on the edition, so look at your version.

### The database window

Add a data source with host, port, user and database name, and press "Test Connection". Then you have:

- the tables with their columns, keys and indexes,
- a query console with completion that knows the tables,
- a data view in which you can filter and edit cells,
- "Explain Plan" to see how a query is run.

A stronger effect is in the code: the IDE checks SQL **inside strings**. In `"SELECT nme FROM customer"`, the wrong column name is marked. If it is not recognized as SQL, use Alt+Enter and "Inject language or reference".

Two habits protect you. Mark production connections as **read-only** in the settings of the data source, and give them a color. And remember that changes in the data view may be sent only when you submit them, while a console can be in automatic commit mode. Look at the transaction mode before an `UPDATE`.

### The HTTP client

Requests can be written as text in a file with the ending `.http`:

```text
### Create an order
POST {{host}}/orders
Content-Type: application/json

{ "city": "Oslo", "total": 40 }

> {%
    client.test("created", () => {
        client.assert(response.status === 201, "wrong status");
    });
    client.global.set("orderId", response.body.id);
%}

### Read it back
GET {{host}}/orders/{{orderId}}
```

`###` separates requests, and an arrow beside each sends it. The part between the signs `{%` and `%}` is JavaScript that runs after the answer: here a check, and a variable for the next request. Values such as `host` come from `http-client.env.json`:

```json
{
  "dev": { "host": "http://localhost:8080" },
  "test": { "host": "https://test.example.com" }
}
```

Secrets go into `http-client.private.env.json`, which must not be committed. The request files themselves can be. So examples for each endpoint live beside the code, and a reviewer can try them.

### Terminal, Docker and more

Alt+F12 (Mac: Option+F12) opens a terminal in the project folder. With Docker support, you can start a `compose.yaml` from the margin and read logs in the "Services" window. An **interpreter in a container** is a further possibility: in PyCharm, you can choose a Docker or Compose interpreter, so that the program and the tests run there, while the IDE stays on your computer. The mapping of paths matters, as with every debugger.

### Working on another machine

There are three ways, from light to heavy:

1. **Remote interpreter**: files are on your computer and are copied over, and programs run on the server by SSH. It is good for a script on a machine with a graphics card.
2. **Remote development**: the IDE itself runs on the server as a backend, and a thin client on your computer shows it. Index, build and debugger use the memory and processor of the server. This suits large projects and code that must not leave the company's network.
3. **WSL**: on Windows, open projects from the Linux file system, with interpreter or JDK in WSL as well.

For the second way, the server needs several gigabytes of memory for each project, because the full IDE is running there. If it feels slow, look at the network delay first, and then at the memory.

### Exercise

You add an endpoint `DELETE /orders/{id}`. Which files in the IDE help you to test it by hand, and to make the test useful for the team?

### Solution

A request file `orders.http` with three requests: create an order and store its id, delete it and check status 204, and read it and check status 404. `http-client.env.json` holds the address for each environment. Both are committed. Then I look at the table in the database window, to see whether the row is really gone or only marked. The request file is a help for people, and an automatic test in the project remains necessary, because nobody runs request files on every change.

### Key points

- With a data source, the IDE checks SQL in strings and completes names of columns.
- Set production connections to read-only.
- `.http` files hold requests and checks, and private values belong in a file that is not committed.
- With remote development, the IDE runs on the server and only the display is local.

### Questions

Question: What is the advantage of request files over a separate program for API requests?
Answer: They are text in the repository, so they are reviewed, versioned and changed together with the code. A new colleague finds working examples. For non-developers or large shared collections, a separate program can be better.

Question: How do you protect yourself against changing production data from the IDE?
Answer: I use an account that can only read, set the data source to read-only, and give it a clear color. If a change is needed, it goes through a reviewed migration or script and not through a cell in the data view.

Question: When is remote development better than a powerful laptop?
Answer: When the project is too large for local machines, when the code or data must stay in the company's network, or when many people need an equal environment. It needs a stable connection and a server with enough memory for each developer.

## Shared rules: code style, inspections and the project folder
Five developers with five sets of rules produce noise in each review. The IDE can carry the rules of the team, if you commit the right files, and the build checks the same rules, so that they hold for everyone.

### What is in .idea

The project settings live in the folder `.idea`. Part of it belongs to the team and part only to you.

| Commit | Do not commit |
|---|---|
| `codeStyles/` | `workspace.xml`: open files, window layout |
| `inspectionProfiles/` | `shelf/` |
| `runConfigurations/` or `.run/` | `dataSources.local.xml` and other local files |
| `vcs.xml`, `encodings.xml` | `modules.xml`, `*.iml` if Maven or Gradle creates them |

A `.gitignore` for it:

```text
.idea/workspace.xml
.idea/shelf/
.idea/dataSources.local.xml
.idea/modules.xml
*.iml
```

Some teams ignore `.idea` completely and keep the rules in other files. This is fine too, if those files exist. What does not work is to commit everything, since `workspace.xml` changes every minute and causes conflicts.

### Code style

Under "Editor", "Code Style", you set layout rules and store them in the **project** and not in your IDE. In addition, use `.editorconfig`. The IDE reads it, and so do other editors. It wins over the settings in the IDE, so a rule that "does not work" may be set there.

If the project has its own formatter, such as Prettier, Black, ktlint or google-java-format, let the IDE call that one, by built-in support or a plugin. Two formatters that disagree are worse than none. "Actions on Save" can format and remove unused imports, for the whole file or only for **changed lines**, which is better in old code.

### Inspections for the team

Under "Inspections", make a profile for the project. Choose few rules and set their severity: what must never happen is an error, and the rest is a warning. Commit the profile.

To check it on the build server, there are two ways. The IDE has a command line form of "Inspect Code", which needs an IDE there. And Qodana is a tool from the same vendor that runs these inspections in a container. Many teams use the linter of the language in place of both, and let the IDE show its results. The tool matters less than the principle: **the build decides, and the IDE helps early**.

### Structural search

Your project has rules that no tool knows, for example "never create a `Date` directly, use our clock". "Edit", "Find", "Search Structurally" finds code by its **shape**:

```text
Search template:    new Date($args$)
                    (args: count from 0 to unlimited)

Search template:    try { $body$; }
                    catch ($Type$ $e$) { }
```

The names between dollar signs are variables with conditions, such as how many, which type, or which text. The second template finds an empty `catch` block with any content of the `try`, if you set the count for `body` to unlimited. A text search could not do this, because spaces, line breaks and names differ.

"Replace Structurally" rewrites the matches, for example `new Date($args$)` into `clock.now()`. And a structural search can be **saved as an inspection** with a message of your own. It then marks new cases while a colleague types, and it is part of the committed profile.

### Introducing rules into old code

1. Agree on the smallest set that helps.
2. Repair one rule in the whole code, in its own commit.
3. Switch it on as an error in the build.
4. Then the next one.

If you switch on everything at once, you get 5,000 marks, and after a week nobody looks.

### Exercise

In your team, the method `Logger.error(e.getMessage())` appears often. It loses the stack trace. The right form is `Logger.error("...", e)`. How do you find all places, and how do you stop new ones?

### Solution

Use a structural search with the template `$log$.error($e$.getMessage())`, and the type condition `Throwable` for `e`. The results are repaired by hand, since each place needs a useful text. An automatic replacement could write only an empty phrase. Then save the search as an inspection with the message "Pass the exception, so that the stack trace is logged", severity error, in the project's profile, and commit it. If the build uses a linter that can express this rule, add it there as well, for people with other editors.

### Key points

- Commit code style, inspection profiles and shared run configurations, and ignore `workspace.xml` and other personal files.
- `.editorconfig` works in all editors and wins over the IDE's own style settings.
- Keep one formatter, and let the build check the rules.
- Structural search finds code by shape and can become an inspection of your own.

### Questions

Question: Which parts of the `.idea` folder should a team commit, and which not?
Answer: Shared rules: code style, inspection profiles, run configurations. Not personal state such as `workspace.xml`, and not module files that the build tool creates, because they differ on each machine and cause conflicts. Data source files with local details stay out as well.

Question: How would you enforce a rule that is special to your project?
Answer: I describe the pattern as a structural search and save it as an inspection with a clear message in the shared profile. For the build, I add the same rule to the linter or run the inspections there. The message should say what to do instead.

Question: Half of the team uses another editor. How do you keep the code uniform?
Answer: The rules must not live only in the IDE. I use `.editorconfig`, one formatter with a fixed version, and a linter, all in the repository and in the build. Each editor calls the same tools, and the build is the judge.

## Settings, plugins, speed and wrong results
The IDE is a large program, and it will be slow or wrong one day. Most people then clear the caches, wait ten minutes and hope. There is a better order.

### Settings that you should know

Ctrl+Alt+S (Mac: Cmd+comma) opens the settings, and the search field at the top is the way to use them. Some apply to the IDE and some to the current project. The latter have a small mark beside them. Settings can be synchronized between your computers through an account, or exported to a file.

**Keymap**: search for an action by name, or click the magnifying glass and press a key to see what it does. There are keymaps for people who come from Eclipse or VS Code, and the plugin IdeaVim gives you Vim's modes, with a file `~/.ideavimrc` for settings. The plugin "Key Promoter X", and also the tip in the IDE itself, shows the shortcut when you use the mouse.

**Plugins** add languages and tools. Each runs inside the IDE and can slow it down or read your code. Install few, remove unused ones, and switch off built-in ones for technologies that you never use. This shortens the start as well.

### When it is wrong

A class is red, but the build works. Work from the cheap to the expensive:

1. **Is the index complete?** Look at the progress bar.
2. **Reload the build project.** The IDE copies modules and libraries from Maven, Gradle or `package.json`. After a change there, use the reload button in the build window. This is the most common cause.
3. **Check the language level, JDK or interpreter.** Does the project use version 21, and the IDE version 17?
4. **Generated code.** Has the build made it already, and is its folder marked as a source folder?
5. **"Repair IDE"** in the "File" menu goes through several steps one by one and asks after each whether the problem is gone.
6. **"Invalidate Caches"** last. It throws the index away and builds it again, which takes long and hides the cause. It may also delete Local History if you select that box, so read the options.

### When it is slow

Look at what the IDE is doing. A click on the progress bar shows the running tasks. Then:

| Symptom | Usual cause | Repair |
|---|---|---|
| indexes for a long time, again and again | build output, data or `node_modules` is not excluded | mark as excluded |
| pauses of some seconds while typing | too little memory | raise the limit, see below |
| slow only in one large file | heavy inspections | reduce highlighting for this file |
| slow on Windows | the virus scanner reads each file | exclude project and IDE folders, if you are allowed to |
| slow since a certain day | a plugin or an update | disable plugins one by one |

The memory limit is in "Help", "Change Memory Settings". You can show a **memory indicator** in the status bar by a right-click on it. If it is always near the limit, 4 GB in place of 2 GB helps. Much more than needed does not make it faster, and it takes memory from your program and browser. Closing projects that you do not use helps at once, since each open project has its index in memory.

"Power Save Mode" in the "File" menu stops checks in the background, which is useful on battery. If errors are suddenly no longer marked, check whether it is on.

### Finding the cause with logs

"Help", "Show Log" opens the folder with `idea.log`. Exceptions there name the plugin. If the IDE freezes, it writes files with the state of all threads into a folder beside the log. "Help" also offers a diagnostic tool that shows which plugin uses the processor. A report with these files to the maker of the plugin is worth ten that say "it is slow".

### Exercise

After you switched to another branch, hundreds of classes in a Gradle project are red. A colleague tells you: "Always invalidate caches after switching." What do you do, and what do you answer?

### Solution

I click the reload button of Gradle first. The other branch has other dependencies, and the IDE still has the list of the old one. In most cases this repairs it in less than a minute. Then I look at whether generated sources are missing, and run the build once. To my colleague I would say that clearing the caches works only because it also starts a reload, together with a full index that takes ten minutes. Gradle projects can also be set to reload automatically after changes to the build files.

### Key points

- Search in the settings, and learn which ones belong to the project.
- For wrong errors: index, reload the build project, language version, generated code, and only then caches.
- For speed: exclude folders, enough memory, few plugins, closed projects.
- The log names the plugin that causes trouble.

### Questions

Question: A class is red in the IDE, but the command line build works. Why is clearing the caches not the first step?
Answer: Usually the project model in the IDE is out of date, or the language version is wrong. Reloading the build project repairs this in seconds. Clearing the caches forces a long new index and does not correct a wrong setup.

Question: How do you make a slow IDE faster?
Answer: I look at what it is doing first. Then I exclude build output and data from the index, raise the memory limit if the indicator is always near the top, disable plugins I do not use, and close other projects. On Windows, the virus scanner is often a part of the problem.

Question: The IDE suddenly shows no more warnings in any file. What could be the reason?
Answer: Power Save Mode may be on, which stops checks in the background. Or highlighting was reduced for the files, or the index is still running. I look at the status bar and the "File" menu before I change any inspection settings.

## Project: improving old code step by step
You get a method that works and that nobody wants to touch. In this lesson you improve it with the tools of this course: tests first, then small refactorings, each one safe. Type it into your IDE and follow along.

### The starting point

```java
import java.util.List;

public class Main {
    static String process(List<String> l) {
        int t = 0;
        String r = "";
        for (int i = 0; i < l.size(); i++) {
            String[] p = l.get(i).split(";");
            if (p.length == 3) {
                int x = Integer.parseInt(p[1]) * Integer.parseInt(p[2]);
                if (x > 1000) {
                    x = x - x / 10;
                }
                t = t + x;
                r = r + p[0] + "=" + x + ",";
            }
        }
        return r + "total=" + t;
    }

    public static void main(String[] args) {
        List<String> lines = List.of("pen;5;30", "desk;600;2", "broken");
        System.out.println(process(lines));
    }
}
```

Output:
```text
pen=150,desk=1080,total=1230
```

It reads order lines, computes a price for each with a discount for large amounts, and builds a text.

### Step 1: hold on to the behavior

Before you change anything, write a test that records what the method does **today**, also for the odd case, the broken line that is skipped. Ctrl+Shift+T creates the test class. Such a test is called a characterization test. It does not ask whether the behavior is good. Commit.

### Step 2: names

Shift+F6 on `process`, `l`, `t`, `r`, `p` and `x`: `summary`, `lines`, `total`, `report`, `fields`, `amount`. Run the test. Commit. This alone makes half of the difference for the reader.

### Step 3: a better loop

Put the cursor on the `for` and press Alt+Enter: "Replace with enhanced 'for'". The index disappears.

### Step 4: a type for the data

`fields[1]` says nothing. Write `OrderLine.parse(line)` at the place where you want it, and let Alt+Enter create what is missing. A **record** is a short form for a class that only holds values. Then select the discount and extract it into a method of the record, or move it there with F6.

### Step 5: separate computing from printing

The method adds up **and** builds a text. Extract Method refuses to take out one of them, because both change in the same loop. So you split the loop first: one that collects the lines, one that sums, and one that makes the text. Alt+Enter on a loop also offers "Split into 2 loops" for some cases.

The result:

```java
import java.util.List;
import java.util.stream.Collectors;

public class Main {
    record OrderLine(String name, int price, int count) {
        private static final int DISCOUNT_LIMIT = 1000;

        static OrderLine parse(String line) {
            String[] fields = line.split(";");
            return new OrderLine(fields[0], Integer.parseInt(fields[1]),
                    Integer.parseInt(fields[2]));
        }

        static boolean isValid(String line) {
            return line.split(";").length == 3;
        }

        int amount() {
            int full = price * count;
            return full > DISCOUNT_LIMIT ? full - full / 10 : full;
        }
    }

    static String summary(List<String> lines) {
        List<OrderLine> orders = lines.stream()
                .filter(OrderLine::isValid)
                .map(OrderLine::parse)
                .toList();
        int total = orders.stream().mapToInt(OrderLine::amount).sum();
        String report = orders.stream()
                .map(order -> order.name() + "=" + order.amount() + ",")
                .collect(Collectors.joining());
        return report + "total=" + total;
    }

    public static void main(String[] args) {
        List<String> lines = List.of("pen;5;30", "desk;600;2", "broken");
        System.out.println(summary(lines));
    }
}
```

Output:
```text
pen=150,desk=1080,total=1230
```

It is longer, and it is better: each part has a name, the discount can be tested alone, and the reading of the format is in one place. The output is the same, and this is the proof that it was a refactoring.

### Step 6: now the behavior

Only now, and in separate commits, talk about behavior. Should a broken line be skipped in silence? Probably it should be reported. This is a decision for the people who use the report, not for you alone. In the new structure, the change is one place.

### What the review sees

Six small commits, each with one idea. The reviewer can read "Rename" and "Extract" quickly, because the IDE did them and the tests are green. The time goes into the one commit that changes behavior.

### Exercise

Add a rule to the new version: an order line with more than 100 pieces gets 20 percent off in place of 10, also below the limit of 1000. Where does the change go, and which test do you write first?

### Solution

The change goes only into `amount()`. First come tests for `new OrderLine("clip", 1, 150).amount()` with the expected value 120, and for the borders: exactly 100 pieces and exactly 1000 as a price. Then the code:

```java
int amount() {
    int full = price * count;
    if (count > 100) {
        return full - full / 5;
    }
    return full > DISCOUNT_LIMIT ? full - full / 10 : full;
}
```

In the old version, you would have had to change the middle of a loop that also builds a text, and you could have tested the rule only through the complete output.

### Key points

- Write tests that record today's behavior before you change old code.
- Start with names, then structure, and change behavior only at the end, in its own commit.
- When extracting is refused, split the loop or the task first.
- Same output before and after is the proof of a refactoring.

### Questions

Question: You must change a long method without tests. How do you begin?
Answer: I write a few tests that record what it does now, with real input and the odd cases. Then I refactor in small steps with the IDE, run the tests after each, and commit. Only when the structure allows it do I make the change that was asked for.

Question: Your refactored version has more lines than before. Why is it still better?
Answer: Lines are not the goal. Each part now has a name and one task, so it can be read, tested and changed alone. The next rule changes one method and not the middle of a loop. If a part had no use, I would inline it again.

Question: What is a characterization test?
Answer: A test that records the present behavior of existing code, whether it is right or not. It protects me during a restructuring. When the behavior should change later, I change the test on purpose, and everybody can see it in the diff.
