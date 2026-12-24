---
title: In depth
level: advanced
---

## When the IDE is slow or wrong
Most speed problems come from too much to index or too little memory. Mark build output, generated files and large data folders as excluded, so they are not indexed. Raise the memory limit of the IDE if its memory indicator stays near the top. Turn off plugins you do not use. On Windows, virus scanning of project folders can cost a lot of time.

When the IDE is wrong, for example a class is red but the build is fine, go step by step. First reload the Maven, Gradle or other build project, because the IDE copies its setup from there. Then check the language version and interpreter. Only after that use Invalidate Caches, which throws away the index and builds it again. That is slow and often hides the real cause. If you lost code you never committed, look at Local History, which keeps recent versions of files on your computer by itself. It is limited in time and is no replacement for version control.

### Key points

- The usual cause is a project model that is out of date or a wrong language version, which reloading the build project fixes quickly.

### Questions

Question: A class shows as an error in the IDE but the command line build works. Why is clearing the caches not the first step?
Answer: The usual cause is a project model that is out of date or a wrong language version, which reloading the build project fixes quickly. Clearing the caches forces a slow new index and does not correct a wrong setup.

## Sharing inspections and project files
Inspections are checks that run while you type. A team can agree on a profile, store it with the project and run the same inspections in the build, so the rules do not depend on each person's settings. Turn on a few rules that matter and treat them as errors. If hundreds of yellow marks appear, people stop seeing them. Project settings live in the `.idea` folder. Commit what the team shares, such as code style, inspection profiles and shared run configurations, and ignore personal files such as `workspace.xml`. If the project comes from Maven or Gradle, leave module files out as well, because the IDE creates them from the build files.

For rules that are special to your code, structural search finds a pattern by the shape of the code and not by its text, for example each `catch` block that is empty. You can save such a search as an inspection. Keep the build tool as the source of truth, since not everyone uses the same IDE.

```text
# .gitignore
.idea/workspace.xml
.idea/shelf/
.idea/modules.xml
*.iml
```

### Key points

- Commit shared rules such as code style, inspection profiles and shared run configurations.

### Questions

Question: Which parts of the .idea folder should a team commit, and which not?
Answer: Commit shared rules such as code style, inspection profiles and shared run configurations. Leave out personal state such as workspace.xml, and files the IDE creates from the build tool, because they change on each machine and cause conflicts.
