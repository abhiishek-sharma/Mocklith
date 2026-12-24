---
title: Administration, remoting and speed
level: advanced
---

## Processes, services, logs, jobs and web calls
This lesson covers the work that administrators do every day. Some commands exist only on Windows. The table says which.

### Look at the system

| Task | Command | Windows only |
|---|---|---|
| running programs | `Get-Process`, `Stop-Process -Id 42` | no |
| services | `Get-Service`, `Restart-Service` | yes |
| hardware and system data | `Get-CimInstance Win32_OperatingSystem` | yes |
| event log | `Get-WinEvent` | yes |
| disks | `Get-PSDrive -PSProvider FileSystem` | no |
| network test | `Test-Connection`, `Test-NetConnection` | second one yes |
| users in Active Directory | `Get-ADUser` (its own module) | yes |

**CIM** is a standard way to describe a computer as classes with properties. `Get-CimInstance` replaced the older `Get-WmiObject`, which PowerShell 7 no longer has.

```powershell
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType = 3' |
    Select-Object DeviceID, @{
        Name = 'FreePercent'
        Expression = { [math]::Round(100 * $_.FreeSpace / $_.Size) }
    }

Get-WinEvent -FilterHashtable @{
    LogName = 'System'; Level = 2; StartTime = (Get-Date).AddDays(-1)
} -MaxEvents 20 | Select-Object TimeCreated, Id, Message
```

`-Filter` and `-FilterHashtable` make the system itself choose the rows. That is the "filter left" rule again. Reading the whole event log and using `Where-Object` can take minutes.

### Dates

```powershell
$start = [datetime]'2026-01-30'
$start.AddDays(3).ToString('yyyy-MM-dd')
$span = [datetime]'2026-03-01' - $start
$span.TotalDays
$start -lt (Get-Date '2026-02-01')
```

Output:
```text
2026-02-02
30
True
```

The difference of two dates is a **TimeSpan** with properties such as `TotalDays` and `TotalMinutes`. Use a format such as `yyyy-MM-dd` in file names, because it sorts correctly.

### Run programs that are not PowerShell

Call a program by its name, and pass arguments with spaces between them. If the path is in a variable or has spaces, put the **call operator** `&` in front. Pass a list of arguments as an array. PowerShell gives each item to the program as one argument, so spaces and quotes inside it are safe.

```powershell
$program = 'pwsh'
$arguments = '-NoProfile', '-Command', "'hello from a child'"
$text = & $program @arguments
$text.ToUpper()
```

Output:
```text
HELLO FROM A CHILD
```

The output of a program arrives as an array of text lines. Never build a command line as text and run it with `Invoke-Expression`. If part of that text comes from a user, the user can run any command. This is a **command injection**, and `&` with an array avoids it.

### Background jobs and scheduled tasks

`Start-Job` runs a script block in another process, and your prompt stays free. `Start-ThreadJob` does the same in a thread, which starts faster.

```powershell
$job = Start-Job { 1..4 | Measure-Object -Sum | ForEach-Object Sum }
$sum = $job | Receive-Job -Wait -AutoRemoveJob
"sum is $sum"
```

Output:
```text
sum is 10
```

A job ends with your session. For work that must run every night, use the system's own scheduler: on Windows `Register-ScheduledTask`, and cron or a systemd timer on Linux.

```powershell
$action = New-ScheduledTaskAction -Execute 'pwsh.exe' `
    -Argument '-NoProfile -NonInteractive -File C:\Jobs\Clean-Logs.ps1'
$trigger = New-ScheduledTaskTrigger -Daily -At '02:30'
Register-ScheduledTask -TaskName 'Clean logs' -Action $action `
    -Trigger $trigger
```

The backtick at the end of a line continues the command. It must be the very last character. A space after it breaks the line, so prefer splatting for long calls.

### Call a web service

`Invoke-RestMethod` sends a web request and turns a JSON answer into objects. `Invoke-WebRequest` gives the whole response, with status code and headers.

