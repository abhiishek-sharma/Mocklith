---
title: Large builds and how Gradle works
level: advanced
---

## Several modules in one build
A program grows. The web part uses classes of the database part, the price rules are mixed with both, and every small change compiles everything. If you split the code into **modules**, each has its own source, its own dependencies and its own jar, and the build tool knows who needs whom. The borders become real: code cannot use what it does not declare.

### Maven: parent and modules

```text
shop/
  pom.xml
  money/pom.xml
  web/pom.xml
```

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example.shop</groupId>
  <artifactId>shop</artifactId>
  <version>1.0.0-SNAPSHOT</version>
  <packaging>pom</packaging>
  <modules>
    <module>money</module>
    <module>web</module>
  </modules>
  <properties>
    <maven.compiler.release>21</maven.compiler.release>
  </properties>
</project>
```

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>com.example.shop</groupId>
    <artifactId>shop</artifactId>
    <version>1.0.0-SNAPSHOT</version>
  </parent>
  <artifactId>web</artifactId>
  <dependencies>
    <dependency>
      <groupId>com.example.shop</groupId>
      <artifactId>money</artifactId>
      <version>${project.version}</version>
    </dependency>
  </dependencies>
</project>
```

Two relations meet here, and they are independent. `<modules>` is **aggregation**: a command in the root runs for all modules. `<parent>` is **inheritance**: the module takes over properties, versions and plugin settings. Usually one file does both jobs, but a company parent, for example, is inherited without listing its children.

The part of Maven that sorts the modules is the **reactor**. It builds `money` before `web`, because of the dependency, whatever the order in the list.

```bash
./mvnw verify                 # all
./mvnw verify -pl web -am     # web and what it needs
./mvnw verify -pl money -amd  # money and everything that uses it
./mvnw verify -rf web         # go on from web after a failure
```

`-pl` names projects, `-am` means "also make", and `-amd` "also make dependents". Without `-am`, `-pl web` takes `money` from the local repository, where an old copy may be. This is the most frequent source of "but I have changed that".

### Gradle: settings and projects

```kotlin
// settings.gradle.kts
rootProject.name = "shop"
include("money", "web")
```

```kotlin
// web/build.gradle.kts
plugins {
    application
}

dependencies {
    implementation(project(":money"))
}

application { mainClass = "com.example.shop.App" }
```

A colon separates the levels in the name. `./gradlew :web:test` runs one task in one project, and `./gradlew test` runs the task of this name everywhere. Gradle always builds the needed projects first, so there is no old copy. If only `money` has changed, `web` is compiled again only if something in the **public** part of `money` is different.

### How to cut

- Cut by **topic**, not by technical layer. `orders` and `payments` can change alone. `controllers`, `services` and `entities` always change together, so this cut brings nothing.
- No circles. Neither tool allows two modules to need each other. If it seems necessary, put the common part into a third module.
- Beware of the module `common`, on which everything depends. Each change in it builds everything again, and it grows, because it is the easiest place for anything. Split it by topic.
- Put public interfaces and inner classes into different packages, or use `api` and `implementation` with care, so that a module has a small surface.

Two or three modules are fine for a medium application. Fifty modules need a team that looks after the build.

### Several builds together

If two repositories develop in parallel, publishing a snapshot for each change is slow. Gradle has the **composite build**: `includeBuild("../money-lib")` in the settings, or `--include-build` on the command line, replaces the published library by the local source for this build. With Maven, you use `mvn install` in the library for this purpose.

### Exercise

`./mvnw test -pl web` fails with "cannot find symbol: method round()" of a class in `money`. The method exists in the source of `money`, since yesterday. Which command works, and what is the reason?

### Solution

With `-pl web`, Maven builds only this module and takes `money` from `~/.m2/repository`. There lies a jar from last week without the method. `./mvnw test -pl web -am` builds `money` first and uses its fresh classes. Avoid `mvn install` as a habit, so that such old copies do not arise at all. Without a copy, Maven would at least tell you that the module is missing.

### Key points

- `<modules>` lists what is built together, and `<parent>` says from whom settings are inherited.
- Use `-pl` together with `-am`, or old copies from the local repository are used.
- In Gradle, `project(":money")` connects modules, and the order follows from it.
- Cut modules by topic, and avoid one large common module.

### Questions

