---
title: First days in the IDE
level: basic
---

## The IDE family, projects and the index
JetBrains makes a family of development environments that share one base. If you know one, you know most of the others. They are heavier than a simple editor, because they read and understand your whole project. This lesson explains what happens when you open a project, and why the first minutes decide whether the IDE is a help or a pain.

### Which one

| IDE | Main use |
|---|---|
| IntelliJ IDEA | Java, Kotlin and other JVM languages |
| PyCharm | Python |
| WebStorm | JavaScript and TypeScript |
| GoLand | Go |
| CLion | C and C++ |
| Rider | .NET and Unity |
| PhpStorm, RubyMine, RustRover | PHP, Ruby, Rust |
| DataGrip | databases |

Android Studio is built on the same base. An **IDE**, an integrated development environment, has editor, build, debugger, tests and Git in one program. Some features, for example for certain web frameworks or databases, need a subscription, and others are free. This changes from time to time, so look at the official comparison before you decide. A small program, the Toolbox App, installs the IDEs and keeps several versions side by side.

### Opening a project

Choose "Open" and pick the **top folder** of the project, or its build file, such as `pom.xml` or `build.gradle.kts`. When you choose the build file of a Java project, open it "as project". The IDE then takes modules, source folders and libraries from the build tool. Do not set these by hand if a build tool describes them, since your changes would be lost at the next reload.

IDEs that belong to one language ask for a little more:

- PyCharm needs a **Python interpreter**, best a virtual environment for the project.
- IntelliJ IDEA needs a **JDK**, the Java development kit, in "Project Structure".
- WebStorm needs Node.js, and it reads `package.json`.

### The index

After opening, a progress bar at the bottom says "Indexing". The IDE reads all files, also libraries, and builds a kind of catalog: which classes, functions and names exist, and where they are used. From this **index** come search, navigation, completion and error checks.

Three facts follow:

1. While it runs, results are incomplete. Wait before you judge a red line.
2. It needs time and memory, and mostly at the first opening. Later, only changed files are read.
3. It should not read what you did not write. Right-click folders with build output or data, and choose "Mark Directory as", then "Excluded".

### Source folders

"Mark Directory as" has more entries: **Sources Root**, **Test Sources Root** and **Resources Root**. They tell the IDE from which folder package names begin. In a Python project with the code in `src`, imports are red until `src` is marked as a sources root. With Maven and Gradle, this happens by itself.

### The window

| Part | Windows, Linux | Mac |
|---|---|---|
| Project tree | Alt+1 | Cmd+1 |
| Problems | Alt+6 | Cmd+6 |
| Git window | Alt+9 | Cmd+9 |
| Terminal | Alt+F12 | Option+F12 |
| Editor only, all else hidden | Ctrl+Shift+F12 | Cmd+Shift+F12 |
| Settings | Ctrl+Alt+S | Cmd+comma |

Esc always brings the cursor back into the editor. A small mark at the top right of the editor shows the number of problems in this file, or a green check.

There is no save button to press. The IDE saves by itself when you leave the window or run something. **Local History** keeps older states of your files on this computer.

> The shortcuts in this course are the ones of the default keymaps "Windows" and "macOS". On Linux, some of them belong to the desktop, such as Ctrl+Alt+L, which often locks the screen. Change them on one side.

### Exercise

Open a project in the IDE for its language. Find out: which interpreter or JDK it uses, which folders are sources, and one folder that should be excluded.

### Solution

In PyCharm, the interpreter is shown in the Status Bar at the lower right. In IntelliJ IDEA, "Project Structure" (Ctrl+Alt+Shift+S, Mac: Cmd+semicolon) shows the JDK under "Project", and the source folders under "Modules". Source folders have their own color in the project tree. Candidates for exclusion are `build`, `dist`, `target`, `node_modules`, `.venv` and folders with data. Many of them are excluded already.

### Key points

