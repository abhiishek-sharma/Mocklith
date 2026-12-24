---
title: Machines, groups and Cloud Storage
level: intermediate
---

## Compute Engine: machines, disks and access
**Compute Engine** rents you virtual machines (VMs). A VM is a whole computer with processor, memory, disk and an operating system that you control. You need one for software that wants a certain system, for special hardware, or for programs that were never made for the cloud. For a web service in a container, Cloud Run is less work.

### Choosing a machine type

The name tells you the type. `e2-standard-4` means family E2, the standard relation of memory to processors, four virtual processors (vCPU).

| Family | Good for |
|---|---|
| E2 | small and medium servers at low cost |
| N-series (N2, N4 and others) | general work with steady speed |
| C-series (C3, C4 and others) | heavy computing, databases |
| Types with an A at the end, such as C4A, or T2A | Arm processors, often good value |
| M-series | very much memory |
| A- and G-series | graphics processors for training and serving models |

`standard` has 4 GB per vCPU in most families, `highmem` has 8, and `highcpu` has 1 or 2. Some families also allow **custom** sizes, for example 6 vCPU with 20 GB.

```bash
gcloud compute instances create report-1 \
  --zone=europe-west1-b --machine-type=e2-standard-4 \
  --image-family=debian-12 --image-project=debian-cloud \
  --network-interface=subnet=apps-eu,no-address \
  --service-account=report@shop-prod-4821.iam.gserviceaccount.com \
  --scopes=cloud-platform \
  --metadata=enable-oslogin=TRUE \
  --metadata-from-file=startup-script=setup.sh \
  --shielded-secure-boot --labels=app=shop,env=prod
```

- `no-address` gives no public address.
- **Scopes** are an old second filter for the rights of the attached account. Set `cloud-platform` and control everything by IAM. If a program on a VM gets 403 although IAM is right, narrow scopes are a known cause.
- The **startup script** runs at **every** start, not only the first. So write it in a way that a second run does no harm.

### Disks

- **Persistent Disk** and the newer **Hyperdisk** are network disks. They survive the VM. With Hyperdisk you set size and speed separately, and newer machine families use only this kind.
- A disk is **zonal**. A **regional** disk is written in two zones at the same time, so another VM can take it over when one zone fails.
- **Local SSD** is built into the host. It is very fast, and its data is **lost** when the VM stops or is deleted. Use it for caches.

By default, the boot disk is deleted together with the VM. For data, use a separate disk and check its setting `auto-delete`.

A **snapshot** is a copy of a disk at a moment. Later ones store only the changes, and they can lie in several regions. A **snapshot schedule** makes them every night. A disk can grow while it runs, but it can never shrink.

### Reaching a machine without a public address

```bash
gcloud compute ssh report-1 --zone=europe-west1-b --tunnel-through-iap
```

The connection runs through **Identity-Aware Proxy**. You need the role `roles/iap.tunnelResourceAccessor` and a firewall rule that allows port 22 from `35.235.240.0/20`, the addresses of the proxy. Port 22 stays closed to the world. With **OS Login**, Linux accounts and sudo rights follow IAM roles, and no SSH keys have to be copied by hand.

### What Google does with your machine

For planned work on the host, Google moves a running VM to another host. This **live migration** takes a short moment and no restart. Machines with graphics processors cannot be moved this way and are stopped instead. If a host breaks suddenly, the VM starts again on another one.

A **stopped** VM costs nothing for processors and memory, but its disks and reserved addresses still cost money.

### Paying less

- **Sustained use discounts** come by themselves for some older families when a machine runs most of the month.
- **Committed use discounts** need a promise of one or three years, either for certain resources or, more flexibly, for an amount of spending.
- **Spot VMs** use free capacity with a large discount. Google can stop them at any time with a warning of 30 seconds. They are good for batch jobs that can continue after a break.

First choose the right size, and commit only to the base load afterwards.

### When a machine does not start or answer

1. Read the serial output: `gcloud compute instances get-serial-port-output report-1 --zone=europe-west1-b`. Errors of the startup script and a full disk show up there.
2. Check the firewall and the route, with the tools of the next chapter.
3. `ZONE_RESOURCE_POOL_EXHAUSTED`: no free machines in this zone. Try another zone or type.
4. A program cannot reach a Google API: is there a way out, or Private Google Access? Are scopes and roles right?

### Exercise

A batch job of six hours runs every night on one normal VM. The result must be ready at seven. The team wants to use Spot VMs. What must change in the job, and how do you keep the time?

### Solution

