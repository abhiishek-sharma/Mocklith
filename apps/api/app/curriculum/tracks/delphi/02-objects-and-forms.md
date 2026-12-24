---
title: Objects, files and forms
level: intermediate
---

## Classes and the life of an object
A form, a button, a database query, a list of customers: in Delphi all of these are objects. The language gives you classes with fields, methods and properties. What it does not give you is a garbage collector. You create normal objects, and you free them.

### A class

```pascal
type
  TAccount = class
  private
    FOwner: string;
    FBalance: Currency;
  public
    constructor Create(const AOwner: string);
    procedure Deposit(Amount: Currency);
    property Owner: string read FOwner;
    property Balance: Currency read FBalance;
  end;

constructor TAccount.Create(const AOwner: string);
begin
  inherited Create;
  FOwner := AOwner;
end;

procedure TAccount.Deposit(Amount: Currency);
begin
  FBalance := FBalance + Amount;
end;
```

By habit, types start with `T`, fields with `F`, and parameters that would clash with `A`. The class is declared in the interface part of a unit, and the methods are written in the implementation part with the class name in front. All fields are zero, empty or `nil` after creation, so `FBalance` needs no assignment.

| Visibility | Who can use it |
|---|---|
| `private` | everything in the same **unit** |
| `strict private` | only this class |
| `protected` | also classes that inherit |
| `public` | everyone |
| `published` | everyone, and the form designer sees it too |

That `private` is open to the whole unit surprises people. Use `strict private` to be sure.

### Properties

A **property** looks like a field from outside. Reading and writing can go to a field or call a method:

```pascal
property Count: Integer read FCount write SetCount;
property Balance: Currency read FBalance;
```

`Balance` has no `write`, so outside code can only read it. `SetCount` can check the value or redraw a control. You can begin with a field behind a property and add a method later, without changing the callers.

### Create and Free

A class variable is a **reference**. Declaring it does not make an object.

```pascal
program Lifetime;

{$APPTYPE CONSOLE}

type
  TLog = class
  public
    destructor Destroy; override;
    procedure Add(const Text: string);
  end;

destructor TLog.Destroy;
begin
  WriteLn('freed');
  inherited;
end;

procedure TLog.Add(const Text: string);
begin
  WriteLn(Text);
end;

var
  Log: TLog;
begin
  Log := TLog.Create;
  try
    Log.Add('saved');
  finally
    Log.Free;
  end;
  WriteLn('end');
end.
```

Output:
```text
saved
freed
end
```

`TLog.Create` makes the object. The part after `finally` always runs, also when `Add` raises an error or the code leaves with `Exit`. `Free` calls the destructor `Destroy`, where the class cleans up what it owns. Always write `override` at `Destroy`. Without it, `Free` does not call your destructor, and what it should free is lost. `Destroy` ends with `inherited`, so that the parent cleans up too.

Two details are asked often:

- **`Create` stands before `try`.** If it stood inside and failed, the variable would hold no valid object, and `Free` would work on a random address.
- **`Free` does not set the variable to `nil`.** It still holds the old address. Using it now is an error that may work by chance and crash later. If the variable lives on, call `FreeAndNil(Log)`. `Free` on a variable that is `nil` does nothing and is safe.

When you need two objects, set the second to `nil` first, or nest two `try` blocks:

```pascal
Source := nil;
Target := nil;
try
  Source := TStringList.Create;
  Target := TStringList.Create;
  Target.Assign(Source);
finally
  Target.Free;
  Source.Free;
end;
```

### Who owns the object?

For each object, one place is responsible for freeing it. A class that creates helpers in its constructor frees them in its destructor. A list can own its items. A form owns its buttons. A function that returns a new object hands this duty to the caller, so its name should show it, as in `CreateReport`. Write the rule down when it is not obvious, since most leaks and double frees come from two parts of the code that disagree about it.

### When a constructor fails

If a constructor raises an error, Delphi calls the destructor by itself, and the caller gets no object. So a destructor may run on an object that is only half built. Fields that were not set yet are `nil`, and `Free` handles that. Other work in the destructor must check for `nil`.

### Exercise

Write the class `TTeam` that owns a `TStringList` of names. It has `Add(const Name: string)` and a read-only property `Count`.

### Solution

```pascal
type
  TTeam = class
  private
    FNames: TStringList;
    function GetCount: Integer;
  public
    constructor Create;
    destructor Destroy; override;
    procedure Add(const Name: string);
    property Count: Integer read GetCount;
  end;

constructor TTeam.Create;
begin
  inherited Create;
  FNames := TStringList.Create;
end;

destructor TTeam.Destroy;
begin
  FNames.Free;
  inherited;
end;

procedure TTeam.Add(const Name: string);
begin
  FNames.Add(Name);
end;

function TTeam.GetCount: Integer;
begin
  Result := FNames.Count;
end;
```

The list is created and freed by the same class. Outside code never sees it, so nobody else can free it.

### Key points

