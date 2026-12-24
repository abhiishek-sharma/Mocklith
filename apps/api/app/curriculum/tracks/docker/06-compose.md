---
title: Docker Compose
level: intermediate
---

## A first Compose file
Your application needs an API, a database and a cache. With `docker run` this means a network, a volume and three long commands, in the right order, on every laptop. **Docker Compose** puts all of it into one file, and one command starts the whole set.

### The file

Save this as `compose.yaml` in the root of your project:

```yaml
services:
  api:
    build: ./api
    ports:
      - "127.0.0.1:8000:8000"
    environment:
      DATABASE_URL: postgresql://postgres:change-me@db:5432/shop
      CACHE_URL: redis://cache:6379
    depends_on:
      - db
      - cache

  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: change-me
      POSTGRES_DB: shop
    volumes:
      - dbdata:/var/lib/postgresql/data

  cache:
    image: redis:8

volumes:
  dbdata:
```

A **service** is one part of the application, described by an image and its settings. `build: ./api` says that the image is built from the Dockerfile in this folder. `image:` names a finished one. The other keys have the same meaning as the options of `docker run`. Named volumes must also be listed at the top level, under `volumes`.

You see no network, because Compose creates one for the project and connects all services to it. There, the name of a service is its host name. That is why the API reaches the database at `db:5432`.

Write ports in quotes. YAML could otherwise read something like `22:22` as a number in base 60. And note that older files start with a line `version: "3.8"`. Compose ignores it today and prints a warning, so leave it out.

### The commands

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f api
docker compose exec db psql -U postgres shop
docker compose down
```

| Command | Effect |
|---|---|
| `up` | creates what is missing and starts everything |
| `up -d` | the same in the background |
| `up --build` | builds the images first |
| `ps` | shows the services of this project |
| `logs -f api` | follows the log of one service |
| `exec api sh` | a command in the running container |
| `run --rm api pytest` | a new container of a service for one command |
| `stop`, `start` | stops and starts without removing |
| `down` | removes containers and networks |
| `down -v` | also removes the named volumes, so the data |
| `config` | prints the final file, with all values filled in |

`up` compares the file with what is running. Only services whose settings or image changed are created again. So after a change in the file, you just run `up -d` once more. A changed source file is not noticed without `--build`.

> `docker compose down -v` deletes your database. It is good for a fresh start on a laptop. Never type it on a server.

### Compose and docker-compose

The old tool was a separate program, called with a hyphen: `docker-compose`. The current one is a plugin of the Docker command line, called with a space. The old one is no longer maintained. Files named `docker-compose.yml` still work, but `compose.yaml` is the preferred name.

### The project name

Compose groups everything under a **project name**, by default the name of the folder. Containers are named `shop-api-1`, the network `shop_default`, the volume `shop_dbdata`. This has consequences:

- Two copies of a project in different folders do not disturb each other, apart from published ports.
- If you rename the folder, Compose looks for a volume with a new name, and your database seems empty. Fix the name with a top-level line `name: shop`, or with the option `-p`.

### Reading the errors

| Message | Meaning |
|---|---|
| `no configuration file provided: not found` | wrong folder or file name |
| `service "x" refers to undefined volume` | the volume is missing at the top level |
| `yaml: line 12: did not find expected key` | wrong indentation, never use tabs |
| `Bind for 127.0.0.1:8000 failed` | the port is taken |
| `Found orphan containers` | the project has containers of a service that is no longer in the file |

For the last one, `docker compose up -d --remove-orphans` cleans up.

### Exercise

Turn these commands into a Compose file: `docker network create blog`, `docker run -d --name web --network blog -p 8080:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.29` and `docker run -d --name stats --network blog -v statsdata:/data -e SITE=http://web stats-tool:2`.

### Solution

```yaml
services:
  web:
    image: nginx:1.29
    ports:
      - "8080:80"
    volumes:
      - ./site:/usr/share/nginx/html:ro
  stats:
    image: stats-tool:2
    environment:
      SITE: http://web
    volumes:
      - statsdata:/data

volumes:
  statsdata:
```

The network needs no entry, because Compose creates one. A path that starts with `./` is a bind mount, relative to the file. A plain name is a volume.

### Key points

