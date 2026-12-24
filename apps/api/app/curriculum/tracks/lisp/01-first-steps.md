---
title: Expressions, variables and functions
level: basic
---

## Code, lists and quoting
Common Lisp is a language in which you change a program while it runs, and in which you can add new forms to the language itself. Both come from one idea: **a program is written as lists**, and Lisp is very good at working with lists. The language has a standard from 1994 that has not changed since, so old code still works.

### Install and run

There are several implementations of the standard. **SBCL** is the most used free one and compiles to fast machine code. Install it from your system's packages. Then start `sbcl` and type expressions:

```text
* (+ 1 2)
3
* (string-upcase "tea")
"TEA"
```

This loop of read, evaluate and print is called the **REPL**. Lisp programmers keep it open all day. They write code in an editor, usually Emacs with SLIME or SLY, or another editor with a Lisp plugin, and send single functions to the running Lisp. To run a file as a script, use `sbcl --script file.lisp`.

If you make a mistake in the REPL, you land in the **debugger**. It shows the error and a numbered list of ways to go on. Type the number of `ABORT` to get back. Leave SBCL with `(sb-ext:exit)`.

### One form for everything

A call is a list: the function comes first, then the arguments. There are no other operators and no order of operations to learn.

| Usual notation | Lisp |
|---|---|
| `1 + 2 * 3` | `(+ 1 (* 2 3))` |
| `a < b && b < c` | `(< a b c)` |
| `f(x, y)` | `(f x y)` |
| `price = 5` | `(setf price 5)` |

Parentheses are never optional and never only for grouping. `(x)` means "call the function x". So `((+ 1 2))` is an error.

The arguments are evaluated from left to right, and then the function runs. A few forms, such as `if`, follow other rules. They are called **special operators** and **macros**.

### Stopping evaluation with a quote

If you put a quote in front of a list, you get the list itself as data.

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

- `(format t "~a~%" x)` prints `x` and ends the line. `t` means the standard output, `~a` is the place for a value, and `~%` is a new line.
- `'(+ 1 2)` is a list with three items. `first` takes the first one.
- `'x` is short for `(quote x)`.

This simple link between code and data is what makes macros possible later. A macro is a function that gets code as a list and returns a new list.

### Symbols

A name such as `+` or `price` is a **symbol**, which is a kind of value of its own. Symbols are used as names of variables and functions, and also as data, where other languages use enums or short strings. The reader turns letters into upper case, so `price`, `Price` and `PRICE` are the same symbol, and it prints as `PRICE`. Words are joined with a hyphen: `total-price`.

A symbol that starts with a colon, such as `:red`, is a **keyword**. It evaluates to itself, so it needs no quote. Use keywords for fixed choices and for named arguments.

### True and false

The empty list `()` and the symbol `nil` are the same object, and this object also means false. Everything else counts as true, even `0` and the empty string. The usual value for true is `t`.

> Do not change a quoted list with functions such as `sort` or `nconc`. It is a constant in your program, and changing it is undefined. Build a list that you want to change with `(list 3 1 2)`.

### Comments

`;` starts a comment that goes to the end of the line. One is used after code, two on their own line inside a function, three before a function. `#|` and `|#` enclose a longer one.

### Exercise

Write an expression that computes the average of 4, 8 and 15, and print it. Then print the unevaluated expression.

### Solution

```lisp
(format t "~a~%" (/ (+ 4 8 15) 3))
(format t "~a~%" '(/ (+ 4 8 15) 3))
```

Output:
```text
9
(/ (+ 4 8 15) 3)
```

The only difference is the quote. The first line runs the list as code, and the second one prints it as data.

### Key points

- A call is a list with the function in front.
- A quote gives you the list as data and stops evaluation.
- `nil`, `()` and false are one object, and all other values are true.
- Names are symbols, and they are read as upper case.
- Never change a quoted list, because it is a constant.

### Questions

Question: What is the difference between (+ 1 2) and '(+ 1 2)?
Answer: The first is run as code and gives 3. The quote stops that, so the second is a list of three items that you can use as data.