Question: What is the difference between aggregation and inheritance in Maven?
Answer: Aggregation is the list of modules in a POM, so that one command builds all of them in the right order. Inheritance is the parent element, by which a module takes over properties, managed versions and plugin settings. One POM often does both, but they can be separate.

Question: What does mvn verify -pl web -am do?
Answer: It builds the module web and all modules of the same project that web needs, in the right order. Without -am, the needed modules would be taken from the local or remote repository, possibly in an old state.

Question: How would you split an application with one huge module?
Answer: I look for topics that change independently, such as orders and payments, and first separate them by packages inside the module. When the dependencies run only in one direction, I move one topic into its own module. I start with a part that has few connections, and avoid a big shared module.

## One place for versions: BOMs, platforms and catalogs
Twelve modules use the same JSON library. In three of them somebody raised the version. Now the versions depend on which module you look at, and the error from the lesson about conflicts is only a matter of time. Large builds need one place for versions.

### Managed versions in the parent

In Maven, the parent lists versions in `dependencyManagement`. The modules leave the version out:

```xml
<dependency>
  <groupId>com.fasterxml.jackson.core</groupId>
  <artifactId>jackson-databind</artifactId>
</dependency>
```

If a module writes a version nevertheless, its own version wins. A rule of the Enforcer plugin or a look in the review prevents this.

### BOM: a list that somebody else maintains

Frameworks consist of thirty libraries that fit together only in certain versions. Their authors publish a **BOM**, a bill of materials. It is a POM that contains only managed versions. You import it:

```xml
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.junit</groupId>
      <artifactId>junit-bom</artifactId>
      <version>6.0.1</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

After that, you name every library of this family without a version. One number moves all of them. The BOM also has an effect on transitive libraries, which writing the same number in each module does not have.

If two BOMs manage the same library, the **first** one in the list wins. And an entry that you write directly into `dependencyManagement` wins over all imported ones. So you can correct a single version of a BOM.

In Spring projects, `spring-boot-starter-parent` brings such a list by inheritance. A company with its own parent imports `spring-boot-dependencies` instead, since a project can have only one parent.

### Platforms in Gradle

```kotlin
dependencies {
    implementation(platform("com.example:shop-bom:4.2.0"))
    implementation("com.fasterxml.jackson.core:jackson-databind")
}
```

`platform` reads a Maven BOM and turns its entries into recommendations. If another library asks for a higher version, the higher one wins, as always in Gradle. `enforcedPlatform` forces the versions of the BOM, also downwards. Use this only in applications, never in a library, because it would force all users too.

You can write a platform of your own with the plugin `java-platform`, and use it in all projects of the company.

### Version catalogs

A **version catalog** is a file that Gradle reads by itself, `gradle/libs.versions.toml`:

```toml
[versions]
jackson = "2.20.0"
junit = "6.0.1"

[libraries.jackson]
module = "com.fasterxml.jackson.core:jackson-databind"
version.ref = "jackson"

[libraries.junit-jupiter]
module = "org.junit.jupiter:junit-jupiter"
version.ref = "junit"

[plugins]
spotless = { id = "com.diffplug.spotless", version = "8.0.0" }
```

```kotlin
plugins {
    java
    alias(libs.plugins.spotless)
}

