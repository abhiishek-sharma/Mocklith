---
title: Going further
level: intermediate
---

## IAM roles and service accounts
Access is given by binding a role to a principal, such as a user, group or service account, on a resource. Avoid the basic roles Owner, Editor and Viewer in production, because they cover almost every service. Predefined roles are narrower. A service account is an identity for software. Attach one to a Cloud Run service or a virtual machine, and the code gets short-lived tokens by itself, so no key file is needed. For software outside Google Cloud, use Workload Identity Federation instead of a downloaded key. Permission to act as a service account gives a person all of that account's rights, so treat it with the same care as the rights themselves.

```bash
gcloud iam service-accounts create orders-api
gcloud storage buckets add-iam-policy-binding gs://example-orders-archive \
  --member="serviceAccount:orders-api@orders-test-example.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"
gcloud run services update orders-api \
  --region europe-west1 \
  --service-account=orders-api@orders-test-example.iam.gserviceaccount.com
```

### Key points

- Code with an attached account gets tokens that expire soon, and there is no file to lose.

### Questions

Question: Why is an attached service account safer than a downloaded service account key?
Answer: Code with an attached account gets tokens that expire soon, and there is no file to lose. A key file works from anywhere until someone deletes it, so one copied or committed key can give long-term access.

## A global network with regional subnets
A VPC network in Google Cloud is global, while each subnet belongs to one region. Machines in different regions can therefore talk over private addresses in the same network, with no extra link between regions. Firewall rules belong to the network and are stateful. Without other rules, incoming traffic is denied and outgoing traffic is allowed. A rule can target machines by network tag or by service account. The second is safer, because anyone who can edit a machine may be able to change its tags. The automatic `default` network comes with rules that allow SSH from anywhere, so create your own network for production. Private Google Access lets machines with no public address reach Google APIs.

```bash
gcloud compute networks create shop --subnet-mode=custom
gcloud compute networks subnets create shop-eu \
  --network=shop --region=europe-west1 --range=10.10.0.0/20 \
  --enable-private-ip-google-access
gcloud compute firewall-rules create db-from-api \
  --network=shop --allow=tcp:5432 \
  --source-service-accounts="$API_SA" \
  --target-service-accounts="$DB_SA"
```

### Key points

- Only a firewall rule that allows the traffic, because the network is global and already routes between its regional subnets.

### Questions

Question: Two servers in different regions are in the same VPC network. What do you need so that they can talk privately?
Answer: Only a firewall rule that allows the traffic, because the network is global and already routes between its regional subnets. No peering or VPN is needed inside one network.

## Matching the database to the workload
Start from how you read and write. Cloud SQL runs PostgreSQL, MySQL or SQL Server and fits most apps, but writes go to one primary instance. Spanner is relational too, with strong consistency, and it scales writes across many machines and regions. You need it when one primary is no longer enough. Firestore stores documents and suits mobile and web apps that want live updates. Bigtable handles very large numbers of simple reads and writes by row key, such as sensor data. BigQuery is for analysis over huge tables, not for serving single rows to users. In Spanner and Bigtable, avoid keys that always grow, such as a timestamp at the start, because all new writes then hit one machine.

### Key points

- Rows are stored in key order, so all new rows land next to each other on the same machine.

### Questions

Question: Why is a timestamp at the start of a row key a problem in Bigtable or Spanner?
Answer: Rows are stored in key order, so all new rows land next to each other on the same machine. That machine is overloaded while others are idle. Start the key with something that spreads the writes, such as a device id.
