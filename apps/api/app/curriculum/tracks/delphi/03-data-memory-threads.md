---
title: Databases, memory, threads and old code
level: advanced
---

## Database access with FireDAC
Most Delphi programs are a window in front of a database. **FireDAC** is the current library for this. It works with SQLite, PostgreSQL, MySQL, SQL Server, Oracle, Firebird and others through one set of components. You need basic SQL for this lesson.

### The pieces

| Component | Task |
|---|---|
| `TFDConnection` | the connection and its transactions |
| `TFDQuery` | one SQL statement and its result |
| `TFDStoredProc` | a procedure in the database |
| `TFDMemTable` | rows in memory, without a database |
| `TDataSource` | the link between a query and the controls on a form |
| `TDBGrid`, `TDBEdit` | controls that show and change the current row |

Many programs put the connection and shared queries on a **data module**, a form without a window that only holds components.

### Reading rows

```pascal
procedure ListOrders(Conn: TFDConnection; const City: string; Lines: TStrings);
var
  Q: TFDQuery;
begin
  Q := TFDQuery.Create(nil);
  try
    Q.Connection := Conn;
    Q.SQL.Text :=
      'SELECT id, total FROM orders WHERE city = :city ORDER BY id';
    Q.ParamByName('city').AsString := City;
    Q.Open;
    while not Q.Eof do
    begin
      Lines.Add(Format('%d: %.2f',
        [Q.FieldByName('id').AsInteger, Q.FieldByName('total').AsFloat]));
      Q.Next;
    end;
  finally
    Q.Free;
  end;
end;
```

`Open` runs a statement that returns rows. The query then stands on the first row. `Next` moves on, and `Eof` becomes true after the last one. **Forgetting `Next`** is the classic mistake: the loop never ends.

`:city` is a **parameter**. The value travels separately from the SQL text. If you build the text with `'... city = ''' + City + ''''`, a quote in the input breaks the statement, and a clever input changes its meaning. This is **SQL injection**. Parameters also let the database reuse the plan.

An empty value in the database is `NULL`. `AsInteger` turns it into 0 and `AsString` into an empty text. Ask with `Q.FieldByName('total').IsNull` if the difference matters.

### Changing rows

```pascal
Q.SQL.Text := 'UPDATE stock SET count = count - :n ' +
              'WHERE article = :a AND count >= :n';
Q.ParamByName('n').AsInteger := Count;
Q.ParamByName('a').AsString := Article;
Q.ExecSQL;
if Q.RowsAffected = 0 then
  raise EStockError.Create('Not enough in stock');
```

`ExecSQL` is for statements without a result. The check of `RowsAffected` is important here. The database tests and changes in one step, so two users cannot both take the last piece.

### Transactions

Without a transaction of your own, each statement is saved at once. When several belong together, put them into one:

```pascal
Conn.StartTransaction;
try
  SaveHeader(Order);
  SaveLines(Order);
  Conn.Commit;
except
  Conn.Rollback;
  raise;
end;
```

Keep transactions short, and never wait for the user inside one.

### Data-aware controls

A grid connected to a `TDataSource` and a query needs no code. You see rows at once, and the user can edit them. FireDAC writes changes back with `Post`. This is ideal for small tools and lists. The price: the window is tied to the table, checks live in events such as `BeforePost`, and testing without a database is hard. Bigger programs load rows into objects and show those.

Events and grids slow down a loop over a visible query, because each `Next` redraws the grid. Put `Q.DisableControls` before the loop and `Q.EnableControls` in `finally`.

### Loading many rows

To insert thousands of rows, use **array DML**: set `Q.Params.ArraySize`, fill the parameters for each index and call `Q.Execute(Count)`. The rows are sent together. Even without it, one transaction around all inserts makes a big difference.

By default, FireDAC fetches rows in blocks as you scroll. `SELECT *` on a big table and a jump to the end loads everything. Ask only for the columns and rows that you need.

### Older libraries

