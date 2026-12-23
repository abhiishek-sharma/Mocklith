"""Isolated subprocess execution sandbox with resource limits, timeouts, and cleanup."""

import os
import re
import shutil
import signal
import subprocess
import tempfile
import time
from contextlib import suppress
from pathlib import Path
from typing import IO, Literal

from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

CodingLanguage = Literal["python", "javascript", "typescript", "java", "cpp", "go"]


class RunnerSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../../.env", ".env"), extra="ignore")

    code_runner_internal_token: str = "dev-code-runner-token-change-me"
    code_runner_max_cpu_seconds: int = 5
    code_runner_max_memory_mb: int = 256
    code_runner_timeout_seconds: int = 8
    code_runner_max_output_bytes: int = 65536
    code_runner_max_parallel: int = Field(default_factory=lambda: os.cpu_count() or 1, ge=1)
    code_runner_queue_seconds: int = 60
    # A read-only Go build cache with the standard library already compiled.
    code_runner_go_cache: str = ""


class TestCaseInput(BaseModel):
    id: str
    name: str
    stdin: str = ""
    expected_stdout: str = ""


class ExecuteRequest(BaseModel):
    language: CodingLanguage
    code: str = Field(min_length=1, max_length=65536)
    stdin: str = Field(default="", max_length=16384)
    test_cases: list[TestCaseInput] = Field(default_factory=list, max_length=20)


class TestCaseResult(BaseModel):
    id: str
    name: str
    passed: bool
    stdout: str
    stderr: str
    expected_stdout: str
    exit_code: int
    timed_out: bool = False
    execution_time_ms: int


class ExecuteResponse(BaseModel):
    status: Literal["ok", "compile_error", "runtime_error", "timeout", "unavailable"]
    language: CodingLanguage
    stdout: str
    stderr: str
    exit_code: int
    execution_time_ms: int
    timed_out: bool = False
    test_results: list[TestCaseResult] = Field(default_factory=list)
    passed_tests: int = 0
    total_tests: int = 0


def _build_safe_env(workdir: str) -> dict[str, str]:
    """Build a minimal environment exposing zero host/service secrets."""
    return {
        "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
        "HOME": workdir,
        "TMPDIR": workdir,
        "LANG": "C.UTF-8",
        "PYTHONDONTWRITEBYTECODE": "1",
    }


# 512-byte blocks: 8 MB for a candidate's program, 256 MB for a compiler's build cache.
RUN_FILE_BLOCKS = 16384
COMPILE_FILE_BLOCKS = 524288
# Stop starting further test cases once a submission has used this much time in total.
MAX_TEST_SECONDS = 30

LIMIT_SCRIPT = """
ulimit -S -t "$1" 2>/dev/null; ulimit -H -t "$(($1 + 1))" 2>/dev/null
ulimit -f "$2" 2>/dev/null
[ "$3" -gt 0 ] && ulimit -v "$3" 2>/dev/null
shift 3
exec "$@"
"""


def _read_capped(stream: IO[bytes], max_bytes: int) -> str:
    stream.seek(0)
    return stream.read(max_bytes).decode("utf-8", errors="replace")


def _run_subprocess(
    cmd: list[str],
    *,
    cwd: str,
    stdin_data: str,
    env: dict[str, str],
    timeout_seconds: int,
    cpu_seconds: int,
    max_output_bytes: int,
    file_blocks: int = RUN_FILE_BLOCKS,
    memory_mb: int = 0,
) -> tuple[int, str, str, bool, int]:
    """Run one command under POSIX limits. `memory_mb=0` leaves address space uncapped."""
    started = time.perf_counter()
    limited_cmd = [
        "/bin/sh",
        "-c",
        LIMIT_SCRIPT,
        "_",
        str(cpu_seconds),
        str(file_blocks),
        str(memory_mb * 1024),
        *cmd,
    ]
    timed_out = False
    # Files keep runaway output out of this process and off pipes a leftover child could hold open.
    with (
        tempfile.TemporaryFile() as stdin_file,
        tempfile.TemporaryFile() as out_file,
        tempfile.TemporaryFile() as err_file,
    ):
        stdin_file.write(stdin_data.encode("utf-8", errors="replace"))
        stdin_file.seek(0)
        proc = subprocess.Popen(
            limited_cmd,
            cwd=cwd,
            stdin=stdin_file,
            stdout=out_file,
            stderr=err_file,
            env=env,
            start_new_session=True,
        )
        note = ""
        try:
            exit_code = proc.wait(timeout=timeout_seconds)
            cpu_killed = exit_code in (-signal.SIGXCPU, 128 + signal.SIGXCPU) or (
                # Go ignores SIGXCPU and is killed at the hard limit instead.
                exit_code == -signal.SIGKILL and time.perf_counter() - started >= cpu_seconds
            )
            if cpu_killed:
                timed_out = True
                note = f"\nExecution exceeded CPU limit ({cpu_seconds}s)."
            elif exit_code in (-signal.SIGXFSZ, 128 + signal.SIGXFSZ):
                note = "\nExecution stopped: the program wrote too much output."
        except subprocess.TimeoutExpired:
            timed_out = True
            exit_code = 124
            note = f"\nExecution timed out after {timeout_seconds}s."
        finally:
            with suppress(OSError):
                os.killpg(proc.pid, signal.SIGKILL)
            proc.wait()
        out = _read_capped(out_file, max_output_bytes)
        err = _read_capped(err_file, max_output_bytes) + note

    elapsed_ms = int((time.perf_counter() - started) * 1000)
    return exit_code, out, err, timed_out, elapsed_ms


