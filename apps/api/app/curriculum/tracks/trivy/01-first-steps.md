---
title: First steps with scanning
level: basic
---

## Why you scan what you ship
You write 3,000 lines of code for a small web service. Then you build an image. Inside are a Linux system with a hundred packages, a language runtime and 400 libraries, because each library brings others. More than 99 percent of what you ship was written by people you do not know. If one of these parts has a security hole, your service has it too.

**Trivy** is a free tool that answers one question first: which known holes are in there? It has grown and answers a few more, which you will meet in this course.

### Known vulnerabilities

When somebody finds a security hole in a published program, it normally gets a number, such as `CVE-2099-0001`. **CVE** stands for Common Vulnerabilities and Exposures. The year and a counter make it unique, so that everybody speaks about the same hole. (The numbers in this course are invented.) An entry says which product is affected, in which versions, and in which version it is repaired.

Trivy does three steps:

1. It makes a list of all packages with their versions.
2. It loads databases of known holes, collected from the makers of the systems and from language communities.
3. It compares both and reports the matches.

```python
ADVISORIES = [
    {"id": "CVE-2099-0001", "package": "imagelib", "fixed": (2, 4, 1)},
    {"id": "CVE-2099-0002", "package": "yamlkit", "fixed": (6, 0, 0)},
]
INSTALLED = {"imagelib": (2, 3, 9), "yamlkit": (6, 0, 2), "webkit": (1, 0, 0)}


def scan(installed, advisories):
    for entry in advisories:
        version = installed.get(entry["package"])
        if version and version < entry["fixed"]:
            yield entry["id"], entry["package"], version, entry["fixed"]


for finding in scan(INSTALLED, ADVISORIES):
    print(*finding)
```

Output:
```text
CVE-2099-0001 imagelib (2, 3, 9) (2, 4, 1)
```

The real comparison is harder, because each system writes versions in its own way. But the idea is this simple. It also explains the limits.

### What it cannot find

- **Unknown holes.** Until somebody has published it, no scanner can report it.
- **Mistakes in your own code.** A missing permission check has no CVE number. For this you need review, tests and tools that analyze code.
- **Whether the hole matters for you.** Trivy sees that the package is there. It does not know whether your program ever uses the dangerous function.

So a finding is a question, not a verdict: does this concern us, and how do we get rid of it?

### The result changes while you sleep

An image that was clean in March can show ten findings in April, although nobody touched it. The image is the same, but the list of known holes has grown. This has two consequences. A scan at build time is not enough; you must scan again what is running. And old images become worse by standing still, so you rebuild regularly even without a change in your code.

### More than vulnerabilities

| Scanner | Looks for | Example |
|---|---|---|
| `vuln` | packages with known holes | an old OpenSSL |
| `misconfig` | risky settings in configuration files | a container that runs as root |
| `secret` | keys and passwords in files | a private key in a layer |
| `license` | licenses of the packages | a license that your company does not allow |

And several **targets** can be scanned: images, folders, Git repositories, virtual machine images, a Kubernetes cluster and lists of contents called SBOMs.

### Where it stands in the chain

**Software supply chain** means everything that goes into your product and every step on the way: libraries, base images, build tools, the pipeline, the registry. Attackers like it, because one poisoned library reaches thousands of companies. Trivy covers the part "what is in it". The later lessons add "who built it" and "was it changed on the way".

### Exercise

Decide which of these Trivy can find: (a) a base image with an old zlib that has a published hole, (b) your login accepts any password if the field is empty, (c) a Terraform file that opens a database to the internet, (d) a hole in a library that a criminal group knows and nobody has published.

### Solution

(a) Yes, with the `vuln` scanner. (b) No, this is a mistake in your own logic; a test would find it. (c) Yes, with the `misconfig` scanner. (d) No, because it is in no database. Against (d) help other measures: few packages, few rights, and monitoring.

### Key points

- Most of what you ship comes from others, and Trivy lists it and compares it with known holes.
- A CVE number names one published vulnerability.
- The same image can have new findings tomorrow.
- A finding is a question; Trivy cannot see whether you use the affected part.

### Questions

