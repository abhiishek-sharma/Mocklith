---
title: Project: a backup tool with tests
level: advanced
---

## Planning the tool and reading its options
In this chapter you build `keep`, a small backup tool, step by step. It packs a directory into an archive, checks the result, deletes old archives, and never runs twice at the same time. It is about 120 lines long, and it uses nearly everything from the course. The plan comes first, because most bad scripts were never planned.

### What should it do?

Write down the behavior before the code:

```text
keep [options] SOURCE TARGET

  -k, --keep N      number of archives to keep (default 7)
  -x, --exclude P   leave out names that match P, may be repeated
  -n, --dry-run     show what would happen and change nothing
  -h, --help        show this text

Status: 0 success, 1 failure, 2 wrong use, 3 already running
```

Then collect the questions that a careful reader would ask:

- What if the source does not exist? An error before anything is created.
- What if the disk becomes full in the middle? There must be no broken archive with a good name.
- What if the machine crashes during the run? The next run must work.
- What if two runs overlap? The second must stop with a clear message.
- What if the new backup fails? Then no old one may be deleted.

The last point is the most important. Many home-made scripts delete first and save later.

### Names of the archives

The archives get names such as `docs-20260112-021500.tar.gz`: the name of the source, the date and the time. Written in this order, with leading zeros, the names sort by age. So the tool can find the oldest ones without looking at file times, which change when files are copied.

### The frame

```bash
#!/usr/bin/env bash
# keep: pack a directory and keep the last N archives.
set -Eeuo pipefail

KEEP=7
DRY_RUN=no
EXCLUDES=()
SOURCE=
TARGET=

log() { printf '%s %s\n' "$(date +%T)" "$*" >&2; }
die() { local status=$1; shift; log "error: $*"; exit "$status"; }

main() {
  parse_options "$@"
  check_input
  take_lock
  make_archive
  delete_old
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  main "$@"
fi
```

`main` reads like the plan. The functions follow in the next parts, and the call stands at the end of the file. The condition around it lets a test load the file without starting it. All messages go to standard error with a time. The names in capitals are the settings of the whole script. Everything else will be `local`. `-E` lets an `ERR` trap work in functions, in case you add one.

`die` takes the status as its first argument, so each kind of failure can have its own number. A calling script or a monitoring system can then tell "already running" from "disk full".

### The options

```bash
usage() {
  cat << 'END'
Usage: keep [options] SOURCE TARGET
  -k, --keep N      number of archives to keep (default 7)
  -x, --exclude P   leave out names that match P, may be repeated
  -n, --dry-run     show what would happen and change nothing
  -h, --help        show this text
END
}
die() { local status=$1; shift; echo "error: $*" >&2; exit "$status"; }

parse_options() {
  local args=()
  while (( $# > 0 )); do
    case $1 in
      -k | --keep) KEEP=${2:-}; shift; shift || true ;;
      -x | --exclude) EXCLUDES+=("${2:-}"); shift; shift || true ;;
      -n | --dry-run) DRY_RUN=yes; shift ;;
      -h | --help) usage; exit 0 ;;
      --) shift; args+=("$@"); break ;;
      -*) die 2 "unknown option: $1" ;;
      *) args+=("$1"); shift ;;
    esac
  done
  (( ${#args[@]} == 2 )) || die 2 "SOURCE and TARGET are needed, see --help"
  [[ $KEEP =~ ^[1-9][0-9]*$ ]] || die 2 "--keep needs a number from 1"
  SOURCE=${args[0]%/}
  TARGET=${args[1]%/}
}

KEEP=7 DRY_RUN=no EXCLUDES=()
parse_options -k 3 -x '*.tmp' -n "/srv/my docs/" /backup
echo "keep=$KEEP dry=$DRY_RUN exclude=${EXCLUDES[*]}"
echo "source=[$SOURCE] target=[$TARGET]"
( parse_options -k 0 /a /b ) 2>&1 || echo "status $?"
( parse_options /a ) 2>&1 || echo "status $?"
```

Output:
```text
keep=3 dry=yes exclude=*.tmp
source=[/srv/my docs] target=[/backup]
error: --keep needs a number from 1
status 2
error: SOURCE and TARGET are needed, see --help
status 2
```

Some details deserve a second look:

- `${2:-}` avoids the error of `set -u` when the value is missing. The check for `KEEP` then gives a better message than Bash would. `shift || true` covers the same case, because a second `shift` with nothing left fails.
- The pattern `^[1-9][0-9]*$` forbids 0. Keeping zero archives would delete the one that was just made.
- `%/` removes a slash at the end, so that the name of the source can be cut out later.
- The calls in round brackets run in a subshell, so `exit` ends only that.

### Exercise

`keep / /backup` would be possible. What does `SOURCE` become then, and what should the tool do?

### Solution