- One file describes services, volumes and networks, and `docker compose up` makes reality match it.
- Services reach each other by service name and container port.
- `up` recreates only what changed, and `--build` is needed for new source code.
- `down` keeps named volumes, `down -v` deletes them.

### Questions

Question: What does docker compose up do when the application is already running?
Answer: It compares the file with the existing containers. Services with a changed image or changed settings are created again, missing ones are created, and the others are left alone. So the same command is used for the first start and for changes.

Question: How do services in a Compose project find each other?
Answer: Compose creates a network for the project and connects every service to it. Docker's DNS resolves the service name to the address of its container. The connection uses the port inside the container, and no port has to be published.

Question: What is the difference between docker compose stop and docker compose down?
Answer: stop ends the containers but keeps them, so start continues with the same ones. down removes the containers and the network of the project. Named volumes stay in both cases, unless you add -v to down.

Question: You renamed the project folder and the database is empty. What happened?
Answer: The project name comes from the folder, and it is part of the volume name. Compose created a new volume under the new name. The old one still exists. Set a fixed name in the file or with -p, and the old volume is used again.

## Variables, configuration files and secrets in Compose
The same Compose file should work on every laptop and on the test server. Passwords and versions differ. If you write them into the file, they end up in Git. Compose has several ways to bring values in from outside, and they are easy to confuse.

### Two different things: the file and the container

First, there are variables **in the Compose file**. `${TAG}` is replaced by a value before Compose does anything else. This is called **interpolation**. Second, there are variables **in the container**, set with `environment` or `env_file`. A value does not move from one to the other by itself.

```yaml
services:
  api:
    image: registry.example.com/shop-api:${TAG:-dev}
    environment:
      LOG_LEVEL: ${LOG_LEVEL:-info}
      DATABASE_URL: ${DATABASE_URL:?set DATABASE_URL in .env}
    env_file:
      - api.env
```

| Form | Meaning |
|---|---|
| `${X}` | the value of X, or empty with a warning |
| `${X:-info}` | the value, or `info` if X is missing or empty |
| `${X:?message}` | stops with the message if X is missing or empty |
| `$$` | a real dollar sign |

The values for the interpolation come from your shell and from a file `.env` beside the Compose file. The shell wins. The file `.env` looks like this:

```text
TAG=2.4.1
DATABASE_URL=postgresql://postgres:change-me@db:5432/shop
```

`.env` belongs into `.gitignore`. Commit a file `.env.example` with the names and harmless values instead, so that new colleagues know what is needed.

`env_file` is different. Each line of that file becomes a variable in the container. It is not used for `${...}` in the Compose file. If a name appears in both, `environment` wins over `env_file`, and both win over `ENV` in the image.

`docker compose config` shows the file with all values filled in. Use it whenever a value is not what you expect. Do not paste its output into a public ticket, since it contains the passwords.

### Files instead of variables

Environment variables are easy, but not very private. They appear in `docker inspect`, they are passed on to child processes, and error reports often include them. A file that only the program reads is better. Compose calls this a **secret**:

```yaml
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password
  api:
    build: ./api
    environment:
      DB_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password

secrets:
  db_password:
    file: ./secrets/db_password.txt
```

The file appears in the container under `/run/secrets/db_password`. Many official images accept a variable that ends in `_FILE` and read the value from that file. In your own program, a few lines do the same:

```python
import os
import tempfile


def read_setting(name, default=None):
    path = os.environ.get(name + "_FILE")
    if path:
        with open(path, encoding="utf-8") as file:
            return file.read().strip()
    return os.environ.get(name, default)


with tempfile.NamedTemporaryFile("w", delete=False) as file:
    file.write("not-a-real-password\n")

os.environ["DB_PASSWORD_FILE"] = file.name
os.environ["DB_USER"] = "shop"
print(read_setting("DB_PASSWORD"))
print(read_setting("DB_USER"), read_setting("DB_PORT", "5432"))
os.remove(file.name)
```

Output:
```text
not-a-real-password
shop 5432
```

`strip` matters, because editors add a line end to a file, and a password with an invisible line end is a famous source of wasted hours.

> In Compose on one machine, a secret from a file is only a read-only mount of that file. It is not encrypted. Protect the file on the host with its mode, for example 600, or fetch it from a secret store during the deployment.

### Configuration files