Question: Which values count as false in Common Lisp?
Answer: Only nil, which is the same object as the empty list. The number 0, the empty string and an empty array are all true.

Question: Why does `(sort '(3 1 2) #'<)` count as a bug?
Answer: `sort` may change its argument, and a quoted list is a constant of the program. Changing a constant is undefined, and the list can look different at the next call. Use `(sort (list 3 1 2) #'<)` or copy the list first.

Question: What does "code is data" mean in Lisp?
Answer: Source text is read into ordinary lists and symbols before it is compiled. So a program can take, build and change code with the same functions that it uses for other lists. Macros are built on this.

## Variables, scope and conditions
This lesson shows how to name values and how to choose between branches. One thing is special in Common Lisp: it has two kinds of variables, and they behave differently.

### Local variables

`let` creates local variables. Each has a pair in the first list. The body follows, and the last value of the body is the value of the whole form.

```lisp
(let ((price 40)
      (count 3))
  (format t "~a~%" (* price count)))

(let* ((net 100)
       (tax (/ net 5)))
  (setf net (+ net tax))
  (format t "~a ~a~%" net tax))
```

Output:
```text
120
120 20
```

`let` computes all values first and then creates the variables, so one cannot use another. `let*` goes step by step, and later values can use earlier names. `setf` changes a variable. It also changes places inside data, such as `(setf (first list) 5)`. `incf` and `decf` add and subtract.

Such variables are **lexical**: they are visible only in the text of the `let`.

### Global variables are special

`defparameter` and `defvar` create global variables. Their names have stars around them, `*like-this*`. The stars are a habit, but an important one, because these variables are **dynamic**, also called special. If you bind one with `let`, all functions that are called from there see the new value. After the `let`, the old one is back.

```lisp
(defparameter *tax-rate* 20)

(defun with-tax (price)
  (+ price (/ (* price *tax-rate*) 100)))

(format t "~a~%" (with-tax 50))
(let ((*tax-rate* 0))
  (format t "~a~%" (with-tax 50)))
(format t "~a~%" (with-tax 50))
```

Output:
```text
60
50
60
```

`with-tax` does not get the rate as an argument, and still the caller could change it for a time. The standard library uses this for settings, for example `*standard-output*`, which says where printed text goes. Without the stars in the name, a reader would not expect this effect. That is why the habit matters.

`defvar` sets a value only if the variable has none yet. `defparameter` always sets it. Use `defvar` for data that should survive when you load the file again, and `defparameter` for settings. `defconstant` is for values that never change.

### Choosing

```lisp
(defun grade (points)
  (cond ((not (<= 0 points 100)) :invalid)
        ((>= points 50) :passed)
        (t :failed)))

(defun day-kind (day)
  (case day
    ((:saturday :sunday) "rest")
    (otherwise "work")))

(format t "~a ~a ~a~%" (grade 70) (grade 20) (grade 300))
(format t "~a ~a~%" (day-kind :sunday) (day-kind :monday))
```

Output:
```text
PASSED FAILED INVALID
rest work
```

| Form | Use |
|---|---|
| `(if test yes no)` | exactly one expression for each branch |
| `(when test a b)` | several expressions, only if true |
| `(unless test a b)` | several expressions, only if false |
| `(cond (test a b) ...)` | several tests in order, `t` as the last one |
| `(case key (value a) ...)` | compares with constants |
| `(and a b)`, `(or a b)` | stop early and return the deciding value |

All of them return a value. If no branch fits, the result is `nil`.

`if` takes one expression per branch. To run several, use `(progn a b)`, or better `when` or `cond`.

`case` compares with `eql`, so it works for symbols, numbers and characters but not for strings. Do not quote the values. `('red ...)` is read as `((quote red) ...)` and matches the symbols `quote` and `red`. This bug causes no error message.

`or` is the usual way to give a default: `(or name "guest")`. Take care when `nil` is a valid value.

### Comparing

