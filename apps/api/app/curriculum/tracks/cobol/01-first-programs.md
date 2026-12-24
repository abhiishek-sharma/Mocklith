---
title: First programs
level: basic
---

## What COBOL is and how a program is built
COBOL was designed around 1960 for business data: accounts, orders, payrolls. Many of the systems that move money, pay pensions and handle insurance still run on it, mostly on mainframes. New programs are rare, but the old ones change every month, because laws and products change. So most COBOL work is reading and changing code that someone else wrote, and doing it without breaking anything.

The language fits this work. It describes data exactly, digit by digit. It calculates with decimal numbers, so cents are never lost in a conversion to binary. And it reads and writes millions of records at a steady speed.

### Four divisions

A program has up to four **divisions**, always in this order.

| Division | Contains |
|---|---|
| `IDENTIFICATION` | the name of the program |
| `ENVIRONMENT` | the files that the program uses, and settings of the machine |
| `DATA` | every variable and every record |
| `PROCEDURE` | the statements that run |

All data is declared in one place, before the logic. When you open an unknown program, read the DATA division first. It tells you what the program knows about.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. GREETING.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-NAME    PIC X(10) VALUE "ASHA".
       01 WS-COUNT   PIC 9(3)  VALUE 7.

       PROCEDURE DIVISION.
      * Show the name and one more than the count
           ADD 1 TO WS-COUNT
           DISPLAY "HELLO " WS-NAME "!"
           DISPLAY "COUNT " WS-COUNT
           STOP RUN.
```

Output:
```text
HELLO ASHA      !
COUNT 008
```

`WORKING-STORAGE` holds the variables of the program. `PIC X(10)` is a text of exactly 10 characters, and `PIC 9(3)` is a number of exactly 3 digits. That explains the output: the name is filled with spaces to 10 characters, and the number is shown with its zeros. `STOP RUN` ends the program.

### Columns

COBOL is older than screens. A line was a punched card with 80 columns, and the **fixed format** still follows it:

| Columns | Use |
|---|---|
| 1 to 6 | line numbers, ignored |
| 7 | `*` for a comment, `-` to continue a text, `D` for a debug line |
| 8 to 11 | area A: divisions, sections, paragraphs, level 01 |
| 12 to 72 | area B: statements |
| 73 to 80 | ignored |

Two traps come from this. A statement that starts in column 7 is not a statement. And whatever stands after column 72 is silently ignored, so a long line can lose its end. Newer compilers also accept a **free format**, where columns do not matter and a comment starts with `*>`. Old source keeps the fixed one, so this course uses it.

### Periods and scope

A **period** ends everything that is still open. Older code ended an `IF` with it, and one period in the wrong place changed the logic. Modern code closes each block with its own word, such as `END-IF` or `END-PERFORM`, and writes one period at the end of a paragraph.

```cobol
           IF WS-COUNT > 5
               DISPLAY "MANY"
               ADD 1 TO WS-COUNT
           END-IF
```

COBOL does not care about upper and lower case in names and words. Names may contain letters, digits and hyphens. The hyphen is part of the name, so `A - B` with spaces is a subtraction, and `A-B` is one name.

### Compiling

On a mainframe, a job runs the compiler and the linker. On your own machine you can learn with GnuCOBOL, a free compiler:

```bash
cobc -x greeting.cob
./greeting
```

`-x` builds a program that you can start. Without it, you get a module that other programs call. Add `-free` for free format, and `-Wall` for warnings.

Compilers differ in details, and a mainframe shop has its own set of compiler options. So a program that works with one compiler must still be tested with the one used in production.

### Exercise

This program is meant to show `TOTAL 0150`. Someone typed the third line of the PROCEDURE division so far to the right that the last word begins in column 73. What happens? How would you notice?

```cobol
           MOVE 100 TO WS-TOTAL
           ADD 50 TO WS-TOTAL
           DISPLAY "TOTAL " WS-TOTAL
