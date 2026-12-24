---
title: Text, tables, files and subprograms
level: intermediate
---

## Edited pictures and text handling
A report line needs `1,234.50` and not `0123450`. A file from another system brings names, codes and numbers in one long text. COBOL solves the first with edited pictures and the second with a few verbs for text.

### Edited pictures

An **edited** field is made for people to read. Its picture contains characters that are put between the digits.

| Symbol | Effect | Picture | 1234.5 shows as |
|---|---|---|---|
| `Z` | a leading zero becomes a space | `ZZZZ9.99` | ` 1234.50` |
| `,` and `.` | are printed at that place | `ZZ,ZZ9.99` | ` 1,234.50` |
| `*` | a leading zero becomes a star | `**,**9.99` | `*1,234.50` |
| `$$` | a dollar sign directly before the number | `$$,$$9.99` | `$1,234.50` |
| `-` or `+` | the sign, at the end or at the start | `ZZZ9.99-` | `1234.50 ` or `1234.50-` |
| `CR`, `DB` | printed only for negative values | `ZZZ9.99CR` | two spaces when positive |

You get the edited form by `MOVE` from a normal numeric field. Never calculate with an edited field. It is text, and the compiler refuses it as an input for arithmetic.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. EDITING.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-AMOUNT    PIC S9(5)V99 VALUE -1234.50.
       01 WS-SMALL     PIC S9(5)V99 VALUE 12.50.
       01 WS-SHOWN     PIC ZZ,ZZ9.99-.

       PROCEDURE DIVISION.
           MOVE WS-AMOUNT TO WS-SHOWN
           DISPLAY "[" WS-SHOWN "]"
           MOVE WS-SMALL TO WS-SHOWN
           DISPLAY "[" WS-SHOWN "]"
           STOP RUN.
```

Output:
```text
[ 1,234.50-]
[    12.50 ]
```

The comma turns into a space when there is no digit before it. The width is always 10, so the columns of a report line up. In many countries the comma and the point change places. The line `DECIMAL-POINT IS COMMA` in the ENVIRONMENT division does that for the whole program.

### Joining with STRING

`STRING` puts pieces one after the other into a field:

```cobol
           MOVE SPACES TO WS-LINE
           STRING FUNCTION TRIM(WS-LAST) DELIMITED BY SIZE
                  ", "                   DELIMITED BY SIZE
                  WS-FIRST               DELIMITED BY SPACE
               INTO WS-LINE
               ON OVERFLOW DISPLAY "LINE TOO SHORT"
           END-STRING
```

`DELIMITED BY SIZE` takes the whole field, and `DELIMITED BY SPACE` stops at the first space, which cuts a double name such as `ANNA MARIA`. `STRING` does not clear the rest of the target. If you forget `MOVE SPACES` first, characters of the previous line stay behind the new text. This is a very common bug.

### Splitting with UNSTRING

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. SPLITTING.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-INPUT     PIC X(30) VALUE "A17;GREEN-TEA;250".
       01 WS-CODE      PIC X(5).
       01 WS-ITEM      PIC X(12).
       01 WS-QTY       PIC 9(5).
       01 WS-PARTS     PIC 9 VALUE 0.

       PROCEDURE DIVISION.
           UNSTRING WS-INPUT DELIMITED BY ";" OR SPACE
               INTO WS-CODE WS-ITEM WS-QTY
               TALLYING IN WS-PARTS
           END-UNSTRING
           INSPECT WS-ITEM REPLACING ALL "-" BY " "
           DISPLAY WS-PARTS " " WS-CODE WS-ITEM WS-QTY
           DISPLAY WS-ITEM(1:5) "/" WS-ITEM(7:3)
           STOP RUN.
```

Output:
```text
3 A17  GREEN TEA   00250
GREEN/TEA
```

`TALLYING IN` counts the fields that were filled, so you can check that the line had all its parts. `INSPECT` looks at each character of a field. It can replace, as here, or count: `INSPECT WS-LINE TALLYING WS-N FOR ALL ","`. Set the counter to zero first, because `INSPECT` adds to it.

`WS-ITEM(1:5)` is **reference modification**: start at character 1 and take 5. The first character has number 1. A length that goes past the end of the field reads the bytes behind it, unless the program was compiled with a check for that.

### Useful functions

