import pytest

from app.exceptions import UnsafeURLException
from app.services.url_security import validate_and_secure_url


def test_valid_public_url() -> None:
    assert validate_and_secure_url("https://example.com").startswith("https://example.com")


def test_block_localhost() -> None:
    with pytest.raises(UnsafeURLException):
        validate_and_secure_url("http://localhost:8000")


def test_block_private_ipv4() -> None:
    with pytest.raises(UnsafeURLException):
        validate_and_secure_url("http://192.168.1.5")


def test_block_metadata_ip() -> None:
    with pytest.raises(UnsafeURLException):
        validate_and_secure_url("http://169.254.169.254/latest/meta-data")
