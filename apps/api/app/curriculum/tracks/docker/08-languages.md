---
title: Containerizing applications in several languages
level: intermediate
---

## A Python web application
You know the instructions. Now you put them together for real applications, starting with Python. The goal is an image that builds fast, runs without root rights, stops cleanly and holds no compiler.

### The application

A small API with FastAPI. The file `main.py`:

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()
ORDERS = {1: "tea", 2: "coffee"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/orders/{order_id}")
def read_order(order_id: int):
    return {"id": order_id, "item": ORDERS.get(order_id)}


if __name__ == "__main__":
    client = TestClient(app)
    print(client.get("/health").json())
    print(client.get("/orders/2").json())
```

Output:
```text
{'status': 'ok'}
{'id': 2, 'item': 'coffee'}
```

The last lines are only a quick test without a server. In the container, the server uvicorn imports `app` and answers real requests. The file `requirements.txt` names `fastapi` and `uvicorn` with exact versions. For a repeatable build, it should list the packages of the packages too. Tools such as `pip freeze`, `pip-compile` or a lock file of `uv` or `poetry` do this.

### The Dockerfile

```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.13-slim AS build
RUN python -m venv /venv
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    /venv/bin/pip install -r requirements.txt

FROM python:3.13-slim
ENV PATH="/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
RUN useradd --system --uid 10001 --no-create-home app
WORKDIR /app
COPY --from=build /venv /venv
COPY main.py .
USER 10001
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

- The packages go into a virtual environment in the first stage. If one of them ever needs a compiler, add it there, and the final image stays the same.
- `PYTHONUNBUFFERED=1` makes prints appear at once. `PYTHONDONTWRITEBYTECODE=1` stops Python from writing `.pyc` files, which a user without write access could not store anyway.
- The files belong to root, and the process runs as 10001. So the program cannot change its own code, which is what you want.
- `USER` has a number and not a name. Kubernetes can then check that the user is not root.

The `.dockerignore` for Python projects contains at least `.git`, `.venv`, `**/__pycache__`, `.env`, `.pytest_cache` and the tests, if the image does not run them.

### How many workers

One uvicorn process uses one processor core at most. With `--workers 4` it starts several processes. In an orchestrator, one worker per container is usually simpler, and you scale by adding containers. On a single server, set the number by the CPU limit of the container, and not by the number of cores of the host.

For applications with the older WSGI interface, such as many Flask and Django projects, gunicorn is the usual server:

```dockerfile
CMD ["gunicorn", "shop.wsgi:application", "--bind", "0.0.0.0:8000", \
     "--workers", "3", "--worker-tmp-dir", "/dev/shm"]
```

`--worker-tmp-dir /dev/shm` puts the small files by which gunicorn watches its workers into memory. On a slow disk they can block a worker.

> Never use the development server, `flask run` or `manage.py runserver`, in production. It is not made for many users, and its debug mode lets a visitor run code.

### Django: static files and migrations

`python manage.py collectstatic --noinput` belongs into the build. It needs no database, but Django wants a secret key to start. Give it a throwaway value for this one command: `RUN SECRET_KEY=build-only python manage.py collectstatic --noinput`.

Migrations do **not** belong into the build, because there is no database. They also do not belong into the start command if several containers start at the same time, since then all of them migrate at once. Run them as a step of their own before the release: `docker compose run --rm api python manage.py migrate`.

### Exercise

The build of a project fails with `error: command 'gcc' failed: No such file or directory` while pip installs a package. A colleague suggests the full image `python:3.13`. Give a better solution, and explain what else may be needed.

### Solution

The package has no prebuilt binary for this platform, so pip compiles it. Install the compiler in the build stage only:

```dockerfile
FROM python:3.13-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev
```

If the package uses a C library, its header package (here `libpq-dev`) is needed in the first stage and the library itself (`libpq5`) in the final one. Before that, check whether a prebuilt variant exists, or whether a newer version of the package has binaries for your Python version.

### Key points

- Install into a virtual environment in a build stage, and copy it.
- Set `PYTHONUNBUFFERED=1`, run as a numeric user, and listen on 0.0.0.0.
- Choose the number of workers by the limit of the container.
- `collectstatic` runs in the build, migrations run as a separate step before the release.

### Questions

Question: Why do many Python images install packages into a virtual environment, although a container is already isolated?
Answer: The environment is one folder that contains everything pip installed. That makes it easy to copy from the build stage to the final stage. It also keeps the packages apart from those of the system Python.

Question: Should the start command of the container run the database migrations?
Answer: Not when several containers can start at once, because they would run the same migration at the same time, and a failure would keep all of them from starting. Run migrations as one separate job before the new version starts.

Question: Why is the process not the owner of the application files in a good image?
Answer: If an attacker gains control of the process, it cannot change the code or add files to it. The process needs to write only to a few places, such as /tmp or a mounted volume, and these are made writable on purpose.

## Node.js services and single page applications
Node projects come in two kinds. A service runs JavaScript on the server and needs Node in the container. A single page application is JavaScript for the browser. Node only builds it, and a web server delivers the files. The two need different images.

### A Node service

```dockerfile
# syntax=docker/dockerfile:1
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src/ ./src/
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
```

- `npm ci` installs exactly what the lock file says, and fails if it does not fit `package.json`. `npm install` may change versions, so it is wrong for a build.
- `--omit=dev` leaves out test and build tools.
- `NODE_ENV=production` switches frameworks to their faster and less talkative mode.
- The official image already has a user `node` with the number 1000.
- `node` is started directly and not through `npm start`, so that it gets the signals.

A TypeScript project needs a build stage in addition, which installs all packages and runs the compiler. The final stage then copies `dist` from there and `node_modules` from the stage without development packages.

### Ending cleanly

Node as process 1 ignores SIGTERM unless you handle it. This small server shows the whole pattern. It sends a request to itself, and during this request comes the signal:

```javascript
import http from "node:http";

const server = http.createServer((req, res) => {
  setTimeout(() => {
    console.log("request answered");
    res.end("done");
  }, 100);
});

process.on("SIGTERM", () => {
  console.log("SIGTERM: no new connections");
  server.close(() => console.log("all requests finished"));
});

server.listen(0, "127.0.0.1", async () => {
  const { port } = server.address();
  const options = { headers: { connection: "close" } };
  const request = fetch(`http://127.0.0.1:${port}`, options);
  setTimeout(() => process.kill(process.pid, "SIGTERM"), 40);
  await request;
});
```

Output:
```text
SIGTERM: no new connections
request answered
all requests finished
```

`server.close` stops taking new connections and waits for the open ones. The user still gets an answer, although the server was told to stop. In a real program, also close the database connections, and end the process after a time limit in case a request hangs.

### A single page application

React, Vue and similar tools produce static files. The final image needs only a web server:

```dockerfile
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
```

This variant of nginx runs as a normal user and listens on port 8080. The configuration needs one special rule:

```nginx
server {
  listen 8080;
  root /usr/share/nginx/html;

  location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
  }
  location / {
    add_header Cache-Control "no-cache";
    try_files $uri $uri/ /index.html;
  }
}
```

In such an application the browser handles addresses like `/orders/17` itself. If the user reloads this page, the request reaches nginx, which has no such file. `try_files` then delivers `index.html`, and the program in the browser takes over. Without this rule, a reload gives an error 404. Files in `/assets/` have a checksum in their name and may be kept forever, but `index.html` must be checked each time. Otherwise users see the old version after a release.

### The trap with settings

The code of the browser is built once, and variables such as `VITE_API_URL` are written into the files **during the build**. Setting them with `docker run -e` changes nothing. So the image for testing and the one for production would differ, which breaks the idea of "build once". There are two good ways out:

1. Use relative addresses, such as `/api`, and let a proxy send these requests to the API. No setting is needed.
2. Load settings at run time from a small file `/config.json`, which the start script or a mount supplies for each environment.

> Everything in these files is public. Never put a secret into a variable that the browser build uses.

### Exercise

After a release, some users see a white page. The browser console shows 404 for `/assets/index-4f2a.js`. A reload with an empty cache helps. Explain what happens, and fix it.

### Solution

The browser had kept the old `index.html`. It refers to the old script, which no longer exists in the new image. Deliver `index.html` with `Cache-Control: no-cache`, as in the configuration above, so that the browser asks each time whether it changed. For users who have the page open during the release, keep the assets of the previous version for a while, for example by storing assets outside the image, in object storage.

### Key points

- Use `npm ci` with the lock file, and leave out development packages.
- Start `node` directly, and handle SIGTERM with `server.close`.
- A browser application needs Node only for the build, and a web server afterwards.
- Variables of a browser build are fixed in the files and are public.

### Questions

Question: Why npm ci and not npm install in a Dockerfile?
Answer: npm ci installs exactly the versions in the lock file and fails if the lock file does not match package.json. npm install may choose newer versions and change the lock file, so two builds of the same commit could differ.

Question: You set API_URL with docker run -e for a React application in nginx, and nothing changes. Why?
Answer: The browser code was built earlier, and the value was written into the JavaScript files at that time. nginx only delivers files. Use a relative path with a proxy, or load a configuration file at run time.

Question: A single page application works, but reloading /orders/17 gives a 404. What is missing?
Answer: The web server looks for a file with that path. It must deliver index.html for unknown paths, with try_files in nginx, so that the router in the browser can handle the address.

## Java, .NET, PHP and compiled languages
Other languages follow the same plan: build in one stage, run in another. Only the details differ. This lesson gives you a good starting point for each, and the one or two traps that belong to it.

### Java

Java needs the development kit (JDK) to compile and only the runtime (JRE) to run.

```dockerfile
# syntax=docker/dockerfile:1
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2/repository mvn -B dependency:go-offline
COPY src/ ./src/
RUN --mount=type=cache,target=/root/.m2/repository mvn -B -DskipTests package

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 app
WORKDIR /app
COPY --from=build /src/target/shop.jar app.jar
USER 10001
EXPOSE 8080
CMD ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
```

`-XX:MaxRAMPercentage=70` sets the heap as a share of the memory limit of the container. Set a limit, or the share refers to the whole host.

One jar with everything inside is a single layer of perhaps 60 MB, and it changes with each release, although only a few kilobytes are your own code. Spring Boot can split its jar into layers, so that the libraries are in a layer that stays the same. Some tools, for example Jib, build such images directly from Maven or Gradle, without any Dockerfile.

Java starts slowly. Give health checks a long `start_period`. And do not set a CPU limit that is too small, because the start needs much more processor time than normal work.

### .NET

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Shop.Api.csproj .
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
USER $APP_UID
CMD ["dotnet", "Shop.Api.dll"]
```