- All IDEs of the family share one base, so what you learn carries over.
- Open the top folder or the build file, and let the build tool describe the project.
- The index is the source of search, navigation and checks, so wait until it is complete.
- Interpreter or JDK, source roots and excluded folders decide whether the IDE is right.

### Questions

Question: Right after you open a project, most of the code is marked as an error, although it builds. What are likely reasons?
Answer: The index may still be running, so the IDE does not know all names. Or the project setup is wrong: no JDK or interpreter selected, the build project not imported, or the source folders not marked. I check these before I change any code.

Question: What is an IDE, compared with an editor?
Answer: An IDE understands the project as a whole and brings build, debugger, tests, refactoring and version control in one program that fit together. An editor begins with text and gets such features from extensions. The IDE needs more memory and time to start, and gives more knowledge about the code.

Question: Why should you exclude folders from the project?
Answer: Everything that is not excluded is indexed. Build output, generated files and data make this slow, use memory, and put useless results in search and completion. Excluding them makes the IDE faster and the results better.

## Finding everything from the keyboard
The IDE knows every class, method, file and use in your project. The question is only how you ask. With about ten shortcuts, you can leave the project tree closed for hours.

### Search Everywhere

Press **Shift twice**. One box finds files, classes, symbols, actions, settings and Git commits. The tabs at the top limit the kind, and Tab goes from one to the next.

- Parts are enough: `ordser` or `OS` finds `OrderService`. Capital letters stand for the start of words.
- `order.java:42` opens line 42.

For a certain kind there are direct keys:

| You look for | Windows, Linux | Mac |
|---|---|---|
| a class | Ctrl+N | Cmd+O |
| a file | Ctrl+Shift+N | Cmd+Shift+O |
| an action or setting | Ctrl+Shift+A | Cmd+Shift+A |
| a text in all files | Ctrl+Shift+F | Cmd+Shift+F |
| recent files | Ctrl+E | Cmd+E |
| recent places, with code | Ctrl+Shift+E | Cmd+Shift+E |
| a member of this file | Ctrl+F12 | Cmd+F12 |

**Find Action** is the one to learn first. Type what you want, such as "wrap" or "line numbers", and it shows the command with its shortcut. Options can be switched on and off right in the list.

Ctrl+E is underrated. It lists the files you had open last, and typing filters the list. Ctrl+E and Enter jumps between two files.

### Following the code

| Question | Windows, Linux | Mac |
|---|---|---|
| Where is this declared? | Ctrl+B | Cmd+B |
| Which implementations exist? | Ctrl+Alt+B | Cmd+Option+B |
| Where is it used? | Alt+F7 | Option+F7 |
| Who calls this method, and who calls those? | Ctrl+Alt+H | Ctrl+Option+H |
| What does it do? (documentation) | Ctrl+Q | F1 |
| Show the source in a small window | Ctrl+Shift+I | Option+Space |
| Which class does this extend? | Ctrl+H | Ctrl+H |
| Go to the test, or back | Ctrl+Shift+T | Cmd+Shift+T |

Ctrl+B on a **declaration** shows the uses instead, so one key works in both directions. In code with interfaces, Ctrl+B leads to the interface and Ctrl+Alt+B to the class that does the work. The second is often what you want.

Alt+F7 opens a window that groups the uses: reading, writing, imports, in tests or in production code. For a field you can look only at the places that **write** it, which is a strong question when a value is wrong.

**Go back** with Ctrl+Alt+Left (Mac: Cmd+[), and forward with Ctrl+Alt+Right (Mac: Cmd+]). Ctrl+Shift+Backspace (Mac: Cmd+Shift+Backspace) goes to the last place where you changed something.

### Text search

Ctrl+Shift+F opens a window with a preview. Limit it to a module, a folder, a file type such as `*.xml`, or a **scope**, for example "Project Production Files" without tests. Case, whole words and regular expressions can be switched on. The arrow for the filter also offers "In String Literals" or "Except Comments", which plain text tools cannot do. Ctrl+Shift+R (Mac: Cmd+Shift+R) replaces.

### Bookmarks and errors

