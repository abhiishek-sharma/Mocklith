---
title: In depth
level: advanced
---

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

### Key points

- It lets the failing code continue from where it is, because the handler runs before the stack is unwound.

### Questions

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

### Key points

- Your image still holds a function or variable that you typed in or later removed from the files, so the source is incomplete.

### Questions

Question: Your code works in your running Lisp session but fails to load on the build server. What is a likely cause?
Answer: Your image still holds a function or variable that you typed in or later removed from the files, so the source is incomplete. Load the project in a fresh image often to find this early.
