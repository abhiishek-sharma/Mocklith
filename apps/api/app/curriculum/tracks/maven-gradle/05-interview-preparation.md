---
title: Troubleshooting and interview preparation
level: advanced
---

## Repairing builds that fail
Build errors look frightening, because they are long. Most of the lines are the path through the tool and tell you nothing. With a fixed order you find the important one in a minute. This is also what interviewers want to hear when they ask: "The build is red, what do you do?"

### The order

1. **Find the first real error.** In Maven, look for the first line with `[ERROR]` and for "Failed to execute goal". In Gradle, read the block "What went wrong".
2. **Which plugin and which phase?** `Failed to execute goal ...surefire:test` means a test failed, not the build.
3. **Reproduce it with the smallest command**: one module, one task, one test.
4. **Compare the environment**: `./mvnw -v` or `./gradlew --version` show the version of the tool and of Java.
5. **More detail only now**: `-e` and `-X` in Maven, `--stacktrace` and `--info` in Gradle.
6. **Doubt the caches last**, and remove only what is suspicious.

### Reading a Maven failure

```text
[ERROR] Failed to execute goal org.apache.maven.plugins:
  maven-compiler-plugin:3.13.0:compile (default-compile) on project web:
  Compilation failure
[ERROR] /src/web/.../PriceController.java:[18,24] cannot find symbol
[ERROR]   symbol:   method round()
[ERROR]   location: class com.example.shop.Money
```

From this you read: plugin and goal, module (`web`), file, line 18, column 24, and the reason.

### Common errors

| Message | Usual cause |
|---|---|
| `Could not resolve dependencies`, `Could not find artifact` | wrong coordinates, missing repository or login, no network |
| `was not found in ... during a previous attempt. This failure was cached` | Maven remembers a failed download, use `-U` |
| `Unsupported class file major version 69` | tool or plugin too old for this Java |
| `invalid target release: 21` | an older JDK runs the build |
| `Plugin with id 'x' not found` | missing version or missing plugin repository |
| `There were failing tests` | open the named HTML report |
| `Could not determine the dependencies of task` | conflict or missing library in this configuration |
| `OutOfMemoryError: Metaspace` or `Java heap space` | too little memory for the tool or for the tests |
| `The forked VM terminated without saying properly goodbye` | the test process was killed, often through memory |

The second one deserves attention. After a typing mistake in a login, you correct it, and the error stays. Maven has stored the failure in the local repository and does not ask again before some time has passed. `-U` forces a new attempt.

### Works here, fails on the server

Go through the differences: version of Java, wrapper or an installed tool, snapshots that exist only in your local repository, upper and lower case in file names, time zone and language, number of processors. A useful test on your own machine is a build with an empty repository:

```bash
./mvnw verify -Dmaven.repo.local=/tmp/empty-repo
```

If this fails with a missing artifact, your project depends on something that you once put there with `mvn install`.

### Tests that fail only in Maven or Gradle

In the IDE the test is green. Reasons are: the IDE uses other JVM options, another working folder, or runs the class alone, while the build runs all classes in one process, so that they influence each other through static fields. `./mvnw test -Dtest=ThisTest` tells you whether it is the environment or the neighbors.

### Cleaning up with care

- `target` and `build` can be deleted at any time.
- Delete a single library in the local store, `~/.m2/repository/com/example/json`, instead of the whole store.
- `./gradlew --stop` ends old daemons. `--refresh-dependencies` checks all downloads again.
- `./gradlew build --rerun-tasks` ignores all earlier results. If this repairs the build, some task does not declare its inputs correctly.

### Exercise

After you update the JDK on your laptop from 21 to 25, `./gradlew build` stops at once with "Unsupported class file major version 69". The project's toolchain is 21. What does the message mean, and what are the two solutions?

### Solution

Number 69 stands for Java 25. Gradle itself, or the Groovy inside it, runs with your new JDK and cannot read class files of this version, because the Gradle version is older than Java 25. The toolchain concerns only your code, not the JDK that runs Gradle. Either update the wrapper to a Gradle version that supports Java 25, which is the lasting solution, or start Gradle with JDK 21 by setting `JAVA_HOME`.

### Key points

- Find the first real error, then the plugin and the module.
- `-U` helps when Maven has remembered a failed download.
- An empty local repository shows whether the build depends on your machine.
- Remove caches last and only in part.

### Questions

Question: A build works on your laptop, but the server cannot find an artifact of your own company. What do you suspect?
Answer: The artifact lies only in my local repository, because I once ran mvn install. The server has never seen it. It must be published to the company repository, or both modules belong into one build. I check with an empty local repository.

Question: How do you find the cause of a failing Maven build with 2,000 lines of output?
Answer: I search for the first ERROR line and for "Failed to execute goal", which names the plugin, the goal and the module. Then I run only this module with -pl and -am, and if a test failed, only this test. More output with -X is the last step.

Question: What does "Unsupported class file major version" mean?
Answer: A program tries to read a class that was compiled for a newer Java than it knows. In builds it is mostly an old Gradle, Maven plugin or bytecode library that runs on a new JDK. Update that tool, or run the build with an older JDK.

