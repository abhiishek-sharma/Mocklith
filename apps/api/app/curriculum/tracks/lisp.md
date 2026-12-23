---
title: Common Lisp
group: languages
summary: Build and change programs while they run, in a language you can extend with macros.
aliases: SBCL, ANSI Common Lisp, CLOS
---

# Basic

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

Question: A parameter called fn holds a function. Why does (fn 10) fail, and what do you write?
Answer: The first item of a call is looked up among functions, not variables, so Lisp searches for a function named fn. Write (funcall fn 10) to call the function stored in the variable.

# Intermediate

## Macros and safe expansion
A macro is a function that receives code before it is compiled and returns new code. It lets you add new forms to the language, such as a loop or a block that always closes a file. The backquote writes a template, and a comma inserts a value into it. Two mistakes are common. If the template uses an argument twice, its code runs twice, so store the result in a variable first. If that variable has a plain name, it can hide a variable of the caller, so make a unique name with `gensym`. Look at the result with `macroexpand-1`. Use a function when you can. Macros cannot be passed to `mapcar`, and code that uses them must be compiled again after a change.

```lisp
(defmacro square (form)
  (let ((value (gensym)))
    `(let ((,value ,form))
       (* ,value ,value))))

(defparameter *calls* 0)

(defun read-size ()
  (incf *calls*)
  5)

(format t "~a~%" (square (read-size)))
(format t "~a~%" *calls*)
```

Output:
```text
25
1
```

Question: Why does the square macro store the value of its argument before multiplying?
Answer: Inserting the argument twice would run its code twice, which is slow and wrong when it has side effects. The variable has a gensym name so it cannot clash with the caller's variables.

## Generic functions and CLOS
CLOS is the object system of Common Lisp. A class holds only data, in slots. Methods belong to generic functions, not to classes. When you call a generic function, Lisp picks the method that fits the classes of all required arguments, so two arguments can decide together. Methods can also be combined. A `:before` method runs first, an `:after` method runs last, and an `:around` method wraps everything and continues with `call-next-method`. This lets you add a check for a subclass without touching the main method. It also spreads the logic over several places, so keep such methods few and close together. Classes can be redefined while the program runs, and existing objects are updated.

```lisp
(defclass account ()
  ((balance :initarg :balance :accessor balance)))

(defclass savings (account) ())

(defgeneric withdraw (account amount))

(defmethod withdraw ((a account) amount)
  (decf (balance a) amount))

(defmethod withdraw :before ((a savings) amount)
  (format t "checking ~a~%" amount))

(format t "~a~%" (withdraw (make-instance 'account :balance 50) 20))
(format t "~a~%" (withdraw (make-instance 'savings :balance 100) 30))
```

Output:
```text
30
checking 30
70
```

Question: How does a method in CLOS differ from a method in a language such as Java?
Answer: It belongs to a generic function, not to a class, and it is chosen from the classes of all required arguments. Methods with roles such as :before can also be combined in one call.

# Advanced

## Conditions and restarts
In most languages, an exception destroys the stack before the handler runs, so the work done so far is lost. Common Lisp splits this into three parts. Low-level code signals a condition. It also offers restarts, which are named ways to continue. High-level code sets a policy with `handler-bind` and picks a restart. The handler runs while the failing function is still active, so a bad row can get a default value and the loop goes on. `handler-case` is the simpler form that unwinds the stack, like `catch`. If nobody handles an error, the debugger opens and shows the restarts to a person. In a server with no person watching, decide what happens then, or a thread will wait in the debugger.

```lisp
(define-condition bad-row (error)
  ((text :initarg :text :reader row-text)))

(defun parse-row (text)
  (restart-case
      (if (every #'digit-char-p text)
          (parse-integer text)
          (error 'bad-row :text text))
    (use-value (value) value)))

(defun total (rows)
  (handler-bind ((bad-row (lambda (c)
                            (format t "skipped ~a~%" (row-text c))
                            (invoke-restart 'use-value 0))))
    (reduce #'+ (mapcar #'parse-row rows))))

(format t "~a~%" (total '("10" "oops" "5")))
```

Output:
```text
skipped oops
15
```

Question: What can a restart do that a normal catch block cannot?
Answer: It lets the failing code continue from where it is, because the handler runs before the stack is unwound. A catch block starts after the inner function is gone, so the work must begin again.

## Speed, types and the live image
Good Common Lisp compilers, such as SBCL, produce native code. Generic arithmetic is the main cost, because each `+` must check whether it has a small integer, a big integer or a float. Declare types in hot functions, and ask for speed with `optimize`. A declaration is a promise. With `(safety 0)` the checks are removed, and a wrong type can damage memory, so keep some safety and measure before you change it. The other special part is the image: the running system with all its code and data. You can redefine a function in it and test at once. The danger is that the image holds things your source files no longer contain, so load the project in a fresh image regularly and in every build.

```lisp
(defun sum-below (n)
  (declare (type (integer 0 100000) n)
           (optimize (speed 3) (safety 1)))
  (let ((total 0))
    (declare (type fixnum total))
    (dotimes (i n total)
      (incf total i))))

(format t "~a~%" (sum-below 1000))
```

Output:
```text
499500
```

Question: Your code works in your running Lisp session but fails to load on the build server. What is a likely cause?
Answer: Your image still holds a function or variable that you typed in or later removed from the files, so the source is incomplete. Load the project in a fresh image often to find this early.
