---
title: First steps
level: basic
---

## Commands, help and members
PowerShell is two things in one: a **shell**, where you type commands and see results, and a **programming language**, where you save those commands in a file and run them again. People use it to manage computers: users, services, files, cloud resources and builds.

There are two products with almost the same name. **Windows PowerShell 5.1** comes with Windows and is started with `powershell`. **PowerShell 7** is the newer one. You install it yourself, you start it with `pwsh`, and it runs on Windows, Linux and macOS. This course teaches PowerShell 7 and says where 5.1 differs.

### Verb and noun

A PowerShell command is called a **cmdlet** (say "command-let"). Its name is a verb, a dash and a singular noun: `Get-Process`, `Stop-Service`, `New-Item`. The verbs come from a fixed list, so you can often guess a name.

```powershell
Get-Date
Get-ChildItem -Path C:\Logs -Filter *.log
Stop-Process -Name notepad
```

After the name come **parameters**. `-Path` is a parameter name and `C:\Logs` is its value, called the argument. Some parameters are **switches** that need no value, such as `-Recurse`. Names are not case-sensitive, and the Tab key completes them. Some parameters also work by position, so `Get-ChildItem C:\Logs` means the same as the line with `-Path`.

### Three commands that teach you the rest

You do not need to remember hundreds of commands. You need these three.

| Command | What it answers |
|---|---|
| `Get-Command` | Which commands exist? |
| `Get-Help` | What does this one do, and with which parameters? |
| `Get-Member` | What is inside the result that I got? |

```powershell
Get-Command -Noun Service
Get-Command -Verb Get -Noun *Item*
Get-Help Get-Service -Examples
Get-Service | Get-Member -MemberType Property
```

The `|` sign is the pipe. It sends the result of the left command to the right command. `Get-Member` then lists what the result has: **properties**, which are named values such as `Status`, and **methods**, which are actions such as `Stop()`. This is the key idea of PowerShell: a command returns **objects** with named parts, not lines of text. Run `Update-Help` once to download the full help texts.

### Read a value from an object

You read a property with a dot. A command in round brackets runs first, and then you can use the dot on its result.

```powershell
$text = 'PowerShell'
$text.Length
$text.ToUpper()
(Get-Item -Path .).PSIsContainer
```

Output:
```text
10
POWERSHELL
True
```

`$text` is a **variable**, a name for a value. `Length` is a property and has no brackets. `ToUpper()` is a method and always needs them. `Get-Item -Path .` gives the current folder, and `PSIsContainer` says whether an item can hold other items.

### Aliases

Short names such as `ls`, `cd`, `?` and `%` are **aliases**. They are fine while you type. In a saved script write the full name, because others read it more easily, and because some aliases do not exist on Linux and macOS. There, `ls` runs the system's own program. `Get-Alias` shows what a short name means.

### Run a script

Save commands in a file that ends in `.ps1` and run it with a path: `./report.ps1`, or `.\report.ps1` on Windows. The name alone does not work, so that a file in the current folder can never take the place of a real command by accident.

On Windows, an **execution policy** decides whether script files may run. `RemoteSigned` is a common choice: your own scripts run, and scripts marked as downloaded from the internet must be signed. The policy stops accidents. It is not a security wall, because a user can type the same commands by hand.

```powershell
Get-ExecutionPolicy
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

Most people write scripts in Visual Studio Code with the PowerShell extension, which adds completion, warnings and a debugger.

### Exercise

You want to find out how to compress a folder, and you know no command for it. Write the lines that find the command, show its examples and list the parameters.

### Solution

```powershell
Get-Command -Noun *Archive*
Get-Help Compress-Archive -Examples
(Get-Command Compress-Archive).Parameters.Keys
```

The first line searches by noun with wildcards and finds `Compress-Archive` and `Expand-Archive`. The last line shows that even a command is described by an object: `Parameters` is a property of it.

### Key points

- Commands are named verb-noun, and `Get-Command` finds them by either part.
- `Get-Help` explains a command, and `Get-Member` shows the properties and methods of a result.
- PowerShell passes objects, so you read values by name and not by position in a line of text.
- Windows PowerShell 5.1 is part of Windows, and PowerShell 7 (`pwsh`) is the newer version for all systems.

### Questions

Question: You have never used a certain command. How do you find out what it does and what it returns?
Answer: Use Get-Command to find it by verb or noun and Get-Help to read how to use it. Then pipe its output to Get-Member to see the properties and methods of the objects it returns.

Question: What is the difference between Windows PowerShell and PowerShell 7?
Answer: Windows PowerShell 5.1 ships with Windows, runs on the .NET Framework and gets no new features. PowerShell 7 is built on modern .NET, runs on Windows, Linux and macOS, and adds features such as ForEach-Object -Parallel and the ternary operator. Both can be installed side by side.

Question: Is the execution policy a security feature?
Answer: No, it protects against running a script by accident. A user can still paste the commands or start pwsh with another policy, so real control needs user rights and application control.

Question: Why should a saved script use full command names and not aliases?
Answer: Full names are easier to read, and aliases can differ between systems and users. For example, ls is not an alias on Linux and runs the native program there.

## Variables, types and strings
A variable starts with a dollar sign, and you create it by giving it a value. Nothing needs to be declared first.

```powershell
$name = 'api-01'
$port = 8080
$ratio = 0.75
$isLive = $true
$owner = $null

