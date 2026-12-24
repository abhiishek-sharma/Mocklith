---
title: Dependencies, plugins and settings
level: intermediate
---

## Scopes and configurations: who sees a library
You need a library for tests, another one only when the program runs, and a third one that the server supplies. If all of them are available everywhere, the jar gets too large, and code can use things by accident. So each dependency gets a label that says where it is visible.

### Two class paths

Think of two lists. The **compile class path** is what the compiler sees. The **runtime class path** is what exists when the program runs. They are not the same:

- A database driver is loaded by name at run time. Your code uses only the interfaces of the JDK, so the compiler need not see the driver.
- An annotation library may be needed only while compiling.

### Maven's scopes

| Scope | Compile | Tests | Run | Passed on |
|---|---|---|---|---|
| `compile` (default) | yes | yes | yes | yes |
| `provided` | yes | yes | no, the server has it | no |
| `runtime` | no | yes | yes | yes |
| `test` | no | yes | no | no |

A sixth scope, `import`, exists only for BOMs, which a later lesson explains.

"Passed on" answers an important question: if project B uses your library A, does B get A's dependencies? These are **transitive** dependencies.

### Gradle's configurations

| Configuration | Meaning |
|---|---|
| `implementation` | needed for compiling and running, an inner detail |
| `api` | the same, and also visible to the compiler of your users |
| `compileOnly` | only for compiling, like `provided` |
| `runtimeOnly` | only for running |
| `testImplementation`, `testRuntimeOnly` | the same for tests |
| `annotationProcessor` | code that runs inside the compiler |

### api or implementation

Maven passes on `compile` dependencies completely. Gradle makes a distinction, which exists only for libraries with the plugin `java-library`:

```kotlin
plugins {
    `java-library`
}

dependencies {
    api("com.example:money:2.1.0")
    implementation("com.example:http-client:1.4.0")
    runtimeOnly("com.example:db-driver:3.0.0")
}
```

```java
public class PriceService {
    private final HttpClient client = new HttpClient();

    public Money priceOf(String product) {
        return client.get("/prices/" + product, Money.class);
    }
}
```

`Money` appears in a **public method**. Whoever calls `priceOf` must know this class, so `money` is `api`. `HttpClient` is only used inside, so it is `implementation`. Users get it at run time, but their compiler does not see it.

The hidden form has two benefits. Your users cannot start to use `HttpClient` by accident, so you can replace it later without breaking them. And if `http-client` changes, Gradle need not compile the users again. So choose `implementation` first, and use `api` only if a type is part of your public methods, parent classes or parameters.

### The trap of accidental use

In Maven the opposite happens easily. Your library `report` needs `commons-text`. Your own code uses a class of it, without naming it in your POM, because it is on the class path anyway. One day `report` drops it, and your code does not compile. The rule: **declare what you import**. `mvn dependency:analyze` lists "used undeclared" and "unused declared" dependencies. Read the second list with care, because libraries that are loaded only by name appear there by mistake.

### Leaving one out

```xml
<dependency>
  <groupId>com.example</groupId>
  <artifactId>report</artifactId>
  <version>2.0.0</version>
  <exclusions>
    <exclusion>
      <groupId>commons-logging</groupId>
      <artifactId>commons-logging</artifactId>
    </exclusion>
  </exclusions>
</dependency>
```

An **exclusion** removes a transitive library. It makes sense when two libraries do the same job, for example two logging systems. Do not use it to solve version conflicts. For that there are better means in the next lesson.

`<optional>true</optional>` is the view from the other side. A library marks a dependency that only some users need. It is not passed on, and whoever wants the feature adds it.

### Exercise

You write a library `invoice`. Its class `InvoiceWriter` has the method `void write(Invoice invoice, PdfDocument target)`. `PdfDocument` comes from `pdf-kit`. Inside, you use `text-tools` to format names. The tests use JUnit. Give the three lines for Gradle.

### Solution

```kotlin
dependencies {
    api("com.example:pdf-kit:4.0.0")
    implementation("com.example:text-tools:1.2.0")
    testImplementation("org.junit.jupiter:junit-jupiter:6.0.1")
}
```

`PdfDocument` is a parameter of a public method, so users need it to compile a call. `text-tools` appears only inside.

### Key points

- The compile class path and the runtime class path are two lists.
- In Maven, `test` and `provided` are not passed on to users.
- In Gradle, use `implementation` by default and `api` only for types in your public interface.
- Declare every library that your code imports, and do not live from transitive ones.

