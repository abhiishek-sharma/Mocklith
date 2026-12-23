"""Import repository metadata and account-authored commit history from GitHub."""

import re
import time
from collections.abc import AsyncIterator
from typing import Annotated
from urllib.parse import quote, urlsplit

import httpx
from pydantic import BaseModel, Field, SecretStr

GITHUB_API = "https://api.github.com"
USERNAME = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?"
REPOSITORY = rf"{USERNAME}/[A-Za-z0-9_.-]{{1,100}}"
MAX_REQUESTS = 1000
MAX_COMMITS = 50000
MAX_IMPORT_SECONDS = 180


class GitHubImportRequest(BaseModel):
    profile: str = Field(min_length=1, max_length=240)
    token: SecretStr | None = None


class RepositoryEvidence(BaseModel):
    repository: str = Field(pattern=rf"^{REPOSITORY}$")
    description: str = Field(default="", max_length=160)
    language: str = Field(default="", max_length=40)
    topics: list[Annotated[str, Field(max_length=50)]] = Field(default_factory=list, max_length=5)
    authored_commits: int = Field(ge=0, le=MAX_COMMITS)
    examples: list[Annotated[str, Field(max_length=100)]] = Field(
        default_factory=list, max_length=3
    )
    fork: bool = False


class GitHubError(ValueError):
    pass


class IncompleteImport(GitHubError):
    pass


class RepositoryUnavailable(GitHubError):
    pass


def github_username(profile: str) -> str:
    value = profile.strip().removeprefix("@")
    if value.lower().startswith(("github.com/", "www.github.com/")):
        value = f"https://{value}"
    if value.lower().startswith(("https://", "http://")):
        try:
            parsed = urlsplit(value)
        except ValueError as exc:
            raise GitHubError("Enter a github.com profile URL or username.") from exc
        if parsed.netloc.lower() not in {"github.com", "www.github.com"}:
            raise GitHubError("Enter a github.com profile URL or username.")
        value = parsed.path.strip("/")
    if not re.fullmatch(USERNAME, value):
        raise GitHubError("Enter a GitHub profile URL or username.")
    return value


class GitHubClient:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.requests = 0
        self.deadline = time.monotonic() + MAX_IMPORT_SECONDS

    async def get(self, path: str, **params) -> httpx.Response:
        if self.requests >= MAX_REQUESTS:
            raise IncompleteImport("Stopped at the GitHub request limit for this import.")
        time_left = self.deadline - time.monotonic()
        if time_left <= 0:
            raise IncompleteImport("Stopped at the GitHub import time limit.")
        self.requests += 1
        try:
            response = await self.client.get(path, params=params, timeout=min(time_left, 15))
        except httpx.RequestError as exc:
            raise IncompleteImport("GitHub did not respond. Retry the import in a moment.") from exc
        if response.status_code == 429 or (
            response.status_code == 403
            and (
                response.headers.get("x-ratelimit-remaining") == "0"
                or "retry-after" in response.headers
                or "rate limit" in response.text.lower()
            )
        ):
            raise IncompleteImport("GitHub rate limit reached. Try again later or add a token.")
        if response.status_code == 401:
            raise GitHubError("GitHub rejected the access token.")
        return response

    async def pages(self, path: str, *, empty_repo_ok=False, **params) -> AsyncIterator[dict]:
        page = 1
        while True:
            response = await self.get(path, per_page=100, page=page, **params)
            if response.status_code == 409 and empty_repo_ok:
                return
            if response.status_code != 200:
                raise RepositoryUnavailable(f"GitHub returned {response.status_code} for {path}.")
            for item in response.json():
                yield item
            if "next" not in response.links:
                return
            page += 1


async def import_github(req: GitHubImportRequest) -> dict:
    username = github_username(req.profile)
    headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if req.token:
        token = req.token.get_secret_value()
        if not re.fullmatch(r"[A-Za-z0-9_]{1,512}", token):
            raise GitHubError("Enter a valid GitHub personal access token.")
        headers["Authorization"] = f"Bearer {token}"
    async with httpx.AsyncClient(base_url=GITHUB_API, headers=headers, timeout=15) as client:
        return await collect_github(GitHubClient(client), username, bool(req.token))