- `FUNCTION TRIM(X)` removes spaces at both ends. It is newer, so an old compiler may not have it.
- `FUNCTION UPPER-CASE(X)` and `LOWER-CASE(X)`.
- `FUNCTION NUMVAL("  -12.50")` turns readable text into a number. A plain `MOVE` of text with a point or a minus sign into a numeric field gives a wrong value.
- `FUNCTION CURRENT-DATE` gives a text of 21 characters: date, time and time zone.
- `FUNCTION MOD(A B)` gives the rest of a division.

### Checking input

Text from outside must be checked before it becomes a number:

```cobol
           IF WS-QTY-TEXT IS NUMERIC
               MOVE WS-QTY-TEXT TO WS-QTY
           ELSE
               ADD 1 TO WS-REJECTED
           END-IF
```

For a text field, `IS NUMERIC` is true only when every character is a digit. `"25 "` with a space fails.

### Exercise

A field `WS-DATE PIC X(8)` holds `20310409`. Show it as `09.04.2031` with `STRING` and reference modification.

### Solution

```cobol
           STRING WS-DATE(7:2) "." WS-DATE(5:2) "." WS-DATE(1:4)
               DELIMITED BY SIZE INTO WS-SHOWN
           END-STRING
```

`WS-SHOWN` is `PIC X(10)`, so the text fills it completely, and nothing old can remain. One `DELIMITED BY SIZE` at the end counts for all pieces before it.

### Key points

- Edited pictures are for output only. Move into them, and never calculate with them.
- Clear the target with `MOVE SPACES` before `STRING`.
- `UNSTRING` splits, `INSPECT` counts or replaces, and `X(start:length)` takes a part.
- Check with `IS NUMERIC` before you move outside text to a number.

### Questions

Question: What is an edited field, and why can you not add to it?
Answer: Its picture holds display characters such as Z, commas and a point, so its content is readable text. Arithmetic needs a numeric field. Calculate in a numeric field and move the result to the edited one for output.

Question: A report line sometimes ends with parts of the line before it. What is the cause?
Answer: STRING writes only as many characters as the pieces have and leaves the rest of the target as it was. A shorter line then shows the end of the longer one. Move spaces to the target before each STRING.

Question: Which function do you use to convert the text -12.50 into a number, and why not MOVE?
Answer: FUNCTION NUMVAL. MOVE treats the characters as digits and does not understand a point or a minus sign in the text, so the result is wrong. NUMVAL reads the text as a person would write it.

Question: What does WS-NAME(3:4) mean?
Answer: Four characters of WS-NAME, starting with the third. Counting starts at 1. If the range goes past the end of the field, the program may read other data, so check the length or compile with range checks in tests.

## Tables with OCCURS and SEARCH
A tax program needs 40 rates, and a report needs 12 monthly totals. COBOL calls an array a **table** and declares it with `OCCURS`.

### Declaring and using a table

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. MONTHS.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-TOTALS.
          05 WS-MONTH-TOTAL  PIC 9(5) OCCURS 12 TIMES VALUE 0.
       01 WS-M               PIC 99.
       01 WS-YEAR            PIC 9(6) VALUE 0.

       PROCEDURE DIVISION.
           ADD 150 TO WS-MONTH-TOTAL(1)
           ADD 200 TO WS-MONTH-TOTAL(12)
           PERFORM VARYING WS-M FROM 1 BY 1 UNTIL WS-M > 12
               ADD WS-MONTH-TOTAL(WS-M) TO WS-YEAR
           END-PERFORM
           DISPLAY "YEAR " WS-YEAR
           STOP RUN.
```

Output:
```text
YEAR 000350
```

The first item is number **1**. `OCCURS` cannot stand on level 01, so the table sits inside a group. A table of records puts `OCCURS` on a group, and each part then gets the number: `WS-PRICE(WS-I)`. Tables can be nested, and `WS-SALES(WS-REGION WS-MONTH)` uses two numbers.

> With default options, many programs do not check the number. `WS-MONTH-TOTAL(13)` then reads or changes the bytes behind the table, which belong to another field. Compile tests with range checks: the option `SSRANGE` on the mainframe, or `-debug` with GnuCOBOL.

### Constant tables

Rates and codes that never change are often written as values and looked at through `REDEFINES`:

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. RATES.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-RATE-VALUES.
          05 FILLER        PIC X(6) VALUE "DE0190".
          05 FILLER        PIC X(6) VALUE "IN0180".
          05 FILLER        PIC X(6) VALUE "JP0100".
       01 WS-RATES REDEFINES WS-RATE-VALUES.
          05 WS-RATE       OCCURS 3 TIMES
                           ASCENDING KEY IS WS-COUNTRY
                           INDEXED BY RX.
             10 WS-COUNTRY PIC XX.
             10 WS-PERCENT PIC 9(3)V9.
       01 WS-WANTED        PIC XX VALUE "JP".

       PROCEDURE DIVISION.
           SEARCH ALL WS-RATE
               AT END
                   DISPLAY "NO RATE FOR " WS-WANTED
               WHEN WS-COUNTRY(RX) = WS-WANTED
                   DISPLAY WS-COUNTRY(RX) " " WS-PERCENT(RX)
           END-SEARCH
           STOP RUN.
```

