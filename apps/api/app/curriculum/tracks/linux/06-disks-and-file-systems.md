---
title: Disks, file systems and backups
level: intermediate
---

## Disks, partitions and mounting
A new disk is only a long row of numbered blocks. Before you can store files on it, three things must happen: it is divided into partitions, a file system is written into one, and that file system is attached to the tree. Knowing these layers tells you where to look when space is missing.

### Block devices

The kernel shows a disk as a file in `/dev`.

| Name | Device |
|---|---|
| `/dev/sda`, `/dev/sdb` | SATA, SAS and USB disks |
| `/dev/nvme0n1` | the first NVMe disk |
| `/dev/vda`, `/dev/xvda` | disks of virtual machines |
| `/dev/sda1`, `/dev/nvme0n1p1` | the first partition on them |
| `/dev/mapper/...`, `/dev/md0` | layers made by software, such as LVM or RAID |

`lsblk -f` is the best first command. It draws the tree of disks and partitions with file system, label, UUID and mount point.

```text
NAME          FSTYPE      LABEL UUID        MOUNTPOINTS
nvme0n1
|-nvme0n1p1   vfat              3C1A-90B2   /boot/efi
|-nvme0n1p2   ext4              8d1f...     /
nvme1n1
```

The second disk is empty. The names can change after a reboot or a hardware change, so never use `/dev/sdb1` in a permanent setting. Use the **UUID**, an id that is stored in the file system.

### Partitions

A **partition** is a section of a disk. The table that lists them is **GPT** on current systems. The older **MBR** format ends at 2 TiB and has only four primary partitions. `sudo parted -l` prints the tables. For a data disk with one purpose, you can also put the file system directly on the disk without a partition, which makes later growth simpler. A partition has the advantage that everyone sees that the disk is in use.

### From empty disk to directory

```bash
sudo parted --script /dev/nvme1n1 mklabel gpt mkpart data ext4 1MiB 100%
sudo mkfs.ext4 -L data /dev/nvme1n1p1
sudo mkdir -p /srv/data
sudo mount /dev/nvme1n1p1 /srv/data
findmnt /srv/data
```

The first line writes a partition table and one partition over the whole disk. `mkfs` writes an empty file system and **destroys what was there**, so check the name with `lsblk` twice. **Mounting** attaches the file system to a directory. What was in that directory before is hidden, not deleted, until you unmount.

`findmnt` shows all mounts with their options. `umount /srv/data` detaches it. "target is busy" means that a process has a file open there or stands in the directory. `sudo lsof +f -- /srv/data` or `fuser -vm /srv/data` names it.

### /etc/fstab

A mount by hand is gone after a reboot. The file `/etc/fstab` lists what is mounted at boot:

```text
# what          where      type  options          dump pass
UUID=8d1f0c3e...  /          ext4  defaults         0    1
UUID=b7e2f4d9...  /srv/data  ext4  defaults,nofail  0    2
```

The UUIDs are cut short here, and in the file you write them in full. The last field is the order of the file system check at boot: 1 for the root, 2 for others and 0 for none. `blkid` prints the UUID.

Useful options:

- `nofail` lets the system boot even when the disk is missing. Without it, a missing data disk ends in emergency mode, and a remote server is out of reach.
- `ro` mounts read-only.
- `noexec`, `nosuid` and `nodev` forbid programs, setuid bits and device files. They fit places where users upload files.
- `noatime` does not record reads, which saves some writes.

After every edit, test before you reboot: `sudo findmnt --verify`, then `sudo systemctl daemon-reload` and `sudo mount -a`. The last command mounts everything in the file that is not mounted yet.

### Special mounts

A **bind mount** shows a directory a second time in another place: `mount --bind /srv/data/web /var/www`. **tmpfs** is a file system in memory: fast, limited in size and gone after a reboot. `/run` is one. Containers use both.

### Exercise

You added this line to `/etc/fstab` for a USB backup disk, and the server no longer boots without the disk: `/dev/sdb1 /backup ext4 defaults 0 2`. Name both problems and write a better line.

### Solution

The device name can belong to another disk after a restart, and without `nofail` the boot waits for the disk and then stops in emergency mode.

