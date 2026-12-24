---
title: Permissions, users and groups
level: basic
---

## Owners, groups and permission bits
Many people and services share one Linux machine. The web server must not read the private keys of the database, and one user must not change the files of another. Linux solves this with a simple check on every file: who is asking, and what does this file allow them?

### Three classes and three rights

Every file has an **owner** (a user) and a **group**. The permissions are written for three classes: the owner (`u`), the members of the group (`g`), and all others (`o`). For each class there are three rights: read (`r`), write (`w`) and execute (`x`).

```text
-rw-r----- 1 deploy www-data 1840 Jan 12 09:30 app.conf
```

The first character is the type. Then come three groups of three: `rw-` for the owner `deploy`, `r--` for the group `www-data`, and `---` for others. A dash means that the right is missing.

The kernel checks the classes in order and uses the first that fits. If you are the owner, only the owner bits count, even when the group bits would allow more. Root skips these checks, with one exception: to execute a file, at least one `x` bit must be set.

### Numbers for the bits

Each right has a value: read 4, write 2, execute 1. Add them for each class, and you get three digits.

| Number | Bits | Typical use |
|---|---|---|
| `644` | `rw-r--r--` | normal files that all may read |
| `640` | `rw-r-----` | settings with some secrets, readable by one group |
| `600` | `rw-------` | private keys, password files |
| `755` | `rwxr-xr-x` | programs and public directories |
| `750` | `rwxr-x---` | directories for one group |
| `700` | `rwx------` | private directories |

`chmod` sets the bits, either with a number or with letters. Letters change only what you name: `u+x` adds, `o-r` removes, `g=rw` sets exactly.

```bash
cd "$(mktemp -d)"
touch report.txt
chmod 640 report.txt
stat -c '%A %a' report.txt
chmod u+x,g-r report.txt
stat -c '%A %a' report.txt
chmod 'g=u' report.txt
stat -c '%A %a' report.txt
```

Output:
```text
-rw-r----- 640
-rwx------ 700
-rwxrwx--- 770
```

### Directories are different

On a directory the three letters mean something else, and this is the most asked part.

- **Read** lets you list the names in it.
- **Execute** lets you pass through it and reach things inside by name. It is also called search permission.
- **Write**, together with execute, lets you create, rename and delete entries.

Two results surprise people. You can delete a file that belongs to someone else when you can write to its directory, because deleting changes the directory and not the file. And you need `x` on every directory of a path. If `/srv/app` has no `x` for you, then a file with mode `644` inside it is still out of reach.

`namei -l /srv/app/config/app.conf` prints owner and mode for each step of a path. It is the fastest way to find the step that blocks.

### Changing owner and group

`chown deploy file` changes the owner, `chown deploy:www-data file` changes both, and `chgrp www-data file` changes only the group. `-R` works on a whole tree. Only root may give a file to another user. The owner may change the group, but only to a group they belong to.

For a tree with files and directories you often want `x` on the directories only. `chmod -R u=rwX,g=rX,o= /srv/app` does that: the capital `X` adds execute only to directories and to files that already have an `x` for someone.

### Do not reach for 777

`chmod 777` gives everyone the right to change the file. If it is a script that root runs, every account on the machine can now become root. When something says "Permission denied", ask three questions: which user is the process running as, what do owner, group and mode say on each step of the path, and what is the smallest change that helps? Usually the answer is a group.

### Exercise

The service user `web` must read `/srv/shop/conf/db.ini`. The files belong to `deploy:deploy`, the directories have mode `750` and the file has mode `640`. Others on the machine must not see the file. What do you change?

### Solution

```bash
sudo groupadd shopconf
sudo usermod -aG shopconf web
sudo chgrp shopconf /srv/shop /srv/shop/conf /srv/shop/conf/db.ini
sudo systemctl restart web
```

A group that is made for this purpose gives `web` read access to exactly these files. The modes stay as they are: `750` lets the group pass through both directories, and `640` lets it read the file. The restart matters, because a process gets its groups when it starts.

### Key points

- The kernel uses the first class that fits: owner, then group, then others.
- Read is 4, write is 2 and execute is 1, added up for each class.
- On a directory, `x` means pass through and `w` means create and delete entries.
- Every directory on the path needs `x`, and `namei -l` shows where it is missing.