```powershell
$headers = @{ Authorization = "Bearer $env:API_TOKEN" }
$body = @{ name = 'web-07'; size = 2 } | ConvertTo-Json

$servers = Invoke-RestMethod -Uri 'https://api.example.com/servers' `
    -Headers $headers -TimeoutSec 20 -MaximumRetryCount 3
$servers | Where-Object state -eq 'stopped' | Select-Object name

Invoke-RestMethod -Method Post -Uri 'https://api.example.com/servers' `
    -Headers $headers -Body $body -ContentType 'application/json'
```

An answer with a status such as 404 or 500 is a terminating error, so `try` catches it. In the `catch`, `$_.Exception.Response.StatusCode` gives the status. Set a time limit, and read tokens from the environment or a vault, never from the script.

### Exercise

A folder keeps one backup per day in files such as `db-2026-03-05.bak`. Given a list of names and the fixed day `2026-03-10`, print the names that are more than 3 days old.

### Solution

```powershell
$names = 'db-2026-03-05.bak', 'db-2026-03-07.bak', 'db-2026-03-09.bak'
$limit = ([datetime]'2026-03-10').AddDays(-3)

$names | Where-Object {
    $_ -match '(\d{4}-\d{2}-\d{2})' -and [datetime]$Matches[1] -lt $limit
}
```

Output:
```text
db-2026-03-05.bak
```

The limit is 7 March, and `-lt` keeps the file of that day. In a real script the day is `(Get-Date).Date`, and `Remove-Item -WhatIf` follows in the pipeline.

### Key points

- Let the source filter: `-Filter`, `-FilterHashtable`, `-Id`.
- Call programs with `&` and an array of arguments, and never with `Invoke-Expression` on user text.
- Jobs end with the session, so nightly work belongs in the system's scheduler.
- `Invoke-RestMethod` turns JSON into objects and throws for error statuses.

### Questions

Question: Why is Get-WinEvent with -FilterHashtable better than piping to Where-Object?
Answer: The event log service then returns only the matching events. With Where-Object, every event is read, turned into an object and mostly thrown away, which can take minutes on a busy server.

Question: Why is Invoke-Expression dangerous?
Answer: It runs any text as code. If part of the text comes from a user, a file or a web request, that person can add their own commands. Use the call operator with separate arguments, or a hashtable with splatting.

Question: What is the difference between Invoke-RestMethod and Invoke-WebRequest?
Answer: Invoke-RestMethod reads the body and returns objects for JSON or XML, which suits web services. Invoke-WebRequest returns the full response with status code, headers and raw content, which you need when those matter.

## Remoting sends copies of objects
An administrator with fifty servers does not sign in to each one. With **remoting**, you send a script block to other computers, it runs there, and the results come back.

On Windows, remoting uses a service called WinRM, and it is switched on by default on Windows Server. PowerShell 7 can also use SSH, which works between Windows, Linux and macOS.

| Command | Use |
|---|---|
| `Enter-PSSession web01` | an interactive prompt on one computer |
| `Invoke-Command -ComputerName a, b { }` | run a block on many at once |
| `New-PSSession` | a connection that you use again |
| `Invoke-Command -HostName a -UserName ops { }` | the same through SSH |
| `Copy-Item -ToSession $s` | copy files through the session |

### Variables stay at home

The block runs on the other computer, so it does not see your local variables. Write `$using:name` to send a value along.

```powershell
$days = 7
$session = New-PSSession -ComputerName 'server1', 'server2'

Invoke-Command -Session $session -ScriptBlock {
    $limit = (Get-Date).AddDays(-$using:days)
    Get-ChildItem -Path 'C:\Logs' -File |
        Where-Object { $_.LastWriteTime -lt $limit } |
        Select-Object Name, Length
}

Remove-PSSession $session
```

Each returned object has an extra property, `PSComputerName`, so you know where it came from. PowerShell contacts up to 32 computers at the same time, and `-ThrottleLimit` changes that. If one computer fails, the others go on.

### You get a copy

Results travel as text (XML) and are rebuilt on your side. This is called **serialization**. The copy keeps the properties, but usually not the methods, so calling `Stop()` on a returned service fails. You can see the effect without a second computer, because a background job uses the same way of sending results.