dependencies {
    implementation(libs.jackson)
    testImplementation(libs.junit.jupiter)
}
```

A hyphen in the name becomes a dot. The editor completes the names, and a typing mistake is an error at once. Bots that propose updates understand this file.

Do not confuse the two. A catalog only gives you **names**. It does not influence transitive libraries. A platform influences **which version is chosen**. Many builds use both: the catalog for names, and a platform for families.

### Ranges and snapshots

Maven allows ranges such as `[1.2,2.0)`, and Gradle allows `1.+` and `latest.release`. The build then gives another result tomorrow, without any change in your repository. Avoid them in everything that you release. The same is true for `SNAPSHOT` versions, whose content changes.

If you need dynamic versions in Gradle, lock them. `dependencyLocking { lockAllConfigurations() }` and `./gradlew dependencies --write-locks` create a file with the chosen versions, which you commit.

### Exercise

A Maven parent imports BOM A, which manages `netty` 4.1.100, and after it BOM B, which manages `netty` 4.1.118. A security report demands at least 4.1.118. The tree shows 4.1.100. Why, and what are two ways to repair it?

### Solution

With imported BOMs, the first one that manages a library wins, and that is A. Either import B before A, which changes the choice for all libraries that both manage, so check the tree afterwards. Or add an entry for `netty` with 4.1.118 directly to `dependencyManagement`. Direct entries win over every import, and only this one library changes. The second way is more precise, and a comment should say when it can be removed.

### Key points

- Keep versions in the parent, a BOM or a platform, and leave them out in modules.
- A BOM also controls transitive libraries of its family.
- The first imported BOM wins, and a direct entry wins over all.
- A Gradle catalog gives names, and only a platform or constraint chooses versions.

### Questions

Question: What does a BOM give you that writing the same version number in each module does not?
Answer: It keeps a tested set of versions in one place, and it also controls the versions of managed libraries that arrive through other dependencies. You update one number and all modules move together.

Question: What is the difference between a version catalog and a platform in Gradle?
Answer: A catalog is a shared list of names and versions that makes build scripts shorter and safer to write. It has no influence on transitive dependencies. A platform takes part in the resolution and recommends or enforces versions for everything on the class path.

Question: Why are version ranges a problem for releases?
Answer: The build file stays the same, but the chosen version changes when a new release appears. The same commit then gives different results on different days, and an error cannot be reproduced. Use fixed versions, or a committed lock file.

## How Gradle works inside: phases, tasks and lazy values
A Gradle script looks like a list of settings, but it is a program. If you do not know **when** each line runs, you write builds that are slow or use wrong values. This lesson shows the model behind it.

### Three phases

1. **Initialization.** Gradle reads `settings.gradle.kts` and finds out which projects exist.
2. **Configuration.** It runs the build scripts and creates the graph of the tasks.
3. **Execution.** It runs the requested tasks and those they need.

A small script makes this visible:

```kotlin
println("configuring the project")

tasks.register("pack") {
    println("configuring pack")
    doLast { println("running pack") }
}

tasks.register("ship") {
    dependsOn("pack")
    doLast { println("running ship") }
}

tasks.register("unused") {
    println("configuring unused")
}
```

`./gradlew -q ship` prints:

```text
configuring the project
configuring pack
running pack
running ship
```

The code directly in the block of a task belongs to the **configuration**. Only `doLast`, `doFirst` and methods with `@TaskAction` run in the **execution**. A classic mistake is to put work directly into the block, for example copying files or asking a server. Then it happens at each command, even for `./gradlew tasks`.

`unused` was never configured. `tasks.register` creates a task only when it is needed. The older `tasks.create` and the direct access to all tasks create everything at once. With thousands of tasks, this difference costs seconds in each build.

### A task type of your own

```kotlin
abstract class CountLines : DefaultTask() {
    @get:InputFile
    abstract val source: RegularFileProperty

    @get:OutputFile
    abstract val report: RegularFileProperty

    @TaskAction
    fun count() {
        val lines = source.get().asFile.readLines().size
        report.get().asFile.writeText("$lines\n")
        println("counted $lines lines")
    }
}