```

### Solution

The compiler ignores everything after column 72, so the statement becomes `DISPLAY "TOTAL "`, which is valid. The program compiles, runs and shows `TOTAL` with no number. There is no error message. An editor that marks column 72, and a look at the compiler listing, which shows the line as the compiler saw it, reveal it.

### Key points

- The four divisions always come in the same order: identification, environment, data, procedure.
- In fixed format, column 7 marks comments and text after column 72 is ignored.
- Close blocks with `END-IF` and similar words, and use a period only at the end of a paragraph.
- Fields have an exact size, so short text is filled with spaces and numbers keep their zeros.

### Questions

Question: Which division do you read first in an unknown COBOL program, and why?
Answer: The DATA division, because every record and variable is declared there with its size and type. It shows which files and values the program handles, and after that the logic is much easier to follow.

Question: Why is COBOL still used for financial systems?
Answer: It calculates with decimal digits, so amounts are exact, and it handles large files at a steady speed. The existing programs contain decades of tested business rules. Rewriting them is expensive and risky, so companies change them step by step.

Question: What is the danger of a period inside an IF without END-IF?
Answer: The period ends the IF. The statements after it then run always, not only when the condition is true. The compiler reports nothing, because the code is valid. END-IF makes the block visible and avoids this.

Question: A long line compiles, but its last part seems to have no effect. What do you check?
Answer: In fixed format, the compiler ignores columns 73 to 80. The end of the line probably crossed column 72. Break the statement into two lines, and turn on a column marker in the editor.

## Describing data with pictures and levels
In most languages, a number is a number, and the machine decides how many bytes it takes. In COBOL you draw the field. This drawing is the **picture**, and it is also the layout of the bytes in files that other programs read. So a wrong picture is not only a style problem. It moves every field that follows.

### Pictures

| Symbol | Meaning | Example |
|---|---|---|
| `9` | one digit | `PIC 9(4)` holds 0000 to 9999 |
| `X` | any character | `PIC X(20)` holds 20 characters |
| `A` | a letter or a space | rarely used |
| `S` | the number has a sign | `PIC S9(4)` |
| `V` | place of the decimal point, not stored | `PIC 9(3)V99` holds 012.50 in 5 digits |

`(4)` repeats the symbol, so `9(4)` and `9999` are the same. The `V` is only a mark for the compiler. In a file, `PIC 9(3)V99` with the value 12.50 is the five characters `01250`, and nothing in the file says where the point is. Only the picture knows it. This is the reason why amounts that are 100 times too big are a common interface bug.

### Levels build records

Numbers in front of the names show what belongs to what. Level `01` is a whole record. Higher numbers are its parts. Most people leave gaps, such as 05 and 10, so that a level can be added later.

```cobol
       01 WS-EMPLOYEE.
          05 WS-ID           PIC 9(5).
          05 WS-FULL-NAME.
             10 WS-FIRST     PIC X(8).
             10 WS-LAST      PIC X(10).
          05 WS-SALARY       PIC 9(6)V99.
```

A field with a `PIC` is an **elementary item**. One without, such as `WS-FULL-NAME`, is a **group item**. It is simply the text of all its parts in a row, 18 characters here. The whole record is 5 + 18 + 8 = 31 bytes. A group is always treated as text, even when it contains numbers.

You can use the parts and the group in one program. `MOVE SPACES TO WS-FULL-NAME` clears both names.

### Special levels

- `77` declares a single field that is not part of a record. Most teams use `01` for that as well.
- `88` gives a name to a value. It takes no storage.
- `66` with `RENAMES` gives a second name to a range of fields. You will see it only in old code.

The level `88` is one of the best features of the language, because it puts the meaning of a code next to the field:

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. STATUS88.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-ORDER-STATUS     PIC X VALUE "O".
          88 ORDER-OPEN       VALUE "O".
          88 ORDER-SHIPPED    VALUE "S".
          88 ORDER-FINISHED   VALUE "S" "C".

       PROCEDURE DIVISION.
           IF ORDER-OPEN
               DISPLAY "STILL OPEN"
           END-IF
           SET ORDER-SHIPPED TO TRUE
           DISPLAY "STATUS " WS-ORDER-STATUS
           IF ORDER-FINISHED
               DISPLAY "NOTHING TO DO"
           END-IF
           STOP RUN.
```

Output:
```text
STILL OPEN
STATUS S
NOTHING TO DO
```

