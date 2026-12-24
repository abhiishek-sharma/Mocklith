---
title: Loops, macros, objects and conditions
level: intermediate
---

## Loops and iteration
Common Lisp has small loop forms for simple cases, a large one called `loop`, and functions such as `mapcar`. Knowing when to use which makes your code easy to read.

### The small forms

```lisp
(dolist (name '("Asha" "Ben"))
  (format t "~a " name))
(terpri)
(dotimes (i 3)
  (format t "~a " i))
(terpri)
```

Output:
```text
Asha Ben 
0 1 2 
```

`dolist` goes through a list, and `dotimes` counts from 0. `terpri` ends the line. Both forms accept a third part, the result: `(dotimes (i 3 total) ...)` returns `total`. `(return value)` leaves the loop early, because these forms create a block with the name `nil`.

### The loop macro

`loop` reads like a sentence. It is a small language of its own with words, and it covers nearly every case.

```lisp
(format t "~a~%" (loop for i from 1 to 5 collect (* i i)))
(format t "~a~%" (loop for n in '(3 8 5 2) when (evenp n) sum n))
(format t "~a~%" (loop for i from 10 downto 0 by 5 collect i))
(format t "~a~%" (loop for name in '(a b c)
                       for i from 1
                       collect (list i name)))
(format t "~a~%" (loop for (key . value) in '((tea . 3) (milk . 2))
                       maximize value))
```

Output:
```text
(1 4 9 16 25)
10
(10 5 0)
((1 A) (2 B) (3 C))
3
```

Two `for` lines run side by side, and the loop ends when the first one is finished. `(key . value)` takes each pair apart.

| Words | Meaning |
|---|---|
| `for x in list` | each item of a list |
| `for x on list` | each rest of the list |
| `for x across vector` | each item of a vector or string |
| `for i from 0 below n` | counting, without `n` |
| `for x = start then next` | your own step |
| `for k being the hash-keys of table` | keys of a hash table |
| `with total = 0` | a local variable |
| `repeat 5` | a fixed number of rounds |
| `while`, `until` | conditions to stop |
| `when`, `unless`, `if ... else` | conditions for the next clause |
| `collect`, `append`, `sum`, `count`, `maximize`, `minimize` | what to build |
| `do` | any other code |
| `always`, `never`, `thereis` | tests over all items |
| `finally` | code at the end |

You can build more than one thing if you name the results with `into`:

```lisp
(defun summary (numbers)
  (loop for n in numbers
        sum n into total
        maximize n into largest
        finally (return (list total largest))))

(format t "~a~%" (summary '(3 8 5)))
(loop with left = 20
      while (> left 3)
      do (setf left (floor left 2))
      finally (format t "~a~%" left))
```

Output:
```text
(16 8)
2
```

Put all `for` and `with` lines before the body. `while` may stand between body clauses, and what comes before it still runs in the last round.

### Common traps

- `for x in` is for lists only. A string needs `across`.
- Changing the list that you loop over is not allowed. Collect what you want to keep.
- A `lambda` made inside `dotimes` or `loop` may see one shared variable that changes. If you store such functions, make a new variable in each round: `(let ((i i)) (lambda () i))`.

### Functions or loop

`(mapcar #'string-upcase names)` is shorter than a loop. For several steps, a chain of `remove-if`, `mapcar` and `reduce` builds a new list each time, and one `loop` does it in a single walk. Choose the one that a reader understands faster.

`mapcan` joins the lists that the function returns, but it destroys them, so the function must return fresh lists. In a `loop`, `append` is the safe choice.

### Recursion

Recursion fits trees and nested data. For long flat lists, use a loop. The standard does not promise that a call at the end of a function needs no stack space. SBCL does this at normal settings, but other systems, and settings for debugging, may not.

### Exercise

Write `chunks items size`, which cuts a list into parts. `(chunks '(1 2 3 4 5) 2)` gives `((1 2) (3 4) (5))`.

