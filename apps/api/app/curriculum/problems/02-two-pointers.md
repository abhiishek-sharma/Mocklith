---
title: Two pointers
summary: Walk a list from both ends, or with a slow and a fast position.
---

## Reads the same backwards
Level: basic
Function: is_palindrome(text: string) -> bool

Return true if `text` reads the same in both directions when you ignore everything except letters and digits, and treat capital and small letters as equal.

Cases:
"Never odd or even" => true
"Mocklith" => false
"" => true
"12, 21" => true
"a." => true
"0P" => false

Hint: Compare the first and last useful characters, then move inward.
Approach: Move one position from each end, skip characters that do not count, and stop at the first difference. Time O(n), no extra memory.

```python
def is_palindrome(text):
    left, right = 0, len(text) - 1
    while left < right:
        if not text[left].isalnum():
            left += 1
        elif not text[right].isalnum():
            right -= 1
        elif text[left].lower() != text[right].lower():
            return False
        else:
            left += 1
            right -= 1
    return True
```

## Squares in order
Level: basic
Function: sorted_squares(numbers: int[]) -> int[]

`numbers` is sorted from small to large and can hold negative values. Return the squares of all the numbers, also sorted from small to large. Try to do it without sorting again.

Cases:
[-4, -1, 0, 3, 10] => [0, 1, 9, 16, 100]
[1, 2, 3] => [1, 4, 9]
[-3, -2, -1] => [1, 4, 9]
[] => []
[-2, 2] => [4, 4]

Hint: Where can the largest square be in a sorted list?
Approach: The largest square is at one of the two ends. Compare both ends and fill the answer from the back. Time O(n).

```python
def sorted_squares(numbers):
    result = [0] * len(numbers)
    left, right = 0, len(numbers) - 1
    for i in range(len(numbers) - 1, -1, -1):
        if abs(numbers[left]) > abs(numbers[right]):
            result[i] = numbers[left] ** 2
            left += 1
        else:
            result[i] = numbers[right] ** 2
            right -= 1
    return result
```

## Push the empty slots to the back
Level: basic
Function: close_gaps(shelf: int[]) -> int[]

`shelf[i]` is the number of the product in slot `i`, and 0 means that the slot is empty. Move all products to the front without changing their order, so that the empty slots are at the back. Return the shelf. Try to do it in place.

