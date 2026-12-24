---
title: Interview preparation
level: advanced
---

## Delphi interview practice
Companies that look for Delphi developers usually have a large program that earns money and must live on. Interviews test three things: do you know the language and its memory rules, can you find bugs in old code, and can you improve a system without stopping it? Expect short questions, a piece of code to read, and talks about migration.

### Topics to be sure of

- Life of objects: `Create`, `Free`, `try ... finally`, owner, interfaces, leaks.
- `virtual`, `override`, `reintroduce`, `abstract`, class references.
- `var`, `out`, `const`, `Result`, `Exit`.
- Strings and Unicode, `TBytes`, encodings.
- FireDAC: parameters, transactions, `RowsAffected`.
- `Synchronize`, `Queue`, locks, closing a form while a thread runs.
- Migration to a new version and to 64 bits, and tests for old code.

### Reading code: find the problems

Read this code first and write your list.

```pascal
procedure TReportForm.RunClick(Sender: TObject);
var
  Q: TFDQuery;
  List: TList<TOrder>;
  I: Integer;
begin
  try
    Q := TFDQuery.Create(nil);
    List := TList<TOrder>.Create;
    Q.Connection := Data.Connection;
    Q.SQL.Text := 'SELECT * FROM orders WHERE city = ''' + CityEdit.Text + '''';
    Q.Open;
    while not Q.Eof do
    begin
      List.Add(TOrder.Create(Q.FieldByName('id').AsInteger));
      Q.Next;
    end;
    for I := 0 to List.Count - 1 do
      if List[I].Id = 0 then
        List.Delete(I);
    ShowOrders(List);
    List.Free;
    Q.Free;
  except
  end;
end;
```

- The `Create` calls stand inside `try`, and the `Free` calls run only if nothing fails. After an error in `Open`, both objects leak.
- `TList<TOrder>` does not own its orders, so every order leaks. `TObjectList<TOrder>` would free them, also in the deleting loop.
- The city is joined into the SQL text. Use a parameter.
- The loop deletes while it counts up. It skips items and then goes past the end, because the limit of a `for` loop is calculated only once.
- `except end` hides all of this. The user sees an empty report and no message.
- Everything is in a click handler, so none of it can be tested.

A strong answer gives the order in which you would fix it: first the hidden errors, then the leaks and the injection, then the structure.

### Pairs that are asked often

| Pair | The difference |
|---|---|
| `Free` and `FreeAndNil` | frees the object, or also clears the variable |
| class and record | reference on the heap, or value that is copied |
| `virtual` and `dynamic` | faster call, or smaller tables, same behavior |
| `override` and `overload` | replaces a parent's method, or same name with other parameters |
| `private` and `strict private` | whole unit, or only the class |
| `Owner` and `Parent` | who frees it, or where it is shown |
| `Synchronize` and `Queue` | waits for the main thread, or goes on |
| `Open` and `ExecSQL` | returns rows, or changes data |
| VCL and FireMonkey | Windows controls, or own drawing on several systems |
| package and DLL | shares Delphi classes, needs the same compiler version; or plain functions for any language |

### Tricky cases

- A class variable set to `nil` does not free the object. An interface variable set to `nil` lowers the counter and may free it.
- `for I := 0 to List.Count - 1` with an unsigned counter and an empty list has a limit of -1, which can wrap around to a huge number. Use a signed `Integer`.
- `if Assigned(Obj)` tests only for `nil`. After `Free` without clearing the variable, it is still true.
- A string passed to a DLL that was built with another tool needs `PChar` or `PAnsiChar` and a clear rule about who frees the memory. Never pass a Delphi `string` or an object to it.
- `TDateTime` counts days, so `Now + 1` is tomorrow at this time, and `1 / 24` is one hour.
- Comparing two `Double` values with `=` fails after calculations. Use `SameValue(A, B, 0.001)` from `System.Math`.

### Talking about old code

Do not say "I would rewrite it". Say how you would reduce risk: build it from source on a clean machine, add tests around the formats and calculations, move rules out of forms where you change something anyway, replace dead components one by one. Give one example from your own work, with the problem, your decision and the result. If you never did it, take the project of this course and describe how you separated the rules from the form.

### Key points

- Say who owns each object whenever you read or write code in an interview.
- Fix order for bad code: hidden errors, data and security, leaks, then structure.
- Know the pairs in the table without notes.
- Show that you improve a living system in small, tested steps.

### Questions

Question: An application crashes at random after hours of use, always in different places. How do you search?
Answer: Different places suggest damaged memory or a race between threads. I turn on the full debug mode of FastMM, which detects writes outside a block and use after Free, and range checks in the debug build. I look for controls that are used in worker threads and for casts without a test. Logs with call stacks from customers show what the crashes have in common.

Question: The program works on developer machines but fails at a customer with an error when converting 3.14. Why?
Answer: The customer's Windows uses a comma as the decimal sign. StrToFloat follows these settings. For user input that is right, but for files and interfaces I pass fixed format settings such as TFormatSettings.Invariant.

Question: You take over a program with 200 forms and no tests. What do you do in the first month?
Answer: I make sure that it builds from version control and that I can release it. I turn on the leak report and central logging of errors. For each bug or wish, I move the touched rule into a class without forms and write a test. I also list all third-party components and their risks, because they decide how a migration can go.

Question: How do you make a long export cancelable?
Answer: The export runs in a task or thread and checks a cancel flag in each round. The button sets the flag. Progress goes to the window through TThread.Queue, at most once for each percent. When the form closes, it sets the flag and waits for the end. The export writes to a temporary file and renames it at the end, so a canceled run leaves no half file.

Question: A function returns a TStringList. What do you dislike, and what do you suggest?
Answer: The caller must know that it has to free the list, and forgetting it is a leak. I prefer that the caller passes a TStrings to fill, or that the function returns TArray<string>, which is released by itself. If a new object must be returned, the name should start with Create.

Question: Should a new desktop product in 2026 be started in Delphi?
Answer: It depends on the team and the target. For Windows programs with much database work, and a team that knows Delphi, it is productive and the result is easy to install. Points against it are a smaller labor market, fewer open libraries and license costs. If the product must live mostly in the browser, another tool fits better.

Question: You see List.Free followed by if Assigned(List) then List.Clear. What happens?
Answer: Free does not change the variable, so Assigned is true, and Clear works on a freed object. It may seem to work or raise an access violation later. Either remove the later use or call FreeAndNil, and check why the code thinks that the list might still be needed.

Question: How do you call code written in another language from Delphi?
Answer: Through a DLL with plain functions, declared with external, the name of the DLL and the right calling convention, usually stdcall or cdecl. Only simple types, pointers and records with a fixed layout cross the border. Other ways are COM, a command line program, or a local web service, which also keeps crashes apart.
