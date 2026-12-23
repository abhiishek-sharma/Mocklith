"""Verify GitHub pagination, commit deduplication, and partial exports."""

import httpx
import pytest

from app.analysis.github import (
    GITHUB_API,
    GitHubClient,
    GitHubError,
    collect_github,
    github_username,
)


@pytest.mark.parametrize("rate_limited", [False, True])
async def test_collect_github_paginates_and_keeps_export_on_rate_limit(rate_limited):
    def commit(sha: str) -> dict:
        return {
            "sha": sha,
            "html_url": f"https://github.com/candidate/project/commit/{sha}",
            "commit": {"author": {"date": "2026-01-01"}, "message": f"Change {sha}\nDetails"},
            "parents": [],
        }

    def handle(request: httpx.Request) -> httpx.Response:
        path, params = request.url.path, request.url.params
        if path == "/users/candidate":
            return httpx.Response(200, json={"login": "candidate"})
        if path == "/users/candidate/repos":
            assert params["type"] == "owner"
            name = "project" if params["page"] == "1" else "empty"
            headers = (
                {"Link": f'<{GITHUB_API}{path}?page=2>; rel="next"'} if name == "project" else {}
            )
            return httpx.Response(
                200, json=[{"full_name": f"candidate/{name}", "fork": False}], headers=headers
            )
        if path == "/repos/candidate/project/branches":
            return httpx.Response(
                200,
                json=[
                    {"name": "main", "commit": {"sha": "b"}},
                    {"name": "feature", "commit": {"sha": "c"}},
                ],
            )
        if path == "/repos/candidate/project/commits":
            assert params["author"] == "candidate"
            if params["sha"] == "c" and rate_limited:
                return httpx.Response(403, headers={"X-RateLimit-Remaining": "0"})
            if params["sha"] == "b" and params["page"] == "1":
                return httpx.Response(
                    200,
                    json=[commit("b")],
                    headers={"Link": f'<{GITHUB_API}{path}?page=2>; rel="next"'},
                )
            if params["sha"] == "b":
                return httpx.Response(200, json=[commit("a")])
            return httpx.Response(200, json=[commit("c"), commit("a")])
        assert path == "/repos/candidate/empty/branches"
        return httpx.Response(200, json=[])

    async with httpx.AsyncClient(
        base_url=GITHUB_API, transport=httpx.MockTransport(handle)
    ) as http:
        snapshot = await collect_github(GitHubClient(http), "candidate", authenticated=False)

    assert len(snapshot["repositories"]) == 2
    assert snapshot["complete"] is not rate_limited
    assert snapshot["commit_count"] == (2 if rate_limited else 3)
    assert snapshot["repositories"][0]["commits"][0]["message"] == "Change b\nDetails"
    assert snapshot["review_evidence"][0].examples[0] == "Change b"
    assert snapshot["repositories"][1]["history_complete"] is not rate_limited


@pytest.mark.parametrize(
    "profile",
    [
        "candidate",
        " @candidate ",
        "github.com/candidate",
        "www.github.com/candidate/",
        "https://github.com/candidate?tab=repositories",
    ],
)
def test_username_is_read_from_any_way_people_paste_a_profile(profile: str) -> None:
    assert github_username(profile) == "candidate"


@pytest.mark.parametrize("profile", ["https://gitlab.com/candidate", "github.com/a/b", "a b"])
def test_other_addresses_are_refused(profile: str) -> None:
    with pytest.raises(GitHubError):
        github_username(profile)


async def test_unknown_account_is_named_in_the_error() -> None:
    transport = httpx.MockTransport(lambda _request: httpx.Response(404))
    async with httpx.AsyncClient(base_url=GITHUB_API, transport=transport) as http:
        with pytest.raises(GitHubError, match="no account named nobody-here"):
            await collect_github(GitHubClient(http), "nobody-here", authenticated=False)
