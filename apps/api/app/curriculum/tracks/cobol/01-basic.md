---
title: The basics
level: basic
---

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

### Key points

- The DATA division, because every record and variable is declared there with its size and type.

### Questions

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

### Key points

- The field keeps 23, because it holds two digits and the leading one is cut.

### Questions

Question: You move the number 123 into a field declared PIC 9(2). What is stored, and why is that dangerous?
Answer: The field keeps 23, because it holds two digits and the leading one is cut. No error is raised, so a wrong amount can travel through the whole system.