### Questions

Question: When should a library use api and not implementation for a dependency?
Answer: Use api when types from that dependency are part of your own public methods, so callers need it to compile. In all other cases use implementation, which keeps it hidden and avoids needless recompiling.

Question: What is the scope provided for?
Answer: For libraries that are needed to compile but that the environment supplies when the program runs, such as the servlet interface in an application server. They are not packed into the result and not passed on to users.

Question: A database driver has the scope runtime. Why not compile?
Answer: The code should use only the standard JDBC interfaces. With runtime, the compiler does not see the driver's classes, so nobody can use them by accident, and the database can be changed more easily. At run time the driver is found and loaded.

## Version conflicts between dependencies
Your program compiles. When it runs, it stops with `NoSuchMethodError`. The method is there, you can see it in the documentation. This error is so typical for the JVM that you should recognize it at once: another **version** of the library is on the class path than the one your code, or another library, was compiled with.

### How it happens

```text
app
  report 2.0
    table 3.0
      json 2.9
  mail 1.0
    json 2.4
```

Both `table` and `mail` need `json`, in two versions. The class path can hold two jars with the same classes, but Java takes the first one it finds. So the build tool must choose **one** version. Maven and Gradle use different rules:

- **Maven: the nearest wins.** It counts the steps from your project. `json 2.4` is two steps away, `json 2.9` three, so 2.4 is taken. With the same distance, the one that is declared first wins.
- **Gradle: the highest wins.** It takes 2.9.

This program follows both rules:

```java
import java.util.*;

public class Main {
    record Dep(String name, String version) {}

    static final Map<String, List<Dep>> NEEDS = Map.of(
        "app", List.of(new Dep("report", "2.0"), new Dep("mail", "1.0")),
        "report:2.0", List.of(new Dep("table", "3.0")),
        "table:3.0", List.of(new Dep("json", "2.9")),
        "mail:1.0", List.of(new Dep("json", "2.4")));

    static Map<String, String> resolve(boolean nearestWins) {
        Map<String, String> chosen = new LinkedHashMap<>();
        Deque<String> queue = new ArrayDeque<>(List.of("app"));
        while (!queue.isEmpty()) {
            for (Dep dep : NEEDS.getOrDefault(queue.poll(), List.of())) {
                chosen.merge(dep.name(), dep.version(), (old, other) ->
                    nearestWins || old.compareTo(other) >= 0 ? old : other);
                queue.add(dep.name() + ":" + dep.version());
            }
        }
        return chosen;
    }

    public static void main(String[] args) {
        System.out.println("nearest: " + resolve(true));
        System.out.println("highest: " + resolve(false));
    }
}
```

Output:
```text
nearest: {report=2.0, mail=1.0, table=3.0, json=2.4}
highest: {report=2.0, mail=1.0, table=3.0, json=2.9}
```

The queue visits the tree level by level, so the first version found is the nearest one. (The text comparison is good enough for this example. Real tools compare the parts as numbers.)

With Maven's rule, `table` gets an **older** `json` than it was built for. If it calls a method that came in 2.9, you see the error. Gradle's choice is safer, because libraries usually stay compatible upwards. It can fail too, if a new major version removed something.

### The three errors

| Error | Meaning |
|---|---|
| `NoSuchMethodError` | the class exists, but this version has no such method |
| `NoClassDefFoundError`, `ClassNotFoundException` | the class is missing completely |
| `UnsupportedClassVersionError` | a class was compiled for a newer Java than the one that runs |

The third one is no version conflict. The message names a number, such as 65 for Java 21 and 69 for Java 25.

### Finding out

```bash
./mvnw dependency:tree -Dverbose -Dincludes=com.example:json
```

```text
+- com.example:report:jar:2.0:compile
|  \- com.example:table:jar:3.0:compile
|     \- (com.example:json:jar:2.9:compile - omitted for conflict with 2.4)
\- com.example:mail:jar:1.0:compile
   \- com.example:json:jar:2.4:compile
```

```bash
./gradlew dependencyInsight --dependency json --configuration runtimeClasspath
```

Gradle's answer names the chosen version, the reason ("by conflict resolution") and all paths to it. In the output of `gradle dependencies`, an arrow shows a change: `json:2.4 -> 2.9`.

At run time, `java -verbose:class` prints the jar from which each class was loaded. This settles every discussion.

### Repairing it

Set the version in **one** place, also for transitive ones. In Maven:

```xml
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>com.example</groupId>
      <artifactId>json</artifactId>
      <version>2.9</version>
    </dependency>
  </dependencies>
</dependencyManagement>
```

`dependencyManagement` adds nothing to the project. It says: if this library comes in from anywhere, take this version. It beats the rule of the nearest. In Gradle a **constraint** has a similar effect:

```kotlin
dependencies {
    constraints {
        implementation("com.example:json:2.9") {
            because("table 3.0 needs it")
        }
    }
}
```

A constraint raises the version but does not lower it, since the highest still wins. To force an exact or lower version, use `strictly("2.4")`.

### Same classes, other name

Sometimes a library changes its coordinates, for example from `javax.mail` to `jakarta.mail`, or a project contains two jars with the same classes under different names. The tool sees two different libraries and keeps both. Then the order on the class path decides, which may differ between machines. In Maven, the Enforcer plugin can be extended with a check for duplicate classes. Exclude one of the two.

### Exercise

A Maven project uses `web` 5.0, which needs `core` 5.0. You add `plugin-x` 1.0 as the first dependency, and it needs `core` 4.8. The program starts to fail with `NoSuchMethodError` in a class of `web`. Explain why the order matters, and repair it properly.

### Solution

Both paths to `core` have the same length, so the first declared one wins: `core` 4.8 from `plugin-x`. `web` 5.0 was built for 5.0. Moving the dependency below `web` would help, but only by accident, and nobody would understand it. Put `core` 5.0 into `dependencyManagement`, and test `plugin-x` with it. If it does not work with 5.0, look for a newer version of the plugin.

### Key points

- One class path means one version, so the tool must choose.
- Maven takes the nearest version, and Gradle the highest.
- `NoSuchMethodError` at run time points to a wrong version, not to wrong code.
- Look at the tree first, then set the version centrally.

### Questions

Question: The code compiles, but at run time you get a NoSuchMethodError from a library. What probably happened, and how do you check?
Answer: Two dependencies wanted different versions of a library, and the chosen one lacks the method that the other needs. Print the dependency tree to see which versions were asked for and which one won, then set a fitting version.

Question: How do Maven and Gradle resolve a version conflict?
Answer: Maven takes the version that is nearest to the project in the dependency tree, and with equal distance the first declared. Gradle takes the highest requested version. So Maven may choose an older version than a library needs.

Question: What is the difference between dependencies and dependencyManagement in a POM?
Answer: dependencies adds libraries to the project. dependencyManagement only fixes versions and scopes for libraries that are used, directly or transitively. It adds nothing by itself, and child modules can then leave the version out.

## Using and configuring plugins
Maven and Gradle know little by themselves. Compiling, testing, packing, checking style, building images: plugins do all of it. So a large part of build work is to choose plugins, set their options, and tie them to the right moment.

### A plugin in Maven

```xml
<build>
  <plugins>
    <plugin>
      <groupId>org.apache.maven.plugins</groupId>
      <artifactId>maven-surefire-plugin</artifactId>
      <version>3.5.4</version>
      <configuration>
        <excludedGroups>slow</excludedGroups>
        <argLine>-Xmx1g</argLine>
      </configuration>
    </plugin>
    <plugin>
      <groupId>org.apache.maven.plugins</groupId>
      <artifactId>maven-failsafe-plugin</artifactId>
      <version>3.5.4</version>
      <executions>
        <execution>
          <goals>
            <goal>integration-test</goal>
            <goal>verify</goal>
          </goals>
        </execution>
      </executions>
    </plugin>
  </plugins>
</build>
```

Surefire is bound to its phase already, so you only configure it. Failsafe is not part of the default build. The block `executions` says which goals run. Each of them has a preferred phase, so you need no `<phase>` here. For other goals you add it.

If you write no version, Maven uses the one from the super POM or from its built-in list. This changes with the version of Maven, so write versions for all plugins that you name. `pluginManagement` fixes versions and settings for child modules without activating the plugin. It relates to `plugins` as `dependencyManagement` does to `dependencies`.

### A plugin in Gradle

```kotlin
plugins {
    java
    jacoco
    id("com.diffplug.spotless") version "8.0.0"
}

tasks.test {
    useJUnitPlatform { excludeTags("slow") }
    maxHeapSize = "1g"
    finalizedBy(tasks.jacocoTestReport)
}
```

`java` and `jacoco` are part of Gradle and have no version. Others come from the **Gradle Plugin Portal** and need one. A plugin adds tasks and a block for its settings. `finalizedBy` says that the report follows each test run.

