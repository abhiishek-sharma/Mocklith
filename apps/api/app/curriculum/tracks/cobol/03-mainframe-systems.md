---
title: Storage formats, jobs, databases and old systems
level: advanced
---

## Zoned, packed and binary numbers
Two programs describe the same amount. One reads 1234.50, the other stops with an error or shows nonsense. Often both pictures are right, and only the **USAGE**, the form of the bytes, differs. You must be able to read bytes to solve such cases.

### The formats

| USAGE | How it stores | `S9(5)V99` takes |
|---|---|---|
| `DISPLAY` (default) | one character for each digit, called **zoned decimal** | 7 bytes |
| `COMP-3`, `PACKED-DECIMAL` | two digits in a byte, sign in the last half byte | 4 bytes |
| `COMP`, `BINARY` | a binary number | 4 bytes |
| `COMP-5` | binary with the full range of its bytes | 4 bytes |
| `COMP-1`, `COMP-2` | floating point | 4 or 8 bytes, without a picture |

The value -1234.50 has the digits 0123450. In hexadecimal, the bytes on a mainframe are:

```text
DISPLAY   F0 F1 F2 F3 F4 F5 D0
COMP-3    01 23 45 0D
```

In EBCDIC, the digits 0 to 9 are the bytes `F0` to `F9`. In a signed zoned field, the sign is in the first half of the last byte: `C` for plus and `D` for minus. So the last byte `D0` is not a digit when you look at it as text. It shows as `}`, and -123 looks like `12L`. When a signed field is printed as text and shows such a letter at its end, nothing is broken. You see the sign.

In packed decimal, the last half byte is the sign: `C` plus, `D` minus, `F` without sign. The size is the number of digits plus one, divided by two and rounded up. An odd number of digits uses the space best, so `S9(7)` and `S9(6)` both take 4 bytes.

Binary fields take 2 bytes for 1 to 4 digits, 4 bytes for 5 to 9, and 8 bytes for 10 to 18.

### Which one to use

- **Packed** for amounts in files, databases and calculations on a mainframe. It is compact and exact, and the machine has instructions for it.
- **Binary** for counters, table numbers and lengths.
- **DISPLAY** for data that people or other systems read.
- **Floating point** never for money. It cannot hold 0.10 exactly.

With `COMP`, the picture still limits the value on many compilers: `PIC 9(4) COMP` keeps 0 to 9999, although two bytes could hold more. An option (`TRUNC` on the mainframe) changes this. `COMP-5` always uses the full range.

### The data exception

If a numeric field holds bytes that are no valid digits, a calculation with it can stop the program. On a mainframe this is the famous abend **S0C7**, a data exception. An **abend** is an abnormal end. Typical causes:

- The field was never given a value and holds spaces or `LOW-VALUES`.
- The file has another layout than the copybook, so all fields are shifted.
- A header or trailer record was processed as a data record.
- A group `MOVE` or a table access outside its range has overwritten the field.

To find it, take the offset from the dump or the message, look it up in the compiler listing to get the statement, and look at the content of the fields in hexadecimal. `40 40 40` is EBCDIC for spaces and says "never filled" or "shifted".

```cobol
           IF PAY-AMOUNT IS NUMERIC
               ADD PAY-AMOUNT TO WS-TOTAL
           ELSE
               ADD 1 TO WS-BAD-RECORDS
               DISPLAY "BAD AMOUNT IN RECORD " WS-COUNT
           END-IF
```

`IS NUMERIC` works for packed fields too, and checks the digits and the sign. It must be used on the numeric field **before** any calculation.

### Moving files to other systems

A normal text transfer from a mainframe translates each byte from EBCDIC to ASCII. That is right for characters and destroys packed and binary fields, because their bytes are not characters. There are two safe ways: first convert the record to all `DISPLAY` with an explicit sign, as in `PIC S9(5)V99 SIGN IS LEADING SEPARATE`, or transfer in binary and let the receiver decode the packed bytes.

### Exercise

How many bytes does this record take? `05 A PIC 9(8) COMP. 05 B PIC S9(9)V99 COMP-3. 05 C PIC X(3). 05 D PIC S9(4).` And which value does the packed field `00 12 3C` with `PIC S9(3)V99 COMP-3` hold?

### Solution

