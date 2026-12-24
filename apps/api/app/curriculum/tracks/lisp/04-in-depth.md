---
title: Reader, speed and a rule language
level: advanced
---

## How code is read, compiled and debugged
Between your text and the running program there are several steps. Many confusing Lisp errors come from a step that happens earlier or later than you think.

### The steps

1. **Read time.** The reader turns characters into lists, symbols and numbers.
2. **Macro expansion.** Macros replace forms by other forms until none is left.
3. **Compile time.** The compiler turns the result into machine code.
4. **Load time.** The top-level forms of a compiled file run, for example `defun`, which stores a function.
5. **Run time.** Your functions are called.

In the REPL all steps happen for each form at once. With `compile-file`, the whole file is read and compiled first, and loading comes later, perhaps in another process.

```lisp
(let ((form (read-from-string "(+ 1 (* 2 3))")))
  (format t "~s ~a~%" (first form) (length form))
  (format t "~a~%" (eval form)))
```

Output:
```text
+ 3
7
```

The text became a list of three items. `eval` runs a list as code. You rarely need `eval` in programs. If you think you do, a macro or a closure is nearly always better, because `eval` cannot see local variables and is slow.

### eval-when

A macro that calls a helper function needs this function while the file is being compiled. But `compile-file` only compiles a `defun`, it does not run it. The build fails with an undefined function, although the same file works in the REPL. `eval-when` says when a form should be evaluated.

```lisp
(eval-when (:compile-toplevel :load-toplevel :execute)
  (defun squares-below (n)
    (loop for i below n collect (* i i))))

(defmacro squares-table (n)
  `(vector ,@(squares-below n)))

(format t "~a~%" (squares-table 5))
```

Output:
```text
#(0 1 4 9 16)
```

The table is computed while compiling, and the program contains only `(vector 0 1 4 9 16)`. The three words together mean "always". Another solution is a separate file for the helpers that is loaded before.

### Reader syntax

| Text | Meaning |
|---|---|
| `'x` | `(quote x)` |
| `#'f` | `(function f)` |
| `#\a` | a character |
| `#(1 2)` | a vector |
| `#:name` | a symbol without a package |
| `#.(+ 1 2)` | the value, computed at read time |
| `#+sbcl form`, `#-sbcl form` | the form only if, or if not, on SBCL |
| `#\|...\|#` | a comment |

You can define your own syntax with `set-macro-character` and similar functions. Do this rarely, because every reader and every editor must understand it.

### Tools for finding bugs

- `(trace area)` prints each call with its arguments and result, and `(untrace)` stops it. The output looks like this:

```text
  0: (AREA 3 4)
  0: AREA returned 12
```

- `(describe 'area)` tells what a symbol names, with its parameters and documentation.
- `(inspect object)` lets you walk through an object and its parts.
- `(break "x is ~a" x)` stops and opens the debugger at this point.
- `(step (area 3 4))` goes through a call in small steps.
- `(apropos "HASH")` lists all symbols whose name contains the text.
- `(time (work))` prints the time and the memory used.
- `(disassemble 'area)` shows the machine code.

In the debugger of SBCL, `backtrace` shows the calls, a number moves to a frame, and the frame shows its variables. To see more, compile with high debug settings: `(declaim (optimize (debug 3)))` at the top of the file. The compiler then keeps all variables and does not merge calls.

### Reading compiler messages

SBCL is unusually helpful while compiling. Take its messages seriously:

- **undefined function** in a style warning: a spelling mistake, or a missing file.
- **The variable X is defined but never used**: often a typo in the other place.
- **undefined variable**: a missing `let`, or a global one whose file is not loaded.
- **This is not a NUMBER** or a conflict of types: the compiler proved that a call must fail.

A full `WARNING` makes `compile-file` report a failure, and ASDF stops the build. A `STYLE-WARNING` does not.

### Exercise

A file contains a constant list of names and a macro that uses it to create functions. In the REPL all is well. In the build the macro reports that the variable `*names*` is unbound. Explain why and give two fixes.

### Solution

`defparameter` is only compiled during `compile-file`, and its value is set at load time. The macro runs earlier, while the file is compiled, so the variable has no value yet. In the REPL each form was evaluated at once, which hid the problem.

