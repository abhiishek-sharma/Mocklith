---
title: A complete project
level: advanced
---

## Project: a notes service on one server
You put a small application on a server: an API in Python, a PostgreSQL database, and a proxy in front. Everything runs rootless under systemd, starts at boot, is backed up, and can be updated with a way back.

```text
notes/
  api/Containerfile  api/app.py  api/healthcheck.py
  api/requirements.txt
  quadlet/notes.network
  quadlet/notes-data.volume
  quadlet/notes-db.container
  quadlet/notes-api.container
  quadlet/notes-proxy.container
  systemd/notes-backup.service  systemd/notes-backup.timer
  proxy/nginx.conf
  deploy.sh
```

### Step 1: a user for the service

```bash
sudo useradd --create-home --shell /bin/bash notes
grep notes /etc/subuid /etc/subgid
sudo loginctl enable-linger notes
sudo machinectl shell notes@
```

The service has its own user, without `sudo` rights. If somebody breaks in, they reach only this application. Most systems add the number ranges by themselves, and `grep` checks it.

### Step 2: the API

```python
import os
from pathlib import Path

import psycopg
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()
PASSWORD = Path("/run/secrets/notes-db-password")


class Note(BaseModel):
    text: str = Field(min_length=1, max_length=500)


def connect():
    return psycopg.connect(
        host=os.environ["DB_HOST"], dbname="notes", user="notes",
        password=PASSWORD.read_text(), connect_timeout=3)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/notes", status_code=201)
def add(note: Note):
    with connect() as db:
        row = db.execute(
            "INSERT INTO notes (text) VALUES (%s) RETURNING id",
            (note.text,)).fetchone()
    return {"id": row[0]}
```

The address of `/health` does not ask the database, for the reason in the lesson about health checks. The file `healthcheck.py` has two lines: it imports `urllib.request` and calls `urlopen("http://localhost:8000/health", timeout=3)`, which ends with an error code when there is no good answer. The table is created by a small migration step that you run once with `podman exec`.

```dockerfile
FROM docker.io/library/python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py healthcheck.py ./
USER 10001
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

### Step 3: network, volume, database

`notes.network` contains the line `[Network]`, and `notes-data.volume` the line `[Volume]`. Then create the secret, without showing it:

```bash
openssl rand -base64 24 | tr -d '\n' |
  podman secret create notes-db-password -
```

```ini
# notes-db.container
[Unit]
Description=Database of the notes service

[Container]
Image=docker.io/library/postgres:17
ContainerName=notes-db
Network=notes.network
Volume=notes-data.volume:/var/lib/postgresql/data
Environment=POSTGRES_USER=notes
Environment=POSTGRES_PASSWORD_FILE=/run/secrets/notes-db-password
Secret=notes-db-password
HealthCmd=pg_isready --username notes
HealthInterval=10s
Notify=healthy

[Service]
Restart=always
TimeoutStartSec=300

[Install]
WantedBy=default.target
```

### Step 4: API and proxy

```ini
# notes-api.container
[Unit]
Description=API of the notes service
Requires=notes-db.service
After=notes-db.service

[Container]
Image=registry.example.com/notes-api:1.0.0
ContainerName=notes-api
Network=notes.network
Environment=DB_HOST=notes-db
Secret=notes-db-password
HealthCmd=python /app/healthcheck.py
HealthOnFailure=kill
Notify=healthy
ReadOnly=true
DropCapability=all
NoNewPrivileges=true

[Service]
Restart=always
TimeoutStartSec=300

[Install]
WantedBy=default.target
```

The proxy uses `docker.io/library/nginx:1.28` in the same network, mounts `nginx.conf`, and has the only `PublishPort=8080:80`. Its configuration forwards to `http://notes-api:8000`. The load balancer or the firewall of the server sends ports 80 and 443 to it.

### Step 5: the deployment script

```bash
#!/usr/bin/env bash
set -euo pipefail
VERSION="$1"
TARGET="$HOME/.config/containers/systemd"
FILE="$TARGET/notes-api.container"

podman pull "registry.example.com/notes-api:$VERSION"
cp "$FILE" "$HOME/notes-api.previous"
sed -i "s|^Image=.*|Image=registry.example.com/notes-api:$VERSION|" "$FILE"
systemctl --user daemon-reload

if ! systemctl --user restart notes-api; then
  echo "version $VERSION is not healthy, going back"
  cp "$HOME/notes-api.previous" "$FILE"
  systemctl --user daemon-reload
  systemctl --user restart notes-api
  exit 1
fi
curl --fail --silent --retry 5 --retry-all-errors \
  http://localhost:8080/health
```

Because of `Notify=healthy`, the restart succeeds only when the health check does. If not, the script restores the old file. A copy outside of the Quadlet folder is important, since the generator reads files in that folder.

### Step 6: backup with a timer

```bash
#!/usr/bin/env bash
# ~/bin/notes-backup.sh
set -euo pipefail
target="$HOME/backup/notes-$(date +%F).dump"
mkdir -p "$HOME/backup"
podman exec notes-db \
  pg_dump --username notes --format custom notes > "$target.part"
mv "$target.part" "$target"
find "$HOME/backup" -name 'notes-*.dump' -mtime +14 -delete
```

```ini
# ~/.config/systemd/user/notes-backup.service
[Unit]
Description=Dump of the notes database

[Service]
Type=oneshot
ExecStart=%h/bin/notes-backup.sh
```

```ini
# ~/.config/systemd/user/notes-backup.timer
[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
```

The dump first gets the ending `.part`. So a file with the final name is always complete. Service and timer are normal units, so they belong in the folder of systemd and not in that of Quadlet, and here `systemctl --user enable --now notes-backup.timer` is right. A second job copies the folder to another machine.

### Step 7: prove it

Reboot the server, and check that all services are up. Kill the API with `podman kill notes-api`, and watch systemd start it again. Deploy a version with an error, and watch the script go back. Restore a dump into a second, empty database.

### Exercise

After the reboot, `notes-api` sometimes fails at first and works after the restart. The log says "connection refused". Which line would prevent this, and why is a retry in the code still useful?

### Solution

`Notify=healthy` in `notes-db.container`, together with `Requires` and `After` in the API, makes systemd wait until the database answers. Without `Notify`, it waits only for the start of the container. The code should still retry, since the database can restart at any time later, and then no start order helps.

### Key points

- A separate user limits the damage of a break-in to one application.
- Only the proxy publishes a port, and the others talk over a private network.
- Notify=healthy makes start order and rollback depend on real health.
- The deployment keeps the old file outside of the Quadlet folder.
- Reboot, crash, bad release and restore are tested before they happen.

### Questions

Question: How would you run a small production service with Podman on one server?
Answer: With its own user without root rights, Quadlet files for each container, a private network, named volumes and secrets. Lingering starts it at boot, health checks with Notify=healthy control start and updates, and a timer makes backups. A proxy in front handles TLS.

Question: When is this setup no longer enough?
Answer: When one server may not be a single point of failure, or when many services on many machines must be placed, scaled and updated without a break. Then an orchestrator such as Kubernetes is worth its effort. The images stay the same.

Question: Why does the API get the password as a file and not as a variable?
Answer: Variables are visible in podman inspect, are passed on to child processes and often appear in error reports. The file is readable only in the container. A new password needs a new secret and new containers for the API and the database user.
