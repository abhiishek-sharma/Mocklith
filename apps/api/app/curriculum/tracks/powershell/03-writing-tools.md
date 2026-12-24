---
title: Writing your own tools
level: intermediate
---

## Everything a function outputs is returned
A **function** gives a name to a piece of code, so you can use it again. Name your functions like commands, with an approved verb and a singular noun. `Get-Verb` lists the approved verbs.

```powershell
function Get-Area {
    param([double]$Width, [double]$Height = 1)
    $Width * $Height
}

Get-Area -Width 3 -Height 4
Get-Area 5
$size = @{ Width = 2; Height = 2.5 }
Get-Area @size
```

Output:
```text
12
5
5
```

`param` lists the parameters. `$Height = 1` sets a default value. The function has no `return`, and it still gives a result. This is the most important rule of this lesson: a function returns **every value that nobody captures**.

> Call a function like a command, with spaces: `Get-Area 3 4`. In `Get-Area(3, 4)` the brackets make one array and pass it to the first parameter.

### Output that you did not want

The word `return` only ends the function. It does not mean "return only this". A method call that gives back a value adds that value to your result by accident.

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

`ArrayList.Add` returns the index of the new item, so the noisy function gave three values. Send output that you do not want to `$null`. The generic list from the lesson on arrays has an `Add` that returns nothing, which is one more reason to prefer it. Other common sources are `New-Item`, `.Remove()` and `mkdir`.

### Messages are not results

PowerShell has several **streams**, which are separate channels for output. Results use the success stream. Messages for people should use another one, so that they never mix with the data.

| Command | Use it for | Seen by default |
|---|---|---|
| `Write-Output`, or just the value | results | yes |
| `Write-Verbose` | details about progress | no, only with `-Verbose` |
| `Write-Warning` | something looks wrong, work goes on | yes |
| `Write-Error` | something failed | yes |
| `Write-Information` | notes that a caller may collect | no |
| `Write-Host` | text for a person at the screen | yes |

`Write-Host` writes to the information stream. A value printed with it does **not** become part of the result, so `$x = Get-Thing` stays empty if the function only used `Write-Host`. That is why a tool should output objects and leave the display to the caller.

```powershell
function Get-Total {
    param([int[]]$Number)
    Write-Host 'adding numbers'
    ($Number | Measure-Object -Sum).Sum
}

$total = Get-Total -Number 1, 2, 3
"total is $total"
```

Output:
```text
adding numbers
total is 6
```

### Return objects

If a function answers with several facts, return one object with named properties for each item. The caller can then sort, filter and export the result. A function that returns finished text, such as `"disk C has 5 GB"`, can do nothing more than print.

```powershell
function Measure-Text {
    param([string]$Text)
    [pscustomobject]@{
        Words   = ($Text -split '\s+' | Where-Object { $_ }).Count
        Letters = ($Text -replace '\s').Length
    }
}

$result = Measure-Text -Text 'keep it simple'
"$($result.Words) words, $($result.Letters) letters"
```

Output:
```text
3 words, 12 letters
```

`Where-Object { $_ }` drops empty pieces, because an empty text counts as false. `-replace '\s'` without a second value deletes the matches.

### Exercise

Write `Get-EvenNumber` with a parameter `-Max`. It returns all even numbers from 2 to `Max`. Its result must be usable as `(Get-EvenNumber -Max 10 | Measure-Object -Sum).Sum`, which gives 30. Show progress with `Write-Verbose`.

### Solution

```powershell
function Get-EvenNumber {
    [CmdletBinding()]
    param([int]$Max)
    for ($n = 2; $n -le $Max; $n += 2) {
        Write-Verbose "found $n"
        $n
    }
}

(Get-EvenNumber -Max 10 | Measure-Object -Sum).Sum
(Get-EvenNumber -Max 6) -join ' '
```

Output:
```text
30
2 4 6
```

