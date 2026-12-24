---
title: Configuration, inner workings and large suites
level: advanced
---

## Configuration, environments and TypeScript
A small project needs no settings. A real one has TypeScript, components, some tests with a database and a setup step. All of this stands in one file.

### Vitest

```typescript
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": "/src" } },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
    setupFiles: ["./test/setup.ts"],
    restoreMocks: true,
    testTimeout: 5000,
  },
});
```

If the project has a `vite.config.ts`, you can put the `test` part there. Then the tests use the same plugins and short paths as the app. This is the main advantage: one description of how the code is built.

### Jest

```javascript
// jest.config.js
export default {
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  setupFilesAfterEnv: ["<rootDir>/test/setup.js"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "\\.css$": "identity-obj-proxy",
  },
  transform: { "\\.tsx?$": ["ts-jest", {}] },
  restoreMocks: true,
};
```

`moduleNameMapper` repeats the short paths of your build tool, and it replaces files that Node.js cannot load, such as CSS. `transform` says who turns TypeScript into JavaScript: `ts-jest`, Babel with a preset, or a fast one such as `@swc/jest`.

By default, Jest does not transform packages in `node_modules`. If a package contains only ES modules, you see `SyntaxError: Cannot use import statement outside a module`. Then you must name this package as an exception in `transformIgnorePatterns`. This is the most frequent problem with Jest in new projects.

### Setup files

A setup file runs **before each test file**, in its environment. Good content: extra matchers, a clean-up in `afterEach`, a stand-in for missing browser functions. Do not start a database there, because it would be started for every file.

For something that should happen **once** for the whole run, use `globalSetup`. It runs in another process, before all tests, and can return or export a function for the end. So it cannot pass variables directly to tests. Vitest offers `provide` and `inject` for small values, and in Jest an environment variable such as `process.env.DATABASE_URL` does the job.

### TypeScript is not checked

A surprise for many: tests with type errors **run**. The usual transforms remove the types and do not look at them. So add a second step to the build:

```json
{
  "scripts": {
    "check": "tsc --noEmit && vitest run"
  }
}
```

The exception is `ts-jest`, which checks types by default and is slower for that reason.

For mocks with types, `vi.mocked(sendMail)` or `jest.mocked(sendMail)` tells TypeScript that an imported function is a mock. At run time it does nothing.

```typescript
import { sendMail } from "./mailer";

vi.mock("./mailer");
vi.mocked(sendMail).mockResolvedValue(undefined);
```

### Several kinds of tests in one project

Unit tests run in Node.js, component tests in jsdom, and tests with a database one after the other. Describe them as **projects**:

```typescript
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["src/**/*.test.ts"] } },
      {
        test: {
          name: "page",
          include: ["src/**/*.test.tsx"],
          environment: "jsdom",
        },
      },
      {
        test: {
          name: "database",
          include: ["test/db/**/*.test.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
```

`npx vitest --project unit` runs one of them. Jest has `projects` too, and `--selectProjects`. Do not run everything in jsdom because it is simpler. Building the page for each file costs time, and the environment replaces some functions of Node.js.

### Environment variables

Vitest sets `NODE_ENV` to `test`, and so does Jest, if it was not set. For a single test in Vitest, use `vi.stubEnv("PORT", "4000")` and `vi.unstubAllEnvs()`. Changing `process.env` by hand works in both, but you must take it back.

A common trap: a module reads the variable **when it is loaded** (`const port = process.env.PORT` at the top). A change in a test comes too late. Read settings in a function, or load the module anew with `vi.resetModules()` and `await import("./config.js")`.

### Exercise

After an update of a package, all Jest tests that use it fail with "Cannot use import statement outside a module", and the error points into `node_modules`. The app itself works. Why, and what are the choices?

### Solution

The package now contains only ES modules. The bundler of the app understands them. Jest runs code as CommonJS and leaves `node_modules` untransformed. Choices: allow the transform for this package with `transformIgnorePatterns`, stay with the old version for a while, wrap the package in a module of your own and mock that, or move to Vitest, which loads ES modules directly.

### Key points

- Vitest shares the settings of Vite, and Jest needs its own mapping and transform.
- Setup files run before each test file, and global setup runs once in another process.
- Most transforms do not check types, so run `tsc --noEmit` as a separate step.
- Projects separate tests that need different environments.
- A module that reads settings at load time ignores later changes.