### Plugins you meet in most projects

| Purpose | Maven | Gradle |
|---|---|---|
| unit tests | Surefire | `test` task |
| integration tests | Failsafe | a further test suite |
| test coverage | JaCoCo | `jacoco` |
| code format | Spotless | Spotless |
| style and mistakes | Checkstyle, SpotBugs, Error Prone | the same |
| rules for the build | Enforcer | own checks, constraints |
| one jar with everything | Shade, Assembly | Shadow |
| Spring Boot | `spring-boot-maven-plugin` | `org.springframework.boot` |
| container image | Jib, Spring Boot | the same |

The **Enforcer** is worth a closer look. It can demand a minimum version of Java and Maven, forbid certain libraries, and stop the build if one library is needed in different versions (`dependencyConvergence`).

### One jar with everything

A normal jar contains only your classes. To start a program with `java -jar`, two things are missing: the main class in the file's description, and the libraries. There are several ways:

1. **A fat jar** made with Shade or Shadow unpacks all libraries and puts their classes into one jar. If two libraries contain a file with the same name, for example in `META-INF/services`, one overwrites the other, unless you configure that they are joined. Such a jar starts and then does not find a driver.
2. **Relocation** changes the package names of a library inside the fat jar, so that it cannot conflict with another version. Libraries that hide their dependencies use this.
3. **Spring Boot** keeps the libraries as whole jars inside the big jar, and starts them with its own loader. So nothing is overwritten.
4. **A folder** with your jar and a folder `lib`. Gradle's `application` plugin makes it, with start scripts, by `installDist`. It is simple, and good for containers, since the libraries form a layer of their own.

### Integration tests in Gradle

```kotlin
testing {
    suites {
        register<JvmTestSuite>("integrationTest") {
            useJUnitJupiter()
            dependencies { implementation(project()) }
        }
    }
}

tasks.check { dependsOn(testing.suites.named("integrationTest")) }
```

This creates a folder `src/integrationTest/java`, configurations for its libraries and a task with the same name. The last line makes `check`, and therefore `build`, run it.

### Exercise

After building a fat jar with the Shade plugin, `java -jar app.jar` fails with "No suitable driver found for jdbc:...". In the IDE the program works. The driver is on the list of dependencies. What happened?

### Solution

JDBC finds drivers through text files named `META-INF/services/java.sql.Driver` in the jars. Two libraries bring such a file, and in the fat jar only one of them survived. Configure the `ServicesResourceTransformer` of the Shade plugin, which joins these files. In the IDE, each library is a jar of its own, so both files exist.

### Key points

- Plugins do all the work, so fix their versions.
- `pluginManagement` prepares settings, and `plugins` activates them.
- A fat jar can lose files with equal names, above all in `META-INF/services`.
- The Enforcer plugin turns rules about versions and tools into checks.

### Questions

Question: What is the difference between plugins and pluginManagement?
Answer: pluginManagement defines versions and settings that apply if a plugin is used, but it does not activate it. plugins activates it. In a parent POM, pluginManagement lets child modules use a plugin with a short entry and the agreed settings.

Question: Why does java -jar with a normal Maven jar usually fail?
Answer: The jar contains only the project's own classes. The main class is not named in the manifest, and the libraries are missing. You need a plugin that writes the manifest and packs the libraries, such as Shade or the one of Spring Boot, or a folder with all jars and a start script.

Question: What does relocation in a fat jar mean?
Answer: The packages of a library are renamed inside the jar, and all references to them are changed too. So the program can contain its own version of a library without a conflict with another version on the same class path.

## Properties, profiles and personal settings
Some values appear several times, some depend on the machine, and some must never be in the repository. Each kind has its own place. Mixing them leads to builds that work only for one person.

### Properties in Maven

```xml
<properties>
  <maven.compiler.release>21</maven.compiler.release>
  <jackson.version>2.20.0</jackson.version>
</properties>

<dependencies>
  <dependency>
    <groupId>com.fasterxml.jackson.core</groupId>
    <artifactId>jackson-databind</artifactId>
    <version>${jackson.version}</version>
  </dependency>
</dependencies>
```

A **property** is a name for a value, used with `${...}`. Some names configure plugins directly, such as `maven.compiler.release`. Others are built in, such as `${project.version}` and `${project.basedir}`. On the command line, `-Djackson.version=2.20.1` overrides a property for one run. A parent such as the one of Spring Boot defines dozens of version properties, so you can change a version by setting the property of that name.