```text
UUID=5a0c7e1f-3b2d-4e6f-9a8b-1c2d3e4f5a6b /backup ext4 noauto,nofail,noexec 0 0
```

`noauto` leaves the mounting to the backup script, so the backup is not reachable all the time. That also protects it when someone deletes files on the server.

### Key points

- Disk, partition, file system and mount are four layers, and `lsblk -f` shows them all.
- Use the UUID in `/etc/fstab`, because device names can change.
- `nofail` keeps a missing data disk from stopping the boot.
- Test with `findmnt --verify` and `mount -a` before you reboot.

### Questions

Question: Which steps bring a new disk into use?
Answer: Find it with `lsblk`, optionally create a partition table and a partition, write a file system with `mkfs`, create a mount point and mount it. Then add a line with its UUID to `/etc/fstab` and test it with `mount -a`.

Question: Why use a UUID in fstab and not /dev/sdb1?
Answer: Device names follow the order in which the kernel finds the disks, and that can change. The UUID is stored in the file system itself, so it always names the same one.

Question: `umount` says "target is busy". What do you do?
Answer: Find the process with `lsof +f -- /mountpoint` or `fuser -vm /mountpoint` and end it properly. Often it is just a shell whose current directory is there. `umount -l` hides the problem, because the file system stays in use until the last process closes it.

## How file systems keep data safe
A **file system** turns numbered blocks into files with names. Several exist, and an administrator should know what they do differently, and what happens when the power fails in the middle of a write.

### What is inside

An ext4 file system is laid out roughly like this:

- The **superblock** holds the size, the block size and the state. Copies are spread over the disk.
- **Inodes** describe the files, as you saw in the first chapter. ext4 creates a fixed number of them with `mkfs`.
- **Data blocks**, usually 4 KiB each, hold content. An **extent** describes a run of neighboring blocks, so a large file needs few entries.
- A **journal** records changes before they are made.

A file of one byte uses one whole block. That is why `du` and `ls -l` disagree.

```bash
cd "$(mktemp -d)"
printf 'x' > tiny
truncate -s 1M sparse
stat -c '%n has size %s' tiny sparse
du -k --apparent-size sparse | cut -f1
du -k sparse | cut -f1
```

Output:
```text
tiny has size 1
sparse has size 1048576
1024
0
```

`truncate` created a **sparse file**: it claims one mebibyte, but no block was ever written, so it uses none. Images of virtual machines are often sparse. A copy with a simple tool can blow them up to full size.

### Running out of inodes

With millions of tiny files, a file system can run out of inodes while plenty of space is left. The message is the same: "No space left on device". `df -i` shows it. On ext4 the number is fixed, so the cure is to delete files or to create a new file system with more inodes. XFS creates inodes when it needs them.

### The journal

Appending to a file changes several places: the data, the inode and the map of free blocks. If the power fails between these steps, they do not fit together. A **journaling** file system first writes the planned change to its journal, then does it. After a crash it reads the journal and finishes or drops the change. That takes seconds, where a full check of a large disk took hours.

The journal protects the **structure**. It does not promise that your last data arrived. A `write` goes into memory first, and the kernel saves it some seconds later. A program that must be sure calls `fsync`, which waits until the disk has the data. Databases do this at each commit. On the command line, `sync` writes out everything.

### Which one to use

| File system | Strengths | Limits |
|---|---|---|
| ext4 | reliable, well known, grows and shrinks | fixed number of inodes |
| XFS | large files, many parallel writers, default on Red Hat | cannot shrink |
| Btrfs | snapshots, checksums, several disks | needs more knowledge to operate |
| ZFS | snapshots, checksums, strong tools | not part of the Linux kernel |
| tmpfs | in memory | lost at reboot |
| vfat, exFAT | readable everywhere | no Unix permissions |

For a normal server, take the default of your distribution. Choose Btrfs or ZFS when you want **snapshots**, which freeze a state in an instant, or **checksums**, which find data that changed silently on the disk.

### Checking and repairing

`fsck` checks and repairs a file system. **Never run it on a mounted file system**, since both would write at the same time and destroy it. For the root file system, boot into rescue mode, or let the check run at boot. For XFS the tool is `xfs_repair`.

