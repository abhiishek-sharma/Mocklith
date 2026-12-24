---
title: Project: a time tracker
level: advanced
---

## Project part 1: the model and its rules
You will build a program for the command line that records working time. It is small, but it needs records, parsing, time, files, LINQ, tests and delivery. A session looks like this. The lines with `>` are typed by the user.

```text
> start website new menu
Started website at 09:00
> stop
Stopped website after 1:35
> report
website      1:35
planning     0:40
total        2:15
```

### The rules first

- An entry has a project, a start, an end and an optional note.
- Only one entry runs at a time. `start` while one is running stops it first.
- An entry cannot end before it starts.
- Project names have no spaces, and capital letters do not matter.
- A report adds the time for each project, longest first.
- Everything is there again after a restart.
- Wrong input gives a message and never ends the program.

### Who does what

```text
src/Tracker.Core/
  Entry.cs          one piece of work, with its rules
  Journal.cs        start, stop, report
  IEntryStore.cs    loading and saving
  Command.cs        what the user can ask for
src/Tracker.App/
  JsonLineStore.cs  the version with a file
  Program.cs        puts it together and runs the loop
tests/Tracker.Core.Tests/
```

The core knows neither the console nor the file. The question "what time is it?" comes from outside too, as a `TimeProvider`. That is what makes it testable.

The folders follow one rule: references point to the core. The application references `Tracker.Core`, the tests reference `Tracker.Core`, and the core references nobody. If you ever write `using Tracker.App` in the core, the compiler stops you, because the project does not know it.

### Questions to settle early

Before typing, answer what the rules leave open. What does `start` do with the same project that is already running? Here it ends the old entry and begins a new one, which is simple and loses nothing. May an entry go over midnight? Yes, and the report adds the whole length to the project, so there is no special case. What if the computer's clock is set back while an entry runs? Then the end would lie before the start. The model refuses that with an exception, because a silent negative length would spoil every report. Such decisions take minutes now and hours later.

### Entry and Journal

Here is the core as one program that you can run. In the project, each type goes into its own file.

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

var nine = new DateTimeOffset(2026, 5, 10, 9, 0, 0, TimeSpan.Zero);
var clock = new ManualClock(nine);
var journal = new Journal(clock);
journal.Start("Website", "new menu");
clock.Advance(TimeSpan.FromMinutes(95));
journal.Start("planning");
clock.Advance(TimeSpan.FromMinutes(40));
Entry? last = journal.Stop();
Console.WriteLine($"{last!.Project} {last.Length:h\\:mm}");
Console.WriteLine(journal.Stop() is null);
foreach (var (project, total) in journal.Report())
{
    Console.WriteLine($"{project,-10}{total:h\\:mm}");
}

record Entry(string Project, DateTimeOffset Start, DateTimeOffset? End, string Note)
{
    public bool IsRunning => End is null;

    public TimeSpan Length => End is { } end ? end - Start : TimeSpan.Zero;

    public Entry StopAt(DateTimeOffset time)
    {
        if (time < Start)
        {
            throw new InvalidOperationException("an entry cannot end first");
        }
        return this with { End = time };
    }
}

class Journal(TimeProvider clock)
{
    private readonly List<Entry> entries = new();

    public IReadOnlyList<Entry> Entries => entries;

    public Entry Start(string project, string note = "")
    {
        if (string.IsNullOrWhiteSpace(project) || project.Contains(' '))
        {
            throw new ArgumentException("a project is one word");
        }
        Stop();
        var entry = new Entry(
            project.ToLowerInvariant(), clock.GetUtcNow(), null, note);
        entries.Add(entry);
        return entry;
    }

    public Entry? Stop()
    {
        if (entries.Count == 0 || !entries[^1].IsRunning)
        {
            return null;
        }
        entries[^1] = entries[^1].StopAt(clock.GetUtcNow());
        return entries[^1];
    }

