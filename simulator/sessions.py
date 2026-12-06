
import random
import uuid

from simulator.events import (
    create_session_started,
    create_product_viewed,
    create_recommendations_viewed,
    create_recommendation_dismissed,
    create_product_added_to_cart,
    create_session_ended,
)


def simulate_session(villager, products, rng=None):
    rng = rng or random
    behavior = villager["behavior"]
    user_id = villager["user_id"]
    session_id = f"SIM-{uuid.uuid4().hex[:12]}"

    if not products:
        raise ValueError("The product catalog is empty")

    events = [
        create_session_started(user_id, session_id)
    ]

    available_products = list(products)
    selected_products = rng.sample(
        available_products,
        min(5, len(available_products))
    )

    product_ids = [product["id"] for product in selected_products]

    events.append(
        create_recommendations_viewed(
            user_id,
            session_id,
            product_ids
        )
    )

    if behavior.get("uses_recommendations_only", False):
        selected_product = rng.choice(selected_products)

        events.append(
            create_product_viewed(
                user_id,
                session_id,
                selected_product["id"]
            )
        )

        if rng.random() < 0.5:
            events.append(
                create_product_added_to_cart(
                    user_id,
                    session_id,
                    selected_product["id"]
                )
            )

    else:
        step_count = rng.randint(1, 3)

        for product in rng.sample(
            available_products,
            min(step_count, len(available_products))
        ):
            events.append(
                create_product_viewed(
                    user_id,
                    session_id,
                    product["id"]
                )
            )

        if behavior.get("dismisses_suggestions", False):
            dismissed_product = rng.choice(selected_products)

            events.append(
                create_recommendation_dismissed(
                    user_id,
                    session_id,
                    dismissed_product["id"]
                )
            )

        if rng.random() < 0.5:
            selected_product = rng.choice(selected_products)

            events.append(
                create_product_added_to_cart(
                    user_id,
                    session_id,
                    selected_product["id"]
                )
            )

    events.append(
        create_session_ended(user_id, session_id)
    )

    return events