$port.GetType().Name
$ratio.GetType().Name
$name.GetType().Name
$isLive.GetType().Name
```

Output:
```text
Int32
Double
String
Boolean
```

PowerShell is built on .NET, so every value has a .NET type. `$true` and `$false` are the two **booleans**, and `$null` means no value.

### Common types

| Type | Written as | Example |
|---|---|---|
| whole number | `[int]`, `[long]` | `42` |
| decimal fraction | `[double]` | `0.75` |
| exact decimal, for money | `[decimal]` | `19.99d` |
| text | `[string]` | `'ok'` |
| yes or no | `[bool]` | `$true` |
| date and time | `[datetime]` | `Get-Date` |

Numbers can have a size suffix: `2MB` is 2097152. This helps when you compare file sizes.

A type in brackets before a value **converts** it. A type before the variable name fixes the type for good, so a wrong value causes an error later.

```powershell
[int]'25' + 5
'25' + 5
5 + '25'
[int]2.5
[int]3.5
[datetime]'2026-03-01' -lt [datetime]'2026-04-01'
```

Output:
```text
30
255
30
2
4
True
```

Two rules explain this. First, the **left** side decides: with text on the left, `+` joins text, and with a number on the left, it adds. Second, a conversion to `[int]` rounds to the nearest whole number, and a half goes to the nearest **even** number. Use `[math]::Floor(2.5)` to cut the fraction off. The form `[type]::Name()` calls a method that belongs to the type itself.

### Single and double quotes

Single quotes keep text exactly as you wrote it. Double quotes replace variables with their values. This is called **string expansion**.

```powershell
$user = 'mina'
$file = Get-Item -Path .
$prices = @{ tea = 3 }

'Hello $user'
"Hello $user"
"Folder: $($file.PSIsContainer)"
"Tea costs $($prices['tea']) coins"
"A `$ sign and a tab:`tend"
```

Output:
```text
Hello $user
Hello mina
Folder: True
Tea costs 3 coins
A $ sign and a tab:	end
```

Inside double quotes only a simple variable name is replaced. For a property, an index or any calculation, use `$( )`, which runs the code inside and puts the result in the text. Without it, `"$file.Name"` prints the file and then the letters `.Name`. This is one of the most common beginner bugs.

The backtick `` ` `` is the escape character. `` `n `` is a new line and `` `t `` is a tab. Paths need no escaping, because the backslash is a normal character in PowerShell.

> Write a variable that is followed by a colon as `"${name}: ok"`. Without the braces, PowerShell reads `$name:` as the start of a scope name.

### Longer text and formatting

A **here-string** holds several lines. It starts with `@"` at the end of a line, and the closing `"@` must be the first thing on its own line. The `-f` operator puts values into numbered places.

```powershell
$city = 'Oslo'
$body = @"
Dear team,
the "$city" office is open.
"@
$body
'{0} has {1:N2} GB free' -f 'disk1', 12.3456
'{0:D4}' -f 42
'[{0,-6}][{1,6}]' -f 'left', 'right'
```

Output:
```text
Dear team,
the "Oslo" office is open.
disk1 has 12.35 GB free
0042
[left  ][ right]
```

`N2` means a number with two decimals, `D4` means four digits, and `,-6` or `,6` sets a width, with the minus sign for left alignment. `N2` follows the language settings of the computer, so some systems print a comma.

