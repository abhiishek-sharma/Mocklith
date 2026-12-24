---
title: The basics
level: basic
---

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

### Key points

- The wrapper downloads and runs the exact version the project was made for.

### Questions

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

### Key points

- Maven phases have a fixed order, and asking for one runs all the phases before it.

### Questions

Question: You run mvn package. Why do the tests run too?
Answer: Maven phases have a fixed order, and asking for one runs all the phases before it. The test phase comes before package, so the code is compiled and tested first.
