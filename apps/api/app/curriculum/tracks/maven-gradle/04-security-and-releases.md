---
title: Security and releases
level: advanced
---

## Repeatable and secure builds
A build downloads hundreds of files from the internet and runs many of them, since plugins are programs. It also holds the keys to your repositories. So two questions belong together: do you get the same result each time, and does the result contain only what you wanted?

### Control where files come from

Every additional repository is another place that can deliver a file. Two dangers follow.

The first is **dependency confusion**. An internal library `com.acme:billing` lies on your own server. If the build asks a public repository as well, somebody could offer the same coordinates there with a higher version. Maven Central protects names, because a publisher must prove that a group belongs to them. Not every repository does this.

The second is an abandoned address. An old repository in some POM may belong to somebody else today.

In Gradle you name the repositories once and tie groups to them:

```kotlin
// settings.gradle.kts
dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories {
        exclusiveContent {
            forRepository {
                maven("https://repo.example.com/internal") { name = "internal" }
            }
            filter { includeGroupByRegex("com\\.acme.*") }
        }
        mavenCentral()
    }
}
```

`exclusiveContent` says: this group comes only from here, and nothing else does. The first line forbids that single modules add repositories.

In Maven, let everything pass through one repository manager of the company with `<mirrorOf>*</mirrorOf>`, and set the rules there. Current Maven versions also refuse repositories with plain `http` by default, because somebody on the way could change the files.

### Verify the content

Fixed versions are not enough if the file behind them can change. Gradle can check every file:

```bash
./gradlew --write-verification-metadata sha256 build
```

This creates `gradle/verification-metadata.xml` with the checksums of all files, also of plugins. From now on, a different file stops the build. At each update you create new entries, and you should look at them in the review. Checking signatures is possible too.

Maven compares each file with the checksum that lies **beside** it in the repository. This finds damaged downloads, but not an attacker who exchanges both. With `-C` a mismatch is an error instead of a warning. For real pinning, Maven 3.9 has "trusted checksums", which compares with a file in your project.

Secure the wrapper as well, because it downloads and starts a program:

```properties
distributionUrl=https\://services.gradle.org/distributions/gradle-9.2.0-bin.zip
distributionSha256Sum=<the checksum from the download page>
```

The file `gradle-wrapper.jar` is a program in your repository. A change to it in a pull request from outside is an alarm signal. There are ready checks for build servers that compare it with the known official files.

### Known weaknesses

Scanners such as the OWASP Dependency-Check plugin, or the services of code platforms, compare your libraries with public lists. Look at each report calmly: is the library at run time on the class path or only in tests? Is the dangerous function used? Is there a fixed version, and does a BOM hold you back? Then set the version centrally, as you learned.

A **software bill of materials**, SBOM, lists all parts of your release. The CycloneDX plugin creates it for both tools. When the next famous weakness appears, you search in these lists, and you know within minutes which releases are affected.

### Reproducible results

A build is **reproducible** if the same source gives the same file, byte for byte. Then others can check that a jar really comes from the published source. Jars differ mainly in the time of the entries and their order. In Maven, set this property in the block `properties`:

```xml
<project.build.outputTimestamp>2026-01-15T10:00:00Z</project.build.outputTimestamp>
```

In Gradle 9 this is the default for archives. In older versions, set `isPreserveFileTimestamps = false` and `isReproducibleFileOrder = true` for them. Reproducible results also help the build cache.

### Secrets in the build

- No passwords in POMs, scripts or `gradle.properties` of the project.
- `-X`, `--info` and `--debug` can print sensitive values. Look before you share a log.
- A job for pull requests from strangers must not know any secret, because their change can alter the build script itself. They could print every variable.

### Exercise

A Gradle project has in five modules different `repositories` blocks: Central, a company server, and a forum's old repository. Versions are partly `1.+`. List the steps to a controlled state.

### Solution

Move the repositories into the settings, with `FAIL_ON_PROJECT_REPOS`, so that every module that still has its own block reports itself. Find out which libraries come from the old third party repository, replace them or copy them to the company server, and delete the address. Tie the internal group to the company server. Replace `1.+` by the versions that are chosen now, which `dependencies` shows. Finally create the verification file, and commit everything.

### Key points

- Name repositories once and tie internal groups to the internal server.
- Verify downloaded files by checksum, including plugins and the wrapper.
- Reproducible archives have fixed times and a fixed order.
- Jobs for foreign pull requests must not hold secrets.

### Questions

Question: How do you protect a Gradle build against dependency confusion?
Answer: I define all repositories in the settings file, forbid them in the modules, and use exclusiveContent to tie our own groups to the internal repository. Then no other server is asked for these names. Checksum verification adds a second layer.

Question: Why is it dangerous to run the build of a foreign pull request with secrets?
Answer: The build scripts and tests are part of the change, and they are programs. The author can add a line that sends all environment variables to a server. So such builds run without secrets and with minimal rights, and the job that publishes runs only after the merge.

Question: What is a reproducible build, and why would you want one?
Answer: The same source and the same tools give exactly the same bytes. So anyone can check that a published file was made from the public source, and nobody changed it on the build server. It also makes caches more effective.

