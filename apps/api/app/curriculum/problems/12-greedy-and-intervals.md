---
title: Greedy and intervals
summary: Sort well, take the best safe step and prove why it is safe.
---

## Two people in a boat
Level: basic
Function: boats_needed(people: int[], limit: int) -> int

`people` holds the weight of each person. A boat carries one or two people with a total weight of at most `limit`. Nobody is heavier than `limit`. Return the smallest number of boats that carries everyone at the same time.

Cases:
[60, 80, 40, 90], 120 => 3
[50, 50], 100 => 1
[], 100 => 0
[70], 70 => 1
[30, 30, 30], 60 => 2
[90, 90, 90], 100 => 3
[10, 20, 30, 40, 50, 60], 70 => 3
[1, 38, 75, 12, 49, 86, 23, 60, 97, 34, 71, 8, 45, 82, 19, 56, 93, 30, 67, 4, 41, 78, 15, 52, 89, 26, 63, 100, 37, 74, 11, 48, 85, 22, 59, 96, 33, 70, 7, 44, 81, 18, 55, 92, 29, 66, 3, 40, 77, 14, 51, 88, 25, 62, 99, 36, 73, 10, 47, 84, 21, 58, 95, 32, 69, 6, 43, 80, 17, 54], 110 => 35

Hint: Think about the heaviest person. Who is the best partner?
Approach: Sort the weights. The heaviest person needs a boat in any case. If the lightest one fits as well, take both, otherwise nobody fits. Then go on with the others, using one pointer at each end. The lightest is a safe partner, because everyone whom the heaviest could take is also possible for the ones after. Time O(n log n) for the sorting, memory O(1) besides it.

```python
def boats_needed(people, limit):
    people.sort()
    light, heavy = 0, len(people) - 1
    boats = 0
    while light <= heavy:
        if people[light] + people[heavy] <= limit:
            light += 1
        heavy -= 1
        boats += 1
    return boats
```

## Enough change in the box
Level: basic
Function: change_for_all(notes: int[]) -> bool

A ride costs 5. Each guest in the line pays with one note of 5, 10 or 20 and must get the exact change back at once. Your cash box is empty at the start, and you can use the notes you were given. Return true if every guest can get the right change.

Cases:
[5, 5, 10, 20] => true
[5, 10, 10] => false
[] => true
[20] => false
[5, 5, 5, 20] => true
[5, 10, 5, 10, 20] => false
[5, 5, 5, 10, 5, 5, 10, 20, 20, 20] => false
[5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20] => false

Hint: For a note of 20 there are two ways to give 15. Which one should you prefer?
Approach: Count the notes of 5 and 10 in the box. For a 10, give one 5. For a 20, give a 10 and a 5 if you can, and three notes of 5 otherwise. Using the 10 first is safe, because a 10 helps only with a 20, while a 5 is useful for every change. Notes of 20 never help. Time O(n), memory O(1).

```python
def change_for_all(notes):
    fives = tens = 0
    for note in notes:
        if note == 5:
            fives += 1
        elif note == 10:
            fives, tens = fives - 1, tens + 1
        elif tens:
            fives, tens = fives - 1, tens - 1
        else:
            fives -= 3
        if fives < 0:
            return False
    return True
```

## Join overlapping ranges
Level: intermediate
Function: join_ranges(ranges: int[][]) -> int[][]

Each range has a start and an end. Join all ranges that overlap or touch, and return the result sorted by start.

Cases:
[[1, 3], [2, 6], [8, 10], [15, 18]] => [[1, 6], [8, 10], [15, 18]]
[[1, 4], [4, 5]] => [[1, 5]]
[[1, 4], [0, 4]] => [[0, 4]]
[] => []
[[1, 10], [2, 3], [4, 5]] => [[1, 10]]

Hint: In which order should you look at the ranges?
Hint: The new end is not always the end of the later range.
Approach: Sort by start. If a range starts before or at the end of the last joined one, stretch that end if needed. Otherwise start a new one. Time O(n log n).