When ext4 finds a fault while running, it often switches to read-only. The kernel log then says "Remounting filesystem read-only". Do not just mount it writable again. Save the data, look for disk faults with `smartctl -a /dev/sda` and in `journalctl -k`, and repair the file system when it is unmounted.

### Freed space and SSDs

An SSD must know which blocks are no longer used. `fstrim -av` tells it, and most distributions run it weekly with `fstrim.timer`.

ext4 also reserves 5 percent of its blocks for root, so that the system can still work when users fill the disk. On a data disk of many terabytes that is a lot. `sudo tune2fs -m 1 /dev/sdb1` lowers it to one percent. That is why `df` can show 100% although "used" is smaller than "size".

### Key points

- A file system keeps a superblock, inodes, data blocks and, in most cases, a journal.
- The journal protects the structure after a crash, and only `fsync` makes sure that data is on the disk.
- "No space left" can also mean that the inodes are used up, which `df -i` shows.
- Never run `fsck` on a mounted file system.

### Questions

Question: What does a journal in a file system do?
Answer: Before a change to the structure, the file system writes what it plans to do to the journal. After a crash it replays or drops the unfinished steps, so the structure is consistent within seconds. It does not guarantee that the latest file content was saved.

Question: What is the difference between ext4 and XFS for an administrator?
Answer: Both are solid. XFS handles very large file systems and parallel writes well and creates inodes as needed, but cannot be made smaller. ext4 can shrink while unmounted, and its number of inodes is fixed at creation.

Question: A file system is suddenly read-only. What do you do?
Answer: Read the kernel log for the first error, because ext4 switches to read-only when it finds damage. Save the important data, check the disk with SMART tools, and run `fsck` only after unmounting or from rescue mode. Mounting it writable again without a check risks more damage.

Question: An application says that it saved a file, the server lost power, and the file is empty. How can that be?
Answer: The write went only to the page cache in memory, and the kernel had not written it to the disk yet. The application has to call `fsync` on the file, and for a new or renamed file also on the directory, before it reports success.

## Flexible volumes with LVM and growing disks
You gave `/var` a partition of 20 GB, and it is full. The next partition starts right behind it, so it cannot grow. The **Logical Volume Manager**, LVM, puts a layer between disks and file systems so that sizes can change later, while the server runs.

### Three terms

- A **physical volume** (PV) is a disk or partition that LVM may use.
- A **volume group** (VG) is a pool made of one or more physical volumes.
- A **logical volume** (LV) is a slice of the pool. It looks like a partition, and a file system goes on it.

```text
/dev/sdb   /dev/sdc            physical volumes
     \       /
      vg_data                  volume group: one pool of space
     /       \
 lv_www    lv_db               logical volumes
   |          |
 ext4        XFS               file systems
```

LVM divides the pool into pieces called **extents**, 4 MiB each by default. A logical volume is a list of extents. They may lie anywhere, even on several disks, and that is why growing is easy.

### Building it

```bash
sudo pvcreate /dev/sdb /dev/sdc
sudo vgcreate vg_data /dev/sdb /dev/sdc
sudo lvcreate -n lv_www -L 50G vg_data
sudo mkfs.ext4 /dev/vg_data/lv_www
sudo mount /dev/vg_data/lv_www /srv/www
sudo pvs
sudo vgs
sudo lvs
```

`pvs`, `vgs` and `lvs` print one line for each object. The column `VFree` of `vgs` is the space that is still free in the pool. Leave some free. You can add space to a volume in seconds, but taking it back is harder.

### Growing

```bash
sudo lvextend --resizefs -L +20G /dev/vg_data/lv_www
```

The volume gets 20 GB more, and `--resizefs` (or `-r`) grows the file system with it. Both happen while the system runs. Without the option you would have to do the second step yourself: `resize2fs` for ext4 with the device, `xfs_growfs` for XFS with the mount point. If you forget it, `lvs` shows the new size and `df` still shows the old one. That is a common puzzle.

When the pool is empty, add a disk: `pvcreate /dev/sdd`, then `vgextend vg_data /dev/sdd`.

