---
title: Going further
level: intermediate
---

## Layer order decides build speed
Docker builds an image as a stack of layers and reuses a cached layer when the instruction and its inputs have not changed. Once one step changes, every step after it runs again. So put things that rarely change first and things that change often last. For most apps this means copying only the dependency list, installing dependencies, and copying the source code after that. A `.dockerignore` file also helps, because it keeps items such as `.git` and local build folders out of the build, so they cannot break the cache.

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["node", "server.js"]
```

### Key points

- Source code changes often, and a changed step makes every later step run again.

### Questions

Question: Why do you copy the dependency list and install packages before you copy the rest of the source code?
Answer: Source code changes often, and a changed step makes every later step run again. With the install step first, a code edit reuses the cached dependencies and only the later steps are rebuilt.

## Volumes and bind mounts
Data that must outlive a container needs a mount. A named volume is storage that Docker manages, and it is the usual choice for a database. A bind mount shows a folder from the host inside the container, which suits local development because edits appear at once. A bind mount depends on the host's paths and file permissions, so it is less portable. Remember that a mount hides whatever the image had at that path. Also, a volume is not a backup: delete the volume and the data is gone.

```bash
docker volume create pgdata
docker run -d --name db -e POSTGRES_PASSWORD=example \
  --mount type=volume,src=pgdata,dst=/var/lib/postgresql \
  postgres:18
docker run --rm --mount type=bind,src="$PWD",dst=/app -w /app node:24-slim node test.js
```

### Key points

- Use a named volume for data that must survive container replacement, such as database files, because Docker manages it and it does not depend on host paths.

### Questions

Question: When would you choose a named volume, and when a bind mount?
Answer: Use a named volume for data that must survive container replacement, such as database files, because Docker manages it and it does not depend on host paths. Use a bind mount when the container should see files from the host, such as source code during development.

## Container networks and names
Containers on the same user-defined network can reach each other by container name, because Docker runs a small DNS service for that network. You do not need to publish ports for this traffic. The default `bridge` network does not give you name lookup, which is one reason to create your own. Do not store a container's IP address in configuration, since it can change when the container is replaced. Separate networks also limit who can talk to whom, for example by keeping the database off the network that the public proxy uses.

```bash
docker network create shop
docker run -d --name cache --network shop redis
docker run --rm --network shop redis redis-cli -h cache ping
```

### Key points

- On a user-defined network Docker resolves container names, so the name keeps working when a container is replaced and gets a new address.

### Questions

Question: Two containers must talk to each other. Why put them on a user-defined network instead of using IP addresses?
Answer: On a user-defined network Docker resolves container names, so the name keeps working when a container is replaced and gets a new address. It also avoids publishing ports and limits access to containers on that network.

## Running several services with Compose
Docker Compose describes a group of services, networks and volumes in one YAML file, so `docker compose up` starts the whole set. Each service can reach the others by service name. By default `depends_on` only waits until the other container has started, which is earlier than the moment a database accepts connections. Add a health check and `condition: service_healthy` when the order matters. The app should still retry its connections, because a database can also restart later.

```yaml
services:
  api:
    build: .
    ports:
      - "127.0.0.1:8000:8000"
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:18
    environment:
      POSTGRES_PASSWORD: example
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      retries: 10
```

### Key points

- Plain depends_on waits only for the container to start, not for the database to be ready.

### Questions

Question: Your API has depends_on for the database, yet it still crashes at startup with a refused connection. Why, and what do you change?
Answer: Plain depends_on waits only for the container to start, not for the database to be ready. Add a health check with the service_healthy condition, and make the API retry its connection.
