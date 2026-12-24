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

## Neighbours that cancel out
Level: basic
Function: cancel_pairs(text: string) -> string

As long as two equal letters stand next to each other in `text`, remove both. New neighbours can then cancel too. Return what is left when nothing more can be removed. The order in which you remove pairs does not change the result.

Cases:
"kabbat" => "kt"
"code" => "code"
"" => ""
"zz" => ""
"aaa" => "a"
"abccba" => ""
"mississippi" => "m"
"abcdefghabcdefghabcdefghhgfedcbahgfedcbahgfedcbax" => "x"

Hint: When a letter arrives, which earlier letter can it cancel with?
Approach: Keep the letters that are left on a stack. If the next letter equals the top, both go away, otherwise push it. Each letter is pushed and popped at most once, so the time is O(n) and the memory O(n). Searching the text again after each removal can take O(n^2).

```python
def cancel_pairs(text):
    kept = []
    for letter in text:
        if kept and kept[-1] == letter:
            kept.pop()
        else:
            kept.append(letter)
    return "".join(kept)
```

## A waiting line from two piles
Level: basic
Function: serve_line(actions: int[]) -> int[]

People join a waiting line and are served in the order in which they came. Each action is a number above 0, meaning that this person joins, or 0, meaning that the first person is served. Return the people in the order in which they are served, with -1 each time nobody is waiting. Store the line only in two stacks, where you can add and remove only at the top.

Cases:
[4, 7, 0, 9, 0, 0] => [4, 7, 9]
[0, 5, 0, 0] => [-1, 5, -1]
[] => []
[3, 3] => []
[1, 2, 3, 0, 4, 0, 5, 0] => [1, 2, 3]
[8, 0, 8, 0, 8, 0] => [8, 8, 8]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, -1, -1]

Hint: What happens to the order when you move a whole stack onto another one?
Hint: Do you have to move everything back afterwards?
Approach: New people go on the entry stack. To serve someone, take from the exit stack, and only when it is empty, move everything from the entry stack over, which turns the order around. Each person moves at most once, so an action costs O(1) on average, even if one of them costs O(n). Moving people while the exit stack still holds some would mix up the order.

```python
def serve_line(actions):
    entry, leaving, served = [], [], []
    for action in actions:
        if action:
            entry.append(action)
            continue
        if not leaving:
            while entry:
                leaving.append(entry.pop())
        served.append(leaving.pop() if leaving else -1)
    return served
```

## A stack that knows its smallest item
Level: basic
Function: smallest_on_stack(actions: int[][]) -> int[]

Run the actions on an empty stack. `1 x` puts the number `x` on top. `2` removes the top number. `3` asks for the smallest number that is on the stack now. Return the answers to all questions in order. The stack is never empty when `2` or `3` comes. Every action should take O(1) time.

Cases:
[[1, 6], [1, 4], [3], [2], [3]] => [4, 6]
[[1, 5], [3], [1, 9], [3]] => [5, 5]
[[1, 2], [2]] => []
[] => []
[[1, 3], [1, 3], [2], [3]] => [3]
[[1, -1], [1, 0], [1, -7], [3], [2], [3], [2], [2], [1, 8], [3]] => [-7, -1, 8]
[[1, 25], [1, 24], [1, 23], [1, 22], [1, 21], [1, 20], [1, 19], [1, 18], [1, 17], [1, 16], [1, 15], [1, 14], [1, 13], [1, 12], [1, 11], [1, 10], [1, 9], [1, 8], [1, 7], [1, 6], [1, 5], [1, 4], [1, 3], [1, 2], [1, 1], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3], [2], [3]] => [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]

Hint: One variable for the smallest number is not enough. When does it fail?
Hint: The smallest number below an item never changes while the item is on the stack.
Approach: Store each number together with the smallest number from the bottom up to it. Pushing compares with the smallest of the current top, popping removes both at once, and a question reads the top. Every action is O(1), and the memory is O(n). With a single variable you would have to search the whole stack after the smallest number is removed.