Cases:
[0, 4, 0, 7, 2] => [4, 7, 2, 0, 0]
[5, 6] => [5, 6]
[] => []
[0] => [0]
[0, 0, 0] => [0, 0, 0]
[3, 0, 0, 3] => [3, 3, 0, 0]
[-1, 0, 8, 0, -1, 0] => [-1, 8, -1, 0, 0, 0]
[0, 1, 4, 0, 4, 10, 0, 7, 16, 0, 10, 22, 0, 13, 28, 0, 16, 34, 0, 19, 40, 0, 22, 46, 0, 25, 52, 0, 28, 58, 0, 31, 64, 0, 34, 70, 0, 37, 76, 0, 40, 82, 0, 43, 88, 0, 46, 94, 0, 49, 100, 0, 52, 106, 0, 55, 112, 0, 58, 118] => [1, 4, 4, 10, 7, 16, 10, 22, 13, 28, 16, 34, 19, 40, 22, 46, 25, 52, 28, 58, 31, 64, 34, 70, 37, 76, 40, 82, 43, 88, 46, 94, 49, 100, 52, 106, 55, 112, 58, 118, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

Hint: Keep one position for reading and one for writing.
Approach: The reading position visits every slot. Each product is swapped into the writing position, which then moves on by one. Everything before the writing position is a product, and everything between the two positions is empty. Time O(n), memory O(1). Deleting and appending inside the loop would shift the list each time and take O(n^2).

```python
def close_gaps(shelf):
    write = 0
    for read in range(len(shelf)):
        if shelf[read] != 0:
            shelf[write], shelf[read] = shelf[read], shelf[write]
            write += 1
    return shelf
```

## Is it a shortened copy
Level: basic
Function: is_shortened(part: string, full: string) -> bool

Return true if you can get `part` from `full` by deleting some letters, or none, without changing the order of the others.

Cases:
"mrt", "market" => true
"tam", "mast" => false
"", "abc" => true
"a", "" => false
"", "" => true
"noon", "moonstone" => false
"aceaceaceaceaceaceaceaceaceace", "abcdeabcdeabcdeabcdeabcdeabcdeabcdeabcdeabcdeabcde" => true
"ababababababababababababc", "abababababababababababababababababababababababababababababab" => false

Hint: Take each letter of the part as early as possible in the full text.
Approach: Walk through the full text with one position in the part. When the letters match, move that position forward. The answer is true if you get to its end. Taking the earliest match is safe because it leaves the most letters for the rest. Time O(length of the full text), memory O(1).

```python
def is_shortened(part, full):
    matched = 0
    for letter in full:
        if matched < len(part) and part[matched] == letter:
            matched += 1
    return matched == len(part)
```

## Fill the spare places
Level: basic
Function: fill_spare(shelf: int[], used: int, extra: int[]) -> int[]

The first `used` numbers of `shelf` are sorted from small to large. After them come exactly as many zeros as `extra` has numbers. They are only spare places. `extra` is sorted too. Put all the numbers into `shelf` so that the whole list is sorted, and return it. Try not to make a new list.

Cases:
[2, 5, 9, 0, 0], 3, [4, 9] => [2, 4, 5, 9, 9]
[0, 0], 0, [1, 3] => [1, 3]
[6], 1, [] => [6]
[7, 8, 0, 0], 2, [1, 2] => [1, 2, 7, 8]
[1, 2, 0, 0], 2, [7, 8] => [1, 2, 7, 8]
[-4, 0, 0, 0, 0], 3, [-9, 0] => [-9, -4, 0, 0, 0]
[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 30, [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31, 33, 35, 37, 39, 41, 43, 45, 47, 49, 51, 53, 55, 57, 59] => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]

Hint: If you fill from the front, you overwrite numbers that you still need. Where is there free room?
Approach: Fill the list from the back. Compare the last unused number of both parts and write the larger one into the last open place. The write position can never pass the numbers that are still needed. You can stop once `extra` is used up, because the rest is already in place. Time O(n + m), memory O(1).

```python
def fill_spare(shelf, used, extra):
    first, second = used - 1, len(extra) - 1
    for write in range(len(shelf) - 1, -1, -1):
        if second < 0:
            break
        if first >= 0 and shelf[first] > extra[second]:
            shelf[write] = shelf[first]
            first -= 1
        else:
            shelf[write] = extra[second]
            second -= 1
    return shelf
```

## Widest water tank
Level: intermediate
Function: largest_tank(walls: int[]) -> int

`walls[i]` is the height of a thin wall at position `i`. Choose two walls to form a tank. The water level is the lower of the two walls, and the width is the distance between them. Return the largest amount of water, which is height times width.

Cases:
[1, 8, 6, 2, 5, 4, 8, 3, 7] => 49
[1, 1] => 1
[4, 3, 2, 1, 4] => 16
[2, 9, 9, 2] => 9
[5, 0] => 0

Hint: Start with the widest tank. What must change for a narrower one to hold more?
Approach: Start with one wall at each end and always move the lower wall inward. Keeping the lower wall can never help, because the width shrinks and that wall still limits the height. Time O(n).

```python
def largest_tank(walls):
    left, right = 0, len(walls) - 1
    best = 0
    while left < right:
        best = max(best, min(walls[left], walls[right]) * (right - left))
        if walls[left] < walls[right]:
            left += 1
        else:
            right -= 1
    return best
```

## Three numbers that sum to zero
Level: intermediate
Function: zero_triples(numbers: int[]) -> int[][]

Return every different group of three numbers from `numbers`, taken from three different positions, that adds up to 0. Write each group from small to large, order the groups from small to large, and do not repeat a group.

Cases:
[-1, 0, 1, 2, -1, -4] => [[-1, -1, 2], [-1, 0, 1]]
[0, 0, 0, 0] => [[0, 0, 0]]
[1, 2, 3] => []
[] => []
[-2, 0, 1, 1, 2] => [[-2, 0, 2], [-2, 1, 1]]
[3, -2, 1, 0, -1, 2, -3] => [[-3, 0, 3], [-3, 1, 2], [-2, -1, 3], [-2, 0, 2], [-1, 0, 1]]

Hint: Sort first. Then fix one number and look for a pair with a known sum.
Hint: Skip equal neighbours to avoid repeated groups.
Approach: Sort, fix each number in turn, and move two pointers through the rest to find the pair that completes it. Skip repeated values for all three. Time O(n^2).

```python
def zero_triples(numbers):
    numbers.sort()
    found = []
    for i, first in enumerate(numbers):
        if i and first == numbers[i - 1]:
            continue
        left, right = i + 1, len(numbers) - 1
        while left < right:
            total = first + numbers[left] + numbers[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                found.append([first, numbers[left], numbers[right]])
                left += 1
                while left < right and numbers[left] == numbers[left - 1]:
                    left += 1
    return found
```

## Small, medium and large boxes
Level: intermediate
Function: arrange_boxes(boxes: int[]) -> int[]

Each box is small (0), medium (1) or large (2). Return the list with all small boxes first, then the medium ones, then the large ones. Go through the list only once, swap boxes in place, and do not count the sizes first.

Cases:
[2, 0, 1, 0] => [0, 0, 1, 2]
[1, 2, 2, 1] => [1, 1, 2, 2]
[] => []
[2] => [2]
[0, 0, 0] => [0, 0, 0]
[2, 2, 0, 0, 1, 1] => [0, 0, 1, 1, 2, 2]
[2, 1, 0] => [0, 1, 2]
[0, 1, 1, 0, 0, 2, 0, 0, 0, 0, 2, 0, 1, 2, 0, 1, 1, 1, 1, 1, 2, 0, 1, 0, 1, 0, 0, 2, 1, 2, 1, 1, 1, 2, 0, 2, 1, 0, 0, 1, 2, 1, 0, 2, 0, 1, 0, 2, 0, 1, 2, 2, 0, 2, 0, 2, 0, 2, 0, 1, 2, 0, 0, 2, 1, 2, 2, 1, 1, 2, 1, 1, 0, 0, 2, 0, 2, 2, 1, 2] => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]

