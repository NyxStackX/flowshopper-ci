
import argparse
import csv
import json
import random
from pathlib import Path

from simulator.profiles import (
    load_villagers,
    load_behavior_profiles,
    assign_behavior_profile,
)
from simulator.sessions import simulate_session


ROOT_DIR = Path(__file__).resolve().parents[1]
CATALOG_FILE = ROOT_DIR / "reco" / "data" / "flowshopper_catalog.csv"
OUTPUT_DIR = ROOT_DIR / "simulator" / "output"


def load_products():
    with CATALOG_FILE.open("r", encoding="utf-8", newline="") as file:
        products = list(csv.DictReader(file))

    products = [
        product for product in products
        if int(product["stock"]) > 0
    ]

    if not products:
        raise ValueError("No available products found")

    return products


def run_simulation(session_count, seed=None):
    rng = random.Random(seed)

    villagers = load_villagers()
    profiles = load_behavior_profiles()
    products = load_products()

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    output_file = OUTPUT_DIR / "events.jsonl"

    total_events = 0

    with output_file.open("w", encoding="utf-8") as file:
        for _ in range(session_count):
            villager = rng.choice(villagers)
            villager = assign_behavior_profile(villager, profiles, rng)

            events = simulate_session(villager, products, rng)

            for event in events:
                file.write(json.dumps(event, ensure_ascii=False) + "\n")
                total_events += 1

    print(f"Sessions generated: {session_count}")
    print(f"Events generated: {total_events}")
    print(f"Villagers available: {len(villagers)}")
    print(f"Products available: {len(products)}")
    print(f"Output file: {output_file}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sessions", type=int, default=10)
    parser.add_argument("--seed", type=int, default=None)
    args = parser.parse_args()

    if args.sessions <= 0:
        parser.error("--sessions must be greater than 0")

    run_simulation(args.sessions, args.seed)


if __name__ == "__main__":
    main()