- Declaring a class variable creates no object, and normal objects are freed by hand.
- Put `Create` before `try` and `Free` in `finally`.
- Mark `Destroy` with `override`, and call `inherited` at its end.
- Every object needs exactly one owner that frees it.

### Questions

Question: Why does Create stand before the try block and not inside it?
Answer: If Create fails inside the block, the local variable was never set, but finally still calls Free on it. That works on a random address. With Create before try, the block is entered only with a valid object.

Question: What is the difference between Free, Destroy and FreeAndNil?
Answer: Destroy is the destructor. Free checks for nil and then calls Destroy, so you always call Free. FreeAndNil also sets the variable to nil, which helps when the variable can be used again later.

Question: Your class has a destructor, but it is never called. What did you forget?
Answer: Probably the word override. Free calls the virtual method Destroy of TObject, and a destructor without override only hides it. The compiler gives a warning about this.

Question: Who can access a private field in Delphi?
Answer: All code in the same unit, also other classes there. With strict private, only the class itself can. This is a difference from many other languages.

Question: Is there garbage collection in Delphi?
Answer: Not for normal objects. Strings, dynamic arrays and interfaces are counted and released by the compiler's code. Objects are freed by their owner with Free, or by a component or list that owns them.

## Inheritance and virtual methods
A shop has receipts, invoices and delivery notes. They share a number, a date and a customer, and they print differently. With inheritance, the shared part is written once, and code that handles documents does not need to know each kind.

### Inheriting and overriding

```pascal
program Documents;

{$APPTYPE CONSOLE}

type
  TDocument = class
    Number: Integer;
    constructor Create; virtual;
    function Title: string; virtual; abstract;
    procedure Print; virtual;
  end;

  TInvoice = class(TDocument)
    function Title: string; override;
    procedure Print; override;
  end;

  TReceipt = class(TDocument)
    function Title: string; override;
  end;

constructor TDocument.Create;
begin
  inherited Create;
  Number := 17;
end;

procedure TDocument.Print;
begin
  WriteLn(Title, ' ', Number);
end;

function TInvoice.Title: string;
begin
  Result := 'Invoice';
end;

procedure TInvoice.Print;
begin
  inherited;
  WriteLn('Pay within 30 days');
end;

function TReceipt.Title: string;
begin
  Result := 'Receipt';
end;

procedure PrintAndFree(Doc: TDocument);
begin
  Doc.Print;
  Doc.Free;
end;

begin
  PrintAndFree(TInvoice.Create);
  PrintAndFree(TReceipt.Create);
end.
```

Output:
```text
Invoice 17
Pay within 30 days
Receipt 17
```

`class(TDocument)` names the parent. A class without one inherits from `TObject`. `PrintAndFree` knows only `TDocument`, and still each object prints in its own way. This is **polymorphism**. (A real program would put `Free` into `finally`, as you learned.)

- `virtual` in the parent allows children to replace a method.
- `override` in the child replaces it.
- `abstract` says that the parent has no code for it. Calling an abstract method raises `EAbstractError`. The compiler warns when you create an object of a class that still has abstract methods.
- `inherited;` calls the parent's version with the same arguments.

### What happens without override

If you write a method with the same name and no `override`, it **hides** the parent's method. Then the type of the variable decides, not the type of the object. A variable of type `TDocument` calls the parent's version, even if the object is an invoice. The compiler warns that the method hides a virtual method. Usually you forgot `override`. If hiding is really meant, write `reintroduce`.

> `virtual` and `dynamic` do the same thing for you. `virtual` is faster to call, and `dynamic` uses a little less memory in classes with very many descendants. Use `virtual`.

### Virtual constructors and class references

A variable can also hold a class itself. Then the program can decide at run time which kind of object it creates:

```pascal
type
  TDocumentClass = class of TDocument;

function NewDocument(Kind: TDocumentClass; Number: Integer): TDocument;
begin
  Result := Kind.Create;
  Result.Number := Number;
end;
```

`NewDocument(TReceipt, 5)` makes a receipt. This is why `Create` is `virtual` in the example. A child that needs its own constructor marks it with `override`. Without that, the parent's version runs here. The form designer works like this: `TComponent` has a virtual constructor, and Delphi creates every component by its class.

### Asking for the type

```pascal
if Sender is TButton then
  (Sender as TButton).Enabled := False;
```

`is` tests whether the object is of this class or a child of it. `as` converts and raises `EInvalidCast` when it does not fit. After a successful `is`, a direct cast `TButton(Sender)` is fine too. A direct cast without a test checks nothing, and with a wrong class it reads foreign memory.

A long chain of `if X is TInvoice ... else if X is TReceipt` is a sign that a virtual method is missing.

### Class methods and helpers

A **class method** belongs to the class and needs no object: `class function Parse(const S: string): TInvoice;`. A **class helper** adds methods to an existing class without inheriting from it. It is handy for small extensions, but only one helper for a class is active in a unit, so do not build a design on it.

### Inherit or contain?

Inherit only if the child can be used everywhere the parent is expected. A customer list is not a `TStringList`. It **has** one. If you inherit, everybody can call `Clear` or `Sort` on it from outside. Keep the list as a private field, and offer only what makes sense.

