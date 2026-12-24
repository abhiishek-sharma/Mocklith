---
title: Servers, web apps and storage
level: intermediate
---

## Virtual machines and scale sets
A **virtual machine** (VM) is a whole computer that you rent: processor, memory, disk, network card and an operating system that you control. Take one when software needs a special system, when it was never made for the cloud, or when you need full control. For an ordinary web app, the next lesson shows something with less work.

### Choosing a size

The name of a size tells you what it is. `Standard_D4s_v5` means family D, 4 virtual processors, support for fast disks (`s`), fifth generation.

| Family | Good for |
|---|---|
| B | small servers that are idle most of the time (they save up credits for busy moments) |
| D | general work, the usual start |
| E | much memory: databases, caches |
| F | much computing |
| L | many operations on local disks |
| N | graphics processors for training and rendering |

An `a` in the name means an AMD processor, and a `p` means Arm, which is often good value if your software supports it.

```bash
az vm create --name vm-report-1 --resource-group rg-report-prod \
  --image Ubuntu2404 --size Standard_D2s_v5 --zone 1 \
  --admin-username opsuser --generate-ssh-keys \
  --public-ip-address "" --nsg "" \
  --vnet-name vnet-prod --subnet snet-app \
  --assign-identity --custom-data cloud-init.yaml
```

`--public-ip-address ""` gives the machine no public address, and `--custom-data` passes a **cloud-init** file, which installs software at the first start.

### Disks

- The **OS disk** holds the system, and **data disks** hold your data. They are network disks and survive a crash of the host.
- The **temporary disk**, on sizes that have one, is local and fast. It is **empty** after a move to another host. Use it only for caches and swap.
- Disk types go from Standard HDD and Standard SSD to Premium SSD, Premium SSD v2 and Ultra Disk. With older types, speed grows with the size of the disk. With v2 and Ultra you set size and speed separately.

The VM has its own limit for disk traffic too. A very fast disk on a small VM is money lost.

A **snapshot** is a copy of a disk at one moment. An **image** in an **Azure Compute Gallery** is a prepared machine from which you start many equal ones.

### Stopped is not free

If you shut down Linux from inside, the VM is **stopped**, but its place on a host is still yours, and you pay for it. `az vm deallocate` gives the place back. Then you pay only for disks and reserved addresses. This is a favorite question in interviews and on bills.

### Getting in

Never open port 22 or 3389 to the internet. Programs try passwords there within minutes. Use **Azure Bastion**, a managed gateway that reaches private machines through the browser or the CLI, or a VPN. Let people sign in with their Entra account and a role such as `Virtual Machine Administrator Login`. For one command, `az vm run-command invoke` works without any open port.

### More than one machine

One VM is one point of failure. Put copies in different **zones**. In a region without zones, an **availability set** spreads them over **fault domains**, which are racks with separate power and network, and over **update domains**, which are restarted one after another during planned work.

A **virtual machine scale set** manages a number of machines made from one model. New ones should use the **Flexible** mode. You get:

- **Autoscale**: rules such as "average processor load over 70 percent for five minutes, add two". Always write the rule for the way down as well, with a lower threshold, such as 30 percent. If the two thresholds are close, the set adds and removes machines without end.
- **Schedules** for loads that you know, such as Monday morning.
- **Health checks and automatic repair**: a machine that fails its check is replaced.
- **Rolling upgrades**: a new image goes to a part of the machines at a time.

This only works if the machines hold no state of their own. Files belong in Blob Storage, and sessions belong in a database or a cache.

### Paying less

**Spot** machines use free capacity at a large discount, and Azure can take them back with a warning of only about 30 seconds. They fit batch jobs that can continue after a break. For steady machines, **reservations** and **savings plans** lower the rate in return for a promise of one or three years.

### When a machine does not answer

