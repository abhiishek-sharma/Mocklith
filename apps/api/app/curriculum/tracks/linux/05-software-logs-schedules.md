---
title: Software, logs and schedules
level: intermediate
---

## Installing and updating packages
You could download a program, compile it and copy it to the disk. After fifty programs nobody would know which files belong to what, which versions are installed, or which need a security fix. A **package manager** keeps these books. It installs programs with everything they need, checks where they came from, updates them and removes them again.

### Packages, dependencies and repositories

A **package** is an archive with files, a version, a list of other packages it needs, and scripts that run at installation. A **repository** is a server with many packages and a signed list of them. The package manager compares signatures with keys that are stored on your machine, so nobody can change a package on the way.

There are two layers. The low-level tool handles one package file: `dpkg` on Debian and `rpm` on Red Hat. The high-level tool, `apt` or `dnf`, finds packages in repositories and solves dependencies. You use the high-level tool nearly always.

| Task | Debian, Ubuntu | Red Hat family |
|---|---|---|
| Refresh the lists | `apt update` | done by itself, or `dnf makecache` |
| Install | `apt install nginx` | `dnf install nginx` |
| Update everything | `apt upgrade` | `dnf upgrade` |
| Remove | `apt remove nginx` | `dnf remove nginx` |
| Remove with settings | `apt purge nginx` | no exact match, changed files stay as `.rpmsave` |
| Search | `apt search word` | `dnf search word` |
| Details | `apt show nginx` | `dnf info nginx` |
| Files of a package | `dpkg -L nginx` | `rpm -ql nginx` |
| Which package owns a file | `dpkg -S /usr/sbin/nginx` | `rpm -qf /usr/sbin/nginx` |
| Which package has a missing file | `apt-file search name` | `dnf provides '*/name'` |
| Drop unused dependencies | `apt autoremove` | `dnf autoremove` |
| History | `/var/log/apt/history.log` | `dnf history` |

`apt update` only downloads new lists. It installs nothing. `apt upgrade` installs new versions and never removes a package, while `apt full-upgrade` may remove some to solve a conflict.

In scripts, use `apt-get`, because the output of `apt` is meant for people. `DEBIAN_FRONTEND=noninteractive apt-get install -y nginx` runs without questions.

### Settings during updates

When you changed a settings file and the new package brings another version, the manager must not overwrite your work. Debian asks, and may leave the new one as `.dpkg-dist`. Red Hat keeps yours and writes the new one as `.rpmnew`. Look for such files after a large update: `find /etc -name '*.dpkg-dist' -o -name '*.rpmnew'`. Compare them, because an old setting may not work with the new version.

### Holding a version

A database should not jump to a new major version by accident. `sudo apt-mark hold postgresql-16` keeps a package where it is. On Red Hat, the `versionlock` plugin of `dnf` does the same. Write down why and until when, because a held package also gets no security fixes.

To install an exact version, use `apt install nginx=1.24.0-2ubuntu7`. `apt list -a nginx` and `dnf --showduplicates list nginx` show what is available.

### Other repositories

A vendor may offer newer versions in its own repository. You add a file in `/etc/apt/sources.list.d` or `/etc/yum.repos.d` and the vendor's key. Think before you do this. Packages run their scripts as root, so you give that vendor root on your machine. On Debian, bind the key to that one repository with `signed-by`, so that it cannot vouch for others.

Avoid mixing versions of a distribution, and avoid `curl ... | sudo bash` from pages you do not know. Software from language tools, such as `pip` or `npm`, belongs in the project's own folder and not into the system. The system's Python belongs to the distribution.

### Security updates

Most break-ins use holes for which a fix was already available. So install security updates soon and regularly. `unattended-upgrades` on Debian and `dnf-automatic` on Red Hat do it alone. Two things to know:

- A running process keeps using the old code until it restarts. `needrestart` on Debian and `dnf needs-restarting` list the services concerned.
- A new kernel is used only after a reboot. On Ubuntu the file `/var/run/reboot-required` shows that one is waiting.

Test updates on one machine before all others, and reboot in small groups.

### Exercise

