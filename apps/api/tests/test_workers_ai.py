import json

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import get_settings
from app.providers import workers_ai
from app.providers.errors import ProviderError

QUESTION = "How would you test the queue under load?"


@pytest.fixture
def configured(monkeypatch):
    cfg = get_settings()
    monkeypatch.setattr(cfg, "cloudflare_account_id", "0" * 32)
    monkeypatch.setattr(cfg, "cloudflare_api_token", SecretStr("test-token"))
    monkeypatch.setattr(cfg, "cloudflare_ai_model", workers_ai.GRANITE)
    return cfg


async def test_only_minimized_answer_and_role_reach_fixed_origin(configured, monkeypatch):
    async def post(self, url, headers, **kwargs):
        assert not self.follow_redirects and not self.trust_env
        assert (
            url
            == "https://api.cloudflare.com/client/v4/accounts/"
            + "0" * 32
            + "/ai/run/"
            + workers_ai.GRANITE
        )
        assert headers == {"Authorization": "Bearer test-token"}
        body = kwargs["json"]
        assert body["max_tokens"] == 42
        content = body["messages"][-1]["content"]
        supplied = json.loads(content)
        assert set(supplied) == {"role", "answer"}
        assert len(supplied["answer"]) <= 900
        assert all(
            word not in content for word in ["555", "foo@", "https://", "hidden", "test-token"]
        )
        return httpx.Response(
            200, json={"success": True, "result": {"choices": [{"message": {"content": QUESTION}}]}}
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    q, meta = await workers_ai.follow_up(
        "Engineer foo@example.org",
        "queue https://example.org +1 555 555 1234 " + "data " * 200 + "hidden",
    )
    assert q == QUESTION and meta.provider_id == "cloudflare"
    assert (
        "test-token" not in repr(configured) + configured.model_dump_json() + meta.model_dump_json()
    )


@pytest.mark.parametrize(
    "status,content",
    [
        (200, "What specific challenges did you encounter?"),
        (200, "How would you handle an outage?"),
        (200, "What would you use the queue for? How would you test it?"),
        (200, None),
        (301, QUESTION),
        (429, QUESTION),
        (503, QUESTION),
    ],
)
async def test_invalid_question_or_failure_never_retries(configured, monkeypatch, status, content):
    calls = []

    async def post(*args, **kwargs):
        calls.append(1)
        return httpx.Response(status, json={"success": True, "result": {"response": content}})

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    with pytest.raises(ProviderError):
        await workers_ai.follow_up("Engineer", "I used a queue.")
    assert calls == [1]


def test_invalid_config_disables_remote(configured, monkeypatch):
    assert workers_ai.available()
    monkeypatch.setattr(configured, "cloudflare_account_id", "/example")
    assert not workers_ai.available()
