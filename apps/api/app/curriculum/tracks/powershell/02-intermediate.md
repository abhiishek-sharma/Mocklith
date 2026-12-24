---
title: Going further
level: intermediate
---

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

### Key points

- Declare SupportsShouldProcess and put the real change inside an if with ShouldProcess.

### Questions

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

### Key points

- The error was non-terminating, so PowerShell only reported it and went on.

### Questions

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

### Key points

- Every value that is not captured becomes part of the output, for example what a method call returns.

### Questions

Question: A function ends with return 12, but the caller receives three values. What happened?
Answer: Every value that is not captured becomes part of the output, for example what a method call returns. Assign such values to $null so that only the value you want is returned.
