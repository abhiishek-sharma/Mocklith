---
title: Stacks
summary: Handle the most recent thing first, from brackets to next larger values.
---

## Matching brackets
Level: basic
Function: is_balanced(text: string) -> bool

`text` holds only the characters `()[]{}`. Return true if every bracket is closed by the same kind, in the right order.

Cases:
"()[]{}" => true
"([{}])" => true
"(]" => false
"([)]" => false
"(" => false
"" => true
"))" => false

Hint: The next closing bracket must match the latest open one.
Approach: Push open brackets on a stack. For a closing bracket, the top of the stack must be its partner. At the end the stack must be empty. Time O(n).

```python
def is_balanced(text):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for letter in text:
        if letter not in pairs:
            stack.append(letter)
        elif not stack or stack.pop() != pairs[letter]:
            return False
    return not stack
```

## Calculate from a list of tokens
Level: intermediate
Function: calculate(tokens: string[]) -> int

`tokens` is a calculation in which each operator comes after its two numbers, so `2 1 + 3 *` means `(2 + 1) * 3`. The operators are `+`, `-`, `*` and `/`. Division drops the fraction, so 7 / -2 gives -3. The calculation is always valid.

Cases:
["2", "1", "+", "3", "*"] => 9
["4", "13", "5", "/", "+"] => 6
["7", "-2", "/"] => -3
["18"] => 18
["5", "1", "2", "+", "4", "*", "+", "3", "-"] => 14

Hint: An operator uses the last two results.
Hint: Check the order of the two numbers for - and /.
Approach: Push numbers. For an operator, pop the second number, then the first, and push the result. Watch how your language rounds negative division. Time O(n).

```python
def calculate(tokens):
    stack = []
    for token in tokens:
        if token not in ("+", "-", "*", "/"):
            stack.append(int(token))
            continue
        second, first = stack.pop(), stack.pop()
        if token == "+":
            stack.append(first + second)
        elif token == "-":
            stack.append(first - second)
        elif token == "*":
            stack.append(first * second)
        else:
            stack.append(int(first / second))
    return stack[0]
```

## Days until it gets warmer
Level: intermediate
Function: days_to_warmer(temperatures: int[]) -> int[]

For each day, return how many days you wait for a higher temperature, or 0 if none comes.

Cases:
[73, 74, 75, 71, 69, 72, 76, 73] => [1, 1, 4, 2, 1, 1, 0, 0]
[30, 40, 50] => [1, 1, 0]
[50, 40, 30] => [0, 0, 0]
[20] => [0]
[30, 30, 31] => [2, 1, 0]

Hint: Keep the days that still wait for an answer.
Hint: What order are their temperatures in?
Approach: Keep a stack of days whose warmer day is unknown. Their temperatures only go down, so a warmer day answers those on top first. Each day is pushed and popped once, which gives O(n).

```python
def days_to_warmer(temperatures):
    waits = [0] * len(temperatures)
    waiting = []
    for day, temperature in enumerate(temperatures):
        while waiting and temperatures[waiting[-1]] < temperature:
            earlier = waiting.pop()
            waits[earlier] = day - earlier
        waiting.append(day)
    return waits
```

## Largest rectangle under the bars
Level: advanced
Function: largest_rectangle(bars: int[]) -> int

`bars` holds the heights of neighbouring bars, each one unit wide. Return the area of the largest rectangle that fits completely inside them.

Cases:
[2, 1, 5, 6, 2, 3] => 10
[2, 4] => 4
[1, 1, 1, 1] => 4
[5] => 5
[] => 0
[6, 2, 5, 4, 5, 1, 6] => 12

Hint: The best rectangle is as high as one of its bars. How far can that bar stretch left and right?
Hint: A bar stops stretching at the first lower bar on each side.
Approach: Keep a stack of bars with rising heights. When a lower bar arrives, pop taller ones and work out their width between the new bar and the bar left on the stack. A final height of 0 clears the stack. Time O(n).

```python
def largest_rectangle(bars):
    stack = []
    best = 0
    for i, height in enumerate([*bars, 0]):
        while stack and bars[stack[-1]] >= height:
            top = bars[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, top * (i - left - 1))
        stack.append(i)
    return best
```
