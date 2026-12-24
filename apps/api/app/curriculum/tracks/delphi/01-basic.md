---
title: The basics
level: basic
---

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

### Key points

- Move one of the uses lines from the interface part to the implementation part.

### Questions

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

### Key points

- If Create fails inside the try, a local variable was never set, but the finally block still calls Free on it.

### Questions

Question: Why should the call to Create stand before the try and not inside it?
Answer: If Create fails inside the try, a local variable was never set, but the finally block still calls Free on it. With Create before the try, the finally block runs only when there is a real object to free.