`${args[0]%/}` turns `/` into an empty text. The later steps would then work with nonsense. Backing up the whole root is not what this tool is for, so refuse it: after the assignment, add `[[ -n $SOURCE ]] || die 2 "refusing to pack the root directory"`. The general rule: after you clean a value, check it again.

### Key points

- Write the behavior, the exit codes and the bad cases down before the code.
- A `main` that reads like the plan, and a guard at the end, make a script testable.
- Names with a date in the order year, month, day sort by age.
- Check all input before the first change, and check cleaned values again.

### Questions

Question: Why does the tool save first and delete old archives afterwards?
Answer: If the new backup fails, the old ones are still there. In the other order, a lasting fault would delete one good archive each night until none is left.

Question: Why do scripts use different exit codes for different failures?
Answer: The caller can react without reading text. A scheduler can ignore "already running", warn on "wrong use" and call someone when the backup failed. The codes must be documented in the help.

Question: Why put the date into the file name and not rely on the time of the file?
Answer: File times change when archives are copied or restored. A name with year, month, day and time in this order sorts correctly with any tool and can be read by people.

## Doing the work safely
Now come the parts that touch files. Each one follows the rule from the plan: a failure at any point leaves the old state intact.

### Checking the surroundings

```bash
check_input() {
  [[ -n $SOURCE ]] || die 2 "refusing to pack the root directory"
  [[ -d $SOURCE ]] || die 1 "no such directory: $SOURCE"
  [[ -r $SOURCE && -x $SOURCE ]] || die 1 "cannot read $SOURCE"
  mkdir -p -- "$TARGET" || die 1 "cannot create $TARGET"
  [[ -w $TARGET ]] || die 1 "cannot write to $TARGET"
  local source_path target_path
  source_path=$(cd -- "$SOURCE" && pwd -P)
  target_path=$(cd -- "$TARGET" && pwd -P)
  case $target_path/ in
    "$source_path"/*) die 1 "the target is inside the source" ;;
  esac
}
```

`cd` with `pwd -P` gives the real path without links. The `case` at the end finds a target inside the source, where the backup would pack itself. The slashes on both sides are needed, so that `/srv/docs2` does not count as part of `/srv/docs`. One gap is accepted here: also a dry run creates a missing target directory. If you do not want that, skip the `mkdir` when `DRY_RUN` is `yes` and end with a message.

### The lock

```bash
take_lock() {
  exec 9> "$TARGET/.keep.lock" || die 1 "cannot create the lock"
  flock -n 9 || die 3 "another run is active"
}
```

Channel 9 stays open until the script ends, and with it the lock. After a crash, the kernel frees it. The file stays, and that does no harm, since only the lock on it counts.

### The archive

```bash
make_archive() {
  local name final temp item
  name=${SOURCE##*/}
  final=$TARGET/$name-$(date +%Y%m%d-%H%M%S).tar.gz
  temp=$TARGET/.$name.$$.part
  local options=(-czf "$temp" -C "${SOURCE%/*}/")
  for item in ${EXCLUDES[@]+"${EXCLUDES[@]}"}; do
    options+=(--exclude="$item")
  done

  if [[ $DRY_RUN == yes ]]; then
    log "would create $final"
    return
  fi
  trap 'rm -f -- "$TARGET"/.*.part' EXIT
  tar "${options[@]}" -- "$name" || die 1 "tar failed"
  tar -tzf "$temp" > /dev/null || die 1 "the archive cannot be read"
  mv -- "$temp" "$final"
  log "created $final"
}
```

Step by step:

- The archive is first written to a hidden file with the ending `.part`. Only after the check does it get its real name, with `mv`, in one step. So every file with a good name is a complete archive.
- The options are collected in an array, and the patterns for `--exclude` stay whole. The long form with `+` protects old Bash versions from an error with `set -u` and an empty array.
- `-C` changes to the parent directory, and `tar` packs only the last part of the path. So the archive holds `docs/...` and not `/srv/docs/...`, and can be unpacked anywhere. For a source without a slash, such as `docs`, `${SOURCE%/*}` would give `docs` itself. That is why `check_input` should replace `SOURCE` by its full path. Add `SOURCE=$source_path` at its end.
- The trap deletes what is left of a broken run, and also an old `.part` file after a crash.
- `tar -t` reads the whole archive. This finds a full disk or a damaged file.

A new `trap ... EXIT` replaces an older one. In this script there is only one, so that is fine.

### Deleting the old ones

