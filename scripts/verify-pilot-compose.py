"""Validate the rendered pilot config without starting containers or retaining credentials."""

import json
import os
import secrets
import subprocess

env = {
    **os.environ,
    **{
        k: secrets.token_hex(32)
        for k in (
            "MOCKLITH_FIT_TOKEN",
            "ADMIN_PASSWORD",
            "ADMIN_SESSION_SECRET",
            "CODE_RUNNER_INTERNAL_TOKEN",
            "POSTGRES_PASSWORD",
        )
    },
}
env.update(
    MOCKLITH_LIVE_REPLICAS="http://a:11434,http://b:11434",
    FIT_THREADS="1",
    CLOUDFLARE_API_TOKEN=secrets.token_hex(32),
    MOCKLITH_LOCAL_FIRST="true",
    MOCKLITH_COMPACT_INFERENCE="true",
    MOCKLITH_INCREMENTAL_GRADING="true",
    MOCKLITH_COMPACT_LESSON_SCORES="true",
    MOCKLITH_GRADING_URL="http://grader:11434",
    NEXT_PUBLIC_API_URL="https://api.example.invalid",
    API_CORS_ORIGINS="https://app.example.invalid",
)
command = [
    "docker",
    "compose",
    "--env-file",
    "/dev/null",
    "-f",
    "docker-compose.yml",
    "-f",
    "docker-compose.quill.yml",
    "-f",
    "docker-compose.pilot.yml",
    "config",
    "--format",
    "json",
]
services = json.loads(subprocess.check_output(command, env=env))["services"]
assert {"web", "api", "postgres", "quill", "job-fit", "code-runner"} <= services.keys()
for name, service in services.items():
    ports = service.get("ports", [])
    if name in ("web", "api"):
        assert len(ports) == 1 and ports[0]["host_ip"] == "127.0.0.1"
    else:
        assert not ports, name
assert services["api"]["environment"]["MOCKLITH_LIVE_REPLICAS"] == env["MOCKLITH_LIVE_REPLICAS"]
assert services["api"]["environment"]["MOCKLITH_GRADING_URL"] == env["MOCKLITH_GRADING_URL"]
assert services["api"]["environment"]["CLOUDFLARE_API_TOKEN"] == env["CLOUDFLARE_API_TOKEN"]
assert all(
    env["CLOUDFLARE_API_TOKEN"] not in json.dumps(value)
    for key, value in services.items()
    if key != "api"
)
assert services["api"]["environment"]["MOCKLITH_LOCAL_FIRST"] == "true"
assert services["api"]["environment"]["MOCKLITH_COMPACT_INFERENCE"] == "true"
assert services["api"]["environment"]["MOCKLITH_INCREMENTAL_GRADING"] == "true"
assert services["api"]["environment"]["MOCKLITH_COMPACT_LESSON_SCORES"] == "true"
assert services["job-fit"]["environment"]["FIT_THREADS"] == "1"
assert services["api"]["environment"]["MOCKLITH_PREWARM_LIVE"] == "true"
assert services["web"]["environment"]["MOCKLITH_FIT_TOKEN"] == env["MOCKLITH_FIT_TOKEN"]
assert services["job-fit"]["network_mode"] == "service:web"
assert services["job-fit"]["environment"]["MOCKLITH_FIT_TOKEN"] == env["MOCKLITH_FIT_TOKEN"]
assert (
    services["api"]["environment"]["CODE_RUNNER_INTERNAL_TOKEN"]
    == env["CODE_RUNNER_INTERNAL_TOKEN"]
)
assert services["web"]["build"]["args"]["NEXT_PUBLIC_API_URL"] == env["NEXT_PUBLIC_API_URL"]
assert env["POSTGRES_PASSWORD"] in services["api"]["environment"]["DATABASE_URL"]
print("Validated pilot configuration for", sorted(services))

beta_command = command[:-3] + ["-f", "docker-compose.beta.yml", *command[-3:]]
beta_env = {k: v for k, v in env.items() if not k.startswith("MOCKLITH_") or k == "MOCKLITH_FIT_TOKEN"}
beta = json.loads(subprocess.check_output(beta_command, env=beta_env))["services"]
api = beta["api"]["environment"]
for feature in ("LOCAL_FIRST", "LOCAL_PROBES_ONLY", "COMPACT_INFERENCE",
                "INCREMENTAL_GRADING", "COMPACT_LESSON_SCORES"):
    assert api["MOCKLITH_" + feature] == "true"
assert api["MOCKLITH_ASSESSMENT_SECONDS"] == "140"
assert all(beta[name].get("ports") == services[name].get("ports") for name in services)
print("Validated five-person beta overlay")

# A remote scorer must not also load the large local graph on the interview host.
env["MOCKLITH_REMOTE_FIT_URL"] = "https://fit.example.invalid"
remote = command[:-3] + ["-f", "docker-compose.remote-fit.yml", *command[-3:]]
split = json.loads(subprocess.check_output(remote, env=env))["services"]
assert "job-fit" not in split
assert split["web"]["environment"]["MOCKLITH_FIT_URL"] == env["MOCKLITH_REMOTE_FIT_URL"]
assert split["web"]["environment"]["MOCKLITH_FIT_TOKEN"] == env["MOCKLITH_FIT_TOKEN"]
print("Validated remote screening overlay")
