---
title: COBOL
group: languages
summary: Read, maintain and safely change business programs on mainframes and servers.
aliases: Enterprise COBOL, GnuCOBOL, mainframe COBOL
---

# Basic

## The four divisions of a program
A COBOL program has up to four divisions, always in the same order. IDENTIFICATION gives the program its name. ENVIRONMENT connects it to files and the machine. DATA describes every variable and record. PROCEDURE holds the statements that run. This order means you can learn what data a program uses before you read any logic. Statements are written in words, such as `MOVE`, `ADD` and `DISPLAY`. Older source uses fixed columns: the first six are for line numbers, column 7 marks a comment, and code starts in column 8. Put a period only at the end of a paragraph's code. A stray period inside an `IF` ends the `IF` early and changes the logic.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. GREETING.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-NAME  PIC X(10) VALUE "ASHA".
       01 WS-COUNT PIC 9(3)  VALUE 7.

       PROCEDURE DIVISION.
           ADD 5 TO WS-COUNT
           DISPLAY "HELLO " FUNCTION TRIM(WS-NAME)
           DISPLAY "COUNT " WS-COUNT
           STOP RUN.
```

Output:
```text
HELLO ASHA
COUNT 012
```

Question: Which division would you read first to learn what data an unknown COBOL program works with, and why?
Answer: The DATA division, because every record and variable is declared there with its size and type. The PROCEDURE division holds only the logic that uses them.

## Pictures describe each field
A `PIC` clause gives the exact shape of a field. `9` is a digit, `X` is any character, `S` is a sign, and `V` marks where the decimal point belongs without storing it. `PIC 9(3)V99` holds five digits, such as 012.50. The size is fixed. If you move a longer number into a shorter field, the leading digits are cut and no error is raised. Long text is cut on the right. For printing, use an edited picture: `Z` hides leading zeros, and a real point shows the decimals. Do not calculate with an edited field, because it is meant for display.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. PICTURES.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-PRICE PIC 9(3)V99 VALUE 12.50.
       01 WS-SHOWN PIC ZZ9.99.
       01 WS-BIG   PIC 9(3) VALUE 123.
       01 WS-SMALL PIC 9(2).

       PROCEDURE DIVISION.
           MOVE WS-PRICE TO WS-SHOWN
           DISPLAY "PRICE" WS-SHOWN
           MOVE WS-BIG TO WS-SMALL
           DISPLAY "SMALL " WS-SMALL
           STOP RUN.
```

Output:
```text
PRICE 12.50
SMALL 23
```

Question: You move the number 123 into a field declared PIC 9(2). What is stored, and why is that dangerous?
Answer: The field keeps 23, because it holds two digits and the leading one is cut. No error is raised, so a wrong amount can travel through the whole system.

# Intermediate

## Paragraphs, PERFORM and EVALUATE
The PROCEDURE division is split into named paragraphs. `PERFORM name` runs a paragraph and comes back, like a call without arguments. All paragraphs share the same data, so any of them can change any field. `PERFORM ... UNTIL` repeats, and it checks the condition before each round, so the body may not run at all. `EVALUATE` picks one case from several and is clearer than nested `IF` statements. Without a `STOP RUN` or `GOBACK`, control falls through into the next paragraph and runs it again. End blocks with `END-IF`, `END-EVALUATE` and `END-PERFORM`, not with periods.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. LEVELS.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-LEVEL PIC 9.

       PROCEDURE DIVISION.
       MAIN-PARA.
           PERFORM SHOW-LEVEL
               VARYING WS-LEVEL FROM 1 BY 1 UNTIL WS-LEVEL > 4
           STOP RUN.

       SHOW-LEVEL.
           EVALUATE WS-LEVEL
               WHEN 1        DISPLAY "LOW"
               WHEN 2 THRU 3 DISPLAY "MEDIUM"
               WHEN OTHER    DISPLAY "HIGH"
           END-EVALUATE.
