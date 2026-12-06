import random

from simulator.profiles import (
    load_behavior_profiles,
    load_villagers,
    assign_behavior_profile,
)


def test_load_behavior_profiles():
    profiles = load_behavior_profiles()

    assert len(profiles) > 0
    assert all("name" in profile for profile in profiles)


def test_load_villagers():
    villagers = load_villagers()

    assert len(villagers) > 0
    assert "user_id" in villagers[0]


def test_assign_behavior_profile():
    villager = {"user_id": "V-0001"}
    profiles = [{"name": "tortimer"}]

    result = assign_behavior_profile(
        villager,
        profiles,
        random.Random(42)
    )

    assert result["user_id"] == "V-0001"
    assert result["behavior"]["name"] == "tortimer"