Each `$n` goes out at once, so no array is needed. `[CmdletBinding()]` gives the function the `-Verbose` switch. The next lesson explains it.

### Key points

- Every value that is not captured becomes part of the result.
- `return` ends the function, and does not limit the output.
- Send unwanted values to `$null`, and use `Write-Verbose` for progress.
- `Write-Host` is for the screen and does not become a result.
- Return objects, and let the caller format them.

### Questions

Question: A function ends with return 12, but the caller receives three values. What happened?
Answer: Every value that is not captured becomes part of the output, for example what a method call returns. Assign such values to $null so that only the value you want is returned.

Question: What is the difference between Write-Host and Write-Output?
Answer: Write-Output puts a value in the success stream, where it can be stored in a variable or piped on. Write-Host shows text to a person through the information stream, so it does not become part of the result. Tools should return objects and use Write-Verbose for progress.

Question: You call Add-User('mina', 'sales') and only the first parameter is filled. Why?
Answer: Functions are called like commands, with spaces and without brackets. The brackets with a comma create one array, which goes to the first parameter. Write Add-User 'mina' 'sales' or, better, use parameter names.

## Parameters with checks, pipeline input and WhatIf
A tool that others use must refuse bad input early and explain itself. `[CmdletBinding()]` above `param` turns a function into an **advanced function**, which behaves like a built-in command. It gets the common parameters such as `-Verbose` and `-ErrorAction`, and it refuses unknown parameter names.

### Rules on parameters

```powershell
function New-Label {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]
        [ValidateNotNullOrEmpty()]
        [string]$Name,

        [ValidateSet('Low', 'High')]
        [string]$Level = 'Low',

        [ValidateRange(1, 65535)]
        [int]$Port = 80,

        [switch]$Upper
    )
    $label = "${Name}:$Port ($Level)"
    if ($Upper) { $label.ToUpper() } else { $label }
}

New-Label -Name web -Port 443
New-Label -Name api -Level High -Upper
try {
    New-Label -Name db -Level Huge
} catch {
    'Huge was rejected'
}
```

Output:
```text
web:443 (Low)
API:80 (HIGH)
Huge was rejected
```

| Attribute | Effect |
|---|---|
| `[Parameter(Mandatory)]` | the value is required, and PowerShell asks for it |
| `[ValidateSet('a', 'b')]` | only these values, and Tab completes them |
| `[ValidateRange(1, 10)]` | a number between the limits |
| `[ValidatePattern('^\d+$')]` | text that fits a pattern |
| `[ValidateScript({ ... })]` | your own test, true or false |
| `[Alias('CN')]` | a second name for the parameter |

The check runs **before** your code. A `[switch]` is false when it is absent and true when it is there, so never write `-Upper $true`.

> A mandatory parameter makes PowerShell ask a question when the value is missing. In a scheduled job nobody answers. Run such scripts with `pwsh -NonInteractive`, and a missing value becomes an error.

### Take input from the pipeline

Mark the parameter with `ValueFromPipeline`, and put the work into a `process` block. PowerShell runs `begin` once, `process` for every object and `end` once.

```powershell
function Add-Tax {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [decimal]$Price,
        [decimal]$Rate = 25
    )
    begin { $count = 0 }
    process {
        $count++
        $Price * (100 + $Rate) / 100
    }
    end { Write-Verbose "$count prices" }
}

(100, 40 | Add-Tax) -join ' '
(100, 40 | Add-Tax -Rate 10) -join ' '
```

Output:
```text
125 50
110 44
```

If you forget the `process` block, the whole body runs once at the end, and you see only the **last** object. This is a classic bug. With `ValueFromPipelineByPropertyName`, a parameter named `Name` is filled from the property `Name` of each object.

### Show the change before making it

