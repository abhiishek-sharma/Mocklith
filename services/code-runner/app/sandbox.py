"""Isolated subprocess execution sandbox with resource limits, timeouts, and cleanup."""

import os
import shutil
import signal
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Literal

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


def _run_subprocess(
    cmd: list[str],
    *,
    cwd: str,
    stdin_data: str,
    env: dict[str, str],
    timeout_seconds: int,
    cpu_seconds: int,
    memory_mb: int,
    max_output_bytes: int,
) -> tuple[int, str, str, bool, int]:
    started = time.perf_counter()
    # Apply POSIX ulimit CPU & file-size caps and isolate session without preexec_fn
    limited_cmd = [
        "/bin/sh",
        "-c",
        'ulimit -t "$1" 2>/dev/null || true; ulimit -f 16384 2>/dev/null || true; shift; exec "$@"',
        "_",
        str(cpu_seconds),
        *cmd,
    ]
    proc = subprocess.Popen(
        limited_cmd,
        cwd=cwd,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
        text=True,
        start_new_session=True,
    )
    timed_out = False
    try:
        out, err = proc.communicate(input=stdin_data, timeout=timeout_seconds)
        exit_code = proc.returncode if proc.returncode is not None else 1
        if exit_code in (-signal.SIGXCPU, 128 + signal.SIGXCPU):
            timed_out = True
            err = (err or "") + f"\nExecution exceeded CPU limit ({cpu_seconds}s)."
    except subprocess.TimeoutExpired:
        timed_out = True
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
        except OSError:
            proc.kill()
        out, err = proc.communicate()
        err = (err or "") + f"\nExecution timed out after {timeout_seconds}s."
        exit_code = 124

    elapsed_ms = int((time.perf_counter() - started) * 1000)
    return (
        exit_code,
        (out or "")[:max_output_bytes],
        (err or "")[:max_output_bytes],
        timed_out,
        elapsed_ms,
    )


def _prepare_commands(
    language: CodingLanguage,
    code: str,
    workdir: Path,
    settings: RunnerSettings,
    safe_env: dict[str, str],
) -> tuple[list[str] | None, ExecuteResponse | None]:
    """Write source file, compile if needed, and return `(run_cmd, error_response)`."""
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
        return [node, str(src)], None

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
        code_rc, out, err, timed_out, elapsed = _run_subprocess(
            [tsc, "--target", "ES2022", "--module", "commonjs", str(src)],
            cwd=str(workdir),
            stdin_data="",
            env=safe_env,
            timeout_seconds=settings.code_runner_timeout_seconds,
            cpu_seconds=settings.code_runner_max_cpu_seconds,
            memory_mb=settings.code_runner_max_memory_mb,
            max_output_bytes=settings.code_runner_max_output_bytes,
        )
        if code_rc != 0:
            return None, ExecuteResponse(
                status="compile_error",
                language=language,
                stdout=out,
                stderr=err or out,
                exit_code=code_rc,
                execution_time_ms=elapsed,
                timed_out=timed_out,
            )
        return [node, str(workdir / "main.js")], None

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
            memory_mb=settings.code_runner_max_memory_mb,
            max_output_bytes=settings.code_runner_max_output_bytes,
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
        src = workdir / "Main.java"
        src.write_text(code, encoding="utf-8")
        code_rc, out, err, timed_out, elapsed = _run_subprocess(
            [javac, str(src)],
            cwd=str(workdir),
            stdin_data="",
            env=safe_env,
            timeout_seconds=settings.code_runner_timeout_seconds,
            cpu_seconds=settings.code_runner_max_cpu_seconds,
            memory_mb=settings.code_runner_max_memory_mb,
            max_output_bytes=settings.code_runner_max_output_bytes,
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
        return [java, "-Xmx192m", "-cp", str(workdir), "Main"], None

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
    code_rc, out, err, timed_out, elapsed = _run_subprocess(
        [go_bin, "build", "-o", str(bin_path), str(src)],
        cwd=str(workdir),
        stdin_data="",
        env={**safe_env, "GOCACHE": str(workdir / ".gocache")},
        timeout_seconds=settings.code_runner_timeout_seconds * 2,
        cpu_seconds=settings.code_runner_max_cpu_seconds,
        memory_mb=settings.code_runner_max_memory_mb,
        max_output_bytes=settings.code_runner_max_output_bytes,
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

        if not req.test_cases:
            rc, out, err, timed_out, elapsed = _run_subprocess(
                run_cmd,
                cwd=tmp_dir,
                stdin_data=req.stdin,
                env=safe_env,
                timeout_seconds=cfg.code_runner_timeout_seconds,
                cpu_seconds=cfg.code_runner_max_cpu_seconds,
                memory_mb=cfg.code_runner_max_memory_mb,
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
            rc, out, err, timed_out, elapsed = _run_subprocess(
                run_cmd,
                cwd=tmp_dir,
                stdin_data=tc.stdin,
                env=safe_env,
                timeout_seconds=cfg.code_runner_timeout_seconds,
                cpu_seconds=cfg.code_runner_max_cpu_seconds,
                memory_mb=cfg.code_runner_max_memory_mb,
                max_output_bytes=cfg.code_runner_max_output_bytes,
            )
            total_ms += elapsed
            any_timeout = any_timeout or timed_out
            passed = (
                not timed_out
                and rc == 0
                and out.strip() == tc.expected_stdout.strip()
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