## Project: build, publish and ship a small system
Now you put the parts together. The system has two modules: `money`, a library that other teams use, and `app`, a program that runs in a container. You build it with Gradle, publish the library, and set up the build server.

### Step 1: the skeleton

```text
shop/
  settings.gradle.kts
  gradle.properties
  gradle/libs.versions.toml
  gradle/wrapper/
  build-logic/
  money/build.gradle.kts
  app/build.gradle.kts
```

```kotlin
// settings.gradle.kts
pluginManagement { includeBuild("build-logic") }

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories { mavenCentral() }
}

rootProject.name = "shop"
include("money", "app")
```

`build-logic` contains the convention plugin `shop.java-conventions` from an earlier lesson: Java 21, JUnit, warnings.

### Step 2: the library

```java
package com.example.shop;

public record Money(long cents, String currency) {
    public Money {
        if (currency.length() != 3) {
            throw new IllegalArgumentException("currency needs 3 letters");
        }
    }

    public Money plus(Money other) {
        if (!currency.equals(other.currency)) {
            throw new IllegalArgumentException("different currencies");
        }
        return new Money(Math.addExact(cents, other.cents), currency);
    }
}
```

`Math.addExact` throws an error on overflow, instead of giving a wrong number.

```kotlin
// money/build.gradle.kts
plugins {
    `java-library`
    `maven-publish`
    id("shop.java-conventions")
}

group = "com.example.shop"
version = providers.gradleProperty("releaseVersion").getOrElse("0.0.0-SNAPSHOT")

java {
    withSourcesJar()
    withJavadocJar()
}

publishing {
    publications {
        create<MavenPublication>("library") { from(components["java"]) }
    }
    repositories {
        maven("https://repo.example.com/releases") {
            name = "company"
            credentials(PasswordCredentials::class)
        }
    }
}
```

`from(components["java"])` publishes the jar with a POM. In it, `api` dependencies get the scope `compile`, and `implementation` ones get `runtime`, so that Maven users benefit from the distinction too. `credentials(PasswordCredentials::class)` reads `companyUsername` and `companyPassword` from Gradle properties. The source jar lets users read your code in their editor.

Try the result before you upload it:

```bash
./gradlew :money:publishToMavenLocal -PreleaseVersion=1.0.0
```

Then look into the POM in `~/.m2/repository/com/example/shop/money/1.0.0`. In Maven, the same is done with `distributionManagement` in the POM and `mvn deploy`.

### Step 3: the application

```kotlin
// app/build.gradle.kts
plugins {
    application
    id("shop.java-conventions")
}

dependencies {
    implementation(project(":money"))
}

application { mainClass = "com.example.shop.App" }
```

`./gradlew :app:installDist` creates `app/build/install/app` with a folder `bin` for the start script and a folder `lib` with all jars.

```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew --no-daemon :app:installDist

FROM eclipse-temurin:21-jre
COPY --from=build /src/app/build/install/app /opt/app
USER 1000
ENTRYPOINT ["/opt/app/bin/app"]
```

The first stage has the JDK and the source. The second has only a runtime and the result. `--no-daemon` is right here, because the process would end with the stage anyway. Many teams build outside of Docker instead, where the caches are, and only copy the finished folder into the image.

### Step 4: the build server

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 21
      - uses: gradle/actions/setup-gradle@v5
      - run: ./gradlew build
  publish:
    needs: build
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 21
      - run: ./gradlew :money:publish -PreleaseVersion="${GITHUB_REF_NAME#v}"
        env:
          ORG_GRADLE_PROJECT_companyUsername: ${{ secrets.REPO_USER }}
          ORG_GRADLE_PROJECT_companyPassword: ${{ secrets.REPO_TOKEN }}
```

`setup-gradle` stores caches between runs and checks the wrapper file. Only the job `publish` sees the login, and it runs only for a tag. `${GITHUB_REF_NAME#v}` removes the letter from `v1.2.0`. The version comes from the tag, so nobody has to change a file for a release.

### Step 5: releases

A release repository refuses to accept a version twice. That is good: a published version must never change. If something is wrong, release the next number. Write a list of changes, and follow the meaning of the numbers: a removed public method needs a new major version. Tools such as japicmp and revapi compare two versions of a jar and report such breaks.

To publish on Maven Central, you prove the ownership of the group, sign the files, and supply sources, documentation, license and contact in the POM.

### Key points

- Build modules with shared conventions, central repositories and one catalog.
- A published POM turns `api` into `compile` and `implementation` into `runtime`.
- Take the version from the tag, and give the login only to the publishing job.
- A released version never changes.

### Questions

Question: How do you give the credentials for publishing to a Gradle build on a server?
Answer: As environment variables with the prefix ORG_GRADLE_PROJECT_, filled from the secret store of the build server. Gradle turns them into properties, and the repository block reads them. Only the publishing job gets them, and nothing is written into the project.

Question: Why should a release repository refuse to overwrite a version?
Answer: Others have already downloaded and cached this version. If its content changed, two builds with the same coordinates would use different code, and nobody could see it. A new number makes each change visible.

Question: What is the advantage of a folder with separate jars over one fat jar in a container?
Answer: The jars of libraries rarely change, so they can be an image layer of their own that is reused, and only the small jar with my classes is new in each release. No files overwrite each other, as can happen in a fat jar.