For a function that changes something, add `SupportsShouldProcess` and put the change inside `$PSCmdlet.ShouldProcess(...)`. Users can then add `-WhatIf` to see what would happen, or `-Confirm` to be asked first.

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
Set-Level -Level Low -WhatIf
```

Output:
```text
level is now High
What if: Performing the operation "Set level to Low" on target "sensor".
```

The trap is adding the attribute without that `if`. The function then accepts `-WhatIf`, but your own code still makes the change.

### Help inside the function

A comment block with fixed keywords feeds `Get-Help`. Put it at the start of the function body.

```powershell
function Get-Area {
    <#
    .SYNOPSIS
    Calculates the area of a rectangle.
    .PARAMETER Width
    The width in meters.
    .EXAMPLE
    Get-Area -Width 3 -Height 4
    #>
    param([double]$Width, [double]$Height)
    $Width * $Height
}
```

### Exercise

Write `ConvertTo-Slug`. It takes titles from the pipeline and returns them in lower case, with every group of characters that are not letters or digits replaced by one dash, and with no dash at the ends. `'Hello, World!'` gives `hello-world`. An empty title is refused.

### Solution

```powershell
function ConvertTo-Slug {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [ValidateNotNullOrEmpty()]
        [string]$Title
    )
    process {
        ($Title.ToLower() -replace '[^a-z0-9]+', '-').Trim('-')
    }
}

'Hello, World!', 'Price: 20 / month' | ConvertTo-Slug
```

Output:
```text
hello-world
price-20-month
```

The `process` block handles both titles. `.Trim('-')` removes dashes at both ends.

### Key points

- `[CmdletBinding()]` gives common parameters and stricter calls.
- Validation attributes refuse bad values before your code runs.
- Pipeline input needs `ValueFromPipeline` **and** a `process` block.
- `-WhatIf` is honest only if every change is inside `ShouldProcess`.

### Questions

Question: What do you need so that -WhatIf is honest in your own function?
Answer: Declare SupportsShouldProcess and put the real change inside an if with ShouldProcess. Declaring it alone only makes the parameter available, so code outside that check may still run.

Question: Your function gets ten objects from the pipeline but handles only the last one. Why?
Answer: The body has no process block, so it runs once as an end block, when the parameter holds the last object. Put the work into process, which runs for each object.

Question: What does [CmdletBinding()] change?
Answer: The function becomes an advanced function. It accepts common parameters such as -Verbose and -ErrorAction, it gets $PSCmdlet, it can support -WhatIf, and it reports unknown parameters as errors.

Question: Where do you check that a port is between 1 and 65535?
Answer: On the parameter, with [ValidateRange(1, 65535)]. The error then appears before any code runs, names the parameter, and Get-Help and the caller see the rule in one place.

## Errors that stop and errors that do not
A script that ignores a failure may delete the wrong files a line later. So you must know when PowerShell stops and when it goes on.

There are two kinds of error. A **terminating** error ends the command and can be caught. A **non-terminating** error is reported, and the command goes on with the next item. Many cmdlets use the second kind on purpose: if one of a hundred files is missing, the other ninety-nine should still be handled.

### Catching

`try` runs code, `catch` runs when a terminating error happens, and `finally` runs in every case. A `try` block around `Get-Item` may catch nothing, because its error is non-terminating. Add `-ErrorAction Stop` to that call.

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

The first `catch` names a type, so it handles only that error. The second handles everything else. In a script where nothing should be skipped, set `$ErrorActionPreference = 'Stop'` at the top. Then every error of a cmdlet stops.

| `-ErrorAction` | Effect |
|---|---|
| `Continue` | report and go on, the default |
| `Stop` | make it terminating |
| `SilentlyContinue` | go on without a message, but remember it in `$Error` |
| `Ignore` | go on and forget it |

> `-ErrorAction SilentlyContinue` hides real problems too. Use it only for one call where the failure is expected, and check the result after it.

### What is in the error

Inside `catch`, `$_` is an **error record**. Its `Exception.Message` is the text, `InvocationInfo.ScriptLineNumber` is the line and `ScriptStackTrace` shows the calls. The list `$Error` keeps recent errors, the newest at index 0.

```powershell
function Get-Price {
    param([string]$Code)
    if ($Code -notmatch '^\w\d$') {
        throw [System.ArgumentException]::new("bad code '$Code'")
    }
    25
}