### Questions

Question: What does mode 750 on a directory allow?
Answer: The owner can list it, pass through it and create or delete entries. Members of the group can list it and pass through it, but not change it. Everyone else can do nothing, and cannot reach any file inside, whatever that file's own mode is.

Question: Can you delete a file that is owned by root and has mode 600?
Answer: Yes, if you have write and execute permission on the directory that holds it and the sticky bit is not set. Deleting removes an entry from the directory, so the directory's permissions decide and not those of the file.

Question: A file shows `rw` for you, but opening it says "Permission denied". What do you check?
Answer: The directories on the path, because each one needs execute permission for me. `namei -l` prints them all. After that I would check access control lists and SELinux or AppArmor, which can refuse access although the mode allows it.

Question: The owner of a file has no read bit, but the group has it, and the owner is in the group. Can the owner read the file?
Answer: No. The kernel stops at the first class that matches, and that is the owner. The group bits are not looked at. The owner can still change the mode with `chmod`.

## umask, special bits and access control lists
Three times three bits cover most cases. The rest needs a few extras: a rule for new files, three special bits, and finer lists for single users.

### umask: the mode of new files

A program that creates a file asks for a mode, usually `666` for files and `777` for directories. The **umask** of the process then removes bits. With the common umask `022`, files become `644` and directories `755`. With `027`, others get nothing.

```bash
cd "$(mktemp -d)"
umask 022
touch public.txt
mkdir public
umask 077
touch private.txt
mkdir private
stat -c '%a %n' public.txt public private.txt private
```

Output:
```text
644 public.txt
755 public
600 private.txt
700 private
```

The umask only removes bits and never adds any. So a new text file is never executable by itself, whatever the umask is. A process hands its umask to its children. For a service, set `UMask=0027` in its systemd unit.

### setuid and setgid

A normal program runs with the rights of the user who starts it. With the **setuid** bit, it runs with the rights of the file's owner. The classic case is `passwd`: you may change your own password, but the file with the passwords belongs to root. So `passwd` belongs to root, has setuid, and checks for itself what you may do.

```text
-rwsr-xr-x 1 root root 64152 passwd
```

The `s` in place of the owner's `x` shows it. In numbers, setuid is a 4 in front: `4755`. A setuid root program with a bug gives an attacker root, so such programs should be few. List them with `find / -xdev -perm -4000 -type f`. Linux ignores setuid on scripts, because it cannot be done safely there.

**setgid** (a 2 in front) on a program works the same way with the group. On a directory it means something more useful: new files in it get the group of the directory, not the group of the person who made them. New subdirectories inherit the bit.

### The sticky bit

Everybody may write to `/tmp`. Without protection, everybody could also delete the files of others there. The **sticky bit** (a 1 in front) on a directory changes that: only the owner of a file, the owner of the directory or root may delete or rename an entry. `ls -ld /tmp` shows `drwxrwxrwt`, and the `t` is the sticky bit.

```bash
cd "$(mktemp -d)"
mkdir shared team
chmod 1777 shared
chmod 2770 team
stat -c '%A %a %n' shared team
```

Output:
```text
drwxrwxrwt 1777 shared
drwxrws--- 2770 team
```

### Access control lists

A file has one owner and one group. What if the group `dev` should write and one auditor should read? An **access control list**, or ACL, adds entries for more users and groups.

```bash
sudo setfacl -m u:audit:r-- /srv/reports/2026.csv
sudo setfacl -m g:finance:rwx /srv/reports
sudo setfacl -d -m g:finance:rwx /srv/reports
getfacl /srv/reports/2026.csv
```

The first line gives the user `audit` read access. The third line sets a **default ACL** on the directory, which new files inside inherit. `getfacl` shows the complete list, and `setfacl -b` removes it. In `ls -l`, a `+` after the mode says that an ACL exists.

An ACL has a **mask**, the upper limit for all entries except those of the owner and of others. When a file has an ACL, the group digits that `ls` shows are this mask. A later `chmod g-w` lowers the mask and so silently weakens the extra entries. If an ACL seems to have no effect, look for `#effective:` in the output of `getfacl`.