In old programs you will meet the **BDE**, which has not been developed for a long time and should be replaced, and also dbExpress, ADO and third-party libraries. The names are similar (`TQuery`, `TADOQuery`, `TFDQuery`), and the methods `Open`, `Next`, `FieldByName` are the same, so a change is mostly careful routine: connection settings, data types, and SQL that is special to one database.

### Exercise

This loop was written for a report. Name three problems: `Q.SQL.Text := 'SELECT * FROM orders WHERE name = ''' + Edit1.Text + ''''; Q.Open; while not Q.Eof do Sum := Sum + Q.FieldByName('total').AsFloat;`

### Solution

The input is joined into the SQL text, so a name such as O'Neill breaks it, and an attacker can change it. `Q.Next` is missing, so the loop never ends. The sum is made in the program, while `SELECT SUM(total)` with a parameter lets the database do it and sends one row. A fourth one: adding money as floating point drifts, so use `AsCurrency`.

### Key points

- `Open` is for rows, `ExecSQL` for changes, and `RowsAffected` tells how many were changed.
- Always pass values as parameters.
- `StartTransaction`, `Commit`, and `Rollback` with `raise` belong together.
- Data-aware controls are fast to build and hard to test.

### Questions

Question: What is the difference between Open and ExecSQL?
Answer: Open runs a statement that returns rows and positions the query on the first one. ExecSQL runs a statement without a result set, such as UPDATE or CREATE TABLE. Afterwards, RowsAffected shows how many rows were changed.

Question: How do you prevent SQL injection in Delphi?
Answer: I use parameters such as :name and set them with ParamByName. The value is never part of the SQL text. If a table or column name must vary, I choose it from a fixed list in the code, because names cannot be parameters.

Question: Two clerks sell the last item at the same time. How do you avoid a negative stock?
Answer: The check and the change must happen in one statement: UPDATE ... SET count = count - 1 WHERE id = :id AND count >= 1. If RowsAffected is 0, the item is sold out. Reading the count first and writing it later leaves a gap in which the other clerk can act.

Question: A loop over a query became slow after a grid was added to the form. Why?
Answer: The grid follows the current row, so each Next redraws it. Call DisableControls before the loop and EnableControls in a finally part. Or use a separate query that is not connected to the grid.

## Memory management and finding leaks
A Delphi program that is closed every evening can hide a leak for years. The same code in a service that runs for months ends with "out of memory". To find such bugs, you must know who frees what.

### What is freed for you

| Kind | Freed |
|---|---|
| simple types, records, static arrays as local variables | at the end of the routine |
| `string`, dynamic arrays, interfaces, anonymous methods | when their counter reaches zero |
| components with an owner | when the owner is freed |
| other objects | only when you call `Free` |
| memory from `New` or `GetMem` | only when you call `Dispose` or `FreeMem` |

Local variables lie on the **stack**, a small area that grows and shrinks with each call. Objects and long data lie on the **heap**, where the memory manager keeps track of used blocks.

### How strings work

A string variable is a pointer to a block with a counter, the length and the characters. `B := A` copies the pointer and raises the counter. When you then change `B`, Delphi first makes a separate copy, because the counter is above one. This is called **copy on write**, and it makes passing strings cheap.

```pascal
program CopyOnWrite;

{$APPTYPE CONSOLE}

var
  A, B: string;
begin
  A := 'tea';
  B := A;
  B[1] := 's';
  WriteLn(A, ' ', B);
end.
```

Output:
```text
tea sea
```

Dynamic arrays share in the same way but do **not** copy on write, as an earlier lesson showed.

### Records with managed fields

A record may contain strings. The compiler then adds code that lowers their counters. If you clear such a record with `FillChar(R, SizeOf(R), 0)`, you overwrite the pointers without lowering the counters, and the texts leak. Write `R := Default(TMyRecord)` for that.

If you store a pointer to a record from `New(P)` in a list, `Dispose(P)` must be called with the right type. `Dispose(Pointer(P))` does not know about the strings inside, and they leak.

