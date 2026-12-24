---
title: In depth
level: advanced
---

## Bake into the image or set up at start
You must decide what goes into the image and what happens when a server starts. Everything baked in makes the start fast and safe, because a new server needs no downloads during an emergency. But each change needs a new image, and the build takes minutes. Setting up at start is flexible, but slow, and it fails when a package server is down, often just when you need more servers. A common middle way is a base image with the system and security agents, an application image on top of it, and only settings for the environment at start. Do not bake in settings for test or production, or you will test one image and run another.

### Key points

- New servers cannot finish their setup, so you cannot grow when you need it.

### Questions

Question: Your servers install their packages at every start. What happens during a sudden traffic peak when the package server is down, and what would you change?
Answer: New servers cannot finish their setup, so you cannot grow when you need it. Bake the packages into the image and leave only small settings, such as the environment name, for the start.

## Clean images and regular rebuilds
Everything on the build machine ends up in the image: tokens in files, shell history, SSH keys and log files. Anyone who can start a server from the image can read them. Use credentials only as environment variables or through the machine's own cloud identity, and clean up in a last step. Also remove what must be unique, such as the machine id and SSH host keys, or all servers will share them.

Images also get old. An image that was safe in spring has known holes in autumn. Rebuild on a schedule, even with no change of your own, scan the result, and replace running servers with new ones. Delete old images, but keep a few so that you can go back.

```bash
set -e
sudo rm -f /etc/ssh/ssh_host_*
sudo truncate -s 0 /etc/machine-id
sudo rm -rf /var/lib/cloud/instances/*
sudo apt-get clean
rm -f ~/.bash_history
```

### Key points

- They must be unique for each server.

### Questions

Question: Why should SSH host keys and the machine id be removed before the image is saved?
Answer: They must be unique for each server. If they stay in the image, every server has the same ones, so one stolen host key lets an attacker imitate them all, and tools that use the machine id mix the servers up.
