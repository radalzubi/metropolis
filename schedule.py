"""Read-only GTFS service-day projection for two station complexes, never demand."""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import re
import stat
import zipfile
from dataclasses import dataclass, asdict
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
UTC = timezone.utc
NODES = frozenset(("F18", "A40", "D24", "R31", "235"))
MAX_ZIP = 48 * 1024**2
MAX_EXPANDED = 440 * 1024**2
MAX_ACTIVE = 1_200_000
MAX_PROJECTED = 60_000
MAX_LINE = 64 * 1024
DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def seconds(value):
    if type(value) is not str or not re.fullmatch(r"[0-9]{1,2}:[0-5][0-9]:[0-5][0-9]", value):
        raise ValueError("Invalid GTFS service time")
    h, m, s = map(int, value.split(":"))
    return h * 3600 + m * 60 + s


def instant(service_day, value):
    # GTFS defines time from local noon minus twelve elapsed hours, including DST.
    noon = datetime.combine(service_day, time(12), NY).astimezone(UTC)
    return noon + timedelta(seconds=seconds(value) - 43200)


@dataclass(frozen=True, order=True)
class Call:
    trip: str
    stop: str
    sequence: int
    route: str
    arrival: str
    accessible: bool | None
    drop_off: bool = True

    def key(self):
        return self.trip, self.sequence


@dataclass(frozen=True)
class Snapshot:
    day: date
    sha256: str
    calls: tuple[Call, ...]


def connection(
    snapshot,
    call,
    shuttle,
    walk_seconds,
    *,
    step_free=False,
    path_access=None,
    cancelled=frozenset(),
    boarding_allowed=True,
):
    if type(walk_seconds) is not int or walk_seconds < 0 or call not in snapshot.calls:
        raise ValueError("Unknown call or invalid transfer")
    if (
        call.trip in cancelled
        or not call.drop_off
        or boarding_allowed is not True
        or step_free
        and (call.accessible is not True or path_access is not True)
    ):
        return False
    return instant(snapshot.day, call.arrival) + timedelta(seconds=walk_seconds) <= instant(
        snapshot.day, shuttle
    )


def diff(before, after):
    if before.day != after.day:
        raise ValueError("Compare the same service day")
    a, b = ({c.key(): c for c in v.calls} for v in (before, after))
    return dict(
        day=before.day.isoformat(),
        before=before.sha256,
        after=after.sha256,
        removed=[asdict(a[k]) for k in sorted(a.keys() - b.keys())],
        added=[asdict(b[k]) for k in sorted(b.keys() - a.keys())],
        changed=[
            dict(old=asdict(a[k]), new=asdict(b[k]))
            for k in sorted(a.keys() & b.keys())
            if a[k] != b[k]
        ],
    )


def field(value, limit=160):
    if not value or len(value) > limit or not value.isprintable():
        raise ValueError("Invalid identifier in GTFS")
    return value


def bounded_lines(stream):
    while True:
        line = stream.readline(MAX_LINE + 1)
        if not line:
            break
        if len(line) > MAX_LINE or line.count(",") > 250:
            raise ValueError("Oversized schedule row")
        yield line


def rows(z, name, required, limit=200000):
    with (
        z.open(name + ".txt") as raw,
        io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as f,
    ):
        reader = csv.DictReader(bounded_lines(f), strict=True)
        names = reader.fieldnames
        if (
            not names
            or len(names) > 80
            or len(set(names)) != len(names)
            or not set(required.split()) <= set(names)
        ):
            raise ValueError("Invalid headers in " + name)
        for i, row in enumerate(reader):
            if i >= limit or None in row or None in row.values():
                raise ValueError("Invalid row size or count in " + name)
            yield row


def unique(table, key, value):
    if key in table:
        raise ValueError("Duplicate GTFS key")
    table[key] = value


def access(v):
    if v in ("0", "", None):
        return None
    if v not in ("1", "2"):
        raise ValueError("Invalid access flag")
    return v == "1"


def service_date(value):
    if not re.fullmatch("[0-9]{8}", value):
        raise ValueError("Dates must be YYYYMMDD")
    return date(int(value[:4]), int(value[4:6]), int(value[6:]))