`configs` works in the same way for files that are not secret, such as the settings of a proxy. You can even write the content into the Compose file:

```yaml
services:
  proxy:
    image: nginx:1.29
    configs:
      - source: site
        target: /etc/nginx/conf.d/default.conf

configs:
  site:
    content: |
      server {
        listen 80;
        location / { proxy_pass http://api:8000; }
      }
```

### Exercise

A colleague wrote `POSTGRES_PASSWORD=change-me` into `.env` and expects it in the container. The Compose file has no `environment` for the service `db`. The database refuses to start and says that no password was given. Explain, and give two ways to fix it.

### Solution

`.env` only supplies values for `${...}` in the Compose file. Nothing passes it to the container. Either name the variable:

```yaml
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
```

Or add `env_file: .env`, which hands every line of the file to the container. The first way is better, since the container gets only what it needs.

### Key points

- `.env` fills in `${...}` in the Compose file, and `env_file` sets variables in the container.
- `environment` wins over `env_file`, and both win over `ENV` in the image.
- Use `${X:?message}` for values that must not be missing.
- Prefer secret files to variables for passwords, and never commit them.

### Questions

Question: What is the difference between .env and env_file in Compose?
Answer: The file .env is read by Compose to replace expressions such as ${TAG} in the Compose file. env_file lists files whose lines become environment variables inside the container. A value in .env reaches the container only if the Compose file passes it on.

Question: How do you make sure that nobody starts the project without a required setting?
Answer: Use the form ${NAME:?message} in the Compose file. Compose then stops with that message if the variable is missing or empty, instead of starting a container with an empty value.

Question: Why is a secret file better than an environment variable for a password?
Answer: Variables are visible in docker inspect, are inherited by child processes and often land in logs and error reports. A file is read only by the program that needs it, and it can have its own access rights. Many images support it with variables that end in _FILE.

Question: How do you find out which value Compose really uses?
Answer: Run docker compose config. It prints the complete file after all variables and override files were applied. The output contains secrets in plain text, so be careful where you paste it.

## Start order, networks, profiles and shared settings
The simple file from before has a weakness that shows up on the first cold start: the API begins before the database is ready and crashes. This lesson makes a Compose project robust, and shows how to keep a growing file in order.

### Started is not ready

A `depends_on` list only says that the container of the database is **started** before that of the API. PostgreSQL then needs some seconds to prepare its files. To wait for "ready", the database needs a **health check**, and the API must ask for it:

```yaml
services:
  api:
    build: ./api
    depends_on:
      db:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully
  migrate:
    build: ./api
    command: ["python", "migrate.py"]
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: change-me
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10
      start_period: 20s
```

`pg_isready` is a small program in the image that asks whether the server accepts connections. Docker runs it every 5 seconds. After the first success, the container counts as healthy. Failures during the `start_period` do not count.

The service `migrate` shows a second pattern: a job that must finish before the API starts, here the change of the database schema. `service_completed_successfully` waits for its end with exit code 0.

| Condition | Waits until |
|---|---|
| `service_started` | the container was started (the default) |
| `service_healthy` | its health check succeeds |
| `service_completed_successfully` | it ended with exit code 0 |

> This helps only at the start. If the database restarts at night, nobody starts the API again in the right order. So a program must also try again when a connection fails. A program that does this well needs hardly any start order.

### Networks in Compose

By default, all services share one network. To separate them, declare several:

```yaml
services:
  proxy:
    image: nginx:1.29
    ports: ["80:80"]
    networks: [front]
  api:
    build: ./api
    networks: [front, back]
  db:
    image: postgres:17
    networks: [back]

networks:
  front:
  back:
    internal: true
```

The proxy cannot reach the database, and the database cannot reach the internet. If two projects should talk to each other, one creates the network, and the other declares it with `external: true` and its full name.

### Profiles: services for some occasions

Not everybody needs the database tool or the load generator. A **profile** marks a service as optional:

```yaml
services:
  api:
    build: ./api
  adminer:
    image: adminer:5
    ports: ["127.0.0.1:8081:8080"]
    profiles: ["tools"]
```

`docker compose up -d` starts only the API. `docker compose --profile tools up -d` starts both. If you name the service directly, as in `docker compose run adminer`, its profile is switched on by itself.

