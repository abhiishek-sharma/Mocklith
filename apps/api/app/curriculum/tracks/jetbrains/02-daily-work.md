---
title: Refactoring, running, debugging and Git
level: intermediate
---

## Rename, extract and inline
Good names and short methods do not appear in the first draft. You get them by changing code again and again, and you do that only if it is quick and safe. This is the strongest side of these IDEs.

### Three refactorings for every day

A **refactoring** changes the structure of code and not its behavior.

| Refactoring | Windows, Linux | Mac |
|---|---|---|
| Rename | Shift+F6 | Shift+F6 |
| Extract Method | Ctrl+Alt+M | Cmd+Option+M |
| Extract Variable | Ctrl+Alt+V | Cmd+Option+V |
| Extract Constant | Ctrl+Alt+C | Cmd+Option+C |
| Extract Field | Ctrl+Alt+F | Cmd+Option+F |
| Extract Parameter | Ctrl+Alt+P | Cmd+Option+P |
| Inline | Ctrl+Alt+N | Cmd+Option+N |
| Refactor This, a list | Ctrl+Alt+Shift+T | Ctrl+T |

If you learn only one, take the last: it shows which refactorings are possible here.

**Rename** changes the declaration and all uses. For a class it also renames the file, and it can rename related things, such as a variable `orderService` or a test class. In the options, you can include comments and strings, or see a preview first.

**Extract** gives a name to a part of the code. **Inline** is the opposite: it puts the content back where the name was used. Both together let you try out structures. If an extracted method turns out to be useless, inline it.

### An example in four steps

```java
public class Main {
    static String receipt(int cents, int count, boolean member) {
        int sum = cents * count;
        if (member && count >= 3) {
            sum = sum - sum / 10;
        }
        return "Total: " + sum / 100 + "." + String.format("%02d", sum % 100);
    }

    public static void main(String[] args) {
        System.out.println(receipt(250, 4, true));
    }
}
```

Output:
```text
Total: 9.00
```

1. Select `member && count >= 3`, use Extract Method, and name it `hasDiscount`.
2. Put the cursor on `10`, use Extract Constant, and name it `DISCOUNT_DIVISOR`.
3. Select the formatting expression after `"Total: " +`, use Extract Method, and name it `formatCents`.
4. Select the lines that compute `sum`, use Extract Method, and name it `total`.

```java
public class Main {
    private static final int DISCOUNT_DIVISOR = 10;

    static String receipt(int cents, int count, boolean member) {
        return "Total: " + formatCents(total(cents, count, member));
    }

    private static int total(int cents, int count, boolean member) {
        int sum = cents * count;
        if (hasDiscount(count, member)) {
            sum = sum - sum / DISCOUNT_DIVISOR;
        }
        return sum;
    }

    private static boolean hasDiscount(int count, boolean member) {
        return member && count >= 3;
    }

    private static String formatCents(int sum) {
        return sum / 100 + "." + String.format("%02d", sum % 100);
    }

    public static void main(String[] args) {
        System.out.println(receipt(250, 4, true));
    }
}
```

Output:
```text
Total: 9.00
```

The IDE found the parameters and the return values. When a selection writes to two variables that are needed later, a simple extraction is not possible in Java, since a method returns one value. Then the IDE says which variables are the problem, or it offers a small class that holds both. This is a hint about the design: the part does two things.

If the same code occurs again elsewhere, the IDE offers to replace the duplicates by a call. Look at each one before you agree, since two equal pieces do not always mean the same thing.

### Names are the work

The machine moves the code. You decide what it means. A good moment to extract is when you are about to write a comment above some lines. The comment is often the name of the method.

> With Ctrl+Z, you can undo a refactoring over many files as one step.

### Exercise

In the first version above, a colleague extracted the line `int sum = cents * count;` into a method `multiply`. Undo this idea with a refactoring, and explain why it was not a good one.

### Solution

Put the cursor on the method `multiply` and use Inline, Ctrl+Alt+N. The IDE replaces each call by `cents * count` and removes the method. The method was not useful, because its name says exactly what the code already says. A name should tell the **meaning**, such as `priceBeforeDiscount`, or it only makes the reader jump to another place.

### Key points

- Rename with Shift+F6, extract with Ctrl+Alt+M or V, and inline with Ctrl+Alt+N.
- "Refactor This" lists everything that is possible at the cursor.
- The IDE finds parameters and callers, and you choose the names.
- If a part cannot be extracted because it changes two variables, it does two things.