async def collect_github(api: GitHubClient, username: str, authenticated: bool) -> dict:
    response = await api.get(f"/users/{username}")
    if response.status_code == 404:
        raise GitHubError(f"GitHub has no account named {username}.")
    if response.status_code != 200:
        raise GitHubError(f"Could not load the GitHub profile (HTTP {response.status_code}).")
    profile = response.json()
    login = profile["login"]
    if authenticated:
        viewer = await api.get("/user")
        if viewer.status_code != 200 or viewer.json()["login"].lower() != login.lower():
            raise GitHubError("Use a GitHub token that belongs to the profile being imported.")

    repositories: list[dict] = []
    warnings: list[str] = []
    commit_count = 0
    path = "/user/repos" if authenticated else f"/users/{login}/repos"
    visibility = {"affiliation": "owner"} if authenticated else {"type": "owner"}
    try:
        async for repository in api.pages(path, sort="pushed", **visibility):
            repositories.append(
                {
                    "metadata": repository,
                    "branches": [],
                    "commits": [],
                    "history_complete": False,
                }
            )
    except (IncompleteImport, RepositoryUnavailable) as exc:
        warnings.append(str(exc))

    for entry in repositories:
        repo = entry["metadata"]
        repo_path = f"/repos/{quote(repo['full_name'], safe='/')}"
        seen_commits: set[str] = set()
        seen_heads: set[str] = set()
        try:
            async for branch in api.pages(f"{repo_path}/branches", empty_repo_ok=True):
                entry["branches"].append(branch)
            for branch in entry["branches"]:
                head = branch["commit"]["sha"]
                if head in seen_heads:
                    continue
                seen_heads.add(head)
                async for item in api.pages(
                    f"{repo_path}/commits", empty_repo_ok=True, sha=head, author=login
                ):
                    sha = item["sha"]
                    if sha in seen_commits:
                        continue
                    if commit_count >= MAX_COMMITS:
                        raise IncompleteImport("Stopped at 50,000 authored commits.")
                    seen_commits.add(sha)
                    commit_count += 1
                    commit = item["commit"]
                    entry["commits"].append(
                        {
                            "sha": sha,
                            "url": item["html_url"],
                            "authored_at": commit["author"]["date"],
                            "message": commit["message"],
                            "parents": [parent["sha"] for parent in item["parents"]],
                        }
                    )
            entry["history_complete"] = True
        except IncompleteImport as exc:
            warnings.append(str(exc))
            break
        except RepositoryUnavailable as exc:
            warnings.append(str(exc))

    eligible = [entry for entry in repositories if entry["commits"]]
    eligible.sort(
        key=lambda entry: (not entry["metadata"]["fork"], len(entry["commits"])), reverse=True
    )
    evidence = []
    for entry in eligible[:10]:
        repo = entry["metadata"]
        recent_commits = sorted(
            entry["commits"], key=lambda commit: commit["authored_at"], reverse=True
        )
        subjects = [commit["message"].partition("\n")[0][:100] for commit in recent_commits[:3]]
        evidence.append(
            RepositoryEvidence(
                repository=repo["full_name"],
                description=(repo.get("description") or "")[:160],
                language=(repo.get("language") or "")[:40],
                topics=repo.get("topics", [])[:5],
                authored_commits=len(entry["commits"]),
                examples=list(dict.fromkeys(subjects)),
                fork=repo["fork"],
            )
        )

    if any(not entry["history_complete"] for entry in repositories) and not warnings:
        warnings.append("Stopped at the GitHub import limit before collecting every branch.")
    return {
        "schema_version": 1,
        "profile": profile,
        "repositories": repositories,
        "commit_count": commit_count,
        "complete": not warnings,
        "warnings": warnings,
        "review_evidence": evidence,
    }