```python
def join_ranges(ranges):
    joined = []
    for start, end in sorted(ranges):
        if joined and start <= joined[-1][1]:
            joined[-1][1] = max(joined[-1][1], end)
        else:
            joined.append([start, end])
    return joined
```

## Reach the last position
Level: intermediate
Function: can_reach_end(jumps: int[]) -> bool

You start at position 0. `jumps[i]` is the longest jump you may make from position `i`. Return true if you can reach the last position.

Cases:
[2, 3, 1, 1, 4] => true
[3, 2, 1, 0, 4] => false
[0] => true
[1, 0, 1] => false
[2, 0, 0] => true

Hint: Do not try every jump. Track only the farthest position you can reach.
Approach: Walk along the list and keep the farthest reachable position. If you ever stand beyond it, the end cannot be reached. Time O(n).

```python
def can_reach_end(jumps):
    farthest = 0
    for position, jump in enumerate(jumps):
        if position > farthest:
            return False
        farthest = max(farthest, position + jump)
    return True
```

## Most meetings in one room
Level: intermediate
Function: most_meetings(meetings: int[][]) -> int

Each meeting is a pair of start and end time. One may start exactly when another ends. Return the largest number of meetings that can take place in one room.

Cases:
[[1, 3], [2, 4], [3, 5]] => 2
[[0, 6], [1, 4], [3, 5], [5, 7], [8, 9], [5, 9]] => 3
[] => 0
[[1, 10], [2, 3], [4, 5]] => 2
[[1, 2], [1, 2]] => 1

Hint: Sorting by start or by length can fail. What leaves the most time for the rest?
Approach: Sort by end time and take each meeting that starts at or after the last end. The one that ends first is always safe, because swapping it in never blocks more later meetings. Time O(n log n).

```python
def most_meetings(meetings):
    count, free_from = 0, float("-inf")
    for start, end in sorted(meetings, key=lambda meeting: meeting[1]):
        if start >= free_from:
            count += 1
            free_from = end
    return count
```

## One more booking
Level: intermediate
Function: add_booking(bookings: int[][], extra: int[]) -> int[][]

`bookings` holds ranges of a first and a last day, sorted by their first day, and no two of them share a day. Add the range `extra`. Ranges that share at least one day become one range. Ranges that only follow each other, such as 1 to 3 and 4 to 6, stay separate. Return the sorted ranges. Do it in O(n) time.

Cases:
[[2, 4], [7, 9]], [3, 8] => [[2, 9]]
[[1, 3], [8, 9]], [4, 6] => [[1, 3], [4, 6], [8, 9]]
[], [5, 5] => [[5, 5]]
[[3, 4]], [1, 2] => [[1, 2], [3, 4]]
[[3, 4]], [9, 9] => [[3, 4], [9, 9]]
[[2, 8]], [3, 5] => [[2, 8]]
[[1, 2], [4, 5], [7, 9], [12, 15]], [5, 12] => [[1, 2], [4, 15]]
[[0, 1], [3, 4], [6, 7], [9, 10], [12, 13], [15, 16], [18, 19], [21, 22], [24, 25], [27, 28], [30, 31], [33, 34], [36, 37], [39, 40], [42, 43], [45, 46], [48, 49], [51, 52], [54, 55], [57, 58], [60, 61], [63, 64], [66, 67], [69, 70], [72, 73], [75, 76], [78, 79], [81, 82], [84, 85], [87, 88]], [20, 70] => [[0, 1], [3, 4], [6, 7], [9, 10], [12, 13], [15, 16], [18, 19], [20, 70], [72, 73], [75, 76], [78, 79], [81, 82], [84, 85], [87, 88]]

Hint: Split the ranges into three parts: before, touched and after.
Approach: Copy all ranges that end before the new one starts. Then join each range that starts no later than the end of the new one, by stretching the new one to the smaller start and the larger end. Add the result and copy the rest. Time O(n), memory O(n) for the answer. Adding the range and sorting everything again also works, but costs O(n log n) and ignores that the list is sorted.