```python
def smallest_on_stack(actions):
    stack = []
    answers = []
    for action in actions:
        if action[0] == 1:
            number = action[1]
            smallest = min(number, stack[-1][1]) if stack else number
            stack.append((number, smallest))
        elif action[0] == 2:
            stack.pop()
        else:
            answers.append(stack[-1][1])
    return answers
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

## Days since a higher price
Level: intermediate
Function: price_spans(prices: int[]) -> int[]

For each day, return its span: the number of days in a row, ending with that day, on which the price was never higher than on that day. The day itself counts, so every span is at least 1.

Cases:
[50, 40, 45, 60] => [1, 1, 2, 4]
[9, 8, 7] => [1, 1, 1]
[] => []
[3] => [1]
[5, 5, 5] => [1, 2, 3]
[10, 2, 3, 3, 1, 4, 11] => [1, 1, 2, 3, 1, 5, 7]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59] => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]
[16, 33, 36, 11, 16, 15, 36, 17, 26, 36, 30, 36, 34, 22, 38, 24, 25, 18, 26, 1, 8, 2, 35, 17, 3, 31, 12, 23, 40, 20, 24, 29, 13, 2, 29, 11, 31, 1, 4, 7, 38, 7, 12, 36, 30, 2, 28, 27, 13, 24, 8, 32, 36, 12, 38, 23, 29, 32, 8, 34] => [1, 2, 3, 1, 2, 1, 7, 1, 2, 10, 1, 12, 1, 1, 15, 1, 2, 1, 4, 1, 2, 1, 8, 1, 1, 3, 1, 2, 29, 1, 2, 3, 1, 1, 6, 1, 8, 1, 2, 3, 12, 1, 2, 3, 1, 1, 2, 1, 1, 2, 1, 8, 12, 1, 26, 1, 2, 3, 1, 5]

Hint: Which earlier day stops the span?
Hint: If yesterday was lower than today, everything yesterday could skip, today can skip too.
Approach: Keep a stack of days with falling prices. Today removes all days whose price is not higher, and the day left on top is the last higher one, so the span is the distance to it. If the stack is empty, the span reaches back to the first day. Each day is pushed and popped once: time O(n), memory O(n). Walking back day by day is O(n^2) when prices keep rising.

```python
def price_spans(prices):
    higher = []
    spans = []
    for day, price in enumerate(prices):
        while higher and prices[higher[-1]] <= price:
            higher.pop()
        spans.append(day - higher[-1] if higher else day + 1)
        higher.append(day)
    return spans
```

## Clean up a folder path
Level: intermediate
Function: clean_path(path: string) -> string

`path` starts with `/` and names folders separated by `/`. A part `.` means the same folder and `..` means the folder above. Above the top folder there is nothing, so `..` there changes nothing. Several `/` in a row count as one. Every other part, such as `...`, is a normal name. Return the shortest path to the same place: it starts with one `/`, has one `/` between names, and has no `/` at the end unless it is the top folder `/` itself.

Cases:
"/work/./notes/../plans/" => "/work/plans"
"/../../" => "/"
"/" => "/"
"//a///b" => "/a/b"
"/a/b/c/../../../../d" => "/d"
"/.../x/.hidden/..y" => "/.../x/.hidden/..y"
"/a/./././." => "/a"
"/deep/deep/deep/deep/deep/deep/deep/deep/deep/deep/deep/deep/../../../../../../../../../../.." => "/deep"

Hint: Cut the path at each slash. Which parts change nothing?
Approach: Split at the slashes and walk over the parts with a stack of names. Skip empty parts and single dots, pop for two dots if there is something to pop, and push all other names. Joining the stack gives the answer. Time and memory O(n). Watch the two traps: going up from the top folder, and names that only start with dots.

```python
def clean_path(path):
    folders = []
    for part in path.split("/"):
        if part == "..":
            if folders:
                folders.pop()
        elif part and part != ".":
            folders.append(part)
    return "/" + "/".join(folders)
```

## Unpack the short form
Level: intermediate
Function: unpack(packed: string) -> string

In the short form, `3[ab]` stands for `ababab`: the part in square brackets is repeated as often as the number in front says. Brackets can be nested, letters can stand outside brackets, and the number is always 1 or larger and can have several digits. Return the full text. `packed` is always valid, and the result has at most 1000 letters.

Cases:
"2[ab]c" => "ababc"
"2[x3[y]]" => "xyyyxyyy"
"" => ""
"10[z]" => "zzzzzzzzzz"
"1[1[1[q]]]" => "q"
"a2[b]c3[d]e" => "abbcddde"
"3[k2[m1[e]]f]g" => "kmemefkmemefkmemefg"
"2[2[2[2[2[2[ab]]]]]]" => "abababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababab"

Hint: When a bracket opens, what must you remember until it closes?
Approach: Keep the text built so far. At an opening bracket, push that text and the number on a stack and start with an empty text. At a closing bracket, pop both and append the inner text the right number of times. Digits are collected first, because a number can be longer than one digit. The time is linear in the length of the result plus the input. Recursion works the same way with the call stack.

```python
def unpack(packed):
    waiting = []
    text, times = "", 0
    for symbol in packed:
        if symbol.isdigit():
            times = times * 10 + int(symbol)
        elif symbol == "[":
            waiting.append((text, times))
            text, times = "", 0
        elif symbol == "]":
            before, repeats = waiting.pop()
            text = before + text * repeats
        else:
            text += symbol
    return text