Hint: Keep a border for the small part at the front and one for the large part at the back.
Hint: After swapping with the back, what do you know about the box that came from there?
Approach: Three positions split the list into small, medium, unknown and large. A small box is swapped to the front border and both front positions move on. A large box is swapped to the back border, but the current position stays, because the box that came from the back was not looked at yet. Stop when the unknown part is empty. Time O(n), memory O(1).

```python
def arrange_boxes(boxes):
    small, now, large = 0, 0, len(boxes) - 1
    while now <= large:
        if boxes[now] == 0:
            boxes[small], boxes[now] = boxes[now], boxes[small]
            small += 1
            now += 1
        elif boxes[now] == 2:
            boxes[now], boxes[large] = boxes[large], boxes[now]
            large -= 1
        else:
            now += 1
    return boxes
```

## Keep at most two of each
Level: intermediate
Function: keep_two(numbers: int[]) -> int[]

`numbers` is sorted from small to large. Return the list in which every value appears at most twice, still sorted. Try to do it in place in one pass.

Cases:
[1, 1, 1, 3, 4, 4] => [1, 1, 3, 4, 4]
[2, 5, 8] => [2, 5, 8]
[] => []
[6, 6] => [6, 6]
[9, 9, 9, 9, 9] => [9, 9]
[-3, -3, -3, 0, 0, 0, 2] => [-3, -3, 0, 0, 2]
[0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9] => [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9]

Hint: You keep a number when it differs from one particular number that you already kept. Which one?
Approach: Write kept numbers to the front of the list. Because the list is sorted, a number is a third copy exactly when it equals the kept number two places back. Compare with the kept part, not with the original neighbours. Time O(n), memory O(1). For at most k copies, look k places back.

```python
def keep_two(numbers):
    write = 0
    for number in numbers:
        if write < 2 or numbers[write - 2] != number:
            numbers[write] = number
            write += 1
    return numbers[:write]
```

## Three parcels near a weight
Level: intermediate
Function: nearest_three(parcels: int[], goal: int) -> int

Pick three parcels at different positions whose total weight is as close to `goal` as possible. Return that total. If two totals are equally close, return the smaller one. There are at least three parcels, and values can be negative.

Cases:
[4, 9, 1, 7], 13 => 12
[2, 2, 2], 100 => 6
[0, 5, 10], -4 => 15
[1, 3, 5, 7], 12 => 11
[-5, -1, 4, 8, 20], 6 => 7
[10, 20, 30, 40], 75 => 70
[-8, -8, 1, 1, 15], -14 => -15
[-563, -44, 512, -44, 400, -324, 81, 827, -458, 723, 72, 754, 149, -525, 134, 180, -417, 714, -894, -872, -141, 298, -24, -759, -604, 725, 638, -425, -424, 521, -814, -6, 612, 678, 892, -67, 361, 4, -831, -227, 206, 118, 521, -663, 428, -146, -853, -583, 617, 774, -719, -645, 756, -860, 28, -571, 230, 591, -198, -79], 1234 => 1234