def parse_gtfs(raw, day):
    if not raw or len(raw) > MAX_ZIP:
        raise ValueError("Missing or oversized feed")
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        entries = z.infolist()
        names = set(z.namelist())
        if (
            len(entries) > 100
            or len(names) != len(entries)
            or sum(e.file_size for e in entries) > MAX_EXPANDED
            or any(
                "/" in e.filename
                or "\\" in e.filename
                or ".." in e.filename
                or e.flag_bits & 1
                or e.compress_type not in (0, 8)
                or stat.S_ISLNK(e.external_attr >> 16)
                for e in entries
            )
        ):
            raise ValueError("Unsafe archive")
        if not {
            "trips.txt",
            "stops.txt",
            "stop_times.txt",
            "agency.txt",
        } <= names or not names.intersection({"calendar.txt", "calendar_dates.txt"}):
            raise ValueError("Required schedule files missing")
        if {r["agency_timezone"] for r in rows(z, "agency", "agency_timezone", 1000)} != {NY.key}:
            raise ValueError("Expected New York agency timezone")
        if "frequencies.txt" in names and any(
            rows(z, "frequencies", "trip_id start_time end_time headway_secs")
        ):
            raise ValueError("Frequency service requires expansion. No schedule diff produced.")
        active = {}
        covered = False
        exceptions = {}
        d = day.strftime("%Y%m%d")
        if "calendar.txt" in names:
            wk = DAYS[day.weekday()]
            for r in rows(z, "calendar", "service_id start_date end_date " + wk):
                for key in ("start_date", "end_date"):
                    service_date(r[key])
                if r[wk] not in ("0", "1") or r["end_date"] < r["start_date"]:
                    raise ValueError("Invalid service calendar")
                covered |= r["start_date"] <= d <= r["end_date"]
                unique(
                    active,
                    field(r["service_id"]),
                    r["start_date"] <= d <= r["end_date"] and r[wk] == "1",
                )
        if "calendar_dates.txt" in names:
            for r in rows(z, "calendar_dates", "service_id date exception_type"):
                service_date(r["date"])
                if r["exception_type"] not in ("1", "2"):
                    raise ValueError("Bad exception type")
                unique(exceptions, (field(r["service_id"]), r["date"]), r["exception_type"] == "1")
            daily = {k: yes for (k, stamp), yes in exceptions.items() if stamp == d}
            covered |= bool(daily)
            active.update(daily)
        if not covered:
            raise ValueError("Service day not covered. Do not infer cancellations.")
        known_service = set(active) | {k for k, _ in exceptions}
        parents = {}
        for r in rows(z, "stops", "stop_id"):
            key = field(r["stop_id"])
            unique(
                parents, key, (r.get("parent_station", ""), access(r.get("wheelchair_boarding")))
            )
        stops = {}
        for key, (parent, easy) in parents.items():
            if key in NODES or parent in NODES:
                if parent and parent not in parents:
                    raise ValueError("Missing parent station")
                stops[key] = easy if easy is not None else parents.get(parent, ("", None))[1]
        if not stops:
            raise ValueError("Feed does not cover the requested stations")
        trips = {}
        known_trips = set()
        for r in rows(z, "trips", "route_id trip_id service_id", 500000):
            if r["service_id"] not in known_service or r["trip_id"] in known_trips:
                raise ValueError("Missing service or duplicate trip")
            known_trips.add(field(r["trip_id"]))
            if active.get(r["service_id"]):
                unique(
                    trips,
                    field(r["trip_id"]),
                    (field(r["route_id"]), access(r.get("wheelchair_accessible"))),
                )
        calls = {}
        if not known_trips:
            raise ValueError("Empty trip table")
        times = {}
        active_count = 0
        for r in rows(z, "stop_times", "trip_id stop_id stop_sequence arrival_time", 5000000):
            sid, tid = r["stop_id"], r["trip_id"]
            if tid not in known_trips:
                raise ValueError("Unknown stop-time trip")
            if tid not in trips:
                continue
            if not re.fullmatch("[0-9]{1,9}", r["stop_sequence"]) or sid not in parents:
                raise ValueError("Invalid stop sequence or reference")
            if r.get("drop_off_type", "") not in ("", "0", "1", "2", "3"):
                raise ValueError("Invalid drop-off type")
            ts = seconds(r["arrival_time"])
            leave = seconds(r.get("departure_time") or r["arrival_time"])
            if leave < ts:
                raise ValueError("Departure precedes arrival")
            active_count += 1
            if active_count > MAX_ACTIVE:
                raise ValueError("Too many active stop times")
            bucket = times.setdefault(tid, {})
            if len(bucket) >= 2000:
                raise ValueError("Trip exceeds call limit")
            unique(bucket, int(r["stop_sequence"]), (ts, leave))
            if sid not in stops:
                continue
            route, vehicle = trips[tid]
            accessible = (
                False
                if False in (vehicle, stops[sid])
                else (True if vehicle and stops[sid] else None)
            )
            if len(calls) >= MAX_PROJECTED:
                raise ValueError("Too many projected calls")
            call = Call(
                tid,
                sid,
                int(r["stop_sequence"]),
                route,
                r["arrival_time"].zfill(8),
                accessible,
                r.get("drop_off_type", "") in ("0", ""),
            )
            unique(calls, call.key(), call)
        if times.keys() != trips.keys():
            raise ValueError("Active trip has no stop times")
        for timeline in times.values():
            if len(timeline) < 2:
                raise ValueError("Incomplete active trip")
            last = -1
            for seq in sorted(timeline):
                arrive, depart = timeline[seq]
                if arrive < last:
                    raise ValueError("Non-monotone trip times")
                last = depart
    return Snapshot(day, hashlib.sha256(raw).hexdigest(), tuple(sorted(calls.values())))


def load(path, day):
    if not path.is_file() or path.is_symlink():
        raise ValueError("Supply an existing local GTFS zip")
    with path.open("rb") as f:
        return parse_gtfs(f.read(MAX_ZIP + 1), day)


def keep(raw, folder):
    """Content-addressed raw copy. Never overwrite even on name collision."""
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    digest = hashlib.sha256(raw).hexdigest()
    path = folder / (digest + ".zip")
    try:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o400), "wb") as f:
            f.write(raw)
    except FileExistsError:
        if (
            path.is_symlink()
            or not path.is_file()
            or path.stat().st_size != len(raw)
            or path.read_bytes() != raw
        ):
            raise ValueError("Archive conflict")
    return path


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("day", type=date.fromisoformat)
    cli.add_argument("before", type=Path)
    cli.add_argument("after", type=Path, nargs="?")
    a = cli.parse_args()
    try:
        snapshot = load(a.before, a.day)
        result = diff(snapshot, load(a.after, a.day)) if a.after else asdict(snapshot)
        print(json.dumps(result, default=str, indent=2))
    except (OSError, ValueError, zipfile.BadZipFile, csv.Error) as exc:
        cli.error(str(exc))