Question: An image passed the scan when it was built. Why should you scan it again a month later?
Answer: The image has not changed, but the list of known vulnerabilities has. New ones are published every day. So a running image can contain a hole that nobody knew at build time.

Question: Trivy reports nothing. Is the image secure?
Answer: It has no known vulnerability in the packages that Trivy recognized. Unknown holes, mistakes in our own code, wrong rights and software that was copied in without package information stay invisible. It is one check among several.

Question: What is the software supply chain, and why is it attacked?
Answer: It is everything that goes into a product and every step until delivery: libraries, base images, tools, pipeline and registry. An attack on one common part reaches all its users at once, and the users trust it. So one success brings the attacker many victims.

Question: What is the difference between Trivy and a tool that analyzes source code?
Answer: Trivy mainly checks foreign packages against lists of known holes, plus configuration and secrets. A code analyzer such as SonarQube looks for unsafe patterns in the code we wrote. Neither can replace the other.

## Installing Trivy and the first scans
Trivy is a single program without a server. You install it, name a target, and get a report. In this lesson you scan three kinds of targets and learn the options that you will type every day.

### Installation

You can install it with a package manager, for example Homebrew on a Mac, download the program from the project's release page, or use the container:

```bash
docker run --rm \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v trivy-cache:/root/.cache/trivy \
  aquasec/trivy:${TRIVY_VERSION} image nginx:1.29
```

The first volume lets Trivy see images on your machine. The second one keeps the databases between runs. Without it, they are downloaded each time, and this takes long and can hit a limit of the registry. Use a fixed version and not `latest`, so that results stay comparable and you decide about updates.

### An image

```bash
trivy image registry.example.com/shop:1.4.2
```

Trivy looks for the image in the local Docker, containerd or Podman first, and then in the registry. For the registry, no Docker is needed at all. The output begins with a summary for each part:

```text
┌──────────────────────────────┬──────────┬─────────────────┬─────────┐
│ Target                       │ Type     │ Vulnerabilities │ Secrets │
├──────────────────────────────┼──────────┼─────────────────┼─────────┤
│ registry.example.com/shop    │ debian   │ 84              │ -       │
│ app/node_modules/...         │ node-pkg │ 6               │ -       │
└──────────────────────────────┴──────────┴─────────────────┴─────────┘
```

There are two worlds in one image: the packages of the system, here Debian, and the libraries of your language. They have different sources and different repairs.

### A folder

```bash
trivy fs .
trivy fs --scanners vuln,secret,misconfig ./services/checkout
```

`fs` stands for file system. It reads lock files such as `package-lock.json`, `poetry.lock`, `go.mod` or `pom.xml`. So a developer finds problems before an image exists. By default, `image` and `fs` look for vulnerabilities and secrets. You switch on other scanners by name, and then the list contains only what you name.

### Configuration files

```bash
trivy config ./infrastructure
```

`config` checks Dockerfiles, Kubernetes manifests, Terraform, Helm charts and a few more for risky settings.

### Options for every day

| Option | Effect |
|---|---|
| `--severity HIGH,CRITICAL` | shows only these |
| `--ignore-unfixed` | hides holes without a repaired version |
| `--scanners vuln` | runs only the named checks |
| `--pkg-types os` or `library` | only system packages or only language packages |
| `--format json --output result.json` | writes a file for programs |
| `--exit-code 1` | ends with an error if something was found |
| `--skip-dirs`, `--skip-files` | leaves out paths |
| `--list-all-pkgs` | lists all packages, also the healthy ones |
| `--quiet` | no progress messages |

Every option can also be set with a variable, for example `TRIVY_SEVERITY=HIGH,CRITICAL`. For a team, a file is better. Trivy reads `trivy.yaml` in the current folder:

```yaml
severity: [HIGH, CRITICAL]
scan:
  scanners: [vuln, secret]
  skip-dirs: [testdata]
vulnerability:
  ignore-unfixed: true
```

### The database

At the first run, Trivy downloads its vulnerability database, some tens of megabytes. It is built anew several times a day. Your copy is used for up to a day and then refreshed. For Java there is a second, larger one that recognizes JAR files. Both lie in the cache folder, on Linux `~/.cache/trivy`. `trivy clean --all` empties it.

