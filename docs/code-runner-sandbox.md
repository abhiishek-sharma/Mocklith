# Isolated Code Runner Sandbox

Untrusted candidate code is **never** executed inside the main `apps/api` process. All coding rounds delegate to the standalone `services/code-runner` service.

## Isolation Controls

1. **Separate Service Boundary**: `apps/api` communicates with `services/code-runner` over HTTP authenticated by `X-Code-Runner-Token`.
2. **Ephemeral Working Directories**: Every execution creates a fresh temporary directory (`mocklith-sandbox-*`) that is deleted automatically upon completion.
3. **Stripped Environment**: Candidate code receives only `PATH`, `HOME`, `TMPDIR`, `LANG`, and `PYTHONDONTWRITEBYTECODE`. Host secrets (including `CODE_RUNNER_INTERNAL_TOKEN` and `ADMIN_SESSION_SECRET`) are excluded.
4. **Resource & Timeout Caps**:
   - Wall-clock execution timeout (`CODE_RUNNER_TIMEOUT_SECONDS`, default `8s`) with process-group termination (`os.killpg(..., SIGKILL)`).
   - POSIX CPU time limit (`ulimit -t`, `CODE_RUNNER_MAX_CPU_SECONDS`, default `5s`).
   - File write cap for candidate programs (`ulimit -f 16384`). Compilers get a larger one for their build cache.
   - Memory cap (`CODE_RUNNER_MAX_MEMORY_MB`, default `256`): `ulimit -v` for Python and C++, and heap flags for Node and Java. Go relies on the container's `mem_limit`.
   - Test cases stop running after the first timeout, or once they have used 30 seconds in total.
   - Stdout/stderr truncation (`CODE_RUNNER_MAX_OUTPUT_BYTES`, default `65536`).
5. **Container Hardening (`docker-compose.yml`)**:
   - Dedicated `internal: true` Docker network (`sandbox_internal`) with no outbound internet egress.
   - `read_only: true` root filesystem with size-capped `tmpfs` mounts.
   - `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit: 64`, `mem_limit: 512m`, `cpus: "1.0"`.
   - Runs as non-root `sandbox` user.

## Toolchain Availability

The runner detects installed runtimes (`python3`, `node`, `tsc`, `javac`/`java`, `g++`/`clang++`, `go`). If a compiled toolchain is absent in a bare-metal local dev environment, `services/code-runner` returns `status: "unavailable"` with an explicit diagnostic rather than faking execution. Use `docker compose up code-runner` for full multi-language container toolchains.
