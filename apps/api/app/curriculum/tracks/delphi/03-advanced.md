---
title: In depth
level: advanced
---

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

### Key points

- The queued code can run after the form was freed, so it uses memory that is no longer valid.

### Questions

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

### Key points

- Length gives the number of characters, and each one now takes two bytes.

### Questions

Question: Why does old code that copies Length(Text) bytes lose data after moving to a Unicode version of Delphi?
Answer: Length gives the number of characters, and each one now takes two bytes. Copying that number of bytes moves only half of the text, so multiply by SizeOf(Char).