The runtime images define a user without root rights and put its number in `APP_UID`. Since .NET 8 the web server in these images listens on port 8080 and no longer on 80, which breaks old port mappings after an upgrade.

### PHP

PHP usually needs two processes: a web server and PHP-FPM, which runs the code. The clean way is two containers. nginx handles the connections and passes PHP requests on to port 9000 of the other one.

```dockerfile
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --prefer-dist

FROM php:8.4-fpm AS app
RUN docker-php-ext-install pdo_mysql opcache
WORKDIR /var/www/html
COPY --from=vendor /app/vendor ./vendor
COPY . .

FROM nginx:1.29 AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY public/ /var/www/html/public/
```

`docker-php-ext-install` is a helper of the official image that compiles extensions. The file has two final stages. Build them with `--target app` and `--target web`. Both containers need the same path to the files, because nginx sends the name of the script to PHP.

### Rust and C++

Go was shown in the lesson on multi-stage builds. Rust and C++ link to the C library by default, so choose a final base with a matching one:

```dockerfile
FROM rust:1.90-slim-bookworm AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release && cp target/release/shop /shop

FROM debian:bookworm-slim
COPY --from=build /shop /usr/local/bin/shop
USER 10001
CMD ["shop"]
```

Both stages use the same release of Debian, bookworm. If the build stage has a newer one than the final stage, the program fails with `version 'GLIBC_2.38' not found`, or a similar number. A newer C library in the final stage is fine, an older one is not.

