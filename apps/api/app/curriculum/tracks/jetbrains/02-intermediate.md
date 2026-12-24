---
title: Going further
level: intermediate
---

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

### Key points

- Compare what each one sets: the language version, arguments, environment variables, working folder and class path or packages.

### Questions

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

### Key points

- Add an exception breakpoint for that type and let it stop when the exception is thrown, not only when it is uncaught.

### Questions

Question: Code catches an exception and ignores it, and you do not know where. How can the debugger help?
Answer: Add an exception breakpoint for that type and let it stop when the exception is thrown, not only when it is uncaught. The program pauses at the source of the error with the full call stack, before the code hides it.