### Exercise

Add a class `TReminder`, a document that prints like an invoice and then a line `Second notice` when its `Level` is 2 or higher. Which class do you choose as parent, and what do you override?

### Solution

```pascal
type
  TReminder = class(TInvoice)
  private
    FLevel: Integer;
  public
    property Level: Integer read FLevel write FLevel;
    procedure Print; override;
  end;

procedure TReminder.Print;
begin
  inherited;
  if FLevel >= 2 then
    WriteLn('Second notice');
end;
```

`TInvoice` is the parent, because a reminder is an invoice with more text. `inherited` prints both of its lines first. `PrintAndFree` works with it unchanged.

### Key points

- `virtual` and `override` make the type of the object decide which method runs.
- A method with the same name but without `override` only hides the old one.
- Test with `is`, convert with `as`, and avoid casts without a test.
- Keep a list as a private field, and do not inherit from it only to get its methods.

### Questions

Question: What is the difference between override and reintroduce?
Answer: Override replaces a virtual method, so a call through a parent variable runs the new code. Reintroduce hides the parent's method on purpose, so the declared type of the variable decides which one runs. It only turns off the compiler's warning.

Question: What does abstract mean for a method?
Answer: The class gives only the heading, and children must provide the code. Calling it on an object whose class did not provide it raises EAbstractError. The compiler warns when such an object is created.

Question: When do you use is and as?
Answer: Is tests whether an object belongs to a class or its descendants. As converts and raises an exception when it does not fit. They are common in event handlers, where Sender has the general type TObject.

Question: Why is a virtual constructor useful in Delphi?
Answer: With a class reference, the program creates an object of a class that is chosen at run time. Only a virtual constructor makes sure that the constructor of that class runs. The loading of forms and components is built on this.

## Errors with try, except and finally
Files are missing, networks fail, and users type letters into number fields. Delphi reports such problems with **exceptions**. An exception is an object. When it is raised, normal execution stops, and control goes up through the callers until something handles it.

### Two different blocks

- `try ... finally ... end` is for **cleaning up**. The last part runs in every case. The exception goes on afterwards.
- `try ... except ... end` is for **handling**. The last part runs only when an exception came. The exception ends there.

They cannot be mixed in one block, so you nest them:

```pascal
program Errors;

{$APPTYPE CONSOLE}

uses
  SysUtils;

type
  EStockError = class(Exception);

procedure TakeOut(Stock, Count: Integer);
begin
  if Count > Stock then
    raise EStockError.CreateFmt('Only %d left', [Stock]);
  WriteLn('Taken ', Count);
end;

procedure Order(Count: Integer);
begin
  try
    try
      TakeOut(5, Count);
    finally
      WriteLn('Counter closed');
    end;
  except
    on E: EStockError do
      WriteLn('Order failed: ', E.Message);
  end;
end;

begin
  Order(3);
  Order(8);
end.
```

Output:
```text
Taken 3
Counter closed
Counter closed
Order failed: Only 5 left
```

`raise` throws the exception, and Delphi frees the object after it was handled. Classes of exceptions start with `E`. `on E: EStockError do` handles this class and its children only. Others pass through. You can list several `on` lines, and the first that fits is used, so put the special classes before the general ones.

### Which exceptions to expect

| Class | Raised when |
|---|---|
| `EConvertError` | a text is no number or date |
| `EAccessViolation` | the program used an invalid address, often `nil` or a freed object |
| `EFOpenError` | a file cannot be opened |
| `EDivByZero`, `EZeroDivide` | division by zero, whole or floating point |
| `ERangeError` | an index or value is out of range, with range checks on |
| `EListError`, `EArgumentException` | a wrong index or argument for a library class |
| `EOutOfMemory` | no memory is left |

An access violation is always a bug in the program. The message shows two addresses. If the address that was read is near zero, such as `00000010`, an object variable was `nil`.

### Rules that keep programs healthy

**Handle only what you can handle.** This block is the worst line in many old programs:

```pascal
try
  SaveOrder;
except
end;
```

The order is not saved, the user is not told, and no log exists. If you cannot do anything useful, do not catch. In a VCL program, an exception that nobody handles is shown in a message box by the application, and the program goes on.

**Catch at the border.** Good places are an event handler, the main loop of a service, or a thread. Deep inside the code, use `finally`.

**Pass it on.** To log and still let the caller know, write `raise;` without an object inside the `except` part. This raises the same exception again:

```pascal
except
  on E: Exception do
  begin
    LogError('SaveOrder', E.ClassName + ': ' + E.Message);
    raise;
  end;
end;
```

`raise E;` would be wrong here, because the object would be freed twice. To add information, raise a new exception with `Exception.RaiseOuterException`, which keeps the first one in `InnerException`.

**Do not use exceptions for normal cases.** A user who types a wrong number is normal, so use `TryStrToInt`. In a loop, exceptions are also slow. `Abort` raises a silent exception, which stops the current action without a message.

