---
title: Numbers, lists, tables and structures
level: basic
---

## Numbers, characters and strings
Common Lisp has rich numbers. Integers have no fixed limit, and fractions are exact. This prevents bugs that are common elsewhere, but it can also surprise you with a fraction where you expected 3.5.

### Numbers

```lisp
(format t "~a ~a~%" (/ 7 2) (/ 8 2))
(format t "~a~%" (expt 2 70))
(format t "~a~%" (+ 1/3 1/6))
(format t "~a~%" (/ 7 2.0))
(format t "~a ~a~%" (floor -7 2) (truncate -7 2))
(format t "~a ~a~%" (mod -7 2) (rem -7 2))
```

Output:
```text
7/2 4
1180591620717411303424
1/2
3.5
-4 -3
1 -1
```

| Type | Example | Notes |
|---|---|---|
| integer | `42`, `#xFF`, `#b101` | grows as large as needed |
| ratio | `7/2` | exact, always in lowest terms |
| single-float | `3.5` | about 7 digits, the default |
| double-float | `3.5d0` | about 16 digits |
| complex | `#C(1 2)` | a real and an imaginary part |

`/` on two integers gives a ratio if they do not divide evenly. For whole division use `floor`, which goes down, or `truncate`, which goes toward zero. Both return the rest as a second value. `mod` belongs to `floor` and `rem` to `truncate`. `round` goes to the nearest integer, and to the even one if both are equally near.

If one number is a float, the result is a float. A literal such as `0.1` is a **single** float. For serious computing write `0.1d0`. For money use integers for the cents.

Other useful functions are `max`, `min`, `abs`, `sqrt`, `expt`, `gcd` and `evenp`. `(random 6)` gives an integer from 0 to 5. `(sqrt -4)` does not fail, it returns a complex number.

### Characters and strings

A character is written `#\a`. Some have names: `#\Space`, `#\Newline`, `#\Tab`. A string is an array of characters.

```lisp
(let ((text "banana"))
  (format t "~a ~a~%" (length text) (char text 0))
  (format t "~a~%" (subseq text 1 4))
  (format t "~a ~a~%" (position #\n text) (search "nan" text))
  (format t "~a~%" (string-upcase text))
  (format t "~a~%" (concatenate 'string text "-" "split"))
  (format t "~a~%" (remove #\a text))
  (format t "~a ~a~%" (string= "Tea" "tea") (string-equal "Tea" "tea")))
```

Output:
```text
6 b
ana
2 2
BANANA
banana-split
bnn
NIL T
```

Strings and lists are both **sequences**. So `length`, `subseq`, `position`, `find`, `count`, `remove`, `reverse`, `sort` and `reduce` work on both. This saves you from learning two sets of names.

`string=` compares exactly, and `string-equal` ignores case. `string-trim` removes characters at both ends: `(string-trim " " text)`. `(parse-integer "42")` reads a number and signals an error for bad text, unless you add `:junk-allowed t`. `(princ-to-string x)` turns any value into text.

There is no function in the standard for splitting text at a comma. You write a short one, as in the lesson on files, or use the library `split-sequence`.

### Printing with format

`format` has its own small language. A directive starts with a tilde.

| Directive | Effect |
|---|---|
| `~a` | prints for people |
| `~s` | prints so that Lisp can read it again, with quotes |
| `~d`, `~:d` | integer, with commas for thousands |
| `~5d`, `~10a` | width: numbers to the right, text to the left |
| `~,2f` | float with two digits |
| `~x`, `~b` | hexadecimal, binary |
| `~%`, `~&` | new line, new line only if not already at the start |
| `~{...~}` | repeats for each item of a list |
| `~^` | stops before the last separator |
| `~~` | a tilde |

```lisp
(format t "~a ~s~%" "tea" "tea")
(format t "~:d ~,2f~%" 1234567 3.14159)
(format t "[~5d] [~5a]~%" 42 "ab")
(format t "~{~a~^, ~}~%" '(1 2 3))
(format t "~{~a=~a ~}~%" '(:tea 3 :milk 2))
```

Output:
```text
tea "tea"
1,234,567 3.14
[   42] [ab   ]
1, 2, 3
TEA=3 MILK=2 
```

The first argument says where the text goes: `t` is the standard output, `nil` returns a string, and a stream writes to that stream. Forgetting it is a frequent mistake.

### Exercise

Write `initials name`, which returns the first letters of the words in upper case. `(initials "asha rao")` gives `AR`. Hint: a letter counts if it is at the start or follows a space.

### Solution

