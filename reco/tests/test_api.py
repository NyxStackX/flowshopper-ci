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


@pytest.fixture
def rich_client(rich_dataset):
    api._service = RecommendationService(rich_dataset)
    with TestClient(api.app) as test_client:
        yield test_client
    api._service = None


def ids(response):
    return [item["product_id"] for item in response.json()["items"]]


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["products"] == 6


def test_popular_excludes_out_of_stock_and_has_reasons(client):
    response = client.get("/v1/recommendations/popular", params={"k": 5})
    assert response.status_code == 200
    assert "P-HAM" not in ids(response)
    assert all(item["reason"].startswith("Bought by") for item in response.json()["items"])
    assert "X-Response-Time-Ms" in response.headers


def test_popular_applies_declared_allergens(client):
    response = client.get("/v1/recommendations/popular", params={"user_id": "V-B"})
    assert "P-MILK" not in ids(response)
    assert "P-APPLE" not in ids(response)       # unknown allergens are not safe


def test_usual_keeps_out_of_stock_flagged(client):
    items = client.get("/v1/recommendations/usual", params={"user_id": "V-A"}).json()["items"]
    ham = [item for item in items if item["product_id"] == "P-HAM"]
    assert ham and ham[0]["in_stock"] is False


def test_vegan_villager_never_gets_non_vegan_food(client):
    assert "P-MILK" not in ids(client.get("/v1/recommendations/usual", params={"user_id": "V-C"}))


def test_explicit_errors(client):
    unknown = client.get("/v1/recommendations/usual", params={"user_id": "V-NOPE"})
    assert unknown.status_code == 404 and unknown.json()["error"]["code"] == "unknown_villager"
    bad_k = client.get("/v1/recommendations/popular", params={"k": 50})
    assert bad_k.status_code == 400 and bad_k.json()["error"]["code"] == "invalid_parameter"


def test_dismissed_suggestion_disappears(client):
    assert "P-BREAD" in ids(client.get("/v1/recommendations/usual", params={"user_id": "V-A"}))
    event = {"event_id": "e-1", "type": "recommendation_dismissed", "user_id": "V-A",
             "product_id": "P-BREAD", "feature": "usual"}
    assert client.post("/v1/events", json={"events": [event]}).json()["accepted"] == 1
    assert "P-BREAD" not in ids(client.get("/v1/recommendations/usual", params={"user_id": "V-A"}))


def test_events_rejected_with_reason_and_duplicates_ignored(client):
    good = {"event_id": "e-2", "type": "recommendation_clicked", "user_id": "V-A",
            "product_id": "P-BREAD", "feature": "popular"}
    bad = {"event_id": "e-3", "type": "page_view", "user_id": "V-A"}
    result = client.post("/v1/events", json={"events": [good, good, bad]}).json()
    assert result["accepted"] == 1 and result["duplicates"] == 1
    assert result["rejected"][0]["event_id"] == "e-3" and "type must be" in result["rejected"][0]["reason"]


def test_stock_update_removes_product_from_popular(client):
    assert "P-BREAD" in ids(client.get("/v1/recommendations/popular"))
    client.post("/v1/stock", json={"product_id": "P-BREAD", "stock": 0})
    assert "P-BREAD" not in ids(client.get("/v1/recommendations/popular"))


def test_erasure_removes_villager_and_events(client):
    event = {"event_id": "e-4", "type": "recommendation_shown", "user_id": "V-B",
             "product_id": "P-BREAD", "feature": "popular"}
    client.post("/v1/events", json={"events": [event]})
    result = client.delete("/v1/villagers/V-B").json()
    assert result["erased"] and result["events_erased"] == 1
    assert client.get("/v1/recommendations/usual", params={"user_id": "V-B"}).status_code == 404


def test_root_redirects_to_docs(client):
    response = client.get("/", follow_redirects=False)
    assert response.status_code == 307 and response.headers["location"] == "/docs"


def test_buy_again_served_with_reasons_and_allergen_filter(rich_client):
    items = rich_client.get("/v1/recommendations/buy_again", params={"user_id": "V-R01"}).json()["items"]
    assert items and items[0]["product_id"] == "P-BREAD" and items[0]["reason"]
    allergic = rich_client.get("/v1/recommendations/buy_again", params={"user_id": "V-R00"}).json()["items"]
    assert "P-MILK" not in [item["product_id"] for item in allergic]


def test_buy_again_unavailable_is_explicit(client):
    response = client.get("/v1/recommendations/buy_again", params={"user_id": "V-A"})
    assert response.status_code == 503 and response.json()["error"]["code"] == "feature_unavailable"
