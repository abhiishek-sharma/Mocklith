---
title: Dates, files and data streams
level: intermediate
---

## Dates and times with java.time
"The contract ends on 31 March." "The payment arrived at this moment." "The meeting is at 9 in Berlin." These are three different ideas, and mixing them causes bugs that appear only at night, in another country, or twice a year. The package `java.time` has a class for each idea.

| Class | Holds | Use it for |
|---|---|---|
| `LocalDate` | a date | birthdays, due dates |
| `LocalTime` | a time of day | opening hours |
| `LocalDateTime` | date and time, no zone | rarely alone |
| `Instant` | one moment on the world's time line | logs, created at |
| `ZonedDateTime` | date, time and time zone | meetings, display |
| `Duration` | an amount in seconds and nanoseconds | timeouts |
| `Period` | an amount in years, months and days | "one month later" |

All of them are immutable. Methods return new objects, as with strings.

```java
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;

public class Main {
    public static void main(String[] args) {
        LocalDate start = LocalDate.of(2026, 1, 31);
        LocalDate next = start.plusMonths(1);
        System.out.println(next + " " + next.getDayOfWeek());
        System.out.println(ChronoUnit.DAYS.between(start, next));
        Period age = Period.between(LocalDate.of(2000, 5, 20), start);
        System.out.println(age.getYears());
        System.out.println(start.isBefore(next) + " " + start.isLeapYear());
        System.out.println(next.getDayOfWeek() == DayOfWeek.SATURDAY);
    }
}
```

Output:
```text
2026-02-28 SATURDAY
28
25
true false
true
```

There is no 31 February, so `plusMonths` takes the last valid day. That also means that adding a month twice can differ from adding two months at once. Months are numbered from 1 to 12.

### Instants and zones

An `Instant` is a point in time, the same for everyone. What the clock on the wall shows depends on the **time zone**. A zone such as `Europe/Berlin` is a set of rules, including the change to summer time. An offset such as `+02:00` is only a number.

```java
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public class Main {
    public static void main(String[] args) {
        Instant paid = Instant.parse("2026-06-01T20:30:00Z");
        System.out.println(paid.atZone(ZoneId.of("Asia/Kolkata")));
        System.out.println(paid.atZone(ZoneId.of("Asia/Kolkata")).toLocalDate());

        ZonedDateTime before =
            ZonedDateTime.of(2026, 3, 28, 12, 0, 0, 0, ZoneId.of("Europe/Berlin"));
        System.out.println(before.plusDays(1));
        System.out.println(before.plus(Duration.ofHours(24)));
    }
}
```

Output:
```text
2026-06-02T02:00+05:30[Asia/Kolkata]
2026-06-02
2026-03-29T12:00+02:00[Europe/Berlin]
2026-03-29T13:00+02:00[Europe/Berlin]
```

The payment arrived on 1 June in London and on 2 June in Kolkata. So "sales of 1 June" has no meaning without a zone.

In Berlin the clocks went forward in the night to 29 March 2026. One day later is again 12 o'clock, but 24 hours later is 13 o'clock. A day is not always 24 hours. Use days and periods for people, and durations for machines.

A good default for servers: store and send an `Instant`, and convert to a zone only to show it or to answer a question about calendar days. The exception is an event in the future, such as a meeting. Store its local time and its zone, because governments change the rules.

### Text to date and back

```java
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;

public class Main {
    static final DateTimeFormatter SHOWN =
        DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    public static void main(String[] args) {
        LocalDate day = LocalDate.parse("2026-12-05");
        System.out.println(day.format(SHOWN));
        System.out.println(LocalDate.parse("7 Jan 2027", SHOWN));
        try {
            LocalDate.parse("05/12/2026");
        } catch (DateTimeParseException e) {
            System.out.println("not an ISO date");
        }
    }
}
```

Output:
```text
5 Dec 2026
2027-01-07
not an ISO date
```

