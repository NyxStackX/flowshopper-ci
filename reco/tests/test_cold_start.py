"""Cold start, first step: a new villager with no history.
The dedicated cold-start feature (stated preferences + content similarity) comes next;
these tests pin the behavior it must keep."""
import pytest
from fastapi.testclient import TestClient

from src import api
from src.service import RecommendationService


@pytest.fixture
def client(dataset):
    api._service = RecommendationService(dataset, buy_again=False)
    with TestClient(api.app) as test_client:
        yield test_client
    api._service = None


def test_new_villager_gets_popular_products_filtered_by_stated_allergens(client):
    created = client.post("/v1/villagers", json={"user_id": "V-NEW", "allergens": ["gluten"]})
    assert created.status_code == 201 and created.json()["created"]
    items = client.get("/v1/recommendations/popular", params={"user_id": "V-NEW"}).json()["items"]
    assert items and "P-BREAD" not in [item["product_id"] for item in items]


def test_new_villager_has_no_usual_products_and_is_told_why(client):
    client.post("/v1/villagers", json={"user_id": "V-NEW"})
    response = client.get("/v1/recommendations/usual", params={"user_id": "V-NEW"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "not_enough_history"


def test_first_order_starts_the_history(client):
    client.post("/v1/villagers", json={"user_id": "V-NEW"})
    order = {"event_id": "o-1", "type": "order_confirmed", "user_id": "V-NEW",
             "items": [{"product_id": "P-RICE", "quantity": 2}]}
    assert client.post("/v1/events", json={"events": [order]}).json()["accepted"] == 1
    items = client.get("/v1/recommendations/usual", params={"user_id": "V-NEW"}).json()["items"]
    assert [item["product_id"] for item in items] == ["P-RICE"]
    assert items[0]["reason"] == "In 1 of your 1 orders"