### Questions

Question: Your tests are green, but the code does not compile with TypeScript. How is that possible?
Answer: The transform only removes the types and does not check them. Type checking is a separate step, for example tsc with the option noEmit, that must run in the build beside the tests.

Question: What is the difference between a setup file and global setup?
Answer: A setup file runs in the test environment before each test file, for example to register matchers. Global setup runs once for the whole run in another process, for example to start a database, so it cannot share variables directly.

Question: Why does Jest complain about an import statement in node_modules?
Answer: Jest runs CommonJS by default and does not transform installed packages. A package with only ES modules then fails. I exclude it from transformIgnorePatterns or use a runner that supports ES modules directly.

Question: Which environment do you choose for tests of server code?
Answer: Node. jsdom imitates a browser, is slower to start and replaces some global objects. I set jsdom only for the project or the files with components.

## What happens inside a test run
You press Enter, and two seconds later 800 results appear. If you know the steps, you can explain slow runs, strange import errors and the difference between the runners.

### The way of a run

1. **Search.** The main process looks for files that fit the patterns.
2. **Order.** Files that failed or took long last time come first, so that the work is spread well.
3. **Workers.** Several worker processes or threads take one file after the other. By default there are about as many as the machine has processor cores.
4. **Environment.** For each file, the worker prepares a clean environment, such as jsdom.
5. **Transform.** Code is turned into something that Node.js can run. TypeScript and JSX disappear, and `mock` calls move to the top. The result is stored in a cache.
6. **Collect.** The file is loaded. All `describe` bodies run, and the runner notes tests and hooks.
7. **Run.** The tests of the file run one after the other.
8. **Report.** The main process collects results and prints them.

So files run **at the same time**, and tests within a file run **in order**. This explains why two files that use the same database disturb each other, and two tests in one file do not (as long as they clean up).

Tests of one file can run at the same time in Vitest with `test.concurrent`. This helps only for tests that wait, for example for the network. With calculations it does nothing, since JavaScript has one thread for each worker. In concurrent tests, use the `expect` that the test function receives as a parameter, so that snapshots and counted expectations belong to the right test.

### A runner in miniature

This one collects groups and hooks and then runs them, like the real ones:

```javascript
const root = { name: "", before: [], tests: [], groups: [], parent: null };
let group = root;

const describe = (name, body) => {
  const inner = { name, before: [], tests: [], groups: [], parent: group };
  group.groups.push(inner);
  group = inner;
  body();
  group = inner.parent;
};
const beforeEach = (hook) => group.before.push(hook);
const test = (name, body) => group.tests.push({ name, body });

async function run(current, hooks = [], path = "") {
  const allHooks = [...hooks, ...current.before];
  for (const { name, body } of current.tests) {
    let result = "ok";
    try {
      for (const hook of allHooks) await hook();
      await body();
    } catch (error) {
      result = `FAIL (${error.message})`;
    }
    console.log(`${path}${name}: ${result}`);
  }
  for (const inner of current.groups) {
    await run(inner, allHooks, `${path}${inner.name} > `);
  }
}

describe("stack", () => {
  let stack;
  beforeEach(() => (stack = []));
  test("is empty", () => {
    if (stack.length !== 0) throw new Error("not empty");
  });
  describe("with one item", () => {
    beforeEach(() => stack.push("a"));
    test("gives it back", async () => {
      if (stack.pop() !== "b") throw new Error("wrong item");
    });
  });
});
await run(root);
```

Output:
```text
stack > is empty: ok
stack > with one item > gives it back: FAIL (wrong item)
```

You see why the bodies of `describe` cannot be asynchronous: collecting must be finished before the running starts. Vitest allows it for special cases, Jest does not.

### Isolation

Each test file gets **its own set of modules**. If `cart.js` has a variable at the top, every test file starts with a fresh copy. Jest builds this with a separate context inside a worker and an own implementation of `require`. Vitest starts a new process or thread for each file by default, or cleans the modules.

Within one file there is only **one** copy for all tests. State in a module stays from test to test. If you must have it fresh, use `vi.resetModules()` and import again.

The price: a file that imports half of the application loads all of it again, for each test file. In large projects, loading takes far more time than the tests. The option `isolate: false` in Vitest shares modules between files of a worker. That is much faster and safe only if no module keeps state.

