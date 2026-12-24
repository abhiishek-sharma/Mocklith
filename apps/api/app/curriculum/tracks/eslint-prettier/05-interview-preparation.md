---
title: Interview preparation
level: advanced
---

## Diagnosing tool problems and tricky configs
Few interviews have a whole round about linters. But questions about them appear in every talk on code quality, and a practical round may contain a broken configuration. You should be able to read a config in one minute and to say why a rule does or does not apply.

### Read a config in five questions

1. Which files are ignored completely?
2. Which objects apply to the file in question? Look at each `files`.
3. In which order do they set the rule? The last one wins.
4. Which parser reads this file?
5. Is there a nearer `eslint.config.js`?

Then confirm with `npx eslint --print-config path/to/file`.

### Three tricky cases

**Case 1.** Is `no-console` active for `src/a.test.js`?

```javascript
export default [
  { rules: { "no-console": "error" } },
  { files: ["**/*.test.js"], rules: { "no-console": "off" } },
  { files: ["src/**/*.js"], rules: { "no-console": "error" } },
];
```

Yes. All three objects match, and the last one turns the rule on again. The order must be from general to special, so the test object belongs at the end.

**Case 2.** What is reported here, if `no-unused-vars` is an error with default options?

```javascript
import { readFile } from "node:fs/promises";

export function first(list, index, extra) {
  try {
    return list[0];
  } catch (error) {
    return index;
  }
}
```

`readFile` is reported, because the import is never used. `extra` is reported, because by default ESLint reports unused parameters **after** the last used one. If `index` were unused and `extra` used, `index` would not be reported, because you cannot leave it out of the list. `error` is reported since version 9. You can write `catch {` without a name instead.

**Case 3.** Why does this comment not work?

```javascript
// eslint-disable-next-line no-alert, this is an old page
alert("Saved");
```

The text after the comma is read as the name of a second rule. ESLint then complains that a rule of this name does not exist. The reason must stand after two hyphens: `no-alert -- this is an old page`. In strict projects the same mistake hides a report that you never see, so read the tool's output after adding a comment.

### Common messages and their reasons

| Message | Reason |
|---|---|
| `couldn't find an eslint.config.* file` | no config on the way up, or only an old `.eslintrc` |
| `could not find plugin "x"` | plugin missing in `plugins`, or a wrong prefix |
| `Definition for rule 'x' was not found` | a comment names a rule that does not exist |
| `A config object is using the "env" key` | old key in a new config |
| `File ignored because of a matching ignore pattern` | a hook passes an ignored file by name |
| `Parsing error` | wrong parser or a real syntax error |
| `was not found by the project service` | the file belongs to no `tsconfig.json` |
| Prettier: `No parser could be inferred` | unknown file ending, add an override or a plugin |

The fourth one breaks commit hooks with `--max-warnings 0`, because it is a warning. The option `--no-warn-ignored` hides it.

### The difference between similar tools

People like to ask for borders. Say it in one sentence each:

- **Prettier** decides how code looks.
- **ESLint** finds suspicious patterns in the source.
- **TypeScript** proves that types fit together.
- **Tests** check that results are right for chosen examples.
- **Security scanners** look for known weak packages and for dangerous flows of data. ESLint has security plugins, but it does not follow data through many files.
- **EditorConfig** tells editors about indentation and line ends, before any tool runs.

### Exercise

`packages/web/eslint.config.js` contains `[tseslint.configs.recommended, { files: ["src/**/*.ts"], rules: { "no-unused-vars": "error" } }]`. An interface method `save(order: Order): void` is reported: "'order' is defined but never used". Why is this wrong, and what is the right line?

### Solution

The parameter in an interface only gives a name to a type, so nobody can use it. The core rule `no-unused-vars` does not know TypeScript and reports it. The typescript-eslint set had turned the core rule off, and the second object turned it on again. Write `"@typescript-eslint/no-unused-vars": "error"`. It understands types and is also part of the recommended set already.

### Key points

- Ask: ignored, matching objects, order, parser, nearest config.
- Exceptions stand after the general rules.
- The reason in a disable comment stands after `--`.
- For TypeScript, use the version of a rule with the prefix.

### Questions

Question: How do you find out why a rule is reported in one file and not in another?
Answer: I run eslint --print-config for both files and compare the entry of the rule. The difference comes from the files patterns, from the order of the objects or from a nearer config file. Then I check for disable comments and suppressions.

Question: ESLint reports only the last of three unused parameters. Is this right?
Answer: Yes, with the default option after-used. If a later parameter is used, the earlier ones cannot be removed without changing the call, so they are not reported. The option args with the value all reports every unused one, usually together with a pattern for names that start with an underscore.