### Finding leaks

Turn on the report in the project file:

```pascal
begin
  ReportMemoryLeaksOnShutdown := DebugHook <> 0;
  Application.Initialize;
  Application.CreateForm(TMainForm, MainForm);
  Application.Run;
end.
```

At the end of the program, a window lists the blocks that were not freed, by class name and size: `21 - 36 bytes: TCustomer x 3, UnicodeString x 3`. `DebugHook <> 0` limits this to runs in the debugger. The memory manager in Delphi is a version of **FastMM**. Its full version can also write the call stack of each allocation to a file, which shows the line that created the lost object. It can fill freed memory with a pattern, so that a use after `Free` fails at once and not by chance later.

A report shows only what is lost at the **end**. A list that grows all day and is freed at the end is no leak in the report, and still eats all memory. For this, log the size of your caches and lists, and compare snapshots of a memory profiler.

### Typical causes

1. An object created without `try ... finally`, and an exception or `Exit` in between.
2. A destructor without `override`.
3. A `TList<T>` of objects that nobody frees.
4. Two interfaces that hold each other.
5. A list from a function whose caller does not know that it must free it.
6. Setting a variable to `nil` where `Free` was meant.

### The opposite: freed too early

Using an object after `Free` is worse than a leak. The memory may still hold the old data, so the program seems to work. When another object gets the block, you see strange values or an access violation at a place that has nothing to do with the cause. Searching backwards helps: which code frees this class, and who still holds a reference?

`FreeAndNil` helps only for the one variable that it clears. Other references still hold the old address. The better cure is clear ownership.

### Pointers and buffers

`GetMem`, `Move` and `PChar` are needed when you call system functions or handle raw data. `Move(Source, Target, Count)` copies bytes and checks nothing. Remember these: `Count` is in bytes, both sides must be large enough, and `Move` on data with strings inside breaks their counters. In normal code, use dynamic arrays and `Copy`.

### Exercise

Find both leaks:

```pascal
function LongNames(Source: TList<TCustomer>): TStringList;
var
  C: TCustomer;
begin
  Result := TStringList.Create;
  C := TCustomer.Create;
  for C in Source do
    if Length(C.Name) > 20 then
      Result.Add(C.Name);
end;

procedure TMainForm.ShowClick(Sender: TObject);
begin
  Memo.Lines.Assign(LongNames(FCustomers));
end;
```

### Solution

`C := TCustomer.Create` makes an object, and the loop at once puts another reference into `C`. The first object is lost. Remove the line, because a loop variable needs no object. The second leak is in the handler: the function returns a new list, `Assign` copies its lines, and nobody frees it. Store it in a variable and free it in `finally`. A better design passes the target in: `procedure AddLongNames(Source: TList<TCustomer>; Target: TStrings)`. Then the function creates nothing, and nobody can forget.

### Key points

- Strings, dynamic arrays and interfaces are counted, and normal objects are not.
- `ReportMemoryLeaksOnShutdown` lists what was never freed.
- A growing list is a problem that no leak report shows.
- Never use `FillChar` or `Move` on data that contains strings or interfaces.

### Questions

Question: What does copy on write mean for Delphi strings?
Answer: Assigning a string only copies a pointer and raises a counter. When one of the variables is changed, the runtime first makes its own copy for it, so the other keeps its text. Dynamic arrays do not do this.

Question: How do you find a memory leak in a Delphi program?
Answer: I set ReportMemoryLeaksOnShutdown and run the program with the action that I suspect. The report gives class names and counts. With the full FastMM, I get the call stack of the allocation and see the line. Then I check who should own the object.

Question: A service grows by 100 MB a day, but the leak report at the end is empty. What do you think of?
Answer: Memory that is still referenced and freed only at the end: a cache or log list without a limit, or components created with a long-living owner such as Application. I would log the sizes of such lists and use a profiler that compares two points in time.