```

## Carts on one track
Level: intermediate
Function: carts_left(carts: int[]) -> int[]

Carts stand in a row on one track and all start to roll at the same speed. The size of a cart is the value without its sign. A positive cart rolls to the right and a negative one to the left. When two carts meet, the smaller one falls off the track, and if both have the same size, both fall off. No value is 0. Return the carts that are left when no more can meet, in their order on the track.

Cases:
[4, 7, -5] => [4, 7]
[3, -3, 6] => [6]
[] => []
[1, 2, 3, -9] => [-9]
[8, -2, -8, 5] => [5]
[9, 3, -4, 6, -6] => [9]
[-4, 5, 4, 3, -4, -3, 2, -6, 1] => [-4, -6, 1]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, -30, -40, 7] => [-40, 7]

Hint: Which two carts can meet at all? Look at the signs.
Hint: A cart that rolls left meets the carts on its left in a certain order.
Approach: Keep the carts that are still on the track on a stack. A cart that rolls left meets the ones on top that roll right, one after the other, until it falls, the other one with it, or nobody in its way is left. Carts moving apart never meet. Each cart is pushed and removed at most once, so the time is O(n) and the memory O(n).

```python
def carts_left(carts):
    track = []
    for cart in carts:
        rolling = True
        while rolling and cart < 0 and track and track[-1] > 0:
            rolling = track[-1] < -cart
            if track[-1] <= -cart:
                track.pop()
        if rolling:
            track.append(cart)
    return track
```

## The smallest number after erasing digits
Level: intermediate
Function: erase_digits(number: string, erase: int) -> string

`number` is a positive whole number written as text. Erase exactly `erase` digits so that the rest, in the same order, forms the smallest possible number. Return it as text without zeros in front. If nothing is left, or only zeros, return `0`. `erase` is at most the number of digits.

Cases:
"52631", 2 => "231"
"10450", 1 => "450"
"7", 1 => "0"
"12345", 3 => "12"
"54321", 2 => "321"
"100200", 1 => "200"
"1111", 2 => "11"
"999999999999999999999999999999111111111111111111111111111111", 30 => "111111111111111111111111111111"

Hint: Which single digit would you erase from 5263? Why that one?
Hint: An early digit matters more than all later ones together.
Approach: Read the digits from left to right and keep a stack. While the top is larger than the new digit and you may still erase, pop it, because a smaller digit in an earlier place always wins. If erasures are left at the end, the digits only rise, so remove them from the back. Then drop the zeros in front. Time and memory O(n). Do not turn the text into a number type, because it can be too long.

```python
def erase_digits(number, erase):
    kept = []
    for digit in number:
        while erase and kept and kept[-1] > digit:
            kept.pop()
            erase -= 1
        kept.append(digit)
    if erase:
        kept = kept[:-erase]
    return "".join(kept).lstrip("0") or "0"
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

## A calculator with brackets
Level: advanced
Function: evaluate_formula(formula: string) -> int

Work out `formula`. It holds whole numbers of zero or more, the signs `+`, `-`, `*` and `/`, round brackets and spaces. `*` and `/` come before `+` and `-`, and signs of the same rank go from left to right. Division drops the fraction, so 7 / 2 gives 3 and (0 - 7) / 2 gives -3. The formula is always valid, never divides by zero, and `-` always stands between two values.

Cases:
"2 + 3 * 4" => 14
"(2 + 3) * 4" => 20
"42" => 42
"(0-7)/2" => -3
"((((5))))*(1+1)" => 10
"6/4*2 - (8 - (3 + 1) * 2)" => 2
"2*(3+4*(5-6/(1+1)))-9/2" => 18
"1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1+1*(12-10)*1000000" => 2000030