### Questions

Question: Which refactorings do you use every day, and why?
Answer: Rename, because the first name is seldom the best, and Extract Method and Extract Variable, to give names to parts of a long function. Inline takes back what did not help. The IDE updates all uses, so the risk is small and I do it often.

Question: Why does the IDE sometimes refuse to extract selected lines into a method?
Answer: The selection may change several variables that are used afterwards, contain a jump such as `return` or `break` in only some paths, or not be a complete statement. I select another part, or first restructure the code so that it computes one result.

Question: What do you check before you accept the offer to replace duplicates?
Answer: Whether the places are equal because they mean the same, or only by chance. If two rules happen to use the same formula today but may change separately, they should stay separate.

## Changing signatures, moving code and the limits
Renaming is harmless. Adding a parameter to a method with sixty callers is not, if you do it by hand. The larger refactorings do such work in one step. You need to know what they cannot see.

### Change Signature

Ctrl+F6 (Mac: Cmd+F6) on a method opens a window with its name, return type and parameters. You can add, remove, reorder and rename them. For a new parameter you give a **default value**, which the IDE writes into all existing calls.

```java
// before
void send(String address, String text)

// after: new parameter "urgent" with the default value false
void send(String address, String text, boolean urgent)

// every existing call becomes
send(customer.address(), message, false);
```

"Delegate via overloading method" keeps the old method and lets it call the new one. This is the right choice when other projects use your code, because they do not break.

If you simply edit the parameters in the text, the IDE often offers the same, with a small mark at the side to update the callers.

### Move and Safe Delete

| Refactoring | Windows, Linux | Mac |
|---|---|---|
| Move class, method or file | F6 | F6 |
| Copy | F5 | F5 |
| Safe Delete | Alt+Delete | Cmd+Delete |
| Change Signature | Ctrl+F6 | Cmd+F6 |

**Move** updates packages, imports and references. **Safe Delete** first looks for uses, also in text if you wish, and shows them in place of deleting.

Further ones exist for classes, in the menu "Refactor": Extract Interface, Pull Members Up, Push Members Down, Introduce Parameter Object (many parameters become one class), and Replace Constructor with Factory Method. You need them seldom, so remember only that they exist.

### Preview

For large changes, press "Preview" in place of "Refactor". You get the list of all places, can exclude some, and then "Do Refactor". The IDE also warns about **conflicts**, for example that a method with this name already exists or that a private member would no longer be reachable. Read this list. It is the part that a person would miss.

### What the IDE cannot see

- Names built from strings: `getattr(obj, "get_" + field)` in Python, reflection in Java.
- Templates, SQL and configuration files, unless the IDE knows the framework.
- Data that is already stored: a renamed field changes the JSON key or the column name, and old data no longer fits.
- Other repositories and services that use your interface.
- In languages with dynamic types, the type of a variable without a hint. Then the IDE guesses from the name and shows such places separately as "dynamic usages".

```python
class Order:
    def __init__(self, total):
        self.total = total


def read(obj, field):
    return getattr(obj, field)


print(read(Order(12), "total"))
```

Output:
```text
12
```

If you rename the attribute `total` in this program, the string `"total"` in the last line may stay, and the program fails at run time. So after each larger refactoring: search for the old name as text, run the tests, and read the diff.

### Order of work

For a change to an interface that others use, do not do it in one step:

1. Add the new form beside the old one.
2. Move the callers, in one or several commits.
3. Mark the old form as deprecated, and wait until nobody uses it.
4. Remove it with Safe Delete.

The IDE does steps 1, 2 and 4 in seconds. Step 3 is a matter between people.

### Exercise

A Java library that three other teams use has the method `find(String name)`. You need a second parameter `boolean exact`, and today's behavior is `exact = true`. Describe the steps with the IDE.

### Solution

Ctrl+F6 on `find`, add `boolean exact` with the default value `true`, and choose to delegate via an overloading method. Now both forms exist, and the old one calls `find(name, true)`. The other teams' code still compiles and behaves the same. Mark the old one as deprecated with a hint to the new one, publish it, and remove it in a later major version. If you had chosen "Modify" alone, the callers in your own project would be updated, and those in the three other projects would break.

### Key points

