---
title: Project: a stock desk
level: advanced
---

## Building a layered desktop application
A small shop wants a window that shows its articles, books goods in and out, and warns when something runs low. You could place a grid and some queries on a form and be finished in an hour. After two years, that form would have 3,000 lines. In this project, you build it in layers. It takes little longer and stays easy to change and to test.

### Step 1: the layers

```text
StockDesk.dpr            creates the parts and connects them
  Stock.Model.pas        TArticle, errors, the interface IStockStore
  Stock.Service.pas      the rules, no forms, no SQL
  Stock.FireDAC.pas      the store with a database
  Main.Form.pas          the window
Tests
  Stock.Service.Tests.pas
```

Each unit may use only units above it in this list, except the project file, which knows all of them. The rules do not know that a window or a database exists.

### Step 2: the model

```pascal
unit Stock.Model;

interface

uses
  System.SysUtils, System.Generics.Collections;

type
  EStockError = class(Exception);

  TArticle = record
    Code: string;
    Name: string;
    Count: Integer;
    Minimum: Integer;
    function IsLow: Boolean;
  end;

  IStockStore = interface
    ['{2D7A5E10-93B4-4C1E-8F60-5A6B7C8D9E0F}']
    function LoadAll: TArray<TArticle>;
    function TryChange(const Code: string; Delta: Integer): Boolean;
  end;

implementation

function TArticle.IsLow: Boolean;
begin
  Result := Count < Minimum;
end;

end.
```

`TArticle` is a record, because the window only shows its values and nobody shares or frees it. `IStockStore` says what the rules need from any storage, and nothing more.

### Step 3: the rules

```pascal
type
  TStockService = class
  private
    FStore: IStockStore;
  public
    constructor Create(const AStore: IStockStore);
    procedure BookIn(const Code: string; Count: Integer);
    procedure TakeOut(const Code: string; Count: Integer);
    function LowArticles: TArray<TArticle>;
  end;

constructor TStockService.Create(const AStore: IStockStore);
begin
  inherited Create;
  FStore := AStore;
end;

procedure TStockService.TakeOut(const Code: string; Count: Integer);
begin
  if Count <= 0 then
    raise EStockError.Create('The number must be greater than zero');
  if not FStore.TryChange(Code, -Count) then
    raise EStockError.CreateFmt('Not enough of article %s', [Code]);
end;

function TStockService.LowArticles: TArray<TArticle>;
var
  A: TArticle;
begin
  Result := nil;
  for A in FStore.LoadAll do
    if A.IsLow then
      Result := Result + [A];
end;
```

`BookIn` is like `TakeOut` with a positive change and another message. Notice what is missing: no `ShowMessage`, no query, no edit control.

### Step 4: the store

```pascal
function TFireDACStore.TryChange(const Code: string; Delta: Integer): Boolean;
var
  Q: TFDQuery;
begin
  Q := TFDQuery.Create(nil);
  try
    Q.Connection := FConnection;
    Q.SQL.Text :=
      'UPDATE article SET count = count + :delta ' +
      'WHERE code = :code AND count + :delta >= 0';
    Q.ParamByName('delta').AsInteger := Delta;
    Q.ParamByName('code').AsString := Code;
    Q.ExecSQL;
    Result := Q.RowsAffected = 1;
  finally
    Q.Free;
  end;
end;
```

`TFireDACStore = class(TInterfacedObject, IStockStore)` gets the connection in its constructor. The statement checks and changes in one step, so two computers cannot take the same last piece. `LoadAll` runs a `SELECT` and fills an array, as in the lesson on databases.

### Step 5: the window

```pascal
procedure TMainForm.TakeOutButtonClick(Sender: TObject);
var
  Count: Integer;
begin
  if not TryStrToInt(CountEdit.Text, Count) then
  begin
    ShowMessage('Please enter a whole number');
    CountEdit.SetFocus;
    Exit;
  end;
  FService.TakeOut(CodeEdit.Text, Count);
  RefreshList;
end;
```

There is no `except`. An `EStockError` goes to the application, which shows its message. The form gets its service from outside through a method `Init(AService: TStockService)` and does not free it.

### Step 6: connecting everything

```pascal
begin
  ReportMemoryLeaksOnShutdown := DebugHook <> 0;
  Application.Initialize;
  Application.CreateForm(TData, Data);
  Service := TStockService.Create(TFireDACStore.Create(Data.Connection));
  try
    Application.CreateForm(TMainForm, MainForm);
    MainForm.Init(Service);
    Application.Run;
  finally
    Service.Free;
  end;
end.
```

The store is held only through the interface in the service, so it frees itself. The service is a normal object and is freed here. The forms belong to `Application`.

### Step 7: tests without a database

```pascal
type
  TMemoryStore = class(TInterfacedObject, IStockStore)
  private
    FCount: Integer;
  public
    constructor Create(ACount: Integer);
    function LoadAll: TArray<TArticle>;
    function TryChange(const Code: string; Delta: Integer): Boolean;
  end;

function TMemoryStore.TryChange(const Code: string; Delta: Integer): Boolean;
begin
  Result := FCount + Delta >= 0;
  if Result then
    FCount := FCount + Delta;
end;

procedure TServiceTests.TakingTooMuchIsRefused;
var
  Service: TStockService;
begin
  Service := TStockService.Create(TMemoryStore.Create(3));
  try
    Assert.WillRaise(
      procedure
      begin
        Service.TakeOut('T1', 4);
      end, EStockError);
  finally
    Service.Free;
  end;
end;
```

The test runs in milliseconds and needs no form and no server. Add tests for zero, for negative numbers, for exactly the last piece, and for `LowArticles`. The SQL needs a second, small group of tests with a real test database.

### Step 8: shipping

Build the Release configuration on a clean machine. Sign the program and the installer, put the version number into the window title and the log, and write unhandled errors to a file in the user's data folder. Keep the map file of each version. Change the database with numbered scripts that the installer or the program runs once.

### Exercise

The shop wants to know who took goods out, and when. Which units change, and how do you make sure that a booking never exists without its log line?

### Solution

The store writes the log line, because only it knows the database. `TryChange` gets a parameter with the user name and does both statements in one transaction: the update and an insert into `movement`. If either fails, both are rolled back. The service passes the user name on, and the project file or the login window provides it. The window changes only if it should show the history. The memory store in the tests gets the new parameter too, and one new test checks that a refused booking writes nothing.

### Key points

- Rules live in a unit without forms and without SQL.
- The service gets its storage through an interface, so a test can replace it.
- Check and change stock in one SQL statement.
- One place, the project file, creates and connects the parts.

### Questions

Question: Why does the service get an IStockStore and not a TFDConnection?
Answer: The rules then do not depend on FireDAC or on a database. A test passes a store in memory, and a change of the database touches only one unit. The interface also shows exactly what the rules need.

Question: Who frees the objects in this program?
Answer: The store frees itself, because it is held only through an interface. The service is freed in the finally part of the project file. Forms and the data module belong to Application, and queries are freed where they are created.

Question: Why is there no except block in the click handler?
Answer: The handler could only show the message, and the application does that already for unhandled exceptions. Catching here would add code and might hide other errors. Input that is often wrong is checked with TryStrToInt before.

Question: The customer wants a web interface in addition to the window. What can you reuse?
Answer: The model, the service and the FireDAC store, because none of them knows a form. A web module would call the same service and return the results as JSON. Each request needs its own database connection, since several can run at the same time.
