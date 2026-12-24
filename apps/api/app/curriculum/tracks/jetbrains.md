---
title: JetBrains IDEs
group: tools
summary: Use the index, refactoring and debugger in IntelliJ IDEA, PyCharm and WebStorm.
aliases: IntelliJ IDEA, IntelliJ, PyCharm, WebStorm, GoLand, CLion, PhpStorm
---

# Basic

## The index and Search Everywhere
JetBrains makes a family of editors that share one base, such as IntelliJ IDEA for Java and Kotlin, PyCharm for Python and WebStorm for JavaScript. When you open a project, the IDE reads all files and builds an index of classes, functions and their uses. Until that ends, navigation and code checks are limited, so wait for it before you judge the results. Press Shift twice to open Search Everywhere, which finds files, classes, symbols, settings and actions by part of their name. The index depends on the project setup. If the IDE does not know which Java version or Python interpreter to use, or which folders hold source code, it marks good code as wrong.

```text
(keys on Windows and Linux)
Shift, Shift         search everywhere
Ctrl+Shift+A         find an action by name
Ctrl+B               go to declaration or usages
Alt+F7               find usages
Alt+Enter            show fixes for the code at the cursor
```

Question: Right after you open a project, most of the code is marked as an error although it builds fine. What are two likely reasons?
Answer: The index may still be building, so the IDE does not know all symbols yet. Or the project setup is wrong, for example no Java version or Python interpreter is selected, or the source folders are not marked.

## Refactoring by meaning
A refactoring changes the structure of code but not its behavior. The IDE knows which names belong together, so Rename with Shift+F6 updates every use, the imports and, if you want, matching file names. Extract Method turns selected lines into a function and works out its parameters. Change Signature adds or moves a parameter and updates all callers. Text replace cannot do this safely. The preview shows what will change before you accept it. The tools have limits: names built as strings, reflection, templates and other repositories are hard to see. In languages with dynamic types, such as Python, the IDE sometimes has to guess, so read the preview and run your tests.

```java
public class Main {
    static int withTax(int cents) {      // created by Extract Method
        return cents + cents / 5;
    }

    public static void main(String[] args) {
        int first = withTax(500);
        int second = withTax(1000);
        System.out.println(first + " " + second);
    }
}
```

Output:
```text
600 1200
```

Question: Why should you still run the tests after a rename done by the IDE?
Answer: The IDE updates the uses it can see, but names in strings, reflection, templates or other repositories may be missed. In languages with dynamic types it may also have to guess. Tests catch what the tool could not know.

# Intermediate

## Run configurations you can share
A run configuration stores how to start something: the main class or script, its arguments, the environment variables, the working folder and steps to do before launch, such as a build. The IDE creates one when you click the run icon beside a main function or a test. By default a configuration is yours alone. Select the option to store it as a project file, and it is saved as a file that you can commit, so the whole team gets the same buttons. Never save secrets in a shared configuration. Another trap is the difference between running through the IDE and through the build tool. Each may use other settings, so a program can work in one and fail in the other.

```text
Name:                Import orders
Main class:          com.example.shop.ImportOrders
Program arguments:   --file sample.csv
Environment:         SHOP_MODE=test
Before launch:       Build
Store as project file: on
```

Question: A program works from the IDE's run button but fails from the build tool. What would you compare?
Answer: Compare what each one sets: the language version, arguments, environment variables, working folder and class path or packages. The run configuration may supply something that the build tool does not.

## Getting more from the debugger
A breakpoint in these IDEs can do more than stop. Right click it to add a condition, to log a message without stopping, or to make it active only after another breakpoint was hit. You can also stop whenever a certain exception is thrown, even if some code catches it later, which finds errors that are swallowed. While paused, Evaluate Expression runs any code in the current context, and Set Value changes a variable to test an idea. Be careful, because evaluating code can change the state of the program. Watch out for speed as well: a breakpoint on a method instead of a line, or a complex condition in hot code, can make the program many times slower.

```text
Breakpoint at Order.java:48
  Condition:   order.getTotal() < 0
  Log:         "negative total for " + order.getId()
  Suspend:     off
```

Question: Code catches an exception and ignores it, and you do not know where. How can the debugger help?
Answer: Add an exception breakpoint for that type and let it stop when the exception is thrown, not only when it is uncaught. The program pauses at the source of the error with the full call stack, before the code hides it.

# Advanced

## When the IDE is slow or wrong
Most speed problems come from too much to index or too little memory. Mark build output, generated files and large data folders as excluded, so they are not indexed. Raise the memory limit of the IDE if its memory indicator stays near the top. Turn off plugins you do not use. On Windows, virus scanning of project folders can cost a lot of time.

When the IDE is wrong, for example a class is red but the build is fine, go step by step. First reload the Maven, Gradle or other build project, because the IDE copies its setup from there. Then check the language version and interpreter. Only after that use Invalidate Caches, which throws away the index and builds it again. That is slow and often hides the real cause. If you lost code you never committed, look at Local History, which keeps recent versions of files on your computer by itself. It is limited in time and is no replacement for version control.

Question: A class shows as an error in the IDE but the command line build works. Why is clearing the caches not the first step?
Answer: The usual cause is a project model that is out of date or a wrong language version, which reloading the build project fixes quickly. Clearing the caches forces a slow new index and does not correct a wrong setup.

## Sharing inspections and project files
Inspections are checks that run while you type. A team can agree on a profile, store it with the project and run the same inspections in the build, so the rules do not depend on each person's settings. Turn on a few rules that matter and treat them as errors. If hundreds of yellow marks appear, people stop seeing them. Project settings live in the `.idea` folder. Commit what the team shares, such as code style, inspection profiles and shared run configurations, and ignore personal files such as `workspace.xml`. If the project comes from Maven or Gradle, leave module files out as well, because the IDE creates them from the build files.

For rules that are special to your code, structural search finds a pattern by the shape of the code and not by its text, for example each `catch` block that is empty. You can save such a search as an inspection. Keep the build tool as the source of truth, since not everyone uses the same IDE.

```text
# .gitignore
.idea/workspace.xml
.idea/shelf/
.idea/modules.xml
*.iml
```

Question: Which parts of the .idea folder should a team commit, and which not?
Answer: Commit shared rules such as code style, inspection profiles and shared run configurations. Leave out personal state such as workspace.xml, and files the IDE creates from the build tool, because they change on each machine and cause conflicts.
