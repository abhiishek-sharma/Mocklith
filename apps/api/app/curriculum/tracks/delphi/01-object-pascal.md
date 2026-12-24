---
title: Object Pascal from the start
level: basic
---

## Programs, units and the first project
Delphi is a tool for building applications, mostly for Windows desktops. Its language is **Object Pascal**, which adds classes to the older Pascal. The compiler makes one native program file that needs no runtime to be installed, starts fast, and still runs many years later. That is why so many offices, laboratories and shops use Delphi programs every day, and why somebody has to maintain them.

### What you need

Delphi comes with an editor, a form designer, a compiler and a debugger in one window, the **IDE**. Free Pascal with the Lazarus IDE is a free relative that understands nearly the same language. For the examples of this course, put `{$MODE DELPHI}` in the line after the program name when you use Free Pascal.

### A console program

```pascal
program Welcome;

{$APPTYPE CONSOLE}

const
  ShopName = 'Corner Shop';

var
  Visitors: Integer;

begin
  Visitors := 12;
  Visitors := Visitors + 1;
  WriteLn('Welcome to ', ShopName);
  WriteLn('Visitor number ', Visitors);
end.
```

Output:
```text
Welcome to Corner Shop
Visitor number 13
```

Read it line by line. `program` gives the name, and it must match the file name. `{$APPTYPE CONSOLE}` is a **compiler directive**, an order to the compiler, and here it asks for a console window. Constants stand under `const` and variables under `var`, before the code. `:=` assigns, and a single `=` compares. Text stands in single quotes, and a quote inside a text is written twice: `'It''s open'`. The final `end.` has a period.

Pascal does not care about upper and lower case, so `Visitors` and `visitors` are the same name. Comments are `// to the end of the line`, `{ like this }` or `(* like this *)`.

### Semicolons and blocks

A semicolon **separates** statements. `begin` and `end` make one statement out of several. A semicolon directly before `else` is an error, because it would end the `if`:

```pascal
if Visitors > 10 then
begin
  WriteLn('Busy');
  Visitors := 0;
end          // no semicolon here
else
  WriteLn('Quiet');
```

### Units

A real program is split into **units**, one per file. Each has a public part and a private part.

```pascal
unit Pricing;

interface

function WithFee(Price, Fee: Integer): Integer;

implementation

const
  MinimumFee = 2;

function WithFee(Price, Fee: Integer): Integer;
begin
  if Fee < MinimumFee then
    Fee := MinimumFee;
  Result := Price + Fee;
end;

end.
```

The `interface` part lists what others may use. The `implementation` part holds the code and everything private, such as `MinimumFee`. Another file writes `uses Pricing;` and can then call `WithFee(100, 1)`, which gives 102. The value of a function is what you assign to `Result`.

Two units may also have `initialization` and `finalization` parts at the end, which run when the program starts and ends. Use them rarely, because their order depends on the order of the units.

### Circular references

If unit A uses B in its interface part, B cannot use A in its interface part. The compiler reports a circular reference. You can put one of the two `uses` lines into the implementation part. If both need each other's types in the interface, move the shared types into a third unit. Often this error is a hint that two units have mixed tasks.

### Files of a project

| File | Contains |
|---|---|
| `.dpr` | the program file with the main `begin ... end.` |
| `.pas` | a unit |
| `.dfm` or `.fmx` | the description of a form, made by the designer |
| `.dproj` | project settings: paths, version, build configurations |
| `.dcu` | a compiled unit, can be deleted at any time |
| `.res` | icons and version data |

Keep all of them except `.dcu` files and built programs in version control. A project has at least two **build configurations**. Debug keeps information for the debugger, and Release optimizes. The command `msbuild Shop.dproj /p:Config=Release` builds without the IDE, as a build server does.

### Exercise

Write a unit `Temperature` with a public function `ToFahrenheit(Celsius: Double): Double` and show how a program uses it for 25 degrees. The formula is Celsius times 9, divided by 5, plus 32.