`curl` is broken after someone copied files around by hand. Find out which package `/usr/bin/curl` belongs to, check whether its files were changed, and repair it. Give the commands for both families.

### Solution

```bash
# Debian, Ubuntu
dpkg -S /usr/bin/curl
dpkg --verify curl
sudo apt-get install --reinstall curl

# Red Hat family
rpm -qf /usr/bin/curl
rpm -V curl
sudo dnf reinstall curl
```

The verify commands compare the files on disk with the checksums in the package database and print only the differences. No output means that nothing was changed.

### Key points

- `apt update` refreshes the lists, and `apt upgrade` installs new versions.
- `dpkg -S` and `rpm -qf` tell which package a file belongs to.
- Adding a repository gives its owner root on your machine, so add few.
- After updates, restart the services that still run old code, and reboot for a new kernel.

### Questions

Question: What is the difference between `apt update` and `apt upgrade`?
Answer: `update` downloads the current lists of packages from the repositories and changes no software. `upgrade` installs newer versions of what is already installed, based on those lists. Without an update first, upgrade works with old information.

Question: What is the difference between apt and dpkg?
Answer: dpkg installs, removes and inspects single package files and does not fetch anything. apt works with repositories, finds dependencies and calls dpkg for the installation. rpm and dnf have the same relation.

Question: You installed a security fix for OpenSSL. Is the server safe now?
Answer: Not yet. Processes that were already running still have the old library in memory. They must be restarted, and tools like `needrestart` or `dnf needs-restarting` list them. A reboot is the sure way.

Question: Why is it a bad idea to run `sudo pip install` on a server?
Answer: It writes into places that the distribution's package manager controls, so it can replace libraries that system tools need, and nobody can update or remove it cleanly. A virtual environment for the project keeps the two apart.

## Logs with the journal and text files
When something went wrong at three in the morning, the log is your only witness. On a modern system there are two places to look: the **journal** of systemd, and text files in `/var/log`.

### The journal

`systemd-journald` collects what services print, what programs send to the system log, and the messages of the kernel. It stores them with fields such as unit, PID, user and priority. You read them with `journalctl`.

```bash
journalctl -u shop --since "1 hour ago"
journalctl -u shop -f
journalctl -u shop -e
journalctl -p err -b
journalctl -k -b -1
journalctl --since "2026-01-12 02:50" --until "2026-01-12 03:10"
journalctl _UID=1001 -o short-iso --no-pager
```

- `-u` chooses a unit, `-f` follows new lines, and `-e` jumps to the end.
- `-b` means since the last boot, and `-b -1` means the boot before it. `journalctl --list-boots` shows which exist.
- `-p err` shows errors and worse.
- `-k` shows only kernel messages. `dmesg -T` shows the current ones too, straight from memory.
- `-o json` gives all fields for programs, and `-o cat` only the text.
- `-g word` searches in the message.

The options combine. "Errors of the shop in the last boot" is `journalctl -u shop -b -1 -p err`.

A normal user sees only their own messages. Members of the groups `adm` or `systemd-journal` see all.

### Priorities

| Number | Name | Meaning |
|---|---|---|
| 0 | `emerg` | the system cannot be used |
| 1 | `alert` | act at once |
| 2 | `crit` | critical fault |
| 3 | `err` | error |
| 4 | `warning` | warning |
| 5 | `notice` | normal but important |
| 6 | `info` | information |
| 7 | `debug` | details for a search |

A lower number is worse. `-p warning` shows 4 and everything below it in number. `logger -p user.warning -t backup "disk almost full"` writes a message from a script.

### Is the journal kept?

If the directory `/var/log/journal` exists, the journal survives a reboot. If not, it lives in `/run/log/journal`, in memory, and is lost. On a server you want it kept, so set `Storage=persistent` in `/etc/systemd/journald.conf`. `SystemMaxUse=1G` sets an upper limit. `journalctl --disk-usage` shows the size, and `journalctl --vacuum-size=500M` or `--vacuum-time=30d` removes old parts.

journald also limits how fast one service may write. "Suppressed 5000 messages" means that lines were dropped. That is a sign that the service logs far too much.

### Text files in /var/log

Many programs write their own files, and on many systems the service `rsyslog` writes the classic ones.

