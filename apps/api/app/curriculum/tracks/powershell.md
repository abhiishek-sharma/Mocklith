---
title: PowerShell
group: languages
summary: Automate Windows, Linux and cloud work with commands that pass objects instead of text.
aliases: pwsh, PowerShell Core, Windows PowerShell, PowerShell scripting
---

# Basic

## Finding commands and their members
PowerShell commands are called cmdlets, and their names follow one pattern: a verb, a dash and a noun, such as `Get-Process` or `Stop-Service`. Once you know the pattern, you can guess names and then check them. `Get-Command` finds commands, `Get-Help` explains one, and `Get-Member` shows the properties and methods of whatever a command returns. Short aliases such as `ls` and `?` are fine at the prompt, but write full names in scripts. Some aliases differ between Windows and Linux, and full names are easier to read. There are two products to know. Windows PowerShell 5.1 comes with Windows, and PowerShell 7 is the newer version that runs on Windows, Linux and macOS.

```powershell
Get-Command -Noun Service
Get-Help Get-Service -Examples
Get-Service | Get-Member -MemberType Property
```

Question: You have never used a certain command. How do you find out what it does and what it returns?
Answer: Use Get-Command to find it by verb or noun and Get-Help to read how to use it. Then pipe its output to Get-Member to see the properties and methods of the objects it returns.

## The pipeline carries objects
In most shells a pipe passes text, and the next command must cut out the right words. PowerShell passes objects with named properties. `Where-Object` keeps some of them, `Sort-Object` orders them, and `Select-Object` picks properties or the first few items. Nothing breaks when a column gets wider. The trap is using `Format-Table` too early. It turns your objects into layout instructions for the screen, so a later export to CSV or a filter gets rubbish. Put any `Format-` command last, or leave it out when the result goes to a file or another command.

```powershell
$services = @(
    [pscustomobject]@{ Name = 'api'; Port = 8080 }
    [pscustomobject]@{ Name = 'web'; Port = 443 }
    [pscustomobject]@{ Name = 'log'; Port = 9000 }
)

$services |
    Where-Object { $_.Port -gt 1000 } |
    Sort-Object Port -Descending |
    ForEach-Object { "$($_.Name) uses port $($_.Port)" }
```

Output:
```text
log uses port 9000
api uses port 8080
```

Question: Why does a CSV export look wrong when Format-Table comes before it?
Answer: Format-Table replaces the objects with layout data for the screen, so the export writes that data instead of your properties. Use Select-Object to choose columns, and format only at the very end.

## Comparing values
PowerShell uses words for comparison: `-eq`, `-ne`, `-gt`, `-lt`, `-like` for wildcards and `-match` for regular expressions. The sign `>` means redirect to a file, so `$a > 5` creates a file named 5. Text comparison ignores upper and lower case, and `-ceq` is the strict form. The biggest surprise is a list on the left side. `-eq` then works as a filter and returns the matching items instead of true or false. For this reason write `$null -eq $value` with `$null` on the left. If `$value` is a list, the other order would filter the list. To ask whether a list holds an item, use `-contains`.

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

Question: Why do people write $null on the left side of a comparison?
Answer: If the left side is a list, -eq filters it and returns the matching items instead of true or false. With $null on the left you always get a plain true or false answer.

# Intermediate

## Functions with checked parameters
`[CmdletBinding()]` and a `param` block turn a function into something that behaves like a built-in command. Each parameter can have a type and rules. `Mandatory` makes it required, and `ValidateSet` allows only certain values, so bad input is rejected before your code runs. For a function that changes something, add `SupportsShouldProcess` and put the change inside `$PSCmdlet.ShouldProcess(...)`. Users can then add `-WhatIf` to see what would happen without doing it, or `-Confirm` to be asked first. The trap is adding the attribute without that `if`. The function then accepts `-WhatIf`, but your own code can still make the change.

```powershell
function Set-Level {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory)]
        [ValidateSet('Low', 'High')]
        [string]$Level
    )
    if ($PSCmdlet.ShouldProcess('sensor', "Set level to $Level")) {
        "level is now $Level"
    }
}

Set-Level -Level High
try {
    Set-Level -Level Huge
} catch {
    'Huge was rejected'
}
```

Output:
```text
level is now High
Huge was rejected
```

Question: What do you need so that -WhatIf is honest in your own function?
Answer: Declare SupportsShouldProcess and put the real change inside an if with ShouldProcess. Declaring it alone only makes the parameter available, so code outside that check may still run.