Numbers are compared with `=`, `/=`, `<`, `<=`. They take many arguments, so `(<= 0 x 100)` tests a range. For other values there are `eql`, `equal` and `string=`, which a later lesson compares.

### Exercise

Write `shipping weight country`. Up to 1 kilogram costs 5, up to 5 costs 9, and more costs 20. If the country is not `:india`, the cost is doubled.

### Solution

```lisp
(defun shipping (weight country)
  (let ((cost (cond ((<= weight 1) 5)
                    ((<= weight 5) 9)
                    (t 20))))
    (if (eql country :india)
        cost
        (* 2 cost))))

(format t "~a ~a~%" (shipping 1 :india) (shipping 7 :norway))
```

Output:
```text
5 40
```

`cond` returns the cost, so the `let` can store it directly. There is no need to set a variable in each branch.

### Key points

- `let` binds in parallel, and `let*` binds one after the other.
- Variables from `defvar` and `defparameter` are dynamic and wear stars.
- A `let` on a dynamic variable changes it for all calls inside, then restores it.
- `cond` and `case` return a value, and `nil` if nothing fits.
- Do not quote the values in `case`.

### Questions

Question: What is the difference between a lexical and a dynamic variable?
Answer: A lexical variable is visible only in the text of the form that binds it. A dynamic one is visible to every function that is called while the binding is active. Variables made with defvar and defparameter are dynamic.

Question: What is the difference between defvar and defparameter?
Answer: `defvar` gives a value only if the variable has none, so loading the file again keeps the current data. `defparameter` sets the value each time. Use defvar for state and defparameter for settings that you edit in the source.

Question: Why does `(case color ('red 1))` not do what it says?
Answer: The quote is read as `(quote red)`, a list of two symbols. The clause then matches either the symbol quote or the symbol red. Write `(red 1)` or `((red) 1)` without a quote.

Question: What happens if you forget the stars and write `(defvar level 1)`?
Answer: The variable is still dynamic. Every `let` and every parameter named level then binds the dynamic variable, and called functions see it. This leads to surprising effects, so the stars warn the reader.

## Functions as values
`defun` creates a named function. Its last expression is the result, so you need no `return`. A text after the parameters documents it, and `(documentation 'area 'function)` shows it.

```lisp
(defun area (width height)
  "Return the area of a rectangle."
  (* width height))
```

### Two places for names

Common Lisp keeps functions and variables in separate places, so one name can be both. You can call a parameter `list` and still use the function `list`. This changes how you pass functions around.

- `#'add-five` gives you the function itself as a value.
- `(funcall fn 10)` calls the function that is stored in the variable `fn`.
- `(apply fn '(1 2 3))` does the same with the arguments in a list.
- `(lambda (n) (* n n))` makes a function without a name.

```lisp
(defun apply-twice (fn value)
  (funcall fn (funcall fn value)))

(defun add-five (n)
  (+ n 5))

(format t "~a~%" (apply-twice #'add-five 10))
(format t "~a~%" (remove-if-not #'evenp '(1 2 3 4)))
(format t "~a~%" (mapcar (lambda (n) (* n n)) '(1 2 3)))
(format t "~a~%" (reduce #'+ '(1 2 3) :initial-value 10))
```

Output:
```text
20
(2 4)
(1 4 9)
16
```

Newcomers from Scheme or Python often write `(fn value)` and get an error that the function `FN` is not defined. A language with one place for all names is called a **Lisp-1**, and Common Lisp is a **Lisp-2**. Interviewers like this question.

| Function | Work |
|---|---|
| `mapcar` | applies a function to each item and collects the results |
| `mapc` | the same, without collecting |
| `remove-if`, `remove-if-not` | drops or keeps items that pass a test |
| `find-if`, `position-if` | the first item that passes, or its position |
| `reduce` | combines all items into one value |
| `every`, `some` | whether all, or any, pass |
| `count-if` | how many pass |

### Parameters

After the normal parameters you can add special ones.