A Spot VM can be stopped after five hours, and then everything is lost. So the job must save its progress: divide the work into small parts, write the result of each part to Cloud Storage, and skip finished parts at the start. A managed instance group creates a new machine after a stop. To keep the time, begin early and watch: if at five o'clock more than a certain part is open, a normal VM takes over the rest. The product **Batch** does the starting, repeating and mixing for you.

### Key points

- VMs and standard disks belong to one zone.
- Startup scripts run at each start, so they must be repeatable.
- Reach machines through IAP with OS Login, without public addresses.
- Local SSD and Spot capacity can disappear, so keep only repeatable work there.

### Questions

Question: How do you give administrators SSH access to a VM without a public IP address?
Answer: With TCP forwarding through Identity-Aware Proxy. The firewall allows port 22 only from 35.235.240.0/20, people get the IAP tunnel role, and OS Login ties Linux accounts to IAM. So there are no shared keys and no open port on the internet.

Question: What is the difference between a persistent disk and a local SSD?
Answer: A persistent disk is a network disk that lives independently of the VM, can be copied with snapshots and can be regional. A local SSD sits in the host, is much faster, and loses its data when the VM stops. So it is for caches and temporary files.

Question: A program on a VM gets 403 from Cloud Storage, although its service account has the right role. What else could it be?
Answer: The access scopes of the VM may be too narrow, since they are a second limit. Other causes are that the VM runs with another account than I think, a VPC Service Controls perimeter, or the role is on another bucket. I would check with the metadata server which account and scopes are active.

Question: When do Spot VMs make sense?
Answer: For work that can be interrupted and repeated, such as batch processing, tests or rendering in small parts. They can be stopped with 30 seconds' notice, and capacity is not guaranteed. A database or the only copy of a web server does not belong there.

## Managed instance groups: scaling, healing and updates
One machine is a single point of failure, and at noon it is too small, while at night it is too big. A **managed instance group** (MIG) runs many equal machines from one description, replaces sick ones, and adds or removes some with the load.

### Template and group

An **instance template** describes a machine: type, image, network, account, startup script. It cannot be changed. For a change, you create a new one.

```bash
gcloud compute instance-templates create web-v7 \
  --machine-type=e2-standard-2 --region=europe-west1 \
  --network-interface=subnet=apps-eu,no-address \
  --image-family=web-image --image-project=shop-prod-4821 \
  --service-account=web@shop-prod-4821.iam.gserviceaccount.com \
  --scopes=cloud-platform --tags=web
gcloud compute instance-groups managed create web \
  --region=europe-west1 --size=3 --template=web-v7 \
  --health-check=web-health --initial-delay=120
gcloud compute instance-groups managed set-autoscaling web \
  --region=europe-west1 --min-num-replicas=3 --max-num-replicas=20 \
  --target-cpu-utilization=0.6 --cool-down-period=90
```

`--region` makes the group **regional**: it spreads the machines over several zones, usually three. If one zone fails, two thirds are left. So plan the size so that two thirds can carry the load at noon.

Build an **image** with your software already inside, instead of installing it in the startup script. A machine is then ready in one minute and not in ten, and it does not fail because a download server is down.

### Autoscaling

The group can follow several signals:

- Average processor load, such as 60 percent.
- Requests per machine, measured at the load balancer.
- A metric from Cloud Monitoring, such as the length of a queue.
- A schedule, for loads that you know.

With several signals, the one that asks for the **most** machines wins. The arithmetic behind a target is simple:

```python
import math


def wanted(machines, load, target, low=3, high=20):
    need = math.ceil(machines * load / target)
    return max(low, min(high, need))


print(wanted(4, 0.90, 0.60))
print(wanted(6, 0.20, 0.60))
print(wanted(10, 1.00, 0.30))
```

Output:
```text
6
3
20
```

Four machines at 90 percent do the work of 3.6 full ones. At a target of 60 percent, this needs six. The last line shows the upper limit. It protects your budget and your database.

`--cool-down-period`, also called the initialization period, is the time that a machine needs until it does real work. If the value is too small, the group sees the high load of starting machines and adds more without reason. If it is too large, it reacts late. When the load falls, the group waits some minutes before it removes machines, so that short dips do no harm.

### Healing

With a **health check**, the group replaces a machine that no longer answers. This is **autohealing**. The checks come from the ranges `130.211.0.0/22` and `35.191.0.0/16`. If your firewall does not allow them, every machine looks sick, and the group rebuilds machines **without end**. `--initial-delay` gives a new machine time to start.

Use two checks. The one of the load balancer may be strict: it takes a machine out of traffic for a while. The one for healing must be patient, because it destroys the machine. And it must not test the database.

### Updates

You give the group a new template, and it exchanges the machines step by step:

```bash
gcloud compute instance-groups managed rolling-action start-update web \
  --region=europe-west1 --version=template=web-v8 \
  --max-surge=3 --max-unavailable=0
```