tasks.register<CountLines>("countLines") {
    source = layout.projectDirectory.file("src/main/java/shop/App.java")
    report = layout.buildDirectory.file("lines.txt")
}
```

The class declares what the task reads and what it writes. Gradle creates the abstract properties itself. The first run prints `counted 7 lines`. The second run prints `UP-TO-DATE`, because input and output are unchanged.

### Lazy values

`RegularFileProperty`, `Property<String>` and `Provider` are **lazy**. They hold not a value but the way to get it, and they are read as late as possible. Two things follow.

- The order in the script does not matter. If another line changes `layout.buildDirectory` later, `report` follows.
- A value can carry a dependency. If a task uses the output of another one as its input, Gradle knows that the other must run first:

```kotlin
tasks.register<Zip>("packReport") {
    from(tasks.named<CountLines>("countLines").flatMap { it.report })
    destinationDirectory = layout.buildDirectory.dir("reports")
    archiveFileName = "report.zip"
}
```

There is no `dependsOn` here, and none is needed. This connection is better than a hand written `dependsOn`, because it cannot be forgotten and cannot be wrong. Do not call `get()` during the configuration. It takes the value too early and gives away all these benefits.

### The order of tasks

| Statement | Meaning |
|---|---|
| `dependsOn(x)` | run x before, always |
| `mustRunAfter(x)` | if both run, x is first |
| `finalizedBy(x)` | run x afterwards, also after a failure |

### The configuration cache

The result of the configuration phase can be stored, too. With `org.gradle.configuration-cache=true`, Gradle skips the first two phases if no script or setting has changed. In large builds this saves many seconds for each command. The price is stricter rules: a task may not use the object `project` while it runs, and values from the environment must be read through `providers`, so that Gradle knows about them. Gradle prints a report with the places that break the rules. Older plugins are the usual cause.

### Exercise

This task should write the current Git branch into a file. It has two mistakes. Find them.

```kotlin
tasks.register("branchFile") {
    val branch = Runtime.getRuntime().exec(arrayOf("git", "branch"))
        .inputStream.bufferedReader().readText()
    file("build/branch.txt").writeText(branch)
}
```

### Solution

All the work stands in the configuration block and not in an action, so it happens as soon as the task is configured, and the task itself does nothing. And neither input nor output is declared, so Gradle can neither skip nor cache it, and no other task can use the file as an input. A better version is a class with an input property `branch`, set from `providers.exec { commandLine("git", "branch", "--show-current") }.standardOutput.asText`, an output file, and the writing in a method with `@TaskAction`.

### Key points

- Scripts run in the configuration phase, and only actions run in the execution phase.
- `tasks.register` creates tasks only when they are needed.
- Declared inputs and outputs make skipping and caching possible.
- Connect tasks through lazy values instead of `dependsOn` where one uses the result of another.

### Questions

Question: What is the difference between the configuration phase and the execution phase in Gradle?
Answer: In the configuration phase Gradle runs the build scripts and builds the graph of tasks. In the execution phase it runs the actions of the requested tasks. Work that stands directly in a task's block runs during configuration, so it belongs into doLast or a task action.

Question: Why is tasks.register better than tasks.create?
Answer: register only announces the task and configures it when it is really needed. create builds and configures it at once. In large builds with thousands of tasks, avoiding the unnecessary configuration makes each command faster.

Question: How does Gradle know that one task must run before another if there is no dependsOn?
Answer: Through its inputs. If a property of one task is set from the output property of another, the provider carries the information which task creates the value. Gradle adds the dependency by itself.

## Incremental work, caches and build speed
The fastest work is work that you do not do. Both tools can skip steps, but Gradle has built its whole design on it. To use this, you must know how the tool decides that something can be skipped, and what makes it decide wrongly.

### The principle

For each task, Gradle calculates a **fingerprint** of the inputs: contents of the source files, class path, settings, version of the tool. Then there are three cases:

- The same as in the last run, and the outputs are untouched: `UP-TO-DATE`.
- Not the same as last time, but known from an earlier run: take the stored result, `FROM-CACHE`.
- New: run the task and store the result.

```java
import java.util.*;
import java.util.function.Function;

public class Main {
    static class Task {
        final String name;
        final Function<String, String> action;
        final Map<String, String> cache = new HashMap<>();
        String lastInput;

        Task(String name, Function<String, String> action) {
            this.name = name;
            this.action = action;
        }

        String run(String input) {
            String state = input.equals(lastInput) ? "UP-TO-DATE"
                : cache.containsKey(input) ? "FROM-CACHE" : "EXECUTED";
            System.out.print(name + " " + state + "  ");
            lastInput = input;
            return cache.computeIfAbsent(input, action);
        }
    }