Use ACLs with care. They are easy to overlook, and not every backup or copy keeps them. A group that fits the purpose is clearer in most cases.

### Attributes

Some file systems have attributes below the permissions. `sudo chattr +i /etc/resolv.conf` makes a file **immutable**: nobody can change, rename or delete it, not even root, until `chattr -i` removes the flag. `lsattr` shows it. When root gets "Operation not permitted" on a normal file, this is a likely cause.

### Exercise

Five people in the group `design` share `/srv/design`. Each new file must belong to the group and be writable for it, and nobody may delete the files of others. Which mode does the directory get, and what else is needed?

### Solution

```bash
sudo mkdir -p /srv/design
sudo chown root:design /srv/design
sudo chmod 3770 /srv/design
sudo setfacl -d -m g:design:rwX /srv/design
```

`3` is setgid (2) plus sticky (1): new files get the group `design`, and only owners delete their files. The people have umask `022`, which would remove the write bit of the group. The default ACL solves that, because with a default ACL the umask is not used. `X` gives execute only where it makes sense.

### Key points

- umask removes bits from the mode that a program asks for, and it never adds bits.
- setuid runs a program as the file's owner, so every setuid root program is a risk to check.
- setgid on a directory makes new files inherit its group, and sticky lets only owners delete.
- A `+` in `ls -l` means that an ACL exists, and its mask limits the extra entries.

### Questions

Question: What does a umask of 027 do?
Answer: It removes write for the group and all rights for others from new files. A program that asks for 666 gets 640, and one that asks for 777 for a directory gets 750.

Question: Why does the passwd program have the setuid bit?
Answer: It must write to `/etc/shadow`, which only root may change, although a normal user starts it. With setuid it runs with root's rights and checks itself that users change only their own password.

Question: What does the t in the mode of /tmp mean?
Answer: It is the sticky bit. Everyone may create files there, but only the owner of a file, the owner of the directory or root can delete or rename it.

Question: Root cannot delete a file and gets "Operation not permitted". What could be the reason?
Answer: The file may have the immutable attribute, which `lsattr` shows and `chattr -i` removes. Other causes are a security module that forbids it or a container in which root lacks the needed capability. A read-only mount gives a different message.

## User accounts and the files behind them
Every process runs as some user, and every file belongs to one. Some users are people, and most are services: the web server, the database, the mail system. Each service gets its own account, so that a break-in to one does not open the others.

### Names and numbers

The kernel knows only numbers. A user has a **UID**, and a group has a **GID**. Names are for people, and they are looked up in files. Root is the user with UID 0, and the power comes from the number, not from the name. A second account with UID 0 is a second root.

Regular accounts start at 1000 on most systems. Lower numbers are for the system and for services. A service account usually has the shell `/usr/sbin/nologin`, so nobody can log in with it.

```bash
entry='deploy:x:1001:1001:Deploy user:/home/deploy:/bin/bash'
IFS=: read -r name _ uid gid comment home shell <<< "$entry"
echo "name:  $name"
echo "uid:   $uid"
echo "home:  $home"
echo "shell: $shell"
```

Output:
```text
name:  deploy
uid:   1001
home:  /home/deploy
shell: /bin/bash
```

This is a line from `/etc/passwd`, split at its colons. Every local user has one: name, password field, UID, primary GID, comment, home and shell. Everyone may read this file. The `x` says that the password is stored elsewhere.

- `/etc/shadow` holds the password **hashes** and the rules for expiry. Only root can read it. A hash is the result of a one-way function, so the password itself is stored nowhere. A `!` or `*` in the field means that no password works.
- `/etc/group` holds the groups and their extra members.

Do not edit these files by hand. The tools take a lock and check the format. Companies often keep accounts in a central directory. `getent passwd sam` asks all sources, the local file and the directory, so use it and not `grep`.

### Creating and changing accounts

```bash
sudo useradd --create-home --shell /bin/bash sam
sudo passwd sam
sudo usermod -aG adm,docker sam
sudo useradd --system --shell /usr/sbin/nologin orders
sudo usermod --lock sam
sudo userdel --remove sam
```