`IF ORDER-OPEN` tests whether the field holds `O`. `SET ... TO TRUE` puts the value into the field. A condition name can stand for several values, or for a range such as `VALUE 1 THRU 9`.

### Starting values

`VALUE` sets the content when the program starts. Without it, a field in WORKING-STORAGE has no promised content. It may hold spaces or zeros or something else, depending on the compiler and its options. A numeric field with spaces in it can stop a program at the first calculation. `INITIALIZE WS-EMPLOYEE` sets all numeric parts to zero and all text parts to spaces.

The words `ZERO`, `SPACES`, `HIGH-VALUES`, `LOW-VALUES` and `QUOTES` are **figurative constants**. They fill a field of any size. `LOW-VALUES` is the lowest character of the machine in every place, and `HIGH-VALUES` is the highest, which you will use as an end marker when files are compared.

### One area, two views

`REDEFINES` gives a second description of the same bytes:

```cobol
       01 WS-DATE          PIC 9(8) VALUE 20310409.
       01 WS-DATE-PARTS REDEFINES WS-DATE.
          05 WS-YEAR       PIC 9(4).
          05 WS-MONTH      PIC 99.
          05 WS-DAY        PIC 99.
```

Nothing is copied. `WS-MONTH` is 04 as soon as `WS-DATE` holds that number. Files with several kinds of records use this: the first character says which description is the right one. If the program looks through the wrong one, it reads nonsense, and no error appears.

`FILLER` is a name for bytes that you do not use, such as reserved space in a record. You can also leave the name out.

### Exercise

Write the record for a line of a stock file with this layout: article number, 6 characters; description, 15 characters; quantity, 5 digits with a sign stored in the last digit; price, 7 digits with 2 of them after the point; 3 unused characters. How long is the record?

### Solution

```cobol
       01 STOCK-LINE.
          05 SL-ARTICLE      PIC X(6).
          05 SL-DESCRIPTION  PIC X(15).
          05 SL-QUANTITY     PIC S9(5).
          05 SL-PRICE        PIC 9(5)V99.
          05 FILLER          PIC X(3).
```

The length is 6 + 15 + 5 + 7 + 3 = 36 bytes. The sign and the `V` take no space of their own. The price has 7 digits in total, so it is `9(5)V99` and not `9(7)V99`.

### Key points

- A picture fixes the size and the type, and `V` marks a decimal point that is not stored.
- A group item is the text of its parts, in their order.
- Level 88 names the values of a field, and `SET ... TO TRUE` stores one.
- `REDEFINES` looks at the same bytes in a second way and copies nothing.

### Questions

Question: How many bytes does PIC 9(3)V99 take in a text file, and what does 12.50 look like there?
Answer: Five bytes, and the content is 01250. The V does not take a byte. The reading program must know from its own picture that two digits belong after the point.

Question: What is the difference between a group item and an elementary item?
Answer: An elementary item has a picture and holds one value. A group item has no picture and is made of the items below it. It is handled as text with the length of all its parts together.

Question: What are level 88 entries good for?
Answer: They give a readable name to one or more values of a field, and they take no storage. The code says IF ORDER-SHIPPED, and the list of valid codes stands in one place next to the field. When a new code is added, you change that place and not fifty conditions.

Question: An interface delivers amounts that are 100 times too large. What is your first idea?
Answer: The decimal point is only implied. The sender writes the digits with two decimals, and the receiver describes the field without V99, or the other way round. Compare the pictures on both sides with a real record.

## Moving data and doing arithmetic
`MOVE` is the most frequent statement in COBOL. It looks harmless. In truth it converts, cuts and fills, and it never complains. Many wrong amounts in production start with a `MOVE` into a field that was one digit too short.

### How MOVE behaves

`MOVE A TO B` copies A into B, and the picture of B decides about the form.

- **Text** is placed at the left. Missing characters become spaces, and extra ones are cut at the **right**.
- **Numbers** are placed at the decimal point. Missing digits become zeros, and extra ones are cut on **both** ends, at the left too.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. MOVES.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-CITY    PIC X(5).
       01 WS-BIG     PIC 9(4)V99 VALUE 1234.56.
       01 WS-SMALL   PIC 9(3).
       01 WS-WIDE    PIC 9(6)V9.

       PROCEDURE DIVISION.
           MOVE "GURUGRAM" TO WS-CITY
           DISPLAY WS-CITY
           MOVE WS-BIG TO WS-SMALL
           DISPLAY WS-SMALL
           MOVE WS-BIG TO WS-WIDE
           DISPLAY WS-WIDE
           STOP RUN.
