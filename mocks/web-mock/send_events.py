"""Mock of the site, for the AI team: sends a batch of events in the format of
CONTRACT.md (section 4) to the recommendation API, then shows the effect.

    python mocks/web-mock/send_events.py [--url http://localhost:8000] [--user V-0003]

Uses only the Python standard library.
"""
import argparse
import json
import os
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone


def call(url, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method=method,
                                     headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def main():
    parser = argparse.ArgumentParser(description="Send sample site events to the recommendation API.")
    parser.add_argument("--url", default=os.environ.get("RECO_API_URL", "http://localhost:8000"))
    parser.add_argument("--user", default="V-0003")
    args = parser.parse_args()
    base, user = args.url.rstrip("/"), args.user

    try:
        _, usual = call(f"{base}/v1/recommendations/usual?user_id={user}&k=3")
    except urllib.error.URLError as error:
        raise SystemExit(f"Recommendation API unreachable at {base}: {error.reason}")
    if "items" not in usual:
        raise SystemExit(f"Cannot get usual products for {user}: {usual}")
    first = usual["items"][0]["product_id"]
    print("Usual products before:", [item["product_id"] for item in usual["items"]])

    now = datetime.now(timezone.utc).isoformat()
    shown_id = str(uuid.uuid4())
    events = [
        {"event_id": shown_id, "type": "recommendation_shown", "user_id": user,
         "product_id": first, "feature": "usual", "timestamp": now},
        {"event_id": shown_id, "type": "recommendation_shown", "user_id": user,       # duplicate
         "product_id": first, "feature": "usual", "timestamp": now},
        {"event_id": str(uuid.uuid4()), "type": "recommendation_dismissed", "user_id": user,
         "product_id": first, "feature": "usual", "timestamp": now},
        {"event_id": str(uuid.uuid4()), "type": "page_view", "user_id": user,         # not in contract
         "timestamp": now},
    ]
    status, result = call(f"{base}/v1/events", "POST", {"events": events})
    print(f"POST /v1/events -> {status}: {json.dumps(result)}")

    _, usual = call(f"{base}/v1/recommendations/usual?user_id={user}&k=3")
    print("Usual products after dismissing", first, ":", [item["product_id"] for item in usual["items"]])


if __name__ == "__main__":
    main()