The first two lines make a person's account and set a password. The third adds the user to groups. The fourth makes a service account without a login. `--lock` puts a `!` before the hash so that the password stops working. Logins with an SSH key often still work, so to block a person completely, also set `usermod --expiredate 1`. Debian also offers `adduser`, which asks questions and does more by itself.

> `usermod -G docker sam` without `-a` **replaces** the list of extra groups. People have lost their sudo rights this way. Always write `-aG`.

### Primary and extra groups

Each user has one **primary group**, which new files get, and any number of extra groups. `id sam` shows all of them. A session receives its groups at login. After `usermod -aG`, an open session does not know the new group. Log out and in, or start a shell with `newgrp docker`. For a service, restart it.

Be careful with powerful groups. Members of `docker` can start a container that mounts the whole disk as root, so that group is as strong as root.

### Password rules

`chage -l sam` shows when a password expires, and `chage -M 90 sam` sets a limit of 90 days. Many teams no longer force regular changes. They prefer long passwords, a second factor and SSH keys. `passwd -S sam` shows whether an account is locked (`L`) or has a usable password (`P`).

Login itself is handled by **PAM**, a set of modules that programs such as `login`, `sshd` and `sudo` ask. The files in `/etc/pam.d` say which checks run. A mistake there can lock everybody out, so keep a root session open when you change them.

### Exercise

A colleague leaves the company today. Their account `sam` has SSH keys, scheduled jobs and running processes. Which steps do you take?

### Solution

```bash
sudo usermod --lock --expiredate 1 sam
sudo crontab -u sam -r
sudo pkill -KILL -u sam
sudo mv /home/sam/.ssh/authorized_keys /root/sam-keys.old
sudo find / -xdev -user sam -print > /root/sam-files.txt
```

First stop new logins, then remove scheduled jobs and end what is running. The list of files shows what must get a new owner. Delete the account later. If you delete it at once, its UID may be given to a new person, who then owns all the old files. Also change shared passwords and keys that the person knew.

### Key points

- The kernel knows users by number, and UID 0 is root whatever its name is.
- `/etc/passwd` is readable by all, and the password hashes are in `/etc/shadow`.
- `usermod -aG` adds a group, and without `-a` the old extra groups are lost.
- Group changes reach only new sessions and restarted services.

### Questions

Question: What is the difference between /etc/passwd and /etc/shadow?
Answer: `/etc/passwd` holds name, UID, GID, home and shell and must be readable by all, because many programs translate numbers to names. `/etc/shadow` holds the password hashes and expiry data, and only root can read it, so that nobody can try to guess the hashes offline.

Question: You added a user to the docker group, but docker still says permission denied. Why?
Answer: The groups of a session are fixed at login, so the open session does not have the new group. After a new login, or with `newgrp docker`, it works. `id` without a name shows the groups of the current session.

Question: Why does each service get its own user?
Answer: It limits damage. A web server that is taken over can then read and change only what its account may touch, not the files of the database or of other services. It also makes file ownership, process lists and logs clearer.

Question: What happens to the files of a user after `userdel`?
Answer: Files outside the removed home directory stay and show only the old number as their owner. If a new account later gets the same UID, it owns those files. So find and reassign them before you delete the account.

## Using sudo to give limited root rights
Administration needs root, but sharing the root password is a bad idea. Nobody can tell who did what, everybody has full power all day, and the password must change when one person leaves. `sudo` solves this. It runs one command as another user, usually root, after checking a list of rules, and it writes a log line with your name.

### Daily use

```bash
sudo systemctl restart nginx
sudo -u postgres psql
sudo -i
sudo -l
```

The first line runs one command as root and asks for **your** password, not root's. The second runs a command as the user `postgres`. `sudo -i` opens a root shell with root's environment. Leave it soon, because in it every typing error has full power. `sudo -l` lists what you may do.

After a correct password, `sudo` remembers you for some minutes in that terminal. `sudo -k` ends this at once.

`su - sam` is the older tool. It switches to another user and asks for that user's password. Several distributions lock the root password, so that `sudo` is the only way in.

### The redirection trap

This command fails with "Permission denied":