    public IEnumerable<(string Project, TimeSpan Total)> Report() => entries
        .GroupBy(e => e.Project)
        .Select(g => (g.Key, new TimeSpan(g.Sum(e => e.Length.Ticks))))
        .OrderByDescending(row => row.Item2)
        .ThenBy(row => row.Key);
}

class ManualClock(DateTimeOffset start) : TimeProvider
{
    private DateTimeOffset now = start;
    public void Advance(TimeSpan by) => now += by;
    public override DateTimeOffset GetUtcNow() => now;
}
```

Output:
```text
planning 0:40
True
website   1:35
planning  0:40
```

### What to notice

- `Entry` is a record, so stopping makes a new object. The list replaces its last element. Nobody can keep an old entry and change it behind the journal's back.
- `End` is `DateTimeOffset?`. A missing end is the state "running". No extra field can disagree with it.
- `Stop` returns null when nothing runs. That is a normal situation and no exception.
- LINQ has no `Sum` for `TimeSpan`, so the ticks are added. A tick is 100 nanoseconds.
- In the format `h\\:mm`, the colon must be marked as plain text, and in a normal string the backslash is doubled. For more than 24 hours, `h` starts again at 0, which part 3 repairs.
- Times are kept in UTC. The console shows them in local time.

### Exercise

Write three tests for `Journal` in xUnit form: starting while another entry is running, an empty project name, and a report with two entries of the same project.

### Solution

```csharp
[Fact]
public void Start_ends_the_running_entry()
{
    journal.Start("a");
    clock.Advance(TimeSpan.FromMinutes(5));
    journal.Start("b");

    Assert.Equal(TimeSpan.FromMinutes(5), journal.Entries[0].Length);
    Assert.True(journal.Entries[1].IsRunning);
}

[Fact]
public void A_project_needs_a_name() =>
    Assert.Throws<ArgumentException>(() => journal.Start(" "));

[Fact]
public void Report_adds_entries_of_one_project()
{
    journal.Start("a");
    clock.Advance(TimeSpan.FromMinutes(5));
    journal.Start("A");
    clock.Advance(TimeSpan.FromMinutes(7));
    journal.Stop();

    var row = Assert.Single(journal.Report());
    Assert.Equal(("a", TimeSpan.FromMinutes(12)), row);
}
```

`clock` and `journal` are fields of the test class, so each test begins with new ones. The third test also covers the rule about capital letters.

### Key points

- Write the rules down. They become code and tests.
- The core knows no console, no file and no real clock.
- Let the type show the state: a missing end means "running".
- Return null or a result for normal situations, and throw for wrong use.

### Questions

Question: Why does the journal take a TimeProvider?
Answer: The current time is an input like any other. In production it is the system clock, and in tests a clock that is moved by hand. So durations can be tested exactly and without waiting.

Question: Why is a separate field IsRunning not stored?
Answer: It follows from the missing end. If it were stored, the two could disagree, for example a running entry with an end. A computed property cannot be out of step with its source.

Question: What speaks for a record as the type of an entry?
Answer: An entry is data that is compared, printed, saved and tested. A record gives equality by content, a readable form and copying with changes, and it stays unchanged after it was made. The journal alone decides when an entry is replaced.

## Project part 2: storing and reading safely
The journal must survive a restart. Before you write code, choose the form of the file, because it decides what happens when something goes wrong.

### One object for each line

You could write the whole list as one JSON document. Then each change writes everything again, and if the program dies in the middle, everything is lost. Another form is **JSON Lines**: each line is one complete JSON object.

```text
{"project":"website","start":"2026-05-10T09:00:00+00:00",
    "end":"2026-05-10T10:35:00+00:00","note":"new menu"}
{"project":"planning","start":"2026-05-10T10:35:00+00:00",
    "end":null,"note":""}
```

In the file, each of the two objects is one line. They are broken here only to fit the page.

A new entry is one appended line. A broken last line costs one entry and not all of them. And you can read the file with your eyes. The one change of an old line is `stop`, which fills in the end. For that, the file is written anew, but safely.

### The store

```csharp
interface IEntryStore
{
    IReadOnlyList<Entry> Load();
    void Save(IReadOnlyList<Entry> entries);
}