### Checking your assumptions

`Assert(Count >= 0, 'Count must not be negative');` stops with a message when the condition is false. Assertions can be turned off in the Release configuration, so never put needed work inside one.

### Finding the place of an error

The debugger stops where an exception is raised. In the field, there is no debugger. Write a global handler with `Application.OnException` that logs the class, the message, the version and the user's action. Tools that add a call stack to the log need the **map file**, which the linker creates when you ask for a detailed one. Keep it for every version that you ship.

### Exercise

`LoadSettings` reads a file into a `TStringList` and returns it. If the file is missing, it should return an empty list. Every other error should reach the caller, and no list may leak. Write it.

### Solution

```pascal
function LoadSettings(const FileName: string): TStringList;
begin
  Result := TStringList.Create;
  try
    if FileExists(FileName) then
      Result.LoadFromFile(FileName);
  except
    Result.Free;
    raise;
  end;
end;
```

A missing file is normal, so it is tested and not caught. `except` and not `finally` is right here, because in the good case the caller takes over the list. After a failure, the list is freed, and the same exception goes on.

### Key points

- `finally` cleans up and lets the exception go on, while `except` handles it.
- Catch specific classes, at a place that can react.
- Use `raise;` to pass an exception on, never `raise E;`.
- An empty `except` block hides errors and damages data.

### Questions

Question: What is the difference between try except and try finally?
Answer: Finally runs always and is used to free resources. The exception continues after it. Except runs only after an exception and ends it, unless you raise it again. Often finally stands inside and except outside.

Question: Why is an empty except block harmful?
Answer: It hides every error, also access violations and lost connections. The program continues with wrong data, and nobody can find the cause later. At least log the error and raise it again.

Question: What does an access violation at address 00000014 tell you?
Answer: The program used a field or method of an object through a variable that is nil. The small number is the distance of the field from the start of the object. I look for an object that was not created or was already set to nil.

Question: Why must you write raise and not raise E to pass an exception on?
Answer: The plain raise continues the current exception. With raise E, Delphi would treat the object as a new exception and free it twice, once at the end of this block and once in the next handler. The place of the first error is also lost.

## Interfaces and reference counting
A class can inherit from only one parent. An **interface** describes what an object can do, without saying what it is. Different classes can offer it, and code that uses it does not depend on any of them. In Delphi, interfaces have a second effect that surprises newcomers: they manage the lifetime of the object.

### Declaring and implementing

```pascal
program Greeters;

{$APPTYPE CONSOLE}

type
  IGreeter = interface
    ['{8B2C1F3E-4D5A-4E6B-9C7D-0A1B2C3D4E5F}']
    procedure Greet(const Name: string);
  end;

  TPoliteGreeter = class(TInterfacedObject, IGreeter)
  public
    destructor Destroy; override;
    procedure Greet(const Name: string);
  end;

destructor TPoliteGreeter.Destroy;
begin
  WriteLn('freed');
  inherited;
end;

procedure TPoliteGreeter.Greet(const Name: string);
begin
  WriteLn('Good morning, ', Name);
end;

procedure Welcome;
var
  First, Second: IGreeter;
begin
  First := TPoliteGreeter.Create;
  Second := First;
  First := nil;
  Second.Greet('Asha');
end;

begin
  Welcome;
  WriteLn('after Welcome');
end.
```

Output:
```text
Good morning, Asha
freed
after Welcome
```

The names of interfaces start with `I`. The strange line in brackets is a **GUID**, a unique id that the IDE creates with Ctrl+Shift+G. It is needed when you ask at run time whether an object supports the interface.

### How the counting works

`TInterfacedObject` has a counter. Each **interface variable** that points to the object adds one. When a variable is set to something else, set to `nil` or goes out of scope, one is taken away. At zero, the object frees itself. In the example, `First := nil` leaves one reference, and the end of `Welcome` removes the last. There is no `Free` and no `try ... finally`.

### The dangerous mix

Only interface variables count. Class variables do not.

```pascal
var
  Greeter: TPoliteGreeter;        // a class variable
begin
  Greeter := TPoliteGreeter.Create;
  UseGreeter(Greeter);            // has a parameter of type IGreeter
  Greeter.Greet('Ben');           // the object may be gone here
end;
```

The call makes a temporary interface reference. The counter goes to 1, and back to 0 at the end of the call, so the object is freed while `Greeter` still points to it. The rule is: hold an object **either** by class variables and free it, **or** by interface variables and never free it. Choose one when you create it.

Components such as forms also can implement interfaces, but `TComponent` does not free itself by counting. There, the owner rules as usual.

### Circles

If A holds an interface to B, and B holds one to A, both counters stay at 1 forever, and both leak. Mark the reference back as `[weak]`:

```pascal
type
  TChild = class(TInterfacedObject, IChild)
  private
    [weak] FParent: IParent;
  end;
```

A weak reference does not count, and it becomes `nil` when the object is freed.

### Asking for another interface

```pascal
var
  Exporter: IExporter;
begin
  if Supports(Doc, IExporter, Exporter) then
    Exporter.ExportTo('out.csv');
end;
```

