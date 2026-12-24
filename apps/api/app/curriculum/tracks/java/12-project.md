---
title: Project: an expense tracker
level: advanced
---

## Project part 1: model the data and its rules
You will build a small command line program that records expenses. It is small enough to finish in an evening and large enough to use most of what you know: records, enums, sealed types, streams, dates, files, exceptions and tests. A session looks like this. The lines with `>` are typed by the user.

```text
> add 2026-03-02 food 12.50 lunch with Ben
Added 12.50 for lunch with Ben
> add 2026-03-01 travel 40 train
Added 40.00 for train
> report 2026-03
FOOD         12.50
TRAVEL       40.00
ALL          52.50
> undo
Removed train
> quit
```

### Decide before you type

Write down the rules first. They become your code and your tests.

- An expense has a day, a category, an amount and a note.
- The amount is positive and has at most two digits after the point.
- Categories are fixed: food, travel, home and fun.
- The note is one line.
- Everything is still there after a restart.
- Wrong input gives a message and never ends the program.

Then split the work by reasons to change. The model knows the rules. The store knows the file. The ledger answers questions. The app talks to the user. Each part can be tested without the others.

```text
src/main/java/com/example/spend/
  Money.java         text to cents and back
  Category.java      the fixed list
  Expense.java       one record with its rules
  ExpenseStore.java  interface for loading and saving
  FileStore.java     the version with a file
  Ledger.java        add, undo, filter, sum
  Command.java       what the user can ask for
  App.java           the loop
  Main.java          puts the parts together
src/test/java/com/example/spend/
  ExpenseTest.java, LedgerTest.java
```

### The model

Here is the model as one program, so that you can run it. In the project each type goes into its own file, and each file starts with `package com.example.spend;` and its imports.

```java
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Objects;

public class Main {
    static final class Money {
        private Money() {
        }

        static long parse(String text) {
            try {
                BigDecimal amount = new BigDecimal(text.strip());
                return amount.movePointRight(2).longValueExact();
            } catch (ArithmeticException | NumberFormatException e) {
                throw new IllegalArgumentException("not an amount: " + text, e);
            }
        }

        static String show(long cents) {
            return BigDecimal.valueOf(cents, 2).toPlainString();
        }
    }

    enum Category {
        FOOD, TRAVEL, HOME, FUN;

        static Category of(String text) {
            String wanted = text.strip().toUpperCase(Locale.ROOT);
            for (Category category : values()) {
                if (category.name().equals(wanted)) {
                    return category;
                }
            }
            throw new IllegalArgumentException("unknown category: " + text);
        }
    }

    record Expense(LocalDate day, Category category, long cents, String note) {
        Expense {
            Objects.requireNonNull(day, "day");
            Objects.requireNonNull(category, "category");
            note = note.strip();
            if (cents <= 0) {
                throw new IllegalArgumentException("the amount must be positive");
            }
            if (note.lines().count() > 1) {
                throw new IllegalArgumentException("the note must be one line");
            }
        }

        String toLine() {
            return day + ";" + category + ";" + cents + ";" + note;
        }

        static Expense fromLine(String line) {
            String[] parts = line.split(";", 4);
            if (parts.length != 4) {
                throw new IllegalArgumentException("4 fields expected: " + line);
            }
            return new Expense(LocalDate.parse(parts[0]), Category.of(parts[1]),
                Long.parseLong(parts[2]), parts[3]);
        }
    }

    public static void main(String[] args) {
        Expense lunch = new Expense(LocalDate.of(2026, 3, 2),
            Category.of("food"), Money.parse("12.50"), " lunch; with Ben ");
        System.out.println(lunch.toLine());
        System.out.println(Expense.fromLine(lunch.toLine()).equals(lunch));
        for (String bad : new String[] {"7.255", "ten"}) {
            try {
                Money.parse(bad);
            } catch (IllegalArgumentException e) {
                System.out.println(e.getMessage());
            }
        }
    }
}
```

Output:
```text
2026-03-02;FOOD;1250;lunch; with Ben
true
not an amount: 7.255
not an amount: ten
```

### Why it is written this way

