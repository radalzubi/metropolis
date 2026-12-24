"""Metropolis HTTP adapter. No client-submitted manifests, paths or URLs."""

from __future__ import annotations
from engine import Extra
from planner import Rules, scenario, record, world, replay, SAMPLES
from local_server import serve
from protection import compact


def dispatch(path, data, session):
    if path == "/api/coverage":
        if (
            set(data) != {"rules"}
            or type(data["rules"]) is not dict
            or set(data["rules"]) - set(Rules.__dataclass_fields__)
        ):
            raise ValueError("Supply operator rules only")
        return compact(Rules(**data["rules"]))
    if path not in ("/api/choices", "/api/race", "/api/preview", "/api/sample") or set(
        data
    ) - {
        "rules",
        "seed",
        "overrun",
        "action",
    }:
        raise ValueError("Unknown request")
    raw = data.get("rules", {})
    if type(raw) is not dict or set(raw) - set(Rules.__dataclass_fields__):
        raise ValueError("Invalid limits")
    rules = Rules(**raw)
    if path == "/api/choices":
        return [record(a) for a in rules.choices()]
    seed, delay = data.get("seed", 7), data.get("overrun", 0)
    sample = path == "/api/sample"
    if sample and (type(seed) is not int or seed not in SAMPLES or "overrun" in data):
        raise ValueError("Choose a reserved replay seed without a delay override")
    if (
        type(seed) is not int
        or (not sample and not 0 <= seed <= 999)
        or type(delay) is not int
        or not 0 <= delay <= 12
    ):
        raise ValueError("Seed must be 0–999 and spare delay 0–12")
    if path == "/api/preview":
        return dict(
            config=dict(rules=vars(rules), seed=seed, overrun=delay),
            options=[record(a) for a in rules.choices()],
            base=replay(world(seed, rules), rules.capacity, None),
        )
    a = data.get("action", record(None))
    if (
        type(a) is not dict
        or set(a) != {"loop", "depart"}
        or not (
            a == record(None) or (type(a["loop"]) is str and type(a["depart"]) is int)
        )
    ):
        raise ValueError("Choose a loop and time or keep the spare")
    return scenario(
        rules, seed, delay, Extra(**a) if a["loop"] is not None else None, sample=sample
    )


if __name__ == "__main__":
    serve(8712, dispatch)
