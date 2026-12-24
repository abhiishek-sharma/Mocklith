---
title: Interview preparation
level: advanced
---

## Tricky questions and small coding tasks
Interviews with Lisp are often about how you think. Few candidates have years of practice, so clear reasoning counts more than knowing every function. You are asked to explain an unusual feature in plain words, to find a bug in five lines, and to write a small function or macro without help. This lesson collects the cases that come up most.

### Read this program

```lisp
(defparameter *level* 1)
(defun level () *level*)
(defun show-level ()
  (let ((*level* 2))
    (level)))
(format t "~a ~a~%" (show-level) (level))

(let ((items (list 3 1 2)))
  (remove 3 items)
  (format t "~a~%" items)
  (setf items (sort items #'<))
  (format t "~a~%" items))

(format t "~a ~a~%" (length '(nil)) (length nil))
(format t "~a~%" (mapcar #'list '(1 2) '(a b c)))
(format t "~a ~a~%" (eq 'tea 'TEA) (equal "tea" "TEA"))
```

Output:
```text
2 1
(3 1 2)
(1 2 3)
1 0
((1 A) (2 B))
T NIL
```

- `*level*` is dynamic, so `level` sees the value of its caller.
- `remove` returns a new list. The variable stays as it was, because nobody stored the result.
- `(nil)` is a list with one item. `nil` is the empty list.
- `mapcar` with two lists stops at the shorter one. No error is reported, so a missing item can go unnoticed.
- Symbols are read in upper case, so both are the same symbol. Strings keep their case.

### Find the bug

Say what is wrong in each line before you read the answer. One of them is right.

| Code | Problem |
|---|---|
| `(if ready (print 1) (print 2) (print 3))` | `if` takes at most three arguments |
| `(let (a 1) a)` | binds `a` and `1` as variables, needs `((a 1))` |
| `(member "x" names)` | compares strings with `eql` |
| `(setf (first '(1 2)) 5)` | changes a constant |
| `(case kind ("a" 1))` | `case` cannot compare strings |
| `(defun f (x) (let ((x x) (y (* x 2))) y))` | fine, `let` uses the outer `x` |
| `(mapcar (print x) items)` | the first argument must be a function |

SBCL reports the first two when it compiles them. The others fail later or give a wrong result in silence, so you must see them yourself.

### Explain in one or two sentences

- **What is homoiconicity?** The program text has the same structure as the basic data of the language. In Lisp, code is lists, so programs can build and change code easily.
- **What is a Lisp-2?** A language in which functions and variables have separate names. Common Lisp is one, and Scheme and Clojure are not.
- **What is a gensym?** A new symbol that no other code can contain. Macros use it for their own variables.
- **What is the difference between `setq` and `setf`?** `setq` sets variables only. `setf` also sets places such as slots, table entries and items of lists.
- **What is the image?** The running Lisp with all code and data, which can be changed while it runs and saved to a file.

### How it differs from relatives

| Topic | Common Lisp | Scheme | Clojure |
|---|---|---|---|
| Functions and variables | separate names | one name | one name |
| Empty list | same as false | not false | not false |
| Data by default | can change | can change | cannot change |
| Macros | by hand with `gensym` | mostly protected from capture | templates with safe names |
| Runs on | native compilers | many small systems | Java virtual machine |

### Exercise

Write a macro `my-or` for two forms. It returns the value of the first form if that is true, otherwise the value of the second. The first form must run only once, and the second only if needed.

### Solution

```lisp
(defmacro my-or (a b)
  (let ((value (gensym)))
    `(let ((,value ,a))
       (if ,value ,value ,b))))

(defparameter *runs* 0)
(defun probe ()
  (incf *runs*)
  :found)