```

Output:
```text
GURUG
234
001234.5
```

The amount 1234.56 became 234. The thousands are gone, and so are the cents. No message appears. `DISPLAY` of a field with a `V` shows a point with GnuCOBOL, while a mainframe compiler shows only the digits `0012345`. For output, use the edited pictures of a later lesson.

One `MOVE` can have several targets: `MOVE ZERO TO WS-A WS-B WS-C`. A `MOVE` between two groups copies plain bytes and converts nothing, so both must have the same layout. `MOVE CORRESPONDING` copies the parts that have the same names in both groups.

### Four verbs and COMPUTE

```cobol
           ADD 5 TO WS-COUNT
           ADD WS-NET WS-TAX GIVING WS-GROSS
           SUBTRACT 1 FROM WS-STOCK
           MULTIPLY WS-PRICE BY WS-COUNT GIVING WS-TOTAL
           DIVIDE WS-TOTAL BY 3 GIVING WS-PART REMAINDER WS-REST
           COMPUTE WS-TAX = WS-NET * WS-RATE / 100
```

`TO`, `FROM` and `BY` change the field that they name. `GIVING` puts the result into another field and leaves the inputs alone. `MULTIPLY A BY B` without `GIVING` changes B, which surprises many people. `COMPUTE` takes a whole formula with `+ - * /` and `**` for powers. Put spaces around each sign.

### Rounding and size errors

The result must fit into its picture. Two things can be lost.

- **Decimals** that do not fit are cut, not rounded. Write `ROUNDED` when you want rounding.
- **Leading digits** that do not fit are lost too, unless you catch it with `ON SIZE ERROR`.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. ROUNDING.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-NET     PIC 9(5)V99 VALUE 10.50.
       01 WS-TAX     PIC 9(3)V99.
       01 WS-UNITS   PIC 9(2)    VALUE 60.

       PROCEDURE DIVISION.
           COMPUTE WS-TAX = WS-NET * 0.075
           DISPLAY "CUT      " WS-TAX
           COMPUTE WS-TAX ROUNDED = WS-NET * 0.075
           DISPLAY "ROUNDED  " WS-TAX
           ADD 50 TO WS-UNITS
               ON SIZE ERROR DISPLAY "TOO MANY UNITS"
               NOT ON SIZE ERROR DISPLAY "UNITS OK"
           END-ADD
           DISPLAY "UNITS    " WS-UNITS
           STOP RUN.
```

Output:
```text
CUT      000.78
ROUNDED  000.79
TOO MANY UNITS
UNITS    60
```

The exact tax is 0.7875. With `ON SIZE ERROR`, the target keeps its old value when the result does not fit. A division by zero is a size error too. Without the phrase, the result is wrong or the program stops, depending on the platform.

### Decimals inside a formula

A long `COMPUTE` with a division needs results in between, and the compiler decides how many digits they keep. Compilers differ here. For money, do it in steps with fields that you choose: multiply first, store with enough decimals, divide last, and round once at the end. If you round each step, the small errors add up.

### Negative numbers

A field without `S` cannot hold a sign. `MOVE -5 TO WS-X` with `PIC 9(3)` stores 005. A refund then becomes a charge. Any field that could ever be negative needs `S`. When you test, always use one negative value.

### Exercise

A price is `PIC 9(4)V99` with 99.99. A discount of 15 percent must be rounded to cents, and the result must be at least 1.00. Write the fields and statements. What is the result?

### Solution

```cobol
       01 WS-PRICE   PIC 9(4)V99 VALUE 99.99.
       01 WS-RESULT  PIC 9(4)V99.
      * ...
           COMPUTE WS-RESULT ROUNDED = WS-PRICE * 85 / 100
               ON SIZE ERROR DISPLAY "PRICE NOT VALID"
           END-COMPUTE
           IF WS-RESULT < 1
               MOVE 1 TO WS-RESULT
           END-IF
```

