---
title: Going further
level: intermediate
---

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

### Key points

- Control falls through into the next paragraph, so its code runs one more time after the loop.

### Questions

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

### Key points

- The loop condition is checked before each round, so the end of the file is noticed before a missing record is processed.

### Questions

Question: Why does the program read one record before the loop and the next one at the end of each round?
Answer: The loop condition is checked before each round, so the end of the file is noticed before a missing record is processed. An empty file then skips the loop with no extra code.
