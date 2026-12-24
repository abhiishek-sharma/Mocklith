---
title: In depth
level: advanced
---

## Incremental builds and the build cache
Gradle knows the inputs and outputs of each task: source files, settings, class path and result files. If none has changed, it skips the task and reports it as up to date. With the build cache it can also reuse a result from an earlier build or from another computer, because it finds the result by a hash of the inputs. This depends on honest declarations. If a custom task reads a file that it does not list as an input, Gradle does not notice the change and gives an old result. If a task writes the current time into its output, the output always differs, and all later tasks run again.

Maven does less of this by itself. It runs the phases in each module, though compiling can be incremental, and an extension adds a build cache. You can save time with `-pl` and `-am`, which build one module and what it needs, and with `-T` for parallel modules. If you often need `clean` to get a correct build, look for the wrong declaration. Do not make `clean` a habit, because it throws away all the saved work.

```kotlin
abstract class CountLines : DefaultTask() {
    @get:InputFile
    abstract val source: RegularFileProperty

    @get:OutputFile
    abstract val report: RegularFileProperty

    @TaskAction
    fun run() {
        val lines = source.get().asFile.readLines().size
        report.get().asFile.writeText("$lines\n")
    }
}
```

### Key points

- The task reads the file but does not declare it as an input.

### Questions

Question: A custom Gradle task gives an old result after you changed one of its files. What is most likely wrong?
Answer: The task reads the file but does not declare it as an input. Gradle compares only declared inputs, so it believes nothing changed and skips the task or takes the result from the cache.

## Consistent versions across many modules
In a project with many modules, versions drift apart if each module states its own. A bill of materials, or BOM, is a list of versions that are known to work together. In Maven you import it in `dependencyManagement`, and in Gradle you use `platform(...)`. Modules then name a library without a version. Gradle also has version catalogs, one file with names and versions that all modules share. A catalog only gives you names to use. It does not force a version on transitive dependencies as a platform or constraint can.

For repeatable results, avoid version ranges and `SNAPSHOT` versions in releases, because the same build file can give another result tomorrow. Gradle can also lock the chosen versions and verify checksums of downloads. Keep the module graph clean: it must have no cycles, and a module that everything depends on forces nearly everything to be built again when it changes. Split such a module by topic, and move shared build logic into a plugin or a parent instead of copying it.

```xml
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.example</groupId>
      <artifactId>platform-bom</artifactId>
      <version>4.2.0</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

### Key points

- It keeps a tested set of versions in one place, and it also controls the versions of managed libraries that arrive through other dependencies.

### Questions

Question: What does a BOM give you that writing the same version number in each module does not?
Answer: It keeps a tested set of versions in one place, and it also controls the versions of managed libraries that arrive through other dependencies. You update one number and all modules move together.