### Comparison

| Language | Build image | Run image | Typical trap |
|---|---|---|---|
| Python | slim with compiler | slim | workers counted by host cores |
| Node.js | slim | slim, or nginx for browser code | signals, build variables |
| Java | Maven or Gradle with JDK | JRE | heap larger than the limit |
| .NET | sdk | aspnet | port 8080 since version 8 |
| PHP | composer | php-fpm and nginx | two containers, same paths |
| Go | golang | distroless static, scratch | C library, certificates |
| Rust, C++ | rust, gcc | slim of the same Debian | version of the C library |

### One process per container?

The rule says "one concern per container" and not "one process". gunicorn with three workers is one concern. nginx plus PHP-FPM plus a cron daemon in one container are three. They cannot be scaled or updated separately, their logs mix, and Docker watches only one of them. If one of the others dies, nobody notices. If you must have several, for example with old software, use a small process manager as process 1 that ends when a part ends.

### Exercise

A team moves an image from `debian:trixie` in both stages to a smaller final stage with `debian:bookworm-slim` (bookworm is the older release). The build works. The container fails with a message about `GLIBC`. Explain, and give two solutions.

### Solution

The program was linked in trixie against its newer C library and needs functions that the older library in bookworm lacks. Either use the same release in both stages, for example `debian:trixie-slim` at the end. Or build in the older one, so that the result runs on both. A static program would be a third way, if the language and its libraries allow it.

### Key points

- The pattern is the same everywhere: build image with tools, run image with the runtime.
- The C library in the final stage must be at least as new as in the build stage.
- Give Java a heap relative to the memory limit.
- One container should have one concern, not necessarily one process.

### Questions

Question: Why does a Java image use a JDK in one stage and a JRE in the other?
Answer: The compiler and the build tools are needed only to produce the jar. The runtime is enough to run it. The final image is smaller and contains fewer tools that an attacker could use.

Question: A program fails with "GLIBC_2.38 not found" in the final image. What happened?
Answer: It was built against a newer C library than the one in the final image. Programs run with the same or a newer library, but not with an older one. Use the same distribution release in both stages, or build on the older one.

Question: Is it wrong to run more than one process in a container?
Answer: Not in itself. A server with several worker processes is one concern and is fine. Different services in one container are a problem: they cannot be updated or scaled separately, their logs are mixed, and Docker notices only the end of the main process.

Question: Why do PHP applications often use two containers?
Answer: PHP-FPM runs the code but does not speak HTTP with browsers. nginx does this, serves static files and forwards PHP requests over FastCGI. In separate containers, each has its own image, logs and scaling.