### Solution

```pascal
unit Temperature;

interface

function ToFahrenheit(Celsius: Double): Double;

implementation

function ToFahrenheit(Celsius: Double): Double;
begin
  Result := Celsius * 9 / 5 + 32;
end;

end.
```

The program contains `uses Temperature;` and `WriteLn(ToFahrenheit(25):0:1);`, which shows `77.0`. The part `:0:1` means: no minimum width, one decimal. Without it, `WriteLn` shows a floating point number in scientific form.

### Key points

- Delphi compiles Object Pascal to one native program without a separate runtime.
- `:=` assigns, `=` compares, and no semicolon stands before `else`.
- The interface part of a unit is public, and the implementation part is private.
- Solve a circular reference with `uses` in the implementation part or a third unit.

### Questions

Question: What is the difference between the interface and the implementation part of a unit?
Answer: The interface part declares what other units can see: types, constants and headings of routines. The implementation part contains the code and private helpers. A change only in the implementation does not force units that use it to change.

Question: Two units need each other and the compiler reports a circular reference. What are your options?
Answer: Move one uses clause into the implementation part, which works if the other unit's types are not needed in the interface. If both need them there, put the shared types in a third unit. I would also check whether the two units should be split in another way.

Question: Which files of a Delphi project belong in version control?
Answer: The .dpr, .dproj and .pas files, the .dfm or .fmx files, and resources. Compiled units with the ending .dcu and the built programs can be created again, so they stay out.

Question: Why do companies still use Delphi for desktop software?
Answer: It produces one native program that is fast and needs no installed runtime, and forms with database access are built quickly. Many products have grown over decades, and old source usually still compiles with few changes. So the cheapest way is to maintain and renew them step by step.

## Types, strings and control flow
Object Pascal is strongly typed. A variable has one type, and the compiler refuses to mix types that do not fit. `Count := '5'` does not compile. You convert on purpose, with a function that has a name.

### Common types

| Type | Holds | Note |
|---|---|---|
| `Integer` | whole numbers, 32 bits | up to about 2.1 billion |
| `Int64` | whole numbers, 64 bits | for ids and file sizes |
| `Byte`, `Word`, `Cardinal` | 8, 16 and 32 bits without a sign | for bytes and file formats |
| `Double` | floating point, about 15 digits | the normal choice for measures |
| `Currency` | fixed point with 4 decimals | the choice for money |
| `Boolean` | `True` or `False` | the result of a comparison |
| `Char` | one character unit | 2 bytes in current Delphi |
| `string` | text of any length | managed, starts empty |
| `TDateTime` | date and time as a number of days | part of a day is the fraction |

Local variables of simple types have **no** starting value. They hold whatever was in memory. Strings start empty, and fields of an object start at zero. The compiler warns "might not have been initialized". Take this warning seriously.

### Numbers

`/` always gives a floating point result, even for whole numbers. `div` divides whole numbers and drops the rest, and `mod` gives the rest. So `7 / 2` is 3.5, `7 div 2` is 3 and `7 mod 2` is 1.

When an `Integer` gets too big, it wraps around to a negative value, unless overflow checks are on. Turn on `{$Q+}` (overflow) and `{$R+}` (ranges of arrays and types) in the Debug configuration, so that such errors stop the program near their cause.

Never use `Double` for money. `0.1 + 0.2` is not exactly `0.3`, so sums drift. `Currency` stores a whole number of ten-thousandths and adds exactly.

### Strings

Strings can change, can be compared with `=` and joined with `+`. The first character has index 1.

```pascal
program Texts;

{$APPTYPE CONSOLE}

uses
  SysUtils;

var
  Code: string;
  Number: Integer;
begin
  Code := '  ab-042 ';
  Code := UpperCase(Trim(Code));
  WriteLn(Code, ' has ', Length(Code), ' characters');
  WriteLn(Copy(Code, 1, 2), '/', Pos('-', Code));
  if TryStrToInt(Copy(Code, 4, 3), Number) then
    WriteLn('Number ', Number)
  else
    WriteLn('No number');
  WriteLn(Format('%s: %d pieces', ['Tea', Number]));
end.
```