try {
    Get-Price -Code 'xx9'
} catch [System.ArgumentException] {
    "$($_.Exception.GetType().Name): $($_.Exception.Message)"
}
```

Output:
```text
ArgumentException: bad code 'xx9'
```

`throw` makes a terminating error. Use it when the function cannot go on. For one bad item out of many, use `Write-Error`, so the caller can decide. If you catch an error only to write it to a log, write `throw` alone at the end of the `catch` to pass it on.

### Native programs

Programs such as `git` or `ping` are not cmdlets. They report failure with an **exit code**, where 0 means success. `try` does not see it. Check `$LASTEXITCODE` right after the call.

```powershell
pwsh -NoProfile -Command 'exit 3'
"exit code $LASTEXITCODE"
if ($LASTEXITCODE -ne 0) { 'the program failed' }
```

Output:
```text
exit code 3
the program failed
```

`$?` is true if the last command succeeded. It changes with every command, so read it at once or not at all. Your own script ends with `exit 1` to tell a scheduler or a build server that it failed.

### Debugging

- `Set-StrictMode -Version Latest` makes PowerShell complain about names that do not exist, which finds spelling mistakes.
- `Set-PSBreakpoint -Script tool.ps1 -Line 12` stops there. Then you can print variables and go on with `s` (step into), `v` (step over) and `c` (continue).
- `-Verbose` shows your own progress lines, and `Get-Error` prints everything about the last error.
- `Start-Transcript` writes the whole session to a file, which helps with jobs that run at night.

### Exercise

Write `Read-Number`, which converts texts to integers. For `'4', 'x', '6'` it returns 4 and 6, and it collects the bad texts and prints `skipped: x` at the end. It must not stop at the bad one.

### Solution

```powershell
$bad = @()
$good = foreach ($text in '4', 'x', '6') {
    try {
        [int]$text
    } catch {
        $bad += $text
    }
}
"numbers: $($good -join ', ')"
"skipped: $($bad -join ', ')"
```

Output:
```text
numbers: 4, 6
skipped: x
```

A failed conversion is a terminating error, so `try` catches it without extra settings. The `try` is inside the loop. Outside it, the first bad text would end everything.

### Key points

- `try` catches only terminating errors, so add `-ErrorAction Stop`.
- `$ErrorActionPreference = 'Stop'` is a good first line for scripts that change things.
- Native programs report through `$LASTEXITCODE`, not through errors.
- `throw` stops, and `Write-Error` reports one item and goes on.

### Questions

Question: A command inside a try block prints a red error, but the catch block never runs. Why?
Answer: The error was non-terminating, so PowerShell only reported it and went on. Add -ErrorAction Stop to the command so the error becomes terminating and can be caught.

Question: How do you detect that a native program such as git failed?
Answer: Check $LASTEXITCODE after the call, because a native program does not throw by default. Zero means success, and you can throw your own error for any other value.

Question: When do you use throw and when Write-Error in your own function?
Answer: Use throw when the function cannot continue at all, for example with a bad configuration. Use Write-Error when one item of many failed, so that the rest is still handled and the caller can choose with -ErrorAction.

Question: What is wrong with setting $ErrorActionPreference to SilentlyContinue at the top of a script?
Answer: Every later failure is hidden, so the script continues with missing data and nobody sees why. Set it to Stop, and silence only a single call where a failure is expected.

## Scripts, scopes and modules
One function in one file is easy. When you have twenty, you need to know where names live and how to share the code.

### Scopes

A **scope** is the area in which a name is visible. The session has the global scope, each script gets its own, and each function call gets one more. Code can **read** names from the scopes around it. An assignment creates a new name in the current scope and leaves the outer one alone.

```powershell
$count = 1