Without a formatter, `parse` expects the ISO form `2026-12-05`. Use that form between programs, because `05/12` means different days in different countries. In patterns, `MM` is the month and `mm` the minute, `HH` counts to 23 and `hh` to 12. `yyyy` is the year. `YYYY` is the year of the week and gives a wrong year around New Year, a well known bug.

A `DateTimeFormatter` is immutable, so keep it in a constant and share it between threads. Its old counterpart `SimpleDateFormat` is not safe for threads.

### Testing time

Code that calls `LocalDate.now()` gives another result tomorrow. Pass a `Clock` instead: `LocalDate.now(clock)`. The program uses `Clock.systemUTC()`, and a test uses `Clock.fixed(instant, zone)`.

For measuring how long something took, use `System.nanoTime()`. The normal clock can be set back while you measure.

Old code uses `Date` and `Calendar`. They can be changed after creation, and their months start at 0. Convert at the border with `date.toInstant()` and `Date.from(instant)`.

### Exercise

Write `dueDate(LocalDate invoice, int days)`. The due date is that many days later. If it falls on a Saturday or Sunday, it moves to the next Monday. An invoice from 2026-05-08 with 30 days is due on 2026-06-08, because 7 June is a Sunday.

### Solution

```java
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

public class Main {
    static LocalDate dueDate(LocalDate invoice, int days) {
        LocalDate due = invoice.plusDays(days);
        return switch (due.getDayOfWeek()) {
            case SATURDAY, SUNDAY ->
                due.with(TemporalAdjusters.next(DayOfWeek.MONDAY));
            default -> due;
        };
    }

    public static void main(String[] args) {
        System.out.println(dueDate(LocalDate.of(2026, 5, 8), 30));
        System.out.println(dueDate(LocalDate.of(2026, 5, 11), 30));
    }
}
```

Output:
```text
2026-06-08
2026-06-10
```

`TemporalAdjusters` has ready rules such as "next Monday" and "last day of the month". `DayOfWeek` is an enum, so it works in a `switch`.

### Key points

- `Instant` is a moment, `LocalDate` is a calendar day, and a zone connects them.
- Store moments as `Instant` and convert to a zone only for people.
- A day can have 23 or 25 hours, so `plusDays(1)` is not `plusHours(24)`.
- All `java.time` objects are immutable and safe to share.
- Pass a `Clock` so that code using the current time can be tested.

### Questions

Question: What is the difference between LocalDateTime and Instant?
Answer: LocalDateTime is a date and a time without a zone, so it does not say which moment is meant. Instant is one exact moment for the whole world. You need a time zone to turn one into the other.

Question: What is the difference between Period and Duration?
Answer: Period is an amount in years, months and days, so its real length depends on the calendar. Duration is an exact amount of seconds and nanoseconds. Use Period for due dates and Duration for timeouts.

Question: Your server shows a report for one day, and orders around midnight are on the wrong day. What do you check?
Answer: Which zone defines the day. The order times are probably instants, and the code converts them with the default zone of the server. Name the zone of the business explicitly when you compute the start and end of the day.

Question: Why is SimpleDateFormat dangerous in a static field?
Answer: It keeps changing state while it formats or parses. Two threads that use one object at once get wrong dates or exceptions. DateTimeFormatter is immutable and has no such problem.

## Files and paths
Programs read settings, write reports and process uploads. The classes `Path` and `Files` in the package `java.nio.file` cover nearly all of it. A `Path` is only a description of a place. It does not have to exist. `Files` has the static methods that really touch the disk.

```java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;

public class Main {
    public static void main(String[] args) throws IOException {
        Path folder = Files.createTempDirectory("shop");
        Path file = folder.resolve("orders.txt");

        Files.writeString(file, "lamp;2\ndesk;1\n");
        Files.write(file, List.of("chair;4"), StandardOpenOption.APPEND);
        System.out.println(Files.readAllLines(file));
        System.out.println(file.getFileName() + " " + Files.size(file));

        Files.delete(file);
        Files.delete(folder);
        System.out.println(Files.exists(file));
    }
}
```

