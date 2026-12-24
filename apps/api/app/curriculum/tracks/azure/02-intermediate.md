---
title: Going further
level: intermediate
---

## Access with roles and managed identities
Microsoft Entra ID, once called Azure Active Directory, knows who a user or an app is. Role-based access control decides what they may do. A role assignment has three parts: who, which role, and at what scope. Scopes are the management group, subscription, resource group or single resource, and access given higher up applies to everything below. For apps, use a managed identity. Azure creates it and handles its credentials, so your code signs in with no stored password. One trap: rights to manage a resource are separate from rights to its data. An Owner of a storage account still needs a data role, such as Storage Blob Data Reader, to read blobs with their Entra sign-in.

```bash
az webapp identity assign --name orders-web-example --resource-group orders-test
az role assignment create \
  --assignee-object-id "$APP_PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Reader" \
  --scope "$STORAGE_ACCOUNT_ID"
```

### Key points

- Turn on a managed identity for the app and give that identity a data role, such as Storage Blob Data Reader, on the storage account only.

### Questions

Question: A web app must read files from a storage account. How do you give it access without storing a key?
Answer: Turn on a managed identity for the app and give that identity a data role, such as Storage Blob Data Reader, on the storage account only. The code then signs in with the identity, and no secret has to be stored or rotated.

## Virtual networks and private endpoints
A virtual network is your private address space in one region, divided into subnets. A network security group filters traffic to a subnet or a network card. Its rules have priorities, the lowest number is checked first, and the first match decides. It is stateful, so replies need no rule. Many Azure services, such as storage and SQL, have a public address by default. A private endpoint gives the service a private IP address inside your network, and then you can turn off public access. The usual trap is DNS. If the service name still resolves to the public address, the app bypasses the private endpoint, so link a private DNS zone to the network.

```bash
az network private-endpoint create \
  --name orders-sql-pe \
  --resource-group orders-prod \
  --vnet-name orders-vnet \
  --subnet data \
  --private-connection-resource-id "$SQL_SERVER_ID" \
  --group-id sqlServer \
  --connection-name orders-sql
nslookup orders-sql-example.database.windows.net
```

### Key points

- Check which address the database name resolves to from inside the network.

### Questions

Question: You made a private endpoint for a database and turned off public access, and now the app cannot connect. What do you check first?
Answer: Check which address the database name resolves to from inside the network. If it is still the public address, the private DNS zone is missing or not linked to that virtual network. After that, check the network security group rules.

## Safer releases with deployment slots
A deployment slot is a second running copy of an App Service app with its own address. It needs the Standard tier or higher. You deploy to a staging slot, test it, and then swap it with production. Before the swap, Azure starts the new version with the production settings and warms it up, so users do not meet a cold app. If something is wrong, swap again to go back. Some settings must stay with their slot, such as the connection string of a test database. Mark those as slot settings, otherwise they move with the app. A swap does not undo database changes, so the old and the new code must both work with the current schema. Slots also share the plan's machines, so a load test on staging can slow production.

```bash
az webapp deployment slot create --name orders-web-example \
  --resource-group orders-prod --slot staging
az webapp config appsettings set --name orders-web-example \
  --resource-group orders-prod --slot staging \
  --slot-settings DATABASE_NAME=orders_staging
az webapp deployment slot swap --name orders-web-example \
  --resource-group orders-prod --slot staging --target-slot production
```

### Key points

- The database setting was a normal app setting, so it moved with the app during the swap.

### Questions

Question: After a swap, the production app started using the staging database. What was set up wrong?
Answer: The database setting was a normal app setting, so it moved with the app during the swap. It should be marked as a slot setting on both slots, so each slot keeps its own value.
