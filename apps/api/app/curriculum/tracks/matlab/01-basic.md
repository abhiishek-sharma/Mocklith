---
title: The basics
level: basic
---

## Matrix and element operations
Nearly every MATLAB value is an array. A single number is a 1 by 1 matrix. Commas or spaces separate columns, and semicolons separate rows. Indexes start at 1. The plain `*` is matrix multiplication, so the inner sizes must agree. Add a dot, as in `.*`, `./` or `.^`, to work element by element. The usual trap is mixing a row and a column. In current MATLAB, adding a 1 by 3 row to a 3 by 1 column does not fail. It expands both into a 3 by 3 matrix, so check shapes with `size`.

```matlab
A = [1 2; 3 4];
B = [10 20; 30 40];

fprintf('%d %d\n', (A * B)');
fprintf('%d %d\n', (A .* B)');
```

Output:
```text
70 100
150 220
10 40
90 160
```

### Key points

- A * B is matrix multiplication, which combines rows of A with columns of B.

### Questions

Question: What is the difference between A * B and A .* B for two square matrices?
Answer: A * B is matrix multiplication, which combines rows of A with columns of B. A .* B multiplies the elements that sit in the same position.

## Selecting data with conditions
A comparison on an array gives a logical array of the same size, with true where the condition holds. You can use that array as an index. `temps(temps > 30)` returns only the matching values, and you can assign to the same selection to change them. This replaces many loops with an `if` inside. Combine conditions with `&` and `|`, which work on each element. The doubled forms `&&` and `||` are for single true or false values in an `if`. Use `find` only when you need the positions themselves.

```matlab
temps = [18 35 22 41];
hot = temps > 30;

fprintf('%d\n', temps(hot));
temps(hot) = 30;
fprintf('%d\n', sum(temps));
fprintf('%d\n', nnz(hot));
```

Output:
```text
35
41
100
2
```

### Key points

- Compare the array with 30 to get a logical array, and use it as an index in an assignment, as in temps(temps > 30) = 30.

### Questions

Question: How do you replace every value above 30 in an array without writing a loop?
Answer: Compare the array with 30 to get a logical array, and use it as an index in an assignment, as in temps(temps > 30) = 30. Only the elements where the condition is true are changed.