`Supports` returns `False` when the object does not offer the interface. `Doc as IExporter` raises an exception in that case.

### What interfaces are good for

The biggest gain is in design. A class that sends reminders should not create its mail component by itself. It gets something that can send:

```pascal
type
  IMailSender = interface
    procedure Send(const Address, Text: string);
  end;

  TReminderService = class
  private
    FMail: IMailSender;
  public
    constructor Create(const AMail: IMailSender);
  end;
```

In production, the object that you pass talks to a mail server. In a test, it only remembers what it should send. This is called **dependency injection**, and it needs no framework. It is often the first step to make old Delphi code testable.

### Exercise

A colleague gets an access violation at the second line and asks for help. `Repo` is of the class type `TRepository`, which inherits from `TInterfacedObject`, and `LoadAll` takes an `IRepository`.

```pascal
LoadAll(Repo);
ShowMessage(Repo.LastName);
```

Explain, and give the smallest fix.

### Solution

`Repo` is a class variable, so the counter was 0. `LoadAll` raised it to 1 and lowered it to 0 again at the end, and the object freed itself. The fix is to declare the variable as `Repo: IRepository` and to add `LastName` to the interface, or to keep the last name before the call. Freeing `Repo` by hand must then also be removed, if it exists.

### Key points

- An interface lists abilities, and any class can offer it.
- With `TInterfacedObject`, the last interface reference frees the object.
- Never mix class variables and interface variables for one counted object.
- Break circles with `[weak]`.

### Questions

Question: Why is it dangerous to hold one object in a class variable and in an interface variable?
Answer: Only the interface variable is counted. When the last interface reference disappears, the object is freed, and the class variable points to memory that is no longer valid. The error can show up much later at another place.

Question: How do two objects with interfaces to each other cause a memory leak?
Answer: Each keeps the other's counter at one, so neither reaches zero, even when nobody else uses them. Mark one direction as weak, usually the reference from the child to its parent.

Question: What is the GUID in an interface declaration for?
Answer: It identifies the interface at run time. Supports and the operator as need it to ask an object for that interface. For plain compile-time use, it is not required, but it is good to have one.

Question: How do interfaces help with testing?
Answer: A class receives its helpers as interfaces and does not create them. A test passes a simple object that records calls or returns fixed data, so no database and no mail server is needed.

## Lists, generics and anonymous methods
Almost every program keeps lists of things. Old Delphi code used `TList`, which stores plain pointers, so each access needed a cast. Since Delphi 2009, **generics** give lists that know the type of their items.

### Typed lists

`TList<Integer>` is a list for whole numbers only. The type in angle brackets is a **type parameter**. The unit is `System.Generics.Collections`.

```pascal
program Lists;

{$APPTYPE CONSOLE}

uses
  Generics.Collections;

var
  Prices: TList<Integer>;
  Stock: TDictionary<string, Integer>;
  P, Sum, Count: Integer;
begin
  Prices := TList<Integer>.Create;
  Stock := TDictionary<string, Integer>.Create;
  try
    Prices.AddRange([30, 10, 20]);
    Prices.Sort;
    Sum := 0;
    for P in Prices do
      Sum := Sum + P;
    WriteLn(Prices[0], ' ', Sum);

    Stock.Add('tea', 5);
    Stock.AddOrSetValue('tea', 7);
    if Stock.TryGetValue('tea', Count) then
      WriteLn('tea ', Count);
    WriteLn(Stock.ContainsKey('milk'));
  finally
    Stock.Free;
    Prices.Free;
  end;
end.
```

Output:
```text
10 60
tea 7
FALSE
```

A list is itself an object, so it must be freed. `Stock.Add` raises an exception when the key exists, and `Stock['milk']` does when it does not. `TryGetValue` is the safe way to read. A dictionary has no useful order.

| Class | Use |
|---|---|
| `TList<T>` | items in order, with an index |
| `TObjectList<T>` | a list that **owns** its objects and frees them |
| `TDictionary<K, V>` | find a value by a key |
| `TObjectDictionary<K, V>` | the same, and it can own keys or values |
| `TQueue<T>`, `TStack<T>` | first in, first out; last in, first out |
| `TStringList` | text lines, with loading, saving, sorting and `Name=Value` pairs |

### Lists that own objects

`TList<TCustomer>` frees only itself, not the customers. `TObjectList<TCustomer>.Create` frees each customer when it is removed or when the list is freed. If the same object is in two lists, only one of them may own it: `TObjectList<TCustomer>.Create(False)` makes one that does not.

Deleting while you loop needs care. After `Delete(I)`, the next item moves to position `I`, and a loop that counts up skips it. Go backwards:

```pascal
for I := Customers.Count - 1 downto 0 do
  if not Customers[I].Active then
    Customers.Delete(I);
```

### Your own generic types

```pascal
type
  TPair<A, B> = record
    First: A;
    Second: B;
  end;

  TRepository<T: class, constructor> = class
    function CreateNew: T;
  end;

function TRepository<T>.CreateNew: T;
begin
  Result := T.Create;
end;
```