1. Look at the state and the **boot diagnostics**, which show the screen and the start log.
2. Check the network security group with "IP flow verify", from the next chapter.
3. Look at the **Activity log**: did somebody change something?
4. Look at **Resource health**: is it a fault of the platform?
5. **Redeploy** moves the VM to another host. The temporary disk is lost.

### Exercise

A team runs 20 test machines from 9 to 18 on working days. A script calls `shutdown -h now` in each at 18:00. The bill for computing did not change. Explain it, and give the fix and a better idea.

### Solution

A shutdown from inside leaves the machines in the state "Stopped", and they keep their capacity and their charge. The script must call `az vm deallocate`, or the machines use the automatic shutdown setting, which deallocates. Then they are charged for 45 of 168 hours in a week. Better still, describe the test environment in a file and create it only when it is needed, so that the disks disappear as well.

### Key points

- Stopped from inside still costs money, and deallocated does not (except for disks).
- The temporary disk is lost when the machine moves.
- Machines in different zones survive the loss of a data center.
- Scale sets need machines without state, and rules for growing and shrinking.

### Questions

Question: What is the difference between a stopped and a deallocated VM?
Answer: Stopped means the operating system is off, but the machine keeps its place on a host, and compute is still charged. Deallocated releases the hardware, so only disks and reserved addresses cost money. A dynamic public address and the content of the temporary disk are lost.

Question: Availability set or availability zones?
Answer: Zones are separate data centers, so they protect against more, and I prefer them where the region has them. An availability set spreads machines over racks and update groups inside one data center. A VM can use one or the other, and it must be chosen at creation.

Question: How do administrators reach a VM without a public IP address?
Answer: Through Azure Bastion, a VPN or ExpressRoute, with Entra sign-in and roles in place of shared keys. For single commands, Run Command works through the Azure agent. Open SSH or RDP ports to the internet are attacked constantly.

Question: A scale set keeps adding and removing instances every few minutes. What is the cause?
Answer: The thresholds are too close. After growing, the average load per machine falls below the limit for shrinking, and then it rises again. I would widen the gap, use a longer time window and a cool-down, and check whether the metric really follows the load.

## App Service: web apps, plans and deployment slots
Most teams do not want to patch servers. They have a web app and want it online with HTTPS, scaling and logs. **Azure App Service** runs web apps from code or from a container. Azure looks after the operating system, the language runtime and the load balancer.

### The plan is the machine

An **App Service plan** is a group of machines, and a **web app** runs on a plan. You pay for the plan and not for the app. Ten small apps can share one plan, and then they also share its processor and memory. If one app runs wild, the other nine suffer.

| Tier | What it adds |
|---|---|
| Free, Shared | experiments, with daily limits |
| Basic | own machines, own domain, always on |
| Standard | autoscale, deployment slots |
| Premium | faster machines, more slots, zone redundancy |
| Isolated | runs in your own network, for strict rules |

- **Scale up** means a bigger machine. **Scale out** means more machines.
- Every app on the plan runs on all its machines, unless you use per-app scaling.
- Without **Always On**, an app that gets no visitors is unloaded after about 20 minutes, and the next visitor waits.

### Settings

App settings arrive in your code as environment variables, and they win over values in your files. So the same package runs in test and production.

```bash
az appservice plan create --name plan-orders-prod \
  --resource-group rg-orders-prod --is-linux --sku P1V3 \
  --number-of-workers 3 --zone-redundant
az webapp create --name app-orders-prod --plan plan-orders-prod \
  --resource-group rg-orders-prod --runtime "PYTHON:3.13"
az webapp config set --name app-orders-prod \
  --resource-group rg-orders-prod --always-on true \
  --startup-file "gunicorn --bind=0.0.0.0:8000 app:app"
az webapp config appsettings set --name app-orders-prod \
  --resource-group rg-orders-prod --settings LOG_LEVEL=info
```

A change of a setting **restarts** the app. For a container, `WEBSITES_PORT` tells App Service which port your program uses. A wrong port is the most common reason for a container that "does not start", together with a program that listens only on `127.0.0.1`.

