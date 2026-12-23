"""A shared server must not be a way into the network it runs in."""

import asyncio
import socket

import anyio
import pytest

from app.core.config import get_settings
from app.providers import network
from app.providers.adapters import OpenAICompatibleAdapter, ProviderError
from app.providers.schemas import ChatMessage, RuntimeProviderConfig

HELLO = [ChatMessage(role="user", content="Hello")]
PROXY_NAMES = ("http_proxy", "https_proxy", "all_proxy")


@pytest.fixture
def server(monkeypatch: pytest.MonkeyPatch):
    """Return a function that sets who can open this Mocklith, and which addresses it may use."""
    for name in PROXY_NAMES:
        monkeypatch.delenv(name, raising=False)
        monkeypatch.delenv(name.upper(), raising=False)

    def configure(**values: str) -> None:
        for name, value in values.items():
            monkeypatch.setenv(name.upper(), value)
        get_settings.cache_clear()

    yield configure
    monkeypatch.undo()
    get_settings.cache_clear()


async def _ask(base_url: str) -> str:
    config = RuntimeProviderConfig(provider_id="custom", base_url=base_url, selected_model="m")
    return await OpenAICompatibleAdapter().complete(config, HELLO, timeout_seconds=5)


@pytest.fixture
async def private_ai():
    """An AI service on this machine, and the paths that were asked of it."""
    asked: list[str] = []

    async def answer(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        asked.append((await reader.readline()).decode().split()[1])
        body = b'{"choices": [{"message": {"content": "secret"}}]}'
        writer.write(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n%s" % (len(body), body))
        await writer.drain()
        writer.close()

    running = await asyncio.start_server(answer, "127.0.0.1", 0)
    yield running.sockets[0].getsockname()[1], asked
    running.close()


@pytest.mark.parametrize(
    "address",
    ["127.0.0.1", "10.1.2.3", "172.18.0.2", "192.168.1.5", "169.254.169.254", "0.0.0.0",
     "100.64.0.1", "::1", "fe80::1%eth0", "fd00::1", "::ffff:10.0.0.1", "64:ff9b::a00:1",
     "2002:a00:1::", "224.0.0.1"],
)
def test_addresses_inside_a_network_are_private(address: str) -> None:
    assert not network.is_public(address)


def test_addresses_on_the_internet_are_public() -> None:
    assert network.is_public("1.1.1.1")
    assert network.is_public("2606:4700:4700::1111")


@pytest.mark.parametrize("host", ["127.0.0.1", "localhost", "[::ffff:127.0.0.1]", "2130706433"])
async def test_shared_server_does_not_reach_its_own_network(server, private_ai, host) -> None:
    port, asked = private_ai
    server(api_cors_origins="https://mocklith.example.edu")
    with pytest.raises(ProviderError, match="only connects to AI services on the public internet"):
        await _ask(f"http://{host}:{port}/v1")
    assert asked == []


async def test_a_proxy_does_not_open_the_way(server, private_ai) -> None:
    port, asked = private_ai
    server(api_cors_origins="https://mocklith.example.edu", https_proxy="http://127.0.0.1:9")
    with pytest.raises(ProviderError, match="public internet"):
        await _ask(f"http://127.0.0.1:{port}/v1")
    assert asked == []


async def test_a_name_that_changes_its_address_is_checked_where_it_connects(
    server, private_ai, monkeypatch: pytest.MonkeyPatch
) -> None:
    port, asked = private_ai
    server(api_cors_origins="https://mocklith.example.edu")
    answers = iter(["1.1.1.1", "127.0.0.1"])
    connected: list[str] = []

    async def lookup(host, port, **_kwargs):  # noqa: ANN001, ANN202
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (next(answers), port))]

    async def connect(remote_host, **_kwargs):  # noqa: ANN001, ANN202
        connected.append(str(remote_host))
        raise OSError("stop here")

    monkeypatch.setattr(network.anyio, "getaddrinfo", lookup)
    monkeypatch.setattr(anyio, "connect_tcp", connect)
    with pytest.raises(ProviderError):
        await _ask(f"http://rebind.example:{port}/v1")
    assert connected == ["1.1.1.1"]
    assert asked == []


async def test_the_owner_can_allow_a_private_service(server, private_ai) -> None:
    port, _asked = private_ai
    server(
        api_cors_origins="https://mocklith.example.edu",
        allowed_private_ai_hosts=f"ollama.school.lan, 127.0.0.1:{port}",
    )
    assert await _ask(f"http://127.0.0.1:{port}/v1") == "secret"


async def test_mocklith_on_your_own_computer_reaches_local_models(server, private_ai) -> None:
    port, _asked = private_ai
    server(api_cors_origins="http://localhost:3100,http://127.0.0.1:3100")
    assert await _ask(f"http://127.0.0.1:{port}/v1") == "secret"
