---
title: First builds
level: basic
---

## What a build tool does for a JVM project
Take a program with three Java files, one library and a few tests. Without a tool you compile it by hand:

```bash
mkdir -p out
javac -cp libs/json-2.9.jar -d out src/shop/*.java
java -cp out:libs/json-2.9.jar shop.App
jar --create --file shop.jar -C out .
```

`javac` compiles, and `-d out` says where the class files go. `-cp` is the **class path**, the list of folders and jar files in which Java looks for classes. A **jar** is a zip file with class files. On Windows the parts of the class path are separated by `;` instead of `:`.

This works for a day. Then the library needs another library, which needs two more, and you must find and download all of them in the right versions. A colleague has other folders. The build server needs the tests and a report. A **build tool** takes over all of it:

- it downloads libraries, with the libraries that those need
- it compiles only what is needed, in the right order
- it runs the tests and stops if one fails
- it packs the result
- it does the same on every machine with one command

### Maven and Gradle

In the Java world two tools dominate. **Maven** describes the project in an XML file, `pom.xml`. It has a fixed sequence of steps and strong conventions. All Maven projects look alike, so you feel at home quickly. **Gradle** describes the project with a script in Kotlin or Groovy. The steps are freely connected tasks, it works more with caches, and it is the standard for Android. It can do more and gives you more ways to go wrong.

You will meet both, so learn to read both. This course explains each idea once and shows it in the two forms. Older projects may use **Ant**, where every step is written by hand.

### What they have in common

Both expect the same folders:

```text
shop/
  src/
    main/
      java/          your code
      resources/     files that belong to it, such as settings
    test/
      java/          tests
      resources/     files for the tests
```

`main` ends up in the jar, and `test` does not. If you keep to this layout, you need to configure nothing.

Both name a library with three **coordinates**: group, artifact and version.

```text
org.junit.jupiter : junit-jupiter : 6.0.1
group               artifact        version
```

The **group** is usually a reversed domain of the publisher. The **artifact** is the name of the library. Both fetch libraries from a **repository**, a server with a fixed structure. The public one is **Maven Central**. The files are kept in a folder on your machine, `~/.m2/repository` for Maven and `~/.gradle/caches` for Gradle, so each is downloaded once.

Both put their results into one folder that you can delete at any time and never commit: `target` for Maven, `build` for Gradle.

### The wrapper

Do not rely on everyone having the same version of the tool. Both offer a **wrapper**, a small script in the project that downloads and starts the exact version:

```bash
./mvnw verify
./gradlew build
```

On Windows the scripts are `mvnw.cmd` and `gradlew.bat`. Commit the wrapper with its settings file. A new colleague needs only a JDK, and the build server uses the same version as you. To create or update it, run `mvn wrapper:wrapper` or `gradle wrapper --gradle-version 9.2.0` once.

### Exercise

A README says: "Install Maven 3.8.1, copy the four jars from the shared drive to `lib`, then run `build.bat`." Name three problems of this procedure and what a build tool does instead.

### Solution

Everyone must install the same tool version by hand, and the wrapper does this automatically. The jars on a shared drive have no history, nobody knows which versions they are or what they need, and a build tool downloads them by their coordinates. `build.bat` works only on Windows and hides its steps, while `./mvnw verify` does the same everywhere and is known to every Java developer.

### Key points

- A build tool downloads libraries, compiles, tests and packs with one command.
- Libraries are named by group, artifact and version, and come from a repository.
- Both tools expect `src/main/java` and `src/test/java`.
- Use the wrapper, `mvnw` or `gradlew`, and commit it.

### Questions

Question: Why do projects commit a wrapper script and not ask everyone to install the build tool?
Answer: The wrapper downloads and runs the exact version that the project was made for. Everyone, including the build server, then uses the same version, and new people need no extra setup apart from a JDK.

Question: What are the coordinates of a library?
Answer: Group, artifact and version. The group names the publisher, often as a reversed domain, the artifact names the library, and the version names the release. Together they identify one file in a repository.

Question: What is the difference between src/main/resources and src/test/resources?
Answer: Files in main/resources are packed into the jar beside the classes and are available when the program runs. Files in test/resources are only on the class path of the tests, so test settings never reach the users.

## A first Maven project, line by line
The file `pom.xml` describes what a project **is**, not how to build it. POM stands for project object model. Here is a complete one for a small program with tests:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>

  <groupId>com.example.shop</groupId>
  <artifactId>price-app</artifactId>
  <version>1.0.0-SNAPSHOT</version>
  <packaging>jar</packaging>

  <properties>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>6.0.1</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

