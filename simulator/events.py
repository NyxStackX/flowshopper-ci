
from datetime import datetime, timezone
import uuid


def create_event(event_name, user_id, session_id, product_id=None, extra=None):
    event = {
        "event_id": str(uuid.uuid4()),
        "event": event_name,
        "user_id": user_id,
        "session_id": session_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "is_simulated": True,
    }

    if product_id is not None:
        event["product_id"] = product_id

    if extra:
        event.update(extra)

    return event


def create_session_started(user_id, session_id):
    return create_event("session_started", user_id, session_id)


def create_product_viewed(user_id, session_id, product_id):
    return create_event("product_viewed", user_id, session_id, product_id)


def create_recommendations_viewed(user_id, session_id, product_ids):
    return create_event(
        "recommendations_viewed",
        user_id,
        session_id,
        extra={"product_ids": product_ids},
    )


def create_recommendation_dismissed(user_id, session_id, product_id):
    return create_event("recommendation_dismissed", user_id, session_id, product_id)


def create_product_added_to_cart(user_id, session_id, product_id):
    return create_event("product_added_to_cart", user_id, session_id, product_id)


def create_session_ended(user_id, session_id):
    return create_event("session_ended", user_id, session_id)
