"""Send one contract-compatible sample event to a local Flowshopper server."""
import json
import os
import urllib.request

url = os.environ.get("FLOWSHOPPER_EVENTS_URL", "http://localhost:3000/api/events")
payload = {
    "events": [{
        "type": "recommendation_shown",
        "simulated": True,
        "payload": {"feature": "picked_for_you"},
        "consent": {"personalization": True, "analytics": False},
    }]
}
request = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
with urllib.request.urlopen(request, timeout=3) as response:
    print(response.read().decode())