The exact value is 84.9915, so the result is 84.99. It multiplies by 85 before the division, and it rounds only once. Calculating the discount first and rounding it gives 15.00 and then 84.99 here, but with other prices the two ways can differ by one cent, so ask the business which rule is right.

### Key points

- A text `MOVE` cuts at the right, and a numeric `MOVE` cuts leading digits without a warning.
- Decimals are cut unless you write `ROUNDED`.
- `ON SIZE ERROR` keeps the old value and lets you react.
- A field without `S` loses the minus sign.

### Questions

Question: You move 1234 to a field with PIC 9(3). What is stored?
Answer: 234. Numbers are aligned at the decimal point, and digits that do not fit on the left are cut. The program gives no message, so check the sizes of both fields or use a calculation with ON SIZE ERROR.

Question: Totals of a report are a few cents lower than a hand calculation. What do you look for?
Answer: COMPUTE, MULTIPLY or DIVIDE statements without ROUNDED, because COBOL cuts extra decimals. I also check the decimals of fields that hold steps in between, and whether the rounding is done once at the end or for each line, as the business rule says.

Question: What is the difference between ADD A TO B and ADD A B GIVING C?
Answer: The first adds A to B and changes B. The second writes the sum of A and B to C and leaves A and B as they were. GIVING is safer when the inputs are needed later.

Question: A customer got a charge where a refund was expected. Which field error could cause this?
Answer: A field without S in its picture. The negative amount was moved into it, the sign was lost, and the program went on with a positive number. All fields on the path of the amount, including those in files, need the sign.

## Conditions, paragraphs and loops
The PROCEDURE division is a list of statements, split into named **paragraphs**. A paragraph starts with a name in column 8 and a period, and ends where the next one begins. There are no local variables and no arguments. All paragraphs work on the same data.

### IF and conditions

```cobol
           IF WS-AGE >= 18 AND WS-COUNTRY = "IN"
               DISPLAY "ADULT"
           ELSE
               DISPLAY "CHECK"
           END-IF
```

Besides `= > < >= <=` and the words `NOT`, `AND`, `OR`, there are tests on the content: `IF WS-CODE IS NUMERIC`, `IF WS-AMOUNT IS POSITIVE`, `IF WS-NAME = SPACES`. Text of different lengths is compared as if the shorter one had spaces at the end.

COBOL allows a short form that reads well and is easy to get wrong. `IF A = 1 OR 2` means `A = 1 OR A = 2`. But `IF A NOT = 1 OR 2` means `A NOT = 1 OR A NOT = 2`, which is always true. Write `IF NOT (A = 1 OR 2)`.

### EVALUATE

`EVALUATE` chooses one of several cases. The first one that fits runs, and then control leaves the block. There is no falling through into the next case.

```cobol
           EVALUATE TRUE
               WHEN WS-SCORE >= 90
                   MOVE "A" TO WS-GRADE
               WHEN WS-SCORE >= 75
                   MOVE "B" TO WS-GRADE
               WHEN OTHER
                   MOVE "C" TO WS-GRADE
           END-EVALUATE
```

`EVALUATE TRUE` takes the first condition that holds. `EVALUATE WS-CODE` compares one field with values: `WHEN 1`, `WHEN 2 THRU 5`. Always write `WHEN OTHER`, so that an unknown code is seen.

### PERFORM

`PERFORM name` runs a paragraph and comes back. It is the call of a routine, but without arguments. The same word makes loops:

| Form | Meaning |
|---|---|
| `PERFORM CHECK-LINE` | run once |
| `PERFORM CHECK-LINE 5 TIMES` | run five times |
| `PERFORM CHECK-LINE UNTIL WS-DONE = "Y"` | test first, then run, and repeat |
| `PERFORM ... WITH TEST AFTER UNTIL ...` | run first, then test |
| `PERFORM ... VARYING I FROM 1 BY 1 UNTIL I > 10` | a counting loop |
| `PERFORM ... END-PERFORM` | the body is written in place |