- `modelVersion` is the version of the file format. Copy it as it is.
- `groupId`, `artifactId` and `version` are the coordinates of **your** project. Other projects can use it by these names.
- `SNAPSHOT` at the end of a version means "still in work". A snapshot may change, and a release may not.
- `packaging` says what is built. `jar` is the default, `war` is for web servers, and `pom` is for projects that only hold others together.
- `maven.compiler.release` is the Java version for language and library. Always set it, because the default depends on the plugin's version and is very old.
- `sourceEncoding` avoids that umlauts and other characters break on machines with other settings.
- `scope` with the value `test` makes the library available only for tests.

### Code and test

```java
// src/main/java/com/example/shop/Money.java
package com.example.shop;

public class Money {
    public static String euros(int cents) {
        return "%d.%02d EUR".formatted(cents / 100, cents % 100);
    }
}
```

```java
// src/test/java/com/example/shop/MoneyTest.java
package com.example.shop;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class MoneyTest {
    @Test
    void fillsUpCents() {
        assertEquals("12.05 EUR", Money.euros(1205));
    }
}
```

The folders below `java` must match the package. The name of the test class must end with `Test` or `Tests`, or begin with `Test`. Otherwise Maven does not run it, and it gives no warning.

### Building

```bash
./mvnw package
```

The first run downloads many files, because Maven itself loads its parts from the repository. The output, shortened, names each step:

```text
[INFO] --- resources:3.3.1:resources (default-resources) @ price-app ---
[INFO] --- compiler:3.13.0:compile (default-compile) @ price-app ---
[INFO] --- surefire:3.2.5:test (default-test) @ price-app ---
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
[INFO] --- jar:3.4.1:jar (default-jar) @ price-app ---
[INFO] BUILD SUCCESS
```

Each line after `---` has the form plugin, version, goal. The result is `target/price-app-1.0.0-SNAPSHOT.jar`. Run it with the class path:

```bash
java -cp target/price-app-1.0.0-SNAPSHOT.jar com.example.shop.App
```

For this you need a class `App` with a `main` method. The jar contains only your own classes. If the program uses libraries, they are missing in it. How to pack everything into one file is part of the lesson on plugins.

### Where does the rest come from?

Your POM is short, because it inherits from a built-in **super POM**. It contains the folders, the repository and the usual plugins. `./mvnw help:effective-pom` prints the complete result. Use this command whenever a setting surprises you.

A new project can also be created from a template, called an **archetype**, with `mvn archetype:generate`. For Spring applications people use the website of the project instead, which creates a ready folder.

### Exercise

A colleague's build prints "Tests run: 0" although there is a file `src/test/java/com/example/shop/CheckMoney.java` with a method that has `@Test`. What is wrong, and what are the two ways to repair it?

### Solution

The plugin that runs the tests selects classes by their name. `CheckMoney` fits none of the patterns, so it is compiled but not run. Rename it to `CheckMoneyTest` or `MoneyTest`, which is the better way. Or add a further pattern to the configuration of the Surefire plugin.

### Key points

- `pom.xml` states facts about the project, and Maven knows the steps.
- Set `maven.compiler.release` and the source encoding in every project.
- Test classes must follow the naming pattern, or they are silently ignored.
- `help:effective-pom` shows your POM together with everything it inherits.

### Questions

Question: What does SNAPSHOT in a version mean?
Answer: The version is still in development, and its content may change. Maven checks from time to time whether a newer snapshot exists. A release version never changes, so releases must not depend on snapshots.

Question: Why is a Maven POM so short although a build needs many steps?
Answer: Maven has conventions. A built-in super POM defines the folders, the repository and the plugins for the usual steps. You write only what is different. The complete result can be shown with help:effective-pom.

Question: Your code compiles, but Maven complains that a newer language feature is not supported. What do you check?
Answer: The property maven.compiler.release. If it is missing, an old default is used, whatever JDK is installed. The JDK that runs Maven must also be at least as new as this value.

## The Maven lifecycle: phases and goals
You type `mvn package`, and Maven compiles, tests and packs. How does it know? The answer is the **lifecycle**, a fixed list of steps in a fixed order. It is the central idea of Maven, and one of the most common interview topics.

### Phases

The most important **phases** of the default lifecycle are:

| Phase | What normally happens |
|---|---|
| `validate` | checks that the project is complete |
| `compile` | compiles `src/main` |
| `test` | compiles and runs the unit tests |
| `package` | creates the jar |
| `integration-test` | runs tests that need the packed program |
| `verify` | checks the results of those tests |
| `install` | copies the jar into the repository on your machine |
| `deploy` | uploads it to a shared repository |

