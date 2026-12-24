---
title: The basics
level: basic
---

## Finding commands and their members
PowerShell commands are called cmdlets, and their names follow one pattern: a verb, a dash and a noun, such as `Get-Process` or `Stop-Service`. Once you know the pattern, you can guess names and then check them. `Get-Command` finds commands, `Get-Help` explains one, and `Get-Member` shows the properties and methods of whatever a command returns. Short aliases such as `ls` and `?` are fine at the prompt, but write full names in scripts. Some aliases differ between Windows and Linux, and full names are easier to read. There are two products to know. Windows PowerShell 5.1 comes with Windows, and PowerShell 7 is the newer version that runs on Windows, Linux and macOS.

```powershell
Get-Command -Noun Service
Get-Help Get-Service -Examples
Get-Service | Get-Member -MemberType Property
```

### Key points

- Use Get-Command to find it by verb or noun and Get-Help to read how to use it.

### Questions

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

### Key points

- Format-Table replaces the objects with layout data for the screen, so the export writes that data instead of your properties.

### Questions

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

### Key points

- If the left side is a list, -eq filters it and returns the matching items instead of true or false.

### Questions

Question: Why do people write $null on the left side of a comparison?
Answer: If the left side is a list, -eq filters it and returns the matching items instead of true or false. With $null on the left you always get a plain true or false answer.