`UNTIL` says when to **stop**, not when to go on. People who come from languages with `while` turn it round by habit.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. LOOPS.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-I       PIC 99.
       01 WS-SUM     PIC 9(3) VALUE 0.

       PROCEDURE DIVISION.
       MAIN-PARA.
           PERFORM ADD-NUMBER
               VARYING WS-I FROM 1 BY 1 UNTIL WS-I > 4
           DISPLAY "SUM " WS-SUM " I " WS-I
           PERFORM 2 TIMES
               DISPLAY "DONE"
           END-PERFORM
           STOP RUN.

       ADD-NUMBER.
           ADD WS-I TO WS-SUM.
```

Output:
```text
SUM 010 I 05
DONE
DONE
```

After the loop, `WS-I` is 5, the first value that met the condition. Give the counter enough digits. With `PIC 9` and `UNTIL WS-I > 9`, the counter can never reach 10, so the loop never ends.

### Falling through

A paragraph does not end the program. When control reaches its last statement and nobody performed it, it goes on with the next paragraph. If you remove `STOP RUN` in the example, the program runs `ADD-NUMBER` one more time after the loop. `STOP RUN` ends the whole run. `GOBACK` returns to the caller, or ends the run if there is none, and it is the better habit.

### Reading old control flow

Old programs use `GO TO` to jump to a paragraph without coming back, and `PERFORM A THRU C` to run a range of paragraphs. A common pattern has an empty last paragraph:

```cobol
       CHECK-ORDER.
           IF ORDER-QTY = ZERO
               GO TO CHECK-ORDER-EXIT
           END-IF
           ADD 1 TO WS-VALID.
       CHECK-ORDER-EXIT.
           EXIT.
```

`PERFORM CHECK-ORDER THRU CHECK-ORDER-EXIT` runs both. The `GO TO` to the exit is a "return". If someone inserts a new paragraph between the two, it becomes part of the range. A `GO TO` that leaves the range is the real danger, because the `PERFORM` never finishes properly. In new code, use `EVALUATE`, smaller paragraphs and in-line loops.

A good structure has a short main paragraph that reads like a table of contents: `PERFORM OPEN-FILES`, `PERFORM PROCESS-ORDERS UNTIL NO-MORE-ORDERS`, `PERFORM CLOSE-FILES`. Many shops put numbers in front of the names, such as `2000-PROCESS`, so that you find them in a listing.

### Exercise

Write the loop that displays the powers of 2 from 2 to 64, one on a line, with an in-line `PERFORM` and no counter.

### Solution

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. POWERS.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-POWER   PIC 9(3) VALUE 2.

       PROCEDURE DIVISION.
           PERFORM UNTIL WS-POWER > 64
               DISPLAY WS-POWER
               MULTIPLY 2 BY WS-POWER
           END-PERFORM
           STOP RUN.
```

Output:
```text
002
004
008
016
032
064
```

`MULTIPLY 2 BY WS-POWER` changes `WS-POWER`. The field has 3 digits, so it can hold 128, the value that ends the loop. With `PIC 99` the 1 of 128 would not fit, and the loop would not stop where you expect.

### Key points

- `PERFORM` runs a paragraph and returns, and `UNTIL` states when to stop.
- Without `STOP RUN` or `GOBACK`, control falls into the next paragraph.
- `A NOT = 1 OR 2` is always true, so write `NOT (A = 1 OR 2)`.
- Give a loop counter one digit more than its limit seems to need.

### Questions

Question: What happens when you remove STOP RUN at the end of the main paragraph?
Answer: Control falls through into the next paragraph and runs it once more, and then all others after it. Paragraph names are only labels and do not stop anything.

Question: How often does PERFORM X UNTIL DONE run if DONE is true at the start?
Answer: Not at all, because the test comes first by default. With TEST AFTER, the paragraph would run once before the first test.

Question: Why is IF WS-CODE NOT = "A" OR "B" a bug?
Answer: It is read as code not equal A or code not equal B. Every value is different from at least one of them, so it is always true. The right form is IF NOT (WS-CODE = "A" OR "B"), or a level 88 for the valid codes.

Question: What does PERFORM A THRU C do, and why do teams avoid it?
Answer: It runs all paragraphs from A to C in the order of the source. The result depends on their position, so moving or inserting a paragraph changes the logic without any message. One paragraph that performs the others is clearer.