Question: Why is using an object after Free sometimes unnoticed?
Answer: Free gives the block back to the memory manager, but the old data may stay there until the block is used again. So reads seem right by chance. In debug mode, FastMM can overwrite freed blocks, which makes the error visible at once.

## Threads, tasks and the main thread
A **thread** is a second path of execution inside the program. Threads keep a window alive during long work and use several processor cores. They also bring the hardest bugs, because two paths can touch the same data at the same time.

### The first rule

Controls on forms belong to the main thread. **No other thread may touch them.** Code that breaks this rule often works for weeks, then draws nonsense or crashes.

### Starting work

```pascal
procedure TMainForm.LoadClick(Sender: TObject);
begin
  LoadButton.Enabled := False;
  TTask.Run(
    procedure
    var
      Text: string;
    begin
      try
        Text := BuildReport;
      except
        on E: Exception do
          Text := 'Failed: ' + E.Message;
      end;
      TThread.Queue(nil,
        procedure
        begin
          Memo.Text := Text;
          LoadButton.Enabled := True;
        end);
    end);
end;
```

`TTask.Run` from `System.Threading` runs the anonymous method on a thread of a **pool**, a group of threads that are used again. `TThread.Queue` hands the inner method to the main thread, which runs it when it handles its next message. The button is disabled during the work, so the user cannot start it twice.

| Call | The worker | Use |
|---|---|---|
| `TThread.Queue` | goes on at once | show progress and results |
| `TThread.Synchronize` | waits until the main thread has run the code | when it needs an answer |

`Synchronize` can cause a **deadlock**. If the main thread waits for the worker, for example with `Thread.WaitFor`, and the worker waits in `Synchronize` for the main thread, some designs stop forever. Prefer `Queue`.

An exception in a thread does not reach the main thread by itself. With `TThread` it lands in the property `FatalException`, and with a task it is kept until somebody waits for the task. So catch it inside, as in the example.

### A class for long-running work

For something that runs as long as the program, inherit from `TThread`:

```pascal
type
  TWatcher = class(TThread)
  protected
    procedure Execute; override;
  end;

procedure TWatcher.Execute;
begin
  while not Terminated do
  begin
    CheckInbox;
    FStop.WaitFor(5000);   // a TEvent field: sleep, but wake up at once
  end;
end;
```

`Terminate` only sets a flag. The thread must look at it. To end cleanly, call `Terminate`, set the event so that the thread wakes up, then `WaitFor` and `Free`. With `FreeOnTerminate := True`, the object frees itself at the end, and you must not touch it after starting it.

### Shared data

`Inc(Counter)` looks like one step and is three: read, add, write. Two threads can read the same old value, and one addition is lost. This is a **race condition**. Protect shared data with a lock:

```pascal
FLock.Enter;
try
  FTotal := FTotal + Amount;
finally
  FLock.Leave;
end;
```

`FLock` is a `TCriticalSection`. Only one thread at a time is inside. Every access to `FTotal` needs the same lock, reading too. Hold it for a short time, and never call foreign code or `Synchronize` inside. If you need two locks, take them in the same order everywhere, or two threads can wait for each other. For a single number, `TInterlocked.Increment(FCount)` is enough.

Often it is better to share nothing. Give each task its own data, and hand over the result at the end, or pass work through a `TThreadedQueue<T>`.

### Parallel loops

```pascal
TParallel.For(0, High(Images),
  procedure(I: Integer)
  begin
    Shrink(Images[I]);
  end);
```

The rounds run in any order on several cores. It pays off only when each round takes long enough and does not touch data of others.

### What each thread needs for itself

A database connection must not be used by two threads at the same time, so each task opens its own, best from a connection pool. Code that uses COM objects, such as ADO or Office automation, must call `CoInitialize` in each thread and `CoUninitialize` at the end.

### Closing the window

The user can close the form while a task is still running. The queued method then uses a freed `Memo`. Wait for the work in `OnCloseQuery` or cancel it, or let the task talk to an object that lives longer than the form. Test this case on purpose: start the work and close the window at once.

### Exercise

