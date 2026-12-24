---
title: Open source and a complete project
level: advanced
---

## Contributing to an open source project
You use a library and find a mistake in it. You could wait, or you could repair it for everyone. The technical way is short. What decides whether your change is accepted is how well you understand the project and its people.

### Choosing and preparing

Begin with a project that you use yourself, because then you know what is right. Look at four signs of life: Were there merged pull requests in the last weeks? Do maintainers answer newcomers? Is there a `CONTRIBUTING.md`? Is there a license? Labels such as `good first issue` mark tasks for the start.

Then read `CONTRIBUTING.md` completely. It says how to install the project, how to run the tests, and what is expected: a certain form of commits, a line `Signed-off-by`, an agreement about your rights to the code (a CLA), or rules about which tools may be used and what you must disclose. If you do not follow these rules, your work is often closed without a discussion.

**Ask before a large change.** Look for an existing issue, and write: "I would like to repair this. My idea is ... Is that the right way?" A correction of a typing error or a clear bug needs no question. A new function without agreement is the most frequent reason for disappointment.

### The fork

You have no right to push to the original. A **fork** is your own copy on GitHub. You push there, and you ask from there:

```bash
gh repo fork example-org/tool --clone
cd tool
git remote -v
git switch -c fix-empty-input upstream/main
```

`gh` sets up two addresses: `origin` is your fork, and `upstream` is the original. Without `gh`, add the second one yourself with `git remote add upstream https://github.com/example-org/tool.git`, and fetch it.

