"""Connections to AI services, kept off the host's own network when Mocklith is shared."""

import ipaddress
import socket
import ssl
from collections.abc import Iterable
from urllib.request import getproxies

import anyio
import httpcore
import httpx

from app.core.config import Settings, get_settings
from app.providers.errors import ProviderError

LOCAL_OLLAMA_URL = "http://127.0.0.1:11434/v1"
_NAT64 = ipaddress.ip_network("64:ff9b::/96")


class AddressNotAllowedError(ProviderError):
    """The address of an AI service lies inside the network that hosts Mocklith."""

    def __init__(self) -> None:
        super().__init__(
            "This Mocklith server only connects to AI services on the public internet. "
            "The person who runs it can allow this address with ALLOWED_PRIVATE_AI_HOSTS.",
            category="network",
        )


def is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    if isinstance(ip, ipaddress.IPv6Address):
        if ip in _NAT64:
            ip = ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
        else:
            ip = ip.ipv4_mapped or ip.sixtofour or ip
    return ip.is_global and not ip.is_multicast


async def _public_addresses(host: str, port: int) -> list[str]:
    try:
        found = await anyio.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise httpcore.ConnectError(str(exc)) from exc
    addresses = [str(entry[4][0]) for entry in found]
    if not all(is_public(address) for address in addresses):
        raise AddressNotAllowedError
    return addresses


class _PublicOnlyBackend(httpcore.AnyIOBackend):
    """Connects to the very address that was checked, so a name can't change in between."""

    async def connect_tcp(
        self,
        host: str,
        port: int,
        timeout: float | None = None,
        local_address: str | None = None,
        socket_options: Iterable[httpcore.SOCKET_OPTION] | None = None,
    ) -> httpcore.AsyncNetworkStream:
        with anyio.move_on_after(timeout) as scope:
            addresses = await _public_addresses(host, port)
        if scope.cancelled_caught:
            raise httpcore.ConnectTimeout
        error: Exception = httpcore.ConnectError("No address found")
        for address in addresses:
            try:
                return await super().connect_tcp(
                    address, port, timeout, local_address, socket_options
                )
            except (httpcore.ConnectError, httpcore.ConnectTimeout) as exc:
                error = exc
        raise error


class _PublicOnlyTransport(httpx.AsyncHTTPTransport):
    def __init__(self, ssl_context: ssl.SSLContext) -> None:
        super().__init__(verify=ssl_context)
        self._pool = httpcore.AsyncConnectionPool(
            ssl_context=ssl_context, network_backend=_PublicOnlyBackend()
        )


async def _check_before_proxy(request: httpx.Request) -> None:
    await _public_addresses(request.url.host, request.url.port or 443)


def _is_shared(settings: Settings) -> bool:
    """Whether people open Mocklith from other computers, going by the web addresses it serves."""
    hosts = [httpx.URL(origin).host for origin in settings.cors_origins_list if origin != "*"]
    local = all(host in ("localhost", "127.0.0.1", "::1") for host in hosts)
    return "*" in settings.cors_origins_list or not local


def provider_client(
    base_url: str, *, timeout: httpx.Timeout | float, verify: ssl.SSLContext
) -> httpx.AsyncClient:
    """An HTTP client for one AI service. On a shared server it refuses private addresses."""
    settings = get_settings()
    url = httpx.URL(base_url)
    names = {url.host, f"{url.host}:{url.port or (443 if url.scheme == 'https' else 80)}"}
    allowed = {name.strip().lower() for name in settings.allowed_private_ai_hosts.split(",")}
    own_ollama = bool(settings.mocklith_coach_local_model.strip()) and base_url == LOCAL_OLLAMA_URL
    if not _is_shared(settings) or own_ollama or names & allowed:
        return httpx.AsyncClient(timeout=timeout, verify=verify)
    if getproxies().keys() & {"http", "https", "all"}:
        # The proxy makes the connection, so the address can only be checked beforehand.
        return httpx.AsyncClient(
            timeout=timeout, verify=verify, event_hooks={"request": [_check_before_proxy]}
        )
    return httpx.AsyncClient(timeout=timeout, transport=_PublicOnlyTransport(verify))