sealed class JsonLineStore(string path, Action<string> warn) : IEntryStore
{
    private static readonly JsonSerializerOptions Options =
        new(JsonSerializerDefaults.Web);

    public IReadOnlyList<Entry> Load()
    {
        if (!File.Exists(path))
        {
            return [];
        }
        var entries = new List<Entry>();
        int number = 0;
        foreach (string line in File.ReadLines(path))
        {
            number++;
            if (string.IsNullOrWhiteSpace(line))
            {
                continue;
            }
            try
            {
                entries.Add(JsonSerializer.Deserialize<Entry>(line, Options)
                    ?? throw new JsonException("null"));
            }
            catch (JsonException e)
            {
                warn($"line {number} was skipped: {e.Message}");
            }
        }
        return entries;
    }

    public void Save(IReadOnlyList<Entry> entries)
    {
        string temp = path + ".new";
        File.WriteAllLines(temp,
            entries.Select(e => JsonSerializer.Serialize(e, Options)));
        File.Move(temp, path, overwrite: true);
    }
}
```

Go through the decisions:

- **No file** is normal at the first start. An empty list is the right answer.
- **A broken line** is reported and skipped. Dropping it silently would hide a loss of data. Stopping would lock the user out because of one line.
- **Saving** writes a second file and then replaces the first in one step. A reader sees the old or the new file, never half of one.
- `JsonSerializerDefaults.Web` means names in camelCase and reading without regard to capital letters.
- The computed properties `IsRunning` and `Length` would be written too, because the serializer writes every public property with a getter. Mark them with `[JsonIgnore]`.

One weak point stays. If all lines were skipped because of a wrong version, the next `Save` would overwrite the file with an empty list. So copy the file to `entries.bak` once at the start if there was any warning.

### Connecting store and journal

The journal gets its entries at the start and tells the store after each change. Two ways are possible: the journal calls the store, or the application does. Here the application does it, so the rules stay free of storage:

```csharp
var store = new JsonLineStore(path, Console.Error.WriteLine);
var journal = new Journal(TimeProvider.System, store.Load());
```

`Journal` gets a second constructor parameter, `IEnumerable<Entry> old`, and copies it into its list.

### Where to put the file?

Not beside the program, which may lie in a folder without write access. The system knows a place for the data of each user:

```csharp
string folder = Path.Combine(
    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
    "tracker");