```python
def add_booking(bookings, extra):
    first, last = extra
    i, size = 0, len(bookings)
    result = []
    while i < size and bookings[i][1] < first:
        result.append(bookings[i])
        i += 1
    while i < size and bookings[i][0] <= last:
        first = min(first, bookings[i][0])
        last = max(last, bookings[i][1])
        i += 1
    return [*result, [first, last], *bookings[i:]]
```

## When both are free
Level: intermediate
Function: common_times(first: int[][], second: int[][]) -> int[][]

Each list holds the free times of one person as pairs of start and end, with the start before the end. Each list is sorted, and the times inside one list do not overlap or touch. Return all times when both people are free, as sorted pairs of start and end. A moment without length, where one time ends just as the other begins, does not count.

Cases:
[[1, 5], [8, 12]], [[4, 9]] => [[4, 5], [8, 9]]
[[1, 3]], [[3, 6]] => []
[], [[1, 2]] => []
[[0, 10]], [[1, 2], [3, 4], [9, 15]] => [[1, 2], [3, 4], [9, 10]]
[[2, 6]], [[2, 6]] => [[2, 6]]
[[1, 4], [6, 7], [10, 20]], [[0, 2], [3, 11], [15, 30]] => [[1, 2], [3, 4], [6, 7], [10, 11], [15, 20]]
[[0, 4], [5, 9], [10, 14], [15, 19], [20, 24], [25, 29], [30, 34], [35, 39], [40, 44], [45, 49], [50, 54], [55, 59], [60, 64], [65, 69], [70, 74], [75, 79], [80, 84], [85, 89], [90, 94], [95, 99]], [[3, 8], [10, 15], [17, 22], [24, 29], [31, 36], [38, 43], [45, 50], [52, 57], [59, 64], [66, 71], [73, 78], [80, 85], [87, 92], [94, 99]] => [[3, 4], [5, 8], [10, 14], [17, 19], [20, 22], [25, 29], [31, 34], [35, 36], [38, 39], [40, 43], [45, 49], [52, 54], [55, 57], [60, 64], [66, 69], [70, 71], [73, 74], [75, 78], [80, 84], [87, 89], [90, 92], [95, 99]]

Hint: For two free times, when does the shared part start and when does it end?
Hint: Which of the two can you drop after comparing them?
Approach: Keep one pointer in each list. The shared part starts at the later start and stops at the earlier end, and it counts if the start is smaller. Then move on in the list whose time ends first, because it cannot meet anything later in the other list. Time O(n + m), memory O(1) besides the answer. Comparing each pair takes O(n * m).

```python
def common_times(first, second):
    i = j = 0
    common = []
    while i < len(first) and j < len(second):
        start = max(first[i][0], second[j][0])
        finish = min(first[i][1], second[j][1])
        if start < finish:
            common.append([start, finish])
        if first[i][1] < second[j][1]:
            i += 1
        else:
            j += 1
    return common
```

## Visits that reach every guest
Level: intermediate
Function: fewest_visits(stays: int[][]) -> int

Each guest stays at a hotel from a first to a last day, both included. A guide who comes on a day meets all guests who are there. Return the smallest number of days on which the guide must come to meet every guest at least once.

Cases:
[[1, 4], [3, 6], [8, 9]] => 2
[[1, 3], [3, 4], [4, 6]] => 2
[] => 0
[[5, 5]] => 1
[[1, 9], [2, 3], [5, 6], [8, 8]] => 3
[[4, 7], [4, 7], [4, 7]] => 1
[[1, 5], [5, 9], [9, 12], [2, 11]] => 2
[[0, 0], [7, 8], [14, 16], [21, 24], [28, 32], [35, 35], [42, 43], [49, 51], [6, 9], [13, 17], [20, 20], [27, 28], [34, 36], [41, 44], [48, 52], [5, 5], [12, 13], [19, 21], [26, 29], [33, 37], [40, 40], [47, 48], [4, 6], [11, 14], [18, 22], [25, 25], [32, 33], [39, 41], [46, 49], [3, 7], [10, 10], [17, 18], [24, 26], [31, 34], [38, 42], [45, 45], [2, 3], [9, 11], [16, 19], [23, 27], [30, 30], [37, 38], [44, 46], [1, 4], [8, 12], [15, 15], [22, 23], [29, 31], [36, 39], [43, 47]] => 21