- Change Signature adds a parameter and writes a default value into all calls.
- Keep an overload that delegates when others outside of the project use the method.
- Use Preview for large changes and read the conflicts.
- Strings, reflection, stored data and other repositories are invisible, so search for the text and run the tests.

### Questions

Question: You need a new parameter in a method with 60 callers. How do you do it?
Answer: With Change Signature. I add the parameter with a default value that keeps the present behavior, look at the preview, and let the IDE update the calls. If others outside the project use the method, I keep the old form as an overload that delegates.

Question: Why should you still run the tests after a rename done by the IDE?
Answer: The IDE updates the uses it can see. Names in strings, reflection, templates, stored data or other repositories may be missed, and with dynamic types it sometimes has to guess. The tests catch what the tool could not know.

Question: You rename a Java field, everything compiles, and afterwards old saved data cannot be read. Why?
Answer: The field name was also the key in the stored format, for example JSON. The refactoring changed the code but not the data. I would keep the old key with an annotation or a mapping, and in general separate the stored form from the class.

## Run configurations, tests and coverage
You press the green arrow, and the program runs. Behind the arrow is a record that says what is started and how. When you know this record, you can answer the question "why does it work here and not there?"

### What a run configuration is

A **run configuration** stores the main class or script, program arguments, environment variables, the working directory, the interpreter or JDK, and steps before the start. The IDE makes a temporary one when you click the arrow beside a main function or a test. You find them in the list at the top right, under "Edit Configurations".

| Action | Windows, Linux | Mac |
|---|---|---|
| run the last one | Shift+F10 | Ctrl+R |
| debug the last one | Shift+F9 | Ctrl+D |
| run what the cursor is in | Ctrl+Shift+F10 | Ctrl+Shift+R |
| run anything | Ctrl twice | Ctrl twice |

"Run Anything" accepts a configuration, a Gradle task, an npm script or a command.

An example:

```text
Name:                   Import orders
Script:                 import_orders.py
Parameters:             --file sample.csv
Working directory:      $PROJECT_DIR$
Environment variables:  SHOP_MODE=test
Interpreter:            Project default
Store as project file:  on
```

Two hints for daily use. If a program reads a file by a relative path and does not find it, look at the working directory. And if you need three programs at once, such as database, server and worker, use the type **Compound**, which starts several configurations.

### Sharing them

By default a configuration is yours alone. With "Store as project file", it is saved in the folder `.run` or in `.idea/runConfigurations`, and you can commit it. Then everybody has the same buttons. No secrets go into it. Environment variables can come from a file that is not committed, if your IDE or a plugin supports it.

### IDE or build tool?

In a Maven or Gradle project, there are two ways to build and run: the IDE's own compiler, or the build tool. By default, IntelliJ IDEA lets Gradle do the work in Gradle projects. The setting is under "Build Tools", "Gradle". The IDE's way starts faster, and the build tool's way is the same as on the build server. When something works in one and fails in the other, compare the language version, the flags, generated sources, environment and working directory. The build tool is the reference.

### Tests

Click the arrow beside a test, a class or a folder. The tool window shows a tree with times and results.

- **Rerun Failed Tests** repeats only those that failed.
- **Toggle auto-test** runs them again after each change.
- For a failed comparison, "Click to see difference" opens expected and actual side by side. With long texts this saves much time.
- Ctrl+Shift+T goes from a class to its test and offers to create one.
- "Repeat" in the options runs a test many times, or **until it fails**. This is the tool against tests that fail only sometimes.

### Coverage

"Run with Coverage" marks lines beside the text: green was executed, red was not. Use it to find a forgotten case, such as an error path. Do not use the percentage as a goal, since a test without a check also makes lines green.

### Exercise

A test fails about one time in fifty on the build server. How do you use the IDE to catch it?

### Solution

Open the configuration of the test, and choose under its options to repeat it "Until failure". Set a breakpoint for the exception, or start it in debug mode, so that it stops when the check fails and shows all values at that moment. If it never fails alone, run the whole class or package this way, because another test may leave something behind. Typical causes are the time, a random order, shared state, and a wait that is too short. When the cause is known, repair it. Do not just add a repeat to the build.

### Key points

- A run configuration holds program, arguments, environment, working directory and interpreter.
- Store it as a project file to share it, without secrets.
- When IDE and build tool differ, compare their settings, and take the build tool as the reference.
- Run a test "until failure" to catch one that fails sometimes.

### Questions