```lisp
(defun make-label (text &key (width 8) (mark "*"))
  (format nil "~a ~va|" mark width text))

(defun average (first &rest others)
  (/ (+ first (reduce #'+ others))
     (1+ (length others))))

(defun greet (name &optional (greeting "Hello"))
  (format nil "~a ~a" greeting name))

(format t "~a~%" (make-label "tea"))
(format t "~a~%" (make-label "tea" :mark "-" :width 4))
(format t "~a~%" (average 2 4 9))
(format t "~a, ~a~%" (greet "Asha") (greet "Ben" "Hi"))
```

Output:
```text
* tea     |
- tea |
5
Hello Asha, Hi Ben
```

- `&optional` parameters may be left out and are given by position.
- `&key` parameters are given by name, in any order. Prefer them when there are more than one or two.
- `&rest` collects all further arguments in a list.
- A default stands in a list with the name. `(size nil size-p)` also creates `size-p`, which tells whether the caller gave a value.
- `(format nil ...)` returns the text and prints nothing.

Do not mix `&optional` and `&key` in one function, because a forgotten optional argument then swallows a key.

### Closures

A `lambda` can use variables from the code around it, and it keeps them alive. Such a function is a **closure**.

```lisp
(defun make-counter ()
  (let ((count 0))
    (lambda () (incf count))))

(let ((a (make-counter))
      (b (make-counter)))
  (funcall a)
  (funcall a)
  (format t "~a ~a~%" (funcall a) (funcall b)))
```

Output:
```text
3 1
```

Each call of `make-counter` creates a new `count`. Nobody else can reach it.

### Several return values

A function can return more than one value. The extra ones are ignored unless you ask for them. `floor` returns the quotient and the rest:

```lisp
(multiple-value-bind (each left) (floor 17 5)
  (format t "~a each, ~a left~%" each left))

(defun min-and-max (numbers)
  (values (reduce #'min numbers) (reduce #'max numbers)))

(format t "~a~%" (min-and-max '(4 9 2)))
(format t "~a~%" (multiple-value-list (min-and-max '(4 9 2))))
```

Output:
```text
3 each, 2 left
2
(2 9)
```

`values` returns them. A caller that wants only the main value simply uses it. This is better than returning a list, because nothing must be taken apart. `(nth-value 1 (floor 17 5))` takes only the second value.

### Local functions

`flet` defines functions inside another one, and `labels` allows them to call themselves. `return-from` leaves a function early: `(return-from grade :invalid)`. You need it less often than in other languages, because `cond` and `when` already return values.

### Exercise

Write `compose`, which takes two functions and returns a function that applies the second one first. `(funcall (compose #'1+ #'abs) -5)` gives 6.

### Solution

```lisp
(defun compose (f g)
  (lambda (x)
    (funcall f (funcall g x))))

(format t "~a~%" (funcall (compose #'1+ #'abs) -5))
```

Output:
```text
6
```

The returned function remembers `f` and `g`. Both are variables, so they need `funcall`.

### Key points

- Functions and variables have separate names, so use `#'name` and `funcall`.
- `&key` parameters are named, may be left out and come in any order.
- A closure keeps the variables around it alive.
- `values` returns several results, and callers may ignore the extra ones.
- The last expression is the result of the function.

### Questions

Question: A parameter called fn holds a function. Why does (fn 10) fail, and what do you write?
Answer: The first item of a call is looked up among functions, not variables, so Lisp searches for a function named fn. Write (funcall fn 10) to call the function stored in the variable.

Question: What is the difference between funcall and apply?
Answer: `funcall` takes the arguments one by one. `apply` takes the last argument as a list and spreads it. Use apply when you already have the arguments in a list.

Question: How do several return values differ from returning a list?
Answer: The caller gets the first value directly and can ignore the others without any extra code. No list is created. To use the others, the caller writes multiple-value-bind.

Question: What is a closure? Give a use for it.
Answer: It is a function that keeps access to the variables where it was created. A counter with private state is one use. Another is a callback that remembers which button or user it belongs to.