Output:
```text
[lamp;2, desk;1, chair;4]
orders.txt 22
false
```

- `Path.of("data", "orders.txt")` builds a path with the right separator for the system.
- `folder.resolve("x")` adds a name to a path. `getParent`, `getFileName` and `toAbsolutePath` do what they say.
- A relative path starts at the folder where the program was started, not at the source file. This is the usual reason for `NoSuchFileException` on a server.
- Writing without an option creates the file or replaces its content. `APPEND` adds to it, and `CREATE_NEW` fails if it exists already.
- Text is read and written as **UTF-8** by these methods.

Nearly all of them throw the checked `IOException`, because the outside world can always fail.

### Large files

`readString` and `readAllLines` load everything into memory. For a file of several gigabytes that ends with an `OutOfMemoryError`. Read line by line instead.

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class Main {
    public static void main(String[] args) throws IOException {
        Path log = Files.createTempFile("app", ".log");
        Files.writeString(log, "INFO start\nERROR disk\nINFO work\nERROR net\n");

        try (Stream<String> lines = Files.lines(log)) {
            System.out.println(lines.filter(l -> l.startsWith("ERROR")).count());
        }
        try (BufferedReader reader = Files.newBufferedReader(log)) {
            String line;
            int number = 0;
            while ((line = reader.readLine()) != null) {
                number++;
                if (line.contains("net")) {
                    System.out.println("line " + number + ": " + line);
                }
            }
        }
        Files.deleteIfExists(log);
    }
}
```

Output:
```text
2
line 4: ERROR net
```

`readLine` returns `null` at the end of the file. `Files.lines` returns a stream that holds an open file, so it needs try-with-resources too. Without it, a server slowly runs out of file handles and fails with "Too many open files". For writing much text, use `Files.newBufferedWriter`.

### Folders

| Call | What it does |
|---|---|
| `Files.createDirectories(p)` | makes the folder and its missing parents |
| `Files.list(p)` | a stream of the direct entries |
| `Files.walk(p)` | a stream of everything below |
| `Files.copy(a, b, REPLACE_EXISTING)` | copies a file |
| `Files.move(a, b, ATOMIC_MOVE)` | renames in one step |
| `Files.delete(p)` | throws if it is missing or a folder is not empty |
| `Files.isDirectory(p)`, `Files.exists(p)` | questions |

`list` and `walk` must be closed as well. Their order is not specified, so sort the result when it matters.

### Writing safely

If the program stops in the middle of writing, the file is half finished, and the old content is lost. Write to a second file in the same folder and then move it over the old one with `ATOMIC_MOVE`. Readers see either the old or the new file, never a mixture.

Do not ask `exists` and then open. Another program can delete the file between the two calls. Simply open it and handle `NoSuchFileException`.

> Never build a path directly from a name that a user sends. With `../../etc/passwd` they could leave your folder. This attack is called **path traversal**.

### Exercise

Write `safeResolve(Path base, String name)`. It returns the full path for a file below `base` and throws `IllegalArgumentException` if the name leads outside. `a/b.txt` is allowed and `../secret.txt` is not.

### Solution

```java
import java.nio.file.Path;

public class Main {
    static Path safeResolve(Path base, String name) {
        Path root = base.toAbsolutePath().normalize();
        Path target = root.resolve(name).normalize();
        if (!target.startsWith(root)) {
            throw new IllegalArgumentException("outside of the folder: " + name);
        }
        return target;
    }