Your scan happens on your machine. Trivy fetches databases, but it does not upload your code or image.

### Exercise

You want a report for a colleague that contains only repairable critical holes in the libraries of the application, not in the system, as a JSON file. Write the command.

### Solution

```bash
trivy image --scanners vuln --pkg-types library --severity CRITICAL \
  --ignore-unfixed --format json --output app.json \
  registry.example.com/shop:1.4.2
```

`--scanners vuln` also saves time, since the search for secrets reads many files.

### Key points

- `trivy image` scans what you ship, `trivy fs` the lock files in your repository, `trivy config` the settings.
- An image has system packages and language packages, with different repairs.
- Keep the cache between runs and fix the version of Trivy.
- Put the common options into `trivy.yaml`.

### Questions

Question: What is the difference between trivy image and trivy fs?
Answer: Trivy image looks into a built image and finds system packages and the libraries that are really installed. Trivy fs reads a folder, above all lock files, so it works before the build and also sees development packages if asked. I use fs for early feedback and image for the decision about shipping.

Question: Does Trivy send your image to a server?
Answer: No, in the normal mode it analyzes locally and only downloads its databases. There is also a client and server mode, where the matching happens on your own Trivy server. Private data stays in your control in both cases.

Question: Why should the cache folder be kept in a pipeline?
Answer: It contains the vulnerability databases. Without it, each job downloads them again, which is slow and can fail because of limits of the registry. With a kept cache, only a refresh after some hours is needed.

## Reading a report and repairing in groups
The first scan of a normal image shows 200 findings. Nobody can work through them from top to bottom, and nobody has to. This lesson shows how to read the table and why three actions often remove 180 of them.

### The columns

```text
Library   Vulnerability  Severity Status       Installed   Fixed        Title
openssl   CVE-2099-0101  CRITICAL fixed        3.0.11-1    3.0.13-1     ...
libxml2   CVE-2099-0102  HIGH     affected     2.9.14                   ...
perl-base CVE-2099-0103  HIGH     will_not_fix 5.36.0-7                 ...
```

**Severity** comes from the maker of the system if it has judged the hole, and otherwise from the general database. So the same CVE can be HIGH in Debian and MEDIUM in Red Hat. This is not a mistake: the maker knows how the program was built there.

**Status** tells you what is possible:

| Status | Meaning | You |
|---|---|---|
| `fixed` | a repaired version exists | update |
| `affected` | the hole is there, no repair yet | wait, or remove the package |
| `will_not_fix` | the maker will not repair it in this release | judge the risk, or change the base |
| `fix_deferred` | the maker will repair it later | wait |
| `end_of_life` | this release gets no repairs any more | change to a newer release now |

### Severity is not your risk

The severity describes the hole in general, from LOW to CRITICAL, on a scale called **CVSS** from 0 to 10. It does not know your use. A critical hole in a program that is in the image but never started can be harmless. A medium one in your public login can be urgent. A later lesson is about choosing the order. For now: work on CRITICAL and HIGH with a repair first.

### Three actions that remove most findings

**1. Rebuild with a fresh base image.** Most findings of the system come from an old base. Pull it again and build without the old layers:

```bash
docker build --pull --no-cache -t registry.example.com/shop:1.4.3 .
```

`--pull` asks for the newest image with this tag. `--no-cache` makes sure that `apt-get` or `apk` steps really run again.

**2. Take a smaller base.** Software that is not there has no holes.

| Base | Contains | Findings |
|---|---|---|
| `python:3.13` | full Debian with compilers | many |
| `python:3.13-slim` | Debian without extras | fewer |
| Alpine variants | tiny system with musl instead of glibc | few |
| distroless | only the runtime, no shell | very few |

With Alpine, test well, because some libraries behave differently or must be compiled. Distroless has no shell, so searching for errors inside the container is harder. Use a build with several stages: compile in the large image, and copy the result into the small one.

**3. Update direct libraries.** One update of a web framework often lifts ten indirect packages. The next lesson is about this.

### Do not patch inside a running container