A has 8 digits in binary, so 4 bytes. B has 11 digits plus the sign, 12 half bytes, so 6 bytes. C takes 3, and D takes 4, since the sign shares the last byte. The sum is 17 bytes. The packed digits are 00123, the sign is plus, and two digits are decimals, so the value is +1.23.

### Key points

- USAGE decides about the bytes, and both sides of an interface must agree on it.
- Packed decimal takes (digits + 1) / 2 bytes, rounded up, with the sign at the end.
- S0C7 means that a numeric field holds bytes that are not digits.
- A text transfer destroys packed and binary fields.

### Questions

Question: How many bytes does PIC S9(7)V99 COMP-3 need, and why?
Answer: Five. There are nine digits and one sign, which makes ten half bytes. Two half bytes fit into one byte.

Question: A job ends with S0C7. How do you find the cause?
Answer: I take the failing offset and find the statement in the compiler listing. Then I look at the numeric fields of that statement in hexadecimal, and at the current record. Spaces or shifted data point to a missing initialization, a wrong copybook or a wrong record type. Then I look for where the bad data came from, not only at the place where it was used.

Question: A field prints as 12L where you expect a negative number. What do you see?
Answer: A signed zoned decimal field shown as text. The last byte holds both the digit 3 and the minus sign, and this byte is the letter L in EBCDIC. The value is -123. Move the field to an edited picture with a sign before printing.

Question: Why is money kept in packed decimal and not in floating point?
Answer: Packed decimal stores each decimal digit, so amounts such as 0.10 are exact. Floating point stores binary fractions, and 0.10 is only close, so sums drift by cents and totals do not match.

## Batch jobs and JCL in short
A COBOL program on a mainframe does not start by a click. A **job** starts it. The job says which programs run in which order and which files they get. It is written in **JCL**, Job Control Language. You need not write big jobs from memory, but you must read them, because half of all "program errors" are errors of the job.

### Three statements

```jcl
//NIGHTLY  JOB (ACCT),'POST PAYMENTS',CLASS=A,MSGCLASS=X
//*
//SORTPAY  EXEC PGM=SORT
//SORTIN   DD DSN=TEST.PAY.DAILY,DISP=SHR
//SORTOUT  DD DSN=&&SORTED,DISP=(NEW,PASS,DELETE),
//            SPACE=(CYL,(5,5),RLSE)
//SYSOUT   DD SYSOUT=*
//SYSIN    DD *
  SORT FIELDS=(1,8,CH,A)
/*
//POST     EXEC PGM=POSTPAY,PARM='FULL'
//PAYIN    DD DSN=&&SORTED,DISP=(OLD,DELETE)
//MASTIN   DD DSN=TEST.MASTER(0),DISP=SHR
//MASTOUT  DD DSN=TEST.MASTER(+1),DISP=(NEW,CATLG,DELETE),
//            SPACE=(CYL,(50,10),RLSE)
//SYSOUT   DD SYSOUT=*
```

- `JOB` names the job and gives accounting data and the class.
- `EXEC` starts a **step** with a program or a stored procedure.
- `DD`, data definition, connects a name in the program to a real file, called a **data set**.

The program contains `SELECT PAY-FILE ASSIGN TO PAYIN`. The step has a `DD` named `PAYIN`. So the same program runs on test or production data without a change. A line that starts with `//*` is a comment. `DD *` puts the input lines directly into the job.

### DISP, the part to understand

`DISP=(status,normal end,abnormal end)` says what the state of the data set is now, and what to do with it when the step ends well or badly.

| Value | Meaning |
|---|---|
| `NEW` | will be created |
| `SHR` | exists, others may read it at the same time |
| `OLD` | exists, this job needs it alone |
| `MOD` | add at the end |
| `CATLG` | keep it and enter it in the catalog |
| `DELETE`, `PASS`, `KEEP` | remove it, hand it to a later step, keep it |

`DISP=(NEW,CATLG,DELETE)` is the usual choice for an output: keep it if the step was successful, and remove it after a failure, so that the rerun can create it again. If you write `CATLG` in both places, the rerun fails because the data set exists.

`&&SORTED` is a temporary data set that disappears with the job. `TEST.MASTER(+1)` belongs to a **generation data group**: a series of versions, where `(0)` is the current one, `(-1)` the one before, and `(+1)` a new one. A program reads the old master and writes a new one, and the old version stays for a rerun.