F11 (Mac: F3) sets a bookmark at a line, useful as a list of places while you investigate. F2 goes to the next problem in the file, and Shift+F2 to the previous one.

> You do not have to learn this table today. Take Shift twice, Ctrl+E and Ctrl+B for the first day, and Alt+F7 and Ctrl+Alt+Left for the second.

### Exercise

In any larger project: open a class by its initials, list its methods, go to one, find its callers, open a caller in a test, and return to the start, without the mouse.

### Solution

```text
Ctrl+N  OS  Enter            OrderService
Ctrl+F12  addI  Enter        the method addItem
Alt+F7                       uses, grouped
arrow keys, Enter            open one under "Tests"
Ctrl+Alt+Left (twice)        back
```

If you only want to look, Ctrl+Alt+F7 (Mac: Cmd+Option+F7) shows the uses in a small list without opening a window.

### Key points

- Shift twice searches everything, and Ctrl+Shift+A finds commands and settings.
- Capital letters of a name, such as `OS`, are enough to find a class.
- Ctrl+B goes to the declaration, Ctrl+Alt+B to the implementation, and Alt+F7 lists uses.
- Ctrl+Alt+Left returns, so jumping costs nothing.

### Questions

Question: How do you find the class that really does the work behind an interface?
Answer: I put the cursor on the call and use "Go to Implementation", Ctrl+Alt+B. If there are several, the IDE lists them. In a framework with injection I look at which one is configured, or set a breakpoint to see it at run time.

Question: A field has a wrong value. How can the IDE help you to find out who sets it?
Answer: Find Usages groups reading and writing access. I look at the writing places only, and then set breakpoints there, or a field watchpoint, which stops at every change. This is faster than reading the whole class.

Question: What is the difference between Search Everywhere and Find in Files?
Answer: Search Everywhere looks for names: files, classes, symbols, actions. It uses the index and forgives short forms. Find in Files searches for text inside the files, with regular expressions and filters such as comments or a certain scope.

## Writing code with completion and templates
In these IDEs you type much less code than you think. You say what you want, and the IDE writes the regular part. That requires a few keys and a small change of habit.

### Completion

Suggestions appear while you type. Ctrl+Space opens them by hand. What to press then makes a difference:

- **Enter** inserts the suggestion in front of the text that follows.
- **Tab** inserts it and **replaces** the word after the cursor.

**Type-matching completion**, Ctrl+Shift+Space, offers only what fits the expected type. After `return` in a method that returns a list, it shows lists. Ctrl+P (Mac: Cmd+P) shows the parameters of a call.

Ctrl+Shift+Enter (Mac: Cmd+Shift+Enter) **completes the statement**: it adds the missing brackets, the semicolon or the braces and puts the cursor in the right place. So you never walk to the end of the line.

### Postfix completion

Write the value first, then say what to do with it:

| You type, then Tab | You get in Java |
|---|---|
| `items.for` | `for (Item item : items) { }` |
| `order.null` | `if (order == null) { }` |
| `order.nn` | `if (order != null) { }` |
| `total.return` | `return total;` |
| `getTotal().var` | `var total = getTotal();` |
| `ready.not` | `!ready` |

PyCharm knows similar ones, such as `x.if`, `x.print` and `x.return`. The advantage is that you do not have to go back to the start of the line.

### Live templates

A **live template** expands a short word: `psvm` or `main` gives the main method in Java, `sout` a print line, `iter` a loop. Ctrl+J (Mac: Cmd+J) lists all that fit here. Make your own under Settings, "Editor", "Live Templates":

```text
Abbreviation:  log
Template:      private static final Logger LOG =
                   LoggerFactory.getLogger($CLASS$.class);
Variable:      CLASS = className()
Applicable in: Java, declaration
```

Names between dollar signs are places to fill in, and `$END$` is where the cursor ends. A variable can be computed, as `className()` does here.

### Generate and surround