## Interview questions and comparisons
Backend interviews often contain ten minutes about builds. Interviewers want to know whether you have only started builds or also understood and repaired them. Here are the comparisons that you should have ready, and three scenarios.

### Maven and Gradle, in one table

| Point | Maven | Gradle |
|---|---|---|
| Description | XML, facts | Kotlin or Groovy, a program |
| Model | fixed lifecycle with phases | graph of tasks |
| Conflict | nearest version | highest version |
| Repeated builds | runs most steps again | skips by inputs, build cache |
| Own steps | plugin in Java | task in the script or a plugin |
| Shared settings | parent POM, BOM | convention plugins, platforms |
| Strength | uniform, easy to read | speed, flexibility, Android |
| Risk | long XML, slow large builds | scripts that nobody understands |

When asked which one is better, name the situation. For a normal service with a team of mixed experience, Maven is a safe choice, because everyone can read it. For a large repository with many modules, or for Android, Gradle's caches and flexibility are worth the learning. An existing working build is seldom a good reason to change.

### Scenario 1: twenty minutes per build

"Our Maven build with 40 modules takes twenty minutes. How do you make it faster?"

Measure first: the summary at the end lists the time per module, and most often tests take the most. Then, in order: build in parallel with `-T 1C`, after checking that the modules' tests do not use the same ports or files. Let the build server build only affected modules for a pull request, with `-pl` and `-amd`, and everything on the main branch. Look at the slowest tests: many different Spring contexts or tests that wait with `sleep`. Add the build cache extension. Look at the shape of the module graph, because if everything depends on one module, nothing can run in parallel. Changing to Gradle is possible, but it is a project of weeks, and most of these steps would be needed there too.

### Scenario 2: a security fix in a transitive library

"A weakness was found in `codec` 1.4. Which of our 30 services are affected, and how do you repair them?"

If SBOMs exist, search in them. Otherwise run `dependency:tree -Dincludes` or `dependencyInsight` in each project by a script. For affected services, set the fixed version centrally: in the company BOM, if there is one, so that each service needs only a new BOM version. Otherwise in `dependencyManagement` or as a constraint. Check in the tree that the new version really won, run the tests and release. Look also at fat jars and at relocated copies, which do not appear in a tree under their old name. As a lasting step, propose SBOMs and automatic update requests.

### Scenario 3: a new project

"You set up the build for a new service. What does it contain on the first day?"

The wrapper, a fixed Java version, a BOM of the framework, and a naming scheme for modules only if there is more than one. Tests in two stages, unit and integration. A format check. A build server job that runs the same command as the developers, `verify` or `build`. Versions from tags. No passwords, and no profile per environment. Say what you leave out for now: own plugins, remote caches and twenty modules, because they answer problems that do not exist yet.

### Short questions

- **What is a transitive dependency?** A library that comes in through another one.
- **What is the default scope in Maven?** `compile`.
- **Can Maven's `dependencyManagement` add a library?** No, it only fixes versions and scopes.
- **What does the `clean` phase do?** It deletes `target`, in a lifecycle of its own.
- **What is an artifact?** A file that a build publishes, such as a jar with its POM.
- **What is a snapshot?** A version in work, whose content can change.

### Exercise

Explain in one minute to a colleague from the JavaScript world how Java dependencies differ from npm.

### Solution

"The idea is the same: coordinates, a public repository, transitive libraries. The large difference is that Java has one class path, so only one version of a library can be used, while npm can nest several. So the tool must choose one, Maven the nearest and Gradle the highest, and a wrong choice shows up only at run time as `NoSuchMethodError`. There is no project folder like `node_modules`. All projects share a store in the home folder. A lock file is not common, because versions are usually written exactly and not as ranges." The answer uses what the listener knows and names the practical result.

### Key points

- Compare the tools by situation, and do not praise one of them.
- Speed questions begin with measuring and mostly end with the tests.
- Repair weaknesses centrally, then prove in the tree that the new version won.
- One class path means one version, which explains most Java dependency problems.

### Questions

Question: What are the differences between Maven and Gradle, and when would you choose which?
Answer: Maven describes facts in XML and has a fixed lifecycle, so all projects look alike. Gradle is a program with a graph of tasks, skips work by its inputs and is more flexible. I choose Maven for ordinary services where uniformity counts, and Gradle for Android or large builds where caches and own logic pay off.

Question: How do you make sure that a transitive library has a fixed version everywhere?
Answer: I set it in one central place: dependencyManagement or a BOM in Maven, a constraint or platform in Gradle. Then I check the dependency tree or dependencyInsight, because a direct version in a module could still win, and I run the tests.

Question: What happens from the moment you type mvn deploy?
Answer: Maven reads the POM with its parents, sorts the modules and runs all phases of the default lifecycle in order: compile, test, package, verify, install. In the last phase the deploy plugin uploads the jar and the POM to the repository that distributionManagement names, with the login from settings.xml.

Question: A colleague suggests moving from Maven to Gradle because the build is slow. How do you answer?
Answer: I would first measure where the time goes. If it is the tests, the tool changes little. Parallel modules, affected modules only, and a build cache can be added to Maven in days. If large parts are repeated without need and the team is willing to learn Gradle, a trial with a few modules gives real numbers for the decision.