```

Output:
```text
LOW
MEDIUM
MEDIUM
HIGH
```

Question: What happens if you remove STOP RUN from the end of the main paragraph?
Answer: Control falls through into the next paragraph, so its code runs one more time after the loop. Paragraphs do not end the program by themselves.

## Reading files record by record
Much COBOL work reads a file, changes each record and writes another file. `SELECT` in the ENVIRONMENT division connects a name in the program to a real file, and `FD` describes the record. The usual pattern reads the first record before the loop, and reads the next one at the end of each round. This way an empty file needs no special case. Give each file a `FILE STATUS` field and check it after every open, read and write. `00` means success, `10` means end of file and `35` means the file was not found. Sequential files are read from start to end. Indexed files, such as VSAM on a mainframe, can also be read by key.

```cobol
       PROCEDURE DIVISION.
       MAIN-PARA.
           OPEN INPUT ORDER-FILE
           IF WS-STATUS NOT = "00"
               DISPLAY "OPEN FAILED " WS-STATUS
               MOVE 8 TO RETURN-CODE
               STOP RUN
           END-IF
           PERFORM READ-ORDER
           PERFORM UNTIL WS-END-OF-FILE = "Y"
               ADD ORDER-AMOUNT TO WS-TOTAL
               PERFORM READ-ORDER
           END-PERFORM
           CLOSE ORDER-FILE
           DISPLAY "TOTAL " WS-TOTAL
           STOP RUN.

       READ-ORDER.
           READ ORDER-FILE
               AT END MOVE "Y" TO WS-END-OF-FILE
           END-READ.
```

Question: Why does the program read one record before the loop and the next one at the end of each round?
Answer: The loop condition is checked before each round, so the end of the file is noticed before a missing record is processed. An empty file then skips the loop with no extra code.

# Advanced

## Packed decimal, rounding and overflow
Money in COBOL is stored as decimal digits, so 0.10 is exact, unlike in binary floating point. `COMP-3`, packed decimal, puts two digits in a byte and the sign in the last half byte, so `PIC S9(5)V99` takes 4 bytes. The default in arithmetic is to cut extra decimals, not to round, so write `ROUNDED` when the business rule says so. If a result is too big for its field, digits are lost unless you add `ON SIZE ERROR`. A field that holds bytes that are not valid digits, such as spaces from a bad file, can stop a mainframe program with a data exception, known as S0C7. Check input with `IS NUMERIC` before you calculate.

```cobol
       IDENTIFICATION DIVISION.
       PROGRAM-ID. TAXES.

       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-AMOUNT PIC S9(5)V99 COMP-3 VALUE 10.50.
       01 WS-RATE   PIC SV999    COMP-3 VALUE 0.075.
       01 WS-TAX    PIC S9(5)V99 COMP-3.
       01 WS-SHOWN  PIC 9.99.

       PROCEDURE DIVISION.
           COMPUTE WS-TAX = WS-AMOUNT * WS-RATE
           MOVE WS-TAX TO WS-SHOWN
           DISPLAY "CUT     " WS-SHOWN
           COMPUTE WS-TAX ROUNDED = WS-AMOUNT * WS-RATE
               ON SIZE ERROR DISPLAY "TOO BIG"
           END-COMPUTE
           MOVE WS-TAX TO WS-SHOWN
           DISPLAY "ROUNDED " WS-SHOWN
           STOP RUN.
```

Output:
```text
CUT     0.78
ROUNDED 0.79
```

Question: Totals in a report are one cent too low compared with a hand calculation. What would you check in the COBOL code?
Answer: Look for COMPUTE or DIVIDE statements without ROUNDED, because COBOL cuts extra decimals by default. Also check the number of decimals in the fields that hold steps in between.

## Batch jobs, return codes and restart
On a mainframe, a batch job is described in JCL. It lists the steps, the program for each step and the files they use, so the same program can run on test or real data. Each program sets a return code, and later steps can be skipped when it is too high. Plan for failure in the middle of a long run. If a program updates a DB2 table for millions of records in one unit, a failure undoes everything and holds locks for a long time. So commit after a fixed number of records and save the position. On restart, continue from the saved position, and make sure that a record cannot be processed twice. Online work is different: a CICS program handles one short request at a time and should not keep locks while the user thinks.

```jcl
//NIGHTLY  JOB (ACCT),'POST PAYMENTS',CLASS=A
//POST     EXEC PGM=POSTPAY
//PAYIN    DD DSN=TEST.PAYMENTS.DAILY,DISP=SHR
//SYSOUT   DD SYSOUT=*
//* Skip the report when POST ended with a code above 4
//REPORT   EXEC PGM=PAYREPT,COND=(4,LT,POST)
//SYSOUT   DD SYSOUT=*
```

Question: A batch program fails after two of its four hours. What design lets it continue without starting again or paying twice?
Answer: Commit after every fixed number of records and save the last finished position in the same unit of work. On restart, the program reads that position and continues with the next record, so nothing is repeated.