### Return codes

Each step ends with a number. By habit, 0 is success, 4 a warning, 8 an error and 12 or 16 a serious error. A COBOL program sets it with `MOVE 8 TO RETURN-CODE`. The next step can depend on it:

```jcl
//         IF (POST.RC <= 4) THEN
//REPORT   EXEC PGM=PAYREPT
//SYSOUT   DD SYSOUT=*
//         ENDIF
```

Older jobs use `COND=(4,LT,POST)` in the `EXEC`. It is read as: **skip** this step if 4 is less than the return code of POST. The logic is turned round, because the condition says when not to run.

### Common programs and abends

`SORT` sorts, filters and adds up. `IDCAMS` creates, copies and deletes VSAM files. `IEBGENER` copies sequential files. `IEFBR14` does nothing, and its `DD` lines are used to create or delete data sets.

| Code | Usual reason |
|---|---|
| `JCL ERROR` | the job is not valid, nothing ran |
| `S806` | the program was not found |
| `S0C7` | invalid numeric data |
| `S0C4` | access to storage that is not yours |
| `S322` | the time limit was reached |
| `SB37`, `SD37`, `SE37` | no more space in an output data set |
| `S013` | the data set does not fit the program at `OPEN` |

### Failing in the middle

A step may run for hours. If it fails near the end, you do not want to start again, and you must not process payments twice. Two designs help. With **files**, the program reads an old master and writes a new one. After a failure, delete the new one and run the step again. With a **database**, the program commits after a fixed number of records and saves the key of the last one in a restart table, in the same unit of work. At a restart, it reads that key and skips what is done.

### Exercise

The step `POST` failed in the middle because its output data set was full. The operator started the job again, and this time every step ended with 0. But the new master has only half of the customers. The `DD` for `TEST.MASTER(+1)` had `DISP=(NEW,CATLG,CATLG)`. Explain.

### Solution

The third part of `DISP` applies to a failure. With `CATLG`, the half-filled version of the failed run was kept and became the current generation `(0)`. The rerun read this incomplete file as the old master and wrote it out again. To repair it, remove the bad generations and run the job again from the last good one. Then change the third part to `DELETE`, so that a failed step leaves nothing behind.

### Key points

- A `DD` name connects the `ASSIGN` name in the program to a real data set.
- `DISP` has three parts: state now, action after success, action after failure.
- `COND` says when to skip a step, not when to run it.
- Plan the restart of a long step before you write the program.

### Questions

Question: What does DISP=(NEW,CATLG,DELETE) mean?
Answer: The data set is created in this step. If the step ends normally, it is kept and entered in the catalog. If the step fails, it is deleted, so a rerun can create it again.

Question: How is a file in a COBOL program connected to a data set?
Answer: SELECT ... ASSIGN TO gives a DD name. The step in the job has a DD statement with that name and the name of the data set. So the program contains no real file names and runs with test or production data.

Question: Explain COND=(4,LT,STEP1).
Answer: The step is skipped if 4 is less than the return code of STEP1. So it runs only when STEP1 ended with 0 to 4. IF and THEN in JCL say the same in a direct way.

Question: A batch program updates a database for four hours and fails after two. How do you design it so that nothing is done twice?
Answer: It commits after every fixed number of records and writes the key of the last record to a restart table in the same unit of work. After a failure, only the work since the last commit is undone. At the restart, the program reads the key and goes on with the next record.

## DB2 in COBOL programs
Many systems keep their data in DB2, a relational database. SQL stands directly in the COBOL source, between `EXEC SQL` and `END-EXEC`. This is called **embedded SQL**. This lesson needs basic SQL, such as `SELECT`, `UPDATE` and `WHERE`.

### Host variables

A COBOL field that is used inside SQL is a **host variable** and has a colon in front:

```cobol
       WORKING-STORAGE SECTION.
           EXEC SQL INCLUDE SQLCA END-EXEC.
           EXEC SQL INCLUDE CUSTDCL END-EXEC.
       01 WS-ID          PIC S9(9)      COMP.
       01 WS-NAME        PIC X(30).
       01 WS-LIMIT       PIC S9(7)V99   COMP-3.
       01 WS-LIMIT-NULL  PIC S9(4)      COMP.

      * in the PROCEDURE DIVISION
           EXEC SQL
               SELECT NAME, CREDIT_LIMIT
                 INTO :WS-NAME, :WS-LIMIT :WS-LIMIT-NULL
                 FROM CUSTOMER
                WHERE ID = :WS-ID
           END-EXEC
```

`CUSTDCL` is a copybook that a tool generates from the table. It holds a declaration of the table and matching COBOL fields. The types must fit: `INTEGER` is `S9(9) COMP`, `DECIMAL(9,2)` is `S9(7)V99 COMP-3`, and `CHAR(30)` is `X(30)`.

A column that may be NULL needs an **indicator variable**, the second name after `:WS-LIMIT`. It is negative when the value is NULL. Without it, reading a NULL ends with SQLCODE -305.

### SQLCODE

The **SQLCA** is an area where DB2 reports the result. Its field `SQLCODE` must be checked after every statement.

| SQLCODE | Meaning |
|---|---|
| 0 | success |
| 100 | no row found, or the end of a cursor |
| -305 | NULL without an indicator |
| -803 | a duplicate value in a unique index |
| -811 | a `SELECT INTO` found more than one row |
| -818, -805 | the program and its package do not fit, or the package is missing |
| -911 | deadlock or timeout, and the unit of work was rolled back |
| -913 | deadlock or timeout, without a rollback |

Zero and 100 are normal results. Positive numbers are warnings, and negative ones are errors.

```cobol
           EVALUATE SQLCODE
               WHEN 0      PERFORM SHOW-CUSTOMER
               WHEN 100    DISPLAY "NOT FOUND " WS-ID
               WHEN OTHER  PERFORM SQL-ERROR
           END-EVALUATE
```

### Cursors

`SELECT INTO` gives one row. For many rows, declare a **cursor** and fetch them one by one, just like a file:

```cobol
           EXEC SQL
               DECLARE ORDER_CSR CURSOR WITH HOLD FOR
               SELECT ORDER_ID, AMOUNT FROM ORDERS
                WHERE STATUS = 'O'
                ORDER BY ORDER_ID
           END-EXEC

           EXEC SQL OPEN ORDER_CSR END-EXEC
           PERFORM FETCH-ORDER
           PERFORM UNTIL SQLCODE = 100
               PERFORM PROCESS-ORDER
               PERFORM FETCH-ORDER
           END-PERFORM
           EXEC SQL CLOSE ORDER_CSR END-EXEC
```

`FETCH-ORDER` contains `FETCH ORDER_CSR INTO :WS-ORDER-ID, :WS-AMOUNT` and the check for errors. This example has a hidden bug. If `PROCESS-ORDER` runs its own SQL, that statement sets `SQLCODE` too. Save the result of the fetch in a flag of your own, and test the flag.

`WITH HOLD` keeps the cursor open after a `COMMIT`. Without it, the first commit closes the cursor, and the next fetch fails with -501.

### Commit and locks

A changed row stays locked until `COMMIT` or `ROLLBACK`. One commit at the end of a big job locks much and makes a rollback very long. A commit after every row is slow. So programs commit after some hundred or thousand rows, and take the number from a parameter.

Set-based SQL is often better than a cursor. `UPDATE ORDERS SET STATUS = 'L' WHERE DUE_DATE < CURRENT DATE` does in one statement what a loop does in a million calls. Each call between COBOL and DB2 has a cost. Use a cursor when each row needs logic that SQL cannot express.

### From source to a running program

A **precompiler** takes the SQL out of the source and puts calls in its place. The SQL goes into a separate file, the DBRM. **BIND** turns it into a **package** with the access path for each statement. Both parts carry the same time stamp. If you install a new program and forget the bind, you get -805 or -818. The access path is chosen at bind time. If the data has grown a lot since then, a rebind with new statistics can make a slow program fast again.

### Exercise

A program inserts payments from a file. The job failed after the commit and was started again from the beginning. Now every insert gives -803 and the program ends. What does the code mean, and how should the program react?

### Solution

-803 says that the key exists already, so the payment was stored in the first run. That is good: the unique index has prevented double payments. A program that can be restarted treats this code as "already done", counts such records and goes on, but it should compare the stored amount with the file and report a difference. All other negative codes must still stop it. Better still, it saves its position and skips what was committed.