Hint: Someone leaves first. What is the last day on which you can meet this guest?
Approach: Sort the stays by their last day. Take the guest who leaves first and come on that last day, which also meets the most others. Skip everyone who is already there on that day and repeat with the next guest you did not meet. Coming earlier than the last day never helps. Time O(n log n), memory O(1) besides the sorting. Sorting by the first day also works, but then the end must be made smaller on the way.

```python
def fewest_visits(stays):
    visits, latest = 0, float("-inf")
    for first, last in sorted(stays, key=lambda stay: stay[1]):
        if first > latest:
            visits += 1
            latest = last
    return visits
```

## Fewest hops to the last stone
Level: intermediate
Function: fewest_hops(reach: int[]) -> int

You stand on stone 0 of a row and want to get to the last stone. From stone `i` you can hop forward by 1 up to `reach[i]` stones. Return the smallest number of hops, or -1 if you cannot get there. The row has at least one stone.

Cases:
[2, 1, 3, 0, 1, 4] => 2
[1, 0, 5] => -1
[0] => 0
[1, 1, 1, 1] => 3
[3, 4, 1, 1, 0, 0] => 2
[2, 5, 0, 0, 0, 0, 1] => 2
[4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1, 4, 1, 1, 3, 1, 1, 1] => 26
[1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4] => 14

Hint: With one hop you can be on any stone of a certain range. How far do two hops go?
Approach: Think in ranges. Keep the last stone you can get to with the current number of hops, and the farthest stone seen from inside this range. When you pass the end of the range, one more hop is needed, and the farthest stone becomes the new end. If the end does not move, you are stuck. Time O(n), memory O(1). A table with the best number for each stone is also right but takes O(n^2).

```python
def fewest_hops(reach):
    hops = range_end = farthest = 0
    for stone in range(len(reach) - 1):
        farthest = max(farthest, stone + reach[stone])
        if stone == range_end:
            if farthest == stone:
                return -1
            hops += 1
            range_end = farthest
    return hops
```

## Every letter in one part only
Level: intermediate
Function: part_lengths(text: string) -> int[]

Cut `text` into as many parts as possible so that no letter appears in more than one part. The parts stay in order and together give the whole text. Return the lengths of the parts.

Cases:
"abacdcee" => [3, 3, 2]
"noon" => [4]
"" => []
"abcdef" => [1, 1, 1, 1, 1, 1]
"aabbaacc" => [6, 2]
"abcad" => [4, 1]
"xyxzyqqrsr" => [5, 2, 3]
"abcabcabcabcabcabcabcabcabcabcdefeddefeddefeddefeddefeddefedg" => [30, 30, 1]

Hint: How far must the first part reach at least, if it contains the letter a?
Hint: Other letters inside the part can push its end further.
Approach: Note the last position of every letter. Then walk through the text and stretch the end of the current part to the last position of each letter you meet. When you stand on that end, no letter inside comes again, so close the part. Closing at the first possible moment gives the most parts. Time O(n), memory O(1) for a fixed alphabet.

```python
def part_lengths(text):
    last = {letter: position for position, letter in enumerate(text)}
    lengths = []
    start = finish = 0
    for position, letter in enumerate(text):
        finish = max(finish, last[letter])
        if position == finish:
            lengths.append(position - start + 1)
            start = position + 1
    return lengths
```

## The largest number from tiles
Level: intermediate
Function: largest_from_tiles(tiles: int[]) -> string

Each tile shows a whole number of zero or more. Put all tiles in a row in the order that gives the largest possible number, and return that number as text. A tile cannot be turned or split. If the number is zero, return `0`. There is at least one tile.

Cases:
[7, 72, 8] => "8772"
[12, 121] => "12121"
[0, 0] => "0"
[10, 2, 0] => "2100"
[34, 3, 30, 343, 33] => "3434333330"
[9, 98, 989, 9] => "9998998"
[1000000000, 1] => "11000000000"
[0, 1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 289, 324, 361, 400, 441, 484, 529, 576, 625, 676, 729, 784, 841, 900, 961, 1024, 1089, 1156] => "9961900841817847296766462557652949484444140036361324289256252251961691614412111561108910241000"

