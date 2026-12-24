---
title: Troubleshooting and interview preparation
level: advanced
---

## Diagnosing broken installs, with interview scenarios
Interview questions about npm are rarely about commands that you could look up. A typical question describes a broken install or a strange difference between two machines, and asks what you do. The interviewer wants to see an order in your steps. This lesson gives you that order, the common errors, and longer cases with full answers.

### A fixed order for any install problem

1. **Read the first error, not the last.** npm prints a long tail. The cause stands near the top, with a code such as `ERESOLVE`.
2. **Compare the environment.** Node version, npm version, operating system, and `npm config ls -l` for a surprising registry or option.
3. **Compare the inputs.** Are `package.json` and the lock file the same on both machines? Does `git status` show changes?
4. **Look at the tree.** `npm ls name` and `npm explain name` show copies and reasons. `npm ls` also reports `missing`, `invalid` and `extraneous` packages.
5. **Start clean, but keep the lock file.** Delete `node_modules` and run `npm ci`. If this cures it, the folder was out of step with the files.
6. **Change one thing at a time**, and write down what helped.

### Errors and their usual meaning

| Message | Usual cause |
|---|---|
| `ERESOLVE` | peer ranges that do not overlap |
| `E404` | wrong name, missing login, or the wrong registry for a scope |
| `E401`, `E403` | token missing or expired, or no rights |
| `EINTEGRITY` | content does not fit the checksum in the lock file |
| `EACCES` | writing into a folder of the administrator, often a global install |
| `EBADENGINE` | your Node version is outside the package's `engines` |
| `ENOENT package.json` | you are in the wrong folder |
| `ERR_MODULE_NOT_FOUND` | not installed, or a relative import without the file ending |
| `ERR_PACKAGE_PATH_NOT_EXPORTED` | import of a path that `exports` does not list |
| `gyp ERR!` | a native package had to be compiled, and tools are missing |

Two of them deserve a word. The registry answers with 404, not 403, when you ask for a private package without rights, so that it does not reveal that the name exists. A 404 for a package that you know exists is therefore often a login problem. And `EINTEGRITY` should never be cured by deleting the checksum. Clean the cache with `npm cache clean --force`, try again, and if it stays, find out who changed the content.

### Case 1: works on my machine

"A test fails on the build server and passes on your laptop. The code is the same."

Say what you compare and why: the Node version, whether the build uses `npm ci`, and whether the laptop's `node_modules` fits the lock file. Run `npm ci` on the laptop. If the test now fails there too, the laptop had an old tree. If it still passes, look at the system: Linux distinguishes upper and lower case in file names, and macOS and Windows normally do not, so an import of `./Money.js` for a file `money.js` fails only on the server. Then look at the time zone, environment variables and native packages. The prevention is a Node version recorded in the project and strict installs everywhere.

### Case 2: two copies of React

"After adding a component library, the app shows an error about hooks. The code of the component is fine."

Run `npm ls react`. Two versions mean that the library lists React as a normal dependency, or that its peer range does not fit yours. Look for a version of the library that supports your React. If the range is only too narrow, an override can bring both to one copy, after testing. If you own the library, make React a peer dependency. If the library is linked from a local folder, it uses the React in its own `node_modules`, which is a trap of `npm link`.

### Case 3: an install that got slow

"npm ci took 40 seconds last month and takes four minutes now."

First measure: does the time go into downloads, unpacking or scripts? Check whether the cache on the build server is still found, because a changed key leads to an empty cache. Compare the number of entries in the lock file with last month's, using Git. A new tool may have brought 600 packages. Look for a native package that is now compiled because no ready file exists for a new Node version.

### Case 4: design the rules for a team

"You join a team with twelve Node services. Each installs packages in its own way. What do you introduce?"

A strong answer has few rules with reasons. One package manager, recorded in `packageManager`. Lock files committed and `npm ci` in every build. A shared `.npmrc` with the company scope tied to the internal registry. Install scripts only for approved packages, and a waiting time for new versions. A bot for updates, grouped, once a week. An audit that stops the build only for serious findings in production packages. Production images without dev dependencies. Introduce them one service at a time, beginning with the lock file, because everything else depends on it.

### Tricky small questions

- `npm install` without a lock file entry for a package chooses the highest version in the range, not the lowest.
- `^1.2.3` in a dependency of yours is solved in **your** project, not on the author's machine.
- `npm test` ends the build with an error code when the tests fail. `npm test || true` hides this, and appears in more build files than it should.

### Exercise

Answer this aloud in two minutes, then compare: "A colleague says that lock files are useless, because semver already guarantees that minor versions are compatible."

### Solution

Semver is a promise by the author and nobody checks it, so a minor release can break you by mistake. Without a lock file, the same commit gives different code on different days, so you cannot repeat a build or compare a good release with a bad one. The lock file also holds checksums, which protect against changed content, and it delays a stolen release until you update on purpose. Ranges still have their use: they say what you are willing to accept at the next deliberate update.

### Key points

- Follow a fixed order: first error, environment, inputs, tree, clean install.
- A 404 for an existing private package is usually a missing login.
- Keep the lock file while you clean up, or you change a hundred things at once.
- In scenario questions, name what you check, why, and how you prevent it next time.

### Questions

Question: npm reports E404 for @acme/billing on the build server, but it installs on your laptop. What do you check?
Answer: The package is private, and the registry hides it from callers without rights by answering 404. Check that the token variable is set in the build, that it has not expired, and that the project's .npmrc ties the scope @acme to the right registry. Your laptop has a login in the personal .npmrc that the server lacks.

Question: What is EINTEGRITY, and what is the wrong way to fix it?
Answer: The downloaded content does not match the checksum in the lock file. The cause can be a damaged cache, a proxy that changes files, or a real manipulation. The wrong way is to delete the checksum or the lock file. Clean the cache, download again, and investigate if the difference stays.

Question: You inherit a project with no lock file and dependencies that are three years old. How do you start?
Answer: First create a state that works: find the Node version of that time, install, get the tests to pass, and commit the lock file. Then run an audit and fix what can be reached in production. After that, update in small steps, one major version of one package at a time, with a test run and a commit for each.

Question: What happens, step by step, when you run npm ci?
Answer: npm checks that package.json and the lock file agree and stops if they do not. It deletes node_modules, then downloads every package in the lock file or takes it from the cache, and compares its checksum. It unpacks them, links the commands into node_modules/.bin and runs the project's own install scripts. It never writes to package.json or the lock file.

Question: How would you decide whether to add a small package or write the code yourself?
Answer: I compare the size and the difficulty of the code with the cost of trust and updates. A few simple lines I write myself, with a test. For dates, security, parsing or anything with many edge cases I take a well maintained package, after looking at its age, authors, dependencies and license.

Question: Why might npm ls show "invalid" next to a package?
Answer: The installed version does not fit the range that some package asked for. It happens after a forced install, with ignored peer conflicts, or when files in node_modules were changed by hand. Repair the ranges or reinstall from the lock file, instead of ignoring it.