**Whole cents.** A `double` would collect small errors in the sums. `BigDecimal` is used only to read the text exactly. `movePointRight(2)` turns 12.50 into 1250, and `longValueExact` throws `ArithmeticException` if something is left after the point, as with 7.255. Both possible exceptions become one clear message, with the original as the cause.

**A search instead of `valueOf`.** `Category.valueOf("cat")` would also throw, but its message shows internal class names. A user should read "unknown category: cat". `Locale.ROOT` matters: in a Turkish locale, the capital form of `i` is another letter, so a category such as `DINING` would never be found there.

**Rules in the constructor.** Every expense goes through the compact constructor: one that a user typed, one from the file and one from a test. So a wrong expense cannot exist, and no other class has to check again.

**A line format that survives its content.** The note comes last, and `split(";", 4)` makes at most four parts, so a semicolon in the note does no harm. A line break in the note would destroy the file, and that is why the record rejects it. For more complex data you would use JSON or a real CSV library.

Going to text and back must give an equal object. The second line of the output checks that. It is a good test for every format, and it is easy here because records bring `equals`.

### Exercise

Add a rule: the day may not be in the future. The record should not call `LocalDate.now()`, because tests would then depend on the current day. Where do you put the check?

### Solution

Being in the future is not a property of an expense alone. It depends on today. So the check belongs to the code that adds a new expense and that knows a `Clock`.

```java
void add(Expense expense) throws IOException {
    LocalDate today = LocalDate.now(clock);
    if (expense.day().isAfter(today)) {
        throw new IllegalArgumentException("the day is in the future");
    }
    // then add and save
}
```

A test passes `Clock.fixed(...)`, and `Main` passes `Clock.systemDefaultZone()`. If the check were in the record, loading an old file on a machine with a wrong clock could fail.

### Key points

- Write the rules down first, and turn each into code and a test.
- Keep money in whole cents and read it exactly with `BigDecimal`.
- Put rules about one object into its constructor.
- Rules that depend on the time or on other data belong outside the record.
- A text format must give back an equal object.

### Questions

Question: Why does the project store cents as a long and not euros as a double?
Answer: A double cannot represent most decimal fractions exactly, so sums drift by small amounts. Whole cents in a long are exact, fast and easy to compare. The conversion happens only when text is read or shown.

Question: Why are the checks in the record constructor and not in the code that reads the input?
Answer: There are several ways to make an expense: from the user, from the file and in tests. The constructor is the one place all of them pass. So an invalid object cannot exist, whoever creates it.

Question: What does the number 4 in `split(";", 4)` do?
Answer: It limits the result to four parts, so the last part keeps any further semicolons. Without the limit, a note with a semicolon would be cut into pieces and the line would look damaged.

## Project part 2: storage and the ledger
The model is ready. Now the expenses must survive a restart, and somebody must answer questions such as "how much did I spend on food in March?" These are two different jobs, so they get two classes with an interface between them.

As before, the first line `package com.example.spend;` is left out in each file.

### An interface for storage

```java
import java.io.IOException;
import java.util.List;

interface ExpenseStore {
    List<Expense> load() throws IOException;

    void save(List<Expense> expenses) throws IOException;
}
```

The ledger will know only this interface. Today the data is in a file. Tomorrow it may be in a database, and a test can keep it in memory. `IOException` is checked, and that is right here: storage can fail for outside reasons, and the caller has to react.

### Saving to a file

```java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;

final class FileStore implements ExpenseStore {
    private final Path file;

    FileStore(Path file) {
        this.file = file.toAbsolutePath();
    }

    @Override
    public List<Expense> load() throws IOException {
        List<String> lines;
        try {
            lines = Files.readAllLines(file);
        } catch (NoSuchFileException e) {
            return List.of();
        }
        List<Expense> expenses = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            try {
                expenses.add(Expense.fromLine(lines.get(i)));
            } catch (RuntimeException e) {
                String place = file + ", line " + (i + 1);
                throw new IOException(place + " is damaged", e);
            }
        }
        return expenses;
    }

    @Override
    public void save(List<Expense> expenses) throws IOException {
        Path next = Files.createTempFile(file.getParent(), "spend", ".tmp");
        Files.write(next, expenses.stream().map(Expense::toLine).toList());
        Files.move(next, file, StandardCopyOption.ATOMIC_MOVE,
            StandardCopyOption.REPLACE_EXISTING);
    }
}
```