Output:
```text
AB-042 has 6 characters
AB/3
Number 42
Tea: 42 pieces
```

`Copy(text, start, count)` takes a part, and `Pos` finds a position or gives 0. `Format` fills placeholders: `%s` text, `%d` a whole number, `%.2f` a number with two decimals. `SysUtils` is the unit with these helpers. In new code you will also see methods on strings, such as `Code.Trim` and `Code.Contains('AB')`. Careful: these methods count from **0**, while `Code[1]` and `Copy` count from 1.

`StrToInt` raises an error for text that is no number. `TryStrToInt` returns `False`, so it is right for input from users. Formatting of dates and decimals follows the settings of the computer. For files and interfaces, pass fixed settings: `FloatToStr(X, TFormatSettings.Invariant)`.

### Decisions

`if` needs a Boolean. `and`, `or` and `not` bind **tighter** than comparisons, so you need parentheses:

```pascal
if (Age >= 18) and (Country = 'IN') then
  Allow;

case Score of
  90..100: Grade := 'A';
  75..89:  Grade := 'B';
  0, 1:    Grade := 'F';
else
  Grade := 'C';
end;
```

`case` works with whole numbers, characters and enumerations, not with strings. It runs exactly one branch.

### Loops

```pascal
program Loops;

{$APPTYPE CONSOLE}

var
  I, Sum: Integer;
begin
  Sum := 0;
  for I := 1 to 5 do
  begin
    if I = 3 then
      Continue;
    Sum := Sum + I;
  end;
  WriteLn(Sum);

  while Sum > 5 do
    Sum := Sum div 2;
  WriteLn(Sum);

  repeat
    Inc(Sum);
  until Sum >= 7;
  WriteLn(Sum);
end.
```

Output:
```text
12
3
7
```

`for` counts up with `to` and down with `downto`, always by one. You must not change the counter in the loop, and its value after the loop is undefined. `while` tests before each round, and `repeat ... until` tests after it, so the body runs at least once. `Break` leaves a loop, and `Exit` leaves the routine. `Inc(Sum)` adds one.

A variable can also be declared where it is needed: `var Total := 0;` or `for var I := 1 to 5 do`. This works in current Delphi, but not in old versions or in Free Pascal.

### Exercise

Write a function-free program that counts how many of the numbers 1 to 100 are divisible by 3 but not by 5, and shows the count.

### Solution

```pascal
program Divisible;

{$APPTYPE CONSOLE}

var
  I, Count: Integer;
begin
  Count := 0;
  for I := 1 to 100 do
    if (I mod 3 = 0) and (I mod 5 <> 0) then
      Inc(Count);
  WriteLn(Count);
end.
```

Output:
```text
27
```

There are 33 multiples of 3 up to 100, and 6 of them are also multiples of 5. `<>` means "not equal". Without the parentheses, the compiler would read `0 and I` first and report an error.

### Key points

- `/` gives a floating point number, `div` and `mod` work with whole numbers.
- Use `Currency` for money and `TryStrToInt` for user input.
- Put parentheses around each comparison that you join with `and` or `or`.
- Local variables of simple types are not set to zero.

### Questions

Question: What is the difference between StrToInt and TryStrToInt?
Answer: StrToInt raises an EConvertError when the text is not a number. TryStrToInt returns False and gives the number in a second parameter. For input that is often wrong, the second is clearer and cheaper than an exception.

Question: Why does if A > 0 and B > 0 then not compile?
Answer: The operator and binds tighter than the comparisons, so the compiler reads 0 and B first. Each comparison needs its own parentheses: if (A > 0) and (B > 0) then.