    public static void main(String[] args) {
        Task compile = new Task("compile", code -> code.replaceAll("//.*", ""));
        Task test = new Task("test", classes -> "ok");
        for (String code : List.of("a=1", "a=1", "a=1//note", "a=2", "a=1")) {
            test.run(compile.run(code));
            System.out.println();
        }
    }
}
```

Output:
```text
compile EXECUTED  test EXECUTED
compile UP-TO-DATE  test UP-TO-DATE
compile EXECUTED  test UP-TO-DATE
compile EXECUTED  test EXECUTED
compile FROM-CACHE  test FROM-CACHE
```

Look at the third line. Only a comment was added. The compiler must run, but its result is the same as before, so the tests need not run. Gradle does this with real class files. It even compares only the **public interface** of a jar when it decides whether users of the jar must be compiled again.

### The build cache

`UP-TO-DATE` works only in the same folder. The **build cache** goes further. With `org.gradle.caching=true`, results are stored in your home folder under their fingerprint. If you switch between two branches, the results of both are there. A **remote cache** on a server shares them: the build server fills it, and every developer gets finished results for code that has not changed.

### What destroys it

- **An input that changes always.** The time of the build or a build number in a file makes the fingerprint new each time. All later tasks run as well. Write such values only in release builds.
- **An undeclared input.** A task reads a file or an environment variable that it does not declare. Gradle does not see the change and gives an old result. This is the reason why people begin to type `clean`. Repair the declaration instead.
- **Absolute paths.** Results differ from machine to machine, so a remote cache never fits. Mark files with `@PathSensitive(PathSensitivity.RELATIVE)`.
- **Two tasks that write to the same folder.** Each sees the outputs of the other as a foreign change.

### Maven

Maven's plugins skip less. The compiler plugin notices changes, but in case of doubt it compiles the whole module, and tests run each time. There is an official **build cache extension**, which stores results per module by the content of the source. You add it in `.mvn/extensions.xml`. `mvnd`, the Maven daemon, keeps a warm Java process and builds modules in parallel. Without additions you save time with `-T 1C` and by building only the affected modules with `-pl` and `-am`.

### Finding out what is slow

```bash
./gradlew build --profile      # HTML report in build/reports/profile
./gradlew build --scan         # detailed report on a server
./gradlew build --info         # says why a task was not up to date
./mvnw verify -Dstyle.color=never | grep -E "^\[INFO\] .* SUCCESS"
```

`--scan` uploads information about your build to a public service, so ask in a company before you use it.

Then work on the largest part. Most often this is the tests:

- Run test classes in parallel: `maxParallelForks` in Gradle, `forkCount=1C` in Surefire.
- Do not start a new Java process per class (`forkEvery`, `reuseForks=false`) without a reason.
- In Spring projects, reduce the number of different application contexts.

Give the tool enough memory. If the garbage collector works all the time, everything is slow: `org.gradle.jvmargs=-Xmx4g`, or `-Xmx` in `.mvn/jvm.config`.

### Exercise

A Gradle build runs all tests each time, even without a change. `--info` says: "Input property 'classpath' file build/resources/main/build-info.properties has changed". What is the cause, and what are two repairs?

### Solution

A task writes `build-info.properties`, probably with the current time. The file lies on the class path of the tests, so their inputs are new each time. First, write the time only for releases, and a fixed text during development. Second, tell Gradle that this file does not matter for the class path: `normalization { runtimeClasspath { ignore("build-info.properties") } }`.

### Key points

- A task is skipped if the fingerprint of its declared inputs is known.
- The build cache reuses results from other branches and other machines.
- Changing values such as the time, and undeclared inputs, are the main enemies.
- Measure with a profile first, since tests are usually the largest part.

### Questions

Question: A custom Gradle task gives an old result after you changed one of its files. What is most likely wrong?
Answer: The task reads the file but does not declare it as an input. Gradle compares only declared inputs, so it believes that nothing changed and skips the task or takes the result from the cache.

Question: Why is running clean before each build a bad habit?
Answer: It deletes the results that allow the tool to skip work, so every build is a full one. If a build is wrong without clean, some input or output is not declared correctly, or two tasks write to the same place. That should be repaired.

Question: What is the difference between UP-TO-DATE and FROM-CACHE?
Answer: UP-TO-DATE means that the results of the last run are still in the build folder and fit the inputs. FROM-CACHE means that they were not there or did not fit, but a result with the same input fingerprint was found in the local or remote cache and copied.

## Sharing build logic between modules
Twelve modules need the same Java version, test settings and style checks. Copying the block twelve times means that it will soon exist in twelve versions. Build logic is code and deserves the same care as other code: one place, a name and a test.

### Maven: the parent POM

In Maven the answer is inheritance. The parent holds properties, `dependencyManagement`, `pluginManagement` and the plugins that all modules use. A company often has a parent POM of its own that is published like a library:

```xml
<parent>
  <groupId>com.example.build</groupId>
  <artifactId>company-parent</artifactId>
  <version>12</version>
  <relativePath/>
</parent>
```

The empty `relativePath` tells Maven to take it from the repository and not from the folder above. Since there is only one parent, it must fit all. Keep it small: versions, Java level, a few checks. If half of the modules have to switch something off, it does not belong there. BOMs complete the picture, because you can import several.

### Gradle: convention plugins

In older Gradle builds, the root script configures the others with `allprojects { }` or `subprojects { }`. You open a module, and its script does not show what applies to it, because the settings come from outside. It also couples all projects and disturbs the caches. The recommended way is a **convention plugin**: a script with a name, which each module applies itself.

```text
buildSrc/
  build.gradle.kts
  src/main/kotlin/shop.java-conventions.gradle.kts