Put the `defparameter` into `(eval-when (:compile-toplevel :load-toplevel :execute) ...)`, or move it into its own file that the system loads before.

### Key points

- Code is read, expanded, compiled, loaded and then run.
- `compile-file` does not evaluate a `defun` or `defparameter`, but macros run at that time.
- `eval-when` with all three words makes a definition available everywhere.
- `trace`, `inspect`, `break` and `describe` answer most questions in the running Lisp.
- Treat compiler warnings as errors in a build.

### Questions

Question: A macro works in the REPL but fails with compile-file. What is the usual cause?
Answer: The macro calls a function or reads a variable from the same file. While compiling, these definitions have not been evaluated yet. Wrap them in eval-when, or put them into a file that is loaded earlier.

Question: Why should you avoid eval in normal programs?
Answer: It cannot see lexical variables, it is slow, and with text from outside it can run anything. When you want to build code, a macro does it at compile time. When you want to delay code, a closure does it.

Question: What does #+sbcl do?
Answer: It is a reader conditional. The next form is read only if the implementation is SBCL. Portable libraries use it to choose different code for each implementation.

Question: How do you see which arguments a function gets while the program runs?
Answer: I call trace with the name of the function. Every call then prints the arguments and the result. No source change is needed, and untrace switches it off.

## Speed, types and the live image
Good Common Lisp compilers, such as SBCL, produce machine code. Simple code is fast enough for most tasks without any effort. When it is not, a few declarations can bring a loop close to C.

### Measure first

`(time (work))` shows seconds, processor cycles and **bytes consed**, which means memory that was allocated. For larger programs use the statistical profiler of SBCL:

```lisp
(require :sb-sprof)
(sb-sprof:with-profiling (:report :flat :max-samples 40000)
  (work))
```

Find the one function that takes the time, and leave the rest alone.

### Better data first

A better algorithm wins more than any declaration. Look for these causes:

| Slow | Better |
|---|---|
| `nth`, `length` or `last` on lists in a loop | a vector, or a walk through the list |
| `append` at the end in a loop | `push` and `nreverse`, or `loop collect` |
| `member` on a long list | a hash table |
| `concatenate` in a loop | `with-output-to-string` |
| double floats passed between functions | keep them inside one function |

### Types

Generic arithmetic is the main cost of the rest. Each `+` must check whether it has a small integer, a large integer, a ratio or a float. If you declare the types, the compiler uses one machine instruction.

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

- `fixnum` is an integer that fits into one machine word with a small tag. It is not allocated in memory.
- `(integer 0 100000)` gives the range. The compiler can then prove that `i` stays small.
- `(optimize (speed 3))` asks for speed. SBCL then prints notes that say where it could not produce fast code and why.

Useful types are `fixnum`, `double-float`, `(simple-array double-float (*))` for a vector of floats, `simple-string` and `(unsigned-byte 8)`.

### Safety

A declaration is a promise. With normal settings SBCL checks it when the function starts. With `(safety 0)` the checks are removed, and a wrong type can damage memory and crash the whole program. Keep `safety` at 1 at least, and use 0 only in one small function that you have measured and tested.

`(declaim (inline area))` before a function lets the compiler copy its body into the callers. That saves the call and helps with floats. If you change the function later, the callers must be compiled again.

### Memory

Lisp frees memory with a **garbage collector**. SBCL has one that divides objects by age. New objects are checked often and old ones rarely, so short-lived objects are cheap. If the program needs more memory than the limit, SBCL stops with "Heap exhausted". The option `--dynamic-space-size 4GB` raises the limit. First look for data that a global variable or a hash table still holds.

`(declare (dynamic-extent buffer))` allows the compiler to put an object on the stack. You promise that nobody keeps it after the function ends.

### Threads

The standard has no threads, but SBCL has real ones, and `bordeaux-threads` offers the same functions for all implementations. A new thread sees the global value of a dynamic variable, and not a binding that is active in the thread that created it. Protect shared data with a lock:

