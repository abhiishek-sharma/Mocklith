---
title: The basics
level: basic
---

## Objects protect their own rules
An object joins data with the operations on that data. The main reason is not to group things but to protect rules. If an account's balance may never go below zero, let only the account change it, and check the rule there. This is encapsulation: other code asks the object to do something and does not reach into its data. When every part of a program can set the balance, the rule must be checked in every place, and one will be forgotten. A class with a getter and a setter for each field protects nothing, because anyone can still set any value. Offer operations with meaning, such as `withdraw`, in place of `set_balance`.

```python
class Account:
    def __init__(self):
        self._balance = 0

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        self._balance += amount

    def withdraw(self, amount):
        if amount <= 0 or amount > self._balance:
            raise ValueError("not possible")
        self._balance -= amount

    @property
    def balance(self):
        return self._balance


account = Account()
account.deposit(50)
try:
    account.withdraw(80)
except ValueError as error:
    print(error, account.balance)
```

Output:
```text
not possible 50
```

### Key points

- Withdraw is an action with a rule, and the account can check it each time.

### Questions

Question: What is the difference between offering withdraw and offering set_balance?
Answer: Withdraw is an action with a rule, and the account can check it each time. With set_balance any code can store any number, so the rule must be repeated everywhere and is easily broken.

## Interfaces let you exchange parts
An interface says what an object can do, not how. Code that depends only on the interface works with every class that offers it. Calling the same method on different objects and getting the behavior that fits each one is called polymorphism. It removes long chains of `if` that ask for the type. To add a new kind, you write a new class, and the code that uses it does not change. Keep interfaces small, with only what the caller needs, because everyone who implements a large one must write methods nobody uses. Do not make an interface for a class that will only ever have one form, unless you need to replace it in tests or keep a border between modules.

```java
import java.util.List;

interface Shape {
    double area();
}

record Square(double side) implements Shape {
    public double area() { return side * side; }
}

record Rectangle(double width, double height) implements Shape {
    public double area() { return width * height; }
}

public class Main {
    static double total(List<Shape> shapes) {
        return shapes.stream().mapToDouble(Shape::area).sum();
    }
    public static void main(String[] args) {
        System.out.println(total(List.of(new Square(2), new Rectangle(2, 3))));
    }
}
```

Output:
```text
10.0
```

### Key points

- You write a new class with an area method.

### Questions

Question: You add a triangle to this program. What must change, and what stays the same?
Answer: You write a new class with an area method. The code that adds up the areas stays the same, because it only knows the interface and not the single shapes.

## Prefer has-a over is-a
Inheritance means that a class is a special kind of another: it gets all of the parent's data and methods. Composition means that a class has another object and uses it. Inheritance looks like an easy way to reuse code, but it ties the two closely. A change in the parent can break the child, and the child must offer everything the parent offers. A stack that inherits from a list also lets callers insert in the middle, which breaks the stack. With composition you show only the operations you want, and you can exchange the inner part. Use inheritance when the child can truly be used everywhere the parent is expected. For reuse alone, use composition.

```python
class Stack:
    def __init__(self):
        self._items = []  # has a list, is not a list

    def push(self, item):
        self._items.append(item)

    def pop(self):
        return self._items.pop()


class ListStack(list):  # is a list, with all its methods
    pass


good, bad = Stack(), ListStack()
print("insert" in dir(good), "insert" in dir(bad))
```

Output:
```text
False True
```

### Key points

- It gets all list methods, such as insert at any position, so callers can break the rule that only the top may change.

### Questions

Question: Why is it a problem when a stack inherits from a list class?
Answer: It gets all list methods, such as insert at any position, so callers can break the rule that only the top may change. A stack that holds a list inside shows only push and pop.
