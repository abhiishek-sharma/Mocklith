---
title: In depth
level: advanced
---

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

### Key points

- Look for COMPUTE or DIVIDE statements without ROUNDED, because COBOL cuts extra decimals by default.

### Questions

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

### Key points

- Commit after every fixed number of records and save the last finished position in the same unit of work.

### Questions

Question: A batch program fails after two of its four hours. What design lets it continue without starting again or paying twice?
Answer: Commit after every fixed number of records and save the last finished position in the same unit of work. On restart, the program reads that position and continues with the next record, so nothing is repeated.