Shrinking is dangerous. XFS cannot shrink at all. ext4 must be unmounted, and the file system must shrink **before** the volume. `lvreduce --resizefs` does it in the right order, but have a backup.

### Snapshots

A **snapshot** freezes a volume at one moment. LVM does not copy it. It keeps the old content of each block that changes afterwards.

```bash
sudo lvcreate -s -n www_before -L 5G /dev/vg_data/lv_www
sudo mount -o ro /dev/vg_data/www_before /mnt
sudo umount /mnt
sudo lvremove vg_data/www_before
```

This fits a backup of data that changes all the time, or a safety net before a risky update: `lvconvert --merge` goes back. The 5G are the space for changed blocks. If it runs full, the snapshot becomes invalid. While it exists, writes are slower. So remove it soon. A snapshot lives on the same disks, so it is not a backup.

### Growing a cloud disk

In a virtual machine, the disk itself can become larger. You then have to grow every layer from the bottom up:

1. Enlarge the disk in the console of the provider. `lsblk` should show the new size. A SCSI disk may need `echo 1 | sudo tee /sys/class/block/sda/device/rescan`.
2. Grow the partition: `sudo growpart /dev/sda 2`. Note the space before the 2.
3. With LVM: `sudo pvresize /dev/sda2`, then `sudo lvextend -r -l +100%FREE /dev/vg/root`.
4. Without LVM: `sudo resize2fs /dev/sda2` or `sudo xfs_growfs /`.

Look at `lsblk` and `df -h` after each step. The layer where the size stops growing is where you are.

### When LVM is not worth it

In the cloud, a separate disk for each purpose, with the file system directly on it, is often simpler: you can grow each one alone. LVM pays off on physical servers, with several disks in one pool, or when you need snapshots.

### Exercise

`df -h` shows `/var` at 95%. `vgs` shows 40 GB free in the group `vg_sys`, and `/var` is the volume `lv_var` with XFS. Add 15 GB without downtime and check the result.

### Solution

```bash
sudo lvextend -r -L +15G /dev/vg_sys/lv_var
df -h /var
sudo vgs vg_sys
```

`-r` calls the right tool for XFS. `df` must show the new size, and `vgs` should show about 25 GB left. Do not take the whole 40 GB at once, because XFS cannot give anything back. Then find out what filled `/var`.

### Key points

- Physical volumes form a volume group, and logical volumes are cut from this pool.
- `lvextend -r` grows the volume and its file system together, while in use.
- A snapshot stores only changed blocks, becomes invalid when full, and is not a backup.
- When a disk grows, enlarge every layer: disk, partition, physical volume, logical volume, file system.

### Questions

Question: What problem does LVM solve?
Answer: It separates file systems from the borders of disks and partitions. Volumes can grow while in use, a pool can span several disks, and disks can be added or replaced. Snapshots give a frozen view for backups.

Question: You ran `lvextend`, but `df` shows the old size. What is missing?
Answer: The file system was not enlarged. `resize2fs` for ext4 or `xfs_growfs` for XFS does that, and `lvextend -r` would have done both steps.

Question: Is an LVM snapshot a backup?
Answer: No. It shares the unchanged blocks with the original volume and lies on the same disks, so a disk failure destroys both. It is useful as a frozen source for a real backup and as a quick way back after a change.

## RAID, swap, network storage and backups
Disks die. People delete the wrong directory. Software writes nonsense. These are three different dangers, and they need different protection.

### RAID

**RAID** joins several disks so that data survives the loss of one, or so that access gets faster.

| Level | Idea | Usable space | Survives |
|---|---|---|---|
| 0 | data spread over all disks | all | nothing, one lost disk loses everything |
| 1 | two equal copies | half | one disk |
| 5 | spread, with parity | all but one disk | one disk |
| 6 | spread, with double parity | all but two disks | two disks |
| 10 | mirrored pairs, spread | half | one disk of each pair |

**Parity** is a computed value from which a missing block can be worked out. Each small write must read and update it, so RAID 5 and 6 are slow for databases. RAID 10 is the usual choice there. After a failure, the rebuild reads all other disks completely, which takes many hours with large disks. A second failure in this time is the reason for RAID 6.

