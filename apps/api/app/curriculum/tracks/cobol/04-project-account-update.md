---
title: Project: a nightly account update
level: advanced
---

## Matching a master file with transactions
Every bank, shop and utility has a job like this one: take yesterday's accounts, apply today's bookings and write the new accounts. You will build it with two sorted files. The method, called **balance line**, is the most useful pattern in batch COBOL, and interviewers like to ask for it.

### Step 1: the files

Both inputs are sorted by the account number. The master has one record for each account, with 5 characters for the number, 10 for the name, and a balance with a separate sign and two decimals.

```text
OLD MASTER                   TRANSACTIONS
10001ASHA      +000050000    10001D0012550
10002BIMAL     +000010000    10001W0002500
10004CHARU     +000200000    10002W0015000
                             10003D0001000
                             10004W0050000
```

`D` is a deposit and `W` a withdrawal. So account 10001 has 500.00, gets 125.50 and pays out 25.00.

### Step 2: the rules

1. An account without bookings is copied unchanged.
2. An account can have many bookings.
3. A booking without an account is rejected.
4. A withdrawal greater than the balance is rejected.
5. The new total must equal the old total plus deposits minus withdrawals.

### Step 3: the idea

Hold one master record and one transaction in memory, and compare their keys.

| Case | Meaning | Action |
|---|---|---|
| transaction key < master key | no such account | reject, read the next transaction |
| transaction key = master key | belongs together | apply, read the next transaction |
| transaction key > master key | this account is finished | write the master, read the next master |

When a file ends, set its key to `HIGH-VALUES`, which is greater than every real key. The other file then runs to its end by the same rules, and no special code is needed. The loop stops when both keys are `HIGH-VALUES`.

### Step 4: the data

```cobol
       FILE SECTION.
       FD OLD-MASTER.
       01 OLD-RECORD          PIC X(25).
       FD NEW-MASTER.
       01 NEW-RECORD          PIC X(25).
       FD TRANS-FILE.
       01 TRANS-RECORD        PIC X(13).

       WORKING-STORAGE SECTION.
       01 WS-MASTER.
          05 M-KEY            PIC X(5).
          05 M-NAME           PIC X(10).
          05 M-BALANCE        PIC S9(7)V99
                              SIGN IS LEADING SEPARATE.
       01 WS-TRANS.
          05 T-KEY            PIC X(5).
          05 T-TYPE           PIC X.
             88 T-DEPOSIT     VALUE "D".
             88 T-WITHDRAWAL  VALUE "W".
          05 T-AMOUNT         PIC 9(5)V99.
       01 WS-LAST-KEYS.
          05 WS-LAST-M        PIC X(5) VALUE LOW-VALUES.
          05 WS-LAST-T        PIC X(5) VALUE LOW-VALUES.
       01 WS-SUMS.
          05 WS-OLD-SUM       PIC S9(9)V99 COMP-3 VALUE 0.
          05 WS-NEW-SUM       PIC S9(9)V99 COMP-3 VALUE 0.
          05 WS-MOVED         PIC S9(9)V99 COMP-3 VALUE 0.
          05 WS-REJECTED      PIC 9(5) VALUE 0.
```

The keys are `PIC X`, because `HIGH-VALUES` is not a number. The records are read into WORKING-STORAGE, so a balance can be changed there and written later.

### Step 5: the main logic

```cobol
       PROCEDURE DIVISION.
       MAIN-PARA.
           PERFORM OPEN-FILES
           PERFORM READ-MASTER
           PERFORM READ-TRANS
           PERFORM UNTIL M-KEY = HIGH-VALUES AND T-KEY = HIGH-VALUES
               EVALUATE TRUE
                   WHEN T-KEY < M-KEY
                       DISPLAY "NO ACCOUNT " WS-TRANS
                       ADD 1 TO WS-REJECTED
                       PERFORM READ-TRANS
                   WHEN T-KEY = M-KEY
                       PERFORM APPLY-TRANS
                       PERFORM READ-TRANS
                   WHEN OTHER
                       PERFORM WRITE-MASTER
                       PERFORM READ-MASTER
               END-EVALUATE
           END-PERFORM
           PERFORM CHECK-SUMS
           PERFORM CLOSE-FILES
           GOBACK.
```

