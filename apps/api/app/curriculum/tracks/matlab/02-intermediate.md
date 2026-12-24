---
title: Going further
level: intermediate
---

## Preallocation and vectorized code
When you add one item at a time to an array in a loop, MATLAB may have to find a larger block of memory and copy everything again and again. Create the array at full size first with `zeros`, then fill it. This is preallocation. Vectorized code goes further and replaces the loop with one operation on whole arrays, which runs in compiled libraries. Loops are not always slow in current MATLAB, because it compiles code as it runs. So measure with `timeit` or the profiler, and do not turn clear code into an unreadable line for a small gain. A huge vectorized step can also use more memory than a loop.

```matlab
n = 5;
squares = zeros(1, n);
for k = 1:n
    squares(k) = k^2;
end

same = (1:n).^2;
fprintf('%d\n', isequal(squares, same));
fprintf('%d\n', sum(same));
```

Output:
```text
1
55
```

### Key points

- MATLAB may need to allocate new memory and copy the old data each time the array grows.

### Questions

Question: Why is growing an array inside a loop slow, and what do you do instead?
Answer: MATLAB may need to allocate new memory and copy the old data each time the array grows. Create the array at its final size with zeros and fill it, or compute it in one vectorized step.

## Cell arrays, structs and tables
A normal matrix holds one type. For mixed data you have three common choices. A cell array holds anything in each cell. Curly braces `c{1}` give the content, while round brackets `c(1)` give a smaller cell array, and mixing them up is a common error. A struct uses named fields, which is good for one record or a set of options. A table holds columns that each have a name and a type, so it fits data loaded from a file with `readtable`. Prefer tables for rows of measurements, structs for settings, and cell arrays for lists of unlike items.

```matlab
row = {'Asha', 31, true};
fprintf('%s is %d\n', row{1}, row{2});
fprintf('%s\n', class(row(1)));
fprintf('%s\n', class(row{1}));

person.name = 'Ravi';
person.age = 40;
fprintf('%s is %d\n', person.name, person.age);
```

Output:
```text
Asha is 31
cell
char
Ravi is 40
```

### Key points

- c{1} gives the content of the first cell, such as a number or text.

### Questions

Question: What is the difference between c{1} and c(1) for a cell array c?
Answer: c{1} gives the content of the first cell, such as a number or text. c(1) gives a cell array that contains that one cell, so using it as a number fails.