Directory.CreateDirectory(folder);
string path = Path.Combine(folder, "entries.jsonl");
```

### Two windows at once

What if the user starts the program twice? Both load the list, both save, and the second destroys the entries of the first. For a personal tool, a simple lock is enough: open a file `tracker.lock` with `FileShare.None` and keep it open. A second program gets an `IOException` and can say "already running".

```csharp
using var guard = new FileStream(Path.Combine(folder, "tracker.lock"),
    FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
```

When several people should work at the same time, a file is the wrong tool. Then use a database.

### Testing the store

Use a real folder, a new one for each test, and delete it afterwards. The cases: nothing there, save and load again gives equal entries, a broken line in the middle, an empty line at the end, an entry that is still running.

```csharp
[Fact]
public void What_is_saved_comes_back()
{
    var entries = new[]
    {
        new Entry("a", Nine, Nine.AddMinutes(5), "x;\"y\""),
        new Entry("b", Nine.AddMinutes(5), null, "")
    };
    store.Save(entries);

    Assert.Equal(entries, store.Load());
}
```

Because `Entry` is a record, `Assert.Equal` compares the content of each. The note with quotes and a semicolon shows that no sign can break the format.

> A file format is a promise. Later versions of the program must read old files. Add new fields with a default, and never change the meaning of an old one.

### Exercise

You want to add a field `Billable` (default true). Old files do not have it. Change the record so that old lines are read correctly, and say what an older version of the program does with new files.

### Solution

```csharp
record Entry(string Project, DateTimeOffset Start, DateTimeOffset? End,
    string Note, bool Billable = true);
```

The serializer calls the constructor of the record. For a parameter that is missing in the JSON, it uses the default value of the parameter, so old entries become billable. An older program ignores the unknown field when it reads. But when it saves, the field is gone, and all entries are billable again. If that matters, write a version number into the first line, and let old programs refuse newer files.

### Key points

- Choose a file format by what happens when things break.
- Report damaged data and go on. Do not hide it, and do not stop everything.
- Write to a new file and move it into place.
- Test the store with a real folder and with strange content.
- Plan how old files are read by new programs.

### Questions

Question: Why JSON Lines and not one JSON array?
Answer: Each line stands alone. Appending is cheap, a broken line damages one record only, and large files can be read line by line. A single document must be complete to be readable at all.

Question: How do you save a file so that a crash cannot destroy it?
Answer: Write the full content to a temporary file in the same folder, then rename it over the old one. The rename is one step for the file system, so there is always a complete version, the old or the new one.

Question: How should a program react to a damaged line in its data file?
Answer: Keep what is readable, report the line number clearly, and make a copy of the file before the next save. Silent skipping loses data without notice, and refusing to start punishes the user for one bad line.

## Project part 3: commands, tests and delivery
The last part connects the user with the journal: read a line, understand it, do it, answer. Then the program becomes something that others can install.

### Commands as types

Turning text into a decision and carrying out the decision are two jobs. In between stands a small type:

```csharp
using System;

foreach (string line in new[] { "start web fix the menu", "stop", "report x", "" })
{
    Console.WriteLine(Command.Parse(line));
}
Console.WriteLine(Text.Hours(new TimeSpan(27, 5, 0)));

abstract record Command
{
    public record Start(string Project, string Note) : Command;
    public record Stop : Command;
    public record Report : Command;
    public record Quit : Command;
    public record Unknown(string Message) : Command;

    public static Command Parse(string line)
    {
        string[] words = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return words switch
        {
            [] => new Unknown("type a command"),
            ["start", var project, .. var note] =>
                new Start(project, string.Join(' ', note)),
            ["start"] => new Unknown("start needs a project"),
            ["stop"] => new Stop(),
            ["report"] => new Report(),
            ["quit" or "exit"] => new Quit(),
            [var name, ..] => new Unknown($"cannot understand: {name}")
        };
    }
}

static class Text
{
    public static string Hours(TimeSpan time) =>
        $"{(int)time.TotalHours}:{time.Minutes:D2}";
}
```

Output:
```text
Start { Project = web, Note = fix the menu }
Stop { }
Unknown { Message = cannot understand: report }
Unknown { Message = type a command }
27:05
```

A list pattern reads almost like the help text. `.. var note` collects the remaining words. Because each command is a record, the tests can compare: `Assert.Equal(new Command.Stop(), Command.Parse("stop"))`. `Text.Hours` uses `TotalHours`, so 27 hours stay 27 hours.

### The loop

```csharp
while (true)
{
    Console.Write("> ");
    if (Console.ReadLine() is not { } line)
    {
        break; // the input has ended
    }
    try
    {
        if (!Execute(Command.Parse(line)))
        {
            break;
        }
    }
    catch (Exception e) when (e is ArgumentException or IOException)
    {
        Console.WriteLine($"Not possible: {e.Message}");
    }
}

bool Execute(Command command)
{
    switch (command)
    {
        case Command.Start(var project, var note):
            Entry started = journal.Start(project, note);
            store.Save(journal.Entries);
            DateTimeOffset at = started.Start.ToLocalTime();
            Console.WriteLine($"Started {started.Project} at {at:HH:mm}");
            return true;
        case Command.Stop:
            Entry? stopped = journal.Stop();
            store.Save(journal.Entries);
            Console.WriteLine(stopped is null
                ? "Nothing is running"
                : $"Stopped {stopped.Project} after {Text.Hours(stopped.Length)}");
            return true;
        case Command.Report:
            PrintReport(journal.Report());
            return true;
        case Command.Unknown(var message):
            Console.WriteLine(message);
            return true;
        default:
            return false; // Quit
    }
}
```

The `catch` names exactly the errors that a user can cause: a bad name or a full disk. A `NullReferenceException` is a bug and may end the program with its stack trace, so that you hear about it.

`ReadLine` returns null at the end of the input. So the program also works in a script: `echo report | tracker`.

The order inside `Execute` is worth a look: first the journal changes, then the file is saved, and only then the user reads "Started". If saving fails, the user sees the error and no false promise. The entry is still in memory, so the next successful save stores it.

`Console.Error` is used for warnings and `Console.Out` for results. So `tracker report > week.txt` writes only the report into the file, and warnings still reach the screen. Programs that others call from scripts should also set `Environment.ExitCode` to a value other than 0 when something failed.

### Trying it from outside

Besides the tests of the core, one test runs the whole program: give it text as input, and compare the output. Make the loop a method `Run(TextReader input, TextWriter output)` in place of a direct use of `Console`. The test passes a `StringReader` and a `StringWriter`, and `Program.cs` passes `Console.In` and `Console.Out`.

### Delivery

.NET can pack a console program as a **tool** that others install with one command. In the project file:

```xml
<PackAsTool>true</PackAsTool>
<ToolCommandName>tracker</ToolCommandName>
<Version>1.0.0</Version>
```

```bash
dotnet pack -c Release
dotnet tool install --global --add-source ./bin/Release Tracker.App
tracker
```

For people without .NET, publish one file that contains everything:

```bash
dotnet publish -c Release -r win-x64 --self-contained \
  -p:PublishSingleFile=true
```

Build one for each system. This program is also a good candidate for Native AOT, because it starts often and runs briefly. Then the JSON code needs a generated context.

### What you can add

- `edit` for a forgotten stop, which must check for overlaps.
- `report week` with a pattern `["report", "week"]` and a filter by date in local time.
- An export as CSV. Mind the culture: write numbers with `InvariantCulture`.
- A warning when an entry runs for more than ten hours.

Each time, begin with the rule and a test, then the core, then the command.

> When you present this project in an interview, do not begin with the features. Tell one decision and its reason: why the clock is passed in, or what happens to the file when the power goes out.

### Exercise

Add the command `note <text>`, which adds text to the running entry. Which parts change, and what happens if nothing is running?

### Solution

`Command` gets `record AddNote(string Text)` and the pattern `["note", _, ..]`, which demands at least one word. `Journal` gets a method:

```csharp
public Entry? AddNote(string text)
{
    if (entries.Count == 0 || !entries[^1].IsRunning)
    {
        return null;
    }
    Entry old = entries[^1];
    entries[^1] = old with { Note = $"{old.Note} {text}".Trim() };
    return entries[^1];
}
```

`Execute` gets a case that saves and answers "Nothing is running" for null, as `stop` does. The store and the file format do not change. That is the sign that the parts are cut well.

### Key points

- Parse text into a type first, then act on the type.
- Catch the errors that users can cause, and let bugs be visible.
- Pass input and output in, so that the whole program can be tested.
- `TotalHours` for lengths above a day.
- Deliver as a .NET tool, a single file or a native program.

### Questions

Question: Why turn the input into a Command object and not act directly?
Answer: Understanding text and carrying out work are separate reasons to change. The parser can be tested without a journal, and the execution without text. A new way to give commands, such as a web interface, can create the same objects.

Question: Which exceptions does the main loop catch, and why not all?
Answer: Only those caused by input or the environment, such as wrong arguments or a file error, because the program can go on after them. Other exceptions point to bugs. Hiding them would leave the program in an unknown state and the bug undiscovered.

Question: How can a console program be tested as a whole?
Answer: Let the main loop take a TextReader and a TextWriter. The test gives a StringReader with commands and a StringWriter, and checks the written text. The time comes from a fake clock, and the store works in a temporary folder.