```lisp
(defvar *lock* (sb-thread:make-mutex :name "stock"))
(defvar *stock* (make-hash-table))

(defun add-stock (item amount)
  (sb-thread:with-mutex (*lock*)
    (incf (gethash item *stock* 0) amount)))
```

A normal hash table must not be changed by two threads at the same time.

### The image

A running Lisp with all its code and data is called the **image**. You can redefine a function in it and test at once, even on a server through a secured connection. The danger is that the image holds things that your source files no longer contain. So load the project in a fresh image regularly and in every build.

You can also save the image as a program:

```lisp
(sb-ext:save-lisp-and-die "shop" :toplevel #'main :executable t)
```

The file contains the whole Lisp. It starts fast, and users need no installation. The size is some tens of megabytes. Create it in a build script, because the process ends after saving, and close open files and threads before.

### Exercise

`(time (work))` shows little time in the garbage collector but 800 million bytes consed for a loop that adds double floats from a list. Explain the bytes and suggest two changes.

### Solution

A `double-float` does not fit into a tagged word. In generic code, each result is stored in a new small object, and the loop creates one per addition.

Declare the running total as `double-float`, so the compiler keeps it in a register. Store the numbers in a vector of the type `(simple-array double-float (*))`, which holds the raw values one after another. Both together remove almost all allocation.

### Key points

- Measure with `time` and a profiler before you change code.
- Fix the algorithm and the data structure first, then add type declarations.
- `(safety 0)` removes checks and can corrupt memory.
- A new thread does not see dynamic bindings of the thread that created it.
- Build from files in a fresh image, and save an image to ship a program.

### Questions

Question: Your code works in your running Lisp session but fails to load on the build server. What is a likely cause?
Answer: Your image still holds a function or variable that you typed in or later removed from the files, so the source is incomplete. Load the project in a fresh image often to find this early.

Question: What does a type declaration do in SBCL?
Answer: With normal safety it is checked and also used to create faster code. With safety 0 it is trusted without a check. So a wrong declaration can then damage memory.

Question: What does "bytes consed" tell you?
Answer: How much memory a computation allocated. Much allocation in a numeric loop points to boxed floats or temporary lists. Less allocation also means less work for the garbage collector.

Question: How do you deliver a Common Lisp program to a user?
Answer: I load the system in a fresh Lisp and save the image as an executable with a start function. It contains the compiler and the runtime, so nothing must be installed. The start function handles errors, so the user never sees the debugger.

## Project: a rule language for orders
A shop has many small rules: free shipping from 50 on, papers for foreign countries, a gift with certain items. The staff want to add rules often. You will build a small language for them. In Lisp this needs no parser, only functions and one macro. The same method is used for test libraries, web routes, database queries and tables of settings.

### Step 1: write it without a macro

Always begin with plain functions. A rule is a name with a function that takes an order and returns a note or `nil`.

```lisp
(defstruct order total country items)

(defvar *rules* '())

(defun add-rule (name function)
  (setf *rules* (append (remove name *rules* :key #'car)
                        (list (cons name function)))))

(defun notes-for (order)
  (loop for (nil . rule) in *rules*
        for note = (funcall rule order)
        when note collect note))

(add-rule 'free-shipping
          (lambda (order)
            (when (>= (order-total order) 50)
              "free shipping")))

(format t "~a~%" (notes-for (make-order :total 60 :country "IN")))
(format t "~a~%" (notes-for (make-order :total 20 :country "IN")))
```

Output:
```text
(free shipping)
NIL
```

- `*rules*` is a list of pairs. `add-rule` removes an old rule with the same name first. So you can change a rule in the running program by evaluating it again, and it does not appear twice.
- `(nil . rule)` in `loop` takes the pair apart and ignores the name.
- `when note collect note` skips rules that returned `nil`.
- The engine, `notes-for`, knows nothing about shipping or papers.

This already works. Look at what is repeated in each rule: `add-rule`, the quote, `lambda` and `when`. A macro can hide it.

### Step 2: add the macro

Decide first how a rule should look:

```text
(defrule free-shipping (order)
  (>= (order-total order) 50)
  "free shipping")
```

Now the macro only has to turn this into the code of step 1.