Output:
```text
JP 010.0
```

Rates that change belong in a file or a database, not in the source. Otherwise each change needs a new version of the program.

### Subscripts and indexes

A **subscript** is a normal numeric field with the position. An **index**, declared with `INDEXED BY`, belongs to one table and holds the distance in bytes from its start, so the program need not multiply each time. You cannot use `MOVE` or `ADD` with an index. You use `SET`:

```cobol
           SET RX TO 1
           SET RX UP BY 1
           SET WS-POSITION TO RX
```

### Two ways to search

| Point | `SEARCH` | `SEARCH ALL` |
|---|---|---|
| Method | one after the other | binary search |
| Order of the table | any | must be sorted by the key |
| Start | at the current index, so `SET` it first | sets the index itself |
| Conditions | any | only equality on the key |
| 1,000 items | up to 1,000 steps | about 10 steps |

Two bugs are typical. With `SEARCH`, the index is not set to 1, so the search begins somewhere in the middle and misses items. With `SEARCH ALL`, the table is not really in order. The compiler believes your `ASCENDING KEY` and checks nothing, so some values are found and others are not.

### Tables with a changing length

A table loaded from a file rarely fills all its places. `OCCURS 1 TO 500 TIMES DEPENDING ON WS-RATE-COUNT` tells the program how many are in use. `SEARCH ALL` then looks only at these. When you load the table, check that the file does not hold more than 500 lines, and stop with a clear message if it does.

Unused places at the end are another trap for `SEARCH ALL`. If you do not use `DEPENDING ON`, fill the unused keys with `HIGH-VALUES`, so that they stay in order.

### Exercise

`WS-GRADE-TABLE` holds up to 50 names with points, in no order. Write the statements that find the first person with 100 points, or display `NONE`.

### Solution

```cobol
           SET GX TO 1
           SEARCH WS-GRADE
               AT END DISPLAY "NONE"
               WHEN WS-POINTS(GX) = 100
                   DISPLAY WS-NAME(GX)
           END-SEARCH
```

The table is not sorted by points, so `SEARCH ALL` is not possible. `SET GX TO 1` must come before each new search.

### Key points

- Tables start at 1, and a wrong number may silently touch other fields.
- `SEARCH` goes through the table from the current index, so set it first.
- `SEARCH ALL` is a binary search and needs a table that is really sorted.
- `DEPENDING ON` limits a table to the places in use.

### Questions

Question: What is the difference between a subscript and an index?
Answer: A subscript is an ordinary number field with the position of an item. An index belongs to a table, holds an offset in bytes, and is changed with SET. The index saves a calculation at each access, and SEARCH needs it.

Question: When does SEARCH ALL give wrong results?
Answer: When the table is not in the order that ASCENDING or DESCENDING KEY promises, for example because someone added a line at the end, or because unused places hold spaces or zeros. It is a binary search, so it skips the half where the value really is.

Question: What happens if a program writes to item 13 of a table with 12 items?
Answer: Without range checks, it overwrites the bytes after the table, which are part of another field. The error shows up later at a different place. Compile with range checks in tests, and check numbers from input before you use them.

Question: Where should tax rates be stored that change every year?
Answer: In a file or a database table that the program loads at the start. Then a new rate needs no change of the program, and the date from which it is valid can be stored with it.

## Sequential files, step by step
The heart of batch work is simple: read a record, do something, write a record, until the file ends. A **sequential file** is read from the first record to the last. Millions of records pass through such programs each night.

### Connecting a file