```lisp
(defun initials (name)
  (let ((result '())
        (previous #\Space))
    (loop for c across name
          do (when (and (char= previous #\Space) (char/= c #\Space))
               (push (char-upcase c) result))
             (setf previous c))
    (coerce (nreverse result) 'string)))

(format t "~a~%" (initials "asha rao"))
```

Output:
```text
AR
```

`loop for c across name` goes through the characters. `push` adds in front, so the list is reversed at the end. `coerce` turns the list of characters into a string.

### Key points

- Integers have no limit, and dividing them can give an exact ratio.
- `floor` and `mod` go down, and `truncate` and `rem` go toward zero.
- `0.1` is a single float, and `0.1d0` is a double.
- Sequence functions work on lists, strings and vectors.
- `~a` prints for people and `~s` for Lisp.

### Questions

Question: What does (/ 7 2) return in Common Lisp?
Answer: The ratio 7/2, which is exact. For the whole part use floor or truncate, and for a float make one argument a float, as in (/ 7 2.0).

Question: What is the difference between ~a and ~s in format?
Answer: `~a` prints for people, so a string appears without quotes. `~s` prints in the form that the reader could read again, so the quotes and escapes are there. Use ~s in debug messages to see the real type.

Question: What is the difference between mod and rem?
Answer: They differ for negative numbers. `mod` takes the sign of the divisor, so (mod -7 2) is 1. `rem` takes the sign of the first number, so (rem -7 2) is -1.

Question: Why is it useful that strings are sequences?
Answer: General functions such as find, position, remove, reduce and subseq work on strings, lists and vectors alike. You learn one set of names, and your own functions can often accept all three.

## Cons cells and lists
Lists carry most small data in Lisp, and they carry the code. To use them well, you must know how they are built.

### The cell

A list is a chain of **cons cells**. Each cell has two parts: `car`, the item, and `cdr`, the rest of the list. The last `cdr` is `nil`. `(cons 1 (cons 2 nil))` is the list `(1 2)`.

```lisp
(let* ((tail (list 2 3))
       (a (cons 1 tail))
       (b (cons 0 tail)))
  (format t "~a ~a~%" a b)
  (setf (first tail) 9)
  (format t "~a ~a~%" a b)
  (format t "~a~%" (cons 1 2)))
```

Output:
```text
(1 2 3) (0 2 3)
(1 9 3) (0 9 3)
(1 . 2)
```

`a` and `b` share the cells of `tail`, so the change is visible in both. `(1 . 2)` is a **dotted pair**: a single cell whose `cdr` is not a list.

`first` is another name for `car`, and `rest` for `cdr`. `second` and `third` go further. Taking the `car` of `nil` gives `nil` and not an error.

Adding in front is cheap. Reaching the item at position n, or the end, means walking through n cells. If you often need access by position, use a vector.

### Everyday functions

| Call | Result |
|---|---|
| `(list 1 2)` | a new list |
| `(append a b)` | joined, copies `a` and shares `b` |
| `(length a)`, `(nth 2 a)`, `(last a)` | walk through the list |
| `(member 3 a)` | the part of the list from 3 on, or `nil` |
| `(remove 3 a)` | a new list without 3 |
| `(reverse a)` | a new list |
| `(push x a)`, `(pop a)` | changes the variable `a` |
| `(union a b)`, `(set-difference a b)` | lists as sets |

`member` returns the rest and not `t`. That still counts as true.

Functions compare with `eql` by default. For strings or lists, name another test: `(member "tea" items :test #'string=)`. Forgetting `:test` is a classic beginner bug, because the call simply finds nothing. `:key` says which part of an item to look at: `(find 7 orders :key #'order-id)`.

### Functions that destroy

Some functions may reuse the cells of their argument. They are faster, and the old list is broken afterwards.

| Safe | Destructive |
|---|---|
| `append` | `nconc` |
| `reverse` | `nreverse` |
| `remove` | `delete` |
| `(sort (copy-list a) #'<)` | `sort` |

```lisp
(let* ((items (list 3 1 2))
       (sorted (sort (copy-list items) #'<)))
  (format t "~a ~a~%" items sorted)
  (setf items (sort items #'>))
  (format t "~a~%" items))
```

Output:
```text
(3 1 2) (1 2 3)
(3 2 1)
```

Two rules keep you safe. Always use the **result** of a destructive function, as with `setf` above. Use one only on a list that you have just created yourself. The common pattern is `push` in a loop and `nreverse` at the end.

### Tables made of lists

An **association list** is a list of pairs. A **property list** is a flat list with keys and values in turn.