Files that the app writes: on Linux, only `/home` lasts, and it is a network share that all machines use. Everything else disappears at a restart. Use it for logs at most, and Blob Storage for user files.

### Deployment slots

A **slot** is a second running version of the app with its own address. You deploy to the slot `staging`, test it, and **swap** it with production.

```bash
az webapp deployment slot create --name app-orders-prod \
  --resource-group rg-orders-prod --slot staging \
  --configuration-source app-orders-prod
az webapp config appsettings set --name app-orders-prod \
  --resource-group rg-orders-prod --slot staging \
  --slot-settings DATABASE_NAME=orders_staging
az webapp deployment slot swap --name app-orders-prod \
  --resource-group rg-orders-prod --slot staging \
  --target-slot production
```

What happens during a swap:

1. Azure applies the settings of production to the staging copies, and they restart.
2. It calls the app until every copy answers. This is the **warm-up**.
3. It switches the routing. Visitors go to warm copies, and no request is lost.

The old version now sits in `staging`. If the new one is bad, swap again, and you are back in seconds.

Three traps:

- **Slot settings.** A normal setting travels with the code. A setting that belongs to the place, such as the test database, must be marked as a **slot setting** in both slots. If you forget it, production uses the test database after the swap.
- **The database.** A swap does not turn back a changed schema. Old and new code must both work with it. So first add the new column, and remove the old one some releases later.
- **Shared machines.** Slots run on the same plan. A load test on staging slows down production.

You can also send a part of the visitors, for example 10 percent, to a slot and watch the errors.

### Network

- **VNet integration** is for **outgoing** calls: the app reaches a private database.
- A **private endpoint** is for **incoming** ones: the app gets a private address, and the public one can be closed.
- **Access restrictions** allow only certain sources, for example only your Front Door.

People mix up the first two. Integration does not hide your app, and a private endpoint does not let it reach the database.

### When something is wrong

| Sign | Look at |
|---|---|
| 503 after deployment | the start log: `az webapp log tail` |
| 502, or a request cut off after 230 seconds | the front end gives up; answer early and work in the background |
| Random failed outgoing calls under load | used-up outgoing ports (SNAT); reuse connections, or use a NAT gateway |
| One copy is bad | turn on **Health check** with a path; bad copies are taken out |

"Diagnose and solve problems" in the portal runs many of these checks for you.

### Exercise

After a swap, the shop shows test products. Swapping back helps. Say what is wrong, how to prove it, and how to fix it for the next release.

### Solution

The name of the database is a normal setting and moved with the code. To prove it, compare the settings of both slots: `az webapp config appsettings list` shows `slotSetting: false` for `DATABASE_NAME`. Set it again with `--slot-settings` in both slots, each with its own value. Then run "swap with preview", which applies the production settings to staging and stops, so that you can test before the switch.

### Key points

- You pay for the plan, and all apps on it share its machines.
- A swap warms up the new version and then switches the routing.
- Settings that belong to a place must be slot settings.
- VNet integration is for outgoing calls, and a private endpoint is for incoming calls.

### Questions

Question: What is the relation between an App Service plan and a web app?
Answer: The plan is the set of machines with a size, a tier and a count, and it is what you pay for. Web apps run on a plan and share its resources. Scaling the plan scales every app on it, so important apps get their own plan.

Question: How does a slot swap avoid downtime?
Answer: Azure first applies the production settings to the staging instances and warms them up. Only when they answer does it switch the routing. The old version remains in the staging slot, so a second swap is a fast way back.

Question: After a swap, the production app started using the staging database. What was set up wrong?
Answer: The database setting was a normal app setting, so it moved with the app. It must be marked as a slot setting in both slots, so that each slot keeps its own value.

Question: A report endpoint takes four minutes and users get an error. A longer timeout in the code does not help. Why?
Answer: The load balancer in front of App Service closes a request after 230 seconds without an answer. I would accept the request with status 202, put the work on a queue, create the report in a background worker and let the client ask for the result.

