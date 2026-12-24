---
title: In depth
level: advanced
---

## Runtime dispatch and static compilation
By default Groovy picks the method at run time, using the real types of the arguments. Java picks an overload at compile time from the declared types, so the same code can call a different method. Runtime lookup also allows adding methods through a metaclass, but it is slower, and errors appear only when the line runs. `@TypeChecked` makes the compiler report wrong names and types. `@CompileStatic` does that too and also compiles direct calls, as Java does, so it is faster but ignores metaclass changes. A good rule is static compilation for libraries and plugins, and dynamic code for short scripts and configuration.

```groovy
import groovy.transform.CompileStatic

class Printer {
    String describe(Object o) { 'object' }
    String describe(String s) { 'string' }

    String dynamicCall(Object value) { describe(value) }

    @CompileStatic
    String staticCall(Object value) { describe(value) }
}

def printer = new Printer()
println(printer.dynamicCall('hi'))
println(printer.staticCall('hi'))
```

Output:
```text
string
object
```

### Key points

- Dynamic Groovy chooses the overload from the real type of the argument at run time.

### Questions

Question: Why can adding @CompileStatic to a method change which overload it calls?
Answer: Dynamic Groovy chooses the overload from the real type of the argument at run time. Static compilation chooses it from the declared type at compile time, as Java does.

## Why Jenkins pipelines save their state
A Jenkins pipeline must survive a controller restart, so Jenkins rewrites your Groovy code to run in small steps and saves the variables to disk between them. Every local variable that is alive at a step must be serializable. A regex matcher is not, so keeping one in a variable while a step such as `sh` runs gives a `NotSerializableException`. Put such code in a function marked `@NonCPS`, which runs as normal Groovy, and return a plain string. A `@NonCPS` function must not call pipeline steps. The rewriting also makes heavy loops slow on the controller. Do real work in a script that runs on an agent, and keep the pipeline for order and conditions.

```groovy
@NonCPS
def versionFrom(String text) {
    def match = text =~ /version=(\S+)/
    return match ? match[0][1] : null
}

pipeline {
    agent any
    stages {
        stage('Read version') {
            steps {
                script {
                    def version = versionFrom(readFile('build.properties'))
                    echo "Building ${version}"
                }
            }
        }
    }
}
```

### Key points

- Jenkins saves the pipeline's variables to disk between steps so it can continue after a restart, and a matcher cannot be saved.

### Questions

Question: Why does a Jenkins pipeline fail with NotSerializableException when a regex matcher is kept in a variable?
Answer: Jenkins saves the pipeline's variables to disk between steps so it can continue after a restart, and a matcher cannot be saved. Use it inside a @NonCPS function and return a plain value such as a string.
