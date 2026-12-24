---
title: Interview preparation
level: advanced
---

## Output puzzles and short answers
PowerShell interviews are usually part of an interview for system administration, cloud or DevOps work. Expect short questions about the pipeline and errors, a few lines whose output you must explain, and one task to solve while you talk.

### Answers to have ready

| Topic | The core |
|---|---|
| pipeline | passes objects, one at a time |
| `$_` | the current object in a script block |
| `Where-Object`, `Select-Object` | choose rows, choose properties |
| terminating error | stops and can be caught, `-ErrorAction Stop` makes one |
| `$LASTEXITCODE` | result of a native program |
| advanced function | `[CmdletBinding()]`, common parameters, validation |
| `begin`, `process`, `end` | once, for each object, once |
| remoting | code runs there, copies come back, `$using:` sends values |
| execution policy | prevents accidents, is not a security wall |
| module | exported functions, private helpers, a version |

Add one sentence from practice to each answer: "I put `$ErrorActionPreference = 'Stop'` at the top of deploy scripts, because a failed copy must not lead to a restart."

### Puzzle 1: what does the function return?

```powershell
function Get-Value {
    'start'
    $x = 5
    $x
    return $x + 1
    'never'
}
$result = Get-Value
$result.Count
$result[-1]
```

Output:
```text
3
6
```

The text `'start'`, the value `5` and the value `6` all go out. `$x = 5` is an assignment and gives nothing. The last line is never reached.

### Puzzle 2: comparing with a list

```powershell
$a = 1, $null, 3
if ($a -eq $null) { 'yes' } else { 'no' }
if ($null -eq $a) { 'yes' } else { 'no' }
@($a -eq $null).Count
[bool]@(0)
[bool]@(0, 0)
```

Output:
```text
no
no
1
False
True
```

`$a -eq $null` filters the list and gives one item, `$null`, which counts as false. The first line says "no" for the wrong reason. In a condition, a list with one item takes the value of that item, and a list with two or more items is always true.

### Puzzle 3: references

```powershell
$first = @{ port = 80 }
$second = $first
$second.port = 443
$first.port

$copy = $first.Clone()
$copy.port = 8080
$first.port

$list = 1, 2
$other = $list
$other += 3
$list.Count
```

Output:
```text
443
443
2
```

A hashtable is a reference, so both names point to one table. `Clone` makes a separate table for the first level. `+=` on an array builds a new array and moves only the name `$other` to it.

### Puzzle 4: the left side decides

```powershell
'10' -gt 9
10 -gt '9'
'2' * 3
'a' + 1 + 2
1 + '2' + '3'
```

Output:
```text
False
True
222
a12
6
```

In the first line the left side is text, so `9` becomes text too, and `'10'` comes before `'9'` in the alphabet. In the second line both are numbers. A text times three repeats it.

### Puzzle 5: scope and the pipeline

```powershell
$total = 0
1..3 | ForEach-Object { $total += $_ }
$total

function Add-All { 1..3 | ForEach-Object { $total += $_ } }
Add-All
$total

$total = 0
& { $total += 5 }
$total
```

Output:
```text
6
6
0
```

`ForEach-Object` runs its block in the current scope, so the first loop changes `$total`. A function has its own scope, and its changes stay inside. The call operator `&` also gives a block its own scope. A dot in place of `&` would run it in the current one.

### Puzzle 6: numbers and quotes

```powershell
[int]'0x1F'
7 / 2
[int](7 / 2)
7 % 3
"$(1 + 1) and '$('x' * 3)'"
'{0:P0}' -f 0.25 -replace '\s'
```

Output:
```text
31
3.5
4
1
2 and 'xxx'
25%
```

Division gives a fraction when needed, unlike in many languages. `[int]3.5` rounds to the even number 4. Single quotes inside double quotes have no special meaning, so the expression still runs.

### How to solve a task aloud

1. Repeat the task and ask about size, systems and what "done" means.
2. Say which objects flow through the pipeline.
3. Write the reading part first and look at its properties with `Get-Member`.
4. Add filters early and the display last.
5. Name what can fail, and add `-WhatIf` for changes.

### Exercise

Explain without running it what this prints, then check: `$x = 'b', 'a' | Sort-Object; $x[0]; $y = 'a' | Sort-Object; $y[0]; $y.Length`.

### Solution

```powershell
$x = 'b', 'a' | Sort-Object; $x[0]
$y = 'a' | Sort-Object; $y[0]; $y.Length
$z = @('abc' | Sort-Object); $z[0]; $z.Length
```

Output:
```text
a
a
1
abc
1
```

`$y` is the text `a`, so index 0 is its only letter and `Length` is the length of the text. It looks right by accident. With `@( )` the index gives the whole item, and `Length` counts items.

### Key points

- Say **why** a line behaves as it does, not only what it prints.
- The left operand decides the type of a comparison.
- A list in a condition is judged by its only item, or is true if it has two or more.
- Hashtables are shared by assignment, and `+=` on an array makes a new array.

### Questions

Question: Is a PowerShell array passed to a function by value or by reference?
Answer: The parameter gets a reference to the same array, so changing an existing item inside is visible outside. Adding with += builds a new array for the local name only. A type on the parameter that forces a conversion also creates a new array.

Question: What is the difference between ForEach-Object and foreach?
Answer: foreach is a statement that loops over a collection in memory, is fast, and supports break and continue. ForEach-Object is a command that receives objects one at a time from the pipeline, so it can start before all data is there and can feed the next command.

Question: What does $? tell you, and why is it risky?
Answer: It is true if the last command succeeded. Every command resets it, even one that only prints, so by the time you check it, it may describe something else. For native programs use $LASTEXITCODE, and for cmdlets use try with -ErrorAction Stop.