### Solution

```lisp
(defun chunks (items size)
  (loop while items
        collect (loop repeat size
                      while items
                      collect (pop items))))

(format t "~a~%" (chunks '(1 2 3 4 5) 2))
```

Output:
```text
((1 2) (3 4) (5))
```

`pop` takes the first item and moves the local variable `items` forward. It does not change the list of the caller.

### Key points

- `dolist` and `dotimes` are for simple walks.
- `loop` combines counting, conditions and collecting in one form.
- Use `in` for lists and `across` for vectors and strings.
- `into` lets one loop build several results.
- The standard does not promise tail call optimization.

### Questions

Question: What is the difference between `for x in` and `for x across` in loop?
Answer: `in` walks along the cells of a list. `across` goes through a vector, and a string is a vector of characters. Using the wrong one signals a type error.

Question: How do you return two results from one loop?
Answer: Name them with `into`, for example `sum n into total` and `maximize n into largest`. Then return both in `finally`, as a list or with values.

Question: Is it safe to rely on tail recursion in Common Lisp?
Answer: No, the standard does not require it. SBCL optimizes tail calls with normal settings, but high debug settings turn it off. Portable code uses loop for long repetitions.

Question: Functions that were created in a loop all return the same number. Why?
Answer: The loop may change one variable, and all closures share it. After the loop they all see its last value. Bind a new variable inside the body in each round.

## Macros and safe expansion
A **macro** is a function that receives code before it is compiled and returns new code. With it you add new forms to the language, such as a loop or a block that always closes a file. `when`, `cond`, `loop` and `defun` are macros themselves.

### Writing a template

The backquote writes a template. A comma inserts a value, and `,@` inserts the items of a list without its parentheses.

```lisp
(defmacro when-found ((name form) &body body)
  `(let ((,name ,form))
     (when ,name ,@body)))

(when-found (position (search "na" "banana"))
  (format t "at ~a~%" position))