If you run `apt-get upgrade` in a container that is running, the change is gone with the next start, and the image in the registry still has the hole. The repair belongs in the Dockerfile and in a new image.

### Work with the JSON form

For questions of your own, use JSON. This program groups the findings by what you have to do:

```python
from collections import Counter

FINDINGS = [
    {"PkgName": "openssl", "Severity": "CRITICAL", "Status": "fixed", "type": "os"},
    {"PkgName": "libssl3", "Severity": "CRITICAL", "Status": "fixed", "type": "os"},
    {"PkgName": "perl", "Severity": "HIGH", "Status": "will_not_fix", "type": "os"},
    {"PkgName": "webkit", "Severity": "HIGH", "Status": "fixed", "type": "library"},
]


def action(finding):
    if finding["Status"] != "fixed":
        return "judge or remove the package"
    if finding["type"] == "os":
        return "rebuild with a new base image"
    return "update the library"


for name, count in Counter(map(action, FINDINGS)).most_common():
    print(count, name)
```

Output:
```text
2 rebuild with a new base image
1 judge or remove the package
1 update the library
```

In the real JSON file, the findings stand under `Results`, one entry for each target, each with a list `Vulnerabilities`. This key is missing if a target has none, so read it with a default value.

### Exercise

An image from `debian:11`-based Python shows 140 findings, 90 of them `end_of_life` or `will_not_fix`. A colleague suggests ignoring everything without a repair. What do you suggest?

### Solution

Do not hide it, change the base. A release at its end gets no repairs any more, so the number will only grow, and new serious holes will never be closed. Move to the slim image of a current Debian release, build again and test. After that, look at what is left with a repair. Ignoring makes sense for single judged cases, but not for a whole outdated system.

### Key points

- Look at severity, status and fixed version together.
- Fresh base, smaller base, updated direct libraries: in this order.
- `end_of_life` means: change the release.
- Repair the Dockerfile and never a running container.

### Questions

Question: Your scan lists 200 problems. What is usually the fastest first step?
Answer: I rebuild with a current base image, because most findings come from system packages that are already repaired there. Then I check whether a smaller base is possible. After that I look at the rest with a fix, critical and high first.

Question: The same CVE is HIGH on one system and LOW on another. Why?
Answer: The makers judge the hole for their own package. It may be compiled without the affected part or protected by other settings. Trivy prefers the judgment of the maker over the general value, since it is closer to the real situation.

Question: What does the status will_not_fix mean for you?
Answer: The maker of the system does not plan a repair for this release, often because the risk is seen as small. I check whether we use the package, remove it if possible or move to a release that has the repair. If the risk is acceptable, I record this decision with a reason.

Question: Why not simply run apt-get upgrade in the running container?
Answer: The change lives only in this one container and is lost when it is replaced. The image stays vulnerable, and nobody can see what is really running. I change the Dockerfile, build a new image, scan it and deploy it.

## Libraries: direct, indirect and lock files
Trivy reports a hole in a package named `tinyparser`. You search your code: you never installed it. Where does it come from, and how do you repair something that you did not choose?

### Direct and indirect

A **direct** dependency is in your list, for example in `package.json`. An **indirect** or transitive one was brought by another package. Usually there are ten times more indirect ones. The **lock file** holds the exact versions of all. Trivy reads this file, because `^4.1.0` in your list does not say what is really installed.

```python
GRAPH = {
    "shop": ["webframe", "mailer"],
    "webframe": ["router", "tinyparser"],
    "mailer": ["templates"],
    "templates": ["tinyparser"],
    "router": [],
    "tinyparser": [],
}


def ways(package, target, path=()):
    path = (*path, package)
    if package == target:
        yield " > ".join(path)
    for child in GRAPH[package]:
        yield from ways(child, target, path)


for way in ways("shop", "tinyparser"):
    print(way)
```

Output:
```text
shop > webframe > tinyparser
shop > mailer > templates > tinyparser
```

There are two ways to `tinyparser`, so updating only `webframe` may not be enough. Trivy shows this tree itself for many lock files with `--dependency-tree`. Your package manager can do it too: `npm explain tinyparser`, `go mod why`, `mvn dependency:tree`.