Question: A program works from the IDE's run button but fails from the build tool. What would you compare?
Answer: Language version, arguments, environment variables, working directory and the class path or packages. The run configuration may supply something that the build does not. The build tool is the reference, so I change the project until it works there.

Question: What does coverage tell you, and what does it not tell you?
Answer: It shows which lines ran during the tests, so red lines are certainly untested. Green lines are only executed, and nobody knows whether a test checked the result. I use it to find forgotten cases and not as a measure of quality.

Question: How do you give a new team member the way to start the project?
Answer: I store the run configurations as project files and commit them, with safe default values. The README names the one to start first. The commands behind them also exist in the build tool, so people without this IDE can use them.

## The debugger, from the first stop to evaluating code
The debugger of these IDEs is a reason why many people use them. The first steps take five minutes to learn. This lesson covers them and the features with which you test an idea without changing the code.

### Stopping and stepping

Click beside a line number, or press Ctrl+F8 (Mac: Cmd+F8), to set a breakpoint. Start with Shift+F9 (Mac: Ctrl+D). The program stops **before** the marked line.

| Action | Key |
|---|---|
| step over: next line | F8 |
| step into a call | F7 |
| choose which call to enter | Shift+F7 |
| step out of the method | Shift+F8 |
| run to the cursor | Alt+F9 (Mac: Option+F9) |
| go on | F9 (Mac: Cmd+Option+R) |
| evaluate an expression | Alt+F8 (Mac: Option+F8) |
| all breakpoints | Ctrl+Shift+F8 (Mac: Cmd+Shift+F8) |

**Smart Step Into**, Shift+F7, helps in lines such as `save(convert(read(file)))`: you choose the call that you want to enter, and do not walk through the others.

### What you see

The IDE writes the values into the text, in gray behind each line, so you often do not need the variables window at all. The **frames** at the left list the calls that led here. Select an earlier one to see its variables. In the variables window, you can open objects, set a value with F2, and mark an object with a label, to recognize it later in other places.

### Evaluate Expression

Alt+F8 opens a field in which you can run any code at this place: `items.size()`, `order.getTotal() * 2`, or several lines. So you can test the corrected line **before** you write it.

An example. This program prints a wrong average:

```java
import java.util.List;

public class Main {
    static double average(List<Integer> values) {
        int sum = 0;
        for (int value : values) {
            sum += value;
        }
        return sum / values.size();
    }

    public static void main(String[] args) {
        System.out.println(average(List.of(3, 4)));
    }
}
```

Output:
```text
3.0
```

Set a breakpoint on the `return` line. The gray text shows `sum: 7`, so the loop is right. Evaluate `sum / values.size()`: the answer is 3. Evaluate `(double) sum / values.size()`: 3.5. Now you know the cause, a division of two whole numbers, and the repair, without a second start.

Evaluating code really **runs** it. If you evaluate `queue.poll()`, an element is gone. A watch on such a call changes the program at each step.

### Dropping a frame and changing code

"Reset Frame", or "Drop Frame", throws the current method call away and goes back to the place where it was called, so you can step through it again. Changes to objects and files are not taken back.

In Java, the IDE can load a changed method into the running program, called **HotSwap**: build during the session, and new calls use the new code. Changed method bodies work, while new methods or fields need a restart or special tools.

### Debugging tests

The simplest way to debug a method in a large application is a test that calls it. Right-click the test, choose "Debug", and you are at the right place in seconds, with fixed data.

### Exercise

In the program above, stop in the loop only at the second value, and find out the value of `sum` at that moment, without pressing F9 several times.

### Solution

Set a breakpoint at `sum += value;`, right-click it, and enter the condition `value == 4`. The debugger now stops once, and the gray text shows `sum: 3`. The value 4 has not been added yet, because the program stops before the line runs. You could also set the breakpoint to stop at its second pass with "Pass count" 2.

### Key points

- F8 steps over, F7 into, Shift+F8 out, and F9 goes on (on a Mac, Cmd+Option+R).
- Shift+F7 lets you choose a call in a line with several.
- Alt+F8 runs any expression in the stopped program, so you can test a repair before writing it.
- Evaluated code has real effects, so avoid calls that change something.

### Questions

Question: What is Evaluate Expression, and what do you have to be careful about?
Answer: It runs code in the context of the stopped program, with access to all variables there. I use it to check an assumption or to try a corrected formula. It really runs, so a call that changes state, such as removing an element, changes the program.