(let ((*print-pretty* nil))
  (format t "~s~%" (macroexpand-1
                    '(when-found (x (first list)) (print x)))))
```

Output:
```text
at 2
(LET ((X (FIRST LIST))) (WHEN X (PRINT X)))
```

The macro gets the code as lists: `name` is the symbol `position`, and `form` is the list `(search "na" "banana")`. Nothing has been evaluated. The macro returns a list, and Lisp compiles that list in place of the call.

`macroexpand-1` shows the result of one step. Use it all the time while you write macros. `&body` is the same as `&rest`, but it tells editors how to indent.

Why can this not be a function? A function gets values. It could not create the variable `position` for the body, and it could not decide whether to run the body.

### Mistake 1: running code twice

If the template uses an argument twice, its code runs twice.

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

A template of `(* ,form ,form)` would call `read-size` twice. So store the value in a variable first.

### Mistake 2: names that clash

That variable needs a name. If you write `value` in the template, it can hide a variable `value` of the caller, and the code in `form` or the body sees the wrong one. This is called **variable capture**. `gensym` creates a symbol that nobody else can have.

Sometimes capture is wanted. A macro may promise that the name `it` holds the result of the test. Such macros are called anaphoric. Document this clearly.

A third point is order. The arguments should run in the order in which the user wrote them, because that is what a reader expects from any call.

### Macros around a body

The most useful macros run something before and after a block of code. By custom their name starts with `with-`.

```lisp
(defmacro with-step (name &body body)
  (let ((label (gensym)))
    `(let ((,label ,name))
       (format t "start ~a~%" ,label)
       (unwind-protect (progn ,@body)
         (format t "end ~a~%" ,label)))))

(with-step "import"
  (format t "working~%"))
```

Output:
```text
start import
working
end import
```

`unwind-protect` runs its later forms in every case, even if the body fails. A good habit is to put the work into a function that takes a `lambda`, and to let the macro only wrap the body: `(call-with-step ,name (lambda () ,@body))`. Then most of the code can be tested and changed like any function.

### When to write a macro

Write a function if you can. A macro is needed when:

- an argument must not be evaluated, or only later or several times,
- the form creates names for its body,
- you want to compute something while the program is compiled,
- you repeat a pattern of definitions, as in `defstruct`.

Macros have a price. They cannot be passed to `mapcar`. After a change, all code that uses them must be compiled again. A reader must learn each one.

### Exercise

Write a macro `repeat-times (count &body body)` that runs the body `count` times. Make sure that no name of the caller can clash.

### Solution

```lisp
(defmacro repeat-times (count &body body)
  (let ((i (gensym)))
    `(dotimes (,i ,count)
       ,@body)))

(let ((i "outer"))
  (repeat-times 2
    (format t "~a~%" i)))
```

Output:
```text
outer
outer
```

With a plain `i` in the template, the body would print 0 and 1, because the counter of the macro would hide the variable of the caller. `dotimes` evaluates `count` only once, so it needs no extra variable.

### Key points

- A macro gets code as lists and returns code.
- Backquote writes a template, `,` inserts a value and `,@` inserts the items of a list.
- Evaluate each argument once, by storing it in a variable.
- Use `gensym` for names in the template.
- Prefer a function when a function can do the job.

### Questions

Question: Why does the square macro store the value of its argument before multiplying?
Answer: Inserting the argument twice would run its code twice, which is slow and wrong when it has side effects. The variable has a gensym name so it cannot clash with the caller's variables.

Question: What is variable capture in a macro?
Answer: A name in the expansion is the same as a name in the code of the caller, so one hides the other. The caller's code then reads or changes the wrong variable. A symbol from gensym avoids this.

Question: Give an example that cannot be written as a function.
Answer: A form such as `when`, because a function would get its body already evaluated. The macro decides whether the body runs. Forms that create variables for their body need a macro for the same reason.

Question: You changed a macro, but the program still behaves in the old way. Why?
Answer: Functions that use the macro were compiled with the old expansion. They must be compiled again. A build tool such as ASDF does this when the files list their dependencies correctly.

## Generic functions and CLOS
**CLOS** is the object system of Common Lisp. It separates two things that other languages join. A **class** holds only data, in **slots**. Behavior belongs to **generic functions**, and a **method** is the part of a generic function for certain classes.

### Classes

```lisp
(defclass product ()
  ((name :initarg :name :reader product-name)
   (cents :initarg :cents :initform 0 :accessor product-cents)))

(defmethod initialize-instance :after ((p product) &key)
  (when (minusp (product-cents p))
    (error "The price must not be negative.")))

(defmethod print-object ((p product) stream)
  (print-unreadable-object (p stream :type t)
    (format stream "~a ~a" (product-name p) (product-cents p))))

(let ((pen (make-instance 'product :name "pen" :cents 200)))
  (incf (product-cents pen) 50)
  (format t "~a~%" pen))
```

Output:
```text
#<PRODUCT pen 250>
```

| Slot option | Effect |
|---|---|
| `:initarg :name` | the keyword for `make-instance` |
| `:initform 0` | the value if none is given |
| `:reader f` | a function that reads the slot |
| `:accessor f` | reads, and works with `setf` |
| `:allocation :class` | one slot shared by all objects |
| `:type integer` | a statement about the type |
| `:documentation "..."` | a text about the slot |

There are no private slots. `(slot-value pen 'cents)` always works. Use accessors by agreement, and do not export the names that are internal.

A slot without a value is **unbound**, and reading it signals an error. This finds forgotten arguments early.

The method on `initialize-instance` runs after the slots are filled. It is the place to check or compute values. The one on `print-object` says how the object prints, which helps in the debugger.

### Generic functions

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

`(a account)` in the parameters says that this method is for objects of the class `account` and its subclasses. A call looks like any function call, so you can pass a generic function to `mapcar`.

### Combining methods

For one call, Lisp collects all methods that fit and orders them from the most special class to the most general.

1. `:around` methods run first. Each decides with `(call-next-method)` whether and how to go on.
2. All `:before` methods run, the most special first.
3. The most special normal method runs. It may use `call-next-method` to run the next one, like `super` in other languages.
4. All `:after` methods run, the most general first.

The result comes from the normal method, or from the `:around` method. This lets you add a check for a subclass without touching the main method. It also spreads the logic over several places, so keep such methods few and close together.

### Choosing by several arguments

Lisp looks at the classes of **all** required arguments. This is called **multiple dispatch**.

```lisp
(defclass paper () ())
(defclass stone () ())

(defgeneric winner (a b)
  (:method (a b)
    (declare (ignore a b))
    "nobody")
  (:method ((a paper) (b stone)) "paper")
  (:method ((a stone) (b paper)) "paper"))

(let ((p (make-instance 'paper))
      (s (make-instance 'stone)))
  (format t "~a ~a~%" (winner s p) (winner s s)))
```

Output:
```text
paper nobody
```

In a language with methods inside classes, you would need a special pattern for this. A method can also be for one value: `((kind (eql :tea)))`. Methods work on built-in classes too, such as `integer` and `string`.

### Inheritance

A class may have several parents. Slots with the same name become one. The order of the parents decides which method is more special. Small classes that add one ability are called **mixins**.

Classes can be redefined while the program runs. Existing objects get the new slots. This is one reason why long-running Lisp programs can be repaired without a stop.

### Structure or class

Use `defstruct` for small and fast data. Use `defclass` when you need several parents, checks at creation, or changes while the program runs.

### Exercise

Define `area` for two classes, `box` with a side and `strip` with a length and a width. Then sum the areas of a list with both.

### Solution

```lisp
(defclass box ()
  ((side :initarg :side :reader side)))
(defclass strip ()
  ((size :initarg :size :reader size)
   (width :initarg :width :reader width)))

(defgeneric area (shape))
(defmethod area ((b box)) (* (side b) (side b)))
(defmethod area ((s strip)) (* (size s) (width s)))

(let ((shapes (list (make-instance 'box :side 3)
                    (make-instance 'strip :size 4 :width 2))))
  (format t "~a~%" (reduce #'+ shapes :key #'area)))
```

Output:
```text
17
```

`area` is a normal function value, so `reduce` can use it as the key.

### Key points

- Classes hold slots, and methods belong to generic functions.
- A method is chosen by the classes of all required arguments.
- `:before`, `:after` and `:around` methods add steps around the main one.
- `call-next-method` runs the next method, like super.
- Classes can change while the program runs, and objects are updated.

### Questions

Question: How does a method in CLOS differ from a method in a language such as Java?
Answer: It belongs to a generic function, not to a class, and it is chosen from the classes of all required arguments. Methods with roles such as :before can also be combined in one call.

Question: In which order do the methods of one call run?
Answer: First the around methods, the most special one outside. Inside them run all before methods from special to general, then the most special primary method, then all after methods from general to special. Primary and around methods can continue with call-next-method.

Question: What is multiple dispatch good for?
Answer: For operations where the types of two arguments matter together, such as a collision of two shapes or printing a value to a certain device. You write one method for each interesting pair. No type tests or double calls are needed.

Question: How do you check values when an object is created?
Answer: With an after method on initialize-instance. It runs when the slots are filled, so it can compare them and signal an error. It can also compute slots from others.

## Conditions and restarts
In most languages, an exception destroys the stack before the handler runs, so the work done so far is lost. Common Lisp splits error handling into three parts: signaling a problem, offering ways to go on, and choosing one of them. This is called the **condition system**.

### The simple way: handler-case

```lisp
(define-condition low-stock (error)
  ((item :initarg :item :reader item-name))
  (:report (lambda (c stream)
             (format stream "No ~a left" (item-name c)))))

(defun take-item (name count)
  (if (plusp count)
      (1- count)
      (error 'low-stock :item name)))

(handler-case
    (progn
      (format t "~a~%" (take-item "tea" 3))
      (take-item "milk" 0)
      (format t "not reached~%"))
  (low-stock (c) (format t "~a~%" c))
  (error () (format t "something else~%")))
```

Output:
```text
2
No milk left
```

A **condition** is an object that describes a problem. `define-condition` works like `defclass`, and `:report` says how to print it. `error` signals it. `handler-case` leaves the body and runs the first clause that fits, like `catch` in other languages. `(error "Bad size ~a" n)` creates a simple error with a text.

| Form | Effect |
|---|---|
| `(error ...)` | signals, and opens the debugger if nobody handles it |
| `(warn ...)` | prints a warning and goes on |
| `(signal ...)` | signals, and goes on if nobody handles it |
| `(ignore-errors ...)` | returns `nil` and the condition on an error |
| `(assert test)` | an error if the test is false, with a chance to correct it |
| `(check-type x integer)` | an error if `x` has the wrong type |
| `(unwind-protect a b)` | runs `b` after `a` in every case |

`ignore-errors` hides every mistake. Use it only around one small call whose failure really does not matter.

### Restarts

Low-level code often knows that something is wrong, but not what the program wants to do about it. A **restart** is a named way to go on. The low-level code offers restarts, and the high-level code picks one with `handler-bind`.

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

Follow the call for `"oops"`:

1. `parse-row` signals `bad-row`. The function is stopped, but it is not gone.
2. The handler in `total` runs on top of it. It prints a line.
3. `invoke-restart` jumps to the clause `use-value` in `parse-row`, which returns 0.
4. `mapcar` goes on with the next row, as if nothing had happened.

Another caller could use the same `parse-row` and stop at the first bad row. The policy is in the caller, and the mechanism is in the function.

A handler in `handler-bind` that simply returns **declines**. The search then goes on to the next handler outside. That makes it good for writing a log.

The standard has a few restart names with functions of the same name, such as `use-value`, `continue` and `abort`. If you use these names, other code can work with your restarts without knowing you.

### The debugger

If nobody handles an error, the debugger opens and shows the restarts to a person. During development this is a gift: you can look at the variables, correct a function, and choose a restart such as "try again".

On a server no person is watching, and a thread that waits in the debugger looks like a hang. Handle all errors at the top of each request. For a script, `sbcl --script` turns the debugger off and ends with an error.

### Cleaning up

`unwind-protect` runs its cleanup when the body ends, when an error leaves it, and when `return-from` jumps out. `with-open-file` uses it.

### Exercise

Write `safe-divide a b`, which offers a restart `use-value`. Then call it with a handler that supplies 0 when b is 0, and print the sum of 10/2 and 5/0.

### Solution

```lisp
(defun safe-divide (a b)
  (restart-case (/ a b)
    (use-value (value) value)))

(handler-bind ((division-by-zero
                 (lambda (c)
                   (declare (ignore c))
                   (invoke-restart 'use-value 0))))
  (format t "~a~%" (+ (safe-divide 10 2) (safe-divide 5 0))))
```

Output:
```text
5
```

`division-by-zero` is a standard condition that `/` signals. The first division is not touched by the handler.

### Key points

- A condition describes the problem, and `error` signals it.
- `handler-case` leaves the failing code, and `handler-bind` runs while it is still active.
- A restart is a named way to go on, offered by the code that failed.
- `unwind-protect` cleans up in every case.
- On a server, handle errors at the top, so that no thread waits in the debugger.

### Questions

Question: What can a restart do that a normal catch block cannot?
Answer: It lets the failing code continue from where it is, because the handler runs before the stack is unwound. A catch block starts after the inner function is gone, so the work must begin again.

Question: What is the difference between handler-case and handler-bind?
Answer: `handler-case` first leaves the body and then runs its clause, so the inner work is lost. `handler-bind` calls a function while the failing code is still on the stack. That function can write a log, invoke a restart or decline by returning.

Question: Your Lisp server stops answering, and no error is in the log. What is a likely cause?
Answer: A thread hit an error that nobody handled and now waits in the debugger for input. I would put a handler around each request that writes the log and returns an error page. In production the interactive debugger should be disabled.

Question: Why is ignore-errors dangerous?
Answer: It catches every error, also mistakes such as a misspelled function. The program goes on with nil, and the problem appears later in another place. Handle only the condition that you expect.

## Files, streams and text input
Lisp reads and writes through **streams**. A stream can be a file, the terminal, a network connection or a string. The same functions work for all of them.

### Reading and writing files

`with-open-file` opens a file and closes it in every case.

```lisp
(defun split (text mark)
  (loop with start = 0
        for end = (position mark text :start start)
        collect (subseq text start end)
        while end
        do (setf start (1+ end))))

(let ((path "demo-stock.txt"))
  (with-open-file (out path :direction :output :if-exists :supersede)
    (format out "tea,3~%bad line~%milk,4~%"))
  (with-open-file (in path)
    (loop for line = (read-line in nil)
          while line
          do (let ((parts (split line #\,)))
               (when (= (length parts) 2)
                 (format t "~a: ~a~%" (first parts)
                         (1+ (parse-integer (second parts))))))))
  (delete-file path))
```

Output:
```text
tea: 4
milk: 5
```

- `:direction :output` opens for writing. Reading is the default.
- `:if-exists` says what happens with an old file: `:supersede` replaces it, `:append` adds at the end, `:error` stops.
- `(read-line in nil)` returns `nil` at the end of the file. Without the `nil` it signals an error there.
- `split` collects the text up to each mark. When `position` finds no further mark, `end` is `nil`. `subseq` then takes the rest, and `while` ends the loop.

For text in UTF-8, add `:external-format :utf-8`, because the default depends on the system. For binary data, use `:element-type '(unsigned-byte 8)` with `read-byte`, or with `read-sequence`, which fills a whole vector at once and is much faster.

### Output functions

| Call | Prints |
|---|---|
| `(format stream ...)` | text with directives |
| `(write-line text)` | a string and a new line |
| `(princ x)` | like `~a` |
| `(prin1 x)` | like `~s` |
| `(print x)` | a new line, then like `~s`, then a space |
| `(terpri)` | a new line |

All of them take a stream as an optional argument. Without it, they use `*standard-output*`. Because that variable is dynamic, you can send the output of any function somewhere else by binding it. Output is buffered. `(finish-output)` sends it now, which matters before you wait for input.

### Strings as streams

```lisp
(let ((text (with-output-to-string (out)
              (loop for i from 1 to 3
                    do (format out "<~a>" i)))))
  (format t "~a ~a~%" text (length text)))

(with-input-from-string (in "10 20 oops (a b)")
  (format t "~a~%" (loop for item = (read in nil)
                         while item
                         collect item)))
```

Output:
```text
<1><2><3> 9
(10 20 OOPS (A B))
```

`with-output-to-string` is the right way to build a long text. Joining with `concatenate` in a loop copies everything each time.

### Reading Lisp data

`read` reads one Lisp value: a number, a symbol, a string or a whole list. So a list printed with `~s` can be read back, and many Lisp programs keep their settings in such files.

> Never use `read` on text from outside with the normal settings. The syntax `#.` runs code while reading. Bind `*read-eval*` to `nil`, and even then prefer a real format such as JSON for data from strangers. Reading also creates a symbol for each new name, so hostile input can fill memory.

### Paths

A **pathname** is an object with parts such as directory, name and type. `(merge-pathnames "log.txt" #p"/var/app/")` gives `/var/app/log.txt`. A directory must end with a slash, or its last part is taken as a file name. `probe-file` returns `nil` if the file does not exist, and `directory` lists files. The library **UIOP**, which comes with the build tool ASDF, adds portable helpers such as `uiop:read-file-string`, `uiop:getenv` and `uiop:run-program`.

### The outside world

The standard is from 1994 and has no network, JSON or threads. Libraries fill the gap: `usocket` for sockets, `dexador` or `drakma` for web requests, `hunchentoot` for a web server, `yason` or `jzon` for JSON, `cl-ppcre` for regular expressions, `cffi` for calling C, and `bordeaux-threads` for threads. In a script, the arguments are in `sb-ext:*posix-argv*`, and `(sb-ext:exit :code 1)` ends with a code.

### Exercise

Write `sum-lines stream`, which reads lines from any stream, ignores empty ones and returns the sum of the numbers. Test it with a string and no file.

### Solution

```lisp
(defun sum-lines (stream)
  (loop for line = (read-line stream nil)
        while line
        unless (string= "" (string-trim " " line))
          sum (parse-integer line)))

(with-input-from-string (in (format nil "4~%~%38~%"))
  (format t "~a~%" (sum-lines in)))
```

Output:
```text
42
```

A function that takes a stream and not a file name is easy to test and works for files, sockets and strings.

### Key points

- `with-open-file` closes the file in every case.
- `(read-line in nil)` returns `nil` at the end.
- Build long text with `with-output-to-string`.
- `read` on foreign text can run code, so bind `*read-eval*` to `nil` or avoid it.
- Write functions that take a stream, not a path.

### Questions

Question: Why is calling read on user input a security problem?
Answer: The reader supports `#.`, which evaluates an expression while it reads. An attacker could run any code. Bind `*read-eval*` to nil, or better, use a parser for a simple data format.

Question: What does the nil in (read-line in nil) do?
Answer: It says that reaching the end of the file is not an error. The function then returns nil, and the loop can stop. Without it, the end signals an end-of-file condition.

Question: How do you capture what a function prints?
Answer: Bind `*standard-output*` to a string stream around the call, for example with `with-output-to-string (*standard-output*)`. The variable is dynamic, so all functions called inside write there. The function itself needs no change.

Question: How do you read a file of several gigabytes?
Answer: Line by line, or in blocks with read-sequence into a vector that is used again. Reading the whole file into one string would need all that memory. The function should take a stream, so it can be tested with a small string.

## Packages, systems and tests
A larger program has many names and many files. **Packages** keep names apart, a **system** describes the files and libraries, and tests check the result.

### Packages

A package is a table of symbols. The current one is in `*package*`, and at the start it is `cl-user`.

```lisp
(defpackage :shop
  (:use :cl)
  (:export #:total))

(in-package :shop)

(defun total (prices)
  (reduce #'+ prices))

(defun secret ()
  :hidden)

(in-package :cl-user)

(format t "~a~%" (shop:total '(1 2)))
(format t "~a~%" (shop::secret))
```

Output:
```text
3
HIDDEN
```

- `(:use :cl)` makes the standard names available without a prefix.
- `(:export #:total)` lists the public names. `#:total` is a symbol without a home, so writing it creates nothing in the current package.
- `shop:total` is a public name. `shop::secret` reaches an internal one. The two colons are a sign to the reader that a border is crossed. Nothing is truly hidden in Common Lisp, so a package is an agreement about what is stable.
- `(in-package :shop)` stands at the top of each file.

A package holds **symbols** and not functions. If the symbol `total` is exported, then everything with that name is reachable: function, variable and class.

`(:import-from :alexandria #:when-let)` takes single names. Avoid `:use` for libraries other than `:cl`. If a library adds a new name later, it can clash with yours. A **local nickname** is the better way: `(:local-nicknames (:a :alexandria))` lets you write `a:when-let`. It is not in the standard, but the main implementations have it.

A typical beginner error: you call a function in the REPL before you load its package. The reader has then created your own symbol with that name. A later `use-package` reports a name conflict. `unintern` removes the wrong symbol.

### Systems

**ASDF** is the standard build tool and comes with SBCL. A file with the ending `.asd` lists the parts:

```lisp
(asdf:defsystem "shop"
  :description "Prices and orders"
  :depends-on ("alexandria" "cl-ppcre")
  :serial t
  :components ((:file "package")
               (:file "price")
               (:file "order"))
  :in-order-to ((asdf:test-op (asdf:test-op "shop/tests"))))

(asdf:defsystem "shop/tests"
  :depends-on ("shop" "fiveam")
  :components ((:file "tests"))
  :perform (asdf:test-op (op system)
             (uiop:symbol-call :fiveam :run! :shop)))
```

`:serial t` means that each file depends on those before it. Files with macros must come before the files that use them. The name of a system is written in lower case, and by custom it is the name of the file `shop.asd`.

**Quicklisp** downloads libraries. `(ql:quickload "shop")` loads your system and all that it needs, if the folder is in `~/quicklisp/local-projects/`. For fixed versions per project, tools such as Qlot exist.

### Tests

**FiveAM**, `parachute` and `rove` are common test libraries. With FiveAM:

```lisp
(fiveam:def-suite :shop)
(fiveam:in-suite :shop)

(fiveam:test total-of-prices
  (fiveam:is (= 3 (shop:total '(1 2))))
  (fiveam:is (= 0 (shop:total '())))
  (fiveam:signals type-error (shop:total '(1 "x"))))
```

`is` checks a condition and shows the values if it fails. `signals` expects a condition. Run them from the shell for your build server:

```bash
sbcl --non-interactive --eval '(asdf:test-system "shop")'
```

A test library is only a few macros. You can see the idea in five lines:

```lisp
(defmacro check (form)
  `(format t "~a ~s~%" (if ,form "pass" "FAIL") ',form))

(let ((*print-pretty* nil))
  (check (= (+ 1 2) 3))
  (check (string= "a" "b")))
```

Output:
```text
pass (= (+ 1 2) 3)
FAIL (STRING= "a" "b")
```

A function could not print the code of the test, because it would get only the result. A macro has the code as data.

### Working style

Develop in the running Lisp: change a function, send it, try it at once. Then load everything in a fresh Lisp from time to time and run the tests there. That proves that the files alone are enough.

### Exercise

Two libraries both export a symbol named `split`. Your package uses both with `:use`. What happens, and what do you write?

### Solution

`defpackage` signals a name conflict, because `split` cannot mean two symbols in one package. Do not use whole libraries. Give them local nicknames and write the prefix:

```lisp
(defpackage :report-tool
  (:use :cl)
  (:local-nicknames (:text :first-library)
                    (:re :second-library)))
```

Now `text:split` and `re:split` are both clear to a reader. If you must use both packages, `:shadowing-import-from` chooses one of the symbols.

### Key points

- A package is a table of symbols, and `:export` lists the public ones.
- `pkg:name` is public access, and `pkg::name` reaches inside.
- Prefer local nicknames over `:use` for libraries.
- ASDF describes the files, and Quicklisp fetches libraries.
- Load and test in a fresh Lisp, not only in the running one.

### Questions

Question: What is the difference between shop:total and shop::total?
Answer: One colon works only for symbols that the package exports. Two colons reach any symbol, also internal ones. Using two colons on a foreign package means that you depend on something that may change.

Question: What does a package contain?
Answer: Symbols, and not functions or variables directly. A symbol can name a function, a variable and a class at the same time. Exporting the symbol makes all of them reachable.

Question: Why write #:total in defpackage and not total?
Answer: A plain symbol would be created in the package that is current when the form is read. `#:total` belongs to no package, so nothing is left behind. Only the name of the symbol is used.

Question: Why do files with macros have to be loaded first?
Answer: A macro runs while other code is compiled. If the compiler does not know it yet, it treats the form as a normal function call. The program then fails at run time with an undefined function or strange arguments.