### Why mock can work at all

For `mock`, the runner must stand between `import` and the file. Jest replaces `require` by its own function, which looks into a list of mocks first. Vitest loads modules through Vite and rewrites each import into a call that also asks such a list. A real, untouched `import` in Node.js cannot be replaced easily, and that explains the trouble of Jest with ES modules.

### The cache

Transformed files are stored on disk, with a key made of the content, the settings and the version. If something behaves in a very strange way after an update, clear it: `npx jest --clearCache`, or `npx vitest --clearCache`. It is seldom the reason, so do not make it a habit.

### Exercise

`config.js` keeps `let current = "en"` at the top and exports `setLanguage` and `getLanguage`. Test A sets "de", test B expects "en". They are in the same file. What happens? What happens if they are in two files?

### Solution

In one file, both use the same copy of the module, so B sees "de" and fails, if A runs first. In two files, each has its own copy, so B passes. Repair it by setting the language back in `afterEach`, or better by avoiding the hidden state: pass the language as a parameter or create an object with `createConfig()`.

### Key points

- Files run in parallel in workers, and tests within a file run in order.
- A file is first loaded to collect tests, and then the tests run.
- Every file has its own copy of all modules, and tests of one file share it.
- Loading modules is often the largest part of the time.
- The runner controls imports, and this is what makes module mocks possible.

### Questions

Question: Do tests run in parallel?
Answer: Test files run in parallel in several workers, but the tests within a file run one after the other by default. So files must not share things such as a port or database rows. Vitest offers test.concurrent for tests within a file.

Question: A module keeps state in a variable. Can one test file influence another through it?
Answer: No, each file gets its own copy of the modules by default. Within a file, all tests share one copy, so I must reset the state or load the module again. With isolation switched off, files of one worker share it as well.

Question: Why may a describe callback not be asynchronous in Jest?
Answer: The runner first collects all tests by running these callbacks and must know when this is finished. Asynchronous preparation belongs into beforeAll or beforeEach, which run later.

Question: Why is a test suite slow although each test takes one millisecond?
Answer: Probably most of the time goes into starting environments and loading modules for each file, for example through an index file that imports the whole app. I look at the report of times, import only what is needed, and use the light environment where possible.

## Coverage and what it does not say
**Coverage** tells which parts of your code ran during the tests. It is easy to measure, looks good in a report, and is misunderstood in most teams.

### Measuring

```bash
npx vitest run --coverage     # needs @vitest/coverage-v8
npx jest --coverage
```

You get a table and a page in the folder `coverage` that shows each line in color:

```text
File        | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
price.js    |   90.90 |    66.66 |     100 |   90.90 | 14
```

| Column | Counts |
|---|---|
| Statements | single instructions |
| Branches | both ways of `if`, `? :`, `??`, `&&` and cases of `switch` |
| Functions | functions that were called |
| Lines | lines with code |

**Branches** is the most useful one. An `if` without `else` can have 100 percent of its lines covered, although the case "condition is false" was never tried.

### Executed is not checked

```javascript
function discount(cents, percent) {
  return Math.round(cents * (1 - percent / 100));
}
const wrongDiscount = (cents, percent) => Math.round(cents * (1 + percent / 100));

const weakTest = (subject) => {
  subject(1000, 10);
  return "pass";
};
const realTest = (subject) => (subject(1000, 10) === 900 ? "pass" : "FAIL");

for (const subject of [discount, wrongDiscount]) {
  console.log(weakTest(subject), realTest(subject));
}
```

Output:
```text
pass pass
pass FAIL
```

The weak test reaches 100 percent coverage and finds nothing. Coverage says which code is certainly **not** tested. It does not say that the rest is tested well.

A stronger measure is **mutation testing**. A tool such as Stryker makes small changes to the code, like the `+` above, and runs the tests. If no test fails, a mutant has "survived", and you know a hole. It takes a lot of computer time, so use it for important modules and not for everything.

### Finding useful gaps

Do not look at the total. Open the page and look at red lines in important files. Typical finds are the handling of errors, the early `return` for empty input, and the default case. For each, ask: "What would happen if this line were wrong?" If the answer is "nothing much", leave it.

By default, the report may contain only files that were loaded by a test. A file that no test imports is then not listed at all, and the number looks better than it is. Tell the tool which files belong to it:

```typescript
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.d.ts", "src/generated/**"],
      thresholds: { branches: 80, "src/billing/**": { branches: 95 } },
    },
  },
});
```

In Jest the names are `collectCoverageFrom` and `coverageThreshold`.

### Thresholds

With a threshold the build fails if the number falls below it. This can help against slow decay. It also causes harm if the number becomes the goal: people write tests without expectations to reach it. Useful rules:

- Choose a value slightly below the present one, and raise it when it has grown by itself.
- Demand more for the core, such as billing, and less for the rest.
- Look at the coverage of **changed lines** in a review. "Your new `if` has no test for the false case" is concrete help.
- 100 percent for everything is not worth it. The last percent costs the most and brings the least.

### Two ways of measuring

The provider `v8` uses counters inside the JavaScript engine. It is fast. `istanbul` adds counting code to your files. It is slower and works in every environment. Results can differ slightly, so do not change the tool and the threshold on the same day.

Single lines can be excluded by comments, for example for a branch that can never happen. Write the reason beside it.

### Exercise

A function is `const label = (user) => user.name ?? "guest";`. One test calls it with `{ name: "Mina" }`. What are the line coverage and the branch coverage, and what is missing?

### Solution

The line ran, so line coverage is 100 percent. The operator `??` has two ways, and only one was used, so half of these branches are covered. Missing is a test with a user without a name: `expect(label({})).toBe("guest")`. The empty text is worth a third test, since `??` keeps `""`, and perhaps that is not wanted.

### Key points

- Coverage shows what ran, not what was checked.
- Look at branches and at red lines in important files, not at the total.
- Include files that no test loads, or the number is too good.
- Thresholds slow decay, but a number as a goal leads to bad tests.
- Mutation testing measures whether tests notice mistakes.

### Questions

Question: A project has 95 percent coverage. Does this mean that it is well tested?
Answer: No. It means that 95 percent of the code ran during the tests. The tests may check little or nothing. The number is useful in the other direction: the uncovered parts are certainly not tested.

Question: Why is branch coverage more useful than line coverage?
Answer: A line with a condition counts as covered after one way through it. Branch coverage also asks for the other way, for example the false case of an if or the default behind ??. Mistakes are often in these other ways.

Question: Would you demand 100 percent coverage?
Answer: Not for a whole project. The last parts are expensive and often trivial, and people begin to write tests only for the number. I set higher limits for critical modules and look at the changed lines in reviews.

Question: What is mutation testing?
Answer: A tool changes the code in small ways, such as turning > into >=, and runs the tests. If they stay green, no test checks this behavior. It measures the quality of the tests and not only which code was executed.

## Fast, stable suites and the build server
A run of 20 seconds is started all the time. A run of 15 minutes is started by the build only, and people learn of a mistake after lunch. A run that is red without reason is ignored. So speed and stability are not a luxury.

### Where the time goes

Vitest prints a line such as `Duration 42s (transform 6s, setup 9s, collect 61s, tests 12s, environment 38s)`. The parts are summed over all workers. Here loading (`collect`) and the environment cost far more than the tests. What helps:

- **Import directly.** `import { sum } from "@/lib/math"` and not from an index file that exports everything. Such "barrel" files load hundreds of modules for one function.
- **Use the Node environment** where no page is needed.
- **Keep the setup file small.** It runs for each file.
- **Split heavy modules.** If a rule needs no database client, it should not import one.
- **Fake timers** in place of real pauses.

`--reporter=verbose` shows slow tests. Set `slowTestThreshold` to mark them.

### Workers

More workers are not always faster. Each needs memory and has to load its modules. On a small build machine with two cores, limit them: `--maxWorkers=2`. Jest in particular can use a lot of memory in long runs, and `workerIdleMemoryLimit` restarts workers that have grown.

`--runInBand` in Jest or `--no-file-parallelism` in Vitest runs everything in order. If a suite is green only in this way, files share something outside: a port, a file, database rows.

### Spreading over several machines

Large suites are cut into parts:

```yaml
strategy:
  matrix:
    part: [1, 2, 3]
steps:
  - uses: actions/checkout@v4
  - run: npm ci
  - run: npx vitest run --shard=${{ matrix.part }}/3
```