```lisp
(let ((stock '((:tea . 3) (:milk . 0))))
  (format t "~a~%" (cdr (assoc :tea stock)))
  (format t "~a~%" (assoc :sugar stock))
  (let ((newer (acons :tea 5 stock)))
    (format t "~a~%" (cdr (assoc :tea newer)))))

(let ((user (list :name "Asha" :age 30)))
  (setf (getf user :age) 31)
  (format t "~a ~a~%" (getf user :age) (getf user :city "unknown")))
```

Output:
```text
3
NIL
5
31 unknown
```

`acons` puts a new pair in front, which hides the old one. The old table stays as it was. Both kinds are fine up to some dozens of entries. After that, a hash table is faster.

`destructuring-bind` takes a list apart in one step: `(destructuring-bind (name &key age) '("Asha" :age 30) ...)`.

### Trees

A list may contain lists, so nested lists form trees. `copy-list` copies only the top level, and `copy-tree` copies all levels. A recursive function on trees asks three questions: is it `nil`, is it an **atom**, which means no cons cell, or is it a cell with two sides?

### Exercise

Write `flatten`, which turns a nested list into a flat one. `(flatten '(1 (2 (3)) 4))` gives `(1 2 3 4)`.

### Solution

```lisp
(defun flatten (tree)
  (cond ((null tree) '())
        ((atom tree) (list tree))
        (t (append (flatten (car tree))
                   (flatten (cdr tree))))))

(format t "~a~%" (flatten '(1 (2 (3)) 4)))
```

Output:
```text
(1 2 3 4)
```

The test for `nil` must come first, because `nil` is an atom too. Without it, the result would contain a `NIL` for the end of each list.

### Key points

- A list is a chain of cells with an item and a rest.
- Lists can share cells, so a change can show up in several places.
- Name `:test #'equal` or `#'string=` when you search for strings.
- Use the result of `sort`, `delete`, `nconc` and `nreverse`, never the old variable.
- Association lists are fine for small tables.

### Questions

Question: What is a cons cell?
Answer: It is a pair with two places, called car and cdr. In a list, the car holds the item and the cdr leads to the next cell, or is nil at the end. If the cdr holds something else, you get a dotted pair.