```powershell
$item = Start-Job { Get-Item -Path / } | Receive-Job -Wait -AutoRemoveJob
$item.PSObject.TypeNames[0]
$item.PSIsContainer
$null -eq ($item | Get-Member -Name Delete -MemberType Method)
```

Output:
```text
Deserialized.System.IO.DirectoryInfo
True
True
```

The type name starts with `Deserialized`, the property is there, and the method `Delete` is gone. So do the work inside the remote block, and return only the data that you need. That also saves network traffic.

### The double hop

You connect from your computer to server A, and from there you want to read a share on server B. Access is denied. This is the **double hop** problem: A knows who you are, but it was not given anything that it could show to B. Ways out:

- Copy what you need to A first, or let your own computer fetch it from B.
- Pass a credential into the block with `$using:` and use it there for the second step.
- Let the domain allow this exact step (resource-based constrained delegation).

Avoid CredSSP where you can, because it hands your full password to server A.

### Credentials and secrets

A **credential** object holds a user name and a password in a protected form. `Get-Credential` asks for one. Many commands accept it as `-Credential`.

> Never write a password in a script. It ends in the version history, in logs and on other people's screens.

For scripts that run alone, choose the first of these that you can have:

- An identity that needs no password, such as a group managed service account or a managed identity in the cloud.
- A vault. The module `Microsoft.PowerShell.SecretManagement` gives one set of commands, such as `Get-Secret`, for several vaults.
- A file made with `Export-Clixml`. On Windows it can be opened only by the same user on the same computer. On Linux and macOS it is **not** encrypted.

### Give away less

**Just Enough Administration** (JEA) lets a team run only certain commands on a server. You define an endpoint with the visible commands, for example `Restart-Service` for the print service only. People connect to it and need no administrator rights. Turn on **script block logging** as well. It records the code that was run in the event log, which helps after an incident.

### Exercise

You want the number of files in `/tmp` from the servers `s1` and `s2`, sorted by the count. Write the command, and return only one small object per server.

### Solution

```powershell
$result = Invoke-Command -ComputerName s1, s2 -ScriptBlock {
    [pscustomobject]@{
        Files = @(Get-ChildItem -Path /tmp -File).Count
    }
}
$result | Sort-Object Files -Descending |
    Select-Object PSComputerName, Files
```

The counting happens on each server, so a single number travels and not thousands of file objects. `PSComputerName` is added for you.

### Key points

- `Invoke-Command` runs a block on many computers at the same time.
- Use `$using:` to send local values into the block.
- Results are copies with properties and without live methods.
- The double hop fails because the first server cannot pass on your identity.
- Use managed identities or a vault, and never a password in the script.

### Questions

Question: You get a service object back from a remote computer, but its Stop method does not work. Why?
Answer: The object was turned into text for the trip and rebuilt as a copy that keeps properties but not live methods. Call the method inside the remote script block, where the real object exists.

Question: What is the double hop problem?
Answer: You remote to server A and from there try to reach server B, and access is denied, because A has no credential of yours to present to B. Move the data differently, pass an explicit credential into the block, or configure constrained delegation. CredSSP works but exposes the password to A.

Question: Why does a local variable have no value inside Invoke-Command?
Answer: The block runs in another session on another computer with its own variables. Use $using:name, or a param block together with -ArgumentList.

Question: How should a nightly script get its password?
Answer: Best is an identity without a password that people know, such as a managed service account or a cloud managed identity. Otherwise read the secret from a vault at run time. It should never be in the script, in the task's arguments or in the repository.

## Speed, parallel work and .NET
A script that is fine with a hundred items can take hours with a hundred thousand. Measure first, then change the slowest part.

```powershell
(Measure-Command { ./report.ps1 }).TotalSeconds
```

### Why += is slow

An array has a fixed size. `$result += $item` creates a new array and copies every item, so the work grows with the square of the number of items. Let the loop output its values, or use a generic list.

```powershell
$squares = foreach ($n in 1..5) { $n * $n }
$squares -join ','

$list = [System.Collections.Generic.List[int]]::new()
foreach ($n in 1..5) {
    if ($n % 2 -eq 1) { $list.Add($n) }
}
$list -join ','
```