Hint: Sorting by size fails for 7 and 72. Why?
Hint: Take only two tiles. How do you decide which one goes first?
Approach: For two tiles a and b, a goes first if the text a + b is larger than b + a. Both texts have the same length, so comparing them as text is the same as comparing the numbers. This rule never contradicts itself, so it can be used to sort all tiles. Time O(n log n) comparisons. Watch the case with only zeros, which should give one 0. Return text, because the number can be far too long for an integer.

```python
from functools import cmp_to_key


def largest_from_tiles(tiles):
    def compare(first, second):
        return 1 if first + second < second + first else -1

    texts = sorted(map(str, tiles), key=cmp_to_key(compare))
    return "0" if texts[0] == "0" else "".join(texts)
```

## Where to start the round trip
Level: advanced
Function: round_trip_start(fuel: int[], cost: int[]) -> int

The stations stand in a circle. At station `i` you get `fuel[i]`, and driving on to the next station uses `cost[i]`. You start with an empty tank. Return the station from which you can drive the full circle, or -1 if there is none. There is never more than one.

Cases:
[1, 2, 3, 4, 5], [3, 4, 5, 1, 2] => 3
[2, 3, 4], [3, 4, 3] => -1
[5], [4] => 0
[3, 1, 1], [1, 2, 2] => 0
[5, 1, 2, 3, 4], [4, 4, 1, 5, 1] => 4

Hint: If the total fuel is less than the total cost, no start works.
Hint: If you run out between A and B, can any station between them work?
Approach: Drive once around and add up fuel minus cost. When the tank drops below zero, no station so far can be the start, so try the next one. The total decides whether an answer exists. Time O(n).

```python
def round_trip_start(fuel, cost):
    if sum(fuel) < sum(cost):
        return -1
    start = tank = 0
    for i, (gain, loss) in enumerate(zip(fuel, cost)):
        tank += gain - loss
        if tank < 0:
            start, tank = i + 1, 0
    return start
```

## Sweets for a line of children
Level: advanced
Function: sweets_needed(points: int[]) -> int

Children stand in a line, and `points[i]` is the score of child `i` in a game. Every child gets at least one sweet, and a child with more points than a direct neighbour must get more sweets than that neighbour. Neighbours with equal points have no rule between them. Return the smallest number of sweets you need.

Cases:
[4, 6, 5] => 4
[1, 2, 3, 1] => 7
[] => 0
[3, 3, 3] => 3
[5, 4, 3, 2, 1] => 15
[2, 4, 5, 7, 3, 3, 0] => 14
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1] => 1026
[2, 4, 7, 3, 9, 3, 6, 5, 3, 7, 1, 7, 3, 1, 8, 7, 6, 8, 4, 3, 6, 3, 7, 2, 6, 4, 7, 9, 8, 3, 6, 2, 7, 1, 3, 6, 8, 6, 6, 1, 9, 3, 1, 5, 7, 1, 9, 3, 4, 3, 1, 4, 7, 4, 8, 2, 1, 3, 4, 4, 4, 3, 1, 6, 7, 7, 2, 6, 8, 7] => 132

Hint: Look only at the neighbours on the left first. That is easy.
Hint: How can you then satisfy the neighbours on the right without breaking the first rule?
Approach: Go from left to right and give a child one more than the left neighbour if it has more points, otherwise one. Then go from right to left and raise a child to one more than its right neighbour where needed, keeping the larger of both values. Each child ends with the longest falling run next to it plus one, which is also the least it needs. Time O(n), memory O(n). A single pass has no way to know how long a falling run will be.

```python
def sweets_needed(points):
    sweets = [1] * len(points)
    for i in range(1, len(points)):
        if points[i] > points[i - 1]:
            sweets[i] = sweets[i - 1] + 1
    for i in range(len(points) - 2, -1, -1):
        if points[i] > points[i + 1]:
            sweets[i] = max(sweets[i], sweets[i + 1] + 1)
    return sum(sweets)
```