function Add-Local { $count = $count + 10; "inside: $count" }
function Add-Script { $script:count = $script:count + 10 }

Add-Local
"after local: $count"
Add-Script
"after script: $count"
```

Output:
```text
inside: 11
after local: 1
after script: 11
```

`$script:count` names the variable of the script. Code that depends on such shared names is hard to test, so pass values as parameters and return results.

A script runs in its own scope, and its functions disappear when it ends. To load functions into your session, **dot source** the file: a dot, a space and the path, as in `. ./helpers.ps1`.

### Modules

A **module** is a folder with functions that belong together. PowerShell finds modules in the folders of `$env:PSModulePath` and loads one by itself when you use one of its commands.

```text
Inventory/
  Inventory.psd1      the manifest: version, author, exported functions
  Inventory.psm1      the code
  Tests/
    Inventory.Tests.ps1
```

The `.psm1` file holds the functions. Only what you export is visible outside, so helpers stay private.

```powershell
$module = New-Module -Name Inventory -ScriptBlock {
    $script:items = [ordered]@{}
    function Test-Code { param($Code) $Code -match '^[A-Z]\d$' }
    function Add-Stock {
        param([string]$Code, [int]$Quantity)
        if (-not (Test-Code $Code)) { throw "bad code $Code" }
        $script:items[$Code] += $Quantity
    }
    function Get-Stock { param([string]$Code) $script:items[$Code] }
    Export-ModuleMember -Function Add-Stock, Get-Stock
}

Add-Stock -Code A1 -Quantity 5
Add-Stock -Code A1 -Quantity 2
Get-Stock -Code A1
($module.ExportedFunctions.Keys | Sort-Object) -join ', '
$null -eq (Get-Command Test-Code -ErrorAction SilentlyContinue)
```

Output:
```text
7
Add-Stock, Get-Stock
True
```

`New-Module` makes a module from a script block, so the example fits in one file. In real work the same code is in `Inventory.psm1`, and you load it with `Import-Module ./Inventory`. Inside a module, `$script:` names belong to the module. That is how it keeps its own state.

`New-ModuleManifest` creates the `.psd1` file. Set `ModuleVersion`, and list the functions by name in `FunctionsToExport`. A `*` there makes PowerShell slower, because it must open the module to find the names.

### Modules from others

The public repository for modules is the PowerShell Gallery.

| Task | Command |
|---|---|
| search | `Find-PSResource -Name Pester` |
| install for you | `Install-PSResource -Name Pester` |
| list what is loaded | `Get-Module` |
| list what is installed | `Get-Module -ListAvailable` |
| load again after a change | `Import-Module ./Inventory -Force` |

Older texts use `Install-Module`, which does the same job. Anyone can publish to a public gallery. So check who wrote a module, fix the version that you use, and in a company prefer an internal repository.

A script can state what it needs. PowerShell refuses to start it otherwise:

```powershell
#Requires -Version 7.2
#Requires -Modules Pester
```

### Your profile

`$PROFILE` is the path of a script that runs whenever you open a session. Put aliases and your prompt there. Never let a shared script depend on it, because other people and scheduled jobs do not have it. Start jobs with `pwsh -NoProfile`.

### Classes and enums

You can also define your own types. An `enum` is a fixed set of names, and a `class` has properties and methods.

```powershell
enum State { Stopped; Running }

class Job {
    [string]$Name
    [State]$State = [State]::Stopped
    Job([string]$name) { $this.Name = $name }
    [void] Start() { $this.State = [State]::Running }
    [string] ToString() { return "$($this.Name) is $($this.State)" }
}