## Storage accounts, blobs and access
Every app has files: pictures, invoices, backups, logs. A disk belongs to one machine and has to be sized. A **storage account** takes as many files as you like and gives each an address on the web.

### Four services in one account

| Service | Holds | Typical use |
|---|---|---|
| Blob | files of any kind | pictures, backups, data for analysis |
| Files | shared folders (SMB, NFS) | old software that expects a network drive |
| Queue | small messages up to 64 KB | simple background jobs |
| Table | rows with two keys | simple lookups at low cost |

A **blob** is one file with its description. It lives in a **container**, and the container lives in the account. There are no real folders. `2026/03/a.pdf` is just a name with slashes. If you need real folders, with fast renames and rights per folder, turn on the **hierarchical namespace** when you create the account. The result is called **Data Lake Storage Gen2**, and analysis tools like it.

There are three types of blobs. **Block blobs** are for normal files. **Append blobs** are for logs, where you only add at the end. **Page blobs** are for random access, for example virtual disks.

```bash
az storage container create --name invoices \
  --account-name stordersprod001 --auth-mode login
az storage blob upload --account-name stordersprod001 \
  --container-name invoices --name 2026/03/1042.pdf \
  --file 1042.pdf --auth-mode login
az storage blob list --account-name stordersprod001 \
  --container-name invoices --prefix 2026/03/ \
  --auth-mode login --output table
```

`--auth-mode login` uses your Entra identity. Without it, the CLI tries to find an account key.

### Four ways to give access

1. **Entra ID with a data role.** The best way for apps and people. No secret, exact rights, a name in the log.
2. **Shared access signature (SAS).** A link with rights and an end time, for somebody without an account.
3. **Account key.** One of two passwords that open **everything** in the account. Turn them off with `--allow-shared-key-access false`.
4. **Anonymous access.** Everybody can read. New accounts forbid it, and it should stay that way.

### Shared access signatures

A user wants to upload a video of 2 GB. If it passes through your web server, the server is busy for minutes. Instead, your server hands out a link that allows exactly one upload for ten minutes, and the browser sends the file directly to the storage.

There are three kinds. A **user delegation SAS** is signed with a key that comes from an Entra identity, and it is valid for seven days at most. A **service SAS** and an **account SAS** are signed with the account key. Prefer the first.

This program shows the idea behind every signed link. It is not the real format:

```python
import hashlib
import hmac

KEY = b"demo-key"


def sign(path, rights, expires):
    text = f"{path}\n{rights}\n{expires}".encode()
    return hmac.new(KEY, text, hashlib.sha256).hexdigest()[:12]


def check(path, rights, expires, signature, now):
    if now > expires:
        return "expired"
    good = hmac.compare_digest(sign(path, rights, expires), signature)
    return "ok" if good else "signature does not match"


link = sign("/uploads/a.mp4", "create", 600)
print(check("/uploads/a.mp4", "create", 600, link, now=300))
print(check("/uploads/a.mp4", "create", 9999, link, now=700))
print(check("/uploads/a.mp4", "create", 600, link, now=700))
```

Output:
```text
ok
signature does not match
expired
```

The rights and the end time are part of the signed text, so nobody can change them. But whoever has the link can use it. You cannot call back a single link. You can only revoke the delegation key, which ends all links made with it. So give each link the smallest rights, one path and a short life.

> A link that is "not yet valid" often comes from two clocks that differ. Leave out the start time or set it 15 minutes back.

### Network protection

The firewall of the account can allow only chosen networks. In the strictest form, you switch off public access and use a private endpoint. A browser on the internet can then no longer use a SAS link, so accounts for public uploads and accounts for internal data should be separate.

### Two people write at once

Every blob has an **ETag** that changes with each write. Send `If-Match` with the ETag that you read, and the write fails with status 412 if somebody was faster. A **lease** is a lock for 15 to 60 seconds, or without end, and it is used to let only one worker do a job.

### Exercise

