"""Keeps the Web team's mock (mocks/reco-mock) in line with the real API:
its fixtures must have exactly the fields the real service returns."""
import json
from pathlib import Path

from src.service import EVENT_TYPES, RecommendationService

FIXTURES = Path(__file__).resolve().parents[2] / "mocks" / "reco-mock" / "fixtures.json"


def test_mock_items_have_the_same_fields_as_the_real_api(dataset):
    fixtures = json.loads(FIXTURES.read_text(encoding="utf-8"))
    service = RecommendationService(dataset, buy_again=False)
    real_fields = set(service.popular_products(None, 1)["items"][0])
    for feature in ("popular", "usual", "buy_again"):
        assert fixtures[feature], f"mock has no {feature} items"
        for item in fixtures[feature]:
            assert set(item) == real_fields
            assert item["reason"]


def test_mock_accepts_the_same_event_types(dataset):
    fixtures = json.loads(FIXTURES.read_text(encoding="utf-8"))
    assert tuple(fixtures["event_types"]) == EVENT_TYPES