Output:
```text
1,4,9,16,25
1,3,5
```

> PowerShell 7.5 made `+=` on arrays much faster. It still copies, so the advice stays the same, also because your script may run on an older version.

### Use a table for lookups

Two nested loops over 10,000 users and 10,000 orders make 100 million comparisons. Build a hashtable once, and then each lookup is a single step.

```powershell
$users = @(
    [pscustomobject]@{ Id = 1; Name = 'Mina' }
    [pscustomobject]@{ Id = 2; Name = 'Omar' }
)
$orders = @(
    [pscustomobject]@{ User = 2; Total = 40 }
    [pscustomobject]@{ User = 1; Total = 15 }
)

$byId = @{}
foreach ($user in $users) { $byId[$user.Id] = $user }
foreach ($order in $orders) { "$($byId[$order.User].Name) $($order.Total)" }
```

Output:
```text
Omar 40
Mina 15
```

This one change often turns hours into seconds. For "have I seen this value?", use `[System.Collections.Generic.HashSet[string]]`.

### Other habits that help

| Slow | Faster |
|---|---|
| `Get-ChildItem -Recurse` then `Where-Object Name -like` | `Get-ChildItem -Recurse -Filter` |
| `ForEach-Object { }` on a list in memory | the `foreach` statement |
| `Get-Content` line by line on a huge file | `switch -File` or `[IO.File]::ReadLines($path)` |
| `$text += "line"` in a loop | collect lines, then `-join` |
| one remote call per computer in a loop | one `Invoke-Command` with all names |

The `foreach` statement needs the full list in memory, while the pipeline handles one object at a time. So for a very large file the pipeline or `ReadLines` is the right choice, even if each step costs a little more. .NET methods use the folder in which the process started, not the current PowerShell location, so give them full paths.

### Parallel work

`ForEach-Object -Parallel` in PowerShell 7 runs the block for several items at once. Each run has its own **runspace**, a separate PowerShell environment inside the same process. It does not see your variables or functions, so bring values in with `$using:name`.

```powershell
$factor = 10
$results = 1..5 | ForEach-Object -Parallel {
    $_ * $using:factor
} -ThrottleLimit 3

($results | Sort-Object) -join ','
```

Output:
```text
10,20,30,40,50
```

`-ThrottleLimit` sets how many run at once, and the default is 5. Results arrive in any order, so sort them if the order matters. Starting a runspace has a cost. Parallel work helps when each item **waits** for something, such as a web request or a remote computer. For tiny calculations it is slower than a plain loop.

### Shared data

Several runs that change one ordinary hashtable at the same time can lose data or fail. Best is to share nothing: return values from the block, and collect them outside. When you need a shared table, use a type made for it.

```powershell
$seen = [System.Collections.Concurrent.ConcurrentDictionary[string, int]]::new()
'a', 'b', 'c' | ForEach-Object -Parallel {
    $table = $using:seen
    $null = $table.TryAdd($_, $_.Length)
}
($seen.Keys | Sort-Object) -join ' '
```

Output:
```text
a b c
```

### Jobs, threads and parallel

| Way | Runs in | Good for |
|---|---|---|
| `Start-Job` | another process | work that must be isolated |
| `Start-ThreadJob` | a thread | several different tasks |
| `ForEach-Object -Parallel` | threads | the same task for many items |
| `Invoke-Command -ComputerName` | other computers | work that belongs there |

### Exercise

You have a list of blocked names and a list of requests, both long. Print the requests whose name is not blocked, without nested loops. Test with blocked `'x', 'y'` and requests `'a', 'x', 'b'`.

### Solution

```powershell
$blocked = [System.Collections.Generic.HashSet[string]]::new(
    [string[]]('x', 'y'), [StringComparer]::OrdinalIgnoreCase)
$allowed = foreach ($name in 'a', 'X', 'b') {
    if (-not $blocked.Contains($name)) { $name }
}
$allowed -join ','
```

Output:
```text
a,b
```

A hash set answers `Contains` in one step for any size. .NET compares text with case by default, so the comparer is given, and `X` is found too. `$blocked -contains $name` on an array would search the whole array each time.