A browser must upload a profile picture directly to the container `avatars`. Describe the flow and the rights of the link.

### Solution

1. The browser asks your API for an upload address. The API checks that the user is signed in.
2. The API chooses the name itself, for example `avatars/<user id>/<random id>.png`, so that no user can overwrite another's file.
3. With its managed identity it gets a delegation key and signs a SAS for exactly this blob: right `create`, only HTTPS, valid for five minutes.
4. The browser sends a `PUT`. The storage account needs a CORS rule for your site.
5. An event starts a check of type and size, because the link cannot limit them. Only then is the picture shown.

### Key points

- Blob names are flat, unless you turn on the hierarchical namespace.
- Prefer Entra roles, and use a user delegation SAS for people without an account.
- The account key opens everything, so disable it.
- A signed link cannot be changed, but anyone who has it can use it until it ends.

### Questions

Question: What is a shared access signature, and which kind do you prefer?
Answer: It is a signed set of parameters in a URL that gives limited rights on storage for a limited time. I prefer a user delegation SAS, because it is signed through an Entra identity and not with the account key, so its rights are limited to those of the identity and it can last at most seven days.

Question: Why is the account key dangerous?
Answer: It gives full rights to all data in the account, has no expiry and shows no person in the logs. If it leaks, you must regenerate it, which breaks every client and every SAS that was signed with it. Disabling shared key access removes the risk.

Question: How do you let users upload large files without loading your server?
Answer: The server checks the user and returns a short-lived SAS that allows creating one named blob. The client uploads directly to Blob Storage in blocks. A blob event then starts validation in the background.

Question: Two workers update the same JSON blob, and one change gets lost. How do you prevent it?
Answer: Use optimistic concurrency. Each worker reads the ETag, and writes with an If-Match header. If the blob changed in between, the write fails with 412, and the worker reads again and repeats its change. A lease is the alternative when only one worker may act.

## Redundancy, access tiers and getting data back
A file can be lost in two very different ways. A disk or a building can fail, or a person or a program can delete the file. Azure has separate tools for the two, and mixing them up is one of the most expensive mistakes in cloud work.

### Copies against broken hardware

| Option | Copies | Survives the loss of |
|---|---|---|
| LRS | 3 in one data center | a disk or a rack |
| ZRS | 3 in three zones | a zone |
| GRS | LRS here and LRS in the paired region | a region |
| GZRS | ZRS here and LRS in the paired region | a zone at once, and a region |

With `RA-` in front, as in **RA-GRS** and **RA-GZRS**, you may also **read** the copy in the second region at any time, at an address that ends in `-secondary`. Without it, you can use the copy only after a **failover**.

Copies inside a region are **synchronous**. A write is confirmed only when all three exist. Copies to the second region are **asynchronous**. They usually arrive within about 15 minutes, but by default there is no promise. So a disaster can cost you the latest writes. The property `LastSyncTime` tells you up to which moment everything has arrived.

You can start a failover yourself. After an unplanned one, the account in the second region has only local copies (LRS), and you must switch on the copying again.

### Tiers

Data that nobody reads should not lie in an expensive place. Each block blob has an **access tier**:

| Tier | Keep at least | Reading |
|---|---|---|
| Hot | no minimum | at once |
| Cool | 30 days | at once, with a charge per read |
| Cold | 90 days | at once, with a higher charge |
| Archive | 180 days | only after bringing it back, which takes hours |

The colder the tier, the less you pay for storing and the more for reading. If you delete earlier than the minimum, you pay for the rest of it. Many tiny files are bad for cold tiers, since the operations cost more than the space.

**Rehydration** brings an archived blob back. It takes up to about 15 hours with normal priority, and often less than an hour for small ones with high priority. So never put something into the archive that a customer may ask for today.

### Rules that move files

A **lifecycle policy** runs about once a day:

```json
{
  "rules": [
    {
      "name": "age-out-logs",
      "enabled": true,
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": ["blockBlob"],
          "prefixMatch": ["logs/"]
        },
        "actions": {
          "baseBlob": {
            "tierToCool": { "daysAfterModificationGreaterThan": 30 },
            "tierToArchive": { "daysAfterModificationGreaterThan": 180 },
            "delete": { "daysAfterModificationGreaterThan": 730 }
          },
          "version": {
            "delete": { "daysAfterCreationGreaterThan": 60 }
          }
        }
      }
    }
  ]
}
```

`prefixMatch` begins with the name of the container. The part `version` cleans up old versions, which people forget until the bill grows.

### Protection against mistakes

Copies do not help here, because a deletion is copied too. These settings do:

- **Soft delete for blobs** keeps a deleted or overwritten blob for a number of days. **Soft delete for containers** does the same for a whole container. They are two switches, so turn on both.
- **Versioning** keeps the old state on every write.
- **Point in time restore** turns a whole container back to a moment. It needs versioning, soft delete and the change feed.
- **Immutable storage** (WORM: write once, read many) forbids changing and deleting for a time, or until a legal hold ends. Once such a policy is **locked**, not even an administrator can shorten it. This protects against attackers and satisfies auditors.
- **Azure Backup** for blobs keeps copies in a separate vault with separate rights.

```bash
az storage account blob-service-properties update \
  --account-name stordersprod001 --resource-group rg-orders-prod \
  --enable-versioning true \
  --enable-delete-retention true --delete-retention-days 14 \
  --enable-container-delete-retention true \
  --container-delete-retention-days 14
```

None of these protects the **account** itself, if somebody deletes it. For that you use a lock. A deleted account can sometimes be recovered within 14 days, but do not build on it.

### Which one for what

Ask two questions for each kind of data. What happens if a building burns, and what happens if somebody runs the wrong script? Then choose:

- Data that you can create again, such as thumbnails: LRS or ZRS, no versions.
- User files: ZRS or GZRS, soft delete and versions.
- Audit records: GZRS or RA-GRS with a locked policy.

### Exercise

A company keeps contracts for ten years. They are read often in the first month, rarely in the first year, and almost never later, but a court may ask for one with a notice of two days. Nobody may change them. Choose redundancy, tiers and protection.

### Solution

The archive tier is possible, since two days is longer than the time for rehydration. But archive does not work with zone-redundant accounts (ZRS, GZRS), so the account uses GRS or RA-GRS. Lifecycle: hot for 30 days, cool until day 365, then archive. An immutability policy of ten years, locked, prevents changes. Test the way back once: take a contract from the archive and measure the hours.

### Key points

- Redundancy protects against broken hardware, and soft delete, versions and backups protect against mistakes.
- Copies to another region arrive later, so the newest writes can be lost.
- Cold tiers are cheap to keep and expensive to read, and each has a minimum time.
- Archived blobs need hours before you can read them.

### Questions

Question: Your storage account uses geo-redundant storage. Does that protect you when someone deletes files by mistake?
Answer: No. The deletion is copied to the other region as well. Redundancy protects against failed hardware or a lost region. Against mistakes you need soft delete, versioning, point in time restore or a backup in a separate place.

Question: What is the difference between GRS and RA-GRS?
Answer: Both copy the data asynchronously to a second region. With GRS you can use the copy only after a failover. With RA-GRS you can read it at any time through a secondary address, but the data there can be some minutes old.

Question: Somebody moved all backups to the archive tier, and now a restore is needed at once. What is the problem?
Answer: Archived blobs are offline. They must first be rehydrated to an online tier, which can take up to about 15 hours, or less with high priority for smaller blobs. Backups that may be needed quickly belong in the cool or cold tier, where reading works at once.

Question: Old log files should cost less and disappear after two years. How do you do it?
Answer: With a lifecycle management policy on the prefix of the logs. It moves them to cool after 30 days, to archive or cold later, and deletes them after 730 days. The policy also has to delete old versions and snapshots, or their cost continues to grow.