A colleague updates a progress bar from a worker with `ProgressBar.Position := I;` in a loop with 100,000 rounds. Name two problems and a better version.

### Solution

The control is used from a wrong thread. And even with `Queue`, 100,000 updates would flood the main thread. Better: only when the percent value has changed, call `TThread.Queue(nil, procedure begin ProgressBar.Position := Percent; end)`. `Percent` must be captured per call, so put this into a small method with a parameter. Otherwise all queued calls share one variable and may show a later value.

### Key points

- Only the main thread touches forms and controls.
- `Queue` hands work to the main thread without waiting, and `Synchronize` waits.
- Protect shared data with one lock for all accesses, or share nothing.
- Plan what happens when the window closes while the work is running.

### Questions

Question: What is the difference between Synchronize and Queue?
Answer: Both run code in the main thread. Synchronize blocks the worker until the code has run, and Queue goes on at once. Queue is safer when no answer is needed, because it cannot deadlock with a main thread that waits for the worker.

Question: A worker queues an update for a form, and the program sometimes crashes when the user closes the form. Why?
Answer: The queued code runs after the form was freed and uses invalid memory. The form must stop and wait for the worker before it is destroyed, or the update must go to an object that still exists and checks whether the form is there.

Question: What does Terminate do to a TThread?
Answer: It only sets the Terminated flag. The Execute method has to check the flag regularly and leave. If the thread is sleeping or waiting, it must be woken up, for example with an event.

Question: Two threads add to one total, and the sum is sometimes too small. What is happening?
Answer: A race condition. Reading, adding and writing are separate steps, and both threads can start from the same old value. Put all accesses into the same critical section, use TInterlocked for a simple number, or let each thread keep its own sum and add them at the end.

## Renewing old code: Unicode, 64 bits and tests
A typical Delphi job begins with a program from 2003, compiled with an old version, and the wish to move it to the current one. Two technical changes cause most of the trouble. The way you organize the move decides whether it succeeds.

### Unicode strings

Since Delphi 2009, `string` holds Unicode text and a `Char` takes 2 bytes. Before, both used one byte for each character. Code that mixes "characters" and "bytes" then breaks.

```pascal
// Wrong: Length counts characters, Move counts bytes
Move(Source[1], Buffer[0], Length(Source));

// Right
Move(Source[1], Buffer[0], Length(Source) * SizeOf(Char));
```

| Type | Contents |
|---|---|
| `string` (`UnicodeString`) | UTF-16, 2 bytes for each `Char` |
| `AnsiString` | one byte for each character, with a code page |
| `UTF8String` | UTF-8 |
| `TBytes` | raw bytes |

- Data in files, serial ports and network messages is **bytes**. Use `TBytes` and convert with `TEncoding.UTF8.GetBytes(Text)` and `GetString(Bytes)`. Old code often used a string as a byte buffer, and this must change.
- A record that is written to a file with `BlockWrite` changes its size when it holds `Char` fields. Declare the old layout with `AnsiChar`.
- Calls to foreign libraries that expect one-byte text need `PAnsiChar`.
- `set of Char` works only for 256 values, so use `CharInSet(C, ['0'..'9'])`.

The compiler warns about "implicit string cast with potential data loss". Read each of these. They point exactly at the places where text can be damaged.

### 64-bit programs

`Integer` stays at 32 bits, but pointers and object references have 64. Storing an address in an `Integer` cuts it.

```pascal
// Wrong in a 64-bit program
Grid.Tag := Integer(Pointer(Item));

// Right
Grid.Tag := NativeInt(Pointer(Item));
```

`NativeInt` has the size of a pointer. Look for casts between pointers and `Integer`, for `SendMessage` with addresses, and for sizes written as `4` in place of `SizeOf(Pointer)`. Assembly code inside Pascal routines is not allowed in 64-bit programs. It must stand in routines of its own and use other registers, or better, be replaced by Pascal. `Extended` has 10 bytes in 32-bit Windows programs and 8 bytes in 64-bit ones, so results can differ in the last digits, and files that contain it do not match. And every library that is loaded into the program must exist in 64 bits.

