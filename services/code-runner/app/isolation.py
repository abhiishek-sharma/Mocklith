"""Keep one submission from affecting the runner or the submissions after it.

Submissions run as the runner's own user, because the container drops every capability. That user may
signal, inspect and outlive the runner's other processes, so the runner protects itself and cleans up.
"""

import ctypes
import os
import signal
import subprocess
import sys
from contextlib import suppress
from pathlib import Path
from threading import Lock

_PR_SET_DUMPABLE = 4
_PR_SET_CHILD_SUBREAPER = 36

_lock = Lock()
_running: set[int] = set()
_workdirs: set[str] = set()
_collects_orphans = False


def protect_runner() -> None:
    """Hide this process from submissions and make it the parent of anything they leave behind."""
    global _collects_orphans
    if not sys.platform.startswith("linux"):
        return
    libc = ctypes.CDLL(None)
    # /proc/<pid>/environ and mem, which hold the service token, become unreadable to submissions.
    libc.prctl(_PR_SET_DUMPABLE, 0, 0, 0, 0)
    _collects_orphans = libc.prctl(_PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0) == 0
    if os.getpid() == 1:
        # The kernel drops signals from inside the container that PID 1 has no handler for.
        for number in (signal.SIGTERM, signal.SIGINT):
            signal.signal(number, signal.SIG_DFL)


def start(cmd: list[str], **options) -> subprocess.Popen:
    """Start a command that `remove_leftovers` must leave alone until `finish` is called."""
    with _lock:
        proc = subprocess.Popen(cmd, start_new_session=True, **options)
        _running.add(proc.pid)
        return proc


def finish(proc: subprocess.Popen) -> None:
    """Kill a command with its process group, then everything that detached itself from it."""
    with suppress(OSError):
        os.killpg(proc.pid, signal.SIGKILL)
    proc.wait()
    with _lock:
        _running.discard(proc.pid)
        if _collects_orphans:
            _kill_orphans()


def _kill_orphans() -> None:
    # Killing one process hands its children to the runner, so look again until none is left.
    for _ in range(200):
        orphans = [pid for pid in _child_pids() if pid not in _running]
        if not orphans:
            return
        for pid in orphans:
            with suppress(OSError):
                os.kill(pid, signal.SIGKILL)
        for pid in orphans:
            with suppress(OSError):
                os.waitpid(pid, 0)


def _child_pids() -> list[int]:
    me = os.getpid()
    children = []
    for entry in Path("/proc").iterdir():
        if entry.name.isdigit():
            with suppress(OSError, IndexError, ValueError):
                # The command name comes before the parent's PID and may itself hold parentheses.
                fields = (entry / "stat").read_text(errors="replace").rpartition(")")[2].split()
                if int(fields[1]) == me:
                    children.append(int(entry.name))
    return children


def claim(workdir: str) -> None:
    with _lock:
        _workdirs.add(workdir)


def release(workdir: str, scratch_dirs: list[str]) -> None:
    """Delete a submission's directory and anything it wrote elsewhere in the scratch directories."""
    with _lock:
        _workdirs.discard(workdir)
        doomed = [workdir]
        for scratch in scratch_dirs:
            with suppress(OSError):
                doomed += [
                    p for name in os.listdir(scratch) if (p := f"{scratch}/{name}") not in _workdirs
                ]
        # `rm` copes with nesting too deep for Python, once the directories are writable again.
        for command in (["chmod", "-R", "u+rwX", "--"], ["rm", "-rf", "--"]):
            for i in range(0, len(doomed), 500):
                with suppress(subprocess.TimeoutExpired):
                    subprocess.run(
                        [*command, *doomed[i : i + 500]],
                        stderr=subprocess.DEVNULL,
                        timeout=20,
                        check=False,
                    )