Question: Why should amounts of money not be stored in a Double?
Answer: Double stores binary fractions, and values such as 0.10 are only close. Sums differ from the exact value after many steps, and comparisons fail. Currency keeps four exact decimals as a whole number.

Question: What is the value of a local Integer variable before you assign it?
Answer: Any value, because it holds whatever was in that memory before. Only managed types such as strings start empty, and fields of objects and global variables start at zero. The compiler gives a warning that should be fixed.

## Procedures, functions and parameters
A **procedure** does something, and a **function** gives back a value. Both make a name for a piece of work, so that the code reads like a description. In Object Pascal, the way a parameter is passed is part of the heading, and it matters for both safety and speed.

### Four ways to pass a parameter

| Heading | The routine gets | Changes reach the caller |
|---|---|---|
| `X: Integer` | a copy | no |
| `const X: string` | the value, read-only | not allowed |
| `var X: Integer` | the caller's variable | yes |
| `out X: Integer` | the caller's variable, start value ignored | yes |

```pascal
program Params;

{$APPTYPE CONSOLE}

procedure Double1(N: Integer);
begin
  N := N * 2;
end;

procedure Double2(var N: Integer);
begin
  N := N * 2;
end;

function TryDivide(A, B: Integer; out Q: Integer): Boolean;
begin
  Result := B <> 0;
  if Result then
    Q := A div B
  else
    Q := 0;
end;

var
  X, Q: Integer;
begin
  X := 10;
  Double1(X);
  WriteLn(X);
  Double2(X);
  WriteLn(X);
  if TryDivide(X, 6, Q) then
    WriteLn('Quotient ', Q);
  WriteLn(TryDivide(X, 0, Q));
end.
```

Output:
```text
10
20
Quotient 3
FALSE
```

`Double1` changes only its copy. `Double2` works on the caller's variable, so you can only pass a variable to it, not `Double2(5)`. `out` tells the reader that the value comes back and that nothing useful goes in. The form "`Try...` returns a Boolean and gives the result in `out`" is common in Delphi libraries.

Use `const` for strings, records and interfaces that you only read. The compiler can then pass them without extra work, and it reports an error if you try to assign. For an object, `const` protects only the reference. You can still change the fields of the object, because an object variable is only a pointer to it.

### Results

Assign the value of a function to `Result`. This does not leave the function, unlike `return` in other languages. `Exit(Value)` sets the result and leaves at once.

```pascal
function FirstWord(const S: string): string;
var
  P: Integer;
begin
  P := Pos(' ', S);
  if P = 0 then
    Exit(S);
  Result := Copy(S, 1, P - 1);
end;
```

If one path assigns nothing, the result is undefined for simple types. The compiler warns about this.

### Default values and overloads

A parameter at the end can have a default: `procedure Log(const Text: string; Level: Integer = 1);`. The caller may leave it out. Several routines can share a name if their parameters differ. Each of them needs the word `overload`:

```pascal
function Area(Side: Integer): Integer; overload;
function Area(Width, Height: Integer): Integer; overload;
```

Use overloads when the routines do the same thing for different input. Do not use them for different things.

### Routines inside routines

A routine can have private helpers inside it, and they see its local variables:

```pascal
procedure PrintReport(const Lines: TArray<string>);
var
  Count: Integer;

  procedure PrintOne(const Line: string);
  begin
    Inc(Count);
    WriteLn(Count, ': ', Line);
  end;

var
  Line: string;
begin
  Count := 0;
  for Line in Lines do
    PrintOne(Line);
end;
```

This keeps a small helper next to its only user. If it grows, move it out.

### Declaring before using

The compiler reads a file from top to bottom. A routine must be known before the place of its call. In a unit, everything in the interface part is known. For two private routines that call each other, announce one with `forward`:

```pascal
function IsOdd(N: Integer): Boolean; forward;

function IsEven(N: Integer): Boolean;
begin
  if N = 0 then
    Result := True
  else
    Result := IsOdd(N - 1);
end;
```