### How to repair

1. **Refresh the lock file.** Often the allowed range already contains the repaired version: `npm update tinyparser`.
2. **Update the direct package** that brings it.
3. **Force a version** if the maker of the direct package is slow:

| Tool | Place for a forced version |
|---|---|
| npm | `overrides` in `package.json` |
| Yarn | `resolutions` |
| pnpm | `overrides` in its settings |
| Maven | `dependencyManagement` |
| Gradle | `constraints` |
| pip | a direct entry or a constraints file |
| Go | `go get module@version` raises the minimum |

A forced version was not tested by the maker of the direct package. Run your tests, and write a comment with the reason, so that somebody removes it later.

4. **Replace or remove** the direct package if nobody maintains it any more.

### Which file does Trivy need?

| Language | In a folder | In an image |
|---|---|---|
| JavaScript | `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml` | `package.json` files in `node_modules` |
| Python | `poetry.lock`, `uv.lock`, `Pipfile.lock`, `requirements.txt` | metadata of installed packages |
| Java | `pom.xml`, `gradle.lockfile` | JAR, WAR and EAR files |
| Go | `go.mod` | data inside the compiled program |
| Ruby, PHP, Rust, .NET | `Gemfile.lock`, `composer.lock`, `Cargo.lock`, `packages.lock.json` | depends on the language |

There are traps here. A `requirements.txt` with `flask>=3` names no exact version, so Trivy cannot compare it. Use a file with fixed versions, made by a tool such as `pip-compile` or `uv`. And if your image contains only a bundled JavaScript file, the packages inside it are no longer visible. The scan of the image is then empty, and only the scan of the lock file tells the truth. So scan both.

### Development packages

Test tools and compilers are not shipped. Trivy leaves out development packages from JavaScript lock files by default. With `--include-dev-deps` it includes them. They matter less for customers, but they run in your pipeline, where the secrets are.

### Do it regularly

One large update per year is painful, and small weekly ones are boring, which is good. Tools such as Renovate or Dependabot open a pull request for each update, your tests run, and you merge. For security repairs, let these pull requests come at once, and for others once a week. Wait a few days with brand-new versions if they are no security repair, because poisoned releases are often discovered within days.

### Exercise

`npm explain tinyparser` shows that it comes only from `mailer`. The newest `mailer` still needs the vulnerable version 1.2.0. The repaired one is 1.2.3. What do you put into `package.json`, and what do you do next?

### Solution

```json
{
  "overrides": {
    "tinyparser": "1.2.3"
  }
}
```

Run `npm install`, so that the lock file changes, run the tests, above all those for mails, and scan again with `trivy fs .`. A step from 1.2.0 to 1.2.3 should only contain repairs, so the risk is small. Open an issue for the makers of `mailer`, and add a note to remove the entry when they have updated.

### Key points

- Most findings are in indirect packages, so find out which direct one brings them.
- Lock file, direct update, forced version, replacement: in this order.
- Trivy needs exact versions.
- Scan the lock file and the image, because bundled code hides its packages.

### Questions

Question: Trivy reports a package that you never installed. How is this possible, and what do you do?
Answer: It is an indirect dependency, brought by another package. I look at the dependency tree to find the direct package, update it, or force the repaired version with overrides if there is no update. Then I run the tests and scan again.

Question: Why does Trivy need the lock file and not only package.json?
Answer: Package.json contains ranges such as ^4.1.0, and only the lock file says which exact version is installed. It also contains all indirect packages. Without exact versions, a comparison with the vulnerability data is not possible.

Question: The scan of the image is clean, but the scan of the repository shows five holes in JavaScript packages. How can that be?
Answer: The build may bundle all code into one file, so the image has no package information any more, but the code is still in it. Or the five are development packages that are not shipped. I check whether they are part of the bundle, and treat the lock file as the truth.

Question: What are the risks of forcing a version with overrides?
Answer: The direct package was not tested with it, so it can break, above all with a jump to a new major version. The entry can also be forgotten and later hold back a better version. I test, comment the reason and remove it as soon as the direct package has updated.