### Useful string methods

Text has methods from .NET: `.Trim()`, `.ToUpper()`, `.Replace('a', 'b')`, `.StartsWith('x')`, `.Contains('x')`, `.Substring(0, 3)`. A string never changes. Each method returns a new one, so save the result: `$name = $name.Trim()`. These methods are case-sensitive, while most PowerShell operators are not.

### Exercise

Given `$server = '  WEB-07 '` and `$usedBytes = 3221225472`, print `web-07 uses 3 GB`. Remove the spaces, use lower case, and calculate the gigabytes.

### Solution

```powershell
$server = '  WEB-07 '
$usedBytes = 3221225472
$clean = $server.Trim().ToLower()
"$clean uses $($usedBytes / 1GB) GB"
```

Output:
```text
web-07 uses 3 GB
```

`1GB` is a number, so a division gives gigabytes. The calculation needs `$( )` because it is more than a variable name.

### Key points

- The left side of `+` decides between adding numbers and joining text.
- Single quotes are literal, and double quotes replace variables.
- Use `$( )` inside double quotes for properties, indexes and calculations.
- `[int]` rounds halves to the nearest even number and does not cut.
- Strings do not change, so keep the value that a method returns.

### Questions

Question: What is the difference between single and double quotes?
Answer: Single quotes keep the text exactly as written. Double quotes replace variables and `$( )` expressions with their values and understand escapes such as a backtick with n for a new line.

Question: Why does "$file.Name" print the wrong thing, and how do you fix it?
Answer: In a double-quoted string only the variable itself is replaced, so .Name stays as text. Write "$($file.Name)", which evaluates the whole expression.

Question: What do '10' + 5 and 10 + '5' give?
Answer: The first gives the text 105, because a string on the left makes + join text. The second gives the number 15, because a number on the left makes PowerShell convert the right side to a number.

Question: Why does [int]2.5 give 2?
Answer: The conversion rounds a half to the nearest even number, so 2.5 becomes 2 and 3.5 becomes 4. Use [math]::Floor to cut the fraction or [math]::Round with the AwayFromZero option for school rounding.

## Comparisons, choices and patterns
Scripts must decide: is the disk nearly full, does the name fit, is the value missing? PowerShell uses **words** for comparison, because the signs `>` and `<` already have another job. `>` sends output to a file, so `if ($a > 5)` creates a file named `5`.

### The operators

| Operator | Meaning |
|---|---|
| `-eq`, `-ne` | equal, not equal |
| `-gt`, `-ge`, `-lt`, `-le` | greater, greater or equal, less, less or equal |
| `-like`, `-notlike` | matches a wildcard pattern with `*` and `?` |
| `-match`, `-notmatch` | matches a regular expression |
| `-contains`, `-in` | a list holds a value, a value is in a list |
| `-and`, `-or`, `-not` or `!` | combine conditions |

Text comparison ignores upper and lower case. Put a `c` in front for the strict form: `-ceq`, `-clike`, `-cmatch`.

```powershell
'ABC' -eq 'abc'
'ABC' -ceq 'abc'

$numbers = 1, 2, 2, 3
($numbers -eq 2).Count
$numbers -contains 3
'report.txt' -like '*.txt'

$missing = $null
$null -eq $missing
```

Output:
```text
True
False
2
True
True
True
```

The third result surprises people. With a **list on the left**, `-eq` works as a filter and returns the matching items. So write `$null -eq $value`, with `$null` on the left. If `$value` is a list, the other order filters the list and does not answer your question. To ask whether a list holds an item, use `-contains`.

### if and switch

```powershell
$free = 12

if ($free -lt 5) {
    'critical'
} elseif ($free -lt 20) {
    'low'
} else {
    'fine'
}

$label = $free -ge 10 ? 'enough' : 'short'
$label
```

Output:
```text
low
enough
```

The last form, `condition ? a : b`, is the **ternary operator**. It needs PowerShell 7.

In a condition, some values count as false: `$false`, `$null`, `0`, the empty string and an empty list. Everything else is true, also the text `'False'`, because it is not empty.

`switch` compares one value with many. It checks **every** case, and it does not stop at the first match unless you write `break`. With a list, it runs once for each item.

```powershell
switch -Wildcard ('error-disk', 'info-start', 'note') {
    'error*' { "alarm: $_" }
    '*disk*' { "disk team: $_" }
    'info*'  { "log: $_" }
    default  { "skip: $_" }
}
```