(format t "~a~%" (my-or (probe) (error "not reached")))
(format t "~a~%" *runs*)
```

Output:
```text
FOUND
1
```

This task tests three things at once: that you know why a function is not enough, that you avoid running code twice, and that you use `gensym`.

### Exercise

Write `memoize`, which takes a function and returns one that remembers earlier results. It must also remember a result of `nil`.

### Solution

```lisp
(defun memoize (fn)
  (let ((table (make-hash-table :test 'equal)))
    (lambda (&rest args)
      (multiple-value-bind (value found) (gethash args table)
        (if found
            value
            (setf (gethash args table) (apply fn args)))))))

(defparameter *runs* 0)
(let ((slow (memoize (lambda (a b)
                       (incf *runs*)
                       (< a b)))))
  (format t "~a ~a~%" (funcall slow 5 2) (funcall slow 5 2))
  (format t "~a~%" *runs*))
```

Output:
```text
NIL NIL
1
```

The key is the list of arguments, so the table needs `equal`. The second value of `gethash` tells a stored `nil` from a missing entry. An interviewer waits for exactly this point.

### Key points

- Dynamic variables follow the calls, lexical ones follow the text.
- `remove` and `sort` give a result that you must store.
- `case`, `member` and `assoc` compare with `eql` unless told otherwise.
- In macros: evaluate once, in order, with `gensym` names.
- Explain each feature with the problem it solves.

### Questions

Question: What is the difference between setq and setf?
Answer: `setq` assigns only to variables. `setf` works on any place, such as `(gethash k table)`, `(first list)` or an accessor of an object. For a plain variable, setf becomes setq, so most people use only setf.

Question: How would you explain homoiconicity to a programmer who does not know Lisp?
Answer: The source code is written in the same form as the lists that the language works with. After reading, a program is a nested list that other code can inspect and change. This is why macros can add new syntax with ordinary list functions.

Question: Why must a memoize function use the second value of gethash?
Answer: The stored result can be nil, which looks like a missing key. Without the second value, such calls would be computed again each time. The second value says whether the key exists.

Question: Name a difference between Common Lisp and Scheme that affects daily code.
Answer: Common Lisp has separate places for functions and variables, so you need funcall and #'. Scheme has one place, so a function in a variable is called directly. Also, the empty list counts as false in Common Lisp but not in Scheme.

## Longer scenarios with full answers
Companies that use Common Lisp often have old and large systems: scheduling, planning, design tools or analysis of documents. The longer questions are about keeping such a system healthy. Structure your answers: what do you look at, what do you suspect, what do you change, how do you prevent it.

### Scenario 1: it works only on one machine

*A colleague's program runs perfectly on their computer. On the build server it fails with an undefined function.*

The image of the colleague holds definitions that are not in the files, or the files are loaded in another order there. Start a fresh SBCL with `--no-userinit`, so that no personal settings are loaded, and load the system with ASDF. The missing name shows which file or library is absent. Add it to the `.asd` file or move the definition.

To prevent this, let the build server load the system in a fresh image and run the tests for every change. Treat undefined functions and variables as errors.

### Scenario 2: a macro that behaves strangely

*This macro should run a body with a timer variable. Some users report that their own variable `start` has a wrong value.*

```lisp
(defmacro with-timer (&body body)
  `(let ((start (get-internal-real-time)))
     ,@body
     (- (get-internal-real-time) start)))
```

The name `start` in the template hides a variable of the user. The body then reads the clock value. A `gensym` fixes it:

```lisp
(defmacro with-timer (&body body)
  (let ((start (gensym "START")))
    `(let ((,start (get-internal-real-time)))
       ,@body
       (- (get-internal-real-time) ,start))))
```

Then name the second weakness: if the body leaves with an error, nothing is reported, and the value of the body is lost. A better design returns the value of the body and the time as two values, or moves the work into a function that takes a closure. Finally, all code that uses the macro must be compiled again after the change.

### Scenario 3: the server becomes slow over days

1. Look at memory over time, with `(room)` or the numbers of the garbage collector. If it grows, something keeps the data alive.
2. Suspects are hash tables that work as caches without a limit, lists that grow with `push`, and new symbols. Each call of `intern` or `read` on foreign text creates symbols that stay in the package.
3. If memory is stable, look at time with the profiler. A list that was small at the start and is searched with `assoc` becomes slow when it has a hundred thousand entries.
4. Correct it with a limit for the cache, a hash table for the search, and strings in place of symbols for foreign data.

### Scenario 4: change a running system

*A bug must be fixed on a server that may not stop.*

Lisp can do this, and a strong answer shows both the way and the risk. Fix the bug in the source first, with a test. Load the changed file into a copy of the system and run the tests. Then connect to the image through a protected channel, load the compiled file and check. Redefined functions are used at the next call. A function that is inlined, or a macro, needs its callers compiled again. For classes, existing objects are updated when they are next used, and a method on `update-instance-for-redefined-class` can fill new slots.

Write down what was loaded, and restart from the released files at the next chance. Otherwise nobody knows what is really running.

### Scenario 5: why Lisp here, and why not

*Would you choose Common Lisp for a new project?*

Give both sides. It fits problems whose shape is not yet known, rule systems, languages for experts, and programs that must be changed while they run. It is stable, so code from decades ago still works, and it is fast. Against it speak a small job market, fewer libraries than large languages have, and uneven documentation. For a simple web service in a team without Lisp experience, another language is the safer choice. The interviewer wants to see that you decide by the problem.

### Exercise

You review this function. List every problem that you see, then write a better version.

```lisp
(defun load-config (path)
  (let ((in (open path)))
    (setf config (eval (read in)))
    (close in)
    config))
```

### Solution

- `config` is not declared. It should be a parameter with stars, or simply the return value.
- If `read` fails, the file stays open. Use `with-open-file`.
- `eval` runs whatever is in the file. The settings should be data.
- The reader itself can run code through `#.`, so `*read-eval*` must be `nil`.
- A missing file or an empty one gives an error that says nothing useful.

```lisp
(defun load-config (path)
  "Return the property list stored in the file at PATH."
  (with-open-file (in path :external-format :utf-8)
    (let* ((*read-eval* nil)
           (config (read in nil)))
      (if (and (consp config) (keywordp (first config)))
          config
          (error "The file ~a holds no settings." path)))))
```

### Key points

- Reproduce problems in a fresh image without personal settings.
- Look for capture, double evaluation and lost values when you review a macro.
- Memory that grows means that a table, a list or new symbols hold it.
- Patching a live image needs a tested source change and a record.
- Judge the language by the problem and the team, not by taste.

### Questions

Question: What do you check first when Lisp code runs on one machine but not on another?
Answer: I load the system in a fresh image without the user's init file. Usually a definition exists only in the running image, or a dependency is missing in the system file. After the fix, the build does the same for every change.

Question: How can symbols cause a memory leak?
Answer: `read` and `intern` create a symbol for each new name and store it in the package, which keeps it forever. If names come from users or documents, the package grows without a limit. Keep such data as strings, or turn only known names into symbols.

Question: Is it a good idea to fix bugs directly in a running production image?
Answer: It is possible and sometimes worth it, for example when a restart is very expensive. The change must first exist in the source and be tested on a copy. Without that, the running system and the files drift apart, and the next restart brings the bug back.

Question: When would you advise against Common Lisp?
Answer: When the team has no experience and the task is ordinary, such as a simple web service, or when important libraries are missing. Hiring and maintenance then cost more than the language saves. I would name the strengths too, so that the decision is clear.
