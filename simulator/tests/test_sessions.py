
import random

from simulator.sessions import simulate_session


def test_session_has_start_and_end():
    villager = {
        "user_id": "V-0001",
        "behavior": {
            "name": "tortimer",
            "steps": "few",
            "dismisses_suggestions": True
        }
    }

    products = [
        {"id": "FS-0001"},
        {"id": "FS-0002"},
        {"id": "FS-0003"}
    ]

    events = simulate_session(villager, products, random.Random(42))

    assert events[0]["event"] == "session_started"
    assert events[-1]["event"] == "session_ended"


def test_all_events_are_simulated():
    villager = {
        "user_id": "V-0001",
        "behavior": {
            "name": "tortimer",
            "steps": "few",
            "dismisses_suggestions": True
        }
    }

    products = [{"id": f"FS-{i:04d}"} for i in range(1, 10)]

    events = simulate_session(villager, products, random.Random(42))

    assert all(event["is_simulated"] is True for event in events)


def test_resetti_uses_recommendations_only():
    villager = {
        "user_id": "V-0002",
        "behavior": {
            "name": "resetti",
            "steps": "minimal",
            "uses_recommendations_only": True
        }
    }

    products = [{"id": f"FS-{i:04d}"} for i in range(1, 10)]

    events = simulate_session(villager, products, random.Random(42))

    viewed_products = [
        event for event in events
        if event["event"] == "product_viewed"
    ]

    assert len(viewed_products) == 1