Hint: Sort first and fix one parcel. How can you search for the other two in one pass?
Hint: When the total is too small, only one of the two pointers can improve it.
Approach: Sort, fix the first parcel and move two pointers through the rest. A total below the goal moves the left pointer, a total above it moves the right one, and an exact hit ends the search. Compare each total with the best by distance first and by size second, so ties are settled as asked. Time O(n^2), against O(n^3) for all triples.

```python
def nearest_three(parcels, goal):
    parcels.sort()
    best = sum(parcels[:3])
    for i in range(len(parcels) - 2):
        left, right = i + 1, len(parcels) - 1
        while left < right:
            total = parcels[i] + parcels[left] + parcels[right]
            if total == goal:
                return total
            best = min(best, total, key=lambda value: (abs(value - goal), value))
            if total < goal:
                left += 1
            else:
                right -= 1
    return best
```

## Mirror text with one slip
Level: intermediate
Function: nearly_mirrored(text: string) -> bool

A mirrored text reads the same in both directions. Return true if `text` is mirrored, or becomes mirrored after you delete exactly one character. The empty text is mirrored. `text` holds lowercase letters only.

Cases:
"radkar" => true
"plate" => false
"" => true
"ab" => true
"abbca" => true
"abcdba" => true
"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaabaaaaaaaaaaaaaaaaaaaaaaaaaaaa" => true
"abcdabcdabcdabcdabcdabcdabcdabcdxydcbadcbadcbadcbadcbadcbadcbadcba" => true

Hint: Compare from both ends. What are your two choices at the first difference?
Approach: Move inward while the letters match. At the first difference, one of the two letters must go, so check whether the rest is mirrored without the left one or without the right one. No earlier letter needs a try, because the outer letters already match. Time O(n), memory O(1). Trying only one of the two sides is the common mistake.

```python
def nearly_mirrored(text):
    def mirrored(left, right):
        while left < right and text[left] == text[right]:
            left, right = left + 1, right - 1
        return left, right

    left, right = mirrored(0, len(text) - 1)
    if left >= right:
        return True
    for start, stop in ((left + 1, right), (left, right - 1)):
        low, high = mirrored(start, stop)
        if low >= high:
            return True
    return False
```

## Sticks that form triangles
Level: intermediate
Function: triangle_count(sticks: int[]) -> int

`sticks` holds the lengths of sticks, all zero or more. Three sticks form a triangle if each one is shorter than the other two together. Return how many choices of three different positions form a triangle.

Cases:
[6, 3, 4, 8] => 3
[1, 2, 3] => 0
[] => 0
[7, 7, 7, 7] => 4
[0, 0, 0, 4] => 0
[0, 6, 6, 1] => 1
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40] => 4750
[2, 61, 15, 98, 51, 19, 88, 6, 18, 15, 69, 30, 92, 97, 18, 19, 95, 5, 85, 8, 18, 30, 69, 94, 58, 68, 53, 27, 76, 12, 16, 3, 99, 52, 44, 26, 27, 43, 51, 47, 77, 32, 27, 93, 28, 54, 75, 85, 71, 8] => 7663

Hint: In a sorted list, only one of the three comparisons matters. Which one?
Hint: Fix the longest stick. If the shortest and the middle one are long enough, what about sticks between them?
Approach: Sort and fix the longest stick. Put one pointer at the start and one just before the longest stick. If their sum is larger than the longest, every stick between them works with the right one too, so add that many and move the right pointer. Otherwise move the left pointer. Time O(n^2). Sticks of length 0 never pass the test, so they need no special care.

```python
def triangle_count(sticks):
    sticks.sort()
    found = 0
    for longest in range(2, len(sticks)):
        left, right = 0, longest - 1
        while left < right:
            if sticks[left] + sticks[right] > sticks[longest]:
                found += right - left
                right -= 1
            else:
                left += 1
    return found
```

## Two people typing with a delete key
Level: intermediate
Function: same_result(first: string, second: string) -> bool

Each text is a list of pressed keys. A letter is typed at the end, and `#` deletes the last letter, or does nothing if there is none. Return true if both texts leave the same result on the screen. Try to do it without building the results.

