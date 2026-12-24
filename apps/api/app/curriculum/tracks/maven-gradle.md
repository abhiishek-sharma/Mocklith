---
title: Maven and Gradle
group: tools
summary: Build Java and Kotlin projects, manage dependencies and keep builds repeatable.
aliases: Apache Maven, Maven, Gradle, pom.xml, Gradle Kotlin DSL
---

# Basic

## What a build tool does for a JVM project
A build tool compiles code, downloads libraries, runs tests and packs the result, with one command that works the same for everyone. Maven describes a project in `pom.xml`, and Gradle does so in `build.gradle.kts` or `build.gradle`. Both name a library by its coordinates: group, artifact and version. They fetch it from a repository such as Maven Central and keep a copy on your computer. Both also expect the same folders, `src/main/java` for code and `src/test/java` for tests. Use the wrapper script, `mvnw` or `gradlew`, which is committed with the project and downloads the right version of the tool. A different version on a colleague's computer is a common reason for builds that fail in only one place.

```xml
<dependency>
  <groupId>org.junit.jupiter</groupId>
  <artifactId>junit-jupiter</artifactId>
  <version>5.11.4</version>
  <scope>test</scope>
</dependency>
```

Question: Why do projects commit a wrapper script and not ask everyone to install the build tool?
Answer: The wrapper downloads and runs the exact version the project was made for. Everyone, including the build server, then uses the same version and new people need no extra setup.

## Lifecycle phases and tasks
Maven has a fixed lifecycle, a list of phases in order: `validate`, `compile`, `test`, `package`, `verify`, `install`, `deploy` and some in between. If you ask for one phase, all phases before it run too. So `mvn package` also compiles and tests. Gradle has no fixed list. It has tasks that depend on each other, and it runs the ones that are needed for the task you name. Maven's `install` is often misunderstood. It copies the result into the repository folder on your own computer, so that other local projects can use it. To check a project you need only `mvn verify`. Running `install` out of habit can leave old copies behind that later hide a problem.

```bash
./mvnw verify            # compile, test, package and check
./mvnw test -Dtest=PriceTest

./gradlew build          # compile, test and package
./gradlew test --tests PriceTest
./gradlew tasks          # list what this project can do
```

Question: You run mvn package. Why do the tests run too?
Answer: Maven phases have a fixed order, and asking for one runs all the phases before it. The test phase comes before package, so the code is compiled and tested first.

# Intermediate

## Scopes decide who sees a dependency
Not every library is needed everywhere. In Maven the scope says when it is available. `compile` is the default and means always. `test` is only for tests. `provided` means the server supplies it, and `runtime` means it is needed to run but not to compile, such as a database driver. Gradle uses `implementation`, `testImplementation`, `compileOnly` and `runtimeOnly`. A library project in Gradle also has `api`. Use `api` only when a type from the dependency appears in your public methods, because users of your library must then compile against it. With `implementation` it stays hidden from them. Hidden dependencies mean fewer accidental uses and fewer modules to compile again after a change.

```kotlin
plugins {
    `java-library`
}

dependencies {
    api("org.example:money:2.1.0")            // used in public methods
    implementation("org.example:http:1.4.0")  // an inner detail
    runtimeOnly("org.example:db-driver:3.0.0")
    testImplementation("org.junit.jupiter:junit-jupiter:5.11.4")
}
```

Question: When should a library use api and not implementation for a dependency?
Answer: Use api when types from that dependency are part of your own public methods, so callers need it to compile. In all other cases use implementation, which keeps it hidden and avoids needless recompiling.

## Version conflicts between dependencies
Your dependencies bring their own dependencies, called transitive ones. When two of them want different versions of one library, only one version can end up on the class path. Maven takes the version nearest to your project in the tree, and the first one listed if the distance is the same. Gradle takes the highest version. Maven's rule can therefore choose an older version than a library needs. The code compiles, and then a `NoSuchMethodError` or `ClassNotFoundException` appears at run time. Look at the tree first to see who asks for what. Then set the version yourself in one place, in `dependencyManagement` for Maven or with a constraint in Gradle. Excluding a dependency should be the last choice.

```bash
./mvnw dependency:tree -Dincludes=org.example:json

./gradlew dependencyInsight --dependency json \
  --configuration runtimeClasspath
```

Question: The code compiles, but at run time you get a NoSuchMethodError from a library. What probably happened, and how do you check?
Answer: Two dependencies wanted different versions of a library, and the chosen one lacks the method that the other needs. Print the dependency tree to see which versions were asked for and which one won, then set a fitting version.

# Advanced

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

Question: What does a BOM give you that writing the same version number in each module does not?
Answer: It keeps a tested set of versions in one place, and it also controls the versions of managed libraries that arrive through other dependencies. You update one number and all modules move together.