| File | Content |
|---|---|
| `syslog` (Debian), `messages` (Red Hat) | general messages |
| `auth.log` (Debian), `secure` (Red Hat) | logins, `sudo`, SSH |
| `kern.log` | the kernel, on Debian |
| `nginx/access.log`, `nginx/error.log` | the web server |
| `apt/history.log`, `dnf.log` | installed packages |
| `wtmp`, `btmp` | logins and failed logins, binary: read with `last` and `lastb` |

### Rotation

A log that only grows fills the disk one day. `logrotate` runs once a day. It renames files, compresses old ones and deletes the oldest.

```text
# /etc/logrotate.d/shop
/var/log/shop/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0640 shop adm
    postrotate
        systemctl kill -s HUP shop.service
    endscript
}
```

This keeps 14 days. The problem is the open file: the program still writes to the renamed file, because it holds the inode and not the name. So `postrotate` tells it to open its log again. If a program cannot do that, use `copytruncate`: it copies the content and then empties the original file. A few lines can get lost between the two steps. `logrotate -d /etc/logrotate.d/shop` shows what would happen, and `-f` forces a run.

### Reading logs with a plan

1. Fix the time. When did it start? Look at the minutes before, not only at the error itself.
2. Look at the service: `journalctl -u name --since ...`.
3. Look at the kernel at the same time: memory, disk and network faults show up there.
4. Ask what changed: packages, settings, deployments.
5. Search for the **first** error. Later ones are often only its results.

With more than a few servers, send logs to a central place. You can then search all at once, and an attacker who takes over one machine cannot erase its traces there. Programs help by writing one line per event, best as JSON, with a time, a level and an id for the request. Never log passwords or tokens.

### Key points

- `journalctl -u name -b -p err` combines unit, boot and priority.
- The journal survives a reboot only when it is stored in `/var/log/journal`.
- After rotation a program must open its log again, or it goes on writing to the renamed file.
- Search for the first error and for changes just before it.

### Questions

Question: How do you see why a server rebooted last night?
Answer: `last -x` shows shutdowns and reboots, and `journalctl -b -1 -e` shows the end of the previous boot. If the log ends with an orderly shutdown, someone or something asked for it, and nearby `sudo` lines show who. If it stops in the middle, I think of power, hardware or a kernel crash.

Question: Why does a service go on writing into `app.log.1` after rotation?
Answer: It keeps the file open, and renaming does not change the inode it writes to. It has to open the file again, for example on a signal sent in `postrotate`. `copytruncate` is the way out for programs that cannot do this.

Question: `journalctl -b -1` says there is no such boot. Why?
Answer: The journal is stored only in memory, so everything before the last boot is lost. Creating persistent storage with `Storage=persistent` in `journald.conf`, or the directory `/var/log/journal`, fixes it for the future.

## Scheduled jobs and correct time
Backups at night, a report on Monday, a cleanup each hour: a server does many things by the clock. Linux has two tools for it, **cron** and systemd **timers**. Both need the clock of the machine to be right.

### cron

Each user has a table, the **crontab**. `crontab -e` edits yours, `crontab -l` prints it, and `sudo crontab -u shop -l` shows that of another user.

```text
# minute hour day-of-month month day-of-week command
15 2 * * *     /srv/shop/bin/backup.sh >> /var/log/shop/backup.log 2>&1
*/10 * * * *   /srv/shop/bin/sync.sh
0 7 * * 1-5    /srv/shop/bin/report.sh
0 0 1 * *      /srv/shop/bin/invoice.sh
```

Five fields say when, and the rest is the command. The lines mean: every night at 2:15, every ten minutes, at 7:00 from Monday to Friday, and at midnight on the first of each month. `*` means every, `*/10` means every tenth, `1-5` is a range and `1,15` is a list. Day of week 0 and 7 are both Sunday. If you restrict day of month **and** day of week, cron runs when **either** fits.

System jobs live in `/etc/crontab` and `/etc/cron.d`, where a sixth field names the user. Scripts in `/etc/cron.daily` and its sisters run once per period.

What goes wrong with cron, in order of frequency:

- The environment is small. `PATH` is short, and your profile is not read. Use full paths.
- Output is sent by local mail to the user, which nobody reads. Send it to a file or the journal.
- `%` means a line break in a crontab. Write `\%`, for example in `date +\%F`.
- A job still runs when the next one starts. `flock -n /run/lock/sync.lock command` skips the second one.
- The machine was off at that time. Cron does not make up for it.

### Timers

A timer is a unit that starts a service. You write two files.

```ini
# /etc/systemd/system/backup.service
[Unit]
Description=Nightly backup

[Service]
Type=oneshot
User=backup
ExecStart=/srv/shop/bin/backup.sh
```

```ini
# /etc/systemd/system/backup.timer
[Unit]
Description=Run the backup every night

[Timer]
OnCalendar=*-*-* 02:15:00
Persistent=true
RandomizedDelaySec=10m

[Install]
WantedBy=timers.target
```

Enable the **timer**, not the service: `sudo systemctl enable --now backup.timer`. `systemctl list-timers` shows the last and next run. `systemd-analyze calendar "Mon..Fri 07:00"` explains an expression and prints the next date.

`Persistent=true` runs a missed job after the next start. `RandomizedDelaySec` spreads the load when many machines have the same timer. `OnBootSec=5min` and `OnUnitActiveSec=1h` count from an event and not from the clock.

| Question | cron | Timer |
|---|---|---|
| Setup | one line | two files |
| Log | you must arrange it | journal, per unit |
| Missed run | lost | made up with `Persistent` |
| Overlap | possible, use `flock` | the service is not started twice |
| Limits, user, sandbox | by hand | as in any unit |

Cron is fine for a simple job. For anything that you must watch, a timer is better: `systemctl status backup` shows whether the last run worked.

For a single run later there is `at 23:00`, or `systemd-run --on-active=2h command`.

### Time and time zones

The kernel counts seconds since the start of 1970 in UTC. The **time zone** only matters when a time is shown. `timedatectl` shows both, and `sudo timedatectl set-timezone UTC` sets the zone. Servers are best kept in UTC: logs from different places then fit together, and there is no hour that exists twice or not at all when summer time changes. A job at 2:30 local time can be skipped or run twice on such a day.

Clocks drift. A service that speaks **NTP**, such as `chrony` or `systemd-timesyncd`, corrects them in small steps. `chronyc tracking` shows the difference. A wrong clock causes strange faults: certificates count as not yet valid, logins with one-time codes fail, and distributed databases get the order of events wrong.

### Exercise

Write a crontab line that runs `/srv/clean.sh` every 15 minutes between 8:00 and 17:59 from Monday to Friday, never twice at the same time, with its output in the journal.

### Solution

```text
*/15 8-17 * * 1-5 flock -n /run/lock/clean /srv/clean.sh 2>&1 | logger -t clean
```

`8-17` includes the whole hour that starts at 17:00. `flock -n` gives up at once if another run holds the lock. `logger` sends the output to the system log with the tag `clean`, so `journalctl -t clean` shows it. The user must be allowed to write the lock file.

### Key points

- The crontab fields are minute, hour, day of month, month and day of week.
- Cron jobs have a small environment, so use full paths and save the output.
- Timers log to the journal, can make up missed runs and do not overlap.
- Keep servers in UTC and the clock in step with NTP.

### Questions

Question: What does `30 4 * * 0` mean in a crontab?
Answer: At 4:30 every Sunday. The fields are minute, hour, day of month, month and day of week, and 0 stands for Sunday, as does 7.

Question: How do you stop a cron job from running twice at the same time?
Answer: Wrap it in `flock -n lockfile command`. The kernel holds the lock as long as the process lives and frees it even after a crash, so there are no stale locks. A systemd timer avoids the problem, because a running service is not started again.

Question: When would you use a systemd timer instead of cron?
Answer: When I need logs per job, a clear success or failure state, missed runs made up after downtime, dependencies, or limits and a sandbox. Cron is enough for small jobs, and it exists nearly everywhere.

Question: Why should servers run in UTC?
Answer: Logs from several machines and places can be compared directly, and there are no jumps with summer time, when an hour is missing or appears twice. Local time is a matter of display for the user.