Three places belong together. `SELECT` in the ENVIRONMENT division gives the file a name in the program and connects it to the outside. `FD` in the DATA division describes the record. The PROCEDURE division opens, reads and closes it.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. ORDERSUM.

       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT ORDER-FILE ASSIGN TO "orders.txt"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-ORDER-STATUS.

       DATA DIVISION.
       FILE SECTION.
       FD ORDER-FILE.
       01 ORDER-RECORD.
          05 ORDER-ID        PIC 9(4).
          05 ORDER-AMOUNT    PIC 9(5)V99.

       WORKING-STORAGE SECTION.
       01 WS-ORDER-STATUS    PIC XX.
          88 ORDER-OK        VALUE "00".
          88 ORDER-END       VALUE "10".
       01 WS-COUNT           PIC 9(5)     VALUE 0.
       01 WS-TOTAL           PIC 9(7)V99  VALUE 0.
```

`LINE SEQUENTIAL` means a text file with one record in each line, as on Linux or Windows. On a mainframe, records have a fixed length without line ends. There you write `ORGANIZATION IS SEQUENTIAL` and `ASSIGN TO ORDERIN`, and the job decides which real file stands behind that name.

### Reading to the end

```cobol
       PROCEDURE DIVISION.
       MAIN-PARA.
           OPEN INPUT ORDER-FILE
           PERFORM CHECK-STATUS
           PERFORM READ-ORDER
           PERFORM UNTIL ORDER-END
               ADD 1 TO WS-COUNT
               ADD ORDER-AMOUNT TO WS-TOTAL
               PERFORM READ-ORDER
           END-PERFORM
           CLOSE ORDER-FILE
           DISPLAY "ORDERS " WS-COUNT " TOTAL " WS-TOTAL
           GOBACK.

       READ-ORDER.
           READ ORDER-FILE
           IF NOT ORDER-END
               PERFORM CHECK-STATUS
           END-IF.

       CHECK-STATUS.
           IF NOT ORDER-OK
               DISPLAY "ORDER-FILE STATUS " WS-ORDER-STATUS
               MOVE 12 TO RETURN-CODE
               STOP RUN
           END-IF.
```

With this file:

```text
10010001250
10020020000
10030000099
```

the program shows `ORDERS 00003 TOTAL 0000213.49`. The first record is order 1001 with 12.50.

The order of the reads matters. One read before the loop, the **priming read**, and one at the end of each round. So the condition is tested directly after each read. An empty file skips the loop. If you read at the start of the round, the end of the file is noticed too late, and the last record is counted twice.

### File status

After each operation, the system puts two characters into the status field. Declare one for each file and check it after every `OPEN`, `READ`, `WRITE` and `CLOSE`.

| Status | Meaning |
|---|---|
| `00` | success |
| `04` | the record length does not match the description |
| `10` | end of the file |
| `22` | a record with this key exists already |
| `23` | no record with this key |
| `35` | the file does not exist |
| `39` | the file has other attributes than the program describes |
| `41`, `42` | already open, or not open |
| `46` | read after the end |

If there is no status field and no `AT END`, an error usually ends the program. With a status field that nobody checks, the program goes on with old data, which is worse.

### Writing

```cobol
           OPEN OUTPUT REPORT-FILE
           MOVE SPACES TO REPORT-RECORD
           MOVE WS-TOTAL TO REPORT-TOTAL
           WRITE REPORT-RECORD
           CLOSE REPORT-FILE
```

You **read a file** and **write a record**. `OPEN OUTPUT` starts an empty file and deletes the old content. `OPEN EXTEND` adds at the end. `OPEN I-O` allows you to read a record and replace it with `REWRITE`.

The record area under `FD` is a window to the current record. After the next `READ`, the old content is gone, and after a `WRITE`, you must not count on it either. If you need a value later, move it to WORKING-STORAGE.

### Control totals

A batch program should prove that it lost nothing. Count the records that were read, written and rejected, add up the amounts, and display the numbers at the end. Read must equal written plus rejected. Operators and later programs compare these numbers.

### Exercise

Change the logic so that orders over 1,000.00 are written to a second file `BIG-FILE`, and the program shows how many were read and written. Give only the loop and the end.

### Solution

```cobol
           PERFORM UNTIL ORDER-END
               ADD 1 TO WS-COUNT
               IF ORDER-AMOUNT > 1000
                   MOVE ORDER-RECORD TO BIG-RECORD
                   WRITE BIG-RECORD
                   PERFORM CHECK-BIG-STATUS
                   ADD 1 TO WS-BIG-COUNT
               END-IF
               PERFORM READ-ORDER
           END-PERFORM
           CLOSE ORDER-FILE BIG-FILE
           DISPLAY "READ " WS-COUNT " WRITTEN " WS-BIG-COUNT
