---
title: The basics
level: basic
---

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

### Key points

- The index may still be building, so the IDE does not know all symbols yet.

### Questions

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

### Key points

- The IDE updates the uses it can see, but names in strings, reflection, templates or other repositories may be missed.

### Questions

Question: Why should you still run the tests after a rename done by the IDE?
Answer: The IDE updates the uses it can see, but names in strings, reflection, templates or other repositories may be missed. In languages with dynamic types it may also have to guess. Tests catch what the tool could not know.