Cases:
"cat#r", "car" => true
"ab##", "a#b" => false
"", "##" => true
"a##b", "b" => true
"abc###z", "z" => true
"pq#r##", "pq##" => true
"xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#xy#", "xxxxxxxxxxxxxxxxxxxx" => true
"mmmmmmmmmmmmmmmmmmmmmmmmmmmmmm##############################", "n#n#n#n#n#n#n#n#n#n#n#n#n#n#n#q" => false

Hint: A stack is the simple way. Which end would you start from to know at once if a letter stays?
Hint: Going backwards, count the delete keys that still wait for a letter.
Approach: Read both texts from the end. Count delete keys, and skip one letter for each, until you find a letter that stays. The next staying letter of both texts must be equal, and both must run out together. Time O(n + m), memory O(1). A stack for each text gives the same time but needs O(n) memory.

```python
def same_result(first, second):
    def next_kept(text, place):
        deletes = 0
        while place >= 0 and (text[place] == "#" or deletes):
            deletes += 1 if text[place] == "#" else -1
            place -= 1
        return place

    i, j = len(first) - 1, len(second) - 1
    while True:
        i, j = next_kept(first, i), next_kept(second, j)
        if i < 0 or j < 0:
            return i < 0 and j < 0
        if first[i] != second[j]:
            return False
        i, j = i - 1, j - 1
```

## Rain between the walls
Level: advanced
Function: trapped_rain(heights: int[]) -> int

`heights` describes a row of columns, each one unit wide. After heavy rain, water stays between taller columns. Return how many units of water stay.

Cases:
[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] => 6
[4, 2, 0, 3, 2, 5] => 9
[1, 2, 3] => 0
[] => 0
[3, 0, 3] => 3
[5, 1, 2, 1, 4] => 8

Hint: The water above one column depends on the tallest column on each side.
Hint: If the left maximum is lower than the right maximum, the left side alone decides the water there.
Approach: Keep the tallest column seen from the left and from the right. Move the pointer on the lower side, because that side sets the water level. Time O(n), no extra memory.

```python
def trapped_rain(heights):
    left, right = 0, len(heights) - 1
    left_max = right_max = water = 0
    while left <= right:
        if left_max <= right_max:
            left_max = max(left_max, heights[left])
            water += left_max - heights[left]
            left += 1
        else:
            right_max = max(right_max, heights[right])
            water += right_max - heights[right]
            right -= 1
    return water
```

## Four numbers with a given total
Level: advanced
Function: four_with_total(numbers: int[], total: int) -> int[][]

Return every different group of four numbers, taken from four different positions, that adds up to `total`. Write each group from small to large, order the groups from small to large by their first number, then the second, and so on, and do not repeat a group.

Cases:
[1, 5, 2, 0, 4, 3], 8 => [[0, 1, 2, 5], [0, 1, 3, 4]]
[3, 3, 3, 3, 3], 12 => [[3, 3, 3, 3]]
[1, 2, 3], 6 => []
[], 0 => []
[-3, -1, 0, 0, 2, 4, 5], 1 => [[-3, -1, 0, 5], [-3, 0, 0, 4], [-1, 0, 0, 2]]
[0, 0, 0, 1, 1, 1], 2 => [[0, 0, 1, 1]]
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21], 9 => [[0, 1, 2, 6], [0, 1, 3, 5], [0, 2, 3, 4]]
[-9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9, -9, 9], 0 => [[-9, -9, 9, 9]]

Hint: You know how to find pairs in a sorted list. How do you turn four into two?
Hint: Repeats must be skipped at every level, not only the first.
Approach: Sort, fix two numbers with two loops and find the other two with pointers from both ends. At each level, skip a value that equals the one just tried there, so no group shows up twice. Because everything is tried in sorted order, the answer comes out sorted. Time O(n^3), against O(n^4) for all groups. Leaving a loop early when the smallest possible sum is too large helps a lot in practice.

```python
def four_with_total(numbers, total):
    numbers.sort()
    size = len(numbers)
    found = []
    for a in range(size - 3):
        if a and numbers[a] == numbers[a - 1]:
            continue
        for b in range(a + 1, size - 2):
            if b > a + 1 and numbers[b] == numbers[b - 1]:
                continue
            left, right = b + 1, size - 1
            while left < right:
                group = [numbers[a], numbers[b], numbers[left], numbers[right]]
                if sum(group) < total:
                    left += 1
                elif sum(group) > total:
                    right -= 1
                else:
                    found.append(group)
                    left += 1
                    while left < right and numbers[left] == numbers[left - 1]:
                        left += 1
    return found
```