Question: ESLint stops and says that it could not find a plugin. What is wrong?
Answer: The configuration sets a rule with a prefix, but no matching object registers a plugin under that prefix. Import the plugin, add it to plugins in the same object or in one that applies to the same files, and check the spelling. ESLint does not load plugins by name on its own.

## Interview questions on code quality tools
Interviewers use this subject to hear how you work in a team. They want reasons, limits and experience, and not a list of rule names. Here are longer questions with answers that you can adapt to your own projects.

### "What does a good quality setup look like?"

A strong answer moves from the author to the release. In the editor, formatting on save and lint messages while typing. Before the commit, a hook that checks only the changed files and takes a few seconds. On the server, the full check, type check and tests, and only this is binding. Reviews can then concentrate on design, names and correctness. Add a limit: tools find patterns, and whether the feature is right is still decided by tests and people.

### "A colleague hates the linter. What do you do?"

Ask for examples first. Often the person is right about single rules: they report false alarms, or they enforce taste. Remove those rules, since each false alarm costs trust. For the rest, show real bugs that a rule has found, make sure that most reports repair themselves, and check that the editor shows them early instead of a red build after ten minutes. Rules should be changed by a pull request that everyone can discuss. What you should not say is "those are the rules".

### "Would you turn a rule off to meet a deadline?"

Yes, in a narrow and visible way. One line, one rule, a reason, and a ticket if it must be repaired. Never for a whole file or project, and not for a rule that protects against a serious error, for example a promise that nobody handles. A good addition: if the rule stops people every week, the rule is the problem.

### "Tabs or spaces?"

This question tests your calm. The answer: it matters little, one style for all matters much, and a formatter ends the discussion. If you want to add a fact: tabs let each reader choose the width, which helps some people with weak sight.

### Scenario: the slow and noisy build

"The lint job takes nine minutes and prints 2,300 warnings. Nobody reads them. You have two days."

First day: make it trustworthy. Turn each warning rule into error or off. For those that become errors, record the existing problems with suppressions, so that the output is empty and a new problem stands out. Second day: make it fast. Measure with `TIMING`, remove generated folders, move the search for circular imports to a nightly job, and store the cache. Then show the numbers: from nine to perhaps two minutes, and from 2,300 lines to none. Mention what you leave for later, such as a faster linter.

### Scenario: choosing for a new project

"We start a TypeScript and React project with six people. Which tools do you take?"

Prettier with default options, pinned. ESLint with the recommended sets of ESLint, typescript-eslint with types, and the React hooks plugin. `tsc --noEmit` in the checks. `lint-staged` for commits. Few own rules in the beginning, and one evening a month to look at what reviews keep repeating. If they ask about Biome: it is an attractive single tool, and you would check whether it covers the hooks rules and the typed promise rules that you need.

### Short answers

- **What is static analysis?** Examining code without running it.
- **What is an AST?** The program as a tree of typed nodes.
- **What does `--max-warnings 0` do?** It makes warnings fail the command.
- **Why pin Prettier?** Because versions differ in their output.
- **What is a false positive?** A report about code that is correct.

### Exercise

Prepare a two minute story about a time when a tool or a missing tool mattered. If you have no such story yet, create one with a small project: turn on the recommended rules in an older project of yours, and write down what they found. Use the order: situation, what was at risk, what you did, result with a number.

### Solution

An example: "In my booking app I turned on typed linting after a bug report. A user saw a confirmation for a booking that was never stored. The rule for floating promises found the missing `await` and four more places. I fixed them, wrote a test for a failing database, and made the rule binding in the build. Since then, no booking was confirmed without being stored." It has a concrete risk, a number, and a change that prevents the problem from returning.

### Key points

- Describe the path from editor to hook to server, and say that only the server is binding.
- Judge rules by false alarms and by real finds.
- An exception is small, visible and has a reason.
- Have one true story with a number ready.

### Questions

Question: Which checks belong in a code review, and which belong in tools?
Answer: Everything that can be decided by a fixed rule belongs in tools: format, unused code, forbidden imports, types. People look at whether the change solves the right problem, whether names and structure are clear, whether errors are handled sensibly, and whether tests cover the risk.

Question: What is the danger of too many lint rules?
Answer: False alarms and rules about taste make people add disable comments or stop reading. Then the few important reports are lost as well. Each rule also costs time in every run. So a rule needs a reason, such as a past bug, and is removed if it does not help.

Question: How would you introduce a new strict rule into ten repositories?
Answer: I add it to the shared configuration as a warning or in a new major version, with an explanation and an automatic fix if possible. Each repository updates when it is ready and records old problems as suppressions. Then I look at the false alarms before I make it an error for all.

Question: Can a linter find security problems?
Answer: Some simple ones, such as the use of eval or HTML that is inserted without escaping. It does not follow data through several files, and it knows nothing about weak packages. For these you need specialized scanners, dependency audits and reviews.
