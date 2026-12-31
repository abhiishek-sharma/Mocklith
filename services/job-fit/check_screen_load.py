"""Supervise the local rehearsal without loading the models in this process."""

import os
import shutil
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

GIB = 1024**3


def check_space(minimum):
    for root in (Path(__file__).parent, Path(tempfile.gettempdir()), Path.home()):
        available = shutil.disk_usage(root).free
        if available < minimum * GIB:
            raise RuntimeError(
                f"Stopped load test. Only {available / GIB:.2f} GiB free on {root}. "
                f"Need at least {minimum} GiB."
            )


def run():
    check_space(8)
    worker = Path(__file__).with_name("screen_load_worker.py")
    process = subprocess.Popen(
        [sys.executable, str(worker)], start_new_session=os.name == "posix"
    )
    try:
        while True:
            try:
                return process.wait(timeout=1)
            except subprocess.TimeoutExpired:
                check_space(4)
    finally:
        # Stop just this rehearsal and its API child on interrupt or low disk.
        if os.name == "posix":
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
        elif process.poll() is None:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(process.pid)], check=False)
        process.wait()


if __name__ == "__main__":
    try:
        sys.exit(run())
    except RuntimeError as error:
        sys.exit(str(error))
