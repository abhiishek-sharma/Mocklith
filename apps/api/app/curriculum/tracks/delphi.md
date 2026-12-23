---
title: Delphi and Object Pascal
group: languages
summary: Build and maintain native desktop applications in Object Pascal.
aliases: Delphi, Object Pascal, Free Pascal, Lazarus IDE
---

# Basic

## Units with a public and a private part
A Delphi program is made of units, one per file. Each unit has two parts. The `interface` part lists what other units can use: types, constants and the headings of procedures. The `implementation` part holds the code and anything private to the unit. Other units write `uses Pricing` to get access. Two units cannot use each other in their interface parts, because the compiler reports a circular reference. Move one of the `uses` lines to the implementation part, or put the shared types in a third unit. The compiler reads a file from top to bottom, so a name must be declared above the place where you use it.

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

Question: Two units need each other and the compiler reports a circular reference. How can you fix it?
Answer: Move one of the uses lines from the interface part to the implementation part. If both really need each other's types in the interface, put those types in a third unit.

## Creating and freeing objects
A class variable in Delphi is a reference. Declaring it does not create an object, so you must call the constructor: `Log := TLog.Create`. There is no garbage collector for normal classes. You free the object yourself with `Log.Free`, and you do it in a `finally` block so it also happens when an error occurs. Put `Create` just before the `try`, not inside it. If `Create` fails inside the `try`, a local variable was never set, and `Free` works on a random address. `Free` is safe on `nil`, but it does not set the variable to `nil`, so using the object afterwards is a bug. Components with an owner, such as buttons on a form, are freed by that owner.

```pascal
program Cleanup;

{$IFDEF FPC}{$MODE DELPHI}{$ENDIF}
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
end.
```

Output:
```text
saved
freed
```

Question: Why should the call to Create stand before the try and not inside it?
Answer: If Create fails inside the try, a local variable was never set, but the finally block still calls Free on it. With Create before the try, the finally block runs only when there is a real object to free.

# Intermediate

## Properties and events
Delphi screens are built from components that you set up with properties and connect with events. A property looks like a field, but it can call a method when it is read or written, so it can check a value or redraw the screen. An event is a property that holds a method pointer, marked `of object`: the address of the method plus the object it belongs to. The component calls it only if `Assigned` says that one is set. This lets a form react to a button without a new button class. The common problem is code quality. When all business rules sit inside `Button1Click`, you cannot test or reuse them, so move them to separate classes and keep the handler short.

```pascal
type
  TChangeEvent = procedure(Sender: TObject; NewCount: Integer) of object;

  TStock = class
  private
    FCount: Integer;
    FOnChange: TChangeEvent;
    procedure SetCount(Value: Integer);
  public
    property Count: Integer read FCount write SetCount;
    property OnChange: TChangeEvent read FOnChange write FOnChange;
  end;

procedure TStock.SetCount(Value: Integer);
begin
  if Value = FCount then
    Exit;
  FCount := Value;
  if Assigned(FOnChange) then
    FOnChange(Self, Value);
end;
```

Question: Why does a component check Assigned before it calls an event handler?
Answer: Nobody may have set a handler, and then the method pointer is empty. Calling it would raise an access violation, so the component calls it only when one is set.

## Interfaces are freed for you
An interface lists methods without code, and a class promises to provide them. Classes that descend from `TInterfacedObject` also count references. Each interface variable that points at the object adds one, and when the last one goes away, the object is freed. So you do not call `Free`. The danger is mixing both styles. If you keep the object in a class variable and also pass it as an interface, the count can reach zero while you still use the class variable, and the object is gone. Hold such objects only through interface variables. Two objects that hold interfaces to each other never reach zero, so mark one side `[weak]`.

```pascal
program Greetings;

{$IFDEF FPC}{$MODE DELPHI}{$ENDIF}
{$APPTYPE CONSOLE}

type
  IGreeter = interface
    procedure Greet;
  end;

  TGreeter = class(TInterfacedObject, IGreeter)
  public
    destructor Destroy; override;
    procedure Greet;
  end;

destructor TGreeter.Destroy;
begin
  WriteLn('freed');
  inherited;
end;

procedure TGreeter.Greet;
begin
  WriteLn('hello');
end;

procedure Run;
var
  Greeter: IGreeter;
begin
  Greeter := TGreeter.Create;
  Greeter.Greet;
end;

begin
  Run;
  WriteLn('after Run');
end.
```

Output:
```text
hello
freed
after Run
```

Question: Why is it dangerous to use the same object through a class variable and an interface variable?
Answer: Only the interface variables are counted. When the last one goes away the object is freed, and the class variable then points at memory that is no longer valid.

# Advanced

## Threads and the main screen thread
Only the main thread may touch the screen in a VCL application. Long work there freezes the window, so move it to a `TThread` or the parallel library. When the work is done, send the result back. `TThread.Synchronize` runs code on the main thread and waits for it. `TThread.Queue` hands the code over and goes on. Two failures are common. If the main thread waits for a worker that is inside `Synchronize`, both can wait forever in some designs, so prefer `Queue` when no answer is needed. If the user closes the form first, the queued code uses a freed object. Stop the worker before the form is destroyed. An error inside a thread does not reach the main thread by itself, so catch it and pass it on.

```pascal
TThread.CreateAnonymousThread(
  procedure
  var
    Text: string;
  begin
    try
      Text := LoadReport;
    except
      on E: Exception do
        Text := 'Failed: ' + E.Message;
    end;
    TThread.Queue(nil,
      procedure
      begin
        ReportMemo.Lines.Text := Text;
      end);
  end).Start;
```

Question: A worker thread queues an update for a form, and the program sometimes crashes when the user closes that form. Why?
Answer: The queued code can run after the form was freed, so it uses memory that is no longer valid. Stop or wait for the worker before the form is destroyed, and remove queued calls that are left.

## Moving old code to Unicode and 64 bits
Two changes break old Delphi code. Since Delphi 2009, `string` is Unicode and a `Char` takes two bytes. Code that treats the number of characters as the number of bytes then copies only half of the text. Multiply by `SizeOf(Char)`, and use `TBytes` with `TEncoding` for files and networks. Do not use a string as a buffer for raw bytes. The second change is 64-bit builds. `Integer` stays 32 bits, but a pointer has 64, so storing a pointer in an `Integer` or in a component's `Tag` through a cast to `Integer` cuts it. Use `NativeInt`. Inline assembly mixed with Pascal must also be rewritten. Move in small steps, read every string warning, and add tests around file formats first.

```pascal
// Wrong: Length counts characters, but Move counts bytes
Move(Source[1], Buffer[0], Length(Source));

// Right for the string type of the current version
Move(Source[1], Buffer[0], Length(Source) * SizeOf(Char));

// Wrong in a 64-bit build: half of the address is lost
Grid.Tag := Integer(Pointer(Item));

// Right
Grid.Tag := NativeInt(Pointer(Item));
```

Question: Why does old code that copies Length(Text) bytes lose data after moving to a Unicode version of Delphi?
Answer: Length gives the number of characters, and each one now takes two bytes. Copying that number of bytes moves only half of the text, so multiply by SizeOf(Char).