## Errors that stop and errors that do not
PowerShell has two kinds of error. A terminating error stops the command and can be caught. A non-terminating error is written to the screen, and the script goes on with the next item. Many cmdlets use the second kind, so a `try` block around `Get-Item` may catch nothing. Add `-ErrorAction Stop` to that call, or set `$ErrorActionPreference = 'Stop'` at the top of a script, and `catch` works as you expect. Programs that are not PowerShell commands, such as `git`, follow another rule. They report failure with an exit code, so check `$LASTEXITCODE` after you run them.

```powershell
try {
    Get-Item -Path './no-such-file.txt' -ErrorAction Stop
    'this line does not run'
} catch [System.Management.Automation.ItemNotFoundException] {
    'the file is missing'
} catch {
    'another error'
} finally {
    'cleaned up'
}
```

Output:
```text
the file is missing
cleaned up
```

Question: A command inside a try block prints a red error, but the catch block never runs. Why?
Answer: The error was non-terminating, so PowerShell only reported it and went on. Add -ErrorAction Stop to the command so the error becomes terminating and can be caught.

## Everything a function outputs is returned
A PowerShell function returns every value that nobody captures, not only the one after `return`. The word `return` just ends the function. So a method call that gives back a value adds that value to your result by accident. This is a common source of strange bugs, because the caller expects one number and gets an array. Send output you do not want to `$null`. Use `Write-Verbose` for progress messages, since that text does not mix with the result. One more effect to know is that a result with a single item comes back as that item, not as an array, so wrap the call in `@(...)` when you need a list.

```powershell
function Get-Noisy {
    $list = [System.Collections.ArrayList]::new()
    $list.Add('a')
    $list.Add('b')
    return 12
}

function Get-Clean {
    $list = [System.Collections.ArrayList]::new()
    $null = $list.Add('a')
    $null = $list.Add('b')
    return 12
}

(Get-Noisy) -join ','
(Get-Clean) -join ','
```

Output:
```text
0,1,12
12
```

Question: A function ends with return 12, but the caller receives three values. What happened?
Answer: Every value that is not captured becomes part of the output, for example what a method call returns. Assign such values to $null so that only the value you want is returned.

# Advanced

## Remoting sends copies of objects
`Invoke-Command` runs a script block on other computers, and it can contact many at the same time. The block runs there, so it does not see your local variables. Write `$using:name` to send one along. The results come back as text in between and are rebuilt on your side. This means you get a copy with the properties but usually without the methods, so calling `Stop()` on a returned service fails. Do the work inside the remote block and return only the data you need. A second trap is the double hop. The remote computer normally cannot use your sign-in to reach a third one, such as a file share. For many calls, open one session with `New-PSSession` and use it again.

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

Question: You get a service object back from a remote computer, but its Stop method does not work. Why?
Answer: The object was turned into text for the trip and rebuilt as a copy that keeps properties but not live methods. Call the method inside the remote script block, where the real object exists.

## Parallel work and shared data
PowerShell 7 can run the body of `ForEach-Object -Parallel` for several items at once. Each run has its own runspace, which is a separate PowerShell environment, so it does not see your variables or functions. Bring values in with `$using:name`. Starting runspaces has a cost, so this helps when each item waits for something, such as a web request, and it often makes tiny calculations slower. `-ThrottleLimit` sets how many run at once, and the default is 5. Results can arrive in any order, so sort them if order matters. The trap is changing a shared list from several runs. Normal lists and hashtables are not safe for that. Return values from the block and collect them outside.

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

Question: When does ForEach-Object -Parallel make a script slower instead of faster?
Answer: When each item needs very little work, the cost of runspaces is larger than the time saved. It helps most when each item spends its time waiting, for example for a network reply.

## Speed with large collections
An array in PowerShell has a fixed size. `$result += $item` creates a new array and copies every item, so a loop over many thousands of items becomes very slow. Let the loop output its values and assign the whole loop to a variable, or use a generic list with `Add`. The `foreach` statement is usually faster than `ForEach-Object`, but it needs the full collection in memory first. The pipeline handles one item at a time, so it suits a huge log file. Filter as early as you can: a `-Filter` parameter lets the source send fewer items, while `Where-Object` gets everything first and then drops most of it.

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

Question: Why is adding to an array with += slow in a long loop, and what do you use instead?
Answer: An array cannot grow, so each += builds a new array and copies all earlier items. Assign the output of the whole loop to a variable, or add to a generic list.