Output:
```text
alarm: error-disk
disk team: error-disk
log: info-start
skip: note
```

`$_` is the current item. You will meet it again in the pipeline. The first text matched two cases, so two lines came out.

### Regular expressions

A **regular expression** is a pattern that describes text. `\d` is a digit, `\w` a letter, digit or underscore, `\s` a space, `+` means one or more, `*` zero or more, `^` the start and `$` the end. Round brackets **capture** a part. After a successful `-match` on a single text, the captured parts are in the table `$Matches`.

```powershell
$line = '2026-03-14 ERROR disk full'

if ($line -match '^(?<day>\S+) (?<level>[A-Z]+) (?<text>.+)$') {
    "$($Matches.level) on $($Matches.day): $($Matches.text)"
}
'a1b22c' -replace '\d+', '#'
'Larsen, Mina' -replace '(\w+), (\w+)', '$2 $1'
('red; green;blue' -split ';\s*') -join '|'
```

Output:
```text
ERROR on 2026-03-14: disk full
a#b#c
Mina Larsen
red|green|blue
```

`(?<day>...)` gives a capture a name. In `-replace`, `$1` and `$2` stand for the captures. Keep that text in **single quotes**, or PowerShell puts its own variables there first.

> A failed `-match` does not clear `$Matches`. Read it only inside the `if`, or you may use parts of an older match.

`-replace` uses patterns, while the method `.Replace()` uses plain text. `'1.2.3' -replace '.', '-'` gives five dashes, because a dot means any character. Write `'\.'`, or build a safe pattern with `[regex]::Escape($text)`.

### Exercise

Write an `if` that accepts host names of the form `web-` or `api-` followed by exactly two digits, and prints the number as an integer. Test it with `api-07` and `db-01`.

### Solution

```powershell
foreach ($hostName in 'api-07', 'db-01') {
    if ($hostName -match '^(web|api)-(\d{2})$') {
        "$hostName has number $([int]$Matches[2])"
    } else {
        "$hostName is not valid"
    }
}
```

Output:
```text
api-07 has number 7
db-01 is not valid
```

`^` and `$` force the whole text to fit, so `my-api-071` is refused. The name `$hostName` is used because `$Host` is a built-in variable.

### Key points

- Comparison operators are words, and text comparison ignores case unless you add `c`.
- With a list on the left, `-eq` filters, so write `$null -eq $value`.
- `switch` runs every matching case unless you use `break`.
- `-match` fills `$Matches` only when it succeeds.
- `-replace` works with patterns, and `.Replace()` with plain text.

### Questions

Question: Why do people write $null on the left side of a comparison?
Answer: If the left side is a list, -eq filters it and returns the matching items instead of true or false. With $null on the left you always get a plain true or false answer.

Question: What is the difference between -contains, -in and -like?
Answer: -contains asks whether a list on the left holds exactly this value, and -in is the same question with the sides swapped. -like compares one text with a wildcard pattern. So 'report' -contains 'port' is false, because it does not search inside text.

Question: What happens when several cases of a switch match?
Answer: All of them run, in order. Add break to stop after the first match. If the input is a list, switch handles each item, and continue moves on to the next one.

Question: A script says if ($count > 10) and is always false. What is wrong?
Answer: The > sign redirects output to a file named 10, and the expression itself gives nothing, which counts as false. The comparison must be $count -gt 10.

## Arrays, hashtables and loops
A script usually works with many things of one kind. An **array** is an ordered list. A **hashtable** stores values under names, called keys.

### Arrays

You make an array with commas or with `@( )`. The first item has the index 0, and `-1` is the last.

```powershell
$servers = 'web', 'api', 'log'
$servers[0]
$servers[-1]
$servers[0..1] -join ' and '
$servers.Count
$servers += 'db'
$servers.Count
```

Output:
```text
web
log
web and api
3
4
```

`0..1` is a **range**, a quick way to write a list of whole numbers. An index that does not exist gives `$null` and no error.

`+=` looks as if it adds to the array. An array has a fixed size, so PowerShell builds a new array and copies everything. That is fine for ten items and slow for ten thousand. When a list must grow, use a generic list from .NET:

```powershell
$found = [System.Collections.Generic.List[string]]::new()
$found.Add('a.log')
$found.Add('b.log')
$found.Count
```

