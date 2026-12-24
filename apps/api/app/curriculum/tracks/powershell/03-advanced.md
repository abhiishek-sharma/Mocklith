---
title: In depth
level: advanced
---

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

### Key points

- The object was turned into text for the trip and rebuilt as a copy that keeps properties but not live methods.

### Questions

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

### Key points

- When each item needs very little work, the cost of runspaces is larger than the time saved.

### Questions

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

### Key points

- An array cannot grow, so each += builds a new array and copies all earlier items.

### Questions

Question: Why is adding to an array with += slow in a long loop, and what do you use instead?
Answer: An array cannot grow, so each += builds a new array and copies all earlier items. Assign the output of the whole loop to a variable, or add to a generic list.