```

```kotlin
// buildSrc/build.gradle.kts
plugins {
    `kotlin-dsl`
}

repositories {
    gradlePluginPortal()
}
```

```kotlin
// buildSrc/src/main/kotlin/shop.java-conventions.gradle.kts
plugins {
    java
}

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

tasks.withType<JavaCompile>().configureEach {
    options.compilerArgs.add("-Xlint:all")
}

tasks.test { useJUnitPlatform() }
```

```kotlin
// money/build.gradle.kts
plugins {
    `java-library`
    id("shop.java-conventions")
}
```

The name of the file is the name of the plugin. The script of the module is now short, and it tells the reader where the rest comes from. `buildSrc` is a special folder that Gradle builds before everything else. A disadvantage: each change in it makes the whole build start anew. Large projects therefore use a normal **included build**, often with the name `build-logic`, which is connected in the settings with `includeBuild("build-logic")`. It works in the same way and behaves better with changes.

`configureEach` instead of `all` keeps the tasks lazy, as in the lesson before.

### Your own Maven plugin

If a needed step does not exist, look first for a plugin that can run commands, such as `exec-maven-plugin`. A real plugin is a module with the packaging `maven-plugin`. It contains classes that Maven calls **Mojos**, one per goal:

```java
@Mojo(name = "check-names", defaultPhase = LifecyclePhase.VERIFY)
public class CheckNamesMojo extends AbstractMojo {

    @Parameter(defaultValue = "${project.build.sourceDirectory}")
    private File sources;

    @Parameter(property = "names.fail", defaultValue = "true")
    private boolean fail;

    @Override
    public void execute() throws MojoFailureException {
        File[] files = sources.listFiles((dir, name) -> name.contains(" "));
        if (files != null && files.length > 0 && fail) {
            throw new MojoFailureException("file names contain spaces");
        }
        getLog().info("names are fine");
    }
}
```

`@Mojo` gives the goal its name and its usual phase. `@Parameter` fills the fields from the configuration. A `MojoFailureException` means "the project has a problem", and a `MojoExecutionException` means "the plugin itself could not work". This difference appears in the output and helps the reader.

### How much logic is too much?

A build file that needs an explanation will be avoided by the team, until only one person dares to touch it. Prefer standard plugins with few settings. Do unusual things, such as deployments, in scripts outside the build, not in it. If build code grows beyond some lines, move it to a plugin with tests. Gradle offers **TestKit** for this, which runs a small build in a temporary folder.

### Exercise

The root script of a Gradle build contains `subprojects { apply(plugin = "java"); ... }`. The new module `docs` contains only text files and fails, because Java settings are applied to it. Describe the change to convention plugins in three steps.

### Solution

First, create `build-logic` or `buildSrc` with a script `shop.java-conventions.gradle.kts`, and move the content of the `subprojects` block there. Second, apply this plugin in each Java module with one line, and delete the block in the root. Third, leave `docs` without it, or give it its own small conventions. Now each script shows what the module is, and `docs` gets nothing that it does not need.

### Key points

- Maven shares settings through a parent, and a project has only one.
- Gradle shares settings through convention plugins that each module applies itself.
- Avoid `allprojects` and `subprojects`, because they hide where settings come from.
- Prefer standard plugins, and test build logic that grows.

### Questions

Question: What is a convention plugin, and why is it better than a subprojects block?
Answer: It is a small plugin of the build itself that contains the shared settings. Modules apply it by name, so each script shows what applies to it. A subprojects block configures from outside, also modules that do not want it, and couples the projects, which works badly with the configuration cache.

Question: What should a company parent POM contain, and what not?
Answer: Shared versions, the Java level, plugin versions with basic settings and a few checks that all projects need. It should not contain dependencies that every module then inherits, or settings that only some projects want, because a child cannot simply remove them.

Question: What is a Mojo?
Answer: It is the Java class behind a goal of a Maven plugin. Annotations give the name of the goal, its default phase and its parameters. Maven creates the object, fills the parameters from the configuration and calls execute.