Question: How do you debug a deep function in a large application quickly?
Answer: I write or take a test that calls this function with the data from the problem, and debug the test. It starts in seconds, and the input stays the same. Afterwards the test remains and guards the repair.

Question: You stepped too far and missed the interesting place. Do you have to start again?
Answer: Often not. "Reset Frame" goes back to the call of the current method, and I can step through it again. It does not take back changes to objects or files, so if the method changed its input, the second run may be different.

## Git in the IDE, Local History and the Shelf
You can use these IDEs without ever using their Git features. But three things are better here than on the command line: choosing parts of a change, solving conflicts, and getting back something that Git has never seen.

### Committing

Ctrl+K (Mac: Cmd+K) opens the commit window. Select a file to see the difference. In this comparison, each changed piece has a check box, so you can commit **some of them** and leave the others. Before the commit, the IDE can reformat, optimize imports, inspect the code or run tests, as chosen behind the gear.

Ctrl+Shift+K (Mac: Cmd+Shift+K) shows what will be pushed: a last look at the list of commits. Ctrl+T (Mac: Cmd+T) updates from the server.

A **changelist** is a named group of changed files. By default there is one. Put changes that must stay on your computer, such as a local setting, into a list of their own, and they will not slip into a commit. If you prefer to work with Git's staging area, you can switch to that in the Git settings.

### Reading history

- "Annotate with Git Blame", by right-click beside the line numbers, shows for each line the author, date and commit. Click it to see the whole commit. A right-click there offers the state before this commit, so you can go further back.
- "Show History for Selection" follows only the selected lines through time. This is the best tool for "since when is this condition here, and why?"
- The Git window (Alt+9) shows the log with filters for branch, author, path and text.

### Changing commits that are not pushed

In the log, the context menu of a commit offers "Edit Commit Message", "Squash Commits", "Drop Commit" and "Interactively Rebase from Here". They change history, so use them only for commits that nobody else has. "Undo Commit" takes back the last one and keeps the changes.

### Conflicts

At a conflict, "Resolve", "Merge" opens three columns: yours, the **result** in the middle, and theirs. Arrows take a piece from the left or the right, and you can type in the middle. The button with the magic wand applies all changes that do not conflict. Do this first, and what stays are the real decisions. Before you press "Apply", read the middle column once from top to bottom.

### Shelf and stash

You are in the middle of something, and an urgent bug arrives. Git's **stash** puts your changes away. The **Shelf** of the IDE does the same, but it can take single files or pieces, has a comment, and shows its content. It lies in the project folder on your computer and not in Git, so it does not move to another computer.

### Local History

Right-click a file or a folder and choose "Local History", "Show History". The IDE records every change, with times and labels such as test runs, **without** Git. You can compare with any older state and take back single pieces or a deleted file. It has saved the work of many people who deleted the wrong thing before the first commit.

Its limits: it exists on this computer only, keeps some working days by default, and can be lost when you clear the caches. It is a net for accidents and not a replacement for commits.

### Exercise

You deleted a method an hour ago, have not committed since yesterday, and undo no longer reaches so far. Bring back only this method and keep all other changes.

### Solution

Right-click in the file, "Local History", "Show History". Go down the list to a state from before the deletion, about an hour ago. The comparison shows the old state at the left and today's at the right. At the missing method, press the arrow that copies this piece to the right side. All other changes stay. "Revert" for the whole state would have taken back everything since then. Commit now.

### Key points

- In the commit window you can choose single pieces of a file, and changelists keep private changes apart.
- "Show History for Selection" tells why a line is as it is.
- In the merge window, apply the changes without conflicts first, then decide the rest.
- Local History brings back work that was never committed, but only on this computer and for some days.

### Questions

Question: You find a strange condition in old code. How do you find out why it is there?
Answer: I use the annotations to find the commit that added it, read its message and the linked ticket, and look at the other files in the same commit. "Show History for Selection" follows the lines through later changes. If I still do not know, I ask the author before I remove it.

Question: What is the difference between Local History and Git?
Answer: Local History records all changes on my computer by itself, for a limited time. Git stores what I commit, with a reason, for good, and shares it with others. The first helps after an accident, and the second is the history of the project.

Question: When do you use the Shelf and when a branch?
Answer: The Shelf or the stash is for putting unfinished changes away for some hours. If the work goes on for days, or if somebody else should see it, I commit it to a branch, because that is safe and has a history.