Output:
```text
2
```

### One item or many

A command that finds three things gives an array. A command that finds one thing gives just that thing, and with no result you get `$null`. Wrap the call in `@( )` when you need a list in every case.

```powershell
$one = 'web', 'api' | Where-Object { $_ -eq 'web' }
$one.GetType().Name
$list = @('web', 'api' | Where-Object { $_ -eq 'web' })
$list.GetType().Name
$one[0]
$list[0]
```

Output:
```text
String
Object[]
w
web
```

`$one` is a text, so its item 0 is the first letter. This bug appears only on the day when exactly one item is found.

### Hashtables

```powershell
$ports = @{ web = 443; api = 8080 }
$ports['log'] = 9000
$ports.api
$ports.ContainsKey('db')

foreach ($name in $ports.Keys | Sort-Object) {
    "$name -> $($ports[$name])"
}
```

Output:
```text
8080
False
api -> 8080
log -> 9000
web -> 443
```

A hashtable has no fixed order. Write `[ordered]@{ ... }` to keep the order in which you added the keys. Looking up a key takes about the same time for ten keys and for a million, so a hashtable is the right tool for "find the record with this id".

A hashtable can also hold the parameters of a command. Use `@` in place of `$` when you pass it. This is called **splatting**, and it keeps long calls readable.

```powershell
$options = @{ Path = '.'; Filter = '*.none'; File = $true }
@(Get-ChildItem @options).Count
```

Output:
```text
0
```

### Custom objects

For rows of data, use an object with named properties. Most of your own functions should return such objects.

```powershell
$item = [pscustomobject]@{ Name = 'api'; Port = 8080 }
$item.Port += 1
"$($item.Name) $($item.Port)"
```

Output:
```text
api 8081
```

### Loops

| Loop | Use it when |
|---|---|
| `foreach ($x in $list) { }` | you have a list in a variable |
| `for ($i = 0; $i -lt 3; $i++) { }` | you need the index |
| `while (condition) { }` | you do not know how often |
| `do { } while (condition)` | the body must run at least once |
| `ForEach-Object { }` | items come through the pipeline |

`break` leaves the loop, and `continue` goes to the next round. A loop can also produce values, and you can store all of them at once:

```powershell
$squares = foreach ($n in 1..5) {
    if ($n -eq 3) { continue }
    $n * $n
}
$squares -join ','
```

Output:
```text
1,4,16,25
```

Any value that nobody catches becomes output. So the loop needs no `+=`, and it is faster.

> Do not add or remove keys of a hashtable while you loop over `$table.Keys`. PowerShell stops with an error. Loop over a copy, `@($table.Keys)`.

### Exercise

Count how often each word appears in `'red', 'blue', 'red', 'green', 'red'`. Use a hashtable, and print the words in alphabetical order, for example `red: 3`.

### Solution

```powershell
$count = @{}
foreach ($word in 'red', 'blue', 'red', 'green', 'red') {
    $count[$word] += 1
}
foreach ($word in $count.Keys | Sort-Object) {
    "${word}: $($count[$word])"
}
```

Output:
```text
blue: 1
green: 1
red: 3
```

A missing key gives `$null`, and `$null + 1` is 1, so no first check is needed. The braces in `${word}` keep the colon out of the variable name.

### Key points

- `+=` on an array copies the whole array, so use loop output or a generic list for many items.
- A single result is not an array. Use `@( )` when you need one.
- A hashtable finds a value by key fast, and `[ordered]` keeps the order.
- Splatting passes a hashtable as parameters: `Command @options`.
- A value that is not captured becomes output, also from a loop.

### Questions

Question: Why does $result[0] sometimes return a single letter?
Answer: The command returned only one string, so $result is that string and not an array, and index 0 is its first character. Wrap the call in @( ) so that the result is always an array.

Question: What is splatting?
Answer: You put parameter names and values into a hashtable and pass it with @ in place of $. Long calls become readable, and you can build the set of parameters step by step, for example adding Credential only when one was given.

Question: When do you choose a hashtable over an array?
Answer: When you look things up by a name or an id. The lookup time does not grow with the number of items, while searching an array checks one item after another.

Question: What is the difference between a hashtable and a pscustomobject?
Answer: A hashtable is a lookup table whose keys can change at any time. A pscustomobject is one record with named properties, which the pipeline commands, such as Sort-Object and Export-Csv, use as columns.
