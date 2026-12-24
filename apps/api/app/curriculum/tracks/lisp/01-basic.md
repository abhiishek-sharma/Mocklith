---
title: The basics
level: basic
---

## Code, lists and quoting
In Lisp a program is written as lists. `(+ 1 2)` is a list with three items, and Lisp runs it by calling the function named first with the rest as arguments. If you put a quote in front, `'(+ 1 2)`, you get the list itself as data and nothing is computed. This simple link between code and data is what makes macros possible later. Names such as `pen` are symbols, and they are read as upper case by default. The empty list and false are the same value, `nil`, and everything else counts as true, even 0. Do not change a quoted list with functions like `sort` or `nconc`. It is a constant in your program, so build a new one with `list`.

```lisp
(format t "~a~%" (+ 1 2))
(format t "~a~%" '(+ 1 2))
(format t "~a~%" (first '(+ 1 2)))
(format t "~a~%" (if '() "true" "false"))
(format t "~a~%" (if 0 "true" "false"))
```

Output:
```text
3
(+ 1 2)
+
false
true
```

### Key points

- The first is run as code and gives 3.

### Questions

Question: What is the difference between (+ 1 2) and '(+ 1 2)?
Answer: The first is run as code and gives 3. The quote stops that, so the second is a list of three items that you can use as data.

## Functions as values
`defun` creates a named function, and `let` creates local variables. Common Lisp keeps functions and variables in separate places, so one name can be both a variable and a function. This changes how you pass functions around. To pass the function `add-five` as a value, write `#'add-five`. To call a function that is stored in a variable, use `funcall`, or `apply` when the arguments are in a list. `lambda` makes a function without a name, and it can remember variables from the code around it. Newcomers from Scheme or Python often write `(fn value)` and get an error that the function `FN` is not defined.

```lisp
(defun apply-twice (fn value)
  (funcall fn (funcall fn value)))

(defun add-five (n)
  (+ n 5))

(format t "~a~%" (apply-twice #'add-five 10))
(format t "~a~%" (remove-if-not #'evenp '(1 2 3 4)))
(format t "~a~%" (mapcar (lambda (n) (* n n)) '(1 2 3)))
```

Output:
```text
20
(2 4)
(1 4 9)
```

### Key points

- The first item of a call is looked up among functions, not variables, so Lisp searches for a function named fn.

### Questions

Question: A parameter called fn holds a function. Why does (fn 10) fail, and what do you write?
Answer: The first item of a call is looked up among functions, not variables, so Lisp searches for a function named fn. Write (funcall fn 10) to call the function stored in the variable.
