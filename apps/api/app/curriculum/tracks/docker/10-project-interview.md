---
title: A project from laptop to server, and interview preparation
level: advanced
---

## Project part 1: a link shortener with three services
Now you build something complete. A link shortener takes a long address and gives back a short one. It needs an API, a database and a web server in front. This part covers the code, the images and the Compose project on your laptop. The next part brings it to a server.

### The plan

```text
browser -> web (nginx, port 8080) -> api (Flask, port 8000) -> db (PostgreSQL)
             network: front             front + back             back
```

Only `web` has a published port. The database can be reached only by the API. The password comes from a file.

```text
links/
  compose.yaml
  .gitignore            (contains: secrets/)
  secrets/db_password.txt
  api/  Dockerfile  .dockerignore  requirements.txt  app.py  migrate.py
  web/  Dockerfile  nginx.conf  index.html
```

### The API

The file `requirements.txt` holds `flask`, `gunicorn` and `psycopg[binary]`, each with a version. This is `app.py`:

```python
import os
import secrets

import psycopg
from flask import Flask, abort, jsonify, redirect, request

app = Flask(__name__)


def connect():
    with open(os.environ["DB_PASSWORD_FILE"], encoding="utf-8") as file:
        password = file.read().strip()
    return psycopg.connect(
        host="db",
        dbname="links",
        user="links",
        password=password,
        connect_timeout=3,
    )


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.post("/api/links")
def create():
    target = (request.get_json(silent=True) or {}).get("target", "")
    if not target.startswith(("http://", "https://")):
        abort(400, "target must be a web address")
    code = secrets.token_urlsafe(5)
    with connect() as db:
        db.execute(
            "INSERT INTO links (code, target) VALUES (%s, %s)", (code, target)
        )
    return jsonify(code=code), 201


@app.get("/r/<code>")
def follow(code):
    with connect() as db:
        row = db.execute(
            "UPDATE links SET hits = hits + 1 WHERE code = %s RETURNING target",
            (code,),
        ).fetchone()
    return redirect(row[0]) if row else abort(404)
```

And `migrate.py`, which prepares the table and can run any number of times:

```python
from app import connect

with connect() as db:
    db.execute(
        "CREATE TABLE IF NOT EXISTS links ("
        " code text PRIMARY KEY, target text NOT NULL,"
        " hits bigint NOT NULL DEFAULT 0)"
    )
print("schema is ready")
```

The health check does not ask the database. If the database is slow, the API itself is not broken.

### The images

`api/Dockerfile` follows the pattern from the lesson on Python:

```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.13-slim AS build
RUN python -m venv /venv
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    /venv/bin/pip install -r requirements.txt

FROM python:3.13-slim
ENV PATH="/venv/bin:$PATH" PYTHONUNBUFFERED=1
WORKDIR /app
COPY --from=build /venv /venv
COPY app.py migrate.py ./
USER 10001
CMD ["gunicorn", "app:app", "--bind", "0.0.0.0:8000", "--workers", "2", \
     "--worker-tmp-dir", "/dev/shm"]
```

`web/Dockerfile` has `FROM nginxinc/nginx-unprivileged:1.29` and two `COPY` lines: the configuration goes to `/etc/nginx/conf.d/default.conf`, and the page to `/usr/share/nginx/html/`. The configuration passes two paths on:

```nginx
server {
  listen 8080;
  root /usr/share/nginx/html;
  location ~ ^/(api|r)/ {
    proxy_pass http://api:8000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

### The Compose file

```yaml
name: links
services:
  web:
    build: ./web
    ports: ["127.0.0.1:8080:8080"]
    networks: [front]
    depends_on:
      api: { condition: service_healthy }
  api:
    build: ./api
    environment: { DB_PASSWORD_FILE: /run/secrets/db_password }
    secrets: [db_password]
    networks: [front, back]
    healthcheck:
      test: ["CMD", "python", "-c",
        "import urllib.request as u; u.urlopen('http://localhost:8000/health')"]
      interval: 5s
      retries: 5
    depends_on:
      migrate: { condition: service_completed_successfully }
  migrate:
    build: ./api
    command: ["python", "migrate.py"]
    environment: { DB_PASSWORD_FILE: /run/secrets/db_password }
    secrets: [db_password]
    networks: [back]
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: links
      POSTGRES_DB: links
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes: ["dbdata:/var/lib/postgresql/data"]
    networks: [back]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U links"]
      interval: 5s
      retries: 10