### Profiles

A **profile** is a part of the POM that is active only under a condition:

```xml
<profiles>
  <profile>
    <id>coverage</id>
    <build>
      <plugins>
        <plugin>
          <groupId>org.jacoco</groupId>
          <artifactId>jacoco-maven-plugin</artifactId>
        </plugin>
      </plugins>
    </build>
  </profile>
</profiles>
```

`./mvnw verify -Pcoverage` turns it on. Profiles can also be activated by a property, by the Java version or by the operating system. `./mvnw help:active-profiles` shows what is on.

Good uses are optional checks and differences between operating systems. A bad use, although common, is one profile per environment: `-Pprod` packs other settings into the jar. Then you test one file and deploy another. Build **one** jar, and give it its settings from outside when it starts, by environment variables or a file.

### settings.xml

The file `~/.m2/settings.xml` is personal and is never committed. It holds logins for repositories, the address of a company mirror, and the proxy:

```xml
<settings>
  <mirrors>
    <mirror>
      <id>company</id>
      <mirrorOf>*</mirrorOf>
      <url>https://repo.example.com/maven-all</url>
    </mirror>
  </mirrors>
  <servers>
    <server>
      <id>company</id>
      <username>${env.REPO_USER}</username>
      <password>${env.REPO_TOKEN}</password>
    </server>
  </servers>
</settings>
```

The `id` connects a login with a repository. If the two names differ, Maven sends no login, and you get `401 Unauthorized`, although the password is right. Look at the `id` first.

Options that everyone needs belong to the project: `.mvn/maven.config` holds command line options, and `.mvn/jvm.config` holds options for Java, such as `-Xmx2g`.

### The same in Gradle

| Need | Place |
|---|---|
| shared options of the build | `gradle.properties` in the project |
| personal options and logins | `~/.gradle/gradle.properties` |
| one run | `-Pname=value`, or the variable `ORG_GRADLE_PROJECT_name` |
| values in a script | normal Kotlin `val` |

```properties
# gradle.properties, committed
org.gradle.parallel=true
org.gradle.caching=true
org.gradle.configuration-cache=true
org.gradle.jvmargs=-Xmx2g
```

```kotlin
val release = providers.gradleProperty("releaseName").orElse("dev")

tasks.register("showRelease") {
    val name = release
    doLast { println("release: ${name.get()}") }
}
```

`./gradlew showRelease -PreleaseName=1.4` prints `release: 1.4`. The personal file wins over the one in the project, and the command line wins over both. `-P` sets a property of the Gradle build, and `-D` sets a system property of the Java process.

Gradle has no profiles and needs none, because a script can use an `if`. The same advice applies: do not build different jars per environment.

### Resource filtering

Maven can replace placeholders in files of `src/main/resources`, if you turn on **filtering**. This is useful for writing the version into a file. It also changes every other `${...}` in these files, and it damages binary files such as certificates or images. So filter only one folder with text files.

### Exercise

A project has the profiles `dev`, `test` and `prod`, and each packs another `application.properties`. In production, a wrong jar was deployed, which used the test database. Propose a design in which this cannot happen.

### Solution

Remove the three profiles and build one jar without any address or password in it. The program reads the database address from an environment variable or from a file outside the jar, and it stops with a clear message if it is missing. The same jar moves from test to production. A deployment then differs only in the settings of the place where it runs, and the tested file is the deployed one.

### Key points

- Properties name values, and `-D` or `-P` overrides them for one run.
- Logins belong into `~/.m2/settings.xml` or `~/.gradle/gradle.properties`, never into the project.
- A `401` in Maven often means that the server `id` does not match the repository `id`.
- Do not build one jar per environment.

### Questions

Question: Why is it a bad idea to have a Maven profile for each environment?
Answer: Each profile creates a different jar, so the file that was tested is not the file that runs in production. A mistake in the choice of the profile is hard to see. It is better to build once and to supply the settings from outside at the start.

Question: Where do you store the password for a company repository?
Answer: In the personal settings file in the home folder, or in environment variables that the settings file refers to. On the build server they come from its secret store. The project contains only the address and the id of the repository.

Question: Maven reports 401 Unauthorized, but the login works in the browser. What do you check?
Answer: Whether the id of the server entry in settings.xml is the same as the id of the repository or mirror in use. If they differ, Maven sends no login. After that I check environment variables and whether a mirror redirects the request.