Linux can do RAID in software with `mdadm`:

```bash
sudo mdadm --create /dev/md0 --level=1 --raid-devices=2 /dev/sdb1 /dev/sdc1
cat /proc/mdstat
sudo mdadm --detail /dev/md0
```

`[UU]` in `/proc/mdstat` means that both disks work, and `[U_]` means that one is missing. Watch it with an alarm. A mirror that has run on one disk for months unnoticed protects nothing.

> RAID is not a backup. A deleted file is deleted on all disks at the same moment.

### Swap

**Swap** is space on a disk where the kernel puts memory pages that are not used at the moment. It gives time when memory gets short, but it is far slower than RAM.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
swapon --show
```

Add `/swapfile none swap sw 0 0` to `/etc/fstab` to keep it. The mode matters, because swap can hold secrets from memory. The memory lesson later explains when swapping is a problem.

### Network file systems

**NFS** offers a directory of one server to others. On the server, `/etc/exports` says who may use it, and a client mounts it like a disk:

```bash
echo "/srv/share 10.0.0.0/24(rw,sync,no_subtree_check)" | sudo tee -a /etc/exports
sudo exportfs -ra
sudo mount -t nfs files.example.com:/srv/share /mnt/share
```

Three things to know. With the usual settings, NFS trusts the UID that the client sends, so users need equal numbers everywhere. Root on a client becomes the powerless user `nobody`, unless `no_root_squash` is set. And when the server does not answer, processes that touch the mount hang in state `D`. Use `_netdev` in fstab, so that the mount waits for the network. For exchange with Windows there is SMB, with the server program Samba.

### Backups that work

A good rule is **3-2-1**: three copies of the data, on two different kinds of storage, one of them in another place. Then ask two questions for each system. How much data may we lose? That sets how often you save. How long may the repair take? That sets how you save.

- Save settings (`/etc`), data (`/srv`, `/var/lib`), and a list of installed packages.
- Do **not** just copy the files of a running database. They change during the copy. Use its own tool, such as `pg_dump`, or a snapshot that the database supports.
- Tools such as `restic` or `borg` save only new pieces, encrypt them and keep many versions.
- Keep some copies where the server itself cannot delete them. Otherwise an attacker, or a wrong script, removes both.
- Watch the job. An alarm must come when a backup is **missing**, not only when one fails.

A backup that was never restored is only a hope. Restore a random file each month, and the whole system once in a while on another machine. Measure how long it takes.

### Exercise

A shop runs on one server with RAID 1. A faulty script empties the table of customers at 14:00. Backups run at 2:00. What do you still have, and what would you change?

### Solution

RAID does not help, because the deletion is on both disks. The backup from 2:00 gives back the state of the night, and twelve hours of changes are missing. To lose less, the database can save its change log all the time and be restored to 13:59, which is called point-in-time recovery. The script should also run with an account that may not delete rows in that table.

### Key points

- RAID keeps a system running when a disk fails, and it is not a backup.
- RAID 5 and 6 are slow for small writes, so databases use RAID 10.
- Keep three copies on two kinds of storage with one elsewhere, and out of reach of the server.
- Only a tested restore proves that a backup works.

### Questions

Question: Why is RAID not a backup?
Answer: RAID protects only against the failure of a disk. A deletion, a faulty program, an attacker or a fire affects all disks at once. A backup is a separate copy from an earlier time, in another place.

Question: When would you choose RAID 10 over RAID 5?
Answer: For many small writes, as with databases, because RAID 5 must read and update parity for each one. RAID 10 also rebuilds faster, since it only copies one disk. The price is that half of the space is used for copies.

Question: How do you make sure that your backups are good?
Answer: By restoring them regularly, a few files often and a full system on a schedule, and by measuring the time. I also monitor the age and size of the newest backup, so that a job that silently stopped is noticed.

Question: Processes on a client hang in state D after an NFS server went down. Why?
Answer: A hard mount, which is the default, repeats the request until the server answers, and the processes wait in the kernel. That protects data. When the server returns, they go on. `soft` mounts give errors instead and can lead to lost writes.