$job = [Job]::new('backup')
$job.Start()
"$job"
```

Output:
```text
backup is Running
```

In a class method, only `return` gives a result, unlike in a function. Most tools need no classes. Functions that return a `pscustomobject` fit the pipeline better.

### Key points

- Code reads outer names, but an assignment creates a local one.
- Dot sourcing loads functions into the current scope.
- A module groups functions, keeps helpers private and has a version in its manifest.
- Run jobs with `-NoProfile`, and state needs with `#Requires`.

### Questions

Question: A function sets $count = 5, but outside the function the value has not changed. Why?
Answer: The assignment creates a new variable in the scope of the function. Return the value and assign it outside, or name the scope with $script:count if shared state is really wanted.

Question: What is dot sourcing?
Answer: You run a script with a dot and a space in front of its path. It then runs in the current scope, so its functions and variables stay available after it ends.

Question: Why put functions into a module and not into one long script?
Answer: A module loads by itself when a command is used, has a version, exports only the public functions and hides the helpers, and can be tested and published. Several scripts can then share one copy.

Question: A script works for you but fails as a scheduled job. What do you check?
Answer: The job may run as another user, with another working folder and without your profile, so functions, modules or mapped drives from your session are missing. Use full paths, #Requires, -NoProfile while testing, and write a transcript or log.

## Testing with Pester
**Pester** is the test framework for PowerShell. A test runs your function with known input and checks the result, so you can change the code later without fear. Pester is a module that you install from the gallery. This lesson uses version 5.

### The first test

Here is a function in `Disk.ps1`:

```powershell
function Get-DiskState {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][ValidateRange(0, 100)][int]$FreePercent
    )
    if ($FreePercent -lt 5) { 'critical' }
    elseif ($FreePercent -lt 20) { 'low' }
    else { 'ok' }
}
```

The tests are in `Disk.Tests.ps1`. The ending `.Tests.ps1` is how Pester finds them.

```powershell
BeforeAll {
    . $PSScriptRoot/Disk.ps1
}

Describe 'Get-DiskState' {
    It 'returns <Expected> for <Free> percent' -ForEach @(
        @{ Free = 0; Expected = 'critical' }
        @{ Free = 4; Expected = 'critical' }
        @{ Free = 5; Expected = 'low' }
        @{ Free = 19; Expected = 'low' }
        @{ Free = 20; Expected = 'ok' }
    ) {
        Get-DiskState -FreePercent $Free | Should -Be $Expected
    }

    It 'refuses a value above 100' {
        { Get-DiskState -FreePercent 101 } | Should -Throw
    }
}
```

`Describe` groups tests, and each `It` is one test. `-ForEach` runs the same test with several inputs, and `<Free>` puts the value into the name of the test. `$PSScriptRoot` is the folder of the current file. `Should` compares the value that comes through the pipe. For an error, wrap the call in braces, so that `Should -Throw` can run it.

```text
> Invoke-Pester -Output Detailed
Describing Get-DiskState
  [+] returns critical for 0 percent 12ms
  [+] returns critical for 4 percent 3ms
  [+] returns low for 5 percent 2ms
  [+] returns low for 19 percent 2ms
  [+] returns ok for 20 percent 2ms
  [+] refuses a value above 100 8ms
Tests Passed: 6, Failed: 0, Skipped: 0
```

The test values sit at the **borders**: 4 and 5, 19 and 20. Most mistakes are there, such as `-le` in place of `-lt`.

### Common checks

| Check | Passes when |
|---|---|
| `Should -Be 5` | equal, and text ignores case |
| `Should -BeExactly 'Ok'` | equal, with case |
| `Should -BeTrue` | the value counts as true |
| `Should -BeNullOrEmpty` | nothing came back |
| `Should -HaveCount 3` | the list has three items |
| `Should -Match '^\d+$'` | the text fits the pattern |
| `Should -Throw '*missing*'` | an error with a message like this |

### Replace the outside world

A test must not stop real services or send real mail. `Mock` replaces a command during the test. Then you check that your function called it.

