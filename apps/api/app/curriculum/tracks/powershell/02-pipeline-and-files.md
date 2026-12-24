---
title: The pipeline and files
level: basic
---

## The pipeline carries objects
In most shells a pipe passes text, and the next command must cut out the right words. PowerShell passes **objects** with named properties. You ask for `Port`, not for the third column, so nothing breaks when a column gets wider.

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

The part in braces is a **script block**, a piece of code that you hand to a command. `$_` is the object that is passing through now. `$PSItem` is a longer name for the same thing. A pipe at the end of a line lets you go on in the next line.

### The commands you use every day

| Command | What it does |
|---|---|
| `Where-Object` | keeps the objects that pass a test |
| `ForEach-Object` | runs code for each object |
| `Sort-Object` | orders, with `-Descending`, `-Unique`, `-Top 5` |
| `Select-Object` | picks properties, or `-First`, `-Last`, `-Skip` |
| `Group-Object` | puts objects with the same value together |
| `Measure-Object` | counts, and with switches gives sum, average, minimum, maximum |

A simple test has a short form without braces: `Where-Object Port -gt 1000`. Use the form with braces as soon as you combine conditions.

### Group and measure

```powershell
$orders = @(
    [pscustomobject]@{ City = 'Oslo'; Total = 40 }
    [pscustomobject]@{ City = 'Pune'; Total = 25 }
    [pscustomobject]@{ City = 'Oslo'; Total = 10 }
)

$orders | Group-Object City | Sort-Object Name | ForEach-Object {
    $sum = ($_.Group | Measure-Object Total -Sum).Sum
    "$($_.Name): $($_.Count) orders, total $sum"
}
```

Output:
```text
Oslo: 2 orders, total 50
Pune: 1 orders, total 25
```

`Group-Object` returns one object per value. Its `Name` is the value, `Count` is the number of members and `Group` holds the members.

### Make new columns

`Select-Object` can calculate a property. You give it a small hashtable with `Name` and `Expression`.

```powershell
$files = @(
    [pscustomobject]@{ File = 'a.iso'; Length = 3GB }
    [pscustomobject]@{ File = 'b.txt'; Length = 1536 }
)

$report = $files | Select-Object File, @{
    Name = 'KB'; Expression = { $_.Length / 1KB }
}
$report[1].KB
($files | Select-Object -ExpandProperty File) -join ', '
```

Output:
```text
1.5
a.iso, b.txt
```

`Select-Object File` gives objects that have one property. `Select-Object -ExpandProperty File` gives the plain values. People mix these up all the time: if a command complains that it received `@{File=a.iso}`, you needed `-ExpandProperty`. The short form `$files.File` also gives the values of all items.

### Format last

What you see on the screen is only a view of the object. `Format-Table` and `Format-List` choose that view. They replace your objects with layout data, so an export or a filter after them gets rubbish. Put a `Format-` command at the very end, or leave it out when the result goes to a file or to another command.

```powershell
Get-Process | Sort-Object CPU -Descending | Select-Object -First 5 |
    Format-Table Name, Id, CPU -AutoSize
```

### One at a time

The pipeline does not wait for the whole list. An object goes through all the steps as soon as it exists. A log file with ten million lines can pass through with little memory. `Sort-Object`, `Group-Object` and `Measure-Object` are exceptions, because they need to see everything before they can answer.

This leads to a rule: **filter left, format right**. Ask the source for less when it can do so. `Get-ChildItem -Filter *.log` lets the file system choose the files, while `Get-ChildItem | Where-Object Extension -eq '.log'` fetches all of them and drops most.

### How objects find their parameter

When you write `'web' | Stop-Service`, how does the text reach the right parameter? A parameter can accept pipeline input in two ways. **By value**: the type of the object fits. **By property name**: the object has a property with the same name as the parameter. So a CSV file with a column `Name` can go straight into a command with a `-Name` parameter that accepts it. `Get-Help Stop-Service -Parameter Name` shows which way is allowed.

### Exercise

