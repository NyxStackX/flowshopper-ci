"""Similar products, picked for you and cold start, served through the contract routes."""
import pytest
from fastapi.testclient import TestClient

from src import api
from src.service import RecommendationService


@pytest.fixture
def client(rich_dataset):
    api._service = RecommendationService(rich_dataset, buy_again=False)
    with TestClient(api.app) as test_client:
        yield test_client
    api._service = None


def test_the_three_features_are_loaded(client):
    service = api._service
    assert service.similar is not None and service.picked_for_you is not None and service.cold_start is not None


def test_similar_never_suggests_the_product_itself_and_follows_the_item_format(client):
    response = client.get("/v1/recommendations/similar", params={"product_id": "P-BREAD", "k": 3})
    assert response.status_code == 200
    body = response.json()
    assert body["feature"] == "similar" and body["product_id"] == "P-BREAD"
    ids = [item["product_id"] for item in body["items"]]
    assert "P-BREAD" not in ids
    for item in body["items"]:
        assert set(item) == {"product_id", "name", "price_bells", "reason", "in_stock"}
        assert item["reason"]


def test_similar_respects_declared_allergens(client):
    # V-R00 declared milk: milk is never suggested to them as a replacement.
    items = client.get("/v1/recommendations/similar", params={"product_id": "P-BREAD", "user_id": "V-R00", "k": 5}).json()["items"]
    assert "P-MILK" not in [item["product_id"] for item in items]


def test_similar_errors(client):
    assert client.get("/v1/recommendations/similar", params={"product_id": "P-NOPE"}).json()["error"]["code"] == "unknown_product"
    assert client.get("/v1/recommendations/similar", params={"product_id": "P-BREAD", "user_id": "V-NOPE"}).status_code == 404


def test_picked_for_you_needs_a_history(client):
    response = client.get("/v1/recommendations/picked_for_you", params={"user_id": "V-R01"})
    assert response.status_code == 200 and response.json()["feature"] == "picked_for_you"
    client.post("/v1/villagers", json={"user_id": "V-NEW"})
    assert client.get("/v1/recommendations/picked_for_you", params={"user_id": "V-NEW"}).json()["error"]["code"] == "not_enough_history"


def test_cold_start_uses_the_aisles_a_new_villager_likes(client):
    client.post("/v1/villagers", json={"user_id": "V-NEW", "favorite_categories": ["Bakery"]})
    body = client.get("/v1/recommendations/cold_start", params={"user_id": "V-NEW", "k": 3}).json()
    assert body["feature"] == "cold_start" and body["items"]
    assert all(item["reason"] for item in body["items"])


def test_health_reports_the_new_contract_version(client):
    assert client.get("/health").json()["contract_version"] == "0.4.0"