Question: Why does (member "tea" '("tea" "milk")) return nil?
Answer: The default comparison is eql, which checks strings by identity. The two strings are different objects. Pass `:test #'string=` or `:test #'equal`.

Question: You wrote (sort items #'<) and items now has only some of its elements. What happened?
Answer: `sort` is destructive and rearranged the cells. The variable still points at a cell that is now somewhere in the middle of the result. Store the result with setf, or sort a copy.

Question: What is the difference between append and nconc?
Answer: `append` copies all lists except the last, so the arguments stay as they are. `nconc` changes the last cell of each list to join them. It is faster but breaks lists that others still use.

## Arrays, hash tables, structures and equality
Lists are not the answer to everything. For access by position you want a vector, for lookup by key a hash table, and for a thing with named parts a structure.

### Vectors and arrays

```lisp
(let ((scores (make-array 3 :initial-element 0))
      (names (make-array 0 :adjustable t :fill-pointer t)))
  (setf (aref scores 1) 7)
  (format t "~a ~a~%" scores (length scores))
  (vector-push-extend "Asha" names)
  (vector-push-extend "Ben" names)
  (format t "~a ~a~%" names (aref names 1)))

(let ((grid (make-array '(2 3) :initial-element 0)))
  (setf (aref grid 1 2) 5)
  (format t "~a ~a~%" (array-dimensions grid) (aref grid 1 2)))
```

Output:
```text
#(0 7 0) 3
#(Asha Ben) Ben
(2 3) 5
```

An array has a fixed size, unless you ask for more. With `:adjustable` and a **fill pointer**, it can grow, and `length` gives the used part. `#(1 2 3)` in the source is a constant vector, so do not change it. `(vector 1 2 3)` creates a new one.

Reading outside the bounds signals an error in normal code.

### Hash tables

```lisp
(let ((stock (make-hash-table :test 'equal)))
  (setf (gethash "tea" stock) 3
        (gethash "milk" stock) nil)
  (incf (gethash "sugar" stock 0) 2)
  (format t "~a~%" (gethash "tea" stock))
  (multiple-value-bind (value found) (gethash "milk" stock)
    (format t "~a ~a~%" value found))
  (multiple-value-bind (value found) (gethash "salt" stock)
    (format t "~a ~a~%" value found))
  (let ((names '()))
    (maphash (lambda (key value)
               (declare (ignore value))
               (push key names))
             stock)
    (format t "~a~%" (sort names #'string<))))
```

Output:
```text
3
NIL T
NIL NIL
(milk sugar tea)
```

- The `:test` says how keys are compared: `eq`, `eql`, `equal` or `equalp`. The default is `eql`. For strings you must use `'equal`.
- `gethash` returns two values: the value, and whether the key was found. You need the second one when `nil` can be a value.
- The third argument is a default. With `incf` this makes counting short.
- `remhash` removes a key, and `clrhash` removes all. `hash-table-count` gives the number of entries.
- The order of the entries is not defined.
- `(declare (ignore value))` tells the compiler that you leave the variable unused on purpose.

### Structures

`defstruct` creates a type with named slots, and also a constructor, a function to read each slot, a test and a copy function.

```lisp
(defstruct point (x 0) (y 0))

(let ((p (make-point :x 3)))
  (incf (point-y p) 4)
  (format t "~a ~a~%" (point-x p) (point-y p))
  (format t "~a ~a~%" (point-p p) (point-p 5))
  (format t "~s~%" p))
```

Output:
```text
3 4
T NIL
#S(POINT :X 3 :Y 4)
```

Structures are fast and simple. The slots can have types, as in `(x 0 :type fixnum)`, and `(:include point)` builds one structure on another. If you later change the slots in a definition, SBCL complains that the old and the new version do not fit, and you must create the objects again. Classes, which come in a later lesson, are more flexible. Start with a structure for plain data.

### Four kinds of equal

This table is asked in nearly every Lisp interview.

| Test | Two values are the same if | Use |
|---|---|---|
| `eq` | they are the same object | symbols |
| `eql` | `eq`, or equal numbers of the same type, or equal characters | the default everywhere |
| `equal` | `eql`, or lists and strings with equal content | strings and lists |
| `equalp` | like `equal`, but ignores case, and also compares arrays, structures and tables | loose comparison |
| `=` | equal as numbers, whatever the type | numbers |

```lisp
(format t "~a ~a~%" (eql 1 1.0) (= 1 1.0))
(format t "~a ~a~%" (eql "tea" (copy-seq "tea")) (equal "tea" (copy-seq "tea")))
(format t "~a ~a~%" (equal "Tea" "tea") (equalp "Tea" "tea"))
(format t "~a ~a~%" (equal (vector 1) (vector 1)) (equalp (vector 1) (vector 1)))
```

Output:
```text
NIL T
NIL T
NIL T
NIL T
```

`eq` on numbers is not reliable, because an implementation may copy them. Never use it there. `equal` does not look into arrays, except strings, and not into structures. That surprises most people.

The rule of thumb: use `eql` for symbols and single values, `equal` for lists and strings, and `=` for numbers. If you want another meaning, for example two orders with the same number, compare that part with `:key` or write your own function.

### Which container

| Need | Use |
|---|---|
| go through all items, add in front | list |
| access by position, much numeric data | vector |
| find by key in more than a few dozen entries | hash table |
| a few named parts | structure or class |
| a small table in source code | association list |

### Exercise

Write `count-words words`, which returns an association list of words and counts, sorted by word. Test it with `'("tea" "milk" "tea")`.

### Solution

```lisp
(defun count-words (words)
  (let ((counts (make-hash-table :test 'equal))
        (result '()))
    (dolist (word words)
      (incf (gethash word counts 0)))
    (maphash (lambda (word count)
               (push (cons word count) result))
             counts)
    (sort result #'string< :key #'car)))

(format t "~a~%" (count-words '("tea" "milk" "tea")))
```

Output:
```text
((milk . 1) (tea . 2))
```

`dolist` runs its body for each item. `sort` may destroy `result`, which is fine here, because the function created the list itself and returns what `sort` gives back.

### Key points

- Use `:test 'equal` for a hash table with string keys.
- `gethash` returns the value and whether the key exists.
- `defstruct` writes constructor, readers, test and copy function.
- `eq` for symbols, `eql` by default, `equal` for strings and lists, `=` for numbers.
- `equal` does not compare the content of vectors or structures.

### Questions

Question: What is the difference between eq, eql, equal and equalp?
Answer: `eq` asks for the same object. `eql` adds numbers of the same type and characters. `equal` also compares the content of lists and strings. `equalp` goes further: it ignores case and compares arrays, structures and hash tables too.

Question: Why does a lookup of a string key return nil although you stored it?
Answer: The table was probably created with the default test eql, which compares strings by identity. The string in the lookup is another object. Create the table with `:test 'equal`.

Question: How do you tell a missing key from a key with the value nil?
Answer: `gethash` returns a second value that is true if the key exists. I read it with multiple-value-bind. Another way is a default value that cannot occur in the data.

Question: When do you choose a vector over a list?
Answer: When I need items by position, or when there is much data of one type. A vector gives any item in constant time and takes less memory. A list is better for adding in front and for going through once.
