---
title: Going further
level: intermediate
---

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

### Key points

- Inserting the argument twice would run its code twice, which is slow and wrong when it has side effects.

### Questions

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

### Key points

- It belongs to a generic function, not to a class, and it is chosen from the classes of all required arguments.

### Questions

Question: How does a method in CLOS differ from a method in a language such as Java?
Answer: It belongs to a generic function, not to a class, and it is chosen from the classes of all required arguments. Methods with roles such as :before can also be combined in one call.