You need 64 bits when the program needs more memory than a 32-bit one can address, or when a library exists only in that form.

### Moving step by step

1. Get the old version to build from version control on a clean computer. Often a component is missing, and nobody has its source.
2. List all third-party components with their owner and state. Replace the dead ones first, still in the old version if possible.
3. Write tests for what must not change: file formats, calculations, printed results.
4. Compile with the new version, turn on all warnings, and fix them by group.
5. Move to 64 bits later, as a step of its own.

### Writing tests with DUnitX

**DUnitX** finds test classes by attributes:

```pascal
type
  [TestFixture]
  TPricingTests = class
  public
    [Test]
    procedure SmallFeeIsRaisedToMinimum;
    [Test]
    [TestCase('normal', '100,5,105')]
    [TestCase('zero', '0,5,5')]
    procedure AddsFee(Price, Fee, Expected: Integer);
  end;

procedure TPricingTests.SmallFeeIsRaisedToMinimum;
begin
  Assert.AreEqual(102, WithFee(100, 1));
end;

procedure TPricingTests.AddsFee(Price, Fee, Expected: Integer);
begin
  Assert.AreEqual(Expected, WithFee(Price, Fee));
end;

initialization
  TDUnitX.RegisterTestFixture(TPricingTests);
```

`[Setup]` and `[TearDown]` mark methods that run before and after each test. `Assert.WillRaise` checks for an expected exception. The test project is a console program, so the build server can run it after each change.

Code inside forms is hard to test. Take a calculation out of an event handler into a function without any controls, test it, and call it from the handler. Do this for each place that you must change anyway. After a year, the important parts are covered.

### Global state

Old programs like global variables, global data modules and `with` blocks. `with Customer, Order do Name := 'x'` hides which `Name` is meant, and a new field in one class changes the meaning without a message. Replace `with` by a local variable. Pass connections and settings as parameters, so that a test can pass its own.

### Exercise

An old unit saves this record with `BlockWrite`, and customers have thousands of such files: `TItem = record Code: string[10]; Count: Integer; Mark: Char; end;`. What must you do so that the new version still reads them?

### Solution

`string[10]` is a short string with one length byte and one-byte characters, and it stays the same. `Mark: Char` grew from 1 to 2 bytes, so it must become `AnsiChar`. Also compare the alignment of the fields. The compiler adds gaps between fields in a normal record, and they depend on the settings, so check that `SizeOf(TItem)` equals the old size. Write a test that reads an old file. For new files, choose a format with a version number and convert old ones when they are opened.

### Key points

- `Length` counts characters, and a `Char` has 2 bytes, so multiply by `SizeOf(Char)` when bytes are needed.
- Use `TBytes` for raw data and `TEncoding` to convert.
- Store addresses in `NativeInt`, never in `Integer`.
- Secure file formats and calculations with tests before you move to a new version.

### Questions

Question: Why does old code that copies Length(Text) bytes lose half of the text in current Delphi?
Answer: Since Delphi 2009, a Char has two bytes. Length returns the number of characters, so only half of the bytes are copied. Multiply by SizeOf(Char), or convert the text to TBytes with a named encoding.

Question: What is NativeInt, and where do you need it?
Answer: A whole number with the size of a pointer: 32 bits in a 32-bit program and 64 in a 64-bit one. You need it when an address or an object is stored in a number, for example in Tag or in a message parameter.

Question: How do you plan the move of a large old project to the current version?
Answer: First I make sure that it builds from version control and list all components. Then I write tests for file formats and calculations. I compile with the new version in 32 bits, work through the string warnings, and compare results with the old program. 64 bits is a separate step after that.

Question: Why is the with statement considered harmful?
Answer: The reader cannot see to which object a name belongs. If a class in the with gets a new field with the same name as a variable, the code silently means something else. A short local variable is just as brief and clear.