**Alt+Insert** (Mac: Cmd+N) in a class offers constructors, getters, `equals` and `hashCode`, or a test. **Ctrl+Alt+T** (Mac: Cmd+Option+T) puts selected lines into an `if`, a `try` or a loop.

Work from the use to the definition: write `invoice.sendTo(customer)` although the method does not exist. Alt+Enter offers to create it, with the right parameter types. So you decide first how the call should look.

### Selecting, moving, several carets

| Action | Windows, Linux | Mac |
|---|---|---|
| select more, by meaning | Ctrl+W | Option+Up |
| select less | Ctrl+Shift+W | Option+Down |
| copy the line below | Ctrl+D | Cmd+D |
| delete the line | Ctrl+Y | Cmd+Backspace |
| move the statement | Ctrl+Shift+Up, Down | Cmd+Shift+Up, Down |
| comment on, off | Ctrl+/ | Cmd+/ |
| add the next same word | Alt+J | Ctrl+G |
| select all same words | Ctrl+Alt+Shift+J | Ctrl+Cmd+G |
| clipboard history | Ctrl+Shift+V | Cmd+Shift+V |
| format | Ctrl+Alt+L | Cmd+Option+L |
| remove unused imports | Ctrl+Alt+O | Ctrl+Option+O |

"Move statement" keeps the code valid: it moves a whole method over another one, or a line into and out of a block. The clipboard history lists your last copies, so you can copy three things and paste them one after the other.

> Ctrl+Y deletes a line here and does not redo, as it does in many other programs. Redo is Ctrl+Shift+Z.

### Exercise

Write this Java method with as few typed characters as you can, starting in an empty class `Main`. Which keys did you use?

```java
import java.util.List;

public class Main {
    static int total(List<Integer> prices) {
        int sum = 0;
        for (Integer price : prices) {
            sum += price;
        }
        return sum;
    }

    public static void main(String[] args) {
        System.out.println(total(List.of(3, 4)));
    }
}
```

Output:
```text
7
```

### Solution

One way: type `psvm` and Tab for the main method. Inside, type `sout` and Tab, and write `total(List.of(3, 4))` although the method does not exist. Press Alt+Enter and choose "Create method". In the new method, type `int sum = 0` and Ctrl+Shift+Enter for the semicolon. Then `prices.for` and Tab gives the loop, with a sensible name for the variable. After the loop, type `sum.return` and Tab. Ctrl+Alt+L formats it all. The braces, types and imports are all written by the IDE.

### Key points

- Tab replaces the following word when you accept a suggestion, and Enter does not.
- Ctrl+Shift+Enter completes a statement with its brackets and semicolon.
- Postfix forms such as `.for`, `.nn` and `.var` save going back.
- Write the call first, and let Alt+Enter create the method.

### Questions

Question: What is postfix completion? Give an example.
Answer: I write an expression, a dot and a short word, and the IDE wraps the expression. `items.for` becomes a loop over the items, and `order.nn` becomes a check that it is not null. It fits the way I think, value first, and I do not have to move back.

Question: How do you create a method that you need but that does not exist yet?
Answer: I write the call as I want it to look and press Alt+Enter on the red name. The IDE creates the method with parameter types taken from the call. Designing from the use side usually gives better names and fewer parameters.

Question: What is a live template good for in a team?
Answer: For regular code that everyone writes in the same form, such as a logger or a test skeleton. Templates can be exported and shared. If the code is long, a function or a library is better than a template, because a template copies code.

## Alt+Enter, inspections and quick fixes
While you type, the IDE checks the code with hundreds of rules, far more than a compiler. Yellow marks are not decoration. They find real bugs, if you learn to read them and to silence the ones that do not matter.

### One key

**Alt+Enter** (Mac: Option+Enter) shows what can be done at the cursor. There are two kinds of offers:

- A **quick fix** repairs a problem: import a class, add a missing `return`, correct a type.
- An **intention** changes correct code into another form: turn an `if` around, convert a loop, split a declaration, put a value into a string template.

So press it also where nothing is marked. Many people learn new parts of a language this way, for example when the IDE offers to turn an old form into a modern one.