```

The next record is read outside the `IF`. If it stood inside, the first small order would be processed forever.

### Key points

- `SELECT` connects the file, `FD` describes the record, and the status field reports each operation.
- Read once before the loop and again at the end of each round.
- Status 10 is the end of the file, 35 a missing file and 23 a missing key.
- Count records in and out, and compare the numbers.

### Questions

Question: Why does a COBOL program read one record before the loop?
Answer: The loop condition is tested before each round. With a read before the loop and one at the end of each round, the end of the file is always noticed before the next record is processed. An empty file needs no special case, and the last record is not handled twice.

Question: What is FILE STATUS, and what do 00, 10, 23 and 35 mean?
Answer: It is a two-character field that the system fills after each file operation. 00 is success, 10 the end of the file, 23 a key that was not found, and 35 a file that does not exist when it is opened.

Question: You read the last record twice in a report. What is wrong?
Answer: The program reads at the start of the loop and does not test for the end before it processes the record area. After the failed read, the area may still hold the last record. Move the read to the end of the loop, with a first read before it.

Question: What does OPEN OUTPUT do with an existing file, and which modes keep the content?
Answer: It starts with an empty file, so the old content is lost. EXTEND adds records at the end, and I-O opens for reading and rewriting. INPUT only reads.

## Indexed files and sorting
A clerk types a customer number and wants the record now. Reading a million records from the start is not an answer. An **indexed file** finds a record by its key. On a mainframe these are **VSAM** files of the type KSDS. Other compilers have their own form.

### Declaring an indexed file

```cobol
           SELECT CUSTOMER-FILE ASSIGN TO CUSTMAST
               ORGANIZATION IS INDEXED
               ACCESS MODE IS DYNAMIC
               RECORD KEY IS CUST-ID
               ALTERNATE RECORD KEY IS CUST-CITY WITH DUPLICATES
               FILE STATUS IS WS-CUST-STATUS.
```

The key is a field inside the record. The main key is unique. An alternate key may allow duplicates, and each one costs time when records are written.

| Access mode | Allows |
|---|---|
| `SEQUENTIAL` | reading in the order of the key |
| `RANDOM` | reading single records by key |
| `DYNAMIC` | both in one program |

### Reading, changing, adding, deleting

```cobol
           MOVE 4711 TO CUST-ID
           READ CUSTOMER-FILE
               INVALID KEY
                   DISPLAY "NO CUSTOMER " CUST-ID
               NOT INVALID KEY
                   ADD WS-PAYMENT TO CUST-BALANCE
                   REWRITE CUSTOMER-RECORD
           END-READ
```

You put the key into the record and read. `REWRITE` replaces the record, `WRITE` adds a new one, and `DELETE CUSTOMER-FILE RECORD` removes one. `INVALID KEY` runs when the key is missing (23) or exists already (22). To change records, open the file with `OPEN I-O`.

### Reading a range

`START` moves to a position, and `READ ... NEXT` goes on from there:

```cobol
           MOVE 5000 TO CUST-ID
           START CUSTOMER-FILE KEY IS >= CUST-ID
               INVALID KEY SET NO-MORE-CUSTOMERS TO TRUE
           END-START
           PERFORM UNTIL NO-MORE-CUSTOMERS OR CUST-ID > 5999
               READ CUSTOMER-FILE NEXT RECORD
                   AT END SET NO-MORE-CUSTOMERS TO TRUE
                   NOT AT END PERFORM SHOW-CUSTOMER
               END-READ
           END-PERFORM
```

`START` reads nothing. It only sets the position. This example has a flaw that a reviewer should find: the record with number 6000 is read and shown before the condition is tested. Check the limit inside `NOT AT END`.

When most records of a file change, reading it in order is faster than thousands of random reads. A random read is for a few records.

### Sorting

COBOL can sort a file with one statement. The sort uses a work file, described with `SD`:

```cobol
       FILE SECTION.
       SD SORT-WORK.
       01 SORT-RECORD.
          05 SORT-CITY     PIC X(20).
          05 SORT-AMOUNT   PIC 9(7)V99.

      * in the PROCEDURE DIVISION
           SORT SORT-WORK
               ON ASCENDING KEY SORT-CITY
               ON DESCENDING KEY SORT-AMOUNT
               USING INPUT-FILE
               GIVING SORTED-FILE