Hint: Without brackets, which values can you add at once and which have to wait?
Hint: Treat the part inside brackets as a small formula with its own result.
Approach: Keep a stack of values that will only be added at the end. After + or - push the next value with its sign, after * or / combine it with the top at once. An opening bracket saves the current stack and sign, and a closing bracket sums the inner stack and uses the result like a number. Time and memory O(n). Take care that rounding goes toward zero for negative values.

```python
def evaluate_formula(formula):
    outer = []
    terms, sign, number = [], "+", 0

    def use(value):
        if sign == "+":
            terms.append(value)
        elif sign == "-":
            terms.append(-value)
        elif sign == "*":
            terms.append(terms.pop() * value)
        else:
            top = terms.pop()
            size = abs(top) // abs(value)
            terms.append(size if (top < 0) == (value < 0) else -size)

    for symbol in formula + "+":
        if symbol.isdigit():
            number = number * 10 + int(symbol)
        elif symbol == "(":
            outer.append((terms, sign))
            terms, sign = [], "+"
        elif symbol == ")":
            use(number)
            number = sum(terms)
            terms, sign = outer.pop()
        elif symbol != " ":
            use(number)
            sign, number = symbol, 0
    return sum(terms)
```

## Sum of the lowest points
Level: advanced
Function: sum_of_lowest(depths: int[]) -> int

For every run of one or more neighbouring numbers in `depths`, take its smallest number. Return the sum of all these numbers. The sum fits in a normal integer.

Cases:
[4, 2, 5] => 17
[4, 4] => 12
[] => 0
[2, 2, 2] => 12
[1, 2, 3, 4] => 20
[5, -1, 5, 0] => 4
[60, 59, 58, 57, 56, 55, 54, 53, 52, 51, 50, 49, 48, 47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1] => 37820
[138, 28, 451, 372, 263, 248, 438, 483, 190, 209, 18, 471, 72, 82, 409, 212, 426, 94, 495, 178, 226, 323, 1, 18, 279, 199, 225, 6, 122, 36, 82, 88, 247, 119, 321, 141, 251, 399, 256, 213, 63, 440, 18, 461, 317, 459, 194, 486, 47, 295, 203, 344, 457, 452, 188, 279, 68, 73, 204, 267] => 57035

Hint: Turn the question around. For how many runs is one particular number the smallest?
Hint: Equal numbers need a rule, so that no run is counted twice.
Approach: A number is the smallest of all runs that start after the last smaller number on its left and end before the first number on its right that is smaller or equal. The two distances multiplied give the count of runs. A stack with rising values finds both borders in one pass. Using smaller on one side and smaller or equal on the other counts runs with equal numbers exactly once. Time and memory O(n), against O(n^2) for looking at each run.

```python
def sum_of_lowest(depths):
    rising = []
    total = 0
    for i, depth in enumerate([*depths, float("-inf")]):
        while rising and depths[rising[-1]] >= depth:
            lowest = rising.pop()
            before = rising[-1] if rising else -1
            total += depths[lowest] * (lowest - before) * (i - lowest)
        rising.append(i)
    return total
```

## The longest correct part
Level: advanced
Function: longest_correct(text: string) -> int

`text` holds only the characters `(` and `)`. Return the length of the longest run of neighbouring characters in which every bracket is closed in the right order.

Cases:
"(()(" => 2
"())()()" => 4
"" => 0
"(((" => 0
"()(())" => 6
"())((())" => 4
"()(()" => 2
"(((((((((((((((((((((((((((((()))))))))))))))))))))))))(()()()()()" => 50

Hint: Match brackets by position. Which positions stay without a partner?
Hint: A correct run lies between two positions that have no partner.
Approach: Keep a stack of positions with no partner yet, starting with -1 as a wall before the text. Push each opening bracket. For a closing one, pop: if the stack is then empty, this bracket has no partner and becomes the new wall, otherwise the correct run reaches back to just after the top. Time and memory O(n). Counting matched pairs alone is wrong, because an unmatched bracket between them breaks the run.

```python
def longest_correct(text):
    open_places = [-1]
    best = 0
    for place, bracket in enumerate(text):
        if bracket == "(":
            open_places.append(place)
            continue
        open_places.pop()
        if open_places:
            best = max(best, place - open_places[-1])
        else:
            open_places.append(place)
    return best
```