Question: How do you find all methods and properties of an unknown object?
Answer: Pipe it to Get-Member. To see the values too, use Select-Object with a star, or Format-List with a star, because the normal view shows only some properties.

## Scenarios with full answers
Longer questions test how you work. There is no single right answer. A good answer states what you would check first, shows the command, and names a risk.

### Scenario 1: clean up old logs on 200 servers

"Disks fill up. Remove logs older than 30 days on all servers, every night."

Start with the safe version on one server, and show what would be deleted:

```powershell
$limit = (Get-Date).AddDays(-30)
Get-ChildItem -LiteralPath 'D:\Logs' -Filter *.log -File -Recurse |
    Where-Object LastWriteTime -lt $limit |
    Remove-Item -WhatIf
```

Then turn it into a function with `SupportsShouldProcess`, parameters for path and days, and a guard: the days have a `ValidateRange` that starts above 0, because `-Days 0` would delete everything. Put it on the servers as a scheduled task, delivered by your configuration tool, or call it with `Invoke-Command` from one place. The function returns one object per server with the number of files and the bytes freed. A failed server must appear in the report and not vanish. Last, ask why the logs grow. Log rotation in the application may be the better fix.

### Scenario 2: create accounts from a CSV file

"HR sends a CSV file with new colleagues each week. Create their accounts."

```powershell
$rows = Import-Csv -Path ./new-users.csv
$result = foreach ($row in $rows) {
    $state = 'created'
    try {
        if (-not $row.Email) { throw 'no email' }
        if (Get-ADUser -Filter "mail -eq '$($row.Email)'") {
            $state = 'exists'
        } else {
            New-ADUser -Name $row.Name -EmailAddress $row.Email `
                -Department $row.Department -ErrorAction Stop
        }
    } catch {
        $state = "failed: $($_.Exception.Message)"
    }
    [pscustomobject]@{ Email = $row.Email; State = $state }
}
$result | Export-Csv -Path ./result.csv
```

Points that impress: check the columns before the loop, handle each row alone so that one bad row does not stop the rest, and write a result per row. The script can run twice without harm, because it checks whether the account exists. That property is called **idempotent**. Mention that a name with a quote sign, such as `O'Neil`, would break a filter text, so validate the address with a pattern first. New accounts start with a random password that must be changed at the first sign-in, and the password never goes into the result file.

### Scenario 3: the script works by hand but not at night

Work through the differences. The task runs as another user, so rights and mapped drives differ. It has no profile, so functions and modules may be missing. Its working folder is different, so relative paths fail. It may start `powershell` 5.1 and not `pwsh`. Nobody can answer a prompt. Find proof before you change anything: start the command with `-NoProfile -NonInteractive`, write a transcript, and look at the last result code of the task. Then fix it with full paths built from `$PSScriptRoot`, `#Requires` lines and an exit code.

### Scenario 4: a slow report

"A report over 80,000 files and 80,000 database rows takes two hours."

Measure the parts with `Measure-Command` first. Typical findings are `+=` in the loop, a search with `Where-Object` inside a loop, and one web or database call per item. The answers are loop output, a hashtable keyed by the id, and a single query for all rows. Parallel work comes last, because it hides a bad method and puts more load on the other systems.

### Scenario 5: a deploy script that must not stop halfway

"Your script copies a new version to four servers and restarts the service."

A strong answer describes an order. Test everything that can be tested before the first change: files, rights, free space. Take one server out of the load balancer, stop the service, copy to a **new** folder, switch, start and check a health address. Only then continue with the next one. On an error, stop, and leave the untouched servers in service. Keep the old folder, so going back is one switch. In code, that means `$ErrorActionPreference = 'Stop'`, `try` with `finally` around each server, a check of `$LASTEXITCODE` after native tools, and `Start-Transcript` for the record.

### Exercise

You are asked: "Find the five largest files under a folder, and show their size in MB." Say your answer aloud, then write it. Name one problem that can happen.

### Solution

```powershell
Get-ChildItem -LiteralPath $folder -File -Recurse -ErrorAction SilentlyContinue |
    Sort-Object Length -Descending |
    Select-Object -First 5 FullName, @{
        Name = 'MB'; Expression = { [math]::Round($_.Length / 1MB, 1) }
    }
```

Folders without read access give errors. Here they are skipped, and you should say so, because the answer may then be incomplete. `-ErrorVariable missed` would collect them, so the report can count them. `Sort-Object Length -Top 5 -Descending` needs less memory in PowerShell 7.

### Key points

- Show a dangerous change with `-WhatIf` before you run it.
- Handle each item alone, and report created, existing and failed ones.
- Make scripts safe to run twice.
- For "works by hand but not at night", compare user, profile, folder, version and prompts.
- Fix the method before you add parallel work.

### Questions

Question: What does it mean that a script is idempotent, and how do you get there?
Answer: Running it twice gives the same final state as running it once. You check the present state before each change, for example whether the user or folder exists, and act only on the difference. It lets you rerun after a failure without damage.

Question: You must restart a service on 100 servers. How do you do it safely?
Answer: Test on one server with -WhatIf and then for real. Use Invoke-Command with the list of names, work in small groups so the service stays available, return one result object per server, and check the state after the restart. Collect failures with -ErrorVariable and handle them separately.

Question: A colleague's script contains a password in plain text. What do you do?
Answer: Treat the password as leaked and change it, because it is also in the version history and in copies. Then move it to a vault or replace it with a managed identity, limit the rights of the account, and add PSScriptAnalyzer or a secret scan to the build.

Question: When would you not use PowerShell?
Answer: For a long-running service, for heavy calculation or for a large application, a compiled language with good tooling fits better. To keep hundreds of servers in a wanted state, a configuration tool is better than your own scripts. PowerShell is best for gluing systems together and for administration.