### Avoiding repetition

Four services with the same settings for logs and restarts make a long file. YAML itself offers **anchors**. `&name` marks a block, `*name` inserts it, and `<<` merges it into a mapping. Compose ignores top-level keys that begin with `x-`, so they are a good place for such blocks.

```yaml
x-common: &common
  restart: unless-stopped
  logging:
    driver: local
    options:
      max-size: 10m
      max-file: "3"

services:
  api:
    <<: *common
    build: ./api
  worker:
    <<: *common
    build: ./api
    command: ["python", "worker.py"]
```

The merge is not deep. If `worker` had its own `logging` key, the whole block from `common` would be replaced. Between files, `extends` takes over a service, and `include` adds another complete Compose file, for example the one of a neighboring team.

### Several copies of a service

`docker compose up -d --scale worker=3` starts three containers of the worker. This works well for workers that read from a queue. A service with a fixed host port cannot be scaled this way, because the port can be used only once. Neither can a service with `container_name`, which is a good reason not to set that key.

The name of the service then resolves to all copies. But a client that looks the name up once and keeps the address will use only one of them. A proxy in front does better.

### Exercise

A project has the services `api`, `worker` and `queue`. The worker must start only after the queue accepts connections. The image `rabbitmq:4` has the command `rabbitmq-diagnostics -q ping`. In addition, a service `loadtest` should run only when somebody asks for it. Write the relevant parts.

### Solution

```yaml
services:
  queue:
    image: rabbitmq:4
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 6
      start_period: 30s
  worker:
    build: .
    command: ["python", "worker.py"]
    depends_on:
      queue:
        condition: service_healthy
  loadtest:
    build: ./loadtest
    profiles: ["test"]
```

The form `["CMD", ...]` runs the program directly, and `["CMD-SHELL", "..."]` runs a line in a shell.

### Key points

- Plain `depends_on` waits for the start only, and `service_healthy` waits for the health check.
- One-off jobs such as migrations use `service_completed_successfully`.
- The program must still handle a lost connection itself.
- Profiles make services optional, and `x-` blocks with anchors avoid repetition.

### Questions

Question: Your API has depends_on for the database but fails at the first start with "connection refused". Why?
Answer: The short form of depends_on waits only until the database container was started, not until the server accepts connections. Add a health check to the database and use the condition service_healthy. The API should also retry its connection.

Question: How do you run database migrations before the API starts, in Compose?
Answer: Define a service that runs the migration and ends. Let it depend on the healthy database, and let the API depend on it with the condition service_completed_successfully. If the migration fails, the API is not started.

Question: Why does --scale fail for a service with ports "8000:8000"?
Answer: Each copy would have to use port 8000 of the host, and a port can be used only once. Remove the fixed host port and put a proxy in front, or publish a range or a random port.

Question: What are Compose profiles used for?
Answer: For services that are not needed every time, such as admin tools, test data loaders or load tests. A service with a profile starts only when this profile is active or when the service is named directly.

## Development and tests with Compose
On a laptop you want changes to appear at once, with a debugger and open ports. In the pipeline you want a clean run of the tests that ends with a clear result. Both can use the same base file, with small additions.

### Override files

Compose reads `compose.yaml` and, if it exists, `compose.override.yaml`, and merges the two. So put what is valid everywhere into the first, and the comfort for development into the second.

```yaml
# compose.yaml
services:
  api:
    image: registry.example.com/shop-api:${TAG:-dev}
    build: ./api
    environment:
      LOG_LEVEL: info
```

```yaml
# compose.override.yaml
services:
  api:
    command: ["uvicorn", "main:app", "--reload", "--host", "0.0.0.0"]
    volumes:
      - ./api:/app
    ports:
      - "127.0.0.1:8000:8000"
    environment:
      LOG_LEVEL: debug
```

On a laptop, `docker compose up` uses both. On a server, you name the files, and then the override file is not read by itself:

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d
```

When files are merged, single values are replaced, mappings such as `environment` are combined by key, and lists such as `ports` are joined. The joining is a trap: you cannot remove a port in the second file by leaving it out. That is why the base file should contain only what everybody needs.

### Watch mode

A bind mount of the source has weak points: it is slower on macOS and Windows, it hides folders of the image, and it brings permission trouble. **Compose Watch** copies changed files into the running container instead:

```yaml
services:
  web:
    build: .
    develop:
      watch:
        - action: sync
          path: ./src
          target: /app/src
        - action: rebuild
          path: package.json