### Key points

- Host variables have a colon, and nullable columns need an indicator.
- Check SQLCODE after each statement: 0 is good, 100 is no more rows, negative is an error.
- A cursor reads many rows one by one, and `WITH HOLD` keeps it open over a commit.
- After a change, the program and its package must be installed together.

### Questions

Question: What does SQLCODE 100 mean, and is it an error?
Answer: No row was found, or a cursor has reached its end. It is a normal result that the program must handle, similar to the end of a file. Only negative codes are errors.

Question: What is the difference between -911 and -913?
Answer: Both report a deadlock or a timeout. With -911, DB2 has already rolled back the unit of work, so the program must start it again from the last commit. With -913, nothing was rolled back, and the program decides whether to repeat the statement or to roll back.

Question: A SELECT INTO worked for years and now returns -811. What happened?
Answer: It finds more than one row now. The program assumed that the condition is unique, but the data no longer fits. Find out whether the duplicate is a data error or a new valid case. Then clean the data, make the condition precise, or use a cursor.

Question: Why do batch programs commit every few hundred or thousand rows?
Answer: Changed rows stay locked until the commit, and other programs wait. A failure also undoes everything since the last commit, which can take as long as the work itself. Very frequent commits slow the job down, so a number between is chosen and kept in a parameter.

Question: After an installation, a program stops with -805. What was forgotten?
Answer: The bind. DB2 cannot find a package that fits the program. The SQL of the new version must be bound, in the right collection and environment, together with the new load module.

## Online programs with CICS
Batch programs work through files at night. During the day, thousands of clerks and machines ask small questions: show this customer, book this payment. **CICS** is the system that runs such short programs for many users at once.

### Transactions and programs

A user enters a **transaction id** of four characters, such as `CUST`, or another system sends a request with it. CICS looks up the program that belongs to it, starts it, and gives it storage of its own. The program talks to CICS with commands between `EXEC CICS` and `END-EXEC`. It must not use the COBOL statements `OPEN`, `READ`, `DISPLAY` for its data, because CICS owns the files and shares them between all users.

| Command | Does |
|---|---|
| `READ FILE(...) INTO(...) RIDFLD(...)` | reads a record by key |
| `SEND MAP`, `RECEIVE MAP` | shows a screen, reads what the user typed |
| `LINK PROGRAM(...)` | calls a program and comes back |
| `XCTL PROGRAM(...)` | gives control to a program and does not come back |
| `RETURN` | ends the program |
| `SYNCPOINT` | commits the unit of work |
| `WRITEQ TS`, `WRITEQ TD` | writes to a temporary or a transient queue |

### Checking the result

Each command can fail. Ask for the result with `RESP` and test it, otherwise an error ends the task:

```cobol
           EXEC CICS READ FILE('CUSTMAS')
               INTO(CUSTOMER-RECORD)
               RIDFLD(WS-CUST-ID)
               RESP(WS-RESP)
           END-EXEC
           EVALUATE WS-RESP
               WHEN DFHRESP(NORMAL)
                   PERFORM SHOW-CUSTOMER
               WHEN DFHRESP(NOTFND)
                   MOVE "CUSTOMER NOT FOUND" TO MSGO
               WHEN OTHER
                   PERFORM REPORT-ERROR
           END-EVALUATE
```

`DFHRESP(NOTFND)` is replaced by a number when the program is translated. A program that ends without control shows an abend code. `ASRA` is the most frequent one, and stands for a program error such as an S0C7. `AICA` means that the program ran in a loop without giving up control.

### Pseudo-conversational programs

A user needs a minute to fill in a screen. If the program waited, its storage and its locks would be held for that minute, for each of thousands of users. So a CICS program ends after it has sent a screen. This is called **pseudo-conversational**: it looks like a talk, but no program is running between the steps.

Because the program ends, it forgets everything. What it needs next time goes into the **COMMAREA**, a small area that CICS keeps:

```cobol
       PROCEDURE DIVISION.
       MAIN-PARA.
           EVALUATE TRUE
               WHEN EIBCALEN = 0
                   PERFORM SEND-EMPTY-SCREEN
               WHEN EIBAID = DFHPF3
                   EXEC CICS RETURN END-EXEC
               WHEN OTHER
                   MOVE DFHCOMMAREA TO WS-STATE
                   PERFORM HANDLE-INPUT
           END-EVALUATE
           EXEC CICS RETURN
               TRANSID('CUST')
               COMMAREA(WS-STATE)
           END-EXEC.
```

`EIBCALEN` is the length of the area that came in. Zero means the first start, so the program sends an empty screen. `EIBAID` tells which key the user pressed. `RETURN TRANSID('CUST')` ends the task and says: when the user presses a key, start this transaction again with this area. The COMMAREA has a limit of 32 KB. Newer programs pass bigger data in **channels and containers**.

### Two users, one record

User A and user B both read the same customer. A saves a new address. B still sees the old one and saves a new phone number, and with it the old address. A's change is lost. A lock across the screen is not possible, since no task is running. The solution is to check before writing: keep a copy or a version number of the record in the COMMAREA, read the record again with `READ UPDATE`, compare, and write only if nobody has changed it.

### Shared program, separate data

One copy of a program serves many users at the same time. Each task gets its own WORKING-STORAGE, but the code must not change itself. Compiler options take care of this. Programs also must not run long, because others wait. Heavy work belongs in batch.

Today, many CICS programs have no screen. They receive JSON or messages from web and phone applications, and give an answer. The rule stays the same: do one short unit of work, commit and end.

### Exercise

A clerk calls: "I changed the credit limit, the system said OK, and an hour later the old value was back." Two clerks work on the same customer list. The program reads the record on the first screen and does `REWRITE` of the whole record at the end. Explain, and give the fix in steps.

### Solution

A second clerk had opened the same customer before the change and saved later. That program wrote back its whole old record. The fix: store the version or the last change time in the COMMAREA with the first read. When saving, read with `UPDATE`, compare it, and if it differs, release the record and show "changed by someone else, please check". Otherwise change only the edited fields in the fresh record and rewrite it.

### Key points

- CICS starts a program by a transaction id, and the program uses `EXEC CICS` commands for files and screens.
- Test `RESP` after each command.
- A pseudo-conversational program ends after each screen and keeps its state in the COMMAREA.
- Compare before you rewrite, because someone else may have changed the record.

### Questions

Question: What does pseudo-conversational mean, and why is it used?
Answer: The program sends a screen and ends with RETURN TRANSID and a COMMAREA. When the user answers, a new task starts and gets the area back. No storage and no locks are held while the user thinks, so one system can serve thousands of users.

Question: What is the difference between LINK and XCTL?
Answer: LINK calls another program and gets control back when it ends. XCTL passes control on and the calling program is finished. In both cases, data can be handed over in a COMMAREA or a channel.

Question: How does a CICS program know that it runs for the first time in a conversation?
Answer: EIBCALEN is zero, because no COMMAREA came in. The program then sends the first screen. In later rounds, the length is greater than zero, and the program reads its state from DFHCOMMAREA.

Question: What is an ASRA abend?
Answer: CICS reports with it that the program had a program check, for example invalid numeric data or access to storage that is not its own. You look at the dump or the transaction trace for the offset, and find the statement in the listing, as with a batch abend.

## Changing old programs safely
The usual task is not "write a program". It is "in this program of 9,000 lines from 1987, the discount must change from January on". Nobody knows all of its rules, and it pays real money. A good maintainer works slowly in the beginning and makes very small changes.

### Understand before you touch

1. **Where does it run?** Find the jobs or transactions that use it, and what comes before and after it.
2. **What goes in and out?** Read the `SELECT` lines, the copybooks and the SQL. Draw one box for the program with its inputs and outputs.
3. **Follow the one field.** Search for the discount field. Find each statement that changes it, also through group moves, `REDEFINES`, and `CALL` with the whole record.
4. **Read the structure.** Start with the main paragraph and list which paragraph performs which.
5. **Ask who else uses the data.** A changed file record or table column touches other programs, reports and perhaps another company.

This search for everything that a change can touch is called **impact analysis**. The cross-reference list of the compiler shows all uses of each field. Use a tool to search all sources for names.

### What makes old code hard