### Inspections

An **inspection** is one rule. Look at this Java method:

```java
import java.util.List;

public class Main {
    static boolean isVip(String name, List<String> vips) {
        for (String vip : vips) {
            if (vip == name) {
                return true;
            }
        }
        return false;
    }

    public static void main(String[] args) {
        String typed = new String("ana");
        System.out.println(isVip(typed, List.of("ana", "ben")));
    }
}
```

Output:
```text
false
```

The compiler accepts it, but the result is wrong. IntelliJ IDEA marks `vip == name` with "String values are compared using '==', not 'equals()'", because `==` asks whether both are the same object. Alt+Enter replaces it with `equals`, and the method answers `true`. A second offer could be to replace the whole loop with `vips.contains(name)`.

Typical finds: a value that may be null, a condition that is always true, an unused result, a resource that is never closed, a wrong format string. In PyCharm: a default argument that is a list, a name that hides a built-in one, a call with wrong arguments.

### Severity and noise

| Mark | Meaning |
|---|---|
| red | an error, will not compile or run |
| yellow | a warning, probably a problem |
| weak underline | a suggestion about style |
| gray text | not used |

If a file has eighty yellow marks, nobody sees the one that matters. So choose:

1. Repair it, if it is right.
2. Change the severity or switch the rule off for the project, if you never want it. Alt+Enter, then the arrow at the right, leads to these choices.
3. Suppress it for one place, with a reason in a comment, if this case is an exception.

Never leave a warning that everybody ignores.

### Checking the whole project

"Code", "Inspect Code" runs all rules over a project, a module or only your **uncommitted files**. The last one is a good habit before each commit. The result is grouped, and "Fix all" can repair one kind in many files. Do it for one rule at a time, look at the diff, and commit separately.

"Code Cleanup" applies only safe quick fixes, from a profile that you choose.

### Trust, but read

An inspection sees code, not your intention. "Method is never used" is wrong when a framework calls it by name, or when another project uses the library. "Can be simplified" is a question of taste. Read before you press Enter. And if you do not know a rule, its description explains the reason and often shows an example. This is free teaching.

### Exercise

This Python function has two problems that PyCharm marks. Which are they, and what does Alt+Enter offer? Change it so that both are gone.

```python
def add_tag(tag, tags=[]):
    tags.append(tag)
    return tags


print(add_tag("new"))
print(add_tag("sale"))
```

Output:
```text
['new']
['new', 'sale']
```

### Solution

The mark is on the default value: "Default argument value is mutable". The list is created once, when the function is defined, so the second call still holds the first tag. The quick fix replaces the default by `None` and creates the list inside. The second problem, which it cannot repair, follows from it: a function that changes its argument and also returns it surprises the caller. A clean version:

```python
def add_tag(tag, tags=None):
    return [*(tags or []), tag]


print(add_tag("new"))
print(add_tag("sale"))
```

Output:
```text
['new']
['sale']
```

### Key points

- Alt+Enter offers quick fixes for problems and intentions for correct code.
- Inspections find bugs that the compiler accepts, such as comparing strings with `==`.
- Repair, reconfigure or suppress a warning with a reason, but do not leave it.
- Inspect the uncommitted files before each commit.

### Questions

Question: What is the difference between a quick fix and an intention?
Answer: A quick fix belongs to a problem that an inspection found and repairs it. An intention is an offered change to code that is already correct, such as turning a condition around. Both appear under Alt+Enter.

Question: The IDE says that a method is never used. May you delete it?
Answer: Not without looking. A framework may call it through reflection or by annotation, a template may use its name, or it belongs to the public interface of a library. I search for the name as text, check the framework and the tests, and use Safe Delete.

Question: A project has 3000 warnings. How do you make them useful again?
Answer: I choose a small set of rules that find real bugs and make them visible, and I switch off matters of taste. Then I repair one rule at a time in its own commit. A check in the build stops new ones, so that the number only goes down.