networks:
  front:
  back: { internal: true }
volumes:
  dbdata:
secrets:
  db_password: { file: ./secrets/db_password.txt }
```

### Start and test

```bash
mkdir -p secrets && openssl rand -hex 16 > secrets/db_password.txt
docker compose up -d --build --wait
curl -s -X POST localhost:8080/api/links \
  -H 'Content-Type: application/json' -d '{"target": "https://example.com/a"}'
curl -si localhost:8080/r/THE-CODE | head -5
docker compose exec db psql -U links -c 'SELECT * FROM links'
```

The first request returns a JSON object with a code. Put it in the second line, and you get status 302 with a header `Location`. The table shows `hits` with the value 1.

Now prove that the data survives: `docker compose down`, then `up` again, and the link still works. Prove the separation: `docker compose exec web getent hosts db` finds nothing, because `web` is not in the network `back`.

### Exercise

The database logs `password authentication failed for user "links"` after you deleted the folder `secrets`, created a new password and started again. Why, and what do you do in development?

### Solution

PostgreSQL reads `POSTGRES_PASSWORD_FILE` only when it creates an empty data directory. The volume still holds the database with the old password. In development, remove the data with `docker compose down -v` and start again. In production, change the password inside the database first, with `ALTER ROLE links PASSWORD '...'`, and then the file.

### Key points

- Only the proxy is published, and networks separate the database from it.
- A migration service runs once between the database and the API.
- The password is a file that is not in Git.
- Test the survival of data and the separation of networks, and do not just assume them.

### Questions

Question: Why does the migration run in its own service and not in the start command of the API?
Answer: It must run once before the API starts, also when several copies of the API exist. As its own service it has a clear end and exit code. If it fails, Compose does not start the API, and the old schema problem is visible at once.

Question: Why does the web container listen on port 8080 and not on 80?
Answer: The image runs nginx as a normal user. A high port works without root rights on every platform. Which port the outside sees is decided when it is published, or by the proxy in front.

Question: You changed the password file, but the database still wants the old password. Why?
Answer: The official image uses the password variable only for the first start with an empty data directory. After that, the password is stored in the database itself. Change it there with ALTER ROLE.

## Project part 2: pipeline, server and updates
The link shortener works on your laptop. For real users it needs a repeatable build, a server that survives a reboot, updates without surprises, and a way back. Everything here works with one server and plain Docker, which is enough for many projects.

### The pipeline

Every change goes through the same steps. The syntax of pipelines differs, but the commands are the same everywhere:

```bash
set -euo pipefail
export TAG=$(git rev-parse --short=12 HEAD)
IMG=registry.example.com/links

for part in api web; do
  docker build --pull -t "$IMG-$part:$TAG" "./$part"
  trivy image --exit-code 1 --ignore-unfixed --severity CRITICAL "$IMG-$part:$TAG"
done

mkdir -p secrets && openssl rand -hex 16 > secrets/db_password.txt
files="-f compose.yaml -f compose.prod.yaml"
docker compose -p "ci-$TAG" $files up -d --no-build --wait
curl -fsS localhost:8080/api/links -H 'Content-Type: application/json' \
  -d '{"target": "https://example.com"}'
docker compose -p "ci-$TAG" $files down -v