Always begin a branch from `upstream/main`, and never work on the `main` of your fork. Your fork does not follow the original by itself. This brings it up to date:

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git push origin main
```

`gh repo sync` and the button "Sync fork" do the same.

### The change

1. Run the tests **before** you change something. If they fail already, you know that it is not your fault.
2. Write a test that shows the mistake and fails.
3. Repair it with as few lines as possible.
4. Follow the style of the project, even if you prefer another one. Do not reformat, and do not tidy up on the way.
5. Run all checks that the project runs.

```bash
git push -u origin fix-empty-input
gh pr create --repo example-org/tool --base main
```

In the description, name the issue, the cause, and how you tested it. If the repository has a template, fill in every part. Leave the box "Allow edits by maintainers" ticked. They can then finish small things themselves.

### Waiting and answering

Many maintainers work in their free time. A week without an answer is normal. After two weeks, one friendly question is fine. Do not ask every day, and do not write to people privately.

For the first contribution, automated checks often do not start until a maintainer allows them. That is a protection and not a sign of distrust.

If changes are asked for, make them in the same branch, and answer each point. If the pull request is rejected, thank them and learn the reason. Projects have aims, and "good but not for us" is a legitimate answer. You can keep your version in your fork, as far as the license allows.

### What it brings you

You read good code of others, you get reviews from experienced people, and your work is visible to employers. Five well made repairs in one project that you know say more than fifty corrected commas in fifty projects. People who appear regularly, answer questions and test the changes of others are often invited to become maintainers.

### Exercise

Your pull request is three weeks old. The original has 40 new commits, and GitHub shows conflicts. The branch is called `fix-empty-input`. Give the commands, and write the comment for the maintainers.

### Solution

```bash
git fetch upstream
git switch fix-empty-input
git rebase upstream/main
# solve the conflicts, then: git add <file> && git rebase --continue
./run-tests.sh
git push --force-with-lease
```

Comment: "I have rebased onto the current main and solved the conflict in `parser.py`, where the function was renamed. All tests pass. Is there anything else that you need from me?" It says what changed, so that nobody has to compare everything again, and it ends with a clear question. If the project does not want rewritten branches, use `git merge upstream/main` instead.

### Key points

- Read `CONTRIBUTING.md`, and ask before large changes.
- `origin` is your fork, `upstream` is the original, and each branch starts from `upstream/main`.
- One topic, a test that shows the mistake, and the style of the project.
- Be patient and friendly, and accept a no.

### Questions

Question: What is the difference between a fork and a clone?
Answer: A fork is a copy of a repository on GitHub under my account, to which I may push. A clone is a copy on my computer. For open source I fork the project and clone my fork, and open the pull request from the fork to the original.

Question: What do origin and upstream mean?
Answer: Both are names of remote addresses. By custom, origin is the repository that I cloned, usually my fork, and upstream is the original project. I fetch new work from upstream and push my branches to origin.

Question: How do you raise the chance that a stranger's project merges your change?
Answer: I follow its rules, discuss larger ideas first, keep the change small and add a test that failed before. The description explains the cause. I react quickly to reviews and do not mix in other changes.

Question: Why should you not commit to the main branch of your fork?
Answer: My main would then differ from the original and could no longer be updated with a simple fast-forward. Also, a second pull request would contain the commits of the first. With one branch for each change, everything stays separate.

## Maintaining a project that others use
You have published a useful tool, and suddenly strangers use it. Issues arrive, some friendly, some demanding. A project does not live from code alone. It lives from clear rules and from maintainers who do not burn out.

### Before the first visitor

- **License.** Without one, nobody may really use your code. MIT and Apache 2.0 allow nearly everything, and Apache 2.0 also contains a grant for patents. The GPL demands that changed versions that are passed on stay open. Choose at the beginning. Later you need the agreement of everyone who contributed.
- **README** with an honest status: a trial, usable, or no longer maintained.
- **CONTRIBUTING.md** with the commands for installation and tests. Test it on a fresh computer.
- **SECURITY.md** with a private way to report.
- **Templates** for issues and pull requests.

An organization can put such files into a public repository with the name `.github`. They then apply to all its repositories that have no file of their own.

### A weekly routine

Set a fixed time, for example an hour on Saturday, and go through new things in the same order:

1. Security reports at once, everything else in the fixed hour.
2. New pull requests: say thanks, start the checks, give a first direction.
3. New issues: is something missing? Label `needs-info`, and a question. A duplicate? Link and close. Not planned? Say it kindly and close.
4. Old issues without an answer: close them after an announced time.

An honest "no" after two days is better than silence for a year. **Saved replies** in your GitHub settings help with sentences that you write often.

### Pull requests from strangers

The person has given you free time, so begin with thanks. Look at the size of the task: are there tests, does it fit the aims, and who will maintain it in three years? Each new function that you accept is yours to look after. If only trifles are missing, finish them yourself and merge.

Read changes to workflows, build scripts and dependencies especially carefully. An attack does not look like an attack but like a helpful small correction. Attackers have also worked in a project in a friendly way for a long time and then used the trust. So require a second person for releases, protect tags, and give write access slowly.

### Releases that people trust

Keep versions with semantic numbers, notes for each release, and announce removals one version ahead. Build releases in an automated workflow and not on your laptop, so that everyone can see how they were made. A `CHANGELOG.md` or the page "Releases" is enough, but keep one of them complete.

### Several people

A project with a single maintainer dies with their interest. Look for people who answer questions well, and offer them the role **Triage**, and later **Write**. Write down in `MAINTAINERS.md` who decides what, and how a decision is made when opinions differ. A `CODE_OF_CONDUCT.md` names the behavior that you expect and whom one can contact. Use it consistently, also toward good programmers. A single rude person drives away ten quiet ones.

### Protecting yourself

You owe nobody a function. It is allowed to turn off notifications, to answer only once a week and to say no. If you have no time any more, write it at the top of the README, look for a successor whom you know, or archive the repository. That is honest, and it is better for users than a project that only looks alive. Be careful when a stranger offers to take over a popular package. This is a known way to place harmful code with thousands of users.

### Exercise

Answer this issue in a friendly and clear way. The function will not be added, because it does not belong to the aim of the tool: "Why is there STILL no PDF export??? Everybody needs this. Please add asap!!"

### Solution

"Thank you for the suggestion. I understand that you need the result as a PDF. This tool deliberately writes only text formats, so that it stays small and needs no large dependencies. A PDF is therefore not planned here. You can get there today with `tool export --format html`, and then print the page as a PDF, or convert it with a tool of your choice. I have added this to the FAQ. I am closing the issue as not planned, but if the way through HTML does not work for you, tell us what is missing."

It ignores the tone, names the reason, gives a way that works, and ends clearly.

### Key points

- License, README, CONTRIBUTING and SECURITY should exist before the first visitor.
- A fixed routine and clear answers are better than silence.
- Every accepted function must be maintained by you.
- Give rights slowly, protect releases, and say openly when a project ends.

### Questions

Question: Which files does a good open source repository have?
Answer: A README with an example, a LICENSE, CONTRIBUTING with the steps for tests and pull requests, SECURITY with a private way to report, and a code of conduct. Templates for issues and pull requests help to get the needed facts.

Question: How do you decide whether to accept a new function from a contributor?
Answer: I ask whether it fits the aim of the project, whether many users profit, whether it has tests and documentation, and whether we can maintain it for years. If not, I say no with a reason and suggest a way outside, such as a plugin.

Question: Why is it risky to hand over a popular package to a stranger?
Answer: The new owner can publish a version with harmful code, and all users who update get it. I hand over only to people with a known history in the project, step by step, or archive it and recommend another.

Question: What is the difference between permissive licenses and the GPL?
Answer: Permissive licenses such as MIT allow use in closed products as long as the notice is kept. The GPL demands that programs which contain the code and are passed on are also published under the GPL. For the details of a product I would ask a lawyer.

## From an empty folder to version 1.0
This project joins the whole course. You publish a small command line tool that turns minutes into hours, with rules, automation and a release, as a careful team would do it. Follow along with an account of your own.

### Step 1: a small core that works

`hours.py`:

```python
import sys


