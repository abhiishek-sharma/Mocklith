"""Start a disposable local scorer and run the real desktop screening client against it."""

import os
import secrets
import socket
import subprocess
import threading
import time
from pathlib import Path

import uvicorn

root = Path(__file__).resolve().parent
os.environ.update(MOCKLITH_FIT_TOKEN=secrets.token_hex(32), FIT_REQUIRE_APPLICATION="1")
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    os.environ["MOCKLITH_FIT_URL"] = f"http://127.0.0.1:{sock.getsockname()[1]}"
    server = uvicorn.Server(uvicorn.Config("api:app", log_level="warning"))
    worker = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
    worker.start()
    try:
        deadline = time.monotonic() + 60
        while not server.started:
            if time.monotonic() > deadline or not worker.is_alive():
                raise RuntimeError("Local scorer failed to start")
            time.sleep(0.1)
        subprocess.run(
            [root / "../../apps/web/node_modules/.bin/vite-node", "pilot_positive.ts"],
            cwd=root, check=True, timeout=65,
        )
    finally:
        server.should_exit = True
        worker.join(5)