```

`USING` and `GIVING` open, read, write and close the files themselves, so they must be closed before. When you want to filter records first, use an `INPUT PROCEDURE`, a paragraph that hands over records with `RELEASE SORT-RECORD`. An `OUTPUT PROCEDURE` takes the sorted records with `RETURN SORT-WORK AT END ...`. `MERGE` joins files that are sorted already.

On a mainframe, a separate sort step in the job is often used, because the sort utility is very fast and can also filter and add up.

### Order depends on the character set

Mainframes use the character code **EBCDIC**, and other machines use ASCII. The order of characters differs:

| Code | From low to high |
|---|---|
| EBCDIC | space, small letters, capital letters, digits |
| ASCII | space, digits, capital letters, small letters |

So `A1` and `1A` change places when a program moves to another platform. A matching program that expects sorted files then fails, although nobody changed the code.

### Exercise

A program must update 900,000 of 1,000,000 customers from a file of daily interest, sorted by customer number. A colleague reads each customer with a random `READ`. What do you suggest?

### Solution

Nearly all records are touched, so read both files in the order of the customer number and match them, as in the project of this course. Each block of the master file is then read once. With random reads, the program goes through the index for every record, and the job takes many times longer. If only 500 customers changed, random reads would be right.

### Key points

- An indexed file finds a record by a key that is part of the record.
- `START` sets a position and `READ NEXT` reads on from it.
- `REWRITE` changes, `WRITE` adds, `DELETE` removes, and each needs a status check.
- Sort orders differ between EBCDIC and ASCII.

### Questions

Question: What is the difference between ACCESS MODE RANDOM and DYNAMIC?
Answer: Random allows reads and writes by key only. Dynamic allows these and also reading in the order of the key with START and READ NEXT in the same program. Sequential allows only the order of the key.

Question: What is the difference between REWRITE and WRITE on an indexed file?
Answer: WRITE adds a new record and fails with status 22 when the key exists. REWRITE replaces an existing record and fails with 23 when the key is not there. Both need the file to be opened for the right mode, I-O for changes.

Question: When is reading an indexed file from start to end better than random reads?
Answer: When a large part of the records is needed. In order, each block is read once, and the system can read ahead. Random access goes through the index for each record, which is good for a few records and slow for most of them.

Question: A program that matches two sorted files works on the mainframe and fails after a move to Linux. What do you suspect?
Answer: The sort order. In EBCDIC, letters come before digits, and in ASCII, digits come before letters. If one file was sorted under the old code, or a key mixes letters and digits, the comparison in the program no longer fits. Sort both files on the new platform.

## Subprograms, LINKAGE and copybooks
A tax calculation is needed in 30 programs. Copying the code 30 times means changing it 30 times. COBOL offers two tools: **subprograms** share logic, and **copybooks** share declarations.

### Calling a subprogram

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. INVOICE.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-NET       PIC 9(5)V99 VALUE 200.
       01 WS-GROSS     PIC 9(5)V99.

       PROCEDURE DIVISION.
           CALL "ADDTAX" USING WS-NET WS-GROSS
           DISPLAY "GROSS " WS-GROSS
           MOVE 50 TO WS-NET
           CALL "ADDTAX" USING WS-NET WS-GROSS
           DISPLAY "GROSS " WS-GROSS
           STOP RUN.
       END PROGRAM INVOICE.

       IDENTIFICATION DIVISION.
       PROGRAM-ID. ADDTAX.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-CALLS     PIC 9 VALUE 0.
       LINKAGE SECTION.
       01 LK-NET       PIC 9(5)V99.
       01 LK-GROSS     PIC 9(5)V99.

       PROCEDURE DIVISION USING LK-NET LK-GROSS.
           ADD 1 TO WS-CALLS
           COMPUTE LK-GROSS ROUNDED = LK-NET * 1.18
           DISPLAY "CALL " WS-CALLS
           GOBACK.
       END PROGRAM ADDTAX.
```

Output:
```text
CALL 1
GROSS 00236.00
CALL 2
GROSS 00059.00
```

The `LINKAGE SECTION` describes data that belongs to the caller. It reserves no storage. The items are matched by **position**, not by name. The compiler does not compare the two sides, because the programs are usually compiled apart. If the caller sends a field of 5 bytes and the subprogram describes 7, it reads and changes two bytes that belong to something else.