There are more phases in between, such as `process-resources` and `test-compile`. The rule is: **if you name a phase, all phases before it run as well**. So `mvn package` includes `compile` and `test`.

Two small lifecycles stand beside it. `clean` deletes `target`, and `site` creates a documentation page. `mvn clean verify` runs two lifecycles one after the other.

### Goals do the work

A phase is only a name for a moment. The work is done by **goals** of plugins. A plugin is a jar with one or more goals, and a goal is bound to a phase. For the packaging `jar`, these bindings exist already:

| Phase | Plugin and goal |
|---|---|
| `compile` | `compiler:compile` |
| `test-compile` | `compiler:testCompile` |
| `test` | `surefire:test` |
| `package` | `jar:jar` |
| `install` | `install:install` |
| `deploy` | `deploy:deploy` |

You can run a goal directly, without a lifecycle. The colon shows that it is a goal: `mvn dependency:tree`. A name without a colon is a phase.

### install is not "build"

Many people type `mvn clean install` out of habit. `install` copies your jar into `~/.m2/repository`. This is needed only if **another** local project uses it. For checking your project, `mvn verify` does everything.

The habit has two costs. `clean` throws away finished work each time. And installed snapshots of your own modules stay in the local repository. Later, a build of a single module finds the old jar there, instead of the code that you see, and you search for an hour for a bug that you have already fixed.

### Tests in two stages

**Surefire** runs unit tests in the phase `test`. **Failsafe** runs integration tests: classes whose names end with `IT`. It has two goals, bound to two phases:

- `integration-test` runs the tests but does not stop the build at a failure.
- `verify` looks at the results and then stops the build.

Between them is the phase `post-integration-test`, in which a started database or server can be stopped. If the first goal stopped the build at once, the server would stay on. This is why you must always call `mvn verify` and never `mvn integration-test`.

### Useful options

```bash
./mvnw test -Dtest=MoneyTest              # one class
./mvnw test -Dtest=MoneyTest#fillsUpCents # one method
./mvnw package -DskipTests                # compile tests, do not run them
./mvnw package -Dmaven.test.skip=true     # do not even compile them
./mvnw verify -o                          # offline
./mvnw verify -U                          # look for new snapshots now
./mvnw verify -q                          # print only problems
./mvnw verify -X                          # print everything
./mvnw verify -T 1C                       # modules in parallel, 1 thread per core
```

`-D` sets a property. `-DskipTests` hurts when it becomes a habit. The tests then fail for somebody else.

### Exercise

For each wish, give the shortest correct command: (a) check the code before you push, with integration tests, (b) see which libraries the project uses, (c) make a changed library available to another project on your laptop, (d) run only `CartTest`.

### Solution

(a) `./mvnw verify`, because it includes compile, tests, package and the check of the integration tests. (b) `./mvnw dependency:tree`, a goal without a lifecycle. (c) `./mvnw install`, the one case it is made for. (d) `./mvnw test -Dtest=CartTest`.

### Key points

- Naming a phase runs all phases before it.
- Phases are moments, and goals of plugins do the work.
- Use `verify` for checking, and `install` only for other local projects.
- Failsafe runs `*IT` classes, and its `verify` goal decides about success.

### Questions

Question: You run mvn package. Why do the tests run too?
Answer: Maven phases have a fixed order, and asking for one runs all the phases before it. The test phase comes before package, so the code is compiled and tested first.

Question: What is the difference between a phase and a goal?
Answer: A phase is a named step in the lifecycle and does nothing by itself. A goal is a piece of work that a plugin offers, such as compiler:compile. Goals are bound to phases, and Maven runs them when the phase is reached. A goal can also be called directly.

Question: What is the difference between mvn verify and mvn install?
Answer: install does everything that verify does and then copies the artifact into the local repository in the home folder. This is needed only when another project on the same machine uses it. For a check, verify is enough and leaves no old copies behind.

Question: Why does Failsafe have two goals instead of one?
Answer: The tests run in integration-test without stopping the build, so that the post-integration-test phase can shut down servers or databases. After that, the verify goal reads the results and fails the build if a test failed.

## A first Gradle project and its tasks
The same small program in Gradle needs two files. `settings.gradle.kts` names the project, and `build.gradle.kts` describes it. The ending `.kts` means that the script is written in Kotlin. Files named `build.gradle` without `.kts` use Groovy. Kotlin is the recommended choice for new projects, since the editor can check and complete it.

```kotlin
// settings.gradle.kts
rootProject.name = "price-app"
```