Three decisions deserve a word.

- **A missing file is normal.** On the first start there is none, so `load` returns an empty list. The code does not ask `exists` first. It tries and handles the case.
- **A damaged line stops the program, with its number.** Skipping it silently would lose data at the next save, because the file is written again without that line. Here a loud error is the friendly choice.
- **`save` writes a second file and moves it.** If the computer stops in the middle, the old file is still complete. The temporary file must be in the same folder, since an atomic move works only inside one file system.

Writing the whole file for each change sounds wasteful. For some thousand lines it takes a few milliseconds and keeps the code simple. For millions you would use a database.

### The ledger

```java
import java.io.IOException;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

final class Ledger {
    private final ExpenseStore store;
    private List<Expense> expenses;

    Ledger(ExpenseStore store) throws IOException {
        this.store = store;
        this.expenses = List.copyOf(store.load());
    }

    void add(Expense expense) throws IOException {
        List<Expense> next = new ArrayList<>(expenses);
        next.add(expense);
        store.save(next);
        expenses = next;
    }

    Optional<Expense> undo() throws IOException {
        if (expenses.isEmpty()) {
            return Optional.empty();
        }
        List<Expense> next = new ArrayList<>(expenses);
        Expense removed = next.remove(next.size() - 1);
        store.save(next);
        expenses = next;
        return Optional.of(removed);
    }

    List<Expense> in(YearMonth month) {
        return expenses.stream()
            .filter(e -> YearMonth.from(e.day()).equals(month))
            .sorted(Comparator.comparing(Expense::day))
            .toList();
    }

    Map<Category, Long> totals(YearMonth month) {
        return in(month).stream().collect(Collectors.groupingBy(
            Expense::category, () -> new EnumMap<>(Category.class),
            Collectors.summingLong(Expense::cents)));
    }
}
```

Look at the order inside `add`: make the new list, save it, and only then replace the field. If `save` throws because the disk is full, the ledger still shows what is really in the file. The simpler version, `expenses.add(expense); store.save(expenses);`, would leave memory and file different after a failure. This rule helps in many places: change your state last, after everything that can fail.

`undo` returns an `Optional`, because an empty ledger is a normal case and not an error. `totals` groups into an `EnumMap`, so a report always lists the categories in the order of the enum. `YearMonth` is one more class of `java.time`. It stands for a month such as `2026-03`.

The ledger does not print, does not parse and does not know files. That makes it easy to test, which is the exercise.

### Exercise

Write a `MemoryStore` for tests. It can be told to fail at the next save. Then write a JUnit test that proves that a failed save does not change the ledger.

### Solution

```java
class MemoryStore implements ExpenseStore {
    List<Expense> saved = List.of();
    boolean broken = false;

    @Override
    public List<Expense> load() {
        return saved;
    }

    @Override
    public void save(List<Expense> expenses) throws IOException {
        if (broken) {
            throw new IOException("disk full");
        }
        saved = List.copyOf(expenses);
    }
}
```

```java
class LedgerTest {
    private static final YearMonth MARCH = YearMonth.of(2026, 3);
    private final MemoryStore store = new MemoryStore();

    private static Expense tea(long cents) {
        return new Expense(LocalDate.of(2026, 3, 9), Category.FOOD, cents, "tea");
    }

    @Test
    void sumsByCategory() throws IOException {
        Ledger ledger = new Ledger(store);
        ledger.add(tea(300));
        ledger.add(tea(200));
        assertEquals(Map.of(Category.FOOD, 500L), ledger.totals(MARCH));
    }

    @Test
    void keepsItsStateWhenSavingFails() throws IOException {
        Ledger ledger = new Ledger(store);
        ledger.add(tea(300));
        store.broken = true;
        assertThrows(IOException.class, () -> ledger.add(tea(200)));
        assertEquals(1, ledger.in(MARCH).size());
    }
}
```