- `max-surge` says how many additional machines may exist for a time.
- `max-unavailable=0` says that there is never less than the full number.
- In a regional group, both must be zero or at least the number of zones.

For a **canary**, a first small test with real users, give two versions:

```bash
gcloud compute instance-groups managed rolling-action start-update web \
  --region=europe-west1 --version=template=web-v7 \
  --canary-version=template=web-v8,target-size=10%
```

To go back, start an update with the old template. That works because templates never change.

### Machines without memory

All this needs machines that may disappear at any moment. Sessions, uploads and state belong into a database, a cache or Cloud Storage. **Connection draining** in the load balancer gives running requests time to finish before a machine is removed.

Some systems, such as a database cluster, need fixed names and disks. A **stateful** group keeps them. Often, a managed database is the better answer.

### MIG, Cloud Run or GKE?

Take a group of VMs when the software needs its own operating system, special drivers, licenses for machines or very steady heavy load. For everything that fits into a container and speaks HTTP, begin with Cloud Run.

### Exercise

After a rolling update, the group keeps deleting and creating machines, and none lives longer than six minutes. On a test machine, the same image works. Where do you look?

### Solution

This is a loop of autohealing. The check fails, so the group replaces the machine. Possible reasons, in order: the new version answers on another port or path than the health check expects. The firewall does not allow the check ranges to the new network tag. The program needs longer to start than `initial-delay`. First, stop the loop by going back to the old template, so that users are served. Then make one machine with the new template outside the group and call the health path on it.

### Key points

- Templates cannot be changed, so a rollback is an update to the old one.
- A regional group spreads machines over zones, and the rest must be able to carry the load.
- Health checks need a firewall rule for Google's check ranges.
- The check for healing is patient, and the check for traffic is strict.

### Questions

Question: What does a managed instance group do that a set of VMs does not?
Answer: It keeps a wanted number of equal machines from a template, replaces unhealthy ones, scales with load, spreads over zones and rolls out new versions step by step. With single VMs, all of this is manual work.

Question: All machines of a new group are shown as unhealthy, but you can call the app from inside the network. What is wrong?
Answer: Most likely the firewall blocks the health checks, which come from 130.211.0.0/22 and 35.191.0.0/16. I would also check the port and the path of the check, and whether the app answers with 200 and not with a redirect.

Question: How do you update a group without losing capacity?
Answer: A rolling update with max-unavailable 0 and a max-surge of at least the number of zones. New machines are created and must pass their health check before old ones are removed, and connection draining lets requests finish. A canary version with a small share comes first.

Question: Why should the autohealing check not depend on the database?
Answer: If the database is slow, all machines would fail the check and be rebuilt at once. This does not repair the database, removes all capacity and puts more load on it when the machines start. The check should only show whether the process itself works.

## Cloud Storage: buckets, classes, protection and signed links
Files need a place: pictures, invoices, backups, data for analysis. **Cloud Storage** keeps them as **objects** in **buckets**, without a size that you have to plan. You reach them over HTTPS. An object has a name, its content and some metadata, and it can be up to 5 TiB.

### Buckets and places

A bucket name is unique in all of Google Cloud, and it can be seen by others in error messages, so put no secrets into it. The **location** is chosen once and has three kinds:

- **Region**, such as `europe-west1`: close to your machines.
- **Dual-region**: a pair of regions, such as Belgium and Finland.
- **Multi-region**, such as `EU`: a large area, good for content for many readers.

In all three, objects are spread over several zones or places. A change is visible at once to all: after a successful upload, each reader gets the new object, and lists show it too. Between the two regions of a pair, copying runs in the background, usually within minutes. **Turbo replication** promises 15 minutes for a dual-region.

```bash
gcloud storage buckets create gs://shop-invoices-4821 \
  --location=europe-west1 --uniform-bucket-level-access \
  --public-access-prevention --soft-delete-duration=14d
gcloud storage cp 1042.pdf gs://shop-invoices-4821/2026/03/
gcloud storage rsync --recursive ./export gs://shop-invoices-4821/export
```

**Uniform bucket-level access** says that only IAM decides. Without it, single objects can have their own access lists, and nobody keeps an overview. `rsync` copies only what is different.

There are no real folders. `2026/03/1042.pdf` is one name. So renaming a "folder" copies each object. If a program needs true folders with quick renames, create the bucket with a **hierarchical namespace**.

### Storage classes

| Class | Keep at least | For data that you read |
|---|---|---|
| Standard | no minimum | often |
| Nearline | 30 days | about once a month |
| Coldline | 90 days | about once in three months |
| Archive | 365 days | less than once a year |

