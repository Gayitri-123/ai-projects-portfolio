from app.services.link_checker import normalize_links


def test_broken_link_filtering() -> None:
    links = normalize_links(
        "https://example.com/shop",
        [
            "/products",
            "mailto:test@example.com",
            "#section",
            "javascript:void(0)",
            "https://other.com/page",
        ],
        include_external=False,
    )
    assert links == ["https://example.com/products"]
