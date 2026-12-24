---
title: Going further
level: intermediate
---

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

### Key points

- Use api when types from that dependency are part of your own public methods, so callers need it to compile.

### Questions

Question: When should a library use api and not implementation for a dependency?
Answer: Use api when types from that dependency are part of your own public methods, so callers need it to compile. In all other cases use implementation, which keeps it hidden and avoids needless recompiling.

## Version conflicts between dependencies
Your dependencies bring their own dependencies, called transitive ones. When two of them want different versions of one library, only one version can end up on the class path. Maven takes the version nearest to your project in the tree, and the first one listed if the distance is the same. Gradle takes the highest version. Maven's rule can therefore choose an older version than a library needs. The code compiles, and then a `NoSuchMethodError` or `ClassNotFoundException` appears at run time. Look at the tree first to see who asks for what. Then set the version yourself in one place, in `dependencyManagement` for Maven or with a constraint in Gradle. Excluding a dependency should be the last choice.

```bash
./mvnw dependency:tree -Dincludes=org.example:json

./gradlew dependencyInsight --dependency json \
  --configuration runtimeClasspath
```

### Key points

- Two dependencies wanted different versions of a library, and the chosen one lacks the method that the other needs.

### Questions

Question: The code compiles, but at run time you get a NoSuchMethodError from a library. What probably happened, and how do you check?
Answer: Two dependencies wanted different versions of a library, and the chosen one lacks the method that the other needs. Print the dependency tree to see which versions were asked for and which one won, then set a fitting version.