From the list of orders above, print the city with the highest sum, in the form `Oslo 50`.

### Solution

```powershell
$orders = @(
    [pscustomobject]@{ City = 'Oslo'; Total = 40 }
    [pscustomobject]@{ City = 'Pune'; Total = 25 }
    [pscustomobject]@{ City = 'Oslo'; Total = 10 }
)
$best = $orders | Group-Object City | ForEach-Object {
    [pscustomobject]@{
        City = $_.Name
        Sum  = ($_.Group | Measure-Object Total -Sum).Sum
    }
} | Sort-Object Sum -Descending | Select-Object -First 1
"$($best.City) $($best.Sum)"
```

Output:
```text
Oslo 50
```

The middle step makes a new object per city. After that, sorting and picking are ordinary steps.

### Key points

- `$_` is the current object, and you read its properties by name.
- Filter as early as possible, and format only at the very end.
- `Select-Object Name` gives objects, and `-ExpandProperty Name` gives plain values.
- Objects reach a parameter by value or by property name.

### Questions

Question: Why does a CSV export look wrong when Format-Table comes before it?
Answer: Format-Table replaces the objects with layout data for the screen, so the export writes that data instead of your properties. Use Select-Object to choose columns, and format only at the very end.

Question: What is the difference between Select-Object Name and Select-Object -ExpandProperty Name?
Answer: The first returns new objects that have one property called Name. The second returns the values themselves, for example strings. Use the second when the next command expects plain text.

Question: How does PowerShell decide which parameter receives a piped object?
Answer: It looks at the parameters that accept pipeline input. It tries to match the object by its type, and it also matches properties of the object to parameters with the same name. Get-Help with -Parameter shows what a parameter accepts.

Question: What does "filter left" mean?
Answer: Reduce the data as early as you can, best at the source. A -Filter parameter lets the file system or directory service send only the matching items, which is faster than getting everything and using Where-Object.

## Files, folders, CSV and JSON
Most scripts read some files, change something and write a result. PowerShell has one set of commands for that, and ready converters for the common formats.

### Items and paths

```powershell
$work = Join-Path ([IO.Path]::GetTempPath()) 'ps-files-demo'
$null = New-Item -Path $work -ItemType Directory -Force
$file = Join-Path $work 'notes.txt'

Set-Content -Path $file -Value 'first', 'second'
Add-Content -Path $file -Value 'third'
(Get-Content -Path $file).Count
Get-Content -Path $file | Select-Object -Last 1
Test-Path -Path $file
Remove-Item -Path $work -Recurse
Test-Path -Path $file
```

Output:
```text
3
third
True
False
```

`Join-Path` puts the right separator between the parts, so the script works on every system. `New-Item` returns the new folder, and `$null =` throws that output away. `-Force` stops it from failing when the folder exists. `Set-Content` replaces the file, and `Add-Content` adds to it.

`Get-Content` returns an **array of lines**. With `-Raw` you get one text with all lines, which you need for JSON and for patterns that span lines.

| Task | Command |
|---|---|
| list | `Get-ChildItem -Path . -Filter *.log -Recurse -File` |
| copy, move | `Copy-Item`, `Move-Item` |
| rename | `Rename-Item -NewName` |
| delete | `Remove-Item -Recurse` |
| parts of a path | `Split-Path -Leaf`, `Split-Path -Parent` |
| follow a log | `Get-Content app.log -Tail 20 -Wait` |
| search in files | `Select-String -Path *.log -Pattern 'ERROR'` |

> `[` and `]` are wildcards in `-Path`. For a file named `data[1].txt` use `-LiteralPath`. In scripts that handle names from users, `-LiteralPath` is the safe choice.

Try a delete with `-WhatIf` first. The command then says what it would do and does nothing.

### CSV

CSV is the easiest way to exchange tables with people who use a spreadsheet. `Import-Csv` turns every row into an object whose properties are the column names.