```lisp
(defstruct order total country items)
(defvar *rules* '())

(defun add-rule (name function)
  (setf *rules* (append (remove name *rules* :key #'car)
                        (list (cons name function)))))

(defun notes-for (order)
  (loop for (nil . rule) in *rules*
        for note = (funcall rule order)
        when note collect note))

(defmacro defrule (name (order) test &body result)
  `(add-rule ',name
             (lambda (,order)
               (when ,test ,@result))))

(defrule free-shipping (o)
  (>= (order-total o) 50)
  "free shipping")

(defrule export-papers (o)
  (string/= (order-country o) "IN")
  (format nil "papers for ~a" (order-country o)))

(defrule gift (o)
  (member :tea (order-items o))
  "add a sample")

(dolist (order (list (make-order :total 60 :country "DE" :items '(:tea))
                     (make-order :total 10 :country "IN" :items '(:cup))))
  (format t "~{~a~^, ~}.~%" (notes-for order)))
```

Output:
```text
free shipping, papers for DE, add a sample.
.
```

`(name (order) test &body result)` takes the form apart. The caller chooses the name of the variable, here `o`, so there is no hidden capture. `',name` inserts a quoted name. The test and the result are normal Lisp code, so a rule can use everything that the language has. The compiler checks them too.

### Step 3: tests

The engine and the rules are data, so tests can use their own list of rules. The dynamic variable helps:

```lisp
(defvar *rules* '())
(defun add-rule (name function)
  (push (cons name function) *rules*))

(add-rule 'real-rule #'identity)
(let ((*rules* '()))
  (add-rule 'test-rule #'identity)
  (format t "~a~%" (mapcar #'car *rules*)))
(format t "~a~%" (mapcar #'car *rules*))
```

Output:
```text
(TEST-RULE)
(REAL-RULE)
```

Inside the `let`, all rules go into an empty list. Afterwards the real rules are back, untouched. No code for cleaning up is needed.

### Step 4: make errors safe

One bad rule must not stop all others. Offer a restart in the engine and decide outside:

```lisp
(defun safe-notes (order)
  (loop for (name . rule) in *rules*
        for note = (handler-case (funcall rule order)
                     (error (c)
                       (warn "Rule ~a failed: ~a" name c)
                       nil))
        when note collect note))
```

The name of the rule, which `notes-for` ignored, is now useful in the message.

### What you learned about design

- Write the functions first. The macro is a thin layer for better reading.
- Decide on the look of the form before you write the macro.
- Keep the data, the rules and the engine apart.
- Rules live in source files, so they are reviewed and tested like all code.

If people who do not program should write rules, this design is not right for them, because a rule can run any code. Then you need a small fixed set of conditions as data, and a function that interprets them.

### Exercise

Add a way to turn a rule off by name, `disable-rule`. Show which function you need, and explain why it must be a function and not a macro.

### Solution

```lisp
(defvar *rules* (list (cons 'gift #'identity) (cons 'papers #'identity)))

(defun disable-rule (name)
  (setf *rules* (remove name *rules* :key #'car)))

(disable-rule 'gift)
(format t "~a~%" (mapcar #'car *rules*))
```

Output:
```text
(PAPERS)
```

The name is a normal value, and nothing has to stay unevaluated. As a function, it can also be used with `mapc` on a list of names that comes from a settings file.

### Key points

- Build the plain function version first, then the macro on top.
- A definition form should replace an older one with the same name.
- Let the user of the macro name the variables.
- A dynamic variable gives tests their own empty world.
- Code as rules is powerful, so only trusted people may write it.

### Questions

Question: Why does the project define add-rule as a function and defrule as a macro?
Answer: The function does the work and can be tested and called with computed values. The macro only removes repeated text such as lambda and quote. If the behavior changes, only the function must be compiled again.

Question: How do dynamic variables help in tests?
Answer: A let around the test binds the variable to a fresh value. All functions called inside use it, and the old value returns at the end, even after an error. So tests do not influence each other.

Question: What is the advantage of an internal language in Lisp over a separate text format?
Answer: The reader, the compiler, the editor and the debugger already work for it, so there is no parser to write. Rules can use the full language. The drawback is that rules can run any code, so they must come from people you trust.
