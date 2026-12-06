from simulator.events import (
    create_session_started,
    create_product_viewed,
    create_recommendations_viewed,
    create_recommendation_dismissed,
    create_product_added_to_cart,
    create_session_ended,
)


def test_session_started():
    event = create_session_started("V-0001", "SIM-001")

    assert event["event"] == "session_started"
    assert event["user_id"] == "V-0001"
    assert event["session_id"] == "SIM-001"
    assert event["is_simulated"] is True


def test_product_viewed():
    event = create_product_viewed("V-0001", "SIM-001", "FS-0001")

    assert event["event"] == "product_viewed"
    assert event["product_id"] == "FS-0001"


def test_recommendations_viewed():
    event = create_recommendations_viewed(
        "V-0001",
        "SIM-001",
        ["FS-0001", "FS-0002"]
    )

    assert event["event"] == "recommendations_viewed"
    assert event["product_ids"] == ["FS-0001", "FS-0002"]


def test_recommendation_dismissed():
    event = create_recommendation_dismissed(
        "V-0001",
        "SIM-001",
        "FS-0001"
    )

    assert event["event"] == "recommendation_dismissed"
    assert event["product_id"] == "FS-0001"


def test_product_added_to_cart():
    event = create_product_added_to_cart(
        "V-0001",
        "SIM-001",
        "FS-0001"
    )

    assert event["event"] == "product_added_to_cart"
    assert event["product_id"] == "FS-0001"


def test_session_ended():
    event = create_session_ended("V-0001", "SIM-001")

    assert event["event"] == "session_ended"
    assert event["is_simulated"] is True


def test_events_have_unique_ids():
    first = create_session_started("V-0001", "SIM-001")
    second = create_session_started("V-0001", "SIM-001")

    assert first["event_id"] != second["event_id"]