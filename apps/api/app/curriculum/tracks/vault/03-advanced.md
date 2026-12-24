---
title: In depth
level: advanced
---

## Sealing and unsealing
Vault encrypts all data before it writes it to storage. The encryption key is protected by a root key, and a freshly started Vault does not have it. This state is called sealed: it knows where the data is but cannot read it. To unseal the classic way, several people enter their parts of a split key, for example three of five, so nobody can do it alone. With auto-unseal, a cloud key service or hardware device decrypts the root key at start. That is practical when servers restart often. It also makes a new dependency: if that key is deleted, your data is gone, even with a perfect backup. So protect the key, test a full restore, and plan how applications behave while Vault is down.

```hcl
seal "awskms" {
  region     = "eu-central-1"
  kms_key_id = "alias/vault-unseal"
}

storage "raft" {
  path    = "/opt/vault/data"
  node_id = "vault-1"
}
```

### Key points

- Servers can restart without several people being present.

### Questions

Question: What do you win and what do you risk when you change from manual unsealing to auto-unseal with a cloud key?
Answer: Servers can restart without several people being present. But Vault now depends on that key service, and if the key is lost or deleted the data cannot be decrypted, not even from a backup.

## The first secret and safe rotation
To read secrets, an application must first prove who it is. If it uses a stored credential for that, you have only moved the problem. This is called the secret zero problem. The best answer is an identity from the platform, which nobody has to store. If you must hand over a credential, use response wrapping: Vault gives a token that opens the real secret once and ends soon. If someone opened it earlier, your own attempt fails, and you know about the theft.

Rotation is the other half. Changing a shared password breaks every program that still has the old one. Let two versions work at the same time: create the new one, move all users to it, check that the old one is no longer used, then remove it. Practice this before an emergency.

```bash
vault write -wrap-ttl=60s -f auth/approle/role/shop/secret-id
vault unwrap "$WRAPPING_TOKEN"
```

### Key points

- Allow two valid credentials for a while.

### Questions

Question: How do you replace a password that ten services use without an outage?
Answer: Allow two valid credentials for a while. Create the new one, move the services to it one by one, confirm in the logs that nobody uses the old one, and only then disable it.