# Node's own type definitions are not installed, so its modules and globals are typed as `any`.
NODE_TYPES = """
declare module "*";
declare var require: any;
declare var process: any;
declare var Buffer: any;
declare var console: any;
declare var module: any;
declare var exports: any;
declare function setTimeout(handler: (...args: any[]) => void, ms?: number, ...args: any[]): any;
declare function clearTimeout(id: any): void;
declare function setInterval(handler: (...args: any[]) => void, ms?: number, ...args: any[]): any;
declare function clearInterval(id: any): void;
declare function setImmediate(handler: (...args: any[]) => void, ...args: any[]): any;
declare function queueMicrotask(callback: () => void): void;
declare function structuredClone<T>(value: T): T;
"""

TSC_FLAGS = [
    "--target",
    "ES2022",
    "--lib",
    "ES2022",
    "--module",
    "commonjs",
    "--moduleDetection",
    "force",
    "--esModuleInterop",
    "--strict",
    "false",
    "--pretty",
    "false",
]


def _java_class_names(code: str) -> tuple[str, str]:
    """Return `(source file name, class to run)` for a submission that may not use `Main`."""
    source = re.sub(r"/\*.*?\*/|//[^\n]*", "", code, flags=re.DOTALL)
    public = re.search(r"\bpublic\s+(?:(?:final|abstract)\s+)*class\s+(\w+)", source)
    entry = re.search(r"\bstatic\s+(?:public\s+)?void\s+main\b", source)
    main_class = "Main"
    depth = 0
    for token in re.finditer(r"\bclass\s+(\w+)|[{}]", source[: entry.start()] if entry else ""):
        if token.group(1) and depth == 0:
            main_class = token.group(1)
        elif token.group() == "{":
            depth += 1
        elif token.group() == "}":
            depth -= 1
    return (public.group(1) if public else main_class), main_class