## Water the whole garden
Level: advanced
Function: fewest_taps(length: int, reach: int[]) -> int

A garden bed goes from 0 to `length`. There is a tap at each whole number from 0 to `length`, so `reach` has `length + 1` values. If you open tap `i`, it waters the bed from `i - reach[i]` to `i + reach[i]`. A tap with reach 0 waters nothing. Return the smallest number of taps that waters the whole bed, or -1 if that is impossible. `length` is at least 1.

Cases:
5, [1, 2, 0, 1, 2, 0] => 2
3, [0, 1, 0, 0] => -1
1, [0, 1] => 1
4, [1, 1, 1, 1, 1] => 2
6, [0, 0, 0, 3, 0, 0, 0] => 1
7, [1, 0, 4, 1, 0, 1, 2, 1] => 2
6, [2, 0, 0, 0, 0, 0, 2] => -1
60, [0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 0] => 12

Hint: For each place where water could begin, how far does the best tap go?
Hint: This turns into a question you may know: the fewest hops along a row.
Approach: For each start of a watered part, store the farthest end of any tap that starts there, and treat starts before 0 as 0. Then walk along the bed. While you are inside the watered part, remember how far any tap that starts there could go. At the end of the part, open the tap that goes farthest. If it does not go further, there is a gap. Time O(length), memory O(length). Choosing the widest tap first is a tempting but wrong idea.

```python
def fewest_taps(length, reach):
    farthest_from = [0] * (length + 1)
    for tap, size in enumerate(reach):
        start = max(0, tap - size)
        farthest_from[start] = max(farthest_from[start], tap + size)
    taps = watered = farthest = 0
    for place in range(length):
        farthest = max(farthest, farthest_from[place])
        if place == watered:
            if farthest <= place:
                return -1
            taps += 1
            watered = farthest
    return taps
```

## As many repairs as possible
Level: advanced
Function: most_repairs(repairs: int[][]) -> int

Each repair is a pair of the days it takes and the day by which it must be finished. You do one repair at a time without a break, starting at day 0, so a repair that starts at day `s` and takes `d` days is finished at day `s + d`. Return the largest number of repairs you can finish in time. You choose which ones to do and in which order.

Cases:
[[2, 3], [4, 6], [1, 4]] => 2
[[5, 4]] => 0
[] => 0
[[3, 3], [3, 3]] => 1
[[1, 9], [1, 9], [1, 9]] => 3
[[7, 7], [2, 8], [3, 9], [4, 10]] => 3
[[5, 5], [4, 6], [2, 6], [2, 20], [8, 20]] => 4
[[1, 5], [8, 16], [5, 27], [2, 38], [9, 49], [6, 60], [3, 11], [10, 22], [7, 33], [4, 44], [1, 55], [8, 6], [5, 17], [2, 28], [9, 39], [6, 50], [3, 61], [10, 12], [7, 23], [4, 34], [1, 45], [8, 56], [5, 7], [2, 18], [9, 29], [6, 40], [3, 51], [10, 62], [7, 13], [4, 24], [1, 35], [8, 46], [5, 57], [2, 8], [9, 19], [6, 30], [3, 41], [10, 52], [7, 63], [4, 14], [1, 25], [8, 36], [5, 47], [2, 58], [9, 9]] => 21

Hint: If you know which repairs you will do, which order is always safe?
Hint: When you are too late, which repair would you wish you had never taken?
Approach: Go through the repairs by their deadline and add each one. If the total time is now past its deadline, drop the longest repair taken so far, which a max heap finds in O(log n). The count stays as high as before, and the used time gets as small as possible, which leaves the best chance for later repairs. Time O(n log n), memory O(n). Refusing the new repair in that case is wrong, because an older and longer one may be the better one to drop.

```python
import heapq


def most_repairs(repairs):
    taken = []
    used = 0
    for days, deadline in sorted(repairs, key=lambda repair: repair[1]):
        heapq.heappush(taken, -days)
        used += days
        if used > deadline:
            used += heapq.heappop(taken)
    return len(taken)
```
