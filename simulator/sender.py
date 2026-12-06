
import json
from pathlib import Path
from urllib.request import Request, urlopen


def send_events(events_file, endpoint):
    events = []

    with Path(events_file).open("r", encoding="utf-8") as file:
        for line in file:
            if line.strip():
                events.append(json.loads(line))

    payload = json.dumps({"events": events}).encode("utf-8")

    request = Request(
        endpoint,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    with urlopen(request, timeout=10) as response:
        return response.status