- Fields with names like `WS-FLAG-2` that have several meanings.
- One field that is used for something else in another part, to save storage long ago.
- `PERFORM A THRU C` with `GO TO` inside.
- Rules that are written as constants: `IF CUST-NO = 40711`. Never delete such a line because it looks strange. Find out why it is there.
- Years with two digits. Such programs use a **window**, for example 00 to 49 means 2000 to 2049. Each window ends some day.
- Dead code, which is never reached, and comments that no longer fit.

### Changing

Keep the change small and do not improve other parts at the same time. If you want to clean up, do it in a separate release, so that a difference in the results has only one possible reason. Put a new rule into its own paragraph or subprogram with a clear name, and test it alone. A rule with a start date should compare a date from a table or file, so that it can be installed early and rerun later for old periods:

```cobol
       CALC-DISCOUNT.
           IF ORDER-DATE >= WS-NEW-RULE-DATE
               PERFORM CALC-DISCOUNT-NEW
           ELSE
               PERFORM CALC-DISCOUNT-OLD
           END-IF.
```

Use the date of the business event, not today's date. Otherwise a rerun for last December gives other results.

### Testing with the old results

When there are no tests, the old program is the reference. Take a copy of real input with personal data removed, run the old and the new version, and compare the outputs byte by byte. This is a **regression test**. Every difference must be explained: either it is the change that was ordered, or it is a bug. Choose inputs that include special cases: the last day of the month, February 29, zero, negative amounts, the largest values, and an empty file.

There are also frameworks for unit tests of COBOL. They run single paragraphs with prepared data and replace file access. For new logic they are worth it. To debug, use the interactive debugger of your platform, or temporary `DISPLAY` lines with the values of the key fields.

### Installing

Keep the source in version control with a note about the reason for each change. Install the program, copybooks, bind and job changes together. Have the old version ready, and know how to go back if data was already written in the new form. Look at the control totals after the first run.

### Modernizing

Companies want to leave old platforms or connect them to new ones. Typical ways:

| Way | Idea | Risk |
|---|---|---|
| Wrap | offer the old program as a service | low, the old code stays |
| Move | compile the same source on another platform | sort order, packed data, jobs, screens |
| Convert | translate to another language with a tool | the result often keeps the old structure |
| Rewrite in steps | replace one function after the other, and let both run side by side | long, needs clear borders |
| Rewrite at once | build everything new | highest, many hidden rules are lost |

Running old and new in parallel and comparing the results is the most reliable proof in all of them.

### Exercise

You must raise the length of a customer name from 25 to 40 characters. List what you check.

### Solution

The copybook and every program that uses it, including programs that define the field themselves. All files with the record, which must be converted, and their length in the jobs. The table column and the host variables. Screens and report lines, where 15 more characters may not fit. Sort steps and other jobs that use positions, because every field after the name moves by 15. Interfaces to other systems, whose owners must agree on a date. Old archives, which keep the short form. If the record has a reserved area at the end, moving the name there saves the shift of all other fields.

### Key points

- Find inputs, outputs and every use of a field before you change it.
- Make one small change, and keep clean-up work separate.
- Compare the outputs of the old and the new version with real cases.
- Choose rules by the date of the business event, so that reruns stay right.

### Questions

Question: You get a program of 9,000 lines that you have never seen and must change one rule. How do you begin?
Answer: I find where it runs and what it reads and writes. Then I follow the field of the rule through all statements that change it, including group moves and calls. I run the current version with test data to have a reference, make the smallest change, and compare the outputs.

Question: How do you test a change when no tests exist?
Answer: I use the old version as the reference. Both versions run with the same input, which includes border cases, and I compare the outputs automatically. Each difference must be part of the ordered change. I keep the input and the compare step for the next change.

Question: You find a line IF CUST-NO = 40711 that skips a fee. Do you remove it while you are there?
Answer: No. It may be an agreement with that customer. I ask the business owner and look into the change history. If it is still valid, I suggest moving it to a table. If not, it is removed in a separate change with a test.

Question: What are the main risks when COBOL programs move from a mainframe to Linux?
Answer: Sort order and character codes differ, so comparisons and matched files can fail. Packed and binary data must be converted or kept as they are. Compiler options for truncation, the job control, and services such as CICS and VSAM need a replacement. Running both systems in parallel with a comparison of results shows what was missed.