```bash
sudo echo "127.0.0.2 test" >> /etc/hosts
```

Your own shell opens `/etc/hosts` for writing before `sudo` even starts, and your shell is not root. Only `echo` would have run as root. The usual way out is `tee`, a program that writes its input to a file:

```bash
echo "127.0.0.2 test" | sudo tee -a /etc/hosts > /dev/null
```

`-a` appends. Without it, `tee` replaces the content. The same problem appears with `sudo cd /root`, because `cd` is a shell builtin and cannot change your shell's directory through another process.

### Writing rules

The rules are in `/etc/sudoers` and in files in `/etc/sudoers.d`. Always edit them with `visudo`, which checks the syntax before it saves. A broken file makes `sudo` refuse everything.

```text
# /etc/sudoers.d/deploy     edit with: sudo visudo -f /etc/sudoers.d/deploy
%sudo    ALL=(ALL:ALL) ALL
%deploy  ALL=(root) NOPASSWD: /usr/bin/systemctl restart shop.service
backup   db1=(postgres) /usr/bin/pg_dump
```

Read a rule from left to right: who, on which machines, as which user, which commands. A name with `%` is a group. The first rule gives the group `sudo` everything, and on Red Hat systems this group is named `wheel`. The second lets the group `deploy` restart exactly one service without a password. The third lets `backup` run one program as `postgres` on the machine `db1`.

When several rules match, the **last** one wins. Files in `sudoers.d` whose names contain a dot or end in `~` are ignored, so do not name yours `deploy.conf`.

### Narrow rules that are not narrow

A rule looks tight and may still give away everything. If a user may run `vim`, `less`, `find` or `tar` as root, they can start a shell from inside it, and that shell is root. The same is true for a script that the user can edit. Some rules to live by:

- Name the full path and the full arguments. `/usr/bin/systemctl restart shop.service` is fine, and `/usr/bin/systemctl *` is not.
- Never allow a program that lives in a directory the user can write to.
- For editing one file, allow `sudoedit /etc/shop/shop.conf`. The user edits a copy with their own rights, and `sudo` writes it back.
- Do not try to allow everything except some commands. The user can copy a forbidden program to another name.

### Capabilities, a finer tool

Root's power is made of about forty separate rights, called **capabilities**. A web server needs only one of them to open port 443: `CAP_NET_BIND_SERVICE`. You can give a program just that, with `setcap` on the file or with `AmbientCapabilities=` in a systemd unit. Then the service never runs as root at all.

### Logs

`sudo` writes who ran what, from which terminal and directory. Find it with `journalctl _COMM=sudo`, or in `/var/log/auth.log` on Debian and `/var/log/secure` on Red Hat. A root shell opened with `sudo -i` shows up as one line, and the commands inside it do not. That is one more reason to run single commands.

### Key points

- `sudo` asks for your own password, checks rules, runs one command and logs it.
- Redirections are done by your shell and not by `sudo`, so use `sudo tee`.
- Edit rules only with `visudo`, because a syntax error blocks all use of `sudo`.
- A right to run an editor, a pager or `find` as root is a right to be root.

### Questions

Question: Why is sudo better than sharing the root password?
Answer: People use their own password, so nothing is shared and nobody has to be told when a person leaves. Rules can limit each group to certain commands, and every use is logged with a name.

Question: Why does `sudo echo x >> /etc/hosts` fail?
Answer: The shell of the normal user opens the file for the redirection before sudo starts, and that user may not write to it. `echo x | sudo tee -a /etc/hosts` works, because tee opens the file and runs as root.

Question: A user may run only `/usr/bin/less /var/log/syslog` through sudo. Is this safe?
Answer: Not by itself. `less` can start a shell and open other files, and both run as root. A safer way is to give the user read access through a group such as `adm`, or to use the NOEXEC tag and `LESSSECURE`, and to prefer tools that cannot start other programs.

Question: What would you do if a syntax error in sudoers locked everyone out of sudo?
Answer: Use another way to root: an open root shell, the root password with `su`, `pkexec` where it is allowed, or the console in rescue mode. Then fix the file with `visudo`. To avoid it, always edit with `visudo` and keep a root session open while testing.