`MemoryStore` is a fake, a small working version of the interface. `load` drops the `throws IOException`, which is allowed, since an overriding method may promise more. JUnit makes a new test object for each test, so each test starts with an empty store. To test `FileStore` itself, use a folder from `@TempDir`.

### Key points

- An interface between logic and storage lets you test without a disk.
- Treat a missing file as empty and a damaged one as an error.
- Write to a temporary file and move it, so that a crash cannot destroy old data.
- Save first and change the state in memory after that.
- Let the logic return values, and leave printing to another class.

### Questions

Question: Why does the ledger save before it changes its own list?
Answer: Saving can fail. If the list were changed first, the program would show an expense that is not in the file. By changing the state last, memory and file agree after every outcome.

Question: Why does FileStore throw for a damaged line instead of skipping it?
Answer: The program rewrites the complete file at each change. A skipped line would be missing from the next save, so data would be lost without anybody noticing. An error with the line number lets the user repair it.

Question: What do you gain from the ExpenseStore interface when there is only one real implementation?
Answer: The ledger does not depend on files, so tests can use a fast version in memory and can simulate failures. The storage can also be replaced later without touching the logic. If neither were needed, the interface would be extra weight.

## Project part 3: commands, the main loop and delivery
The last part turns lines of text into actions. A quick solution is one long method with `if (line.startsWith("add"))`. It mixes reading, checking, calculating and printing, and grows with each command. A better idea: first turn the text into an object that says what the user wants, and then carry it out.

### Commands as data

```java
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;

sealed interface Command {
    record Add(Expense expense) implements Command {}

    record Show(YearMonth month) implements Command {}

    record Report(YearMonth month) implements Command {}

    record Undo() implements Command {}

    record Quit() implements Command {}

    static Command parse(String line) {
        String[] words = line.strip().split("\\s+", 5);
        try {
            return switch (words[0]) {
                case "add" -> new Add(new Expense(LocalDate.parse(words[1]),
                    Category.of(words[2]), Money.parse(words[3]), words[4]));
                case "list" -> new Show(YearMonth.parse(words[1]));
                case "report" -> new Report(YearMonth.parse(words[1]));
                case "undo" -> new Undo();
                case "quit" -> new Quit();
                default -> throw new IllegalArgumentException(
                    "unknown command: " + words[0]);
            };
        } catch (ArrayIndexOutOfBoundsException e) {
            throw new IllegalArgumentException(
                "something is missing after " + words[0]);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException(
                "not a date: " + e.getParsedString());
        }
    }
}
```

The pattern `\\s+` splits at one or more spaces, and the limit of 5 keeps the spaces in the note. All problems with the input leave this method as `IllegalArgumentException` with a text for the user. Catching `ArrayIndexOutOfBoundsException` is a shortcut that is acceptable here, because the only array in the block is `words`. In a larger program you would check the number of words for each command.

`Command` is sealed, so the compiler knows the complete list. `parse` is a pure function: text in, object out. You can test it without a loop, a file or a screen.

### The loop

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintStream;
import java.util.Map;

final class App {
    private final Ledger ledger;
    private final PrintStream out;

    App(Ledger ledger, PrintStream out) {
        this.ledger = ledger;
        this.out = out;
    }

    void run(BufferedReader in) throws IOException {
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) {
                continue;
            }
            try {
                if (!execute(Command.parse(line))) {
                    return;
                }
            } catch (IllegalArgumentException e) {
                out.println("Sorry, " + e.getMessage());
            }
        }
    }

    private boolean execute(Command command) throws IOException {
        switch (command) {
            case Command.Add(Expense e) -> {
                ledger.add(e);
                out.println("Added " + Money.show(e.cents()) + " for " + e.note());
            }
            case Command.Show(var month) -> {
                for (Expense e : ledger.in(month)) {
                    String amount = Money.show(e.cents());
                    out.println(e.day() + " " + amount + " " + e.note());
                }
            }
            case Command.Report(var month) -> {
                Map<Category, Long> totals = ledger.totals(month);
                totals.forEach((category, cents) ->
                    out.printf("%-8s%10s%n", category, Money.show(cents)));
                long all = totals.values().stream().mapToLong(n -> n).sum();
                out.printf("%-8s%10s%n", "ALL", Money.show(all));
            }
            case Command.Undo() -> out.println(ledger.undo()
                .map(e -> "Removed " + e.note()).orElse("Nothing to undo"));
            case Command.Quit() -> {
                return false;
            }
        }
        return true;
    }
}
```

The two kinds of failure are treated differently. Wrong input is caught inside the loop, and the user can try again. An `IOException` leaves the loop, because a program that cannot save should not pretend to work. The input and the output come through the constructor and the parameter, so a test can feed a `StringReader` and collect the output in memory.

### Putting it together

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;

public class Main {
    public static void main(String[] args) {
        Path file = Path.of(args.length > 0 ? args[0] : "expenses.txt");
        try {
            BufferedReader in = new BufferedReader(
                new InputStreamReader(System.in, StandardCharsets.UTF_8));
            new App(new Ledger(new FileStore(file)), System.out).run(in);
        } catch (IOException e) {
            System.err.println("Cannot use the file: " + e.getMessage());
            System.exit(1);
        }
    }
}
```