Each round reads exactly one record, so the loop must end. Test the three cases by hand with the sample files before you go on.

### Step 6: reading with a check of the order

```cobol
       READ-MASTER.
           READ OLD-MASTER INTO WS-MASTER
               AT END MOVE HIGH-VALUES TO M-KEY
           END-READ
           IF M-KEY <= WS-LAST-M
               DISPLAY "MASTER NOT IN ORDER " M-KEY
               MOVE 16 TO RETURN-CODE
               STOP RUN
           END-IF
           IF M-KEY NOT = HIGH-VALUES
               MOVE M-KEY TO WS-LAST-M
               ADD M-BALANCE TO WS-OLD-SUM
           END-IF.
```

If the files are not sorted, the method gives wrong results without a message, so the program checks each key. A master key must be greater than the one before, because two records for one account are an error too. `READ-TRANS` looks the same, but there an equal key is allowed: the test is `T-KEY < WS-LAST-T`.

### Step 7: applying and writing

```cobol
       APPLY-TRANS.
           EVALUATE TRUE
               WHEN T-AMOUNT IS NOT NUMERIC
                   DISPLAY "BAD AMOUNT " WS-TRANS
                   ADD 1 TO WS-REJECTED
               WHEN T-DEPOSIT
                   ADD T-AMOUNT TO M-BALANCE WS-MOVED
               WHEN T-WITHDRAWAL AND T-AMOUNT <= M-BALANCE
                   SUBTRACT T-AMOUNT FROM M-BALANCE WS-MOVED
               WHEN OTHER
                   DISPLAY "REJECTED   " WS-TRANS
                   ADD 1 TO WS-REJECTED
           END-EVALUATE.

       WRITE-MASTER.
           ADD M-BALANCE TO WS-NEW-SUM
           WRITE NEW-RECORD FROM WS-MASTER.

       CHECK-SUMS.
           IF WS-NEW-SUM NOT = WS-OLD-SUM + WS-MOVED
               DISPLAY "TOTALS DO NOT MATCH"
               MOVE 16 TO RETURN-CODE
           END-IF.
```

`WRITE ... FROM` moves the area into the record and writes it. A production version adds a file status check after each operation, as in the lesson on sequential files.

### Step 8: the result

```text
REJECTED   10002W0015000
NO ACCOUNT 10003D0001000

NEW MASTER
10001ASHA      +000060050
10002BIMAL     +000010000
10004CHARU     +000150000
```

The old total is 2,600.00. Deposits are 125.50 and withdrawals 525.00. The new total is 2,200.50, and that matches.

### Exercise

The business wants new accounts: a transaction of type `N` with an account number that does not exist yet. Which case of the logic changes, and what must happen with a deposit for the same new account right after it?

### Solution

The case `T-KEY < M-KEY` changes. If the type is `N`, the program must create a master record. The current master is still needed, so save it in a second area, build the new record in `WS-MASTER` with a balance of zero, and set a flag. The deposit that follows has the same key as the new record, so the second case applies it with no change. When the new account is finished, the third case writes it. Then the program must not read the file but take back the saved master. So `READ-MASTER` first looks at the flag.

### Key points

- Both files must be sorted by the same key, and the program checks it.
- Compare the two keys: less means no account, equal means apply, greater means write.
- `HIGH-VALUES` as the key of a finished file removes all special cases at the end.
- Compare control totals, and end with a return code that stops the next step.

### Questions

Question: Explain the balance line method.
Answer: Two files sorted by the same key are read side by side with one current record from each. If the transaction key is smaller, it has no master. If the keys are equal, it is applied. If it is greater, the master is finished and written. Each step reads one record from one file.

Question: Why is the key set to HIGH-VALUES at the end of a file?
Answer: It is greater than any real key, so the comparison goes on to work for the rest of the other file. Remaining masters are copied and remaining transactions are rejected by the normal rules. The loop ends when both keys are HIGH-VALUES.

Question: What happens if the transaction file is not sorted?
Answer: A transaction with a smaller key comes after its master has been written, so it is rejected as having no account. The program ends normally with wrong results. That is why it compares each key with the one before and stops when the order is wrong.

Question: Why does the job write a new master file and not change the old one?
Answer: If the step fails, the old file is untouched, and the job can be run again from the start. The old versions also serve as a backup and for questions about the past.