```

```bash
docker compose up --watch
```

| Action | What happens after a change |
|---|---|
| `sync` | the file is copied, and a tool in the container reloads |
| `sync+restart` | the file is copied and the container restarts |
| `rebuild` | the image is built and the container is replaced |

The user in the container must be able to write to the target folder.

### Commands for one task

`exec` works in a running container, `run` creates a new one:

```bash
docker compose exec api python manage.py shell
docker compose run --rm api pytest -q
docker compose run --rm --no-deps api ruff check .
```

`run` starts the services that the service depends on, but `--no-deps` prevents this. It does not publish the ports from the file, so it does not collide with a running copy. With `--rm`, the container is removed afterwards.

### Debugging

To use a debugger, publish its port in the override file only, and bind it to `127.0.0.1`. For Node this is `node --inspect=0.0.0.0:9229`, for Python for example `python -m debugpy --listen 0.0.0.0:5678`. Whoever reaches such a port can run any code in the container. So it must never exist in production.

### Tests in the pipeline

The strength of Compose in a pipeline is the real database. No imitation, no shared test server. The steps are always the same:

```bash
set -e
trap 'docker compose -p "ci-$BUILD_ID" down -v' EXIT
docker compose -p "ci-$BUILD_ID" build
docker compose -p "ci-$BUILD_ID" up -d --wait db
docker compose -p "ci-$BUILD_ID" run --rm api pytest -q
```

- `-p` gives each run its own project name, so that two runs on one machine do not disturb each other.
- `--wait` returns when the services are healthy, and fails if they do not get there.
- `run` returns the exit code of pytest, so the pipeline sees a failure.
- `trap ... EXIT` cleans up in every case, and `-v` is right here, because the data is only for this test.

Alternatively, `docker compose up --exit-code-from tests` starts everything, waits until the service `tests` ends, stops the rest and returns its exit code.

To make the test database faster, let it live in memory: `tmpfs: /var/lib/postgresql/data`. The data is gone at the end anyway.

### Example data

The official database images run all files from `/docker-entrypoint-initdb.d` at the **first** start, when the data folder is empty. Mount your schema and example data there. After a change in these files, nothing happens until you remove the volume with `docker compose down -v`, which surprises everybody once.

### Exercise

In the base file, a service publishes port 5432 of the database with `ports: ["5432:5432"]`. The production file should not publish it. A colleague writes `ports: []` for the database in `compose.prod.yaml`, but the port is still open. Explain, and propose a better structure.

### Solution

Lists are joined during the merge. An empty list added to the list of the base file changes nothing. Move the port to `compose.override.yaml`, which is used only in development. The base file then has no published port for the database, and the production file needs no exception. (There is a special YAML tag, `!reset`, that removes a value, but a base file without the port is easier to understand.)

### Key points

- `compose.override.yaml` is merged automatically, and `-f` selects files explicitly.
- Mappings are merged by key and lists are joined, so keep the base file minimal.
- Watch mode copies or rebuilds after a change, without a bind mount.
- In a pipeline, use a project name per run, `up --wait` and `down -v`.

### Questions

Question: How do you use one Compose project for development and production?
Answer: The base file holds what is common. An override file, which Compose reads automatically on laptops, adds bind mounts, open ports and debug settings. On the server, the files are named with -f, for example the base file and one for production.

Question: What is the difference between docker compose exec and docker compose run?
Answer: exec starts a process in a container that already runs. run creates a new container from the settings of the service for one command, starts its dependencies and does not publish its ports by default. Tests and migrations fit run, looking around fits exec.

Question: You changed the SQL file in docker-entrypoint-initdb.d, but the database does not have the new table. Why?
Answer: These scripts run only when the data directory is empty, so only at the very first start. The volume already holds a database. In development, remove it with docker compose down -v and start again. In production, use migrations.

Question: How do you get the result of tests in Compose back to the pipeline?
Answer: docker compose run returns the exit code of the command, so a failing test fails the step. With up, use --exit-code-from and the name of the test service. In both cases, clean up afterwards with down -v.