```kotlin
// build.gradle.kts
plugins {
    application
}

group = "com.example.shop"
version = "1.0.0"

repositories {
    mavenCentral()
}

dependencies {
    testImplementation("org.junit.jupiter:junit-jupiter:6.0.1")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

application {
    mainClass = "com.example.shop.App"
}

tasks.test {
    useJUnitPlatform()
}
```

- `plugins` adds abilities. Without a plugin, Gradle knows nothing about Java. `java` adds compiling and testing, and `application` builds on it and adds starting and packing a program.
- `repositories` says where libraries come from. In Gradle you must write this. There is no default.
- `dependencies` lists libraries as one text with the three coordinates. The word in front says for what they are used.
- `toolchain` names the Java version for compiling and running. Gradle looks for such a JDK on your machine, even if Gradle itself runs with another one. With an additional plugin it can download it.
- `useJUnitPlatform()` turns on the modern JUnit. Without it, Gradle looks for old JUnit 4 tests and finds none.

`gradle init` creates such a project after a few questions.

### Tasks

Gradle has no fixed lifecycle. It has **tasks**, and each task can depend on others. You name what you want, and Gradle finds what must run before it.

```bash
./gradlew run            # compile and start the program
./gradlew test
./gradlew build          # everything: compile, test, pack
./gradlew tasks          # list the available tasks
./gradlew build --dry-run
```

`--dry-run` lists the tasks in their order without running them. For `build` the most important are:

```text
compileJava -> processResources -> classes -> jar -> assemble
compileTestJava -> testClasses -> test -> check
assemble + check -> build
```

`assemble` creates the results, `check` runs all checks, and `build` is both. So `build` in Gradle corresponds to `verify` in Maven, not to `install`.

### Reading the output

```text
> Task :compileJava UP-TO-DATE
> Task :processResources NO-SOURCE
> Task :classes UP-TO-DATE
> Task :test

BUILD SUCCESSFUL in 1s
```

`UP-TO-DATE` means that nothing has changed since the last run, so the task was skipped. `NO-SOURCE` means that there are no files for it. `FROM-CACHE` means that the result was taken from a cache. This skipping is the reason why a second build takes one second, and why you need no `clean` in Gradle.

By default Gradle prints little. `./gradlew test --tests MoneyTest` runs one class. When a test fails, the console names it and gives the address of an HTML report in `build/reports/tests/test/index.html`.

### The daemon

After the first command, a process stays in the background, the **Gradle daemon**. It keeps loaded classes and information about your project, so the next build starts faster. It ends by itself after some hours without work. `./gradlew --stop` ends it at once, which helps if a build behaves strangely after a change of the JDK.

### Maven and Gradle side by side

| Purpose | Maven | Gradle |
|---|---|---|
| compile | `mvn compile` | `gradle classes` |
| unit tests | `mvn test` | `gradle test` |
| everything | `mvn verify` | `gradle build` |
| copy to the local repository | `mvn install` | `gradle publishToMavenLocal` |
| delete results | `mvn clean` | `gradle clean` |
| show libraries | `mvn dependency:tree` | `gradle dependencies` |

### Exercise

A Gradle project has JUnit tests with `@Test` from `org.junit.jupiter.api`. `./gradlew test` ends successfully, but the report shows zero tests, or newer versions complain that no tests were found. The build script has no block `tasks.test`. What is missing?

### Solution

```kotlin
tasks.test {
    useJUnitPlatform()
}
```

Without this line, Gradle uses its support for JUnit 4, which does not know the new annotation. The launcher in `testRuntimeOnly` is needed too: older Gradle versions added it silently, and Gradle 9 does not.

### Key points

- `settings.gradle.kts` names the project, and `build.gradle.kts` describes it.
- Plugins add tasks, and tasks depend on each other.
- `UP-TO-DATE` means that the task was skipped, because nothing changed.
- `useJUnitPlatform()` is needed for modern JUnit tests.

### Questions

Question: What is the main difference between Maven's lifecycle and Gradle's tasks?
Answer: Maven has a fixed list of phases that always run in order up to the one you name. Gradle has tasks with dependencies, and it runs only the ones that are needed for the requested task. That makes Gradle more flexible, and Maven more uniform.

Question: What does UP-TO-DATE behind a task mean?
Answer: Gradle compared the inputs and outputs of the task with those of the last run and found no difference, so it did not run the task again. It is a sign that everything works well, not a warning.

Question: What is a Java toolchain in Gradle?
Answer: It is a statement which Java version the project uses for compiling, testing and running. Gradle finds a matching JDK, independent of the one that Gradle itself runs on. So everyone builds with the same Java version.