All classes answer **at once**, in milliseconds. This is different from other clouds, where an archive needs hours. What you pay with is a higher charge for reading and the minimum time: if you delete an Archive object after 30 days, you still pay for the year. **Autoclass** moves objects between the classes by their use, and is a good choice when you do not know the pattern.

A **lifecycle rule** does it by age:

```json
{
  "rule": [
    {
      "action": { "type": "SetStorageClass", "storageClass": "COLDLINE" },
      "condition": { "age": 90, "matchesPrefix": ["logs/"] }
    },
    {
      "action": { "type": "Delete" },
      "condition": { "age": 730, "matchesPrefix": ["logs/"] }
    },
    {
      "action": { "type": "Delete" },
      "condition": { "daysSinceNoncurrentTime": 30 }
    }
  ]
}
```

The third rule cleans up old versions. Rules work in the background and may need a day.

### Protection against mistakes

- **Soft delete** keeps deleted objects for a time, seven days by default. You can restore them.
- **Object versioning** keeps the older content on each overwrite.
- A **retention policy** forbids deleting before a certain age. If you **lock** it, nobody can ever shorten it, not even Google's support. Good for the law, terrible for a test bucket.
- A copy in another project, with other administrators, protects against a stolen account. **Storage Transfer Service** makes it on a schedule.

### Signed URLs

A customer without a Google account must download one invoice. A **signed URL** contains the right for one action on one object until a certain time, at most seven days.

```python
from datetime import timedelta

from google.cloud import storage

bucket = storage.Client().bucket("shop-invoices-4821")
link = bucket.blob("2026/03/1042.pdf").generate_signed_url(
    version="v4", method="GET", expiration=timedelta(minutes=10)
)
```

This needs a key to sign with. On Cloud Run, there is no key file, so the library must sign through the IAM service, and the account needs `roles/iam.serviceAccountTokenCreator` **on itself**. The error `you need a private key to sign credentials` is exactly this case.

For uploads, sign a `PUT` for one name that **you** choose. Large files use a **resumable upload**, which continues after a break. The browser also needs a **CORS** rule on the bucket.

### Two writers

Every object has a **generation**, a number that changes with each new content. Send it as a precondition, and the write works only if nobody was faster:

```bash
gcloud storage cp state.json gs://shop-config-4821/state.json \
  --if-generation-match=1767225600123456
```

The value `0` means "only if the object does not exist yet". One object can be overwritten about once per second, so it is no counter.

### Speed

A bucket begins with about 1,000 writes and 5,000 reads per second and grows by itself. For a sudden high load, raise it step by step, and avoid names that all begin with the same date or a rising number. A few random characters at the front spread them.

### Events and mounting

A bucket can report new objects to Pub/Sub or start a function through Eventarc. **Cloud Storage FUSE** shows a bucket as a folder. This is handy for reading data, but it is no real file system: no locks, and slow for many small changes. For shared folders, use **Filestore**.

### Exercise

A company keeps daily database backups of 200 GB for one year. Restores happen perhaps twice a year, mostly of a backup from the last week. A stolen administrator account must not be able to delete them. Design the storage.

### Solution

A bucket in a **separate project** with its own few administrators, in another region than the database. Backups are written as Standard, a rule moves them to Coldline after 14 days, and another deletes them after 365 days. A retention policy of 30 days or more, locked, blocks early deletion, even by an administrator. The account that writes the backups may create objects but not delete them. Coldline fits better than Archive here, since each backup lives for less than a year in it, and its minimum is 90 days.

### Key points

- All classes answer at once, and cold ones charge more for reading and early deletion.
- Use uniform access and public access prevention for every bucket.
- Signed URLs give one action on one object for a limited time.
- Preconditions with the generation number prevent lost changes.

### Questions

Question: When does moving files to an archive class cost more instead of less?
Answer: When the files are read often or deleted early. The cold classes charge for reading and have a minimum time, 365 days for Archive. They also charge more per operation, so many tiny files are a bad fit.

Question: How does a customer without a Google account download a private file?
Answer: The app checks the customer and creates a signed URL for this object, valid for some minutes. On Cloud Run, the service account needs the right to sign with itself through IAM. Whoever has the link can use it, so its life is short.

Question: What is uniform bucket-level access, and why turn it on?
Answer: It switches off access lists on single objects, so only IAM decides. Then I can see in one place who has access, and an object cannot become public by its own setting. Some features also require it.

Question: Two jobs update the same JSON object, and changes get lost. How do you fix it?
Answer: Each job reads the object with its generation number and writes with a precondition on it. If somebody else wrote in between, the write fails with 412, and the job reads again and repeats. For frequent changes, a database is the better place.