```bash
cd "$(mktemp -d)" || exit 1
log() { echo "$*"; }
delete_old() {
  local archives=() count i name=${SOURCE##*/}
  shopt -s nullglob
  archives=("$TARGET/$name"-[0-9]*.tar.gz)
  shopt -u nullglob
  count=$(( ${#archives[@]} - KEEP ))
  for (( i = 0; i < count; i++ )); do
    if [[ $DRY_RUN == yes ]]; then
      log "would delete ${archives[i]}"
    else
      rm -- "${archives[i]}"
      log "deleted ${archives[i]}"
    fi
  done
}

SOURCE=/srv/docs TARGET=. KEEP=2 DRY_RUN=yes
touch docs-2026010{1,2,3,4}-020000.tar.gz docs-old-20250101-020000.tar.gz
delete_old
DRY_RUN=no
delete_old
printf '%s\n' *.tar.gz
```

Output:
```text
would delete ./docs-20260101-020000.tar.gz
would delete ./docs-20260102-020000.tar.gz
deleted ./docs-20260101-020000.tar.gz
deleted ./docs-20260102-020000.tar.gz
docs-20260103-020000.tar.gz
docs-20260104-020000.tar.gz
docs-old-20250101-020000.tar.gz
```

A pattern gives sorted names, so the oldest come first, and the loop removes as many as there are too many. If `count` is zero or negative, it does nothing. The pattern demands a digit after the dash. Without it, the archives of another source named `docs-old` would match too, and the tool would delete foreign files. Such near misses are why every deleting step gets its own test.

### Does set -e help here?

Partly. `main` is called alone and not in a condition, so `-e` is active. But the steps that matter have their own `|| die` with a message. A log that says "tar failed" is worth more than a script that just stops.

### Exercise

`tar` returns status 1 when a file changed while it was read. That is common with logs. Change `make_archive` so that this is only a warning, while real errors still stop the tool.

### Solution

```bash
local status=0
tar "${options[@]}" -- "$name" || status=$?
case $status in
  0) ;;
  1) log "warning: some files changed during the backup" ;;
  *) die 1 "tar failed with status $status" ;;
esac
```

`|| status=$?` keeps the number and at the same time stops `set -e` from acting. GNU tar uses 1 for "some files differ" and 2 for fatal errors.

### Key points

- Write to a temporary name, check, then rename, so that every real name is a complete file.
- Keep the lock on an open channel, and the kernel cleans up after a crash.
- Collect options in an array, and store relative paths in the archive.
- Before you delete by pattern, ask which foreign names could also match.

### Questions

Question: How does the script make sure that a half-written archive is never taken for a good one?
Answer: tar writes to a hidden temporary file in the same directory. The script then reads the archive completely with `tar -t`, and only after that it renames the file. A rename within one file system is a single step.

Question: Why does the lock use flock and not a file that the script creates and deletes?
Answer: After a crash or a kill, a self-made lock file stays, and all later runs refuse to start. The kernel releases an flock lock when the process ends, whatever the reason.

Question: What can go wrong with a pattern like `docs-*.tar.gz` for deleting old backups?
Answer: It also matches archives of a source called `docs-old` or files that people put there. The pattern must be as narrow as the names the tool creates, and a dry run and a test should show what it hits.

## Testing a shell script
Shell scripts have the name of being impossible to test. In fact it is easy, because a script is a command: you call it, and you look at the status, the output and the files. This lesson tests `keep` first without any tool, and then shows the tools that teams use.

### A test in ten lines

A test needs a clean directory, a call, and a comparison. Two small functions are enough:

```bash
passed=0 failed=0

is() {
  local label=$1 wanted=$2 got=$3
  if [[ $got == "$wanted" ]]; then
    passed=$((passed + 1))
  else
    failed=$((failed + 1))
    printf 'FAILED %s\n  wanted: %q\n  got:    %q\n' "$label" "$wanted" "$got"
  fi
}

double() { echo $(( $1 * 2 )); }

is "doubles a number" 8 "$(double 4)"
is "keeps zero" 0 "$(double 0)"
is "a wrong example" 5 "$(double 2)"
echo "$passed passed, $failed failed"
```

Output:
```text
FAILED a wrong example
  wanted: 5
  got:    4
2 passed, 1 failed
```

`%q` makes spaces and line breaks visible. A real test file ends with `(( failed == 0 ))`, so that its status tells the CI whether all is well.

### Testing the whole command

The most valuable tests call the script as a user does, in a temporary directory. Here is a short version of `keep`, so that you can run the example, followed by its tests:

```bash
cd "$(mktemp -d)" || exit 1
cat > keep << 'END'
#!/usr/bin/env bash
set -euo pipefail
[[ $# -eq 2 ]] || { echo "usage: keep SOURCE TARGET" >&2; exit 2; }
[[ -d $1 ]] || { echo "no such directory: $1" >&2; exit 1; }
mkdir -p -- "$2"
part=$2/.new.part
trap 'rm -f -- "$part"' EXIT
tar -czf "$part" -C "$(dirname -- "$1")" -- "$(basename -- "$1")"
mv -- "$part" "$2/$(basename -- "$1")-${KEEP_TIME:-$(date +%s)}.tar.gz"
END
chmod +x keep

mkdir -p "my docs/sub"
echo "hello" > "my docs/sub/a file.txt"

KEEP_TIME=100 ./keep "$PWD/my docs" out
echo "status $?, files: $(ls out)"
mkdir back && tar -xzf "out/my docs-100.tar.gz" -C back
diff -r "my docs" "back/my docs" && echo "restored content is equal"
./keep nothing out 2> err.txt || echo "status $?: $(cat err.txt)"
echo "left over: $(find out -name '*.part' | wc -l)"
```

Output:
```text
status 0, files: my docs-100.tar.gz
restored content is equal
status 1: no such directory: nothing
left over: 0
```

What makes these tests good:

- **They restore.** The question is not whether an archive exists, but whether the data comes back. `diff -r` compares both trees.
- **They use an ugly name** with a space. Most mistakes in shell scripts show up with such names.
- **They test failures**: status, message, and that nothing is left behind.
- **The time can be set** from outside with `KEEP_TIME`. A result that contains the current time cannot be compared. So give the script a way to fix it.

### Replacing commands

Some commands must not run in a test: sending mail, restarting a server. Put a directory with your own versions first in `PATH`. Each one only records how it was called:

```bash
cd "$(mktemp -d)" || exit 1
mkdir fake
cat > fake/systemctl << 'END'
#!/bin/sh
echo "systemctl $*" >> "$CALLS"
END
chmod +x fake/systemctl

restart_app() { systemctl restart "$1" && echo "restarted"; }

export CALLS=$PWD/calls.txt
PATH=$PWD/fake:$PATH
restart_app shop
cat calls.txt
```

Output:
```text
restarted
systemctl restart shop
```

A fake can also return a failure, so that you can test what happens when `systemctl` does not work. If you load the script with `source`, a function with the same name does the job too.

### A tool for tests

**Bats** is the most used test tool for Bash. Each test is a block, and `run` stores the status and the output:

```text
#!/usr/bin/env bats

setup() {
  dir=$(mktemp -d)
  mkdir "$dir/docs"
  echo "hello" > "$dir/docs/a.txt"
}

teardown() {
  rm -rf -- "$dir"
}

@test "creates one archive" {
  run ./keep "$dir/docs" "$dir/out"
  [ "$status" -eq 0 ]
  [ "$(ls "$dir/out" | wc -l)" -eq 1 ]
}

@test "refuses a missing source" {
  run ./keep "$dir/none" "$dir/out"
  [ "$status" -eq 1 ]
  [[ $output == *"no such directory"* ]]
}
```

`setup` and `teardown` run before and after **each** test, so no test depends on another. The output is easy for people and for the CI to read.

### In the CI

Four checks catch nearly everything, in the order of their cost:

1. `bash -n keep` for the syntax.
2. `shellcheck keep` for typical mistakes.
3. The tests, with the Bash version of your servers.
4. The same tests in a container with the oldest system that you support.

### What is worth testing

Not every line. Test what would hurt: everything that deletes, overwrites or sends, all exit codes that others rely on, names with spaces, empty input, and two runs in a row. The second run is a classic: a script that works on a clean machine and fails when its result already exists.

### Exercise

Write a test for the rule "if the backup fails, nothing old is deleted". How do you cause a failure without filling the disk?

### Solution

Put a fake `tar` into `PATH` that returns 2, create three old archives, call `keep -k 1`, and check two things: the status is 1, and all three files are still there.

```bash
printf '#!/bin/sh\nexit 2\n' > fake/tar && chmod +x fake/tar
touch out/docs-2026010{1,2,3}-020000.tar.gz
PATH=$PWD/fake:$PATH ./keep -k 1 docs out || echo "status $?"
ls out | wc -l
```

A test like this proves the most important promise of the tool. You would never see this case by chance until the day it matters.

### Key points

- A script is a command, so test its status, output and files in a temporary directory.
- Test a backup by restoring and comparing, and use names with spaces.
- Replace dangerous commands with fakes that come first in `PATH`.
- Run `bash -n`, ShellCheck and the tests in the CI, on the oldest system you support.

### Questions

Question: How do you test a Bash script that restarts services?
Answer: I put a fake `systemctl` in a directory at the front of PATH. It records its arguments and returns the status I choose. The test then checks what was called and how the script reacts to a failure.

Question: How do you make a script testable that uses the current date?
Answer: I let the time come from outside, for example `now=${NOW:-$(date +%F)}`, or put a fake `date` into PATH. Then the test can expect an exact result.

Question: Which cases do you test first in a shell script?
Answer: Everything that deletes or overwrites, then file names with spaces, missing arguments, a missing file, an empty input, and a second run directly after the first. These are where shell scripts really fail.