```powershell
BeforeAll {
    function Restart-IfDown {
        param([string]$Name)
        if ((Get-Service -Name $Name).Status -ne 'Running') {
            Restart-Service -Name $Name
        }
    }
}

Describe 'Restart-IfDown' {
    BeforeEach { Mock Restart-Service {} }

    It 'restarts a stopped service' {
        Mock Get-Service { [pscustomobject]@{ Status = 'Stopped' } }
        Restart-IfDown -Name web
        Should -Invoke Restart-Service -Times 1 -Exactly
    }

    It 'leaves a running service alone' {
        Mock Get-Service { [pscustomobject]@{ Status = 'Running' } }
        Restart-IfDown -Name web
        Should -Invoke Restart-Service -Times 0 -Exactly
    }
}
```

For files, Pester gives each test the drive `TestDrive:`, a folder that is removed afterwards.

> Pester 5 first reads the whole file to find the tests, and runs them later. Code that prepares something must therefore be in `BeforeAll` or `BeforeEach`, not directly under `Describe`. This is the most common surprise for beginners.

### Code that is easy to test

Separate **deciding** from **doing**. A function that receives numbers and returns `'low'` needs no mock at all. Keep the part that reads the disk or restarts a service small, and give the decision its own function.

### Static checks and builds

**PSScriptAnalyzer** reads your code without running it and warns about aliases, unused variables, `$null` on the wrong side and passwords in plain text. Run both tools on every change in your build server:

```powershell
Invoke-ScriptAnalyzer -Path . -Recurse -Severity Warning, Error
Invoke-Pester -Path ./Tests -CI
```

`-CI` writes a result file and ends with an error code when a test fails, so the build stops.

### Exercise

Write tests for the function `ConvertTo-Slug` from the lesson on parameters. Cover a normal title, a title with signs at both ends, two titles through the pipeline and an empty title.

### Solution

```powershell
BeforeAll { . $PSScriptRoot/ConvertTo-Slug.ps1 }

Describe 'ConvertTo-Slug' {
    It 'turns "<Title>" into "<Slug>"' -ForEach @(
        @{ Title = 'Hello, World!'; Slug = 'hello-world' }
        @{ Title = '** Sale **'; Slug = 'sale' }
    ) {
        ConvertTo-Slug -Title $Title | Should -BeExactly $Slug
    }

    It 'handles every title from the pipeline' {
        'A b', 'C d' | ConvertTo-Slug | Should -Be @('a-b', 'c-d')
    }

    It 'refuses an empty title' {
        { ConvertTo-Slug -Title '' } | Should -Throw
    }
}
```

`-BeExactly` matters here, because `-Be` ignores case and would accept `Hello-World`. The pipeline test would fail if the `process` block were missing.

### Key points

- Test files end in `.Tests.ps1`, and `Invoke-Pester` runs them.
- `-ForEach` tests many inputs with one body, and borders matter most.
- `Mock` replaces a command, and `Should -Invoke` checks that it was called.
- Put preparation into `BeforeAll` or `BeforeEach`.

### Questions

Question: How do you test a function that restarts a service without touching a real one?
Answer: Mock Get-Service and Restart-Service, so the test decides what state is reported and nothing is restarted. Then use Should -Invoke to check whether Restart-Service was called the expected number of times.

Question: Why must setup code be inside BeforeAll in Pester 5?
Answer: Pester first runs the file once to discover the tests and later runs them. Code directly in Describe runs during discovery, so its variables are not available when the tests run.

Question: How do you check that a function throws?
Answer: Wrap the call in a script block and pipe it: { Get-Thing -Id 0 } | Should -Throw. Without the braces the error would happen before Should can see it.

Question: What does PSScriptAnalyzer add if you already have tests?
Answer: It reads the code without running it and finds risky patterns, such as aliases, unused variables, plain-text passwords or unapproved verbs, also in code that no test reaches.