    public static void main(String[] args) {
        Path base = Path.of("/srv/uploads");
        System.out.println(safeResolve(base, "a/b.txt"));
        for (String bad : new String[] {"../secret.txt", "/etc/hosts"}) {
            try {
                safeResolve(base, bad);
            } catch (IllegalArgumentException e) {
                System.out.println(e.getMessage());
            }
        }
    }
}
```

Output:
```text
/srv/uploads/a/b.txt
outside of the folder: ../secret.txt
outside of the folder: /etc/hosts
```

`normalize` removes the `..` parts, so the check sees the real target. `resolve` with an absolute name returns that name, and the check catches this too. `Path.startsWith` compares whole folder names, so `/srv/uploads2` does not pass, as it would with a comparison of texts. If users can create symbolic links in the folder, compare the results of `toRealPath()` instead.

### Key points

- `Path` describes a place, and `Files` does the work on the disk.
- Read large files line by line, not with `readAllLines`.
- Close the streams from `Files.lines`, `Files.list` and `Files.walk`.
- Write to a temporary file and move it for safe updates.
- Normalize and check every path that contains input from a user.

### Questions

Question: What is wrong with `Files.lines(path).filter(...).count()` without try-with-resources?
Answer: The stream keeps the file open, and the terminal operation does not close it. In a long running program the open handles add up until the system refuses new ones. Put the stream into a try-with-resources statement.

Question: Your program works in the IDE but throws NoSuchFileException on the server. What is the likely cause?
Answer: A relative path. It is resolved against the folder in which the program was started, and that differs on the server. Use a configured absolute path, or load files that belong to the program from the classpath.

Question: How do you replace a file so that readers never see half of it?
Answer: Write the new content to a temporary file in the same folder, close it, and move it over the old file with ATOMIC_MOVE. A rename on the same file system happens in one step.

Question: How do you process a 20 GB text file with a small heap?
Answer: Read it line by line with Files.lines or a BufferedReader inside try-with-resources, and keep only the running result, not the lines. Memory use then depends on the longest line, not on the file.

## Bytes, characters and serialization
Files, network connections and memory all hold **bytes**. The library has one simple model for them: an `InputStream` gives bytes and an `OutputStream` takes them. For text there is a second pair, `Reader` and `Writer`, which work with characters. (These streams have nothing to do with the stream pipelines of the last chapter.)

| Bytes | Characters | Role |
|---|---|---|
| `InputStream`, `OutputStream` | `Reader`, `Writer` | the general types |
| `FileInputStream` | `FileReader` | a file |
| `ByteArrayInputStream` | `StringReader` | memory, good for tests |
| `BufferedInputStream` | `BufferedReader` | fewer, larger reads |
| - | `InputStreamReader` | turns bytes into characters |

You combine them by wrapping one in another. Each layer adds one ability. This is the **decorator** pattern.

```java
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class Main {
    public static void main(String[] args) throws IOException {
        byte[] data = "h\u00e9llo\nworld".getBytes(StandardCharsets.UTF_8);
        System.out.println(data.length);

        InputStream source = new ByteArrayInputStream(data);
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(source, StandardCharsets.UTF_8))) {
            System.out.println(reader.readLine().length());
        }

        ByteArrayOutputStream target = new ByteArrayOutputStream();
        new ByteArrayInputStream(data).transferTo(target);
        System.out.println(target.size());
        String wrong = new String(data, StandardCharsets.ISO_8859_1);
        System.out.println(wrong.length());
    }
}
```

Output:
```text
12
5
12
12
```

`\u00e9` is the letter e with an accent. The text has 11 characters but 12 bytes, because UTF-8 needs two bytes for that letter. Reading with the right **charset** gives 5 characters in the first line. Reading the same bytes with another charset gives 12 characters, and one letter becomes two strange ones. If you see such pairs in a web page or a file, somebody read UTF-8 as something else.

Always name the charset when bytes become text. Since Java 18 the default is UTF-8 on every system. Before that it depended on the machine.

### Buffers

Each `read()` on a file asks the operating system, which is slow for one byte. A buffered stream asks for thousands of bytes at once and hands them out from memory. If you copy by hand, use an array:

```java
byte[] buffer = new byte[8192];
int count;
while ((count = in.read(buffer)) != -1) {
    out.write(buffer, 0, count);
}
```

`read` returns how many bytes it got, which can be fewer than you asked for, and -1 at the end. Forgetting `count` and writing the full array is a common bug. `in.transferTo(out)` does all of this for you. After writing, call `flush()` or `close()`, or the last part may stay in the buffer.

### Files inside your program

A file that ships with the program, such as a template, is a **resource**. In the finished jar it is not a file on the disk, so `Path` cannot open it. Use `Main.class.getResourceAsStream("/template.txt")`. The result is `null` if the resource does not exist.

### Serialization

Java can turn an object graph into bytes and back. A class allows it with the marker interface `Serializable`.

```java
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;

