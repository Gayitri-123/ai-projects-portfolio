import ipaddress
import socket
from urllib.parse import urlparse

from app.exceptions import InvalidURLException, UnsafeURLException

BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal"}
BLOCKED_EXACT_IPS = {
    ipaddress.ip_address("127.0.0.1"),
    ipaddress.ip_address("0.0.0.0"),
    ipaddress.ip_address("::1"),
    ipaddress.ip_address("169.254.169.254"),
}
ALLOWED_SCHEMES = {"http", "https"}


def _is_private_or_internal(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip in BLOCKED_EXACT_IPS
        or ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_and_secure_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if not parsed.scheme or not parsed.netloc:
        raise InvalidURLException("URL must include scheme and host")

    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise UnsafeURLException("Only http and https URLs are allowed")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise InvalidURLException("URL hostname is missing")

    if hostname in BLOCKED_HOSTNAMES or ".internal" in hostname:
        raise UnsafeURLException("Internal hostnames are blocked")

    if any(hostname.startswith(prefix) for prefix in ["localhost", "ip6-localhost"]):
        raise UnsafeURLException("Localhost addresses are blocked")

    try:
        ips = {
            ipaddress.ip_address(result[4][0])
            for result in socket.getaddrinfo(hostname, parsed.port or 80, type=socket.SOCK_STREAM)
        }
    except socket.gaierror as exc:
        raise InvalidURLException(f"Could not resolve hostname: {hostname}") from exc

    for ip in ips:
        if _is_private_or_internal(ip):
            raise UnsafeURLException(f"Blocked internal/private address: {ip}")

    return parsed.geturl()