### Routines as values

A variable can hold a routine. The type says which heading it must have:

```pascal
type
  TRule = function(Price: Integer): Boolean;

function CountIf(const Prices: array of Integer; Rule: TRule): Integer;
var
  P: Integer;
begin
  Result := 0;
  for P in Prices do
    if Rule(P) then
      Inc(Result);
end;
```

If `IsCheap` is a function with this heading, `CountIf([5, 80, 12], IsCheap)` counts the prices for which it gives `True`. `array of Integer` as a parameter is an **open array**: it accepts arrays of any length. A later lesson shows anonymous methods, which can be written directly in the call.

### Exercise

Write `procedure SplitName(const Full: string; out First, Last: string)`. For `'Asha Rao'` it gives `Asha` and `Rao`. For a text without a space, `Last` is empty.

### Solution

```pascal
procedure SplitName(const Full: string; out First, Last: string);
var
  P: Integer;
begin
  P := Pos(' ', Full);
  if P = 0 then
  begin
    First := Full;
    Last := '';
  end
  else
  begin
    First := Copy(Full, 1, P - 1);
    Last := Copy(Full, P + 1, Length(Full) - P);
  end;
end;
```

Both `out` parameters are set in both branches, so the caller never sees an old value.

### Key points

- A plain parameter is a copy, `const` is read-only, and `var` and `out` change the caller's variable.
- Assigning to `Result` does not leave the function, but `Exit(Value)` does.
- `const` on an object protects the reference, not the object's fields.
- A routine must be declared before it is used, or announced with `forward`.

### Questions

Question: What is the difference between var and out parameters?
Answer: Both refer to the caller's variable. A var parameter brings a value in and can take a new one back. An out parameter is only for giving a value back, and its value at the start must not be used. It makes the purpose clear to the reader.

Question: Why do Delphi developers write const for string parameters?
Answer: It says that the routine does not change the text, and the compiler enforces it. It also avoids work, because the reference count of the string need not be raised and lowered for the call.

Question: A function assigns to Result in the middle, and code after it still runs. Is that a bug in the compiler?
Answer: No. Result is just a variable that holds the return value, and the function goes on until its end. Use Exit or Exit(Value) to leave at once.

Question: Can a procedure with a const object parameter change that object?
Answer: Yes. The const covers only the reference, so the routine cannot make it point to another object. It can still set properties and call methods that change the object, because no copy of it was made.

## Enumerations, sets, arrays and records
Choosing the right type removes whole groups of errors. An order status is not a number, and an address is not five separate variables. Object Pascal has simple tools to say what you mean.

### Enumerations and sets

An **enumeration** is a type with a fixed list of names. A **set** can hold any selection from such a list.

```pascal
program Rights;

{$APPTYPE CONSOLE}

type
  TRight = (rtRead, rtWrite, rtDelete);
  TRights = set of TRight;

var
  Guest, Editor: TRights;
  R: TRight;
begin
  Guest := [rtRead];
  Editor := Guest + [rtWrite];
  WriteLn(rtDelete in Editor);
  WriteLn(Guest <= Editor);
  Editor := Editor - [rtRead];
  for R := Low(TRight) to High(TRight) do
    if R in Editor then
      WriteLn('Right number ', Ord(R));
end.
```

Output:
```text
FALSE
TRUE
Right number 1
```

`+` joins sets, `-` takes away, `*` gives the common part, `in` tests one element, and `<=` asks whether all elements are in the other set. `Ord` gives the position, which starts at 0. The short prefix `rt` is a habit that avoids name clashes. With `{$SCOPEDENUMS ON}` you write `TRight.Read` and need no prefix. A set can have at most 256 possible elements.

If you save an enumeration as a number in a file or a database, never insert a new name in the middle, because all later numbers move.

### Arrays

A **static array** has fixed bounds, and you choose the first index: `Week: array[1..7] of Integer`. A **dynamic array** gets its length at run time, and its first index is always 0:

```pascal
program Arrays;

{$APPTYPE CONSOLE}

var
  A, B: TArray<Integer>;
  I, Sum: Integer;
begin
  SetLength(A, 3);
  for I := 0 to High(A) do
    A[I] := (I + 1) * 10;
  B := A;
  B[0] := 99;
  WriteLn(A[0]);
  B := Copy(A);
  B[0] := 1;
  WriteLn(A[0]);
  A := A + [40, 50];
  Sum := 0;
  for I in A do
    Sum := Sum + I;
  WriteLn(Length(A), ' items, sum ', Sum);
end.
```

Output:
```text
99
99
5 items, sum 239
```

This example shows the trap. `B := A` does **not** copy a dynamic array. Both names refer to the same items, so a change through `B` is seen in `A`. `Copy(A)` makes a separate one. A static array is copied by an assignment.

`Low` and `High` give the first and last index, and `High(A)` of an empty array is -1, so the loop does not run. Without range checks, `A[3]` in an array of three reads foreign memory. In the Debug configuration, `{$R+}` turns this into an error.

### Records

A **record** groups fields into one value. It can also have methods:

```pascal
type
  TLine = record
    Name: string;
    Count: Integer;
    Price: Currency;
    function Total: Currency;
  end;

function TLine.Total: Currency;
begin
  Result := Count * Price;
end;
```

A record is a **value type**. `B := A` copies all fields, and no `Create` or `Free` is needed. A class is a **reference type**: `B := A` copies only the reference, and both variables show the same object.

| Point | Record | Class |
|---|---|---|
| Assignment | copies the fields | copies the reference |
| Memory | where the variable is | on the heap, must be freed |
| Inheritance | no | yes |
| Good for | small values: a point, an amount with a currency | things with an identity and a lifetime |

If a function returns a list of records, a line such as `List[0].Count := 5` may not compile, or changes only a copy. Take the record out, change it and put it back.

Records can define operators, so that `A + B` works for your own type, for example for an amount with a currency.

### Variant types

A `Variant` can hold values of different types and converts them at run time. It is needed for some database and automation code. Elsewhere it moves errors from the compiler to the user, so avoid it.

### Exercise

Model the opening days of a shop with an enumeration of days and a set. Write a function `IsOpen` for a day, and a constant for "Monday to Friday".

### Solution

```pascal
type
  TDay = (dMon, dTue, dWed, dThu, dFri, dSat, dSun);
  TDays = set of TDay;

const
  WorkDays: TDays = [dMon..dFri];

function IsOpen(Day: TDay; const OpenDays: TDays): Boolean;
begin
  Result := Day in OpenDays;
end;
```

`[dMon..dFri]` is a range in a set. With seven Boolean variables, the same model would need seven parameters.

### Key points

- Sets express "any of these" in one value, with `+`, `-`, `*`, `in` and `<=`.
- Assigning a dynamic array shares it, and `Copy` makes a separate one.
- A record is copied by assignment, and a class variable is a reference.
- Do not reorder an enumeration whose numbers are stored somewhere.

### Questions

Question: What does B := A do when both are dynamic arrays?
Answer: It copies the reference, so both variables show the same items, and a change through one is visible through the other. Calling Copy, or SetLength on one of them, makes it separate.

Question: When do you choose a record, and when a class?
Answer: A record fits a small value without identity, such as a point or a date range. It is copied and needs no freeing. A class fits things with a lifetime, inheritance or shared use, and its objects must be created and freed.

Question: What is a set in Object Pascal, and what is it good for?
Answer: A value that holds any selection from an enumeration or another small ordinal type. It replaces many Boolean flags, for example user rights or font styles, and has fast operators for union, difference and membership.

Question: Why is it dangerous to insert a new name in the middle of an enumeration?
Answer: The positions of all later names go up by one. Values that were stored as numbers in a file or database then mean something else. Add new names at the end, or store the names as text.