def to_hours(minutes):
    if minutes < 0:
        raise ValueError("minutes must not be negative")
    return f"{minutes // 60}:{minutes % 60:02d}"


def main(arguments):
    try:
        print(to_hours(int(arguments[0])))
    except (IndexError, ValueError):
        print("usage: hours.py MINUTES")
        return 2
    return 0


if __name__ == "__main__":
    main(sys.argv[1:] or ["135"])
```

Output:
```text
2:15
```

The value 135 without an argument is only for this trial. In the real file the last line is `sys.exit(main(sys.argv[1:]))`, so that a wrong call ends with exit code 2. Write `test_hours.py` with three cases: 0 gives `0:00`, 135 gives `2:15`, and -1 raises `ValueError`.

### Step 2: the repository

```bash
git init --initial-branch main
printf '__pycache__/\n.venv/\n' > .gitignore
git add . && git commit -m "Convert minutes to hours"
gh repo create hours-tool --public --source=. --push
```

Before `--public`, you have looked at `git log -p`, to make sure that nothing private is in it.

### Step 3: the files for people

Now work only with branches, as you will do later. On the branch `docs`, add a `README.md` (one sentence, an example, installation), a `LICENSE`, a `CONTRIBUTING.md` with the line `python -m pytest`, and a `SECURITY.md`. Open the first pull request, read your own difference, and merge it with squash.

### Step 4: automatic tests

On the branch `ci`, add `.github/workflows/test.yml`:

```yaml
name: Tests
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-python@v6
        with:
          python-version: "3.13"
      - run: pip install pytest
      - run: python -m pytest
```

The pull request now shows the check `test`. Break a test once on purpose, and see the red cross.

### Step 5: the rules

Under Settings, "Rules", create a ruleset for the default branch: pull request required, the check `test` required, no force push, no deletion. If you are alone, leave the number of approvals at zero, because you cannot approve your own pull requests. With a second person, raise it to one. Allow only squash merging, and turn on the automatic deletion of branches. Under "Code security", turn on Dependabot alerts, push protection and private vulnerability reporting.

Test the rule. `git push origin main` with a direct commit must fail. A rule that you never saw at work is an assumption.

### Step 6: planning

Write three issues: "Accept input such as 2h15", "Show a message for text input" and "Publish version 1.0". Set labels, and a milestone `1.0` with a date. Solve the second one through a branch, with `Closes #6` in the description, and see how the issue closes and the milestone moves.

### Step 7: the release

A workflow that reacts to tags makes the release, so that it does not depend on your laptop:

```yaml
name: Release
on:
  push:
    tags: ["v*"]
permissions:
  contents: write
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - run: >
          tar -czf "hours-tool-$GITHUB_REF_NAME.tar.gz"
          hours.py README.md LICENSE
      - env:
          GH_TOKEN: ${{ github.token }}
        run: |
          gh release create "$GITHUB_REF_NAME" --generate-notes \
            "hours-tool-$GITHUB_REF_NAME.tar.gz"
```

```bash
git switch main && git pull
git tag -a v1.0.0 -m "Version 1.0.0"
git push origin v1.0.0
```

Look at the page "Releases", download the archive in another folder, and follow your own README. This last test finds more than one would like.

### What you have shown

The repository now answers the questions of an employer without a word from you: clean history, tests, rules, issues with reasons, a release with notes. It is small and complete, and this is worth more than a large and unfinished one.

### Exercise

A stranger opens a pull request that also accepts seconds. The tests pass, but the README is not updated, and the function returns `2:15:00` for everyone, also for old users. What do you answer, and which version number would follow?

### Solution

Say thanks, and explain the problem: the output changes for all existing users, so scripts that read `2:15` would break. Suggest an option `--seconds`, so that the old behavior stays, and ask for an example in the README. With this option it is a new function that breaks nothing, so version 1.1.0. If the output changed for everybody, it would have to be 2.0.0. Offer to add the README lines yourself, if the person has no time.

### Key points

- Begin with a small core, and use branches and pull requests from the second step on.
- Automatic checks come first, and then the rule that requires them.
- Test each rule by trying to break it.
- Let a workflow create releases from tags, and try the result in an empty folder.

### Questions

Question: Which steps do you take to set up a new repository for a team?
Answer: README, license and guide for contributors, then a workflow with tests, and a ruleset for main that requires pull requests, an approval and the tests. Then rights through teams, code owners for sensitive folders, Dependabot and push protection, and a workflow for releases.

Question: You work alone and require one approval on main. What happens?
Answer: Nothing can be merged any more, because authors cannot approve their own pull requests. Alone I set the number of approvals to zero but keep the required pull request and checks. I raise it when a second person joins.

Question: Why create releases with a workflow and not on a laptop?
Answer: The build is the same each time, depends on no personal settings and leaves a record of what was built from which commit. Other people can make releases too. On a laptop, uncommitted changes can slip into the package.