The part after the colon is a **constraint**. `class` allows only classes, and `constructor` requires a constructor without parameters, so `T.Create` compiles. A constraint can also name a parent class or an interface.

### Anonymous methods

An **anonymous method** is a routine without a name, written where it is needed. Its type begins with `reference to`:

```pascal
program Filters;

{$APPTYPE CONSOLE}

uses
  SysUtils;

function CountWhere(const A: array of Integer;
  Test: TFunc<Integer, Boolean>): Integer;
var
  X: Integer;
begin
  Result := 0;
  for X in A do
    if Test(X) then
      Inc(Result);
end;

procedure Show(Limit: Integer);
var
  Found: Integer;
begin
  Found := CountWhere([5, 25, 40],
    function(X: Integer): Boolean
    begin
      Result := X > Limit;
    end);
  WriteLn(Found);
end;

begin
  Show(20);
end.
```

Output:
```text
2
```

`TFunc<Integer, Boolean>` is a ready type for a function with one `Integer` and a `Boolean` result. `TProc` is one without a result. The anonymous method uses `Limit` from outside. This is called **capturing**. It captures the variable and not its value, so a later change of `Limit` is seen. If you create several of them in a loop and each uses the loop counter, they all share one variable and see its last value. Pass the value through a helper function in that case.

A list is sorted by your own rule with a comparer:

```pascal
Customers.Sort(TComparer<TCustomer>.Construct(
  function(const L, R: TCustomer): Integer
  begin
    Result := CompareText(L.Name, R.Name);
  end));
```

The function returns a negative number, zero or a positive number. `TComparer` is in `System.Generics.Defaults`.

### Exercise

A text list holds words. Count how often each word occurs with a dictionary, and show the count of `tea` for the words `tea, milk, tea`.

### Solution

```pascal
program WordCount;

{$APPTYPE CONSOLE}

uses
  Generics.Collections;

var
  Counts: TDictionary<string, Integer>;
  W: string;
  N: Integer;
begin
  Counts := TDictionary<string, Integer>.Create;
  try
    for W in TArray<string>.Create('tea', 'milk', 'tea') do
    begin
      if not Counts.TryGetValue(W, N) then
        N := 0;
      Counts.AddOrSetValue(W, N + 1);
    end;
    WriteLn(Counts['tea']);
  finally
    Counts.Free;
  end;
end.
```

Output:
```text
2
```

`TArray<string>.Create(...)` builds a dynamic array from the listed values.

### Key points

- `TList<T>` keeps the type of its items, so no casts are needed.
- `TObjectList<T>` frees its objects, and `TList<T>` does not.
- Loop backwards when you delete items by index.
- An anonymous method captures variables, not their values at that moment.

### Questions

Question: What is the difference between TList<TCustomer> and TObjectList<TCustomer>?
Answer: Both hold references to customers. TObjectList owns them by default and frees each one when it is deleted or when the list is freed. With TList, you must free the objects yourself.

Question: Why do you loop backwards when you delete from a list?
Answer: Deleting an item moves all later items down by one. A loop that counts up then skips the item that moved into the free place, and may run past the end. Going from the last to the first avoids both.

Question: What does capturing a variable mean in an anonymous method?
Answer: The method keeps access to the variable of the surrounding routine, even after that routine has ended. It sees later changes of it, because the variable is captured and not a copy of its value.

Question: What is a generic constraint?
Answer: A condition for the type parameter, such as class, constructor, record, a base class or an interface. The compiler checks it at the place of use, and inside the generic code you may then use what the constraint promises.

## Strings, files and streams
Programs read settings, import lists from customers and write exports. Delphi has three levels for this work: whole files in one call, line by line, and raw bytes. Choose by the size and the kind of the data.

### Whole files

For small text files, a string list or the class `TFile` from `System.IOUtils` is enough:

```pascal
uses
  System.SysUtils, System.IOUtils, System.Classes;

procedure AddLine(const FileName, Line: string);
var
  Lines: TStringList;
begin
  Lines := TStringList.Create;
  try
    if FileExists(FileName) then
      Lines.LoadFromFile(FileName, TEncoding.UTF8);
    Lines.Add(Line);
    Lines.SaveToFile(FileName, TEncoding.UTF8);
  finally
    Lines.Free;
  end;
end;
```

`TFile.ReadAllText(Name, TEncoding.UTF8)` returns the whole content as one string. Always name the **encoding**. Without it, the library uses the code page of the computer or looks for a mark at the start of the file, so letters such as an e with an accent look right on your machine and wrong on another.

Build paths with `TPath.Combine(Folder, 'orders.csv')`. Do not write into the folder of the program, because normal users have no right to change it. `TPath.GetHomePath` and similar functions give folders that belong to the user.

### TStringList as a tool

`TStringList` can do more than hold lines:

```pascal
program Settings;

{$APPTYPE CONSOLE}

uses
  Classes, SysUtils;

var
  L: TStringList;
begin
  L := TStringList.Create;
  try
    L.Add('port=8080');
    L.Add('host=localhost');
    WriteLn(L.Values['host'], ':', L.Values['port']);
    L.Values['port'] := '9000';
    WriteLn(L[0]);

    L.Clear;
    L.Delimiter := ';';
    L.StrictDelimiter := True;
    L.DelimitedText := 'green tea;250;yes';
    WriteLn(L.Count, ' ', L[0]);
  finally
    L.Free;
  end;
end.
```

Output:
```text
localhost:8080
port=9000
3 green tea
```

`Values` reads and writes `Name=Value` lines. `DelimitedText` splits a line. Without `StrictDelimiter := True`, spaces also split, a well-known surprise: `green tea` would become two items.

A list with `Sorted := True` finds items with a binary search and can refuse duplicates with `Duplicates := dupIgnore`.

### Big text files, line by line

Loading a file of 2 GB into a list needs far more memory than that. Read it with a `TStreamReader`:

```pascal
var
  Reader: TStreamReader;
  Line: string;
begin
  Reader := TStreamReader.Create('big.log', TEncoding.UTF8);
  try
    while not Reader.EndOfStream do
    begin
      Line := Reader.ReadLine;
      if Line.Contains('ERROR') then
        Inc(Errors);
    end;
  finally
    Reader.Free;
  end;
end;
```

Old code uses `AssignFile`, `Reset`, `ReadLn(F, Line)` and `CloseFile`. It still works, but it knows nothing about UTF-8 unless you set a code page.

### Streams

A **stream** is a series of bytes with a position. `TFileStream` works on a file, `TMemoryStream` in memory, and `TStringStream` on a text. They share the methods of `TStream`, so a routine that takes a `TStream` works with all of them, also with a field of a database or a network connection.

```pascal
procedure SaveHeader(Target: TStream; Version: Integer);
var
  Mark: TBytes;
begin
  Mark := TEncoding.ASCII.GetBytes('SHOP');
  Target.WriteBuffer(Mark[0], Length(Mark));
  Target.WriteBuffer(Version, SizeOf(Version));
end;
```

`WriteBuffer` and `ReadBuffer` raise an exception if not all bytes could be handled. `Write` and `Read` only return the number, and people forget to look at it. After writing to a memory stream, set `Stream.Position := 0` before you read it, otherwise you read nothing.

When you open a file, say what others may do meanwhile: `TFileStream.Create(Name, fmOpenRead or fmShareDenyWrite)` allows other readers.

### Many small additions

Joining text in a loop with `S := S + Part` copies the text again and again when it is long. `TStringBuilder` collects parts in a growing buffer: `Builder.Append(Part)`, and at the end `Builder.ToString`. For a few pieces, the plain `+` is fine and clearer.

### JSON and the like

`System.JSON` reads and writes JSON. `TJSONObject.ParseJSONValue(Text)` returns an object that you must free, and `nil` for invalid text. For XML there is `TXMLDocument`, and for old settings files `TIniFile`.

### Exercise

A customer sends a list as `name;amount` lines. Describe how you import 5 million lines, and what you check for each line.

### Solution

Read with `TStreamReader` and a fixed encoding, one line at a time, so memory stays small. Split the line at the semicolon and check that there are exactly two parts. Convert the amount with `TryStrToFloat` or `TryStrToCurr` and fixed format settings, because the decimal sign must not depend on the computer. Count good and bad lines, write bad ones with their line number to a file, and store the good ones in the database in groups within a transaction.

### Key points

- Name the encoding each time you read or write text.
- Load small files at once, and read big ones line by line with `TStreamReader`.
- Set `StrictDelimiter := True` before you use `DelimitedText`.
- Write routines for `TStream`, so they work with files, memory and databases.

### Questions

Question: Why does an imported file show wrong letters on one computer and right ones on another?
Answer: The program reads the text without naming an encoding, so the default code page of each computer is used. Pass TEncoding.UTF8 or the encoding that the sender really uses.

Question: What does StrictDelimiter do?
Answer: With False, DelimitedText treats spaces and control characters as separators too. With True, only the chosen delimiter splits the text. For data with spaces in the values, it must be True.

Question: You wrote data to a TMemoryStream, and reading it back gives nothing. Why?
Answer: The position is at the end after writing. Set Position to 0 before you read or copy it.

Question: What is the advantage of a parameter of type TStream over a file name?
Answer: The routine then works with a file, with memory, with a database field or with a network stream. A test can use a memory stream and needs no files.

## Forms, components and events
Most people meet Delphi through its form designer. You place a button on a window, set its caption, double-click it and write what happens. This is quick. The skill lies in keeping the code readable when the window has forty controls.

### What a form is

A **form** is a class that inherits from `TForm`. It lives in two files. The `.pas` file holds the class and your code. The `.dfm` file holds what you did in the designer:

```text
object OrderForm: TOrderForm
  Caption = 'Orders'
  object SaveButton: TButton
    Left = 24
    Top = 16
    Caption = 'Save'
    OnClick = SaveButtonClick
  end
end
```

