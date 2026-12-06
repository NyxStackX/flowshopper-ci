
import csv
import json
from pathlib import Path
import random


ROOT_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT_DIR / "reco" / "data"
PROFILES_FILE = Path(__file__).resolve().parent / "profiles.json"


def load_behavior_profiles():
    with PROFILES_FILE.open("r", encoding="utf-8") as file:
        data = json.load(file)

    profiles = data.get("profiles", [])

    if not profiles:
        raise ValueError("No behavior profiles found in profiles.json")

    return profiles


def load_villagers():
    users_file = DATA_DIR / "flowshopper_users.csv"

    with users_file.open("r", encoding="utf-8", newline="") as file:
        reader = csv.DictReader(file)
        villagers = []

        for row in reader:
            villagers.append({
                "user_id": row["user_id"],
                "declared_diets": row.get("declared_diets", ""),
                "declared_allergens": row.get("declared_allergens", ""),
                "favorite_categories": row.get("favorite_categories", ""),
            })

    if not villagers:
        raise ValueError("No villagers found in the users CSV file")

    return villagers


def assign_behavior_profile(villager, profiles, rng=None):
    rng = rng or random

    return {
        **villager,
        "behavior": rng.choice(profiles),
    }