```powershell
$csv = @'
Name,Port
web,443
api,8080
'@
$rows = $csv | ConvertFrom-Csv
$rows[1].Name
($rows | Where-Object { [int]$_.Port -gt 1000 }).Name
$rows | Select-Object Port, Name | ConvertTo-Csv
```

Output:
```text
api
api
"Port","Name"
"443","web"
"8080","api"
```

Every value from a CSV is **text**. `'443' -gt '1000'` compares letters and gives true, because `4` comes after `1`. Convert with `[int]` before you compare or sort. With files, use `Import-Csv -Path` and `Export-Csv -Path`. In Windows PowerShell 5.1, add `-NoTypeInformation` to the export, or the first line holds a type name.

### JSON

```powershell
$text = '{"name":"api","ports":[80,443],"tls":{"on":true}}'
$config = $text | ConvertFrom-Json
$config.ports.Count
$config.tls.on
$config.name = 'gateway'
$config | ConvertTo-Json -Compress
```

Output:
```text
2
True
{"name":"gateway","ports":[80,443],"tls":{"on":true}}
```

`ConvertTo-Json` goes only two levels deep unless you say more. Deeper data is written as plain text such as `@{on=True}`, and a warning appears in PowerShell 7. Give `-Depth 10` for nested data. A second trap: a list with one item, sent through the pipe, becomes a single object. Use `ConvertTo-Json -InputObject $list` or `-AsArray`.

### Encoding

A file is a row of bytes, and the **encoding** says which bytes mean which letter. PowerShell 7 writes UTF-8 without a mark at the start. Windows PowerShell 5.1 uses other defaults that differ between commands. When a file goes to another program, write `-Encoding utf8` so that the intention is clear.

### Drives that are not disks

A **provider** makes other stores look like a drive, so the same commands work. `Env:` holds environment variables, and on Windows `HKLM:` and `HKCU:` are the registry and `Cert:` holds certificates.

```powershell
$env:APP_MODE = 'test'
(Get-Item -Path Env:APP_MODE).Value
Get-ChildItem -Path Env: | Where-Object Name -eq 'APP_MODE' |
    ForEach-Object { "$($_.Name)=$($_.Value)" }
```

Output:
```text
test
APP_MODE=test
```

`$env:NAME` is the short form that you use most. A change lasts only for this process and the programs it starts.

### Exercise

You have the lines `'web,3'`, `'api,12'` and `'log,7'` without a header. Turn them into objects with the columns `Name` and `Errors`, sort them by the number of errors from high to low, and print the names joined by a comma.

### Solution

```powershell
$rows = 'web,3', 'api,12', 'log,7' | ConvertFrom-Csv -Header Name, Errors
$sorted = $rows | Sort-Object { [int]$_.Errors } -Descending
$sorted.Name -join ','
```

Output:
```text
api,log,web
```

`-Header` gives names when the data has none. `Sort-Object` accepts a script block, so the text can be turned into a number. Without `[int]`, `12` would come last.

### Key points

- `Get-Content` gives lines, and `-Raw` gives one text.
- Values from a CSV are text, so convert numbers before you compare them.
- Give `ConvertTo-Json` a `-Depth` for nested data.
- `Join-Path` and `-LiteralPath` avoid path problems, and `-WhatIf` shows a delete before it happens.

### Questions

Question: You sort a CSV column of numbers and 9 comes after 10. Why?
Answer: Import-Csv returns every value as text, so the sort compares characters. Convert in the sort: Sort-Object { [int]$_.Column }.

Question: What is the difference between Get-Content with and without -Raw?
Answer: Without it you get an array with one string per line, which suits line by line work. With -Raw you get the whole file as one string, which is needed for ConvertFrom-Json on formatted files and for patterns over several lines, and which is faster.

Question: Nested settings turn into text like @{on=True} after ConvertTo-Json. What happened?
Answer: The default depth is 2, and everything below that is written as text. Pass a larger value with -Depth.

Question: What is a provider?
Answer: It is an adapter that shows a data store as a drive, so commands such as Get-ChildItem and Get-Item work on it. Examples are the file system, environment variables, the Windows registry and the certificate store.