### Key points

- Measure with `Measure-Command` before you change anything.
- Replace `+=` by loop output or a list, and nested loops by a hashtable.
- Parallel runs help with waiting, not with tiny calculations.
- Return values from parallel blocks and do not change shared collections.

### Questions

Question: When does ForEach-Object -Parallel make a script slower instead of faster?
Answer: When each item needs very little work, the cost of runspaces is larger than the time saved. It helps most when each item spends its time waiting, for example for a network reply.

Question: Why is adding to an array with += slow in a long loop, and what do you use instead?
Answer: An array cannot grow, so each += builds a new array and copies all earlier items. Assign the output of the whole loop to a variable, or add to a generic list.

Question: A script compares two lists of 50,000 items with nested loops and runs for an hour. What do you change?
Answer: Put one list into a hashtable or hash set, keyed by the value that you compare, and loop once over the other. That is about 100,000 steps in place of 2.5 billion.

Question: When is the pipeline better than the foreach statement, although foreach is faster per item?
Answer: When the data does not fit in memory or arrives slowly, such as a huge log. The pipeline handles one object at a time and shows results early, while foreach needs the whole collection first.

## Project: a log report tool
You will build a small tool that people can really use. It reads log files, counts errors per service and tells a scheduler whether there is a problem. Every step uses something from earlier lessons.

### Decide what it does

A log line looks like this: `2026-03-14T10:02:11 ERROR api timeout after 30s`. The tool gets one or more files and gives one object per service with the number of errors, the number of lines and the last error. It must survive broken lines. A limit decides whether the result is a problem.

Three functions follow from that. One turns a line into an object, one makes the summary, and the script itself reads files and sets the exit code. The first two touch no files, so they are easy to test.

### Step 1: read one line

```powershell
function ConvertFrom-LogLine {
    [CmdletBinding()]
    param([Parameter(ValueFromPipeline)][string]$Line)
    process {
        $pattern = '^(?<time>\S+) (?<level>[A-Z]+) (?<service>\S+) (?<text>.+)$'
        if ($Line -match $pattern) {
            [pscustomobject]@{
                Time    = [datetime]$Matches.time
                Level   = $Matches.level
                Service = $Matches.service
                Text    = $Matches.text
            }
        } elseif ($Line.Trim()) {
            Write-Warning "not a log line: $Line"
        }
    }
}

$entry = '2026-03-14T10:02:11 ERROR api timeout' | ConvertFrom-LogLine
"$($entry.Service) $($entry.Level) at $($entry.Time.ToString('HH:mm'))"
```

Output:
```text
api ERROR at 10:02
```

A broken line gives a warning, so it does not disappear without a word, and it does not stop the report. Empty lines are normal and are skipped. The time becomes a real date, so it can be compared later.

### Step 2: make the summary

```powershell
function Measure-Log {
    [CmdletBinding()]
    param([Parameter(ValueFromPipeline)]$Entry)
    begin { $services = @{} }
    process {
        $row = $services[$Entry.Service]
        if (-not $row) {
            $row = [pscustomobject]@{
                Service = $Entry.Service; Lines = 0; Errors = 0; LastError = ''
            }
            $services[$Entry.Service] = $row
        }
        $row.Lines++
        if ($Entry.Level -eq 'ERROR') {
            $row.Errors++
            $row.LastError = $Entry.Text
        }
    }
    end {
        $byErrors = @{ Expression = 'Errors'; Descending = $true }
        $services.Values | Sort-Object $byErrors, Service
    }
}

$entries = @(
    [pscustomobject]@{ Service = 'api'; Level = 'ERROR'; Text = 'timeout' }
    [pscustomobject]@{ Service = 'web'; Level = 'INFO'; Text = 'started' }
    [pscustomobject]@{ Service = 'api'; Level = 'INFO'; Text = 'ready' }
    [pscustomobject]@{ Service = 'api'; Level = 'ERROR'; Text = 'no db' }
)
$entries | Measure-Log | ForEach-Object {
    "$($_.Service): $($_.Errors) of $($_.Lines) $($_.LastError)".Trim()
}
```

