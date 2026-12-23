FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    nodejs \
    npm \
    g++ \
    golang-go \
    default-jdk-headless \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g typescript@5

# Compiling Go's standard library takes seconds of CPU, so do it once for every submission.
RUN GOCACHE=/opt/go-build-cache go build std
ENV CODE_RUNNER_GO_CACHE=/opt/go-build-cache

RUN useradd --create-home --shell /usr/sbin/nologin sandbox

WORKDIR /app
RUN pip install --no-cache-dir uv

COPY pyproject.toml ./
RUN uv pip install --system --no-cache .

COPY app ./app

USER sandbox
EXPOSE 8200

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8200"]
