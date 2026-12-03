import pytest

from app.exceptions import ElementNotFoundException
from app.services.locator_service import find_clickable_element


class DummyPage:
    @property
    def frames(self):
        return []


@pytest.mark.asyncio
async def test_locator_fallback_not_found() -> None:
    with pytest.raises(ElementNotFoundException):
        await find_clickable_element(DummyPage(), "non-existent")
