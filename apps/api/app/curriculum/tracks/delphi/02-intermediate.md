---
title: Going further
level: intermediate
---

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

### Key points

- Nobody may have set a handler, and then the method pointer is empty.

### Questions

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

### Key points

- Only the interface variables are counted.

### Questions

Question: Why is it dangerous to use the same object through a class variable and an interface variable?
Answer: Only the interface variables are counted. When the last one goes away the object is freed, and the class variable then points at memory that is no longer valid.