Output:
```text
api: 2 of 3 no db
web: 0 of 1
```

The hashtable finds the row of a service in one step, and only one small object per service stays in memory. So a file of several gigabytes is no problem. `Group-Object` would be shorter, but it keeps all lines. The sort puts the service with most errors first and uses the name when two are equal.

### Step 3: the script

`Get-LogReport.ps1` joins the parts. It loads the functions from the module file next to it.

```powershell
#Requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string[]]$Path,
    [ValidateRange(1, 1000000)][int]$MaxErrors = 10,
    [string]$CsvPath
)
$ErrorActionPreference = 'Stop'
Import-Module "$PSScriptRoot/LogTools.psm1"

try {
    $report = @(
        Get-Content -Path $Path | ConvertFrom-LogLine | Measure-Log
    )
    if ($CsvPath) { $report | Export-Csv -Path $CsvPath -Encoding utf8 }
    $report
} catch {
    Write-Error $_ -ErrorAction Continue
    exit 2
}
$worst = @($report | Where-Object Errors -gt $MaxErrors)
if ($worst) { exit 1 }
```

Look at the design choices:

- The script returns **objects**, so a person sees a table and another script can filter them.
- It has three exit codes: 0 for fine, 1 for too many errors in the logs, 2 when the tool itself failed. A scheduler can react to each one.
- `-Path` accepts several files and wildcards, because `Get-Content` does.
- The CSV file is optional. The caller decides where it goes.

### Step 4: test it

```powershell
BeforeAll { Import-Module "$PSScriptRoot/../LogTools.psm1" -Force }

Describe 'log report' {
    It 'counts errors per service' {
        $lines = @(
            '2026-03-14T10:00:00 ERROR api timeout'
            '2026-03-14T10:00:01 INFO api ready'
            'broken'
        )
        $row = $lines | ConvertFrom-LogLine -WarningAction SilentlyContinue |
            Measure-Log
        $row.Errors | Should -Be 1
        $row.Lines | Should -Be 2
        $row.LastError | Should -Be 'timeout'
    }
    It 'returns nothing for an empty file' {
        @() | ConvertFrom-LogLine | Measure-Log | Should -BeNullOrEmpty
    }
}
```

### Step 5: put it to work

Add a manifest with a version, run PSScriptAnalyzer and the tests on each change, and schedule the script with `pwsh -NoProfile -NonInteractive -File`. Give the account of the task read access to the logs and nothing more.

### Exercise

Add a parameter `-Since` to the report, so that older lines do not count. Which part changes, and how?

### Solution

```powershell
$since = [datetime]'2026-03-14T10:00:00'
$entries = @(
    [pscustomobject]@{ Time = [datetime]'2026-03-14T09:59:59'; Text = 'old' }
    [pscustomobject]@{ Time = [datetime]'2026-03-14T10:00:00'; Text = 'new' }
)
($entries | Where-Object Time -ge $since).Text
```

Output:
```text
new
```

Add `[datetime]$Since = [datetime]::MinValue` to the script, and put `Where-Object Time -ge $Since` between the two functions. The functions stay as they are. This is the gain of small steps that pass objects: a new wish is one more step in the pipeline.

### Key points

- Separate reading a line, making the summary and touching files.
- Keep only totals in memory, so the size of the input does not matter.
- Return objects, and use exit codes to talk to a scheduler.
- Report bad input, and go on.

### Questions

Question: How would you process a 5 GB log file in PowerShell without running out of memory?
Answer: Stream it. Get-Content or [IO.File]::ReadLines sends one line at a time through the pipeline, and the code keeps only totals in a hashtable. Avoid Group-Object, Sort-Object on all lines and storing the file in a variable.

Question: Why should a monitoring script use different exit codes?
Answer: The scheduler sees only the exit code. With one code for "limit reached" and another for "the script itself failed", it can raise the right alarm, and a broken script is not mistaken for a healthy system.

Question: Why split a script into functions that take and return objects?
Answer: Each function can be tested without files or servers, they can be combined in new ways, and a new requirement such as a time filter becomes one more pipeline step in place of a change inside a long loop.