When the form is created, Delphi reads this description, creates each component and sets its published properties. So the class has fields for the components, but no code that creates them. The `.dfm` is text, and changes in it belong in code reviews too.

There are two libraries for windows. The **VCL** wraps the normal Windows controls and is the choice for Windows programs. **FireMonkey** (FMX) draws its own controls and also runs on macOS, iOS and Android. A project uses one of them.

### Events

An **event** is a property that holds a method. The type of a click event is:

```pascal
type
  TNotifyEvent = procedure(Sender: TObject) of object;
```

`of object` means that the value holds two things, the address of a method and the object it belongs to. So the button can call a method of the form without knowing the form. `Sender` tells who raised the event, and one handler can serve several buttons.

Your own classes can offer events too:

```pascal
type
  TStock = class
  private
    FCount: Integer;
    FOnLow: TNotifyEvent;
    procedure SetCount(Value: Integer);
  public
    property Count: Integer read FCount write SetCount;
    property OnLow: TNotifyEvent read FOnLow write FOnLow;
  end;

procedure TStock.SetCount(Value: Integer);
begin
  FCount := Value;
  if (FCount < 5) and Assigned(FOnLow) then
    FOnLow(Self);
end;
```

`Assigned` checks that somebody has set a handler. Without this test, the call would end in an access violation.

### The life of a form

| Event | Use it for |
|---|---|
| `OnCreate` | create helpers, set start values, once |
| `OnShow` | load data each time the form appears |
| `OnCloseQuery` | ask "save changes?", and stop the closing |
| `OnClose` | decide what closing means |
| `OnDestroy` | free what `OnCreate` made |

`Form.ShowModal` shows a window and waits until it is closed. It returns a **modal result** such as `mrOk`. A dialog is typically used like this:

```pascal
Dialog := TCustomerDialog.Create(nil);
try
  Dialog.CustomerName := Current.Name;
  if Dialog.ShowModal = mrOk then
    Current.Name := Dialog.CustomerName;
finally
  Dialog.Free;
end;
```

`Form.Show` shows a window and goes on at once. Closing it only hides it by default. Set `Action := caFree` in `OnClose` if it should be freed.

### Owner and parent

Each component can have an **Owner**, given in the constructor. The owner frees it. So `TButton.Create(Self)` inside a form needs no `Free`. The **Parent** is something else: the control on which it is shown. A button that you create in code is invisible until you set `Parent`.

### One thread for the screen

A window works through a queue of messages: clicks, keys, "please redraw". While your handler runs, no other message is handled. A handler that needs ten seconds freezes the window. Move long work to a thread, which a later lesson explains. `Application.ProcessMessages` in a loop looks like an easy fix, but the user can then click the same button again in the middle of the work.

### Keeping forms thin

Many old programs have all their rules in `Button1Click`. Nobody can test them or use them in a second window. A better handler collects the input, calls a class, and shows the result:

```pascal
procedure TOrderForm.SaveButtonClick(Sender: TObject);
begin
  FOrders.Save(CustomerEdit.Text, StrToInt(CountEdit.Text));
  StatusLabel.Caption := 'Saved';
end;
```

`FOrders` is a normal class in its own unit, without any forms. Give components names that say what they are, and use an `TActionList` when a menu item, a button and a key do the same thing. Avoid the global form variables such as `OrderForm` that the IDE creates. With them, a form can exist only once.

### Exercise

A form creates a `TTimer` with `TTimer.Create(nil)` in `OnCreate`, and a second one with `TTimer.Create(Self)`. Which one must be freed by your code, and what happens if you free the other one too?

### Solution

The first has no owner, so `OnDestroy` must call its `Free`, or it leaks and may even fire after the form is gone. The second belongs to the form and is freed with it. Freeing it yourself is allowed: it tells its owner, which then removes it from its list, so it is not freed twice.

### Key points

- A form is a class plus a `.dfm` file that describes its components.
- An event holds a method and its object, and must be tested with `Assigned` before the call.
- The Owner frees a component, and the Parent shows it.
- Keep rules in classes without forms, and keep event handlers short.

### Questions

Question: What is the difference between Owner and Parent?
Answer: The owner is responsible for freeing the component. The parent is the control in which it is displayed and which limits its position. For a control made in code you usually set both, the owner in the constructor and the parent as a property.

Question: What does of object mean in the type of an event?
Answer: The value is a method pointer that holds the code address and the object. So a component can call a method of a form. A plain procedure outside a class does not fit this type.

Question: Why does a window freeze during a long import, and why is ProcessMessages a poor fix?
Answer: The handler runs in the main thread, so no messages are handled until it ends. ProcessMessages handles them in between, but the user can then start the same action again or close the form in the middle of the work. A worker thread solves the problem properly.

Question: A form has 5,000 lines in its event handlers. How do you improve it without stopping the project?
Answer: Step by step. For each change, I move the rule that I touch into a class without forms and call it from the handler. I add tests for this class. After some time the important rules are outside, and the form only shows data.