Notice the counter: it reached 2. WORKING-STORAGE of a subprogram **keeps its values between calls** in one run. Set your fields at the start if you need fresh ones, or declare them in `LOCAL-STORAGE`, which is new for each call. `CANCEL "ADDTAX"` or `PROGRAM-ID. ADDTAX IS INITIAL` also resets it.

Use `GOBACK` in a subprogram. `STOP RUN` would end the whole run, including the caller.

### How arguments are passed

| Form | The subprogram gets | Changes reach the caller |
|---|---|---|
| `BY REFERENCE` (default) | the address of the field | yes |
| `BY CONTENT` | the address of a copy | no |
| `BY VALUE` | the value itself, mostly for C routines | no |

```cobol
           CALL "ADDTAX" USING BY CONTENT WS-NET
                               BY REFERENCE WS-GROSS
```

`BY CONTENT` protects an input. For many arguments, pass one record that is described in a copybook. New fields can then be added at the end, and there is no order to mix up. Add a return code field to it, so that the caller can react to errors.

### Static and dynamic calls

With a **static** call, the subprogram is linked into the main program. It is fast, but after a change of the subprogram, every main program must be linked again. With a **dynamic** call, the subprogram is loaded when it is first called. A new version works for all programs at once. The compiler options decide what `CALL "NAME"` means. `CALL WS-PROGRAM-NAME` with a variable is always dynamic.

When a dynamic program is not found, `ON EXCEPTION` lets you handle it. Without it, the run ends.

### Copybooks

A **copybook** is a piece of source in its own file. `COPY` inserts it when the program is compiled:

```cobol
       FD CUSTOMER-FILE.
           COPY CUSTREC.

       01 WS-OLD-CUSTOMER.
           COPY CUSTREC REPLACING ==CUST-== BY ==OLD-==.
```

All programs that use a file share one description of its record. `REPLACING` changes names while copying, so the same layout can be used twice. How well it replaces parts of names depends on the compiler, so many shops put a mark such as `:PRE:` in the copybook and replace that.

Changing a copybook changes nothing in programs that are already compiled. If a record gets longer, you must compile **all** programs that use it and convert the file, at the same time. One forgotten program reads shifted data. So search for every use first, and use reserved `FILLER` bytes at the end of the record for new fields when you can. Then the length stays the same.

### Exercise

A main program calls `CHECKDATE` in a loop with a date and a result field `LK-VALID`. The first bad date gives `N`, and after it every date gives `N`. `CHECKDATE` contains `01 WS-ERROR PIC X VALUE "N".` and sets it to `Y` when it finds a problem. What is wrong?

### Solution

`VALUE` works only when the subprogram is loaded. After the first bad date, `WS-ERROR` stays `Y` for all later calls. Put `MOVE "N" TO WS-ERROR` at the start of the PROCEDURE division, or move the field to LOCAL-STORAGE.

### Key points

- Arguments are matched by position and passed by reference unless you say otherwise.
- WORKING-STORAGE of a subprogram keeps its values between calls, and LOCAL-STORAGE does not.
- Use `GOBACK`, because `STOP RUN` ends the caller too.
- After a change to a copybook, compile every program that uses it.

### Questions

Question: What is the LINKAGE SECTION?
Answer: It describes data that is passed from the caller and lives in the caller's storage. It reserves no memory of its own. The descriptions must match the caller's fields in order, size and type, because nobody checks this at run time.

Question: What is the difference between a static and a dynamic call?
Answer: A static call links the subprogram into the load module, so it starts fast, but every caller must be linked again after a change. A dynamic call loads the subprogram at run time, so a new version is used by all callers at once, at the cost of a small delay for the first call.

Question: A subprogram gives a right result the first time and wrong ones later in the same run. Why?
Answer: Its WORKING-STORAGE keeps values from the call before. Counters, flags and totals are not reset by VALUE. Initialize them at the start, or use LOCAL-STORAGE.

Question: You must add a field to a copybook that 60 programs use. How do you proceed?
Answer: I find all programs and files that use it. If the record has reserved FILLER at the end, I take the new field from there, so the length stays the same, and programs that do not need the field keep working. Otherwise all 60 are compiled and released together with a converted file. In both cases, I test with old and new records.

Question: What is the difference between STOP RUN and GOBACK in a subprogram?
Answer: STOP RUN ends the whole run, so the caller never continues. GOBACK returns to the caller. In a main program, GOBACK ends the run, so it is right in both places.