docker push "$IMG-api:$TAG"
docker push "$IMG-web:$TAG"
```

First both images are built and scanned. Then the test starts all services from exactly these images, with the production file that you see below, and sends a real request. Only then are they pushed. `curl -f` fails for an HTTP error, and `set -e` then stops the script. The tag is the commit, so every image can be traced to its source. Never build again for production, because the result could differ from what was tested.

### The server

1. Install Docker Engine from its repository, and let the system install security updates.
2. Write `/etc/docker/daemon.json`:

```json
{
  "log-driver": "local",
  "log-opts": { "max-size": "20m", "max-file": "5" },
  "live-restore": true
}
```

3. Allow only the ports 22, 80 and 443 in the firewall of the provider.
4. Create a user for deployments with an SSH key, and a token for the registry that can only pull.

The production file changes a few things. It uses finished images, restarts and limits:

```yaml
# compose.prod.yaml
services:
  web:
    image: registry.example.com/links-web:${TAG:?}
    restart: unless-stopped
    mem_limit: 128m
  api:
    image: registry.example.com/links-api:${TAG:?}
    restart: unless-stopped
    mem_limit: 256m
    read_only: true
    tmpfs: ["/tmp"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    stop_grace_period: 30s
  migrate:
    image: registry.example.com/links-api:${TAG:?}
  db:
    restart: unless-stopped
    mem_limit: 512m
```

For HTTPS, put a proxy in front that gets certificates by itself, such as Caddy or Traefik, and let it publish 80 and 443. `web` then stays bound to `127.0.0.1`, or loses its port completely.

### Deploying and rolling back

```bash
#!/usr/bin/env bash
set -euo pipefail
cd /srv/links
export TAG="$1"
files="-f compose.yaml -f compose.prod.yaml"

docker compose $files pull web api migrate
docker compose exec -T db pg_dump -U links -Fc links > "backup/before-$TAG.dump"
docker compose $files up -d --no-build --wait
echo "$TAG" >> releases.log
```

For the very first start, run only the `up` line, because there is no database to back up yet. `pull` comes first, so that the download does not lengthen the interruption. `--no-build` makes sure that the server never builds by accident. `--wait` fails if a service does not become healthy, and then the script ends with an error. A rollback is the same script with the tag before: `./deploy.sh "$(tail -2 releases.log | head -1)"`.

A rollback of the program is easy, but the database does not go back with it. So change the schema in small steps that the old version survives: first add a column, then use it, and remove the old one only in a later release.

During `up`, the API is replaced, and for a few seconds there is no answer. For many internal tools this is fine. To avoid it on one server, start the new version beside the old one under another name, wait until it is healthy, switch the proxy, and stop the old one. This is called **blue-green deployment**.

### Operating it

- **Backups**: a nightly `pg_dump`, copied to another place, and a restore test every month.
- **Monitoring**: ask `/health` from outside, and watch the disk, the memory and the number of restarts. A program such as cAdvisor delivers numbers per container.
- **Cleaning**: a weekly `docker image prune -a -f --filter "until=336h"`.
- **Updates**: rebuild every week with `--pull`, even without a change in the code.

### Where one server ends

One machine is a single point of failure. If it breaks, everything is down until you have restored it elsewhere. Write down how, and try it once. When you need several machines, automatic replacement, updates without interruption for many services, or scaling by load, use an **orchestrator**. Docker Swarm is built in and simple, and it reads a kind of Compose file. Kubernetes can do much more, and it is what most companies use. Your images need no change for it. Everything that you learned about images, signals, health, limits and logs applies there as well.

### Exercise

After a release, users report errors. `docker compose ps` shows `api` as `Restarting`, and the log says `column "owner" does not exist`. The migration of this release was forgotten. What do you do first, and what do you change so that it cannot happen again?

### Solution

First restore the service: run the deployment script with the tag of the last release. Because no migration ran, the old program fits the old schema. Then repair the release: add the migration to `migrate.py`, test, and deploy again. To prevent it, the pipeline should start with the schema of the last release and then run migration and tests against it. In addition, the test must use the new column. And `--wait` in the deployment script reports the failed start at once, so the script could go back by itself.

### Key points

- Build and test once, tag with the commit, and run exactly this image in production.
- Pull before replacing, back up before migrating, and wait for health afterwards.
- A rollback is the start of the previous tag, if the schema still fits it.
- One server is enough until it must not fail, and then an orchestrator takes over.

### Questions

Question: Why should the image not be built again for production?
Answer: A second build can give another result, because base images and packages may have changed in the meantime. Only the image that passed the tests is known to work. So the same digest moves through all environments, and only the configuration differs.

Question: How do you roll back a release with Docker Compose?
Answer: Every release has a unique tag, and the Compose file takes the tag from a variable. I run up with the previous tag, and Compose recreates only the changed services. The condition is that the database schema still works with the old version, so migrations must be backward compatible.

Question: How can you release without downtime on a single server?
Answer: Start the new version next to the old one, wait for its health check, let the proxy send new requests to it, and stop the old version after its open requests are finished. Both versions must work with the same database schema during this time.

Question: When is one server with Compose no longer enough?
Answer: When the failure of the machine is not acceptable, when the load needs several machines, or when many teams release many services and need updates without interruption. Then an orchestrator such as Kubernetes places, replaces and scales the containers.

## Quick review and facts that surprise people
Interviews about Docker rarely ask for commands alone. They want to hear that you understand what a container is, and that you have seen things go wrong. This lesson collects the central ideas in short sentences and the facts that catch people out.

### How to answer

Give the direct answer first, then the reason, then a case. For "What is a layer?": "A layer is a read-only set of file changes made by one build step. Images share layers, which saves space and transfer. That is also why deleting a file in a later step does not make the image smaller." Then stop and let the interviewer go deeper.

If you have not used something, say so and say how you would find out. "I have not run rootless mode in production. I know that the daemon runs as a normal user there, and I would first check the limits with networking."

### The map

| Topic | The sentence to remember |
|---|---|
| Container | a process with its own view, on the kernel of the host |
| Image | read-only layers plus a configuration, named by a digest |
| Tag | a movable label; `latest` is only the default one |
| Cache | the first changed step and all after it run again |
| Multi-stage | build with tools, ship without them |
| `CMD`, `ENTRYPOINT` | default that is replaced, and program that stays |
| Volume | data that lives longer than the container |
| Network | names work in networks that you created |
| Limits | memory kills, CPU slows down |
| Signals | process 1 gets SIGTERM, then 10 seconds, then SIGKILL |
| Security | no root, no capabilities, no socket, no secrets in images |

### Facts that surprise people

**`EXPOSE` opens nothing.** It is documentation. Only `-p` publishes.

**A published port ignores `ufw`.** The rules of Docker come first.

**An unhealthy container is not restarted** by the plain engine.

**`depends_on` does not wait until a service is ready**, unless you ask for `service_healthy`.

**`docker stop` can lose data**, when the shell form of `CMD` hides the signal from the program.

**A build argument is not secret.** It appears in the history.

**A volume is filled from the image only once**, when it is empty.

**`docker compose down` keeps the data**, and `down -v` deletes it.

**Restarting a container does not load a new image or new variables.** You must create it again.

**`docker commit` works, but nobody should use it for releases**, since there is no recipe.

**`COPY folder/ .` copies the contents**, not the folder.

### Compare in one sentence

| Pair | Difference |
|---|---|
| image and container | package, and running instance |
| `COPY` and `ADD` | plain copy, and copy that unpacks archives and fetches URLs |
| `run` and `exec` | new container, and new process in an existing one |
| `stop` and `kill` | SIGTERM with a waiting time, and SIGKILL at once |
| `save` and `export` | image with layers, and files of a container |
| volume and bind mount | managed by Docker, and a path of the host |
| bridge and host network | own network with published ports, and the network of the host |
| `ARG` and `ENV` | build only, and also in the container |
| dangling and unused image | no tag, and no container |
| Compose and Kubernetes | one machine from one file, and a cluster that repairs itself |

### Reading a Dockerfile aloud

A frequent task: "What is wrong with this file?" Go through it with a fixed list, and say each point aloud.

1. Is the base named with a version, and is it slim enough?
2. Does the order use the cache: package list, installation, source?
3. Are `update` and `install` in one `RUN`, and is there anything to clean?
4. Are there secrets in `ARG`, `ENV` or copied files? Is there a `.dockerignore`?
5. Are compilers left in the final image?
6. Is there a `USER`?
7. Is `CMD` in the exec form, and does the program stay in the foreground?

### Exercise

Review this file aloud, and then write a better one: `FROM node`, `COPY . /app`, `WORKDIR /app`, `RUN npm install`, `ENV API_KEY=abc123`, `EXPOSE 3000`, `CMD npm start`. The entry file is `server.js`, and there is no build step.

### Solution

The base has no version and is the large variant. `COPY` comes before the installation, so every change installs all packages again, and without a `.dockerignore` the local `node_modules` is copied too. `npm install` can change versions. The key is stored in the image. There is no user, and the shell form with `npm` in between keeps the signal from the program.

```dockerfile
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

The key is given at run time, best as a mounted file. If the old image was ever pushed, the key must be replaced, because it can still be read from the old layers.

### Key points

- Answer directly, give the reason, name a case, and stop.
- Most surprises come from layers, signals, networks and the difference between restart and create.
- Review a Dockerfile with a fixed list.
- A secret that was in an image must be replaced, not only removed.

### Questions

Question: Explain Docker to a manager in three sentences.
Answer: Docker packs an application with everything it needs into one image. The same image runs on every laptop and server, so what was tested is exactly what goes live. This makes releases faster and safer, because nothing is installed on the server at release time.

Question: Is a container secure by default?
Answer: Reasonably, but not completely. Docker removes many rights of root and filters system calls, but the kernel is shared and many images run as root. For production I add a normal user, drop capabilities, use a read-only file system, and never mount the Docker socket.

Question: You changed an environment variable in the Compose file and ran docker compose restart. The old value is still used. Why?
Answer: restart only stops and starts the existing containers, whose settings were fixed at creation. docker compose up -d compares the file with the containers and creates the changed ones again.

Question: What is the difference between docker save and docker export?
Answer: save writes an image with all its layers, tags and configuration into an archive that docker load can read. export writes only the current files of a container, without history and configuration.

## Longer scenarios and a study plan
The second half of an interview often starts with "Imagine that...". There is no single right answer. The interviewer wants to see an order in your thinking: you ask, you form an idea, you test it with a command, and you speak about prevention. Here are the typical cases with full answers.

### A frame for every incident

1. **Ask**: since when, for whom, and what changed?
2. **Restore first**: a rollback is often faster than understanding.
3. **Look**: state, logs, limits, network, from the container outward.
4. **Explain** the cause with evidence.
5. **Prevent**: a test, a limit, an alarm.

### Scenario: the API dies every night at two

`docker ps -a` shows exit code 137, and `docker inspect` shows `OOMKilled: true`. At two o'clock a report job runs. "I would look at the memory over time. A jump at two points to the job, a slow rise over days to a leak. For the job, I would load the data in pieces instead of all at once, and move it into a container of its own with its own limit, so that it cannot hurt the API. Raising the limit is only a stopgap." Add that 137 without `OOMKilled` would point to a stop that took too long.

### Scenario: the image has 2 GB and a build takes 15 minutes

"First I measure: `docker history` for the size, and `--progress=plain` for the time per step. I expect the package installation after `COPY . .`, a full base image and compilers in the final stage. I would copy the package files first, add a `.dockerignore`, use cache mounts, and split the file into two stages. In the pipeline, I would check whether there is a cache at all and store it in the registry." If you can, name an example with numbers from your own work.

### Scenario: it works locally, but not in the pipeline

"I ask what is different. The processor type, if the laptops have ARM. Files that are on my disk but not in Git, and so not in the context. A moving tag, so I compare digests. Secrets that are missing there. And time: a laptop is faster or slower, so a missing health check shows up as a race."

### Scenario: containers reach each other sometimes

"The symptom 'sometimes' makes me think of several copies behind one name, one of which is broken, or of a client that keeps an old address after a container was replaced. I look at `docker network inspect`, resolve the name several times from inside, and test every address by itself. nginx, for example, resolves a name in `proxy_pass` only at its start, so after a replacement of the API it may need a reload."

### Scenario: a password was pushed in an image

"The password is known, so I replace it first. That is the only step that really helps. Then I delete the image from the registry, look at the access log, and check the history of Git. I build with a secret mount from now on, and the pipeline scans for secrets. Rebuilding without the line is not enough, because the old layers may already be on other machines."

### Scenario: design the setup for a small company

"Three services, one server at first. A Compose project with images from our own registry, tagged with the commit. A proxy with automatic certificates is the only public part. The database could run in a container with a volume and backups, but I would rather use a managed one if the company has no one for operations. Logs with limits and sent to a central place. Rebuild every week. I would write down when we move to Kubernetes: when one server is not enough or its failure costs too much."

### Questions you can ask back

Good candidates ask too: How do you build and release today? Who updates the base images? How long does a build take? What happens when a server fails? The answers tell you a lot about the job.

### A plan for one week

| Day | Do this without notes |
|---|---|
| 1 | explain a container, an image and a layer aloud; read the first two chapters again |
| 2 | write Dockerfiles for Python and Node from memory, with two stages |
| 3 | build the project of this chapter from an empty folder |
| 4 | break it: wrong port, wrong password, too little memory, and find each fault |
| 5 | create a container with `unshare`, and read the files in `/sys/fs/cgroup` |
| 6 | harden the project: user, capabilities, read-only, scan |
| 7 | answer the questions of all lessons aloud, and mark the weak ones |

Day 4 is the most useful. In an interview you can then say "I have seen this", and it is true.

### Exercise

Prepare an answer of about one minute: "A container uses 100 percent CPU, and the service is slow. What do you do?"

### Solution

"First I check with `docker stats` whether it is at its limit, because 100 percent means one full core. Then I ask whether the load rose or the program changed, by comparing the number of requests and the time of the last release. If the release is the cause, I roll back. If not, I look inside: `docker top` for the process, then a profiler or a thread dump of the language. If the limit is simply too small, I see it in the counter `nr_throttled` of the cgroup, and I raise the limit or start more copies. At the end I add an alarm on throttling, so that we see it before the users do."

### Key points

- Ask what changed, restore the service, and then search for the cause.
- Name the command that proves your idea.
- End each scenario with prevention.
- Practice by breaking your own project.

### Questions

Question: A deployment fails on one of five servers only. The image is the same tag. What do you check?
Answer: Whether it is really the same image, by comparing digests, since a tag can move and a server may have an old local copy. Then the differences of the machine: processor type, free disk space, kernel and Docker version, configuration files and the network path to the database.

Question: Would you run a production database in a container?
Answer: It is possible and works well with a volume, fixed versions, limits and tested backups. The container is not the hard part, operation is: failover, updates and restores. If the team has no experience with that, a managed database is the better choice. For development and tests, containers are ideal.

Question: How would you reduce the time from commit to running version from 30 to 5 minutes?
Answer: Measure each step first. Usually the build cache is missing in the pipeline, the order in the Dockerfile is wrong and tests run one after the other. I would fix the order, store the cache in the registry, run tests in parallel, and make the image small so that pulling is quick.

Question: What do you do if a vulnerability in a base image is in the news today?
Answer: Find out which images contain the package, from the SBOMs or a scan of the registry. Rate whether it can be reached in our services. Then rebuild with the fixed base, starting with public services, test, release, and check with a new scan. Until then, a rule in the proxy or firewall may reduce the risk.
