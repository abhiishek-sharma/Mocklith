---
title: Going further
level: intermediate
---

## Groovy truth and safe navigation
Groovy accepts any value in a condition. `null`, zero, an empty string and an empty list or map all count as false. Two operators build on this. `a?.b` gives `null` instead of an error when `a` is `null`. `a ?: b` gives `a` if it counts as true, and otherwise `b`. They make reading optional settings short. The trap is a value that is valid but counts as false. `retries ?: 3` turns a setting of 0 into 3. When zero or empty text is a real choice, compare with `null` yourself.

```groovy
def settings = [name: '', owner: null, retries: 0]

println(settings.name ?: 'unnamed')
println(settings.owner?.email)
println(settings.retries ?: 3)
println(settings.retries != null ? settings.retries : 3)
```

Output:
```text
unnamed
null
3
0
```

### Key points

- Zero counts as false in Groovy, so the operator uses the default.

### Questions

Question: A user sets retries to 0, but the script still tries three times because of retries ?: 3. What is wrong?
Answer: Zero counts as false in Groovy, so the operator uses the default. Compare with null instead, so only a missing setting gets the default.

## Delegates turn closures into small languages
Gradle and Jenkins files look like configuration, but they are Groovy code. The trick is the closure's delegate. When a closure calls a method that it does not define, Groovy looks in the owner, which is the code around the closure, and in the delegate, an object you can set. If you set the delegate and choose `DELEGATE_FIRST`, a line such as `port 8080` becomes a call to `port(8080)` on your object. This gives readable configuration with real code behind it. The cost is that a spelling mistake shows up only at run time, and it can be hard to see where a name comes from. `@DelegatesTo` tells the editor and the type checker.

```groovy
class Server {
    String address = 'localhost'
    int number = 80
    void host(String value) { address = value }
    void port(int value) { number = value }
}

def server(@DelegatesTo(Server) Closure config) {
    def target = new Server()
    config.delegate = target
    config.resolveStrategy = Closure.DELEGATE_FIRST
    config()
    return target
}

def result = server {
    host 'example.com'
    port 8080
}
println("${result.address}:${result.number}")
```

Output:
```text
example.com:8080
```

### Key points

- The braces are a closure, and the tool sets that closure's delegate to its own object before running it.

### Questions

Question: In a Gradle file you write a line such as port 8080 inside braces. How does Groovy know which object to call?
Answer: The braces are a closure, and the tool sets that closure's delegate to its own object before running it. Method names not found in the closure are looked up on the delegate.