`--shard` exists in both runners. Each machine takes a third of the files. Vitest can write partial reports and join them at the end with `--merge-reports`.

### Flaky tests

A **flaky** test is sometimes green and sometimes red without a change. The usual reasons in JavaScript:

| Reason | Sign | Repair |
|---|---|---|
| missing `await` | error appears in another test | lint rule, `await` |
| shared state | fails only with others | create new in `beforeEach` |
| real time | fails at midnight or month's end | fixed date |
| fixed pause | fails on slow machines | wait for the event |
| order of results | list in another order | sort, or compare as a set |
| random data | fails once a week | fixed seed, print the value |
| shared port or table | fails only in parallel | port 0, own data for each worker |

To find shared state, shuffle the order: `npx vitest --sequence.shuffle` or `npx jest --randomize`. Both print a seed with which you can repeat the same order.

```javascript
function shuffle(items, seed) {
  const list = [...items];
  let state = seed;
  for (let index = list.length - 1; index > 0; index--) {
    state = (state * 16807) % 2147483647;
    const other = state % (index + 1);
    [list[index], list[other]] = [list[other], list[index]];
  }
  return list;
}

const tests = ["a", "b", "c", "d", "e"];
console.log(shuffle(tests, 7).join(" "), "|", shuffle(tests, 7).join(" "));
console.log(shuffle(tests, 7).sort().join(" "));
```

Output:
```text
c b a d e | c b a d e
a b c d e
```

The same seed gives the same order. This principle makes random tests repeatable.

Both runners can try failed tests again (`retry: 2` in Vitest, `jest.retryTimes(2)`). Use it as a bandage with a date on it. It hides real mistakes, because an error that appears in one of ten runs also appears for one of ten users.

### Own data for each worker

Each worker has a number, `process.env.VITEST_POOL_ID` or `process.env.JEST_WORKER_ID`. Use it to give each one its own database, such as `shop_test_3`. Then files can run in parallel and do not meet.

### On the build server

- `npx vitest run` or `npx jest --ci`: one run, no new snapshots.
- Store a report for the build system: `--reporter=junit --outputFile=results.xml`. Jest needs the package `jest-junit`.
- Run the type check and the linter beside it.
- Fail early: quick tests first, those with a database or browser afterwards.

### Moving from Jest to Vitest

1. Install Vitest, set `globals: true` and `environment` as before.
2. Replace `jest.` by `vi.` in the tests.
3. Change module mocks: a replacement must now contain `default` explicitly for a default export, and `jest.requireActual` becomes `await vi.importActual`.
4. Rewrite tests with a `done` parameter to promises.
5. Take over the short paths and remove transforms.
6. Compare the number of tests before and after. If it is smaller, a file is not found.

Move one package or folder at a time. Both can live in one repository for a while.

### Exercise

A suite needs 8 minutes. The line at the end says: transform 20s, setup 15s, collect 640s, tests 45s, environment 210s, with 4 workers. Name the two best starting points.

### Solution

The tests themselves need only 45 of about 930 seconds. First, `collect`: find out what is loaded, look for index files that import everything, and import directly. Second, `environment`: probably all files run in jsdom. Give it only to component tests. Making tests faster or adding workers would change little before that.

### Key points

- Loading modules and environments usually costs more than the tests.
- Direct imports and the right environment are the best improvements.
- Shuffle the order to find hidden dependencies.
- Automatic retries hide problems, so limit them in time.
- Each worker needs its own data if files run in parallel.

### Questions

Question: How do you find the reason for a flaky test?
Answer: I run it alone and many times, then with the others, in random order with a printed seed, and with only one worker. This shows whether it is shared state, time or parallel access. Then I look for missing awaits, fixed pauses and real dates.

Question: A test suite is stable only with one worker. What does this tell you?
Answer: The test files share something outside their own process, such as a port, a temporary file or rows in a database. I give each worker its own resource, for example with the worker number in the name of the database.

Question: What do you do first to make a slow suite faster?
Answer: I look at the parts of the time. If loading dominates, I remove imports through index files and heavy dependencies. If the environment dominates, I use Node where no page is needed. Only then do I think about more machines.

Question: What should you check after a migration from Jest to Vitest?
Answer: That the same number of tests runs and that they can still fail. Module mocks, default exports and timers behave slightly differently, so a green result alone is not proof. I break some functions on purpose and see whether tests notice.
