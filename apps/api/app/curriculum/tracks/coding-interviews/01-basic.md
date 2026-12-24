---
title: The basics
level: basic
---

## Ask before you write
Many tasks are unclear on purpose. Before you write code, say the task again in your own words and ask about what is missing. Useful points are the size of the input, whether it can be empty, whether values can repeat or be negative, whether it is sorted, and what to return when there is no answer. Two or three questions are enough, and each should be able to change your solution. If the interviewer says "you decide", choose something sensible, say it aloud and write it down. Starting to code at once feels fast, but a correct solution to the wrong task is worth little.

### Key points

- Good questions could change the result: do capital letters and punctuation count, what happens when words are equally frequent, what if there are fewer than two words, and how large is the text.

### Questions

Question: The task is: "Return the two most frequent words in a text." Which questions do you ask before you start?
Answer: Good questions could change the result: do capital letters and punctuation count, what happens when words are equally frequent, what if there are fewer than two words, and how large is the text. Asking everything you can think of is not the aim.

## Work through an example by hand
A small example shows whether you understood the task, and it often shows you the method. Choose one with four to six items, not a special case, and write down the expected result. Solve it by hand and watch what you do. If you catch yourself remembering what you saw earlier, that is a hash map. If you always look at the largest of what is left, that may be a heap or sorting. Then add one difficult case, such as an empty list or equal values. Check the example with the interviewer, because a wrong expectation found now costs seconds. You will use the same example again to test your code.

### Key points

- A good reply has a small normal case, for example 1 to 4 and 3 to 6 become 1 to 6 while 8 to 9 stays.

### Questions

Question: You must merge overlapping time ranges. Give one normal example and one difficult example, each with its expected result.
Answer: A good reply has a small normal case, for example 1 to 4 and 3 to 6 become 1 to 6 while 8 to 9 stays. The difficult case is one with a real question in it, such as ranges that only touch, one inside another or an empty list.

## Begin with the simple solution
Say the most direct solution first, even if it is slow, together with its cost. It proves that you understand the task and gives you something to improve. Then ask where the work is repeated. Checking all pairs repeats the search for a partner, so a hash map can remember earlier values. Usually you do not need to write the slow version in full. Describe it in one or two sentences, name a better way, and ask whether you should go on with that. If you find nothing better in time, write the simple one properly. Working simple code is better than a clever idea that is half written.

### Key points

- Compare every pair, which is quadratic time and needs no extra memory.

### Questions

Question: You must find out whether a list contains the same value twice. Give the simple solution, its cost and one improvement.
Answer: Compare every pair, which is quadratic time and needs no extra memory. An improvement is to keep the values you have seen in a set, which is linear time with linear memory, or to sort first and compare neighbors.
