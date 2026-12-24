---
title: Interview preparation
level: advanced
---

## COBOL interview practice
COBOL interviews are practical. The people who hire you have a system that must run tonight. They want to know whether you read code carefully, know the usual errors, and change things without breaking others. Expect short questions about data and files, a piece of code to read, and a story: "the job failed at two in the morning, what do you do?"

### What to have ready

- The sizes of fields in `DISPLAY`, `COMP` and `COMP-3`, with one example that you can calculate aloud.
- The read loop with a first read, and the balance line method.
- The file status codes 00, 10, 22, 23, 35, 39.
- The SQL codes 0, 100, -305, -803, -805, -811, -818, -911.
- The abends S0C7, S0C4, S806, S322, SB37 and ASRA.
- One true story about a change you made: how you found the place, how you tested, what went wrong.

### Reading code: find the problems

Read this fragment and list the errors before you go on.

```cobol
       01 WS-TOTAL      PIC 9(5)V99.
       01 WS-RATE       PIC V99 VALUE 0.075.
       01 WS-I          PIC 9.
       01 WS-LINES.
          05 WS-AMOUNT  PIC S9(5)V99 OCCURS 9 TIMES.

       CALC-TOTAL.
           PERFORM VARYING WS-I FROM 1 BY 1 UNTIL WS-I > 9
               IF WS-AMOUNT(WS-I) NOT = 0 OR SPACES
                   ADD WS-AMOUNT(WS-I) TO WS-TOTAL
           END-PERFORM
           COMPUTE WS-TOTAL = WS-TOTAL + WS-TOTAL * WS-RATE.
```

- `WS-TOTAL` has no starting value. It must be set to zero at the start of the paragraph, not only by `VALUE`, because the paragraph may run again.
- `WS-TOTAL` has no sign, but the amounts can be negative. If the sum goes below zero, the sign is lost.
- `WS-RATE` has two decimals, so 0.075 does not fit. The compiler cuts it to 0.07 or reports an error.
- `WS-I` has one digit and can never be greater than 9. The loop does not end, or goes on with 0.
- `NOT = 0 OR SPACES` is always true, and a numeric field should not be compared with spaces. Use `IS NUMERIC`.
- `END-IF` is missing, so the compiler reports an error at `END-PERFORM`.
- The final `COMPUTE` has no `ROUNDED` and no `ON SIZE ERROR`.

Say what each error does to the result, not only that it is "bad style".

### Pairs that are asked often

| Pair | The difference |
|---|---|
| `COMP` and `COMP-3` | binary number, or two decimal digits in each byte |
| subscript and index | a position in a normal field, or an offset that `SET` changes |
| `SEARCH` and `SEARCH ALL` | one by one, or binary search on a sorted table |
| `STOP RUN` and `GOBACK` | ends the whole run, or returns to the caller |
| static and dynamic `CALL` | linked in, or loaded at run time |
| `BY REFERENCE` and `BY CONTENT` | the caller's field, or a copy |
| `WORKING-STORAGE` and `LOCAL-STORAGE` | kept between calls, or new for each call |
| `CONTINUE` and `NEXT SENTENCE` | does nothing, or jumps behind the next period |
| `REDEFINES` and `RENAMES` | a second layout for an area, or a second name for a range of fields |

`NEXT SENTENCE` deserves care. In code with `END-IF`, people expect it to jump behind the `END-IF`. It jumps behind the next period, which may be far away.

### Tricky cases

- `MOVE` to a group item converts nothing. `MOVE 0 TO WS-GROUP` puts one character 0 and then spaces into it. Packed fields inside become invalid. Use `INITIALIZE`.
- `PERFORM ... UNTIL` tests first. `WITH TEST AFTER` runs the body at least once.
- After `PERFORM VARYING I FROM 1 BY 1 UNTIL I > 5`, the value of I is 6.
- A second view under `REDEFINES` should never be longer than the first one. Some compilers accept it on lower levels, and then it reaches into the next field.
- A numeric field with `HIGH-VALUES` or spaces is not zero, and arithmetic with it can end in S0C7.

### How to answer a story question

Use a fixed order: **protect, find, fix, prevent.** First make sure that no more damage happens and that the data can be restored. Then find the cause with facts: message, step, record. Then make the smallest fix, test it and restart at the right place. At the end, say what would stop it from happening again. Name the people you would inform. This order works for almost each question about production.

### Key points

- Explain what an error does to the data, not only its name.
- Practice the sizes of packed fields and the read loop until you need no notes.
- Answer production questions in the order protect, find, fix, prevent.
- Admit what you have not used, and say how you would find out.

### Questions

Question: The nightly job failed with S0C7 at 2 a.m. in the third of eight steps. What do you do?
Answer: I check what the step had already written and stop the following steps. In the dump I find the statement and the record, and look at the numeric fields in hexadecimal. If one input record is bad, I put it aside with the agreement of the owner, remove the incomplete output, and restart from the third step. The next day I look for the source of the bad record and add a NUMERIC check with a reject file.

Question: A report total differs from the database by 3 cents over 10,000 lines. How do you search?
Answer: Small differences point to rounding. I compare where each side rounds: per line or at the end, and with how many decimals in between. I look for COMPUTE without ROUNDED and for target fields with too few decimals. A test with ten lines that I calculate by hand shows which rule is used, and the business decides which one is right.

Question: You must match a file of 2 million orders with a file of 1 million customers. How do you do it?
Answer: I sort both by customer number and read them side by side, comparing the keys. Each file is read once, so the time grows only with the number of records. Reading the customer by key for each order would mean 2 million random reads. If only a few hundred orders came each day, the key read would be the better choice.

Question: Two programs read the same file. One shows right amounts, the other shows them 10 times too big. What do you check?
Answer: The pictures in both programs or the copybook versions. One of them has one more or one fewer decimal behind the V, for example V9 and V99. The bytes are the same, only the reading differs. I compare both with one record in hexadecimal and use one shared copybook.

Question: A CICS screen is slow only between 10 and 11 in the morning. Where do you look?
Answer: I ask what else runs at that time. A batch job may hold locks on the same rows or files, or the number of users has its peak then. I look at the waits of the transaction, at lock conflicts and at the SQL. Typical fixes are more frequent commits in the batch job, moving it to another time, or a better index.

Question: How would you explain REDEFINES to a new colleague, and what do you warn about?
Answer: It gives a second description of the same bytes, for example a date as one number and as year, month and day. No data is copied. The program must know which view is valid, usually from a record type field. Reading a text through a numeric view gives nonsense or a data exception.

Question: Your manager wants a program of 9,000 lines rewritten in Java within three months. What do you answer?
Answer: I ask which problem the rewrite should solve. The rules in the code are the hard part, and many are not written down anywhere else. I suggest listing the inputs, outputs and rules first, building regression tests from real cases, and replacing one function at a time while old and new run in parallel. If only an interface is missing, wrapping the program is much faster and safer.

Question: A field PIC S9(4) COMP suddenly shows a negative number when the count passed 32,767. What happened?
Answer: The field has two bytes with a sign, and 32,767 is the largest value they hold. With default truncation, it would even be limited to 9,999. The counter overflowed. Use S9(9) COMP, and check all copies of the field in files and tables, because they have the same limit.