def _prepare_commands(
    language: CodingLanguage,
    code: str,
    workdir: Path,
    settings: RunnerSettings,
    safe_env: dict[str, str],
) -> tuple[list[str] | None, ExecuteResponse | None]:
    """Write source file, compile if needed, and return `(run_cmd, error_response)`."""
    heap_flag = f"--max-old-space-size={settings.code_runner_max_memory_mb}"

    if language == "python":
        py = shutil.which("python3")
        if not py:
            return None, ExecuteResponse(
                status="unavailable",
                language=language,
                stdout="",
                stderr="Python 3 runtime is not installed in the code runner environment.",
                exit_code=127,
                execution_time_ms=0,
            )
        src = workdir / "main.py"
        src.write_text(code, encoding="utf-8")
        return [py, "-I", str(src)], None

    if language == "javascript":
        node = shutil.which("node")
        if not node:
            return None, ExecuteResponse(
                status="unavailable",
                language=language,
                stdout="",
                stderr="Node.js runtime is not installed in the code runner environment.",
                exit_code=127,
                execution_time_ms=0,
            )
        src = workdir / "main.js"
        src.write_text(code, encoding="utf-8")
        return [node, heap_flag, str(src)], None

    if language == "typescript":
        node = shutil.which("node")
        tsc = shutil.which("tsc")
        if not node or not tsc:
            return None, ExecuteResponse(
                status="unavailable",
                language=language,
                stdout="",
                stderr="TypeScript compiler (`tsc`) and Node.js are required in the code runner.",
                exit_code=127,
                execution_time_ms=0,
            )
        src = workdir / "main.ts"
        src.write_text(code, encoding="utf-8")
        types = workdir / "node.d.ts"
        types.write_text(NODE_TYPES, encoding="utf-8")
        code_rc, out, err, timed_out, elapsed = _run_subprocess(
            [tsc, *TSC_FLAGS, str(types), str(src)],
            cwd=str(workdir),
            stdin_data="",
            env=safe_env,
            timeout_seconds=settings.code_runner_timeout_seconds,
            cpu_seconds=settings.code_runner_max_cpu_seconds,
            max_output_bytes=settings.code_runner_max_output_bytes,
            file_blocks=COMPILE_FILE_BLOCKS,
        )
        if code_rc != 0:
            return None, ExecuteResponse(
                status="compile_error",
                language=language,
                stdout="",
                stderr=err or out,
                exit_code=code_rc,
                execution_time_ms=elapsed,
                timed_out=timed_out,
            )
        return [node, heap_flag, str(workdir / "main.js")], None

    if language == "cpp":
        compiler = shutil.which("g++") or shutil.which("clang++")
        if not compiler:
            return None, ExecuteResponse(
                status="unavailable",
                language=language,
                stdout="",
                stderr="C++ compiler (g++/clang++) is not available in this environment.",
                exit_code=127,
                execution_time_ms=0,
            )
        src = workdir / "main.cpp"
        bin_path = workdir / "main_bin"
        src.write_text(code, encoding="utf-8")
        code_rc, out, err, timed_out, elapsed = _run_subprocess(
            [compiler, "-O2", "-std=c++17", str(src), "-o", str(bin_path)],
            cwd=str(workdir),
            stdin_data="",
            env=safe_env,
            timeout_seconds=settings.code_runner_timeout_seconds,
            cpu_seconds=settings.code_runner_max_cpu_seconds,
            max_output_bytes=settings.code_runner_max_output_bytes,
            file_blocks=COMPILE_FILE_BLOCKS,
        )
        if code_rc != 0:
            return None, ExecuteResponse(
                status="compile_error",
                language=language,
                stdout=out,
                stderr=err,
                exit_code=code_rc,
                execution_time_ms=elapsed,
                timed_out=timed_out,
            )
        return [str(bin_path)], None

    if language == "java":
        javac = shutil.which("javac")
        java = shutil.which("java")
        if not javac or not java:
            return None, ExecuteResponse(
                status="unavailable",
                language=language,
                stdout="",
                stderr="Java JDK (javac/java) is not available in this environment.",
                exit_code=127,
                execution_time_ms=0,
            )
        source_name, main_class = _java_class_names(code)
        src = workdir / f"{source_name}.java"
        src.write_text(code, encoding="utf-8")
        code_rc, out, err, timed_out, elapsed = _run_subprocess(
            [javac, str(src)],
            cwd=str(workdir),
            stdin_data="",
            env=safe_env,
            timeout_seconds=settings.code_runner_timeout_seconds,
            cpu_seconds=settings.code_runner_max_cpu_seconds,
            max_output_bytes=settings.code_runner_max_output_bytes,
            file_blocks=COMPILE_FILE_BLOCKS,
        )
        if code_rc != 0:
            return None, ExecuteResponse(
                status="compile_error",
                language=language,
                stdout=out,
                stderr=err,
                exit_code=code_rc,
                execution_time_ms=elapsed,
                timed_out=timed_out,
            )
        heap_mb = max(64, settings.code_runner_max_memory_mb * 3 // 4)
        return [java, f"-Xmx{heap_mb}m", "-cp", str(workdir), main_class], None

    # go
    go_bin = shutil.which("go")
    if not go_bin:
        return None, ExecuteResponse(
            status="unavailable",
            language=language,
            stdout="",
            stderr="Go toolchain is not available in this environment.",
            exit_code=127,
            execution_time_ms=0,
        )
    src = workdir / "main.go"
    bin_path = workdir / "main_go_bin"
    src.write_text(code, encoding="utf-8")
    cache = workdir / ".gocache"
    if settings.code_runner_go_cache:
        # Links to the shared entries. New entries stay in this run's own directory.
        shutil.copytree(settings.code_runner_go_cache, cache, copy_function=os.symlink)
    code_rc, out, err, timed_out, elapsed = _run_subprocess(
        [go_bin, "build", "-o", str(bin_path), str(src)],
        cwd=str(workdir),
        stdin_data="",
        env={**safe_env, "GOCACHE": str(cache)},
        timeout_seconds=settings.code_runner_timeout_seconds * 2,
        cpu_seconds=settings.code_runner_max_cpu_seconds * 4,
        max_output_bytes=settings.code_runner_max_output_bytes,
        file_blocks=COMPILE_FILE_BLOCKS,
    )
    if code_rc != 0:
        return None, ExecuteResponse(
            status="compile_error",
            language=language,
            stdout=out,
            stderr=err,
            exit_code=code_rc,
            execution_time_ms=elapsed,
            timed_out=timed_out,
        )
    return [str(bin_path)], None


def _comparable(output: str) -> list[str]:
    """Ignore trailing spaces on each line and blank lines around the output."""
    return [line.rstrip() for line in output.strip().splitlines()]


def execute_sandboxed(req: ExecuteRequest, settings: RunnerSettings | None = None) -> ExecuteResponse:
    """Execute candidate code in an ephemeral sandbox directory and return structured output."""
    cfg = settings or RunnerSettings()
    with tempfile.TemporaryDirectory(prefix="mocklith-sandbox-") as tmp_dir:
        workdir = Path(tmp_dir)
        safe_env = _build_safe_env(tmp_dir)
        run_cmd, compile_err = _prepare_commands(req.language, req.code, workdir, cfg, safe_env)
        if compile_err is not None:
            return compile_err
        assert run_cmd is not None
        # Node, the JVM and Go reserve far more address space than they use, so only Python and C++
        # can be capped this way. Node and the JVM get heap flags instead.
        memory_mb = cfg.code_runner_max_memory_mb if req.language in ("python", "cpp") else 0

        if not req.test_cases:
            rc, out, err, timed_out, elapsed = _run_subprocess(
                run_cmd,
                cwd=tmp_dir,
                stdin_data=req.stdin,
                env=safe_env,
                timeout_seconds=cfg.code_runner_timeout_seconds,
                cpu_seconds=cfg.code_runner_max_cpu_seconds,
                memory_mb=memory_mb,
                max_output_bytes=cfg.code_runner_max_output_bytes,
            )
            status_val = "timeout" if timed_out else ("ok" if rc == 0 else "runtime_error")
            return ExecuteResponse(
                status=status_val,
                language=req.language,
                stdout=out,
                stderr=err,
                exit_code=rc,
                execution_time_ms=elapsed,
                timed_out=timed_out,
            )

        results: list[TestCaseResult] = []
        total_ms = 0
        any_timeout = False
        for tc in req.test_cases:
            if any_timeout or total_ms > MAX_TEST_SECONDS * 1000:
                results.append(
                    TestCaseResult(
                        id=tc.id,
                        name=tc.name,
                        passed=False,
                        stdout="",
                        stderr="Not run: an earlier test case used up the time limit.",
                        expected_stdout=tc.expected_stdout,
                        exit_code=124,
                        execution_time_ms=0,
                    )
                )
                continue
            rc, out, err, timed_out, elapsed = _run_subprocess(
                run_cmd,
                cwd=tmp_dir,
                stdin_data=tc.stdin,
                env=safe_env,
                timeout_seconds=cfg.code_runner_timeout_seconds,
                cpu_seconds=cfg.code_runner_max_cpu_seconds,
                memory_mb=memory_mb,
                max_output_bytes=cfg.code_runner_max_output_bytes,
            )
            total_ms += elapsed
            any_timeout = any_timeout or timed_out
            passed = (
                not timed_out
                and rc == 0
                and _comparable(out) == _comparable(tc.expected_stdout)
            )
            results.append(
                TestCaseResult(
                    id=tc.id,
                    name=tc.name,
                    passed=passed,
                    stdout=out,
                    stderr=err,
                    expected_stdout=tc.expected_stdout,
                    exit_code=rc,
                    timed_out=timed_out,
                    execution_time_ms=elapsed,
                )
            )

        passed_count = sum(1 for r in results if r.passed)
        overall_status = (
            "timeout"
            if any_timeout
            else ("ok" if passed_count == len(results) else "runtime_error")
        )
        first_out = results[0].stdout if results else ""
        first_err = next((r.stderr for r in results if r.stderr), "")
        return ExecuteResponse(
            status=overall_status,
            language=req.language,
            stdout=first_out,
            stderr=first_err,
            exit_code=0 if passed_count == len(results) else 1,
            execution_time_ms=total_ms,
            timed_out=any_timeout,
            test_results=results,
            passed_tests=passed_count,
            total_tests=len(results),
        )
