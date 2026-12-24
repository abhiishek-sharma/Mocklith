---
title: In depth
level: advanced
---

## Solving linear systems with backslash
To solve `A*x = b`, write `x = A \ b`. The backslash operator looks at the matrix and picks a suitable method, such as triangular solving, Cholesky, LU or QR. Do not write `inv(A) * b`. Computing the inverse takes more work and usually gives a larger error. For a matrix with more rows than columns, backslash gives the least squares answer. Watch the warning that the matrix is close to singular. Then small errors in the data become large errors in the answer, and `cond(A)` shows how bad it is. If you solve many systems with the same matrix, factor it once with `decomposition` and reuse it. Store matrices with mostly zeros as `sparse`.

```matlab
A = [2 1; 1 3];
b = [5; 10];

x = A \ b;
fprintf('%.1f\n', x);
fprintf('%d\n', norm(A * x - b) < 1e-10);
```

Output:
```text
1.0
3.0
1
```

### Key points

- Backslash chooses a solving method that fits the matrix and never builds the inverse.

### Questions

Question: Why should you write A \ b instead of inv(A) * b?
Answer: Backslash chooses a solving method that fits the matrix and never builds the inverse. That takes less work and is usually more accurate, especially when the matrix is close to singular.

## Copy on write and handle objects
MATLAB passes arrays by value, but it does not copy them at once. The function gets a reference to the same memory, and a copy is made only when one side changes the data. So passing a big array to a function that only reads it is cheap, while changing one element of it can copy the whole array. Classes follow the same value rule unless they inherit from `handle`. Handle objects are shared: every variable points at the same object, so a change made in a function is seen by the caller. Use handles for things with an identity, such as a device or an open window, and value classes for plain data.

```matlab
classdef Counter < handle
    properties
        Count = 0
    end
    methods
        function increment(obj)
            obj.Count = obj.Count + 1;
        end
    end
end
```

### Key points

- The class is a value class, so the function changed its own copy.

### Questions

Question: A function changes a property of an object, but the caller does not see the change. What is the likely reason?
Answer: The class is a value class, so the function changed its own copy. Either return the changed object and assign it in the caller, or make the class inherit from handle so all variables share one object.