public class Main {
    static class Session implements Serializable {
        private static final long serialVersionUID = 1L;
        final String user;
        transient String token;

        Session(String user, String token) {
            this.user = user;
            this.token = token;
        }
    }

    public static void main(String[] args) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ObjectOutputStream out = new ObjectOutputStream(bytes)) {
            out.writeObject(new Session("asha", "secret"));
        }
        try (ObjectInputStream in = new ObjectInputStream(
                new ByteArrayInputStream(bytes.toByteArray()))) {
            Session copy = (Session) in.readObject();
            System.out.println(copy.user + " " + copy.token);
        }
    }
}
```

Output:
```text
asha null
```

- A `transient` field is not written. After reading it has its default value.
- `serialVersionUID` is the version of the class. If the number in the data differs from the class, reading throws `InvalidClassException`. Without the field Java computes a number that changes with nearly every edit.
- If any object that is reached is not `Serializable`, writing throws `NotSerializableException`.
- Reading does not call the constructor of the class, so its checks do not run. Records are the exception.

### Do not use it for new designs

Reading serialized data from a source that you do not control is dangerous. The bytes choose which classes are created, and attackers have used this to run their own code on servers. The format also works only between Java programs and breaks when classes change.

For messages and storage use a plain format such as JSON or Protocol Buffers. The JDK has no JSON parser, so projects add a library, usually Jackson or Gson. If you must read old serialized data, set an `ObjectInputFilter` that allows only the classes you expect.

### Exercise

A method gets an `InputStream` and must return the number of lines that are not empty. The text is UTF-8. Write it so that it works for any size, and test it without a file.

### Solution

```java
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class Main {
    static long countLines(InputStream in) throws IOException {
        BufferedReader reader = new BufferedReader(
            new InputStreamReader(in, StandardCharsets.UTF_8));
        return reader.lines().filter(line -> !line.isBlank()).count();
    }

    public static void main(String[] args) throws IOException {
        byte[] sample = "one\n\n  \ntwo\n".getBytes(StandardCharsets.UTF_8);
        try (InputStream in = new ByteArrayInputStream(sample)) {
            System.out.println(countLines(in));
        }
    }
}
```

Output:
```text
2
```

The method takes the general type `InputStream`, so it works for files, network data and memory. It does not close the stream, because the code that opened it should also close it.

### Key points

- Streams carry bytes, and readers and writers carry characters.
- A charset connects the two, so name it, normally UTF-8.
- Wrap file streams in a buffer, or use `transferTo`.
- Load files from your jar with `getResourceAsStream`.
- Never deserialize untrusted data with `ObjectInputStream`.

### Questions

Question: What is the difference between an InputStream and a Reader?
Answer: An InputStream gives bytes, a Reader gives characters. An InputStreamReader connects them and needs a charset to know how bytes become characters. Use streams for binary data and readers for text.

Question: What does transient mean?
Answer: The field is skipped when the object is serialized. After reading it has its default value, such as null. Use it for secrets, caches and objects that cannot be serialized, and rebuild them after reading if needed.

Question: Why is Java deserialization a security risk?
Answer: The incoming bytes decide which classes are created and which of their methods run while reading. With the right classes on the classpath, an attacker can chain these calls and run code. Use JSON or another data format, or an ObjectInputFilter with a list of allowed classes.

Question: A file shows two strange characters where one accented letter should be. What happened?
Answer: The file was written in UTF-8, where such a letter takes two bytes, and read with a charset that uses one byte for each character. Read it with StandardCharsets.UTF_8.