`Main` is the only place that knows all parts. It creates them and passes them on. Errors go to `System.err`, and the exit code 1 tells a script that something failed.

A session with mistakes:

```text
add 2026-03-09 food 7.255 tea
Sorry, not an amount: 7.255
add 2026-03-09
Sorry, something is missing after add
report march
Sorry, not a date: march
buy
Sorry, unknown command: buy
```

### Build and deliver

With the build file from the lesson on Maven, `./mvnw verify` compiles and tests. Without a build tool, these commands do the job:

```bash
javac -d out $(find src/main/java -name '*.java')
jar --create --file spend.jar --main-class com.example.spend.Main -C out .
java -jar spend.jar my-expenses.txt
```

`--main-class` writes the name of the start class into the manifest, so `java -jar` finds it. The program needs no library, so this small jar is complete.

### Where to go from here

- Add a command `limit food 200` and a warning in the report.
- Export a month as CSV or JSON.
- Replace `FileStore` with a `JdbcStore`. Only one line in `Main` changes.
- Put an HTTP server in front of the ledger. Then two requests can come at once, and `add` must be protected with a lock.

In an interview you can talk about this project for ten minutes: why the store is an interface, why saving comes first, why commands are sealed, and what would break with two users.

### Exercise

Add a command `find <word>` that prints all expenses whose note contains the word, without looking at case. Say which files change and what the compiler tells you on the way.

### Solution

Add the record and the case to `Command`:

```java
record Find(String word) implements Command {}

// in parse
case "find" -> new Find(words[1]);
```

Now `App` does not compile. The switch over the sealed type misses `Find`, and the error points to the exact place. Add a method to `Ledger` and the case to `App`:

```java
// Ledger
List<Expense> withNote(String word) {
    String wanted = word.toLowerCase(Locale.ROOT);
    return expenses.stream()
        .filter(e -> e.note().toLowerCase(Locale.ROOT).contains(wanted))
        .toList();
}

// App
case Command.Find(String word) -> ledger.withNote(word)
    .forEach(e -> out.println(e.day() + " " + e.note()));
```

Three files change, each for its own reason. The model, the store and `Main` stay as they are. That is a sign that the parts are cut in the right places.

### Key points

- Turn text into command objects first, and carry them out in a second step.
- A sealed command type lets the compiler find every place that a new command needs.
- Handle user mistakes inside the loop, and let broken storage end the program.
- Create all parts in `Main` and pass them through constructors.
- Pass input and output in, so that the whole program can be tested.

### Questions

Question: What is the advantage of parsing a line into a Command object first?
Answer: Reading and doing are separate. The parser can be tested with plain text, the execution with plain objects, and another front end such as an HTTP server could create the same commands.

Question: Why is wrong input caught in the loop but an IOException is not?
Answer: Wrong input is normal, and the user can correct it at once. If the file cannot be written, going on would lose everything the user types next. It is more honest to stop with a clear message.

Question: The ledger is now used by a web server. What do you have to change?
Answer: Several requests run at the same time, and add reads the list, saves and then replaces it. Two of them could lose an expense. Put add and undo under one lock and make the reads see the newest list, or move the data to a database with transactions.
