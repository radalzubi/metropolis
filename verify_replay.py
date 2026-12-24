"""Validate a JSON replay by regenerating it in full. No input is executable."""

import argparse
import json
from pathlib import Path
from app import dispatch
from local_server import strict, reject


def canonical(value):
    return json.dumps(value, sort_keys=True, allow_nan=False, separators=(",", ":"))


def verify(raw):
    if not 0 < len(raw) <= 1024 * 1024:
        raise ValueError("Choose a replay of at most 1 MiB")
    try:
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=strict, parse_constant=reject)
        cfg = data["config"]
        request = {k: cfg[k] for k in ("rules", "seed", "action")}
        if not cfg["sample"]:
            request["overrun"] = cfg["overrun"]
        new = dispatch("/api/sample" if cfg["sample"] else "/api/race", request, "offline")
        if canonical(new) != canonical(data):
            raise ValueError("Replay mismatch. Check the model version and saved events.")
        return new["id"]
    except (KeyError, TypeError, RecursionError, UnicodeError) as exc:
        raise ValueError("Invalid replay") from exc


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("replay", type=Path)
    args = p.parse_args()
    try:
        if not args.replay.is_file() or args.replay.is_symlink():
            raise ValueError("Select a regular local file")
        with args.replay.open("rb") as f:
            print("Reproduced every event in", verify(f.read(1024 * 1024 + 1)))
    except (ValueError, OSError) as e:
        p.error(str(e))
